const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { describeControls } = require('../supplier/orderRules');
const noAnswer = require('./noAnswer');
const decisions = require('./decisions');      // patch-refusal-requests: Leap's decision on a refusal      // send again / move to another supplier (unanswered orders) and the rules for it
const { REFUSAL_REASONS, ResponseError, acceptSubOrder, refuseSubOrder, announceRefusal, listForAdmin, alternativesFor, markHandled, reassignRefused, announceReassignment } = require('./helpers');

// ---------------- the supplier's answer: mounted at /supplier/me/orders
const supplierRouter = express.Router();

async function inTransaction(fn) {
  const client = await db.getPool().connect();
  try { await client.query('BEGIN'); const result = await fn(client); await client.query('COMMIT'); return result; }
  catch (err) { await client.query('ROLLBACK'); throw err; }
  finally { client.release(); }
}
const fail = (res, err, next) => (err instanceof ResponseError || err instanceof noAnswer.NoAnswerError ? res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) }) : next(err));

// POST /:subOrderId/accept   the same steps as before (preparing, then ship to the hub); after this the order can no longer be refused here
supplierRouter.post('/:subOrderId/accept', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const row = await inTransaction((client) => acceptSubOrder(client, { subOrderId: req.params.subOrderId, supplierId: req.user.supplierId }));
    res.json({ subOrderId: row.id, orderId: row.order_id, status: row.status, acceptedAt: row.accepted_at, ...describeControls({ status: row.status, hubShipmentStatus: null }) });
  } catch (err) { fail(res, err, next); }
});

// POST /:subOrderId/refuse  { reason, note? }   reason: out_of_stock | price_changed | discontinued | cannot_ship_in_time | other (other needs a short note)
supplierRouter.post('/:subOrderId/refuse', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { reason, note, prices, days } = req.body || {};      // patch-refusal-requests: prices [{ productId, price }] (price changed), days 1-10 (can't ship in time)
    // patch-leap-decides-share: Orders > Rules > "Refuses": "Ask me" = every refusal waits for Leap's decision (nothing is cancelled before it);
    // "Give it to another supplier automatically" = as before (moved at once, or cancelled and refunded when nobody has it)
    const refuseRules = await noAnswer.getRules().catch(() => null);
    const waitForLeap = !refuseRules || refuseRules.onRefuse !== 'move';
    const result = await inTransaction((client) => refuseSubOrder(client, { subOrderId: req.params.subOrderId, supplierId: req.user.supplierId, reason, note, newPrices: prices, shipDays: days, waitForLeap }));
    if (result.request) {
      res.json({ subOrderId: result.subOrder.id, orderId: result.subOrder.order_id, status: result.subOrder.status, refusalReason: result.subOrder.refusal_reason, refusalRequest: { status: 'waiting', prices: result.subOrder.refusal_request_prices, days: result.subOrder.refusal_request_days }, orderCancelled: false, ...describeControls({ status: result.subOrder.status, hubShipmentStatus: null, leapDeciding: true }) });
      return decisions.announceRequest(result);
    }
    res.json({ subOrderId: result.subOrder.id, orderId: result.subOrder.order_id, status: result.subOrder.status, refusalReason: result.subOrder.refusal_reason, orderCancelled: result.orderCancelled, ...describeControls({ status: 'cancelled', hubShipmentStatus: null }) });
    noAnswer.afterRefusal(result, announceRefusal, reassignRefused, announceReassignment);      // Orders > Rules > step 2 "Refuses"
  } catch (err) { fail(res, err, next); }
});

// patch-part-offers: Leap's offers of a part the supplier doesn't list (Orders > Offers from Leap). The supplier sees the part, never a price.
const offers = require('./offers');
supplierRouter.get('/offers', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await offers.offersForSupplier(req.user.supplierId)); } catch (err) { fail(res, err, next); }
});
supplierRouter.post('/offers/:offerId/accept', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const r = await inTransaction((client) => offers.acceptOffer(client, { offerId: Number(req.params.offerId) || 0, supplierId: req.user.supplierId, items: req.body?.items, shipDays: req.body?.shipDays }));
    res.json({ status: r.status, ...(r.newSubOrderId ? { subOrderId: r.newSubOrderId } : {}) });
    offers.announce(r.status, r);
  } catch (err) { fail(res, err, next); }
});
supplierRouter.post('/offers/:offerId/decline', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const r = await inTransaction((client) => offers.declineOffer(client, { offerId: Number(req.params.offerId) || 0, supplierId: req.user.supplierId }));
    res.json({ status: 'declined' });
    offers.announce('declined', r);
  } catch (err) { fail(res, err, next); }
});

// ---------------- the admin's side: mounted at /supplier-responses
const adminRouter = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('orders')];

