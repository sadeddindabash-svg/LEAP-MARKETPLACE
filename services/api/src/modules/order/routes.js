const express = require('express');
const { isEngineCurrency } = require('../shared/supplierCurrency');      // patch-supplier-currency: CNY, SAR and TRY prices go through the pricing engine
const { supplierUnitPriceCny } = require('../shared/supplierMoney');
const { normalizeEmail, sameEmail } = require('../auth/emailAddress');
const { emailLanguageForAddress, emailSubject } = require('../email/language');
const { readReturnWindowDays, returnState } = require('../returns/returnRules');
const db = require('../../../db/pool');
const { requireAuth, optionalAuth, requirePageAccessIfAdmin, requireRole, requirePageAccess } = require('../auth/middleware');
const { calculateBuyerPriceUsd: engineBuyerPriceUsd, MissingShippingDataError } = require('../pricing/engine');
// a product with no weight and size cannot be priced: a clear 400 for the buyer instead of a 500
async function calculateBuyerPriceUsd(input) {
  try {
    return await engineBuyerPriceUsd(input);
  } catch (err) {
    if (err instanceof MissingShippingDataError && err.code === 'not_sold_here') {      // patch-sell-rules
      const { nameForIsoCode } = require('../shared/countries');
      throw Object.assign(new Error(`One of the parts is not delivered to ${nameForIsoCode(err.country) || 'this country'}. Remove it from the basket or choose another address.`), { status: 400, apiCode: 'not_delivered_here' });
    }
    if (err instanceof MissingShippingDataError) {
      throw Object.assign(new Error('One of the parts cannot be ordered right now (its shipping size is not set yet). Remove it from the cart and try again.'), { status: 400, apiCode: 'product_unpriceable' });
    }
    throw err;
  }
}
const { withEffectiveShipping } = require('../shared/partShipping');
const { CAR_JOIN, CAR_COLUMNS, buyerName, withCar } = require('../shared/carName');      // buyer names: name + car brand + model
const { readFreeShipping, computeShipping } = require('../shared/freeShipping');
const { validatePromoCode, calculateDiscountUsd, recordRedemption, checkAndGrantReferralReward } = require('../promotions/helpers');
const { getLoyaltyDiscountPercentage } = require('../loyalty/helpers');
const { findMatchingDiscountRule } = require('../pricing/discountRules');
const discountHold = require('../discountHold/rules');      // Pricing > Discount rules > Rules, step 6: the order keeps the checkout prices
const { sendTransactionalEmail } = require('../email/client');
const { orderConfirmationEmail, wrapEmailBody, escapeHtml } = require('../email/templates');      // patch-security-baseline: escapeHtml
const { createNotification } = require('../notifications/helpers');
const cancellation = require('./cancellation');      // buyer / admin cancellations and their refund (migration 145)
const { buildTrackingTimeline } = require('../tracking/liveTracking');
const { buildSupplierLabelMap } = require('../shared/supplierAnonymize');
const { logAdminAction } = require('../audit/helpers');
const { recordOrderVehicles } = require('../orderVehicles/record');
const card = require('../payment/cardOrders');      // patch-card-payments
const { loadProofForShipment, loadAttemptsForShipment, buyerDeliveryInfo } = require('../deliveryProof/helpers');
const { receiptItemsFor, receiptTitleFor } = require('./receiptHelpers');
const { drawReceipt, receiptCurrency } = require('./receiptPdf');
const { refreshEnglishAddress, ensureEnglishAddress, toEnglishDto, validateEnglishAddress, saveEnglishAddress, confirmEnglishAddressAsIs } = require('../addressEnglish/helpers');
const { STATUS_ORDER } = require('../shared/hubStatusOrder');
const ArabicReshaper = require('arabic-reshaper');
const bidiFactory = require('bidi-js');
const bidi = bidiFactory();

/**
 * Real, shapes Arabic text for correct rendering in a real PDF via
 * PDFKit -- confirmed necessary and correct via direct real visual
 * testing (rendered to real images and inspected) before being wired
 * in here, not assumed to just work. PDFKit does not perform Arabic
 * contextual letter-shaping (cursive joining) or the real Unicode
 * bidirectional algorithm on its own at all -- without this, real
 * Arabic text renders as disconnected, unreadable isolated-form
 * letters.
 *
 * Two real steps: arabic-reshaper converts logical Arabic characters
 * into their correct real joined presentation-form glyphs; bidi-js
 * then correctly reorders the real result for right-to-left visual
 * display -- critically, unlike a naive full-string character
 * reversal (confirmed broken via direct testing: it reversed embedded
 * real numbers too, turning "42.50" into "05.24"), bidi-js correctly
 * keeps embedded real LTR runs (order IDs, prices, dates) in their
 * own real correct internal order while still reordering the
 * surrounding real Arabic runs.
 */
function shapeArabic(text) {
  const reshaped = ArabicReshaper.convertArabic(text);
  const embeddingLevels = bidi.getEmbeddingLevels(reshaped);
  return bidi.getReorderedString(reshaped, embeddingLevels);
}

/**
 * Order module — BUY-031, BUY-050–053. A single buyer order splits into
 * per-supplier sub-orders; the buyer only ever sees one order and one total
 * (see docs/SRS.docx Section 3.1.4). Guest checkout is supported per the
 * product decision in the Charter.
 *
 * Backed by PostgreSQL. Order creation runs inside a single transaction —
 * either the whole order (all sub-orders, all line items) is created, or
 * none of it is, so a mid-request failure can't leave a half-created order.
 */
const router = express.Router();

async function nextOrderId(client) {
  // Simple sequential ID generator matching the existing 'LP-XXXXXX' style.
  // Uses a Postgres sequence so it's safe under concurrent requests, unlike
  // the in-memory counter this replaces.
  const { rows } = await client.query("SELECT nextval('order_id_seq') AS n");
  return `LP-${200000 + Number(rows[0].n)}`;
}

