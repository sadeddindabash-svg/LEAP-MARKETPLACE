// patch-live-catalog: GET /catalog-version -> { v }. Goes up whenever something a buyer sees about a product changes (migration 212).
// The website's server reads it before it reads products: a new number means fresh data at once (no minute-long wait after a photo change).
const express = require('express');
const db = require('../../../db/pool');

const router = express.Router();
router.get('/', async (req, res) => {
  try {
    const { rows: [r] } = await db.query('SELECT last_value::text AS v, is_called FROM catalog_version_seq');
    res.set('Cache-Control', 'no-store');
    res.json({ v: r ? `${r.v}${r.is_called ? '' : '-0'}` : null });
  } catch {
    res.set('Cache-Control', 'no-store');
    res.json({ v: null });      // before the migration ran: the website keeps its usual one-minute freshness
  }
});
module.exports = router;
