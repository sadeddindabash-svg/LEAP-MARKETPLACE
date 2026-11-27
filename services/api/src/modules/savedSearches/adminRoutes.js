const express = require('express');
const { requireAuth, requireRole: roleOnly, adminRoleWithPages } = require('../auth/middleware');
// patch-security-fixes-2: an admin-only route here also needs the admin's page permission (settings, overview); before, any admin could use it.
const requireRole = adminRoleWithPages(roleOnly, ['settings', 'overview']);
const { checkAllSavedSearches } = require('./check');

/**
 * Real, admin-triggerable saved-search sweep (migration 039) -- same
 * reasoning as the price-drop equivalent: genuinely useful for an
 * admin who doesn't want to wait for the next real scheduled tick,
 * and for automated testing.
 */
const router = express.Router();

router.post('/check', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const result = await checkAllSavedSearches();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