// POST /order  { items: [{productId, quantity}], userId?, guestEmail?, address?, addressId? }
router.post('/', optionalAuth, async (req, res, next) => {
  const { items, userId, guestEmail, promoCode, address, addressId, waitForAllShipments, idempotencyKey, displayCurrency, paymentMethod } = req.body || {};
  // patch-security-fixes: an order placed for an account must come from that account's own sign-in (the app and the storefront send it).
  // Before, anyone who knew or guessed an account id could order in its name, with its saved address, loyalty discount and quotations.
  if (userId && (!req.user || req.user.sub !== userId)) {
    return res.status(401).json({ error: 'Please sign in again to place this order.', code: 'sign_in_required' });
  }
  // Real idempotency check (#60) -- if a real order with this exact
  // key already exists (an earlier attempt that actually succeeded
  // server-side before the client lost track of the real response,
  // e.g. connectivity dropped right as it was on its way back),
  // return that real existing order instead of creating a genuine
  // duplicate.
  if (idempotencyKey) {
    const { rows: existingRows } = await db.query('SELECT id FROM orders WHERE idempotency_key = $1', [idempotencyKey]);
    if (existingRows.length > 0) {
      return res.status(200).json({ id: existingRows[0].id, alreadyProcessed: true });
    }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items is required and must be non-empty' });
  }
  if (!userId && !guestEmail) {
    return res.status(400).json({ error: 'either userId or guestEmail is required (guest checkout)' });
  }
  // CONFIRMED (migration 030): a real logged-in buyer must provide a
  // real shipping address at checkout -- either picking a saved one
  // (addressId) or adding a new one right there (address) -- since
  // they already have a real account to save it to. A real guest has
  // no such account; their address is optional here and collected
  // afterward instead (see PATCH /order/:id/address) -- the order
  // simply has no real order_addresses row until then, a real, honest
  // "pending address" state, not a silently missing one.
  if (userId && !address && !addressId) {
    return res.status(400).json({ error: 'A shipping address (or a saved addressId) is required to place an order.' });
  }
  const ADDRESS_REQUIRED_FIELDS = ['recipientName', 'phone', 'country', 'city', 'streetAddress'];
  if (address) {
    const missing = ADDRESS_REQUIRED_FIELDS.filter((f) => !address[f]);
    if (missing.length > 0) {
      return res.status(400).json({ error: `Address is missing required field(s): ${missing.join(', ')}` });
    }
  }

  // patch-countries-currencies: no order to a country LEAP does not sell to (Admin > Countries & currencies)
  try {
    const { isoCodeForName } = require('../shared/countries');
    let destination = address && address.country ? String(address.country) : null;
    if (!destination && addressId && userId) {
      const { rows } = await db.query('SELECT country FROM buyer_addresses WHERE id = $1 AND buyer_id = $2', [addressId, userId]);
      destination = rows[0] ? rows[0].country : null;
    }
    const iso = destination ? isoCodeForName(destination) || (destination.trim().length === 2 ? destination.trim().toUpperCase() : null) : null;
    if (iso && (await require('../markets/settings').isCountryClosed(iso))) {
      return res.status(400).json({ error: 'We do not deliver to that country yet.', code: 'country_closed' });
    }
  } catch (err) {
    console.warn('[order] the country check failed (the order goes on):', err.message);
  }

  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const cardPayment = await card.isCardChoice(client, paymentMethod, userId || null);      // patch-card-payment-test: for test buyers in test mode      // patch-card-payments: paid on Amazon's page before it goes to suppliers

    // Look up real cost + supplier + shipping data per product from the
    // catalog, rather than trusting client-supplied prices (never trust
    // the client for amounts that determine what gets charged).
    const productIds = items.map((i) => i.productId);
    const { rows: products } = await client.query(
      `SELECT id, price, currency_code, supplier_id, category, part, weight_kg, length_cm, width_cm, height_cm, status, deleted_at, name FROM products WHERE id = ANY($1::text[])`,
      [productIds]
    );
    const productById = Object.fromEntries(products.map((p) => [p.id, p]));
    // Parts from a quotation (items[].quotationId, from the basket, migration 141): the order keeps the link, only for the buyer's own quotation holding that part.
    const quotationOf = {};
    const askedQuotations = [...new Set(items.map((i) => i && i.quotationId).filter((x) => typeof x === 'string' && x))];
    if (askedQuotations.length > 0 && userId) {
      const { rows: quoted } = await client.query(
        'SELECT qi.quotation_id, qi.product_id FROM quotation_items qi JOIN quotations q ON q.id = qi.quotation_id WHERE q.buyer_id = $1 AND q.id = ANY($2::text[])', [userId, askedQuotations]);
      const held = new Set(quoted.map((r) => `${r.quotation_id}|${r.product_id}`));
      for (const it of items) if (it && it.quotationId && held.has(`${it.quotationId}|${it.productId}`)) quotationOf[it.productId] = it.quotationId;
    }

    for (const item of items) {
      if (!productById[item.productId]) {
        throw Object.assign(new Error(`Unknown product: ${item.productId}`), { status: 400 });
      }
    }
    // patch-unavailable-parts: a deleted, unpublished or hidden part is never ordered (one could still be in an old basket)
    {
      const gone = products.filter((p) => p.deleted_at || p.status !== 'active');
      if (gone.length) throw Object.assign(new Error(`No longer available: ${gone.map((p) => p.name).join(', ')}. Please remove ${gone.length === 1 ? 'it' : 'them'} from your basket and try again.`), { status: 409, apiCode: 'part_unavailable', apiDetails: { productIds: gone.map((p) => p.id) } });
    }
    // patch-supplier-freeze: a frozen supplier gets no new orders (its products are hidden; this also stops one still in an old basket)
    {
      const supplierIds = [...new Set(products.map((p) => p.supplier_id).filter(Boolean))];
      const { rows: frozen } = supplierIds.length ? await client.query('SELECT id FROM suppliers WHERE id = ANY($1::text[]) AND frozen_at IS NOT NULL', [supplierIds]) : { rows: [] };
      if (frozen.length) throw Object.assign(new Error('Some parts in your basket are no longer available. Please remove them and try again.'), { status: 409, code: 'part_unavailable' });
    }

    // REAL, SIGNIFICANT GAP FOUND AND FIXED HERE (migration 037): stock
    // was never actually decremented anywhere in this whole project --
    // a real order could be placed indefinitely without ever reducing
    // what a supplier's real available stock showed, and nothing
    // prevented genuinely overselling past it. Each real decrement is
    // atomic and self-checking (the WHERE clause itself enforces
    // enough stock exists, closing the real race-condition window a
    // separate check-then-update would leave open between two
    // concurrent real orders for the last few units) -- if the real
    // row count comes back empty, there wasn't enough stock, and the
    // whole real order is rejected, not partially fulfilled.
    const lowStockAlerts = [];
    for (const item of items) {
      const { rows: stockRows } = await client.query(
        `UPDATE products
         SET stock_quantity = stock_quantity - $1
         WHERE id = $2 AND stock_quantity >= $1
         RETURNING stock_quantity, low_stock_threshold, name, supplier_id`,
        [item.quantity, item.productId]
      );
      if (stockRows.length === 0) {
        const { rows: currentRows } = await client.query(`SELECT p.stock_quantity, p.name, p.name_ar, ${CAR_COLUMNS} FROM products p ${CAR_JOIN} WHERE p.id = $1`, [item.productId]);
        const available = currentRows[0]?.stock_quantity ?? 0;
        // apiCode/apiDetails (not `code`, which pg uses for its own error codes) are sent to the
        // client alongside the English message, so an Arabic-mode client can show its own sentence.
        const productName = currentRows[0] ? buyerName(currentRows[0], req.query.lang) : item.productId;
        throw Object.assign(
          new Error(`Only ${available} left in stock for ${currentRows[0]?.name || item.productId} — reduce the quantity and try again.`),
          { status: 400, apiCode: 'insufficient_stock', apiDetails: { available, productName } }
        );
      }
      const { stock_quantity: newStock, low_stock_threshold: threshold, name, supplier_id: supplierId } = stockRows[0];
      const previousStock = newStock + item.quantity;
      // Real, confirmed design: notify only once, right when crossing
      // the real threshold (previously above it, now at or below) --
      // never re-notifies on every subsequent real order once already
      // low, which would just be noise.
      if (previousStock > threshold && newStock <= threshold) {
        lowStockAlerts.push({ productId: item.productId, name, supplierId, newStock, threshold });
      }
    }

    // THE lock-in moment: the real buyer-facing USD price is computed
    // HERE, right now, and that exact number is what gets written to
    // order_line_items.unit_price below — it is deliberately never
    // recalculated after this point, even if fees or the FX rate change
    // later. See migration 014's header comment and
    // services/api/src/modules/pricing/engine.js for the full design —
    // browsing/cart show a LIVE price that can change; a placed order's
    // price does not, the same way any real checkout works.
    // the country the order is delivered to decides the shipping inside its prices (patch-delivery-prices); unknown -> the buyer's usual country
    let orderDestinationIso;
    try {
      const { isoCodeForName } = require('../shared/countries');
      const raw = address && address.country ? String(address.country) : null;
      if (raw) orderDestinationIso = isoCodeForName(raw) || (raw.length === 2 ? raw.toUpperCase() : undefined);
      else if (addressId && userId) {
        const { rows: addrRows } = await client.query('SELECT country FROM buyer_addresses WHERE id = $1 AND buyer_id = $2', [addressId, userId]);
        if (addrRows[0]) orderDestinationIso = isoCodeForName(addrRows[0].country) || undefined;
      }
    } catch (err) {
      orderDestinationIso = undefined;
    }
    const buyerUnitPrices = {};
    const shippingPlannedUnitUsd = {};   // the shipping inside ONE unit's price (migration 127): compared later with what the hub really pays
    let totalShippingPortionUsd = 0; // real, summed from the pricing engine's own breakdown -- see promotions/helpers.js's calculateDiscountUsd for why free_shipping refunds exactly this, not an estimate
    for (const productId of Object.keys(productById)) {
      const product = productById[productId];
      const quantity = items.find((i) => i.productId === productId)?.quantity || 1;
      if (!isEngineCurrency(product.currency_code)) {
        // Legacy pre-pricing-engine product — pass through unchanged
        // (see the same handling in the catalog/cart modules for why).
        buyerUnitPrices[productId] = Number(product.price);
      } else {
        // The weight and size of the product, else its part's (migration 104): the price LOCKED into the order uses the same ones the buyer saw.
        const shipped = await withEffectiveShipping(product, client);
        const result = await calculateBuyerPriceUsd({
          supplierCostCny: Number(product.price), supplierCurrency: product.currency_code,
          weightKg: shipped.weight_kg === null ? null : Number(shipped.weight_kg),
          lengthCm: shipped.length_cm === null ? null : Number(shipped.length_cm),
          widthCm: shipped.width_cm === null ? null : Number(shipped.width_cm),
          heightCm: shipped.height_cm === null ? null : Number(shipped.height_cm),
          destinationIsoCode: orderDestinationIso,
          supplierId: product.supplier_id,
        });
        buyerUnitPrices[productId] = result.buyerPriceUsd;
        const shippingCny = result.breakdown
          .filter((b) => b.type === 'shipping_volumetric')
          .reduce((sum, b) => sum + b.amountCny, 0);
        totalShippingPortionUsd += shippingCny * result.fxRate * quantity;
        shippingPlannedUnitUsd[productId] = shippingCny * result.fxRate;
      }
    }

    // Step 6 of Pricing > Discount rules > Rules (confirmed with the person via mockup): the order is saved at exactly the prices the
    // checkout page showed. Before this, the discount rule was not applied here at all, so an order could be saved at the full price.
    // The live price includes the discount rule on now; a price held at checkout (the buyer's basket, `cartId`) replaces it.
    const liveUnitPrices = {};
    for (const productId of Object.keys(buyerUnitPrices)) {
      const pct = await findMatchingDiscountRule(productId);
      if (pct !== null) buyerUnitPrices[productId] = buyerUnitPrices[productId] * (1 - pct / 100);
      liveUnitPrices[productId] = buyerUnitPrices[productId];
    }
    const heldPrices = await discountHold.heldPricesForOrder(client, { cartId: req.body?.cartId, userId, items, liveUnitPrices, destinationIsoCode: orderDestinationIso || null });      // patch-checkout-country
    for (const [productId, h] of Object.entries(heldPrices.byProduct)) buyerUnitPrices[productId] = h.unitPrice;

    // patch-fast-delivery: each part's delivery method (the rule and its shipping method, which the hub sees). A heavy part the buyer switched to
    // faster delivery (items[].fastDelivery, or the basket's switch) pays the shipping difference, checked again here for the order's country.
    const shipInfo = {};
    {
      const fast = require('../deliveryEstimate/fast');
      const fromBasket = new Set();
      if (typeof req.body?.cartId === 'string' && req.body.cartId) {
        const { rows: fc } = await client.query('SELECT product_id FROM cart_items WHERE cart_id = $1 AND fast_delivery', [req.body.cartId]);
        fc.forEach((r) => fromBasket.add(r.product_id));
      }
      for (const item of items) {
        const product = productById[item.productId];
        if (shipInfo[item.productId] || !isEngineCurrency(product.currency_code)) continue;
        const shipped = await withEffectiveShipping(product, client);
        const args = { weightKg: shipped.weight_kg == null ? null : Number(shipped.weight_kg), lengthCm: shipped.length_cm == null ? null : Number(shipped.length_cm), widthCm: shipped.width_cm == null ? null : Number(shipped.width_cm), heightCm: shipped.height_cm == null ? null : Number(shipped.height_cm), supplierId: product.supplier_id, destinationIsoCode: orderDestinationIso };
        const wants = item.fastDelivery === true || fromBasket.has(item.productId);
        const offer = wants ? await fast.fastOffer(args).catch(() => null) : null;
        if (offer) {
          buyerUnitPrices[item.productId] += offer.extraUsd;
          shippingPlannedUnitUsd[item.productId] = (shippingPlannedUnitUsd[item.productId] || 0) + offer.extraUsd;
          shipInfo[item.productId] = { fastDelivery: true, fastExtraUsd: offer.extraUsd, deliveryRuleId: offer.ruleId, shipMethod: offer.method, shipMethodZh: offer.methodZh };
        } else {
          const std = await fast.standardMethod(args);
          shipInfo[item.productId] = { fastDelivery: false, fastExtraUsd: null, deliveryRuleId: std.ruleId, shipMethod: std.method, shipMethodZh: std.methodZh };
        }
      }
    }

    const currencyCode = 'USD'; // confirmed: buyer-facing currency is always USD for now
    const subtotal = items.reduce((sum, item) => sum + buyerUnitPrices[item.productId] * item.quantity, 0);

    // Real, server-side promo code validation and discount -- never
    // trust a client-supplied discount amount. An invalid/expired/
    // already-used-up code is a real 400, not silently ignored (a
    // buyer should know their code didn't apply, not just see a
    // mysteriously full-price total).
    let discountUsd = 0;
    let appliedPromoCode = null;
    let freeShippingPromo = false;      // a free-shipping promo code also waives the shipping fee of a small order
    if (promoCode) {
      await client.query('SELECT 1 FROM promo_codes WHERE code = $1 FOR UPDATE', [promoCode]);      // patch-race-fixes: one order at a time per code
      const validation = await validatePromoCode(promoCode, userId || null, client);
      if (!validation.valid) {
        throw Object.assign(new Error(validation.reason), { status: 400 });
      }
      discountUsd = calculateDiscountUsd(validation.promoCode, subtotal, totalShippingPortionUsd);
      appliedPromoCode = promoCode;
      freeShippingPromo = validation.promoCode.type === 'free_shipping';
    }
    // Confirmed with the person: the real loyalty discount only ever
    // competes with the real promo discount above, never with the
    // real vehicle-based discount (already baked into buyerUnitPrices,
    // unconditional, first). Whichever of these two genuinely saves
    // the buyer more real money is what actually gets charged -- never
    // both stacked together. A real free_shipping promo's own
    // discountUsd naturally stays 0 here (it never touches real item
    // pricing at all), so loyalty simply wins that comparison on its
    // own, with no special-casing needed.
    const loyaltyDiscountPercentage = await getLoyaltyDiscountPercentage(userId || null);
    const loyaltyDiscountUsd = Number((subtotal * (loyaltyDiscountPercentage / 100)).toFixed(2));
    if (loyaltyDiscountUsd > discountUsd) {
      discountUsd = loyaltyDiscountUsd;
      appliedPromoCode = null; // the real loyalty discount won -- no real promo code is actually being redeemed on this order
      freeShippingPromo = false;
    }
    // The shipping fee of a SMALL order (shared/freeShipping.js): the goods after the discount under the admin's limit pay the fee on top. It is part of what the buyer pays (total) and is kept on the order (shipping_fee).
    const goodsTotal = Math.max(0, Number((subtotal - discountUsd).toFixed(2)));
    const shippingFee = computeShipping({ settings: await readFreeShipping(client), itemsUsd: subtotal, discountUsd, freeShippingPromo }).chargedUsd;
    const total = Number((goodsTotal + shippingFee).toFixed(2));

    // patch-two-country-orders: "wait and ship together" only when every supplier is in the same country (two countries = two parcels)
    let waitTogether = Boolean(waitForAllShipments);
    if (waitTogether) {
      // patch-ship-together: only when 2+ suppliers are ALL in China (they all go through the China hub)
      if (!(await require('../shipTogether/service').checkProducts(items.map((i) => i.productId), client)).allowed) waitTogether = false;
    }
    const orderId = await nextOrderId(client);
    // the currency the buyer saw prices in, and today's rate for it (migration 123): the receipt shows the amounts in it, at this rate
    const shownCurrency = typeof displayCurrency === 'string' && /^[A-Z]{3}$/.test(displayCurrency) && displayCurrency !== 'USD' ? displayCurrency : null;
    const { rows: rateRows } = shownCurrency ? await client.query('SELECT rate FROM fx_rates WHERE currency_pair = $1', [`USD_${shownCurrency}`]) : { rows: [] };
    const shownRate = rateRows.length > 0 && Number(rateRows[0].rate) > 0 ? Number(rateRows[0].rate) : null;
    await client.query(
      `INSERT INTO orders (id, buyer_id, guest_email, status, total, currency_code, promo_code, discount_amount, wait_for_all_shipments, idempotency_key, shipping_fee, display_currency, display_rate) VALUES ($1, $2, $3, 'to_ship', $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [orderId, userId || null, normalizeEmail(guestEmail) || null, total, currencyCode, appliedPromoCode, discountUsd, waitTogether, idempotencyKey || null, shippingFee, shownRate ? shownCurrency : null, shownRate]
    );
    if (waitTogether) {      // patch-ship-together: the date the buyer was told they get everything (the latest date of the parts)
      try {
        // the delivery address's country (the same the checkout asked about), else the buyer's usual one
        let dest = address && address.country ? String(address.country) : null;
        if (!dest && addressId && userId) dest = ((await client.query('SELECT country FROM buyer_addresses WHERE id = $1 AND buyer_id = $2', [addressId, userId])).rows[0] || {}).country || null;
        const destIso = dest ? require('../shared/countries').isoCodeForName(dest) || (dest.trim().length === 2 ? dest.trim().toUpperCase() : null) : null;
        const by = await require('../shipTogether/service').latestDate(items.map((i) => i.productId), destIso || await require('../deliveryEstimate/engine').resolveDestinationIsoCode(req));
        if (by) await client.query('UPDATE orders SET together_by = $1 WHERE id = $2', [by, orderId]);
      } catch (err) { console.warn('[ship-together] date (non-fatal):', err.message); }
    }
    if (appliedPromoCode) {
      await recordRedemption(appliedPromoCode, userId || null, orderId, client);
    }

    // Real shipping address (migration 030) -- a real saved address
    // (looked up fresh, then copied — never a live reference, so a
    // buyer later editing or deleting that saved address can never
    // silently change where this already-placed real order ships to),
    // a real inline one, or genuinely none yet for a real guest who
    // hasn't provided one (a real, honest "pending" state).
    if (addressId) {
      const { rows: savedRows } = await client.query(
        'SELECT * FROM buyer_addresses WHERE id = $1 AND buyer_id = $2',
        [addressId, userId]
      );
      if (savedRows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'That saved address was not found on your account.' });
      }
      const saved = savedRows[0];
      await client.query(
        `INSERT INTO order_addresses (order_id, recipient_name, phone, country, city, street_address, postal_code, state, national_address, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'saved_address')`,
        [orderId, saved.recipient_name, saved.phone, saved.country, saved.city, saved.street_address, saved.postal_code, saved.state, saved.national_address]
      );
    } else if (address) {
      await client.query(
        `INSERT INTO order_addresses (order_id, recipient_name, phone, country, city, street_address, postal_code, state, national_address, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'manual')`,
        [orderId, address.recipientName, address.phone, address.country, address.city, address.streetAddress, address.postalCode || null, address.state || null, address.nationalAddress || null]
      );
    }

    // The inspection hub cannot read Arabic: keep an ENGLISH version of the address beside the one the buyer typed (migration 094).
    await refreshEnglishAddress(orderId, { client, force: true });

    // Group items by supplier -> one supplier_sub_order per supplier.
    const bySupplier = {};
    for (const item of items) {
      const supplierId = productById[item.productId].supplier_id;
      (bySupplier[supplierId] ||= []).push(item);
    }

    // patch-card-payments: each supplier's lines. A card order keeps them until Amazon confirms the payment (payment/cardOrders.js):
    // no supplier sees it, no answer timer starts. Any other order gets its parts now, exactly as before.
    const lineGroups = Object.entries(bySupplier).map(([supplierId, supplierItems]) => ({
      supplierId,
      items: supplierItems.map((item) => ({
        productId: item.productId, quantity: item.quantity, unitPrice: buyerUnitPrices[item.productId],
        supplierUnitPriceCny: supplierUnitPriceCny(productById[item.productId]), shippingPlannedUsd: shippingPlannedUnitUsd[item.productId] ?? null,
        quotationId: quotationOf[item.productId] || null,
        ...(shipInfo[item.productId] || {}),      // patch-fast-delivery
      })),
    }));
    const supplierSubOrders = cardPayment ? [] : await card.insertSubOrders(client, orderId, lineGroups);
    if (cardPayment) await card.holdForPayment(client, orderId, lineGroups, paymentMethod, typeof req.body?.cartId === 'string' ? req.body.cartId : null);      // patch-card-basket: the basket keeps its lines until paid

    // Which car each part is for, read from the buyer's My Garage (the buyer does nothing new). It can never stop an order: see orderVehicles/record.js.
    // (a card order: when it is paid)
    if (!cardPayment) await recordOrderVehicles(client, { orderId, userId: userId || null });

    await client.query('COMMIT');
    // the held prices: the event, the buyer's "you saved" message (best-effort, never blocks the order)
    discountHold.afterOrder({ orderId, held: heldPrices }).catch((err) => console.error('[discount-hold] after-order step failed (non-fatal):', err.message));

    // REAL BUG FOUND AND FIXED HERE: this used to run AFTER the
    // response below, as a fire-and-forget follow-up alongside email/
    // notifications -- but unlike those, this has no slow external
    // network dependency (it's purely local DB work), and its own
    // result is genuinely, immediately user-visible: a real referrer
    // checking their own real referral status right after their
    // referred person's first real order would see stale data
    // (rewardsEarned still 0) for however long this took to run in
    // the background -- confirmed directly: a real, reproducible race,
    // 0 immediately after the real order, 1 after waiting a single
    // real second. Awaited here, before the response, so a real
    // client checking immediately afterward sees correct, already-
    // credited data every time.
    if (!cardPayment) try {      // patch-card-payments: a card order counts once it is paid
      await checkAndGrantReferralReward(userId || null);
    } catch (err) {
      // Logged, not fatal -- the order itself is real and already
      // committed; a real problem granting a reward should never
      // fail the real order placement itself.
      console.error('checkAndGrantReferralReward failed (non-fatal):', err.message);
    }

    // Real, confirmed fix for the "request a part we don't carry"
    // system (RFQ): a quote request only genuinely becomes 'ordered'
    // once a real order actually exists for one of its own real
    // priced items -- not merely when those items were added to a
    // real cart (adding to cart happens well before this real
    // address/payment step, and the buyer could still abandon it).
    // Awaited here, before the response, for the exact same real
    // reason the referral-reward check above is: a real buyer
    // checking "My Requests" immediately after placing this real
    // order should see it as ordered right away, not stale.
    if (!cardPayment) try {      // patch-card-payments: once paid
      const orderedProductIds = items.map((i) => i.productId);
      await db.query(
        `UPDATE quote_requests SET status = 'ordered'
         WHERE status = 'quoted' AND id IN (
           SELECT DISTINCT request_id FROM quote_request_items WHERE product_id = ANY($1::text[])
         )`,
        [orderedProductIds]
      );
    } catch (err) {
      console.error('Failed to mark a fulfilled quote request as ordered (non-fatal):', err.message);
    }

    // REAL BUG FOUND AND FIXED HERE, very likely the actual root cause
    // of an earlier real report of checkout being slow/appearing stuck
    // ("keeps loading") that was, at the time, attributed to a generic
    // network issue -- found for certain only once the SAME real
    // pattern was confirmed hanging a different endpoint
    // (hub/routes.js's own confirm-delivery handler) via an actual
    // person's own real Network tab showing a request stuck
    // "Pending" forever. The real order itself is already fully
    // committed at this point -- every real best-effort follow-up
    // below (low-stock alerts, referral reward, confirmation email)
    // used to run BEFORE the response was sent, meaning a slow or
    // unreachable SMTP server (no timeout was configured on the
    // transport itself until this same pass either) could hang the
    // real order-placement response indefinitely, even though the
    // order had already genuinely succeeded. Response now happens
    // FIRST; everything below runs as a genuine, real fire-and-forget
    // background task that can never delay or block it.
    res.status(201).json({
      id: orderId,
      userId: userId || null,
      guestEmail: guestEmail || null,
      isGuestOrder: !userId,
      status: cardPayment ? 'to_pay' : 'to_ship',
      ...(cardPayment ? { payment: { method: 'card', status: 'awaiting', minutes: card.MINUTES() } } : {}),      // patch-card-payments
      subtotal,
      discountAmount: discountUsd,
      shippingFee,
      promoCode: appliedPromoCode,
      total,
      currencyCode,
      supplierSubOrders,
    });

    (async () => {
      // Real, best-effort low-stock notification (migration 037) --
      // same after-commit pattern as every other real trigger here: a
      // genuine failure notifying a supplier should never roll back or
      // block the real order that already succeeded.
      for (const alert of lowStockAlerts) {
        try {
          const { rows: supplierUserRows } = await db.query('SELECT id FROM users WHERE supplier_id = $1 AND role = $2', [alert.supplierId, 'supplier']);
          if (supplierUserRows.length > 0) {
            await createNotification({
              userId: supplierUserRows[0].id,
              type: 'low_stock',
              title: 'Low stock alert',
              body: `${alert.name} is down to ${alert.newStock} unit${alert.newStock === 1 ? '' : 's'} (your alert threshold: ${alert.threshold}).`,
              linkType: 'product',
              linkId: alert.productId,
            });
            const { rows: supplierRows } = await db.query('SELECT email, name FROM users WHERE id = $1', [supplierUserRows[0].id]);
            if (supplierRows.length > 0 && supplierRows[0].email) {
              await sendTransactionalEmail({
                to: supplierRows[0].email,
                subject: `Low stock: ${alert.name}`,
                html: wrapEmailBody({
                  heading: 'Low stock alert',
                  bodyHtml: `Hi${supplierRows[0].name ? ` ${escapeHtml(supplierRows[0].name)}` : ''},<br><br><strong>${escapeHtml(alert.name)}</strong> is down to <strong>${alert.newStock}</strong> unit${alert.newStock === 1 ? '' : 's'} — at or below your alert threshold of ${alert.threshold}.<br><br>Update your stock levels in the supplier portal to keep this listing accurate.`,
                }),
                fallbackLogLabel: 'low-stock',
              });
            }
          }
        } catch (err) {
          console.error('[low-stock] Real notification failed (non-fatal):', err.message);
        }
      }


      // Real order confirmation email (new) -- same best-effort, after-
      // commit pattern as the referral check above: never blocks or rolls
      // back the real order that already succeeded. Real product names
      // fetched fresh here since the earlier SELECT never needed them.
      if (!cardPayment) try {      // patch-card-payments: a card order's confirmation is sent once it is paid
        let recipientEmail = guestEmail || null;
        let recipientName = null;
        if (userId) {
          const { rows: userRows } = await db.query('SELECT email, name FROM users WHERE id = $1', [userId]);
          if (userRows.length > 0) {
            recipientEmail = userRows[0].email;
            recipientName = userRows[0].name;
          }
        }
        if (recipientEmail) {
          const { rows: nameRows } = await db.query('SELECT id, name FROM products WHERE id = ANY($1::text[])', [productIds]);
          const nameById = Object.fromEntries(nameRows.map((r) => [r.id, r.name]));
          const emailItems = items.map((i) => ({ name: nameById[i.productId] || i.productId, quantity: i.quantity, price: buyerUnitPrices[i.productId] }));
          const lang = await emailLanguageForAddress(recipientEmail);
          const { html, text } = orderConfirmationEmail({ recipientName, orderId, items: emailItems, total, shippingFee, currencyCode, lang });
          await sendTransactionalEmail({ to: recipientEmail, subject: emailSubject('orderConfirmed', lang, { orderId }), html, text, fallbackLogLabel: 'order-confirmation' });
        }
      } catch (err) {
        console.error('Order confirmation email failed (non-fatal):', err.message);
      }
    })();
  } catch (err) {
    await client.query('ROLLBACK');
    // patch-race-fixes: the same order sent twice at the same moment (a retry): the second one finds the first instead of an error
    if (err.code === '23505' && idempotencyKey && String(err.constraint || err.message || '').includes('idempotency')) {
      const { rows: firstRows } = await db.query('SELECT id FROM orders WHERE idempotency_key = $1', [idempotencyKey]);
      if (firstRows.length > 0) return res.status(200).json({ id: firstRows[0].id, alreadyProcessed: true });
    }
    if (err.status) return res.status(err.status).json({ error: err.message, ...(err.apiCode ? { code: err.apiCode, ...err.apiDetails } : {}) });
    next(err);
  } finally {
    client.release();
  }
});

// GET /order/:id — GAP CLOSED (was previously fully open to anyone who
// guessed a sequential order ID). Access is now one of:
//   1. An admin (any order)
//   2. The order's own buyer, if logged in (order.buyer_id matches)
//   3. A guest, IF they supply the exact guestEmail the order was placed
//      with as a query param (?guestEmail=...) — a second factor beyond
//      just knowing/guessing the ID, matching the common "look up your
//      order by ID + email" pattern. This preserves the original
//      requirement (a guest-checkout buyer must be able to view their own
//      confirmation without an account) while closing the "anyone who
//      guesses LP-200901 sees a stranger's order" hole.
// Anyone else gets 404 (not 403) — same "don't confirm existence" pattern
// used elsewhere in this codebase (e.g. product-ownership checks).
// GET /order/me/annual-summary?year=YYYY (#30) -- real spend summary
// for one real buyer, aggregated from their own real order history.
// Defaults to the real current year. Excludes cancelled orders --
// real money never changed hands there, so counting them would
// overstate a real buyer's own real spend. Registered here,
// deliberately BEFORE the generic /:id route below -- Express
// matches routes in real registration order, and /:id would
// otherwise wrongly swallow "me" as if it were a real order ID.
// GET /order/ship-together?productIds=a,b,c   patch-two-country-orders: can these parts wait and ship together? Only when every supplier is in one
// country (parts from two countries never travel in one parcel). Gives the suppliers' countries (English and Arabic), no supplier names.
// patch-ship-together: allowed only when every supplier is in China; + allBy: the latest delivery date of the parts ("You'll get them all on …")
router.get('/ship-together', async (req, res, next) => {
  try {
    const ids = String(req.query.productIds || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200);
    const together = require('../shipTogether/service');
    const out = await together.checkProducts(ids);
    let allBy = null;
    if (out.allowed) {
      try { allBy = await together.latestDate(ids, await require('../deliveryEstimate/engine').resolveDestinationIsoCode(req)); } catch (err) { console.warn('[ship-together] date (non-fatal):', err.message); }
    }
    res.json({ ...out, allBy });
  } catch (err) {
    next(err);
  }
});

// patch-ship-together: "Ship what is here now" (admin): the parcels of a ship-together order at the hub no longer wait for the last one
router.post('/:id/ship-together/release', requireAuth, requireRole('admin'), requirePageAccess('orders'), require('../auth/middleware').requireFunction(['orders', 'shipTogether']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const done = await require('../shipTogether/service').release(req.params.id, req);
    if (!done) return res.status(409).json({ error: 'This order is not waiting to ship together.' });
    res.json({ released: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me/annual-summary', requireAuth, async (req, res, next) => {
  try {
    const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
    const { rows } = await db.query(
      `SELECT id, total, currency_code, placed_at FROM orders
       WHERE buyer_id = $1 AND status != 'cancelled' AND EXTRACT(YEAR FROM placed_at) = $2
       ORDER BY placed_at ASC`,
      [req.user.sub, year]
    );
    const totalSpent = rows.reduce((sum, o) => sum + Number(o.total), 0);
    res.json({
      year,
      orderCount: rows.length,
      totalSpent: Math.round(totalSpent * 100) / 100,
      currencyCode: rows[0]?.currency_code || 'USD',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', optionalAuth, requirePageAccessIfAdmin('orders'), async (req, res, next) => {
  try {
    const { rows: orderRows } = await db.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (orderRows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orderRows[0];

    const isAdmin = req.user && req.user.role === 'admin';
    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && req.query.guestEmail && sameEmail(req.query.guestEmail, order.guest_email);

    if (!isAdmin && !isOwningBuyer && !guestEmailMatches) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const answerWindowHours = isAdmin ? await adminAnswerWindowHours() : null;      // admin countdown: the supplier's time to answer (Orders > Rules)
    const { rows: subOrders } = await db.query(
      `SELECT so.id, so.supplier_id, so.status, so.tracking_number, so.hub_id, h.name AS hub_name, s.name AS supplier_name, s.country AS supplier_country,      -- patch-two-country-orders
              so.respond_by, so.accepted_at, so.escalated_at, so.refused_at, so.resend_count, so.awaiting_hub, so.direct_ship,
              so.no_answer_closed_at, so.cancelled_at, so.cancelled_by, so.cancel_reason, so.refund_needed_amount, so.refund_status, so.refund_issued_at
       FROM supplier_sub_orders so
       LEFT JOIN suppliers s ON s.id = so.supplier_id
       LEFT JOIN hubs h ON h.id = so.hub_id
       WHERE so.order_id = $1`,
      [req.params.id]
    );

    // Real supplier anonymization for a buyer, real name/id kept for
    // admin (business decision, confirmed directly: a buyer should
    // never see a real supplier's name -- or their real internal ID,
    // which could otherwise let a buyer correlate suppliers across
    // separate orders -- anywhere in the app). Scoped to THIS one
    // order's own distinct suppliers -- see shared/
    // supplierAnonymize.js's own header comment for the full real
    // numbering scheme.
    const supplierLabelMap = buildSupplierLabelMap(subOrders.map((so) => so.supplier_id), req.params.id);
    const returnWindowDays = await readReturnWindowDays(db);      // the admin's return window: whether each part can still be returned

    const supplierSubOrders = [];
    for (const so of subOrders) {
      const { rows: items } = await db.query(
        `SELECT oli.product_id, oli.quantity, oli.unit_price, p.name, p.name_ar, ${CAR_COLUMNS}
         FROM order_line_items oli JOIN products p ON p.id = oli.product_id
         ${CAR_JOIN}
         WHERE oli.sub_order_id = $1`,
        [so.id]
      );
      // Real primary product image per item (new) -- closes a real
      // gap: no image field existed here at all before, only plain
      // name/quantity/price data. Reuses the exact same real
      // primary-image definition (first by real sort_order) already
      // established for cart's own identical gap earlier this
      // session -- see cart/routes.js's own comment for why.
      const itemsWithImages = await Promise.all(items.map(async (i) => {
        const { rows: imageRows } = await db.query('SELECT url FROM product_images WHERE product_id = $1 ORDER BY sort_order LIMIT 1', [i.product_id]);
        return { productId: i.product_id, name: isAdmin ? i.name : buyerName(i, req.query.lang), quantity: i.quantity, unitPrice: order.replacement_of && !isAdmin ? 0 : Number(i.unit_price), imageUrl: imageRows[0]?.url || null };
      }));

      // The hub's leg of the journey, if this sub-order has reached the
      // "shipped to hub" point yet — see migration 011's header comment
      // for why this is a genuinely separate leg from the supplier's own
      // status above, not the same thing.
      let hubShipment = null;
      // The hub -> BUYER tracking number: the one the hub entered when it shipped the parcel onward. This is the number a
      // buyer can actually track. (so.tracking_number is the SUPPLIER'S number for the leg supplier -> hub.)
      let hubTrackingNumber = null;
      const { rows: shipmentRows } = await db.query('SELECT * FROM hub_shipments WHERE sub_order_id = $1', [so.id]);
      if (shipmentRows.length > 0) {
        const shipment = shipmentRows[0];
        const { rows: events } = await db.query(
          `SELECT hse.*, u.email AS performed_by_email, u.name AS performed_by_name, u.avatar_url AS performed_by_avatar      -- patch-flags-simple
           FROM hub_shipment_events hse LEFT JOIN users u ON u.id = hse.performed_by
           WHERE hse.shipment_id = $1 ORDER BY hse.created_at ASC`,
          [shipment.id]
        );
        const eventsWithPhotos = [];
        const shippedEvent = [...events].reverse().find((e) => e.step === 'shipped_to_buyer');
        hubTrackingNumber = shippedEvent ? shippedEvent.tracking_number : null;
        for (const e of events) {
          // Returning or discarding a faulty unit (migration 091) is internal logistics between the hub and the supplier:
          // its return tracking number and notes are not for the buyer.
          if (!isAdmin && (e.step === 'returned_to_supplier' || e.step === 'discarded_at_hub')) continue;
          const { rows: photos } = await db.query('SELECT url FROM hub_shipment_photos WHERE event_id = $1 ORDER BY sort_order', [e.id]);
          eventsWithPhotos.push({
            step: e.step, notes: e.notes, trackingNumber: e.tracking_number,
            performedBy: isAdmin ? e.performed_by_email : null, createdAt: e.created_at,      // patch-flags-simple: the hub person's email is for Leap only
            performer: isAdmin && e.performed_by ? { name: e.performed_by_name || null, email: e.performed_by_email || null, avatarUrl: e.performed_by_avatar || null } : null,
            photos: photos.map((p) => p.url),
          });
        }
        // Delivery proof photos sent by the courier through the label's link (migration 096), or null. Admin also gets who sent them.
        const deliveryProofData = await loadProofForShipment(shipment.id, { forAdmin: isAdmin });
        // Admin also gets every "couldn't deliver"; the BUYER gets the code to give the driver (while it is on its way) and the latest attempt (migration 120).
        hubShipment = { id: shipment.id, status: shipment.status, updatedAt: shipment.updated_at, events: eventsWithPhotos, deliveryProof: deliveryProofData, ...(isAdmin ? { resolution: shipment.resolution || null, resolvedAt: shipment.resolved_at || null, deliveryAttempts: await loadAttemptsForShipment(shipment.id) } : await buyerDeliveryInfo(shipment)) };
      }

      supplierSubOrders.push({
        subOrderId: so.id,
        supplierId: isAdmin ? so.supplier_id : null,
        supplierName: isAdmin ? so.supplier_name : supplierLabelMap.get(so.supplier_id),
        supplierCountry: isAdmin ? so.supplier_country || null : null,      // patch-two-country-orders: the flag beside the supplier (admin)
        status: so.status,
        // Admin keeps the supplier's number here (and gets the hub's separately); everyone else -- buyers, guests -- gets the
        // hub's number, empty until the hub has shipped it. The supplier's domestic number is never shown to a buyer.
        trackingNumber: isAdmin ? so.tracking_number : hubTrackingNumber,
        hubTrackingNumber,
        hubId: so.hub_id,
        hubName: so.hub_name,
        hubShipment,
        // patch-buyer-fault-tracking: checking / problem / replaced (replacementOrderId) / refunding / refunded / closed, for the buyer's order page
        faultOutcome: shipmentRows.length ? (await require('../tracking/faultStory').faultStory(db, so.id, shipmentRows[0])).outcome : null,
        // Can this part still be returned? (cancelled: no; not delivered: yes; delivered: until the delivery date plus the admin's return window)
        ...returnState({ subOrderStatus: so.status, orderStatus: order.status, deliveredAt: shipmentRows[0]?.delivered_at || null, windowDays: returnWindowDays }),
        items: itemsWithImages,
        // Admin countdown (in this part's card): the supplier still has to accept or refuse it by respondBy.
        ...(isAdmin ? { answerWaiting: isAwaitingAnswer(so), respondBy: so.respond_by || null, answerWindowHours, timesSent: (so.resend_count || 0) + 1, awaitingHub: Boolean(so.awaiting_hub), directShip: Boolean(so.direct_ship) } : {}),      // patch-direct-inspection
        // Admin: may Leap still cancel this part (Order page > Cancel), and if it was cancelled: by whom, when, why, and its refund (migration 145).
        ...(isAdmin ? {
          cancellable: isSubOrderCancellable(so.status, shipmentRows[0]?.status || null),
          cancelledBy: so.status !== 'cancelled' ? null : so.cancelled_by || (so.refused_at ? 'supplier' : so.no_answer_closed_at ? 'no_answer' : 'buyer'),
          cancelledAt: so.cancelled_at || so.refused_at || so.no_answer_closed_at || null,
          cancelReason: so.cancel_reason || null,
          refundAmount: so.refund_needed_amount == null ? null : Number(so.refund_needed_amount),
          refundStatus: so.refund_status || null,
          refundedAt: so.refund_issued_at || null,
        } : {}),
      });
    }

    if (!isAdmin) await require('../returns/returnLimits').decorateOrder(db, order, supplierSubOrders);      // patch-return-limits: each part's return (steps, View, Cancel) or a note about the limits

    // Real shipping address status (migration 030) -- null means a
    // real, honest "pending address" state, not a silently missing one.
    await ensureEnglishAddress(req.params.id); // an order from before migration 094 gets its English version the first time it is read
    const { rows: addressRows } = await db.query('SELECT * FROM order_addresses WHERE order_id = $1', [req.params.id]);
    let addressEnglish = addressRows.length > 0 ? toEnglishDto(addressRows[0]) : null;
    // patch-address-check-done: shipped or delivered, the "check your address in English" box is no longer shown (the buyer's app and site show it
    // only for source 'auto'); the admin still sees the real source.
    if (addressEnglish && await englishAddressTooLate(req.params.id)) addressEnglish = { ...addressEnglish, ...(isAdmin ? {} : { source: 'locked' }), locked: true };
    const address = addressRows.length > 0 ? {
      recipientName: addressRows[0].recipient_name,
      phone: addressRows[0].phone,
      country: addressRows[0].country,
      city: addressRows[0].city,
      streetAddress: addressRows[0].street_address,
      postalCode: addressRows[0].postal_code,
      source: addressRows[0].source,
    } : null;

    // The quotations this order came from (migration 141): parts ordered from a quotation in the basket, or a quotation whose shares were all confirmed.
    const { rows: fromQuotations } = await db.query(
      `SELECT id, party_name, party_type FROM quotations WHERE order_id = $1
          OR id IN (SELECT oli.quotation_id FROM order_line_items oli JOIN supplier_sub_orders so ON so.id = oli.sub_order_id WHERE so.order_id = $1 AND oli.quotation_id IS NOT NULL)
       ORDER BY id`, [order.id]);
    res.json({
      quotations: fromQuotations.map((q) => ({ id: q.id, partyName: q.party_name, partyType: q.party_type })),
      id: order.id,
      // A free replacement for a faulty unit (migration 095): numbered from the order the buyer paid for, e.g. LP-200934-R1.
      isReplacement: Boolean(order.replacement_of),
      replacementOf: order.replacement_of || null,
      userId: order.buyer_id,
      guestEmail: order.guest_email,
      isGuestOrder: !order.buyer_id,
      status: order.status,
      displayStatus: buyerSafeDisplayStatus(await computeDisplayStatus(order.id), isAdmin),
      ...(await partsDeliveredOf(order.id)),      // patch-photo-progress
      total: Number(order.total),
      discountAmount: Number(order.discount_amount || 0),
      shippingFee: Number(order.shipping_fee || 0),
      promoCode: order.promo_code,
      currencyCode: order.currency_code,
      waitForAllShipments: Boolean(order.wait_for_all_shipments) && new Set(subOrders.map((s) => String(s.supplier_country || '').trim().toLowerCase())).size <= 1,      // patch-two-country-orders: never "together" across countries
      shipTogether: await require('../shipTogether/service').statusOf(order.id),      // patch-ship-together: where the one delivery stands (null: not one)
      placedAt: order.placed_at,
      address,
      addressEnglish, // the same address in English letters, for the inspection hub (migration 094); source 'auto' = not yet confirmed by anyone
      supplierSubOrders,
      // patch-card-payments: how the order is paid, and (until it is) its lines
      payment: card.paymentSummary(order, (await db.query('SELECT * FROM payment_transactions WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id])).rows[0]),
      pendingItems: order.payment_status === 'awaiting' ? await card.pendingItems(order) : [],
    });
  } catch (err) {
    next(err);
  }
});

// GET /order — buyers see only their own orders; admins see all.
// This previously returned every order in the system to anyone who called
// it (including guest emails) — fixed as part of adding real auth.
//
// REAL BUG FOUND AND FIXED HERE: orders.status is set to 'to_ship' at
// creation (see POST / above) and NEVER updated again anywhere in this
// codebase, no matter how far the real shipment actually progresses --
// the real progress lives on each supplier_sub_orders row instead (see
// PATCH /supplier/me/orders/:id). Building status filter tabs directly
// on the frozen orders.status column would have shown everything under
// one tab forever -- not a real filter. Fixed by computing a real
// DERIVED display status from the order's actual real sub-order
// progress (and real return_cases), rather than trusting the stale
// stored column.
//
// CONFIRMED SCOPE: only 3 of the 5 originally-requested tabs have a
// real system behind them today -- 'to_pay' has no meaning yet (no
// real payment capture exists; every order is already placed the
// moment it's created) and 'to_review' has no meaning yet (no review
// system exists). Both real gaps, not silently faked here -- see
// services/api/README.md for the fuller discussion. Only 'to_ship',
// 'shipped', and 'returns' are computed and filterable today.
// Buyers are never shown "dispute": a flagged shipment is a quality check Leap is handling (the buyer sees the return case
// that was opened for them), not a quarrel with them. Admin keeps the real value so its Dispute filter still works.
// This only matters for flags from before return cases were opened automatically; any order with a return case already
// displays as 'returns'. 'to_ship' is the neutral "still being prepared" status.
function buyerSafeDisplayStatus(status, isAdmin) {
  return !isAdmin && status === 'dispute' ? 'to_ship' : status;
}

// patch-photo-progress: how many of the order's parts (cancelled ones left out) have been delivered, for "Delivered partially · 1 of 2".
async function partsDeliveredOf(orderId) {
  const { rows: [r] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE so.status <> 'cancelled')::int AS total,
            COUNT(*) FILTER (WHERE so.status <> 'cancelled' AND hs.status = 'delivered')::int AS delivered
     FROM supplier_sub_orders so LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id WHERE so.order_id = $1`, [orderId]);
  return { partsDelivered: r ? r.delivered : 0, partsTotal: r ? r.total : 0 };
}

// patch-admin-launch-ready: the same three answers as computeDisplayStatus, partsDeliveredOf and computeHubStatus, for a whole list in 2 queries.
// The Orders page (and the Overview) read every order every 5 seconds: it was 5 queries per order, all at once (5,000 orders -> 25,000).
// (FAULT_HUB is declared above)
function displayStatusFrom(orderStatus, subOrders, hasReturn) {
  if (orderStatus === 'to_pay') return 'to_pay';
  if (orderStatus === 'cancelled' || (subOrders.length > 0 && subOrders.every((so) => so.status === 'cancelled'))) return 'cancelled';
  if (hasReturn) return 'returns';
  { const live = subOrders.filter((so) => so.status !== 'cancelled'); if (live.length > 0 && live.every((so) => so.hub_status === 'delivered')) return 'delivered'; }
  if (subOrders.some((so) => FAULT_HUB.includes(so.hub_status) && !so.flag_resolved_at)) return 'dispute';
  if (subOrders.some((so) => FAULT_HUB.includes(so.hub_status) && so.flag_resolved_at)) return 'returns';
  return subOrders.some((so) => ['shipped_to_buyer', 'delivered'].includes(so.hub_status)) ? 'shipped' : 'to_ship';
}
function hubStatusFrom(subOrders) {
  const rows = subOrders.filter((so) => so.has_hub).map((so) => ({ status: FAULT_HUB.includes(so.hub_status) && so.flag_resolved_at ? 'closed' : so.hub_status }));
  if (rows.length === 0) return null;
  let least = null; let leastIdx = Infinity;
  for (const row of rows) {
    const idx = STATUS_ORDER.indexOf(row.status);
    const eff = idx === -1 ? STATUS_ORDER.length : idx;
    if (eff < leastIdx) { leastIdx = eff; least = row.status; }
  }
  return least;
}
async function batchOrderStatuses(orders) {
  const out = new Map();
  if (!orders.length) return out;
  const ids = orders.map((o) => String(o.id));
  const [{ rows: subs }, { rows: rets }] = await Promise.all([
    db.query(
      `SELECT so.order_id, so.status, hs.status AS hub_status, hs.resolved_at AS flag_resolved_at, (hs.id IS NOT NULL) AS has_hub
       FROM supplier_sub_orders so LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
       WHERE so.order_id::text = ANY($1::text[])`, [ids]),
    db.query("SELECT DISTINCT order_id FROM return_cases WHERE order_id::text = ANY($1::text[]) AND status <> 'cancelled'", [ids]),
  ]);
  const subsOf = new Map(); subs.forEach((s) => { const k = String(s.order_id); if (!subsOf.has(k)) subsOf.set(k, []); subsOf.get(k).push(s); });
  const withReturn = new Set(rets.map((r) => String(r.order_id)));
  for (const o of orders) {
    const list = subsOf.get(String(o.id)) || [];
    const live = list.filter((so) => so.status !== 'cancelled');
    out.set(String(o.id), {
      displayStatus: displayStatusFrom(o.status, list, withReturn.has(String(o.id))),
      parts: { partsDelivered: live.filter((so) => so.hub_status === 'delivered').length, partsTotal: live.length },
      hubStatus: hubStatusFrom(list),
    });
  }
  return out;
}

async function computeDisplayStatus(orderId) {
  // Confirmed via a real, systematic audit: the previous version here
  // checked supplier_sub_orders.status directly, but nothing in the
  // entire real codebase ever sets that field to 'delivered' -- only
  // hub_shipments.status is, when the hub genuinely confirms delivery.
  // This meant the function could never actually return 'delivered'
  // at all, and 'shipped' fired the moment a supplier shipped to the
  // hub (an internal step), not when the hub actually shipped to the
  // buyer. Now joins each real sub-order to its own real hub shipment
  // status instead.
  const { rows: subOrders } = await db.query(
    `SELECT so.status,
            (SELECT hs.status FROM hub_shipments hs WHERE hs.sub_order_id = so.id) AS hub_status,
            (SELECT hs.resolved_at FROM hub_shipments hs WHERE hs.sub_order_id = so.id) AS flag_resolved_at
     FROM supplier_sub_orders so
     WHERE so.order_id = $1`,
    [orderId]
  );
  // An order that is OVER for good: cancelled, or every one of its parts is (for example the only supplier refused it and nobody else could supply it). It has no shipment, so without this it fell through to "to_ship".
  const { rows: orderRows } = await db.query('SELECT status FROM orders WHERE id = $1', [orderId]);
  if (orderRows[0]?.status === 'to_pay') return 'to_pay';      // patch-card-payments: waiting for the card payment
  if (orderRows[0]?.status === 'cancelled' || (subOrders.length > 0 && subOrders.every((so) => so.status === 'cancelled'))) return 'cancelled';
  const { rows: returnCases } = await db.query("SELECT id FROM return_cases WHERE order_id = $1 AND status <> 'cancelled' LIMIT 1", [orderId]);      // patch-return-limits: a cancelled return no longer makes the order "Returns"

  // A real return case in progress is what a buyer cares about most for
  // this order right now, regardless of the underlying shipment status
  // -- takes priority over shipped/to_ship/delivered.
  if (returnCases.length > 0) return 'returns';

  // An order with zero real sub-orders yet (a real edge case -- rows
  // can be empty right after checkout, before supplier sub-orders are
  // created) must NOT be treated as "every sub-order delivered" by an
  // Array.every() on an empty array vacuously returning true.
  { const live = subOrders.filter((so) => so.status !== 'cancelled'); if (live.length > 0 && live.every((so) => so.hub_status === 'delivered')) return 'delivered'; }      // patch-photo-progress: a cancelled part no longer stops "Delivered"

  // Confirmed with the person: a real flagged hub shipment (a quality
  // issue caught before it ever reached the buyer) surfaces as a real
  // dispute -- matches the mobile app's own already-confirmed
  // _buyerFacingStage logic exactly.
  // 'returned_to_supplier' / 'discarded_at_hub' (migration 091) are a confirmed fault whose unit has left the hub:
  // still a dispute for the buyer until the case is closed.
  const faultStatuses = ['flagged', 'returned_to_supplier', 'discarded_at_hub'];
  if (subOrders.some((so) => faultStatuses.includes(so.hub_status) && !so.flag_resolved_at)) return 'dispute';
  // A flag the platform has CLOSED (by hand, or because the refund / replacement is done) is no longer an open dispute: it used to stay 'dispute'
  // for ever, because the shipment keeps its "flagged" status. The order ended through the fault path, so it counts as a return.
  if (subOrders.some((so) => faultStatuses.includes(so.hub_status) && so.flag_resolved_at)) return 'returns';

  // Multi-supplier orders can have genuinely MIXED real progress (one
  // hub-shipped, one still at the hub) -- if ANY real part has
  // genuinely shipped to the buyer or been delivered, the order counts
  // as real progress having happened, so it shows as 'shipped' rather
  // than still 'to_ship'.
  const anyShippedOrFurther = subOrders.some((so) => ['shipped_to_buyer', 'delivered'].includes(so.hub_status));
  return anyShippedOrFurther ? 'shipped' : 'to_ship';
}

// Confirmed with the person: a genuinely separate, more granular
// status from computeDisplayStatus above -- that one stays untouched
// (still used by the buyer-facing app, which correctly only needs
// the coarse to_ship/shipped/delivered/returns buckets). This one
// exposes the real, detailed hub_shipments workflow specifically for
// the admin portal. When an order has real shipments from multiple
// suppliers at different real stages, shows the least-advanced one
// -- the order genuinely isn't done with a stage until every part
// catches up. Null when no real hub shipment exists yet for this
// order at all (too early -- not a fabricated default).
async function computeHubStatus(orderId) {
  const { rows } = await db.query(
    `SELECT hs.status, hs.resolved_at
     FROM hub_shipments hs
     JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
     WHERE so.order_id = $1`,
    [orderId]
  );
  if (rows.length === 0) return null;
  // A flagged shipment whose flag has been CLOSED (resolved) reads 'closed': the admin's "Disputes" tab and hub-status chip used to keep showing it as an open flag.
  for (const row of rows) { if (['flagged', 'returned_to_supplier', 'discarded_at_hub'].includes(row.status) && row.resolved_at) row.status = 'closed'; }      // + returned / discarded (patch-orders-fault-done)
  let leastAdvanced = null;
  let leastAdvancedIdx = Infinity;
  for (const row of rows) {
    // Real terminal statuses ('delivered', 'flagged') aren't in
    // STATUS_ORDER at all -- treated as maximally advanced here, so
    // they never incorrectly win as the "least advanced" one over a
    // real, still-in-progress sibling shipment.
    const idx = STATUS_ORDER.indexOf(row.status);
    const effectiveIdx = idx === -1 ? STATUS_ORDER.length : idx;
    if (effectiveIdx < leastAdvancedIdx) {
      leastAdvancedIdx = effectiveIdx;
      leastAdvanced = row.status;
    }
  }
  return leastAdvanced;
}

// How far one supplier part has come, from the order being placed (0) to delivered (6).
const ORDER_STEPS = ['Placed', 'Supplier accepted', 'Shipped to hub', 'At hub', 'Inspected & packed', 'Shipped to buyer', 'Delivered'];
// patch-orders-fault-done: a part the hub found a problem with is DONE once its case is finished (replacement delivered, refund marked, or closed
// by hand): it no longer keeps the order at "At hub" (50%) and "not delivered" for ever.
const FAULT_HUB = ['flagged', 'returned_to_supplier', 'discarded_at_hub'];
async function faultEndingsByOrder(orderIds) {
  const out = {};
  if (!orderIds.length) return out;
  const { rows } = await db.query(
    `SELECT so.order_id, so.status AS part_status, (to_jsonb(so) ->> 'refused_at') IS NOT NULL AS refused, hs.status AS hub_status, hs.resolved_at,
            fc.outcome, fc.replacement_order_id
     FROM supplier_sub_orders so
     LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
     LEFT JOIN LATERAL (SELECT f.outcome, f.replacement_order_id FROM fault_cases f WHERE f.sub_order_id = so.id ORDER BY f.created_at DESC LIMIT 1) fc ON true
     WHERE so.order_id = ANY($1::text[])`,
    [orderIds]
  );
  for (const r of rows) {
    const e = out[r.order_id] || (out[r.order_id] = { active: 0, done: 0, endings: [], problem: false });
    if (r.part_status === 'cancelled' || (r.refused && r.part_status !== 'pending')) continue;      // patch-leap-decides-share: a refusal waiting for Leap is still live
    e.active++;
    const fault = FAULT_HUB.includes(r.hub_status);
    if (fault && r.resolved_at) {
      e.done++;
      e.endings.push(r.outcome === 'replacement' && r.replacement_order_id ? { kind: 'replaced', orderId: r.replacement_order_id } : r.outcome === 'refund' ? { kind: 'refunded' } : { kind: 'closed' });
    } else if (fault) e.problem = true;
    else if (r.hub_status === 'delivered') e.done++;
  }
  for (const e of Object.values(out)) {
    const kinds = e.endings.map((x) => x.kind);
    e.finished = e.active > 0 && e.done === e.active && e.endings.length > 0;
    e.ending = !e.finished ? null : kinds.includes('replaced') ? 'replaced' : kinds.includes('refunded') ? 'refunded' : 'closed';
    e.replacementOrderIds = e.endings.filter((x) => x.kind === 'replaced').map((x) => x.orderId);
  }
  return out;
}
function orderPartStep(partStatus, hubStatus) {
  if (hubStatus === 'delivered') return 6;
  if (hubStatus === 'shipped_to_buyer') return 5;
  if (hubStatus === 'inspected' || hubStatus === 'packed') return 4;
  if (hubStatus === 'received' || hubStatus === 'opened' || hubStatus === 'flagged' || hubStatus === 'returned_to_supplier' || hubStatus === 'discarded_at_hub') return 3;
  if (partStatus === 'shipped' || partStatus === 'delivered') return 2;
  if (partStatus === 'preparing') return 1;
  return 0;
}
/** The admin list's extra fields: buyerName, progress { step, percent, label, cancelled, flagged }, assigned { done, of }. */
function adminListExtras(o, p, buyerNames, f = null) {
  const cancelled = o.status === 'cancelled' || !p || p.active === 0;
  const step = cancelled ? 0 : Math.min(...p.steps);
  let label = cancelled ? 'Cancelled' : ORDER_STEPS[step];
  if (!cancelled && f && step === ORDER_STEPS.length - 1 && f.endings.length) {
    const kinds = f.endings.map((x) => x.kind);
    const ending = kinds.includes('replaced') ? `Replaced → ${f.replacementOrderIds.join(', ')}` : kinds.includes('refunded') ? 'Refunded' : 'Closed';
    label = f.endings.length === f.active ? ending : `Delivered · ${ending}`;
  } else if (!cancelled && f && f.problem && step === 3) label = 'Problem at hub';
  return {
    buyerName: o.buyer_id ? (buyerNames[o.buyer_id] || null) : null,
    progress: { step, percent: cancelled ? 0 : Math.round((step / (ORDER_STEPS.length - 1)) * 100), label, cancelled, flagged: Boolean(p && p.flagged) || Boolean(f && f.problem), ended: f && f.finished ? f.ending : null },
    assigned: { done: p ? p.assigned : 0, of: p ? p.active : 0 },
  };
}

router.get('/', requireAuth, requirePageAccessIfAdmin('orders'), async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const { rows } = isAdmin
      ? await db.query('SELECT * FROM orders ORDER BY placed_at DESC')
      : await db.query('SELECT * FROM orders WHERE buyer_id = $1 ORDER BY placed_at DESC', [req.user.sub]);

    // Real supplier names on the list view for admin, real
    // anonymized labels for a buyer (business decision, confirmed
    // directly: a buyer should never see a real supplier's name
    // anywhere in the app -- see shared/supplierAnonymize.js's own
    // header comment for the full real numbering scheme). One real
    // batch query for every fetched order's real distinct suppliers,
    // rather than a separate query per order (which would be a real
    // N+1 problem on a buyer with a long real order history).
    const orderIds = rows.map((o) => o.id);
    const suppliersByOrder = {};
    if (orderIds.length > 0) {
      const { rows: supplierRows } = await db.query(
        `SELECT DISTINCT sso.order_id, sso.supplier_id, s.name, s.country
         FROM supplier_sub_orders sso
         JOIN suppliers s ON s.id = sso.supplier_id
         WHERE sso.order_id = ANY($1::text[])`,
        [orderIds]
      );
      for (const row of supplierRows) {
        if (!suppliersByOrder[row.order_id]) suppliersByOrder[row.order_id] = [];
        suppliersByOrder[row.order_id].push({ supplierId: row.supplier_id, name: row.name, country: row.country || null });
      }
    }

    // Admin list (new): the buyer's name, how far each order has come (the step its SLOWEST supplier part has reached, 0-6), and
    // whether every part has a hub. Cancelled and refused parts are left out. One query for all the orders.
    const progressByOrder = {};
    const statusByOrder = {};      // patch-supplier-status
    const answerByOrder = {};
    const answerWindow = isAdmin ? await adminAnswerWindowHours() : null;
    const buyerNames = {};
    if (isAdmin && orderIds.length > 0) {
      const { rows: parts } = await db.query(
        `SELECT so.order_id, so.status AS part_status, so.hub_id, (to_jsonb(so) ->> 'refused_at') IS NOT NULL AS refused,
                so.respond_by, so.accepted_at, so.escalated_at, so.refused_at, so.awaiting_hub, so.direct_ship,
                so.refusal_request_status, (SELECT COALESCE(st.name, st.email) FROM users st WHERE st.id = so.refusal_staff_id) AS refusal_staff_name,      -- patch-leap-decides-share
                hs.status AS hub_status, hs.resolved_at,
                so.tracking_number, hs.created_at AS hub_created_at, hs.updated_at AS hub_updated_at,
                di.status AS di_status, di.submitted_at AS di_submitted_at, di.decided_at AS di_decided_at, di.rounds AS di_rounds,
                sup.name AS supplier_name, sup.country AS supplier_country
         FROM supplier_sub_orders so
         LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
         LEFT JOIN direct_inspections di ON di.sub_order_id = so.id
         LEFT JOIN suppliers sup ON sup.id = so.supplier_id
         WHERE so.order_id = ANY($1::text[])`,
        [orderIds]
      );
      for (const p of parts) {
        // patch-supplier-status: the supplier's latest step for the admin list's "Supplier status" column (the part that most needs attention wins)
        { const st = supplierStep(p); if (st) { const cur = statusByOrder[p.order_id]; if (!cur) statusByOrder[p.order_id] = { ...st, parts: 1 }; else { cur.parts++; if (st.rank < cur.rank) Object.assign(cur, st); } } }
        { const st = supplierStep(p); if (st) { const e = statusByOrder[p.order_id]; (e.list || (e.list = [])).push({ kind: st.kind, staff: st.staff || null, name: p.supplier_name || null, country: p.supplier_country || null }); } }      // patch-photo-progress: every supplier's own step
        const e = progressByOrder[p.order_id] || (progressByOrder[p.order_id] = { steps: [], assigned: 0, active: 0, flagged: false });
        // Admin countdown: the soonest time a supplier of this order still has to answer by, and how many parts are waiting.
        if (isAwaitingAnswer({ ...p, status: p.part_status })) {
          const a = answerByOrder[p.order_id] || (answerByOrder[p.order_id] = { dueAt: null, waiting: 0 });
          a.waiting++;
          if (!a.dueAt || new Date(p.respond_by) < new Date(a.dueAt)) a.dueAt = p.respond_by;
        }
        if (p.awaiting_hub && p.part_status === 'pending') { const a = answerByOrder[p.order_id] || (answerByOrder[p.order_id] = { dueAt: null, waiting: 0 }); a.hubWait = (a.hubWait || 0) + 1; }      // patch-hub-first
        if (p.part_status === 'cancelled' || (p.refused && p.part_status !== 'pending')) continue;      // patch-leap-decides-share: a refusal waiting for Leap is not "Cancelled"
        e.active++;
        if (p.hub_id || p.direct_ship) e.assigned++;      // straight to the buyer: no hub to assign (patch-direct-inspection)
        if (p.hub_status === 'flagged' && !p.resolved_at) e.flagged = true;
        e.steps.push(p.resolved_at && FAULT_HUB.includes(p.hub_status) ? ORDER_STEPS.length - 1 : orderPartStep(p.part_status, p.hub_status));      // a finished fault case = done
      }
      const buyerIds = [...new Set(rows.map((o) => o.buyer_id).filter(Boolean))];
      if (buyerIds.length > 0) {
        const { rows: users } = await db.query('SELECT id, name, email FROM users WHERE id::text = ANY($1::text[])', [buyerIds.map(String)]);
        for (const u of users) buyerNames[u.id] = u.name || u.email;
      }
    }

    // The parts of each order, for the buyer's order cards: how many, and the first 3 photos (each part's first photo). One query for all the orders.
    const partsByOrder = {};
    if (orderIds.length > 0) {
      const { rows: lineRows } = await db.query(
        `SELECT so.order_id, oli.quantity,
                (SELECT pi.url FROM product_images pi WHERE pi.product_id = oli.product_id ORDER BY pi.sort_order LIMIT 1) AS photo
         FROM order_line_items oli JOIN supplier_sub_orders so ON so.id = oli.sub_order_id
         WHERE so.order_id = ANY($1::text[]) ORDER BY so.order_id, oli.id`,
        [orderIds]
      );
      for (const l of lineRows) {
        const e = partsByOrder[l.order_id] || (partsByOrder[l.order_id] = { lineCount: 0, itemCount: 0, photos: [] });
        e.lineCount += 1;
        e.itemCount += Number(l.quantity) || 0;
        if (e.photos.length < 3) e.photos.push(l.photo || null);
      }
    }

    // patch-order-flags: the admin list shows the flag of the delivery country and of each supplier's country
    const flagIso = (name) => (() => { const v = String(name || '').trim(); return require('../shared/countries').isoCodeForName(v) || (/^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : null); })();
    const deliveryByOrder = {};
    if (isAdmin && orderIds.length > 0) {
      const { rows: addrRows } = await db.query('SELECT order_id, country, city FROM order_addresses WHERE order_id::text = ANY($1::text[])', [orderIds.map(String)]);
      for (const a of addrRows) deliveryByOrder[a.order_id] = { country: a.country || null, city: a.city || null, isoCode: flagIso(a.country) };
    }
    const endingsByOrder = await faultEndingsByOrder(orderIds);      // patch-orders-fault-done
    const statusOf = await batchOrderStatuses(rows);      // patch-admin-launch-ready: 2 queries for the whole list
    const withDisplayStatus = await Promise.all(rows.map(async (o) => {
      const suppliers = suppliersByOrder[o.id] || [];
      // Real per-order anonymization (new) -- scoped to THIS order's
      // own distinct suppliers, not a globally stable anonymous ID; a
      // buyer isn't meant to recognize "the same real supplier as my
      // last order" either.
      const labelMap = buildSupplierLabelMap(suppliers.map((s) => s.supplierId), o.id);
      return {
        id: o.id,
        userId: o.buyer_id,
        guestEmail: o.guest_email,
        status: o.status,
        displayStatus: buyerSafeDisplayStatus(statusOf.get(String(o.id)).displayStatus, isAdmin),      // patch-admin-launch-ready
        ...statusOf.get(String(o.id)).parts,      // patch-photo-progress      // patch-admin-launch-ready
        hubStatus: isAdmin ? statusOf.get(String(o.id)).hubStatus : null,      // patch-admin-launch-ready
        total: Number(o.total),
        currencyCode: o.currency_code,
        placedAt: o.placed_at,
        // the order card: how many parts (lines and pieces) and up to 3 photos
        lineCount: (partsByOrder[o.id] || {}).lineCount || (Array.isArray(o.pending_lines) ? o.pending_lines.reduce((n, g) => n + (g.items || []).length, 0) : 0),
        itemCount: (partsByOrder[o.id] || {}).itemCount || (Array.isArray(o.pending_lines) ? o.pending_lines.reduce((n, g) => n + (g.items || []).reduce((m, i) => m + (Number(i.quantity) || 0), 0), 0) : 0),
        payment: card.paymentSummary(o, null),      // patch-card-payments
        photos: (partsByOrder[o.id] || {}).photos || [],
        supplierNames: isAdmin ? suppliers.map((s) => s.name) : suppliers.map((s) => labelMap.get(s.supplierId)),
        // 'replaced' / 'refunded' / 'closed' once every part is done and at least one ended through a hub-found fault (patch-orders-fault-done)
        faultEnding: endingsByOrder[o.id]?.ending || null,
        replacementOrderIds: endingsByOrder[o.id]?.ending ? endingsByOrder[o.id].replacementOrderIds : [],
        ...(isAdmin ? adminListExtras(o, progressByOrder[o.id], buyerNames, endingsByOrder[o.id] || null) : {}),
        ...(isAdmin ? { answerDueAt: answerByOrder[o.id]?.dueAt || null, answerWaiting: answerByOrder[o.id]?.waiting || 0, answerWindowHours: answerWindow, awaitingHub: answerByOrder[o.id]?.hubWait || 0, supplierStatus: statusByOrder[o.id] ? { ...statusByOrder[o.id], others: statusByOrder[o.id].parts - 1 } : null, delivery: deliveryByOrder[o.id] || null, supplierFlags: suppliers.map((s) => ({ name: s.name, country: s.country || null, isoCode: flagIso(s.country) })) } : {}),
      };
    }));

    // Real filter, applied AFTER computing the real derived status --
    // ?status=to_ship|shipped|returns, matching the mobile app's order
    // status tabs. An unrecognized or missing value returns everything
    // unfiltered, same as no filter at all.
    const { status } = req.query;
    const filtered = status ? withDisplayStatus.filter((o) => o.displayStatus === status) : withDisplayStatus;
    // patch-admin-launch-ready: the admin reloads every 5 seconds: the same list as last time -> 204, nothing sent
    const version = require('crypto').createHash('md5').update(JSON.stringify(filtered)).digest('hex');
    res.set('X-Orders-Version', version);
    if (req.query.v && req.query.v === version) return res.status(204).end();
    res.json(filtered);
  } catch (err) {
    next(err);
  }
});

