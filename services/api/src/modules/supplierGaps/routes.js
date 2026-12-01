// patch-supplier-gaps (migration 175): "Leap is hiring"
//   GET  /supplier-gaps/me                  the gaps in the supplier's Main brands (Opportunities page, the dashboard box)   supplier
//   POST /supplier-gaps/me/leads            { modelId, message? }  "I can supply this"                                       supplier
//   GET  /supplier-gaps/coverage?brandId=   every model with its numbers (Suppliers › Coverage gaps)                         admin · Suppliers
//   PUT  /supplier-gaps/hiring/:modelId     { hiring, priority, categories, note }  Leap's "hiring" mark                       admin · Suppliers
//   GET  /supplier-gaps/leads               the "I can supply this" leads                                                     admin · Suppliers
//   POST /supplier-gaps/leads/:id/handled   { note? }                                                                         admin · Suppliers
const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const gaps = require('./gaps');

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('suppliers')];
const fail = (res, next, err) => (err instanceof gaps.GapsError ? res.status(err.statusCode).json({ error: err.message }) : next(err));

router.get('/me', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await gaps.forSupplier(req.user.supplierId)); } catch (err) { fail(res, next, err); }
});
router.post('/me/leads', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await gaps.addLead(req.user.supplierId, req.body)); } catch (err) { fail(res, next, err); }
});
// patch-supplier-gaps-2: the supplier's weekly "new gaps" email on / off
router.put('/me/settings', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    if (typeof (req.body && req.body.weeklyEmail) !== 'boolean') return res.status(400).json({ error: 'weeklyEmail must be true or false' });
    await require('../../../db/pool').query('UPDATE suppliers SET gap_emails_off = $2 WHERE id = $1', [req.user.supplierId, !req.body.weeklyEmail]);
    res.json({ weeklyEmail: req.body.weeklyEmail });
  } catch (err) { fail(res, next, err); }
});
router.get('/coverage', ...admin, async (req, res, next) => {
  try { res.json(await gaps.coverage(typeof req.query.brandId === 'string' && req.query.brandId ? req.query.brandId : null)); } catch (err) { fail(res, next, err); }
});
router.put('/hiring/:modelId', ...admin, async (req, res, next) => {
  try {
    const out = await gaps.setHiring(req.params.modelId, req.body, req.user.sub);
    await logAdminAction(req, out.hiring ? 'supplier_hiring_set' : 'supplier_hiring_removed', 'vehicle_model', req.params.modelId, { model: out.label, ...(out.hiring || {}) });
    res.json(out);
    if (out.hiring && (out.isNew || out.bonusTurnedOn)) require('./alerts').tellHiring(req.params.modelId);      // patch-supplier-gaps-2: the suppliers of that brand get a bell
  } catch (err) { fail(res, next, err); }
});
router.get('/leads', ...admin, async (req, res, next) => {
  try { res.json(await gaps.listLeads()); } catch (err) { fail(res, next, err); }
});
router.post('/leads/:id/handled', ...admin, async (req, res, next) => {
  try {
    if (!/^\d{1,15}$/.test(String(req.params.id))) return res.status(404).json({ error: 'Lead not found' });
    const out = await gaps.handleLead(req.params.id, req.user.sub, req.body && req.body.note);
    await logAdminAction(req, 'supplier_lead_handled', 'supplier', out.supplierId, { leadId: out.id });
    res.json(out);
  } catch (err) { fail(res, next, err); }
});

module.exports = router;