// GET /?filter=open|handled|all   the refused orders and the ones nobody answered in 24 hours
adminRouter.get('/', ...admin, async (req, res, next) => {
  try { res.json(await listForAdmin({ filter: req.query.filter || 'open' })); } catch (err) { fail(res, err, next); }
});
adminRouter.get('/reasons', ...admin, (req, res) => res.json(REFUSAL_REASONS));
// patch-refusal-requests: the staff a refusal can be given to; the open refusals of one order (the order page); Leap's decision
adminRouter.get('/staff', ...admin, async (req, res, next) => {
  try { res.json(await decisions.staffList()); } catch (err) { fail(res, err, next); }
});
adminRouter.get('/order/:orderId', ...admin, async (req, res, next) => {
  try { res.json(await listForAdmin({ filter: 'order', orderId: req.params.orderId })); } catch (err) { fail(res, err, next); }
});
// POST /:subOrderId/decide  { decision: confirm | refuse | move | staff | cancel, note?, staffId?, items? }
adminRouter.post('/:subOrderId/decide', ...admin, require('../auth/middleware').requireFunction(['orders', 'refusal']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const b = req.body || {};
    const r = await inTransaction((client) => decisions.decide(client, { subOrderId: Number(req.params.subOrderId), decision: b.decision, note: b.note, staffId: b.staffId, items: b.items, adminId: req.user.sub }));
    await logAdminAction(req, `supplier_refusal_${r.decision}`, 'sub_order', req.params.subOrderId, { note: r.note || null, amount: r.amount || null, staff: r.staff?.id || null });
    res.json({ subOrderId: r.subOrderId, orderId: r.orderId, decision: r.decision, amount: r.amount ?? null, movedTo: r.moved ? { subOrderId: r.moved.newSubOrderId, supplierId: r.moved.newSupplierId } : null });
    decisions.announceDecision(r);
  } catch (err) { fail(res, err, next); }
});

// The rules for an order nobody answered in 24 hours (one set for the shop). GET returns them; PUT { thenAction, pickBy, maxPriceIncreasePct, ifNone, maxResends } saves them.
adminRouter.get('/no-answer-rules', ...admin, async (req, res, next) => {
  try { res.json(await noAnswer.getRules()); } catch (err) { fail(res, err, next); }
});
adminRouter.put('/no-answer-rules', ...admin, require('../auth/middleware').requireFunction(['orders', 'rules']) /* patch-team-functions */, async (req, res, next) => {
  try { const saved = await noAnswer.saveRules(req.body, req.user.sub); await logAdminAction(req, 'order_no_answer_rules_saved', 'settings', 'order_no_answer_rules', saved); res.json(saved); } catch (err) { fail(res, err, next); }
});
// The orders waiting for their supplier's first answer (Rules page: what a new answer time does to them).
adminRouter.get('/waiting-orders', ...admin, async (req, res, next) => {
  try { res.json(await noAnswer.waitingOrders()); } catch (err) { fail(res, err, next); }
});
// The order's history of these steps (no answer, sent again, moved, passed to the admin).
adminRouter.get('/:subOrderId/history', ...admin, async (req, res, next) => {
  try { res.json(await noAnswer.historyFor(req.params.subOrderId)); } catch (err) { fail(res, err, next); }
});
// The other suppliers that can take this whole order (same OEM number, enough stock), sorted by the rules, each with its price compared to the first supplier's.
adminRouter.get('/:subOrderId/candidates', ...admin, async (req, res, next) => {
  try { res.json(await noAnswer.candidatesFor(req.params.subOrderId, await noAnswer.getRules())); } catch (err) { fail(res, err, next); }
});
// POST /:subOrderId/resend   24 more hours for the same supplier (an order it has not answered)
adminRouter.post('/:subOrderId/resend', ...admin, require('../auth/middleware').requireFunction(['orders', 'refusal']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const r = await inTransaction((client) => noAnswer.resendSubOrder(client, { subOrderId: req.params.subOrderId, byAdmin: req.user.sub }));
    await logAdminAction(req, 'supplier_no_answer_resent', 'sub_order', req.params.subOrderId, { timesSent: r.timesSent });
    res.json({ subOrderId: r.subOrder.id, timesSent: r.timesSent, respondBy: r.subOrder.respond_by });
    noAnswer.announceResend(r.subOrder, r.timesSent, r.waitHours);
  } catch (err) { fail(res, err, next); }
});
// POST /:subOrderId/refunded  { reference }   the buyer was refunded by hand (Stripe / PayPal) for a part nobody could take
adminRouter.post('/:subOrderId/refunded', ...admin, require('../auth/middleware').requireFunction(['orders', 'refund']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const result = await inTransaction((client) => noAnswer.markRefunded(client, { subOrderId: req.params.subOrderId, reference: req.body?.reference, byAdmin: req.user.sub }));
    await logAdminAction(req, 'supplier_no_answer_refunded', 'sub_order', req.params.subOrderId, { amount: result.amount, reference: result.reference });
    res.json({ subOrderId: Number(req.params.subOrderId), refunded: true, amount: result.amount, reference: result.reference });
    noAnswer.announceRefunded(result);
  } catch (err) { fail(res, err, next); }
});
// POST /:subOrderId/move  { items: [{ productId, alternativeProductId }] }   give an unanswered order to another supplier with the same OEM number
adminRouter.post('/:subOrderId/move', ...admin, require('../auth/middleware').requireFunction(['orders', 'refusal']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const result = await inTransaction((client) => noAnswer.moveSubOrder(client, { subOrderId: req.params.subOrderId, mapping: req.body?.items, byAdmin: req.user.sub }));
    await logAdminAction(req, 'supplier_no_answer_moved', 'sub_order', req.params.subOrderId, { newSubOrderId: result.newSubOrderId, newSupplierId: result.newSupplierId });
    res.status(201).json({ subOrderId: Number(req.params.subOrderId), movedTo: { subOrderId: result.newSubOrderId, supplierId: result.newSupplierId } });
    noAnswer.announceMove(result, false);
  } catch (err) { fail(res, err, next); }
});
adminRouter.get('/:subOrderId/alternatives', ...admin, async (req, res, next) => {
  try { res.json(await alternativesFor(req.params.subOrderId)); } catch (err) { fail(res, err, next); }
});
adminRouter.post('/:subOrderId/handled', ...admin, require('../auth/middleware').requireFunction(['orders', 'refusal']) /* patch-team-functions */, async (req, res, next) => {
  try { await markHandled(req.params.subOrderId, req.user.sub, req.body?.note); await logAdminAction(req, 'supplier_refusal_handled', 'sub_order', req.params.subOrderId, {}); res.json({ subOrderId: Number(req.params.subOrderId), handled: true }); } catch (err) { fail(res, err, next); }
});
// POST /:subOrderId/reassign  { items: [{ productId, alternativeProductId }] }
adminRouter.post('/:subOrderId/reassign', ...admin, require('../auth/middleware').requireFunction(['orders', 'refusal']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const result = await inTransaction((client) => reassignRefused(client, { subOrderId: req.params.subOrderId, adminId: req.user.sub, mapping: req.body?.items }));
    await logAdminAction(req, 'supplier_refusal_reassigned', 'sub_order', req.params.subOrderId, { newSubOrderId: result.newSubOrderId, newSupplierId: result.newSupplierId });
    res.status(201).json({ subOrderId: Number(req.params.subOrderId), reassignedTo: { subOrderId: result.newSubOrderId, supplierId: result.newSupplierId } });
    announceReassignment(result);
  } catch (err) { fail(res, err, next); }
});