// Confirmed with the person through several rounds of clarification:
// a real sub-order is cancellable based on whether the hub has
// actually shipped it to the buyer yet, not the supplier's own
// separate status (same root cause already fixed for the buyer's
// order timeline). No real hub shipment yet at all, or any hub stage
// before 'shipped_to_buyer' (including 'flagged' -- a real quality
// issue caught at the hub still hasn't left for the buyer), counts
// as cancellable. Already-cancelled stays excluded.
// Admin countdown: a supplier part still waiting for its supplier's first answer (same test as the no-answer rules).
// patch-supplier-status: where one supplier part stands, for the admin list. rank: the lower, the more it needs the admin's eye (photos to check,
// no answer, waiting, refused), then the earlier its step (the slowest part is shown). at: when that step happened, when known.
function supplierStep(p) {
  if (p.part_status === 'cancelled') return null;
  const tail = (t) => (t ? String(t).replace(/\s/g, '').slice(-6) : null);
  // patch-leap-decides-share: refused and waiting for Leap's decision (or given to a Leap staff member): not cancelled yet
  if (p.part_status === 'pending' && p.refused_at) return p.refusal_request_status === 'staff' ? { kind: 'leap_staff', rank: 1, at: p.refused_at, staff: p.refusal_staff_name || null } : { kind: 'leap_deciding', rank: 1, at: p.refused_at };
  if (p.refused || p.refused_at) return { kind: 'refused', rank: 3, at: p.refused_at || null };
  if (p.part_status === 'pending') {
    if (p.awaiting_hub) return { kind: 'hub', rank: 5, at: null };
    if (p.escalated_at) return { kind: 'no_answer', rank: 1, at: p.escalated_at };
    if (p.respond_by && new Date(p.respond_by) < new Date()) return { kind: 'no_answer', rank: 1, at: p.respond_by };
    return { kind: 'waiting', rank: 2, at: p.respond_by || null };
  }
  if (p.part_status === 'preparing') {
    if (!p.direct_ship) return { kind: 'preparing', rank: 7, at: p.accepted_at || null };
    if (p.hub_status === 'inspected' || p.di_status === 'approved') return { kind: 'photos_approved', rank: 8, at: p.di_decided_at || null };
    if (p.di_status === 'submitted') return { kind: 'photos_to_check', rank: 0, at: p.di_submitted_at || null, round: Number(p.di_rounds) || 1 };
    if (p.di_status === 'redo') return { kind: 'photos_again', rank: 4, at: p.di_decided_at || null };
    if (p.di_status === 'rejected') return { kind: 'photos_rejected', rank: 3, at: p.di_decided_at || null };
    return { kind: 'adding_photos', rank: 7, at: p.accepted_at || null };
  }
  if (p.part_status === 'shipped' || p.part_status === 'delivered') {
    if (p.direct_ship) {
      if (p.hub_status === 'delivered') return { kind: 'done', rank: 10, at: p.hub_updated_at || null, direct: true };
      return { kind: 'to_buyer', rank: 9, at: p.hub_updated_at || null, tracking: tail(p.tracking_number) };
    }
    if (!p.hub_status || p.hub_status === 'awaiting_receipt') return { kind: 'to_hub', rank: 9, at: p.hub_created_at || null, tracking: tail(p.tracking_number) };
    return { kind: 'done', rank: 10, at: p.hub_created_at || null };
  }
  return null;
}
function isAwaitingAnswer(so) {
  return so.status === 'pending' && !so.accepted_at && !so.escalated_at && !so.refused_at && !!so.respond_by;
}
// The supplier's time to answer (Orders > Rules > step 1), for the admin countdown colours.
async function adminAnswerWindowHours() {
  try {
    const { rows } = await db.query('SELECT wait_hours FROM order_no_answer_rules WHERE id = 1');
    return Number(rows[0]?.wait_hours ?? 24);
  } catch { return 24; }
}

