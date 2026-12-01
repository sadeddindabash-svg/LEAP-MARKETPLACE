// patch-supplier-devices (migration 177): which device suppliers use the portal on
//   POST /supplier-devices/me/ping           { kind: phone|tablet|computer }  once per browser session                supplier
//   POST /supplier-devices/me/send-link      emails the portal link to the signed-in user (3 an hour)                   supplier
//   GET  /supplier-devices/summary?days=30   the share per device, per supplier (Suppliers > Devices)                   admin · Suppliers
//   POST /supplier-devices/:supplierId/tips  "use your PC" tips: bell + email in the supplier's language (once a week)   admin · Suppliers
const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const devices = require('./devices');

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('suppliers')];
const fail = (res, next, err) => (err instanceof devices.DevicesError ? res.status(err.statusCode).json({ error: err.message }) : next(err));

router.post('/me/ping', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await devices.ping(req.user.supplierId, req.user.sub, req.body && req.body.kind)); } catch (err) { fail(res, next, err); }
});
router.post('/me/send-link', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await devices.sendLink(req.user.supplierId, req.user.sub)); } catch (err) { fail(res, next, err); }
});
router.get('/summary', ...admin, async (req, res, next) => {
  try { res.json(await devices.summary(req.query.days)); } catch (err) { fail(res, next, err); }
});
router.post('/:supplierId/tips', ...admin, async (req, res, next) => {
  try {
    const out = await devices.sendTips(req.params.supplierId, req.user.sub);
    await logAdminAction(req, 'supplier_device_tips_sent', 'supplier', req.params.supplierId, { name: out.name });
    res.json(out);
  } catch (err) { fail(res, next, err); }
});

module.exports = router;
