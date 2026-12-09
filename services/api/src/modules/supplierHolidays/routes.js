// patch-supplier-holidays (migration 190): /supplier-holidays
//   supplier: GET /me · POST /me · DELETE /me/:id (not started yet) · POST /me/:id/end (back early)
//   admin (Suppliers page access): GET /?scope=current|past · POST / {supplierId, firstDay, lastDay, note} · PUT /:id · DELETE /:id
const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const h = require('./helpers');

const router = express.Router();
const fail = (res, next) => (err) => {
  if (err instanceof h.HolidayError) return res.status(err.status).json({ error: err.message, code: err.code });
  return next(err);
};
const idOk = (id) => /^\d{1,18}$/.test(String(id));

router.get('/me', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await h.listForSupplier(req.user.supplierId)); } catch (err) { fail(res, next)(err); }
});

router.post('/me', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    await h.create(req.user.supplierId, req.body, req.user.sub);
    res.status(201).json(await h.listForSupplier(req.user.supplierId));
  } catch (err) { fail(res, next)(err); }
});

router.delete('/me/:id', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    if (!idOk(req.params.id)) return res.status(404).json({ error: 'Holiday not found.', code: 'not_found' });
    await h.cancelOwn(req.user.supplierId, req.params.id, req.user.sub);
    res.json(await h.listForSupplier(req.user.supplierId));
  } catch (err) { fail(res, next)(err); }
});

router.post('/me/:id/end', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    if (!idOk(req.params.id)) return res.status(404).json({ error: 'Holiday not found.', code: 'not_found' });
    await h.endOwnNow(req.user.supplierId, req.params.id, req.user.sub);
    res.json(await h.listForSupplier(req.user.supplierId));
  } catch (err) { fail(res, next)(err); }
});

// ---- admin
router.get('/', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try { res.json(await h.listAll({ scope: req.query.scope === 'past' ? 'past' : 'current' })); } catch (err) { fail(res, next)(err); }
});

router.post('/', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const supplierId = String((req.body && req.body.supplierId) || '');
    const { rows } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
    if (!rows.length) return res.status(404).json({ error: 'Supplier not found', code: 'supplier_not_found' });
    const id = await h.create(supplierId, req.body, req.user.sub, { forAdmin: true });
    await logAdminAction(req, 'supplier_holiday_added', 'supplier', supplierId, { supplierName: rows[0].name, holidayId: String(id), firstDay: req.body.firstDay, lastDay: req.body.lastDay });
    res.status(201).json(await h.listAll());
  } catch (err) { fail(res, next)(err); }
});

router.put('/:id', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    if (!idOk(req.params.id)) return res.status(404).json({ error: 'Holiday not found.', code: 'not_found' });
    const supplierId = await h.adminUpdate(req.params.id, req.body, req.user.sub);
    await logAdminAction(req, 'supplier_holiday_changed', 'supplier', supplierId, { holidayId: req.params.id, firstDay: req.body.firstDay, lastDay: req.body.lastDay });
    res.json(await h.listAll());
  } catch (err) { fail(res, next)(err); }
});

router.delete('/:id', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    if (!idOk(req.params.id)) return res.status(404).json({ error: 'Holiday not found.', code: 'not_found' });
    const supplierId = await h.adminDelete(req.params.id, req.user.sub);
    await logAdminAction(req, 'supplier_holiday_deleted', 'supplier', supplierId, { holidayId: req.params.id });
    res.json(await h.listAll());
  } catch (err) { fail(res, next)(err); }
});

module.exports = router;