function isSubOrderCancellable(subOrderStatus, hubStatus) {
  if (subOrderStatus === 'cancelled') return false;
  if (hubStatus === 'shipped_to_buyer' || hubStatus === 'delivered') return false;
  // The faulty unit has already left the hub and a refund is being handled as a fault case (migration 091):
  // cancelling here too would double-handle the same money.
  if (hubStatus === 'returned_to_supplier' || hubStatus === 'discarded_at_hub') return false;
  return true;
}

async function fetchSubOrdersWithHubStatus(client, orderId) {
  const { rows } = await client.query(
    `SELECT so.id, so.supplier_id, so.status,
            (SELECT hs.status FROM hub_shipments hs WHERE hs.sub_order_id = so.id) AS hub_status
     FROM supplier_sub_orders so
     WHERE so.order_id = $1`,
    [orderId]
  );
  return rows;
}

async function notifySupplierOfCancellation(orderId, supplierId) {
  try {
    const { rows: supplierUserRows } = await db.query('SELECT id FROM users WHERE supplier_id = $1 AND role = $2', [supplierId, 'supplier']);
    if (supplierUserRows.length > 0) {
      await createNotification({
        userId: supplierUserRows[0].id,
        type: 'order_status',
        title: 'An order was cancelled',
        body: `Order ${orderId} was cancelled by the buyer before it shipped.`,
        linkType: 'order',
        linkId: orderId,
      });
    }
  } catch (err) {
    console.error('Cancellation supplier notification failed (non-fatal):', err.message);
  }
}

