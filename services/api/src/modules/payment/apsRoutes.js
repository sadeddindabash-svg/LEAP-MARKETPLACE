const crypto = require('crypto');
const express = require('express');
const db = require('../../../db/pool');
const { optionalAuth, requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const cardMode = require('./cardMode');      // patch-card-payment-test
const { sameEmail } = require('../auth/emailAddress');
const { publicBaseUrl } = require('../../config/publicUrl');
const aps = require('./providers/amazonPaymentServices');
const card = require('./cardOrders');

/**
 * Card payment through Amazon Payment Services, hosted checkout (patch-card-payments). Mounted at /payment/aps.
 *   POST /start            { orderId, guestEmail? }  -> { url }: the page that sends the buyer to Amazon (website and app use it alike)
 *   GET  /go/:ref?k=       that page: a signed form posted to Amazon's payment page by itself
 *   POST /return           Amazon sends the buyer's browser back here -> checked -> on to the storefront's result page
 *   POST /notify           Amazon's server-to-server message (set this URL in the APS dashboard) -> checked -> "OK"
 *   GET  /status/:orderId  ?guestEmail=  -> the payment state, for the result page and the app
 * The amount always comes from the order on this server. An answer from Amazon counts only with a right signature and amount.
 */
const router = express.Router();
router.use(express.urlencoded({ extended: false, limit: '64kb' }));      // Amazon posts ordinary form data

const storefront = () => (process.env.STOREFRONT_URL || 'http://localhost:3001').replace(/\/$/, '');
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function orderFor(req, orderId) {
  const { rows: [order] } = await db.query('SELECT * FROM orders WHERE id = $1', [String(orderId || '')]);
  if (!order) return null;
  const owner = req.user && order.buyer_id && req.user.sub === order.buyer_id;
  const guest = order.guest_email && (req.body?.guestEmail || req.query?.guestEmail) && sameEmail(req.body?.guestEmail || req.query?.guestEmail, order.guest_email);
  const admin = req.user && req.user.role === 'admin';
  return owner || guest || admin ? order : null;
}

router.post('/start', optionalAuth, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const order = await orderFor(req, req.body?.orderId);
    if (!order) { client.release(); return res.status(404).json({ error: 'Order not found', code: 'not_found' }); }
    if (order.payment_status !== 'awaiting') { client.release(); return res.status(409).json({ error: order.payment_status === 'paid' ? 'This order is already paid.' : 'This order can no longer be paid.', code: `payment_${order.payment_status || 'none'}` }); }
    if (new Date(order.payment_due_at) < new Date()) { client.release(); return res.status(409).json({ error: 'The time to pay this order is over.', code: 'payment_time_over' }); }
    const s = await aps.settings();
    if (!aps.isReady(s)) { client.release(); return res.status(503).json({ error: 'Card payment is not available right now.', code: 'payments_off' }); }

    // The amount in the account's currency: USD as is; another currency at today's rate (fx_rates USD_<cur>).
    let amount = Number(order.total);
    if (s.currency !== 'USD') {
      const { rows: [r] } = await client.query('SELECT rate FROM fx_rates WHERE currency_pair = $1', [`USD_${s.currency}`]);
      if (!r || !(Number(r.rate) > 0)) { client.release(); return res.status(503).json({ error: `No exchange rate for ${s.currency}.`, code: 'payments_off' }); }
      amount = amount * Number(r.rate);
    }
    const minor = aps.toMinorUnits(amount, s.currency);

    await client.query('BEGIN');
    await client.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [order.id]);      // one attempt number at a time
    const { rows: [{ n }] } = await client.query('SELECT COUNT(*)::int AS n FROM payment_transactions WHERE order_id = $1', [order.id]);
    const reference = `${order.id}-${n + 1}`;
    await client.query(
      `INSERT INTO payment_transactions (order_id, provider, gateway_reference, merchant_reference, amount, currency_code, gateway_amount, status)
       VALUES ($1, 'amazon_payment_services', $2, $2, $3, $4, $5, 'pending')`,
      [order.id, reference, aps.fromMinorUnits(minor, s.currency), s.currency, minor]);
    await client.query('COMMIT');
    client.release();
    return res.status(201).json({ url: `${publicBaseUrl()}/payment/aps/go/${encodeURIComponent(reference)}?k=${card.linkKey(reference)}`, reference, dueAt: order.payment_due_at });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
    return next(err);
  }
});

