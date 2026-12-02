// patch-supplier-lock (migration 174): Leap's side of the supplier change requests, and the supplier cancelling its own.
//   GET    /supplier-changes/supplier/:id     a supplier's verification and payout account changes (waiting and history)    admin · Suppliers
//   POST   /supplier-changes/:id/approve      approve a waiting change                                                     admin · Suppliers
//   POST   /supplier-changes/:id/reject       { reason }  not accepted (the supplier reads the reason)                       admin · Suppliers
//   GET    /supplier-changes/export.xlsx      every supplier's data: Suppliers, Documents, Bank changes (accounts: last 4)   admin · Suppliers
//   DELETE /supplier-changes/me/:kind         the supplier cancels its waiting change (verification | bank)                 supplier
//   GET    /supplier-changes/waiting          every change waiting for approval (accounts: last 4)                          admin · Suppliers or Payouts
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

// patch-admin-changes-waiting: every change waiting for approval, for the Suppliers page, the Overview and Finance > Payouts
// (admins with Suppliers or Payouts access). Account numbers: the last 4 digits only.
const last4Of = (n) => String(n || '').replace(/\s+/g, '').slice(-4);
router.get('/waiting', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { hasPageAccess } = require('../auth/middleware');
    if (!(await hasPageAccess(req.user.sub, 'suppliers')) && !(await hasPageAccess(req.user.sub, 'payouts'))) return res.status(403).json({ error: "You don't have access to this page." });
    const { rows } = await db.query(
      `SELECT r.id, r.supplier_id, s.name AS supplier_name, r.kind, r.changed, r.created_at, r.requested, r.previous
         FROM supplier_change_requests r JOIN suppliers s ON s.id = r.supplier_id
        WHERE r.status = 'pending' ORDER BY r.created_at`);
    const { itemList } = require('./notify');
    const account = (v) => (v && v.accountNumber ? { bankName: v.bankName || '', last4: last4Of(v.accountNumber), accountType: v.accountType || null } : null);
    const items = rows.map((r) => ({
      id: Number(r.id), supplierId: r.supplier_id, supplierName: r.supplier_name, kind: r.kind, createdAt: r.created_at,
      ...(r.kind === 'bank' ? { newAccount: account(r.requested), currentAccount: account(r.previous) } : { changed: r.changed || [], items: itemList(r.changed, 'en') }),
    }));
    res.json({ items, counts: { all: items.length, bank: items.filter((i) => i.kind === 'bank').length, verification: items.filter((i) => i.kind !== 'bank').length } });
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