// POST /:id/cancel { guestEmail? } — real, buyer-initiated
// cancellation of the WHOLE order. CONFIRMED SCOPE: only allowed
// while every real sub-order is still cancellable by real hub
// status -- if even one part has already shipped, this real
// whole-order action is rejected; the buyer uses the new per-
// sub-order endpoint below to cancel just what's still cancellable.
// Real payment capture isn't built yet, so cancelling is purely a
// real status change right now -- there's no real captured payment
// to refund.
router.post('/:id/cancel', optionalAuth, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: orderRows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (orderRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }
    const order = orderRows[0];

    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && req.body?.guestEmail && sameEmail(req.body.guestEmail, order.guest_email);
    if (!isOwningBuyer && !guestEmailMatches) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This order is already cancelled.' });
    }
    if (order.replacement_of) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'A replacement order is free of charge and cannot be cancelled. Contact support if you no longer need it.' });
    }

    const subOrders = await fetchSubOrdersWithHubStatus(client, req.params.id);
    const alreadyShipped = subOrders.some((so) => !isSubOrderCancellable(so.status, so.hub_status));
    if (alreadyShipped) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This order can no longer be cancelled — at least one part has already shipped. Contact support for help instead.' });
    }

    // Migration 145: each part is cancelled with who / when / why, its stock goes back, and its share of the payment is refunded
    // (Orders > Rules > step 5: automatically, or by the admin in Orders > Cancelled).
    const cancelled = await cancellation.cancelParts(client, { orderId: req.params.id, subOrderIds: subOrders.filter((so) => so.status !== 'cancelled').map((so) => so.id), by: 'buyer', reason: 'The buyer cancelled the order' });
    await client.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [req.params.id]);

    await client.query('COMMIT');

    // After the commit: the buyer and each supplier are told, then the refund. Never fails the request.
    cancellation.afterCancel(cancelled, { by: 'buyer' }).catch((err) => console.error('[cancel] after-cancel failed (non-fatal):', err.message));

    res.json({ id: req.params.id, status: 'cancelled' });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// POST /:id/sub-orders/:subOrderId/cancel { guestEmail? } — real,
