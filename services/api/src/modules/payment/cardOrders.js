const crypto = require('crypto');
const db = require('../../../db/pool');
const aps = require('./providers/amazonPaymentServices');

/**
 * Orders paid by card (patch-card-payments, migration 159).
 *
 * An order paid by card is created as 'to_pay' / payment_status 'awaiting': the stock is held and a promo code is used at once (so
 * nobody else takes them), but its supplier parts are NOT created yet: no supplier sees it, no answer timer runs. Its lines wait in
 * orders.pending_lines. When Amazon confirms the payment (finalizePaidOrder) the parts are created exactly as for any other order.
 * Not paid within CARD_PAYMENT_MINUTES (default 30, .env): Amazon is asked first, then the order is cancelled and the stock and the
 * promo code are given back (expireUnpaidOrders, every minute).
 */
const MINUTES = () => Math.min(24 * 60, Math.max(5, parseInt(process.env.CARD_PAYMENT_MINUTES, 10) || 30));
const GRACE_MINUTES = 2;      // Amazon's last answer can arrive a little after the time is up

/** True when this checkout choice is a card payment through Amazon Payment Services, switched on and set up.
 *  patch-card-payment-test: "switched on" for this buyer: test mode and a listed test buyer, or live (with PAYMENTS_ONLINE=on). */
async function isCardChoice(client, paymentMethodId, userId = null) {
  if (typeof paymentMethodId !== 'string' || !paymentMethodId || !(await require('./cardMode').allowedFor(userId, client))) return false;
  const { rows } = await client.query("SELECT 1 FROM payment_methods WHERE id = $1 AND provider_id = 'amazon_payment_services' AND COALESCE(is_active, true)", [paymentMethodId]);
  return rows.length > 0 && (await aps.isConfigured());
}

