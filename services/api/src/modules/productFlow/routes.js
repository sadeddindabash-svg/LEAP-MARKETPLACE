// patch-products-go-live: Moderation -> Rules ("How a new product goes live") and a product's automatic history. Admins with Moderation access.
const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const flow = require('./service');

const router = express.Router();
const guard = [requireAuth, requireRole('admin'), requirePageAccess('moderation')];

router.get('/', ...guard, async (req, res, next) => {
  try { res.json(await flow.getRules()); } catch (err) { next(err); }
});
router.put('/', ...guard, async (req, res, next) => {
  try {
    const rules = await flow.saveRules(req.body, req.user.sub);
    await logAdminAction(req, 'product_live_rules_saved', 'settings', 'product_live_rules', rules);
    res.json(rules);
  } catch (err) {
    if (err instanceof flow.RulesError) return res.status(400).json({ error: err.message });
    next(err);
  }
});
router.get('/history/:productId', ...guard, async (req, res, next) => {
  try { res.json(await flow.history(req.params.productId)); } catch (err) { next(err); }
});
// run the checks now (instead of waiting up to 15 minutes)
router.post('/run', ...guard, async (req, res, next) => {
  try { res.json(await flow.processNew(null, { limit: 300 })); } catch (err) { next(err); }
});

module.exports = router;