// buyer-initiated cancellation of a SINGLE supplier's part.
// Confirmed with the person: supports the real partial scenario --
// one supplier's part already shipped to the buyer, another hasn't.
// If this cancellation happens to leave every real sub-order on this
// order cancelled, the real parent order is also marked cancelled.
router.post('/:id/sub-orders/:subOrderId/cancel', optionalAuth, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: orderRows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (orderRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }
    const order = orderRows[0];

    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && req.body?.guestEmail && sameEmail(req.body.guestEmail, order.guest_email);
    if (!isOwningBuyer && !guestEmailMatches) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This order is already cancelled.' });
    }
    if (order.replacement_of) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'A replacement order is free of charge and cannot be cancelled. Contact support if you no longer need it.' });
    }

    const subOrders = await fetchSubOrdersWithHubStatus(client, req.params.id);
    const target = subOrders.find((so) => String(so.id) === String(req.params.subOrderId));
    if (!target) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Sub-order not found on this order' });
    }
    if (!isSubOrderCancellable(target.status, target.hub_status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This part has already shipped and can no longer be cancelled. Contact support for help instead.' });
    }

    // Migration 145: recorded (who / when / why), stock back, refunded; the order is cancelled too when this was its last part.
    const cancelled = await cancellation.cancelParts(client, { orderId: req.params.id, subOrderIds: [target.id], by: 'buyer', reason: 'The buyer cancelled this part' });
    const everyoneCancelled = cancelled.orderCancelled;

    await client.query('COMMIT');

    cancellation.afterCancel(cancelled, { by: 'buyer' }).catch((err) => console.error('[cancel] after-cancel failed (non-fatal):', err.message));

    res.json({ id: req.params.id, subOrderId: req.params.subOrderId, status: 'cancelled', orderStatus: everyoneCancelled ? 'cancelled' : order.status });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// POST /:id/admin-cancel { subOrderIds?: [...], reason, note? }   Leap cancels the order (no subOrderIds: every part that can still be cancelled)
// or some of its parts. The same rule as the buyer's: a part already on its way to the buyer, delivered, or handled as a fault cannot be cancelled.
// reason: one of cancellation.REASONS ('other' needs a short note). Refunds by Orders > Rules > step 5; the buyer and the supplier are told.
router.post('/:id/admin-cancel', requireAuth, requireRole('admin'), requirePageAccess('orders'), require('../auth/middleware').requireFunction(['orders', 'cancel']) /* patch-team-functions */, async (req, res, next) => {
  const { reason, note } = req.body || {};
  if (!cancellation.REASONS[reason]) return res.status(400).json({ error: `reason must be one of: ${Object.keys(cancellation.REASONS).join(', ')}` });
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';
  if (reason === 'other' && cleanNote.length < 3) return res.status(400).json({ error: 'Please write a short note explaining why.' });
  const reasonText = [cancellation.REASONS[reason], cleanNote].filter(Boolean).join(': ');
  // what the buyer is told: the reason, except for a suspicious order (never said to the buyer) and 'other' (the note, if any)
  const buyerReason = reason === 'suspicious' ? null : reason === 'other' ? (cleanNote || null) : cancellation.REASONS[reason];
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: orderRows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (orderRows.length === 0) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Order not found' }); }
    const subOrders = await fetchSubOrdersWithHubStatus(client, req.params.id);
    const wanted = Array.isArray(req.body?.subOrderIds) && req.body.subOrderIds.length > 0 ? req.body.subOrderIds.map(String) : null;
    const chosen = subOrders.filter((so) => !wanted || wanted.includes(String(so.id)));
    if (wanted && chosen.length !== new Set(wanted).size) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'A part was not found on this order.' }); }
    if (wanted && chosen.some((so) => !isSubOrderCancellable(so.status, so.hub_status))) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A chosen part is already cancelled, on its way to the buyer, delivered, or handled as a fault, so it can no longer be cancelled.' });
    }
    const ids = chosen.filter((so) => isSubOrderCancellable(so.status, so.hub_status)).map((so) => so.id);
    if (ids.length === 0) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Nothing on this order can still be cancelled.' }); }
    const cancelled = await cancellation.cancelParts(client, { orderId: req.params.id, subOrderIds: ids, by: 'admin', reason: reasonText, adminId: String(req.user.sub) });
    await client.query('COMMIT');
    await cancellation.afterCancel(cancelled, { by: 'admin', reasonText: buyerReason });      // waits for the refund, so the page shows how it went
    res.json({ id: req.params.id, orderCancelled: cancelled.orderCancelled, cancelled: cancelled.parts.map((p) => ({ subOrderId: p.subOrderId, refundAmount: p.amount })) });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// PATCH /:id/address { address, source?, guestEmail? } — real, post-