/** The supplier parts and their lines, from groups [{ supplierId, items: [{ productId, quantity, unitPrice, supplierUnitPriceCny, shippingPlannedUsd, quotationId }] }]. */
async function insertSubOrders(client, orderId, groups) {
  const created = [];
  for (const g of groups) {
    const { rows } = await client.query(`INSERT INTO supplier_sub_orders (order_id, supplier_id, status) VALUES ($1, $2, 'pending') RETURNING id`, [orderId, g.supplierId]);
    const subOrderId = rows[0].id;
    for (const it of g.items) {
      await client.query(
        `INSERT INTO order_line_items (sub_order_id, product_id, quantity, unit_price, supplier_unit_price_cny, shipping_planned_usd, quotation_id, fast_delivery, fast_extra_usd, delivery_rule_id, ship_method, ship_method_zh)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [subOrderId, it.productId, it.quantity, it.unitPrice, it.supplierUnitPriceCny ?? null, it.shippingPlannedUsd ?? null, it.quotationId || null,
         it.fastDelivery === true, it.fastExtraUsd ?? null, it.deliveryRuleId ?? null, it.shipMethod ?? null, it.shipMethodZh ?? null]);      // patch-fast-delivery: how the part is shipped
    }
    created.push({ subOrderId, supplierId: g.supplierId, status: 'pending', items: g.items.map((it) => ({ productId: it.productId, quantity: it.quantity })) });
  }
  return created;
}

/** The order waits for its card payment: its lines are kept, its parts are created later. */
async function holdForPayment(client, orderId, groups, paymentMethodId, cartId = null) {
  await client.query(
    `UPDATE orders SET status = 'to_pay', payment_status = 'awaiting', payment_due_at = now() + make_interval(mins => $3), pending_lines = $2::jsonb, payment_method_id = $4, pay_cart_id = $5 WHERE id = $1`,
    [orderId, JSON.stringify(groups), MINUTES(), paymentMethodId, cartId ? String(cartId).slice(0, 100) : null]);
}

/** patch-card-basket: once paid, the ordered lines leave the basket the order came from (only that buyer's basket, or the guest basket of a
 *  guest order; a basket merged into the account basket is followed), and its promo code is taken off (it was used by this order). */
async function clearPaidFromBasket(client, order, groups) {
  if (!order.pay_cart_id) return;
  const ids = [...new Set(groups.flatMap((g) => g.items || []).map((i) => i.productId))];
  if (ids.length === 0) return;
  let { rows: [cart] } = await client.query('SELECT id, buyer_id, merged_into FROM carts WHERE id = $1', [order.pay_cart_id]);
  if (cart && cart.merged_into) ({ rows: [cart] } = await client.query('SELECT id, buyer_id, merged_into FROM carts WHERE id = $1', [cart.merged_into]));
  if (!cart || (cart.buyer_id || null) !== (order.buyer_id || null)) return;
  await client.query('DELETE FROM cart_items WHERE cart_id = $1 AND product_id = ANY($2::text[])', [cart.id, ids]);
  await client.query('UPDATE carts SET applied_promo_code = NULL, updated_at = now() WHERE id = $1', [cart.id]);
}

/** What a buyer sees about the payment of an order (null for an order without online payment). */
function paymentSummary(order, lastTx) {
  if (!order.payment_status) return null;
  return {
    method: 'card', status: order.payment_status, dueAt: order.payment_due_at, paidAt: order.paid_at,
    card: lastTx && lastTx.card_mask ? { brand: lastTx.payment_option || null, last4: String(lastTx.card_mask).slice(-4) } : null,
    lastError: lastTx && lastTx.status === 'failed' ? (lastTx.response_message || 'The payment was not accepted.') : null,
  };
}

/** The lines of an order still waiting for payment, with the product names (the order page and list show them). */
async function pendingItems(order) {
  const groups = Array.isArray(order.pending_lines) ? order.pending_lines : [];
  const items = groups.flatMap((g) => g.items || []);
  if (items.length === 0) return [];
  const { rows } = await db.query('SELECT id, name, name_ar FROM products WHERE id = ANY($1::text[])', [items.map((i) => i.productId)]);
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  return items.map((i) => ({ productId: i.productId, name: byId[i.productId]?.name || i.productId, nameAr: byId[i.productId]?.name_ar || null, quantity: i.quantity, unitPrice: Number(i.unitPrice) }));
}

/** The order is paid: its supplier parts are created, then the usual follow-ups (email, referral reward, quote requests). */
async function finalizePaidOrder(orderId) {
  const client = await db.getPool().connect();
  let order;
  try {
    await client.query('BEGIN');
    ({ rows: [order] } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]));
    if (!order || order.payment_status === 'paid') { await client.query('COMMIT'); return { ok: true, already: true }; }
    const groups = Array.isArray(order.pending_lines) ? order.pending_lines : [];
    if (order.payment_status !== 'awaiting') {
      // Paid after the order was cancelled for lateness: take the stock again if it is still there, else the money goes back.
      for (const it of groups.flatMap((g) => g.items || [])) {
        const r = await client.query('UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2 AND stock_quantity >= $1', [it.quantity, it.productId]);
        if (r.rowCount === 0) { await client.query('ROLLBACK'); return { ok: false, lateNoStock: true, order }; }
      }
    }
    await insertSubOrders(client, orderId, groups);
    try { await require('../orderVehicles/record').recordOrderVehicles(client, { orderId, userId: order.buyer_id || null }); } catch (err) { console.error('[card] order vehicles (non-fatal):', err.message); }
    await client.query(`UPDATE orders SET status = 'to_ship', payment_status = 'paid', paid_at = now(), pending_lines = NULL WHERE id = $1`, [orderId]);
    await client.query('SAVEPOINT basket');      // patch-card-basket: the basket is tidied best-effort; it never stops the payment being recorded
    try { await clearPaidFromBasket(client, order, groups); await client.query('RELEASE SAVEPOINT basket'); } catch (err) { await client.query('ROLLBACK TO SAVEPOINT basket'); console.error('[card] basket after payment (non-fatal):', err.message); }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  afterPaid(order).catch((err) => console.error('[card] after-payment steps failed (non-fatal):', err.message));
  return { ok: true };
}

async function afterPaid(order) {
  const groups = Array.isArray(order.pending_lines) ? order.pending_lines : [];
  const items = groups.flatMap((g) => g.items || []);
  try { await require('../promotions/helpers').checkAndGrantReferralReward(order.buyer_id || null); } catch (err) { console.error('[card] referral reward (non-fatal):', err.message); }
  try {
    await db.query(`UPDATE quote_requests SET status = 'ordered' WHERE status = 'quoted' AND id IN (SELECT DISTINCT request_id FROM quote_request_items WHERE product_id = ANY($1::text[]))`, [items.map((i) => i.productId)]);
  } catch (err) { console.error('[card] quote requests (non-fatal):', err.message); }
  try {
    let to = order.guest_email || null; let recipientName = null;
    if (order.buyer_id) { const { rows } = await db.query('SELECT email, name FROM users WHERE id = $1', [order.buyer_id]); if (rows[0]) { to = rows[0].email; recipientName = rows[0].name; } }
    if (!to) return;
    const { emailLanguageForAddress, emailSubject } = require('../email/language');
    const { orderConfirmationEmail } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const named = await pendingItems(order);
    const lang = await emailLanguageForAddress(to);
    const { html, text } = orderConfirmationEmail({ recipientName, orderId: order.id, items: named.map((i) => ({ name: i.name, quantity: i.quantity, price: i.unitPrice })), total: Number(order.total), shippingFee: Number(order.shipping_fee || 0), currencyCode: order.currency_code, lang });
    await sendTransactionalEmail({ to, subject: emailSubject('orderConfirmed', lang, { orderId: order.id }), html, text, fallbackLogLabel: 'order-confirmation' });
  } catch (err) { console.error('[card] confirmation email (non-fatal):', err.message); }
}

/** Cancels an order whose payment never came: stock and promo code back, nothing else to undo (no parts were created). */
async function cancelUnpaid(orderId) {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: [order] } = await client.query(`SELECT * FROM orders WHERE id = $1 AND payment_status = 'awaiting' FOR UPDATE`, [orderId]);
    if (!order) { await client.query('COMMIT'); return false; }
    for (const it of (Array.isArray(order.pending_lines) ? order.pending_lines : []).flatMap((g) => g.items || [])) {
      await client.query('UPDATE products SET stock_quantity = stock_quantity + $1 WHERE id = $2', [it.quantity, it.productId]);
    }
    await client.query('DELETE FROM promo_code_redemptions WHERE order_id = $1', [orderId]);
    await client.query(`UPDATE orders SET status = 'cancelled', payment_status = 'expired' WHERE id = $1`, [orderId]);
    await client.query(`UPDATE payment_transactions SET status = 'expired', updated_at = now() WHERE order_id = $1 AND status = 'pending'`, [orderId]);
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Records an answer from Amazon (browser return or server notification). Never trusts it without a right signature and amount. */
async function recordApsAnswer(params, source) {
  const s = await aps.settings();
  if (!params || !params.merchant_reference) return { ok: false, reason: 'missing' };
  if (!aps.isReady(s) || !aps.verifySignature(params, s.shaResponsePhrase, s.shaType)) {
    logEvent('payment_bad_signature', { source, reference: String(params.merchant_reference).slice(0, 60) });
    return { ok: false, reason: 'signature' };
  }
  const { rows: [tx] } = await db.query('SELECT * FROM payment_transactions WHERE merchant_reference = $1', [params.merchant_reference]);
  if (!tx) return { ok: false, reason: 'unknown_reference' };
  let state = aps.outcome(params);
  if (state === 'paid' && (String(params.amount) !== String(tx.gateway_amount) || String(params.currency || '').toUpperCase() !== tx.currency_code)) {
    logEvent('payment_amount_mismatch', { source, reference: tx.merchant_reference, got: `${params.amount} ${params.currency}`, expected: `${tx.gateway_amount} ${tx.currency_code}` });
    state = 'failed';
    params = { ...params, response_message: 'The amount paid does not match the order.' };
  }
  const fields = [params.fort_id || null, params.response_code || null, params.response_message || null, params.card_number || null, params.payment_option || null];
  if (state === 'paid') {
    await db.query(`UPDATE payment_transactions SET status = 'paid', fort_id = $2, response_code = $3, response_message = $4, card_mask = $5, payment_option = $6, updated_at = now() WHERE id = $1 AND status <> 'paid'`, [tx.id, ...fields]);
    // patch-refusal-requests: the bank's refund file asks for the authorisation code and the RRN (APS: authorization_code, reconciliation_reference)
    await db.query('UPDATE payment_transactions SET authorization_code = COALESCE($2, authorization_code), reconciliation_reference = COALESCE($3, reconciliation_reference) WHERE id = $1', [tx.id, params.authorization_code ? String(params.authorization_code).slice(0, 40) : null, params.reconciliation_reference ? String(params.reconciliation_reference).slice(0, 40) : null]);
    const r = await finalizePaidOrder(tx.order_id);
    if (r.lateNoStock) {
      // Paid too late and the parts are gone: the money goes straight back, the admin can see it in the security log.
      const back = await aps.refund({ merchantReference: tx.merchant_reference, amount: Number(tx.amount), currency: tx.currency_code }).catch((err) => ({ ok: false, error: err.message }));
      logEvent('payment_late_refunded', { reference: tx.merchant_reference, ok: back.ok, error: back.error || null });
      await db.query(`UPDATE payment_transactions SET status = $2, updated_at = now() WHERE id = $1`, [tx.id, back.ok ? 'refunded' : 'paid_needs_refund']);
      return { ok: true, orderId: tx.order_id, state: 'late' };
    }
  } else if (state === 'failed') {
    await db.query(`UPDATE payment_transactions SET status = 'failed', fort_id = $2, response_code = $3, response_message = $4, card_mask = $5, payment_option = $6, updated_at = now() WHERE id = $1 AND status = 'pending'`, [tx.id, ...fields]);
  }
  return { ok: true, orderId: tx.order_id, state };
}

function logEvent(type, details) {
  try { require('../security/log').logSecurityEvent(null, type, { detail: details, repeatable: true }); } catch (_) { /* never blocks a payment */ }
}

/** patch-card-basket: the buyer cancels an order still waiting for its card payment ("Cancel and back to basket"). Amazon is asked first
 *  about every attempt: a payment that went through is recorded (never cancelled); if Amazon cannot be asked, nothing is cancelled. */
async function buyerCancel(orderId) {
  const { rows: [o] } = await db.query('SELECT id, payment_status FROM orders WHERE id = $1', [orderId]);
  if (!o) return { notFound: true };
  if (o.payment_status === 'paid') return { paid: true };
  if (o.payment_status !== 'awaiting') return { cancelled: true, already: true };
  const { rows: txs } = await db.query(`SELECT * FROM payment_transactions WHERE order_id = $1 AND status IN ('pending', 'failed') ORDER BY id DESC`, [orderId]);
  for (const tx of txs) {
    let st;
    try { st = await aps.checkStatus(tx.merchant_reference); } catch (err) { return { askLater: true }; }
    if (st.state === 'paid' && (st.data.amount === undefined || String(st.data.amount) === String(tx.gateway_amount))) {
      await db.query(`UPDATE payment_transactions SET status = 'paid', fort_id = COALESCE($2, fort_id), response_code = '14000', response_message = 'Paid (confirmed by status check)', updated_at = now() WHERE id = $1`, [tx.id, st.data.fort_id || null]);
      await finalizePaidOrder(orderId);
      return { paid: true };
    }
  }
  return (await cancelUnpaid(orderId)) ? { cancelled: true } : { cancelled: true, already: true };      // the same as time over: the order is cancelled, nothing charged
}

/** Every minute: unpaid orders past their time. Amazon is asked first, so a payment made at the last second is never lost. */
async function expireUnpaidOrders() {
  const { rows } = await db.query(
    `SELECT id, payment_due_at FROM orders WHERE payment_status = 'awaiting' AND payment_due_at < now() - make_interval(mins => $1) ORDER BY payment_due_at LIMIT 50`, [GRACE_MINUTES]);
  let cancelled = 0;
  for (const o of rows) {
    try {
      const { rows: txs } = await db.query(`SELECT * FROM payment_transactions WHERE order_id = $1 AND status IN ('pending', 'failed') ORDER BY id DESC`, [o.id]);
      let answered = true;
      for (const tx of txs) {
        try {
          const st = await aps.checkStatus(tx.merchant_reference);      // the answer's signature is checked inside
          if (st.state === 'paid' && (st.data.amount === undefined || String(st.data.amount) === String(tx.gateway_amount))) {
            await db.query(`UPDATE payment_transactions SET status = 'paid', fort_id = COALESCE($2, fort_id), response_code = '14000', response_message = 'Paid (confirmed by status check)', updated_at = now() WHERE id = $1`, [tx.id, st.data.fort_id || null]);
            await finalizePaidOrder(o.id);
            answered = 'paid'; break;
          }
        } catch (err) { answered = false; }
      }
      if (answered === 'paid') continue;
      const overdueHours = (Date.now() - new Date(o.payment_due_at).getTime()) / 3600000;
      if (answered === false && overdueHours < 2) continue;      // Amazon could not be asked: try again next minute (for up to 2 hours)
      if (await cancelUnpaid(o.id)) cancelled += 1;
    } catch (err) {
      console.error(`[card] could not close unpaid order ${o.id} (will retry):`, err.message);
    }
  }
  return cancelled;
}

function startScheduledCardPaymentCheck() {
  const tick = () => expireUnpaidOrders().catch((err) => console.error('[card] unpaid-order check failed (non-fatal):', err.message));
  tick();
  setInterval(tick, 60 * 1000).unref();
}

/** A short signature for the "go to payment" link, so the page can only be opened for the attempt it was made for. */
function linkKey(reference) {
  return crypto.createHmac('sha256', String(process.env.JWT_SECRET || 'dev')).update(`aps-go:${reference}`).digest('hex').slice(0, 32);
}

module.exports = { MINUTES, isCardChoice, insertSubOrders, holdForPayment, buyerCancel, clearPaidFromBasket, paymentSummary, pendingItems, finalizePaidOrder, cancelUnpaid, recordApsAnswer, expireUnpaidOrders, startScheduledCardPaymentCheck, linkKey };
