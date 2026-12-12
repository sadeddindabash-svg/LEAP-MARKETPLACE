const db = require('../../../db/pool');
const { isEngineCurrency } = require('../shared/supplierCurrency');      // patch-supplier-currency: CNY, SAR and TRY prices go through the pricing engine
const { calculateBuyerPriceUsd } = require('../pricing/engine');
const { withEffectiveShipping } = require('../shared/partShipping');
const { createNotification } = require('../notifications/helpers');
const messages = require('../notifications/messages');
const { sendTransactionalEmail } = require('../email/client');
const { wrapEmailBody, escapeHtml } = require('../email/templates');      // patch-security-baseline: escapeHtml

/**
 * Real price-drop alerts on wishlist items (migration 038). CONFIRMED
 * DESIGN: a real, periodic scheduled check (prices here are computed
 * live, never stored, so there's no single "save point" to hook a
 * real drop-detection check into the way stock decrementing has one).
 *
 * Only real, currently-wishlisted products are checked -- there's no
 * real reason to compute prices for products nobody has expressed any
 * real interest in.
 */

// Real, best-effort check for one real product: compares its current
// real buyer price against its last known real snapshot, notifies
// every real buyer who has it wishlisted if it's a genuine drop, and
// always updates the real snapshot to the current price afterward
// (a real, sliding comparison window, not a fixed original price
// compared against forever).
const PRICE_DROP_MIN_PERCENT = 5;      // patch-price-drop-5pct: the smallest drop a buyer is told about
async function checkProductForPriceDrop(product) {
  let currentPriceUsd;
  if (!isEngineCurrency(product.currency_code)) {
    currentPriceUsd = Number(product.price);
  } else {
    // The weight and size of the product, else its part's (migration 104).
    const shipped = await withEffectiveShipping(product);
    const result = await calculateBuyerPriceUsd({
      supplierCostCny: Number(product.price), supplierCurrency: product.currency_code,
      weightKg: shipped.weight_kg === null ? null : Number(shipped.weight_kg),
      lengthCm: shipped.length_cm === null ? null : Number(shipped.length_cm),
      widthCm: shipped.width_cm === null ? null : Number(shipped.width_cm),
      heightCm: shipped.height_cm === null ? null : Number(shipped.height_cm),
      supplierId: product.supplier_id,      // patch-local-sales: a local supplier's product is priced with its country's numbers
    });
    currentPriceUsd = result.buyerPriceUsd;
  }

  const lastKnown = product.last_known_buyer_price_usd === null ? null : Number(product.last_known_buyer_price_usd);
  // patch-price-drop-5pct: a buyer is told only when the price is at least PRICE_DROP_MIN_PERCENT (5%) below the price they last heard of.
  // Small moves come mostly from the exchange rate (the price is worked out live from the supplier's CNY / SAR / TRY price), and are not news.
  // last_known_buyer_price_usd is that reference price: it moves DOWN only when the buyers are told (so several small drops that add up to 5%
  // are told once, measured from the reference), and UP whenever the price rises (a later drop is measured from what buyers were shown).
  const isRealDrop = lastKnown !== null && lastKnown > 0 && (lastKnown - currentPriceUsd) / lastKnown >= PRICE_DROP_MIN_PERCENT / 100 - 1e-9;

  if (isRealDrop) {
    const { rows: wishlisters } = await db.query(
      'SELECT buyer_id FROM wishlist_items WHERE product_id = $1',
      [product.id]
    );
    for (const { buyer_id: buyerId } of wishlisters) {
      try {
        // Real inline image (#55) -- this real product's own real
        // first photo, if it has one. Never a placeholder.
        const { rows: imageRows } = await db.query('SELECT url FROM product_images WHERE product_id = $1 ORDER BY sort_order LIMIT 1', [product.id]);
        await createNotification({
          userId: buyerId,
          type: 'price_drop',
          ...messages.priceDrop({ name: product.name, nameAr: product.name_ar, price: currentPriceUsd, was: lastKnown }),
          linkType: 'product',
          linkId: product.id,
          imageUrl: imageRows[0]?.url || null,
        });
        const { rows: buyerRows } = await db.query('SELECT email, name FROM users WHERE id = $1', [buyerId]);
        if (buyerRows.length > 0 && buyerRows[0].email) {
          await sendTransactionalEmail({
            to: buyerRows[0].email,
            subject: `Price drop: ${product.name}`,
            html: wrapEmailBody({
              heading: 'Price drop on a wishlist item',
              bodyHtml: `Hi${buyerRows[0].name ? ` ${escapeHtml(buyerRows[0].name)}` : ''},<br><br><strong>${escapeHtml(product.name)}</strong> just dropped to <strong>$${currentPriceUsd.toFixed(2)}</strong> (was $${lastKnown.toFixed(2)}).<br><br>It's still on your wishlist — worth another look.`,
            }),
            fallbackLogLabel: 'price-drop',
          });
        }
      } catch (err) {
        console.error('[price-drop] Real notification failed for one buyer (non-fatal):', err.message);
      }
    }
  }

  // patch-price-drop-5pct: the reference moves only on the first check, after a drop that was told, or when the price went up
  if (lastKnown === null || isRealDrop || currentPriceUsd > lastKnown + 0.005) {
    await db.query('UPDATE products SET last_known_buyer_price_usd = $1 WHERE id = $2', [currentPriceUsd, product.id]);
  }
  return { productId: product.id, currentPriceUsd, wasDrop: isRealDrop };
}

// Real, best-effort sweep across every real currently-wishlisted
// product. Never throws -- a genuine failure on one real product
// should never stop the rest of the real sweep from completing.
async function checkAllWishlistedProductsForPriceDrops() {
  const { rows: products } = await db.query(
    `SELECT DISTINCT p.* FROM products p
     JOIN wishlist_items wi ON wi.product_id = p.id`
  );
  let dropsFound = 0;
  for (const product of products) {
    try {
      const result = await checkProductForPriceDrop(product);
      if (result.wasDrop) dropsFound += 1;
    } catch (err) {
      console.error(`[price-drop] Real check failed for product ${product.id} (non-fatal):`, err.message);
    }
  }
  console.log(`[price-drop] Real sweep complete: ${products.length} wishlisted product(s) checked, ${dropsFound} real drop(s) found.`);
  return { checked: products.length, dropsFound };
}

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // real, confirmed: every 6 hours

// Real, best-effort scheduling -- same setInterval pattern as the FX
// rate refresh (services/api/src/modules/pricing/fxRateRefresh.js),
// deliberately no new cron dependency. Runs once at real startup, then
// every real 6 hours after that.
function startScheduledPriceDropCheck() {
  const tick = async () => {
    try {
      await checkAllWishlistedProductsForPriceDrops();
    } catch (err) {
      console.error('[price-drop] Scheduled tick failed (non-fatal, will retry next interval):', err.message);
    }
  };
  tick();
  setInterval(tick, CHECK_INTERVAL_MS);
}

module.exports = { checkProductForPriceDrop, checkAllWishlistedProductsForPriceDrops, startScheduledPriceDropCheck };