router.get('/go/:ref', async (req, res, next) => {
  try {
    const reference = String(req.params.ref);
    const k = String(req.query.k || '');
    const want = card.linkKey(reference);
    if (k.length !== want.length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(want))) return res.status(404).send('Not found');
    const { rows: [tx] } = await db.query(`SELECT t.*, o.payment_status, o.payment_due_at, o.buyer_id, o.guest_email FROM payment_transactions t JOIN orders o ON o.id = t.order_id WHERE t.merchant_reference = $1`, [reference]);
    if (!tx) return res.status(404).send('Not found');
    if (tx.status !== 'pending' || tx.payment_status !== 'awaiting' || new Date(tx.payment_due_at) < new Date()) {
      return res.redirect(303, `${storefront()}/checkout/payment?order=${encodeURIComponent(tx.order_id)}`);
    }
    let email = tx.guest_email; let name = null; let lang = 'en';
    if (tx.buyer_id) {
      const { rows: [u] } = await db.query('SELECT email, name, language FROM users WHERE id = $1', [tx.buyer_id]);
      if (u) { email = u.email; name = u.name; lang = u.language === 'ar' ? 'ar' : 'en'; }
    }
    if (req.query.lang === 'ar' || req.query.lang === 'en') lang = req.query.lang;
    const s = await aps.settings();
    const form = aps.buildCheckoutForm({
      merchantReference: reference, amountMinor: tx.gateway_amount, currency: tx.currency_code, customerEmail: email, customerName: name,
      language: lang, returnUrl: `${publicBaseUrl()}/payment/aps/return`, orderDescription: `Leap order ${tx.order_id}`,
    }, s);
    const nonce = crypto.randomBytes(16).toString('base64');
    const ar = lang === 'ar';
    res.set('Cache-Control', 'no-store');
    res.set('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; form-action ${new URL(s.endpoints.page).origin}; base-uri 'none'; frame-ancestors 'none'`);
    res.type('html').send(`<!doctype html><html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${ar ? 'الدفع الآمن' : 'Secure payment'} · Leap</title>
<style>body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f5f6f8;color:#14171c;display:flex;min-height:100vh;align-items:center;justify-content:center}.c{background:#fff;border:1px solid #dde3e8;border-radius:16px;padding:28px 24px;max-width:360px;margin:16px;text-align:center}.s{width:46px;height:46px;border-radius:50%;border:5px solid #e6edf2;border-top-color:#f9b317;margin:0 auto 16px;animation:r 1s linear infinite}@keyframes r{to{transform:rotate(360deg)}}h1{font-size:19px;color:#0b3146;margin:0 0 6px}p{color:#636b78;font-size:14px;margin:0 0 6px}button{margin-top:14px;width:100%;min-height:46px;border-radius:10px;border:1.5px solid #0b3146;background:#fff;color:#0b3146;font-weight:800;font-size:15px}</style></head>
<body><form class="c" id="f" method="post" action="${esc(form.action)}">${Object.entries(form.fields).map(([n, v]) => `<input type="hidden" name="${esc(n)}" value="${esc(v)}">`).join('')}
<div class="s"></div><h1>${ar ? 'ننقلك إلى صفحة الدفع الآمنة…' : 'Taking you to secure payment…'}</h1><p dir="ltr">${esc(tx.order_id)} · ${esc(Number(tx.amount).toFixed(tx.currency_code === 'USD' ? 2 : 3))} ${esc(tx.currency_code)}</p>
<p>${ar ? 'ستظهر صفحة Amazon Payment Services. لا تغلق هذه الصفحة.' : "You'll see Amazon Payment Services' page. Please don't close this page."}</p>
<button type="submit">${ar ? 'متابعة الدفع' : 'Continue to payment'}</button></form>
<script nonce="${nonce}">setTimeout(function(){document.getElementById('f').submit()},300)</script></body></html>`);
  } catch (err) { next(err); }
});