// confirmation address (migration 030). CONFIRMED design: a real
// guest can add their real address here after the fact (via a real
// geolocation-based suggestion they've reviewed/edited, or by typing
// one in manually) -- either way, it's the same real endpoint,
// distinguished only by the real `source` value. Also lets a logged-in
// buyer correct/replace an existing order's address if genuinely
// needed, using the same real ownership check as every other
// buyer-facing order endpoint.
router.patch('/:id/address', optionalAuth, async (req, res, next) => {
  try {
    const { address, source, guestEmail } = req.body || {};
    if (!address) return res.status(400).json({ error: 'address is required' });
    const ADDRESS_REQUIRED_FIELDS = ['recipientName', 'phone', 'country', 'city', 'streetAddress'];
    const missing = ADDRESS_REQUIRED_FIELDS.filter((f) => !address[f]);
    if (missing.length > 0) {
      return res.status(400).json({ error: `Address is missing required field(s): ${missing.join(', ')}` });
    }
    const realSource = ['manual', 'geolocation'].includes(source) ? source : 'manual';

    const { rows: orderRows } = await db.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (orderRows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orderRows[0];

    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && guestEmail && sameEmail(guestEmail, order.guest_email);
    if (!isOwningBuyer && !guestEmailMatches) {
      return res.status(404).json({ error: 'Order not found' });
    }

    await db.query(
      `INSERT INTO order_addresses (order_id, recipient_name, phone, country, city, street_address, postal_code, state, national_address, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (order_id) DO UPDATE SET
         recipient_name = $2, phone = $3, country = $4, city = $5, street_address = $6, postal_code = $7, state = $8, national_address = $9, source = $10, confirmed_at = now()`,
      [req.params.id, address.recipientName, address.phone, address.country, address.city, address.streetAddress, address.postalCode || null, address.state || null, address.nationalAddress || null, realSource]
    );

    await refreshEnglishAddress(req.params.id, { force: true }); // the ORIGINAL changed, so any earlier English version no longer describes it

    res.json({ id: req.params.id, addressConfirmed: true });
  } catch (err) {
    next(err);
  }
});

// PUT /:id/address-english -- an ADMIN corrects the English version of an order's delivery address (migration 094). The original address the
// buyer typed is never touched. It must be written in English letters: this is what the inspection hub reads and prints.
router.put('/:id/address-english', requireAuth, requireRole('admin'), requirePageAccess('orders'), require('../auth/middleware').requireFunction(['orders', 'address']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { error, value } = validateEnglishAddress(req.body);
    if (error) return res.status(400).json({ error });
    const existing = await ensureEnglishAddress(req.params.id);
    if (!existing) return res.status(404).json({ error: 'This order has no delivery address yet.' });
    const saved = await saveEnglishAddress(req.params.id, value, 'admin', req.user.sub);
    await logAdminAction(req, 'order_address_english_updated', 'order', req.params.id, {}); // who changed which order's address; not the address itself
    res.json(toEnglishDto(saved));
  } catch (err) {
    next(err);
  }
});