// patch-part-offers: offer the part to a supplier who doesn't list it (same country only)
const refusalFn = require('../auth/middleware').requireFunction(['orders', 'refusal']);
adminRouter.get('/:subOrderId/offer-suppliers', ...admin, async (req, res, next) => {
  try { res.json(await offers.offerSuppliers(Number(req.params.subOrderId) || 0)); } catch (err) { fail(res, err, next); }
});
adminRouter.post('/:subOrderId/offers', ...admin, refusalFn, async (req, res, next) => {
  try {
    const r = await inTransaction((client) => offers.createOffer(client, { subOrderId: Number(req.params.subOrderId) || 0, supplierId: req.body?.supplierId, adminId: req.user.sub }));
    await logAdminAction(req, 'part_offer_created', 'sub_order', req.params.subOrderId, { offerId: r.offer.id, supplierId: r.offer.supplier_id });
    res.status(201).json(offers.publicOffer(r.offer));
    offers.announce('created', r);
  } catch (err) { fail(res, err, next); }
});
adminRouter.post('/offers/:offerId/withdraw', ...admin, refusalFn, async (req, res, next) => {
  try {
    const o = await inTransaction((client) => offers.withdrawOffer(client, { offerId: Number(req.params.offerId) || 0, adminId: req.user.sub }));
    await logAdminAction(req, 'part_offer_withdrawn', 'sub_order', String(o.sub_order_id), { offerId: o.id });
    res.json(offers.publicOffer(o));
    offers.announce('withdrawn', { offer: o });
  } catch (err) { fail(res, err, next); }
});
adminRouter.post('/offers/:offerId/price-check', ...admin, refusalFn, async (req, res, next) => {
  try {
    const accept = req.body?.accept === true;
    const r = await inTransaction((client) => offers.decidePriceCheck(client, { offerId: Number(req.params.offerId) || 0, adminId: req.user.sub, accept }));
    await logAdminAction(req, accept ? 'part_offer_price_accepted' : 'part_offer_price_declined', 'sub_order', String(r.offer.sub_order_id), { offerId: r.offer.id });
    res.json({ status: r.status, ...(r.newSubOrderId ? { subOrderId: r.newSubOrderId } : {}) });
    const { rows } = await db.query('SELECT name FROM suppliers WHERE id = $1', [r.offer.supplier_id]);
    offers.announce(accept ? 'accepted' : 'price_declined', { ...r, offer: { ...r.offer, supplier_name: rows[0]?.name } });
  } catch (err) { fail(res, err, next); }
});

module.exports = { supplierRouter, adminRouter };