// Amazon -> the buyer's browser -> here. Whatever happens, the buyer lands on the storefront's result page (it reads the real state).
router.post('/return', async (req, res) => {
  let orderId = null;
  try {
    const r = await card.recordApsAnswer(req.body || {}, 'return');
    orderId = r.orderId || null;
  } catch (err) {
    console.error('[card] return from Amazon could not be recorded:', err.message);
  }
  if (!orderId && req.body && req.body.merchant_reference) orderId = String(req.body.merchant_reference).replace(/-\d+$/, '');
  return res.redirect(303, `${storefront()}/checkout/payment${orderId ? `?order=${encodeURIComponent(orderId)}` : ''}`);
});

// Amazon's own server tells us the result (works even when the buyer closed the page). Answer 200 only once it is recorded.
router.post('/notify', async (req, res) => {
  try {
    const r = await card.recordApsAnswer(req.body || {}, 'notify');
    if (!r.ok && r.reason === 'signature') return res.status(400).send('Bad signature');
    return res.status(200).send('OK');
  } catch (err) {
    console.error('[card] notification from Amazon could not be recorded:', err.message);
    return res.status(500).send('Retry');
  }
});

router.get('/status/:orderId', optionalAuth, async (req, res, next) => {
  try {
    const order = await orderFor(req, req.params.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found', code: 'not_found' });
    const { rows: [tx] } = await db.query('SELECT * FROM payment_transactions WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id]);
    res.set('Cache-Control', 'no-store');
    return res.json({ orderId: order.id, total: Number(order.total), currencyCode: order.currency_code, status: order.status, payment: card.paymentSummary(order, tx), serverTime: new Date().toISOString() });
  } catch (err) { next(err); }
});

// patch-card-basket: "Cancel and back to basket": the buyer (or the guest with the order's email) cancels an order still waiting for its card payment
router.post('/cancel', optionalAuth, express.json({ limit: '8kb' }), async (req, res, next) => {
  try {
    const order = await orderFor(req, req.body?.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found', code: 'not_found' });
    const r = await card.buyerCancel(order.id);
    if (r.paid) return res.status(409).json({ error: 'This order is already paid.', code: 'payment_paid' });
    if (r.askLater) return res.status(503).json({ error: 'We could not check the payment with Amazon right now. Please try again in a minute.', code: 'payment_check_later' });
    return res.json({ cancelled: true, orderId: order.id });
  } catch (err) { next(err); }
});

// patch-card-payment-test: Admin > Payment providers > Amazon Payment Services > "Who can pay by card" (off / test buyers / live)
const adminOnly = [requireAuth, requireRole('admin'), requirePageAccess('paymentMethods')];
router.get('/mode', ...adminOnly, async (req, res, next) => { try { res.json(await cardMode.view()); } catch (err) { next(err); } });
router.put('/mode', ...adminOnly, express.json({ limit: '32kb' }), async (req, res, next) => {
  try {
    const v = await cardMode.saveMode(req.body, req.user.sub);
    try { await require('../audit/helpers').logAdminAction(req, 'card_payment_mode', 'card_payment_settings', '1', { mode: v.mode, testBuyers: v.testEmails.length }); } catch (err) { console.warn('[card] audit (non-fatal):', err.message); }
    res.json(v);
  } catch (err) { if (err instanceof cardMode.CardModeError) return res.status(err.status).json({ error: err.message, code: err.code }); next(err); }
});

module.exports = router;
