const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { allRules, saveRule, LocalRuleError } = require('./rules');

// patch-local-sales: Financial > Pricing > Local sales (the admin's "pricing" page permission).
//   GET /local-sales            every country's numbers
//   PUT /local-sales/:isoCode   saves one country
const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('pricing')];

router.get('/', ...admin, async (req, res, next) => {
  try { res.json({ countries: await allRules() }); } catch (err) { next(err); }
});
// patch-gulf-route: Financial > Pricing > Saudi → Gulf (the same permission)
//   GET /local-sales/export/SA   the route's numbers and every country's
//   PUT /local-sales/export/SA   saves them all at once
const exportRoutes = require('./exportRoutes');
router.get('/export/:fromIso', ...admin, async (req, res, next) => {
  try {
    const route = await exportRoutes.getRoute(req.params.fromIso);
    if (!route) return res.status(404).json({ error: 'Unknown route.' });
    // the store's rates (1 US dollar in each money) for the page's price example; a country without one is not shown the products
    const curs = [route.currency, ...route.countries.map((c) => c.currency)];
    const { rows } = await require('../../../db/pool').query('SELECT currency_pair, rate FROM fx_rates WHERE currency_pair = ANY($1)', [curs.map((c) => `USD_${c}`)]);
    const rates = Object.fromEntries(rows.filter((r) => Number(r.rate) > 0).map((r) => [r.currency_pair.slice(4), Number(r.rate)]));
    res.json({ route, rates });
  } catch (err) { next(err); }
});
router.put('/export/:fromIso', ...admin, async (req, res, next) => {
  try { res.json({ route: await exportRoutes.saveRoute(req.params.fromIso, req.body, req.user.sub) }); } catch (err) {
    if (err instanceof exportRoutes.ExportRouteError) return res.status(err.status || 400).json({ error: err.message });
    next(err);
  }
});
// patch-gulf-courier: the Gulf courier box on the admin's order page (the "orders" permission)
//   GET /local-sales/gulf/parts/:subOrderId   { gulf: null } for a part that does not go to a Gulf buyer
//   PUT /local-sales/gulf/parts/:subOrderId   { courier, trackingNumber, pickupOn, costSar? }
const gulfCourier = require('./gulfCourier');
const orders = [requireAuth, requireRole('admin'), requirePageAccess('orders')];
router.get('/gulf/parts/:subOrderId', ...orders, async (req, res, next) => {
  try { res.json({ gulf: await gulfCourier.adminView(Number(req.params.subOrderId) || 0) }); } catch (err) { next(err); }
});
router.put('/gulf/parts/:subOrderId', ...orders, async (req, res, next) => {
  try { res.json({ gulf: await gulfCourier.book({ adminId: req.user.sub, subOrderId: Number(req.params.subOrderId) || 0, body: req.body }) }); } catch (err) {
    if (err instanceof gulfCourier.GulfCourierError) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    next(err);
  }
});
router.put('/:isoCode', ...admin, async (req, res, next) => {
  try { res.json({ country: await saveRule(req.params.isoCode, req.body, req.user.sub) }); } catch (err) {
    if (err instanceof LocalRuleError) return res.status(err.status || 400).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
