// patch-china-payouts (migration 178): Admin > Payouts > 🇨🇳 China transfers, and the supplier's receipts.
//   GET  /china-payouts/candidates                      suppliers paid in yuan owed now, with their accounts and checks      admin · Payouts
//   GET  /china-payouts/batches                         the last 50 batches                                                    admin · Payouts
//   POST /china-payouts/batches                         prepare { items: [{ supplierId, method: bank|alipay }], note? }         admin · Payouts
//   GET  /china-payouts/batches/:id                     one batch (full account numbers and payment codes once approved)        admin · Payouts
//   POST /china-payouts/batches/:id/approve             by ANOTHER admin                                                         admin · Payouts
//   POST /china-payouts/batches/:id/cancel              while nothing is paid                                                    admin · Payouts
//   GET  /china-payouts/batches/:id/bank-file           the Excel for the bank's bulk transfer                                   admin · Payouts
//   POST /china-payouts/batches/:id/items/:itemId/paid  { reference, receiptUrl? }: records the payout                           admin · Payouts
//   POST /china-payouts/batches/:id/items/:itemId/skip  { reason }                                                               admin · Payouts
//   GET  /china-payouts/me/receipts                     the supplier's paid lines (method, reference, receipt)                   supplier
const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const batches = require('./batches');

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('payouts')];
const who = (req) => ({ id: req.user.sub, email: req.user.email || null });
const fail = (res, next, err) => (err instanceof batches.BatchError ? res.status(err.statusCode).json({ error: err.message }) : next(err));
const num = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : 0; };

router.get('/candidates', ...admin, async (req, res, next) => { try { res.json(await batches.candidates()); } catch (err) { fail(res, next, err); } });
router.get('/batches', ...admin, async (req, res, next) => { try { res.json(await batches.listBatches()); } catch (err) { fail(res, next, err); } });
router.post('/batches', ...admin, async (req, res, next) => {
  try {
    const b = await batches.prepare(req.body, who(req));
    await logAdminAction(req, 'china_payout_batch_prepared', 'payout_batch', b.id, { lines: b.items.length, total: b.total });
    res.status(201).json(b);
  } catch (err) { fail(res, next, err); }
});
router.get('/batches/:id', ...admin, async (req, res, next) => { try { res.json(await batches.getBatch(num(req.params.id))); } catch (err) { fail(res, next, err); } });
router.post('/batches/:id/approve', ...admin, async (req, res, next) => {
  try {
    const b = await batches.approve(num(req.params.id), who(req));
    await logAdminAction(req, 'china_payout_batch_approved', 'payout_batch', b.id, { total: b.total });
    res.json(b);
  } catch (err) { fail(res, next, err); }
});
router.post('/batches/:id/cancel', ...admin, async (req, res, next) => {
  try {
    const b = await batches.cancel(num(req.params.id));
    await logAdminAction(req, 'china_payout_batch_cancelled', 'payout_batch', b.id, {});
    res.json(b);
  } catch (err) { fail(res, next, err); }
});
router.get('/batches/:id/bank-file', ...admin, async (req, res, next) => {
  try {
    const f = await batches.bankFile(num(req.params.id));
    await logAdminAction(req, 'china_payout_bank_file', 'payout_batch', num(req.params.id), { lines: f.lines, total: f.total });
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.set('Content-Disposition', `attachment; filename="${f.name}"`);
    res.send(Buffer.from(f.buffer));
  } catch (err) { fail(res, next, err); }
});
router.post('/batches/:id/items/:itemId/paid', ...admin, async (req, res, next) => {
  try {
    const b = await batches.markPaid(num(req.params.id), num(req.params.itemId), req.body, who(req));
    const line = b.items.find((x) => x.id === num(req.params.itemId));
    await logAdminAction(req, 'china_payout_paid', 'payout', b.payoutId, { batchId: b.id, supplierId: line && line.supplierId, method: line && line.method, amount: line && line.amount, reference: line && line.reference });
    res.json(b);
  } catch (err) { fail(res, next, err); }
});
router.post('/batches/:id/items/:itemId/skip', ...admin, async (req, res, next) => {
  try {
    const b = await batches.skip(num(req.params.id), num(req.params.itemId), req.body);
    await logAdminAction(req, 'china_payout_skipped', 'payout_batch', b.id, { itemId: num(req.params.itemId) });
    res.json(b);
  } catch (err) { fail(res, next, err); }
});
// patch-admin-pay-panel: Payouts > Amount owed > "Pay…" (one supplier, one admin, straight away; like "Record payout")
//   GET  /china-payouts/pay-one/:supplierId   what is owed now, the full bank account and the Alipay (payment code link)   admin · Payouts
//   POST /china-payouts/pay-one/:supplierId   { method, reference?, receiptUrl?, expectedAmount }: records the payout      admin · Payouts
router.get('/pay-one/:supplierId', ...admin, async (req, res, next) => { try { res.json(await batches.payOneView(String(req.params.supplierId))); } catch (err) { fail(res, next, err); } });
router.post('/pay-one/:supplierId', ...admin, async (req, res, next) => {
  try {
    const out = await batches.payOne(String(req.params.supplierId), req.body, who(req));
    await logAdminAction(req, 'china_payout_paid_one', 'supplier', String(req.params.supplierId), { payoutId: out.payoutId, batchId: out.batchId, amount: out.amount, method: out.method, reference: (req.body && req.body.reference) || null, receipt: Boolean(req.body && req.body.receiptUrl) });
    res.status(201).json(out);
  } catch (err) { fail(res, next, err); }
});

router.get('/me/receipts', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await batches.receiptsForSupplier(req.user.supplierId)); } catch (err) { fail(res, next, err); }
});

module.exports = router;
