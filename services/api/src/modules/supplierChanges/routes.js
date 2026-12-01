// patch-supplier-lock (migration 174): Leap's side of the supplier change requests, and the supplier cancelling its own.
//   GET    /supplier-changes/supplier/:id     a supplier's verification and payout account changes (waiting and history)    admin · Suppliers
//   POST   /supplier-changes/:id/approve      approve a waiting change                                                     admin · Suppliers
//   POST   /supplier-changes/:id/reject       { reason }  not accepted (the supplier reads the reason)                       admin · Suppliers
//   GET    /supplier-changes/export.xlsx      every supplier's data: Suppliers, Documents, Bank changes (accounts: last 4)   admin · Suppliers
//   DELETE /supplier-changes/me/:kind         the supplier cancels its waiting change (verification | bank)                 supplier
const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const verification = require('../supplierVerification/helpers');
const bank = require('./bank');

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('suppliers')];
const sendError = (res, next, err) => (err && err.statusCode && err.statusCode < 500 ? res.status(err.statusCode).json({ error: err.message }) : next(err));

router.get('/export.xlsx', ...admin, async (req, res, next) => {
  try {
    const out = await require('./export').buildSupplierWorkbook(`${req.protocol}://${req.get('host')}`);
    await logAdminAction(req, 'supplier_data_exported', 'supplier', 'all', { suppliers: out.counts.suppliers, documents: out.counts.documents, bankChanges: out.counts.bank });
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${out.fileName}"`,
      'Content-Length': String(out.buffer.length),
      'Access-Control-Expose-Headers': 'Content-Disposition',
    });
    res.send(Buffer.from(out.buffer));
  } catch (err) { next(err); }
});

router.get('/supplier/:id', ...admin, async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT * FROM supplier_change_requests WHERE supplier_id = $1 AND kind = 'verification' ORDER BY created_at DESC LIMIT 100", [req.params.id]);
    res.json({ verification: rows.map(verification.requestDto), bank: await bank.adminView(req.params.id) });
  } catch (err) { next(err); }
});

async function decide(req, res, next, approve) {
  try {
    if (!/^\d{1,15}$/.test(String(req.params.id))) return res.status(404).json({ error: 'Request not found' });
    const { rows } = await db.query('SELECT kind, supplier_id FROM supplier_change_requests WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Request not found' });
    const who = { id: req.user.sub, email: req.user.email };
    const reason = req.body && typeof req.body.reason === 'string' ? req.body.reason : null;
    const out = rows[0].kind === 'bank' ? await bank.decide(req.params.id, approve, who, reason) : await verification.decideVerificationChange(req.params.id, approve, who, reason);
    await logAdminAction(req, approve ? 'supplier_change_approved' : 'supplier_change_rejected', 'supplier', rows[0].supplier_id,
      { requestId: Number(req.params.id), kind: rows[0].kind, changed: out.changed || ['bank'], reason: approve ? undefined : reason, ...(out.accountLast4 ? { accountLast4: out.accountLast4 } : {}), ...(out.unfrozen ? { unfrozen: true } : {}) });
    res.json(out);
  } catch (err) { sendError(res, next, err); }
}
router.post('/:id/approve', ...admin, (req, res, next) => decide(req, res, next, true));
router.post('/:id/reject', ...admin, (req, res, next) => decide(req, res, next, false));

router.delete('/me/:kind', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    if (req.params.kind === 'bank') return res.json(await bank.cancelForSupplier(req.user.supplierId));
    if (req.params.kind === 'verification') return res.json(await verification.cancelForSupplier(req.user.supplierId));
    res.status(404).json({ error: 'kind must be verification or bank' });
  } catch (err) { next(err); }
});

module.exports = router;
