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
router.put('/:isoCode', ...admin, async (req, res, next) => {
  try { res.json({ country: await saveRule(req.params.isoCode, req.body, req.user.sub) }); } catch (err) {
    if (err instanceof LocalRuleError) return res.status(err.status || 400).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
