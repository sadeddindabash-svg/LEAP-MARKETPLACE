const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess, optionalAuth } = require('../auth/middleware');
const { saveVisit } = require('./track');
const reports = require('./reports');

// patch-visitors (migration 193):
//   POST /visitors/track              the store website and the app (only after the visitor accepted the notice); always 204
//   GET  /visitors/me/about           a signed-in buyer's two optional answers { gender, ageRange }
//   PUT  /visitors/me/about           saves them (null = not saying)
//   GET  /visitors/admin/summary | list | visitor/:id | pages | cart | shared    Admin > Visitors (page permission "visitors")
const router = express.Router();

router.post('/track', optionalAuth, async (req, res) => {
  try { await saveVisit(db, { body: req.body, user: req.user, ip: req.ip, userAgent: req.headers['user-agent'] }); } catch (err) {
    console.error('[visitors] a visit could not be saved (ignored):', err.message);
  }
  res.status(204).end();      // never an error for the visitor: counting must not get in the way of shopping
});

const GENDERS = ['male', 'female', 'prefer_not'];
const AGES = ['18-24', '25-34', '35-44', '45-54', '55+'];
router.get('/me/about', requireAuth, requireRole('buyer'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT gender, age_range FROM users WHERE id = $1', [req.user.sub]);
    res.json({ gender: rows[0]?.gender || null, ageRange: rows[0]?.age_range || null });
  } catch (err) { next(err); }
});
router.put('/me/about', requireAuth, requireRole('buyer'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const gender = body.gender === null || body.gender === '' ? null : body.gender;
    const ageRange = body.ageRange === null || body.ageRange === '' ? null : body.ageRange;
    if (gender !== null && gender !== undefined && !GENDERS.includes(gender)) return res.status(400).json({ error: `gender must be one of ${GENDERS.join(', ')}, or null.` });
    if (ageRange !== null && ageRange !== undefined && !AGES.includes(ageRange)) return res.status(400).json({ error: `ageRange must be one of ${AGES.join(', ')}, or null.` });
    const sets = []; const params = [];
    if (gender !== undefined) { params.push(gender); sets.push(`gender = $${params.length}`); }
    if (ageRange !== undefined) { params.push(ageRange); sets.push(`age_range = $${params.length}`); }
    if (sets.length) { params.push(req.user.sub); await db.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length}`, params); }
    const { rows } = await db.query('SELECT gender, age_range FROM users WHERE id = $1', [req.user.sub]);
    res.json({ gender: rows[0]?.gender || null, ageRange: rows[0]?.age_range || null });
  } catch (err) { next(err); }
});

const admin = [requireAuth, requireRole('admin'), requirePageAccess('visitors')];
const answer = (fn) => async (req, res, next) => {
  try { res.json(await fn(req)); } catch (err) {
    if (err instanceof reports.ReportInputError) return res.status(400).json({ error: err.message });
    next(err);
  }
};
router.get('/admin/summary', ...admin, answer((req) => reports.summary(db, req.query)));
router.get('/admin/list', ...admin, answer((req) => reports.list(db, req.query)));
router.get('/admin/visitor/:id', ...admin, answer((req) => reports.visitor(db, req.params.id, req.query)));
router.get('/admin/pages', ...admin, answer((req) => reports.pages(db, req.query)));
router.get('/admin/cart', ...admin, answer((req) => reports.cart(db, req.query)));
router.get('/admin/shared', ...admin, answer((req) => reports.shared(db, req.query)));

module.exports = router;