// patch-address-check-done: once every live part of the order has been shipped to the buyer (or delivered), the English address can no longer
// reach a label, so the buyer is no longer asked to check it and cannot change it. A part still on its way to the buyer keeps it open.
async function englishAddressTooLate(orderId) {
  const { rows: [r] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE so.status <> 'cancelled' AND so.refused_at IS NULL) AS live,
            COUNT(*) FILTER (WHERE so.status <> 'cancelled' AND so.refused_at IS NULL
                               AND (hs.delivered_at IS NOT NULL OR hs.status IN ('shipped_to_buyer', 'delivered', 'returned_to_supplier', 'discarded_at_hub'))) AS gone
     FROM supplier_sub_orders so LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
     WHERE so.order_id = $1`, [orderId]);
  return Number(r.live) > 0 && Number(r.live) === Number(r.gone);
}

// PUT /:id/address-english/confirm { guestEmail?, ...english address? } -- the BUYER confirms the automatic English version of their address
// (send nothing but guestEmail, if a guest) or corrects it (send the English fields). Either way it is then marked as confirmed by the buyer.
router.put('/:id/address-english/confirm', optionalAuth, async (req, res, next) => {
  try {
    const { rows: orderRows } = await db.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (orderRows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orderRows[0];
    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && req.body?.guestEmail && sameEmail(req.body.guestEmail, order.guest_email);
    if (!isOwningBuyer && !guestEmailMatches) return res.status(404).json({ error: 'Order not found' });

    const existing = await ensureEnglishAddress(req.params.id);
    if (!existing) return res.status(404).json({ error: 'This order has no delivery address yet.' });
    if (await englishAddressTooLate(req.params.id)) return res.status(409).json({ error: 'Your order has already been shipped, so its delivery address can no longer be changed here.', code: 'address_too_late' });      // patch-address-check-done

    const hasEdits = ['recipientName', 'country', 'city', 'streetAddress', 'state'].some((k) => req.body?.[k] !== undefined);
    let saved;
    if (hasEdits) {
      const { error, value } = validateEnglishAddress(req.body);
      if (error) return res.status(400).json({ error });
      saved = await saveEnglishAddress(req.params.id, value, 'buyer', req.user ? req.user.sub : null);
    } else {
      saved = await confirmEnglishAddressAsIs(req.params.id, req.user ? req.user.sub : null);
    }
    res.json(toEnglishDto(saved));
  } catch (err) {
    next(err);
  }
});

// GET /:id/tracking — real, buyer-facing live tracking timeline (new).
// Merges our own real hub milestones with real live carrier events
// from 17TRACK's query API, for the hub's own final-leg tracking
// number (never the supplier's domestic one -- see migration 027's
// header comment). Same real ownership check as every other
// buyer-facing order endpoint.
// GET /order/:id/receipt (#150) -- real order receipt as a real PDF,
// generated on the fly from real order data, streamed directly as
// application/pdf. Mirrors the exact same real auth pattern already
// established for the order detail endpoint above.
//
// Real, redesigned (confirmed against a real rendered mockup with the
// person first): logo + brand name header, real customer name and
// full real delivery address, a real bordered items table that
// correctly paginates for long real orders (10-20+ items, re-drawing
// its own real header row on every new page), and a real,
// admin-configurable footer note (see platform-settings/routes.js's
// own GET/PATCH /platform-settings/receipt-footer) -- read fresh from
// the real database on every single request, not cached, so an
// admin's edit takes effect on the very next real receipt generated.
router.get('/:id/receipt', optionalAuth, async (req, res, next) => {
  try {
    const { rows: orderRows } = await db.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (orderRows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orderRows[0];

    const isAdmin = req.user && req.user.role === 'admin';
    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && req.query.guestEmail && sameEmail(req.query.guestEmail, order.guest_email);
    if (!isAdmin && !isOwningBuyer && !guestEmailMatches) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Real, new -- ?lang=ar renders the whole real receipt in Arabic:
    // real translated labels, real Arabic product names (falling back
    // to English per-product when a specific one has no name_ar set),
    // a real embedded Arabic-capable font (PDFKit's own built-in fonts
    // have no real Arabic glyphs at all), and a real mirrored RTL
    // layout throughout.
    // The receipt follows the BUYER'S LANGUAGE (?lang=ar) and CURRENCY (saved with the order, migration 123; else ?currency=, else USD).
    // Layout: theme B, see receiptPdf.js.
    const isAr = req.query.lang === 'ar';
    const { rows: itemRows } = await db.query(
      `SELECT oli.quantity, oli.unit_price, p.name, p.name_ar, ${CAR_COLUMNS}
       FROM order_line_items oli
       JOIN supplier_sub_orders so ON so.id = oli.sub_order_id
       JOIN products p ON p.id = oli.product_id
       ${CAR_JOIN}
       WHERE so.order_id = $1
       ORDER BY so.id, oli.id`,
      [req.params.id]
    );
    const items = receiptItemsFor({ order, isAdmin, items: itemRows }).map((i) => ({
      name: buyerName(i, isAr ? 'ar' : 'en'), quantity: Number(i.quantity), unitUsd: Number(i.unit_price),
    }));
    const title = order.replacement_of ? receiptTitleFor({ order, isAr, defaultTitle: null, shapeArabic: (text) => text }) : null;
    const { rows: addressRows } = await db.query('SELECT * FROM order_addresses WHERE order_id = $1', [req.params.id]);
    const address = addressRows[0] || null;

    let customerName = null;
    if (order.buyer_id) {
      const { rows: userRows } = await db.query('SELECT name FROM users WHERE id = $1', [order.buyer_id]);
      customerName = userRows[0]?.name || null;
    }
    if (!customerName) customerName = address?.recipient_name || null;

    const { rows: footerRows } = await db.query("SELECT key, value FROM platform_settings WHERE key IN ('receipt_footer_note_en', 'receipt_footer_note_ar')");
    const footerByKey = Object.fromEntries(footerRows.map((r) => [r.key, r.value]));
    const footerNote = isAr ? (footerByKey.receipt_footer_note_ar || '') : (footerByKey.receipt_footer_note_en || '');
    const currency = await receiptCurrency(db, order, req.query.currency);
    const placed = new Date(order.placed_at);
    const placedAt = `${String(placed.getDate()).padStart(2, '0')}/${String(placed.getMonth() + 1).padStart(2, '0')}/${placed.getFullYear()}`;

    const PDFDocument = require('pdfkit');
    const path = require('path');
    const doc = new PDFDocument({ size: 'A4', margins: { top: 44, bottom: 40, left: 46, right: 46 }, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="LEAP-receipt-${order.id}.pdf"`);
    doc.pipe(res);
    drawReceipt(doc, {
      lang: isAr ? 'ar' : 'en',
      orderId: order.id,
      placedAt,
      title,
      customerName,
      address: address ? [address.recipient_name, address.phone, address.street_address, [address.city, address.postal_code].filter(Boolean).join(' '), address.country] : null,
      items,
      discountUsd: Number(order.discount_amount) || 0,
      shippingUsd: Number(order.shipping_fee) || 0,
      totalUsd: Number(order.total) || 0,
      currency,
      footerNote,
      // patch-receipt-arial-logo: the round LEAP logo (copied from the portals' public/brand/leap-logo.png) and Arial for Arabic text;
      // each falls back to the file used before when it is missing
      logoPath: [path.join(__dirname, '../../../assets/leap-logo-receipt.png'), path.join(__dirname, '../../../assets/leap-logo.png')].find((p) => require('fs').existsSync(p)) || null,
      fonts: {
        arabicRegular: path.join(__dirname, '../../../assets/arial.ttf'),
        arabicBold: path.join(__dirname, '../../../assets/arialbd.ttf'),
        fallbackRegular: path.join(__dirname, '../../../assets/noto-sans-arabic-regular.ttf'),
        fallbackBold: path.join(__dirname, '../../../assets/noto-sans-arabic-bold.ttf'),
      },
    }, bidi, ArabicReshaper);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/tracking', optionalAuth, async (req, res, next) => {
  try {
    const { rows: orderRows } = await db.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (orderRows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orderRows[0];

    const isAdmin = req.user && req.user.role === 'admin';
    const isOwningBuyer = req.user && order.buyer_id && req.user.sub === order.buyer_id;
    const guestEmailMatches = order.guest_email && req.query.guestEmail && sameEmail(req.query.guestEmail, order.guest_email);
    if (!isAdmin && !isOwningBuyer && !guestEmailMatches) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const timeline = await buildTrackingTimeline(req.params.id, req.query.lang === 'ar' ? 'ar' : 'en'); // the hub's own steps in the buyer's language
    res.json({ orderId: req.params.id, subOrders: timeline });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
