// patch-best-match: how "Best match" sorts the buyers' product lists (Products > Sorting in the admin).
// Every product gets points and the highest comes first:
//   1. the search (only when the buyer searched; the best one counts): the exact OE number, the name is the search, the name starts with it,
//      every word of the search is in the name, a near spelling only; extra words in the name take a little off;
//   2. the buyer's car (the car of "Shopping for"): fits that car and year, or the same model another year;
//   3. in stock (out of stock: at the bottom, hidden, or no difference), and arriving sooner (when the delivery estimate is known);
//   4. photos (up to 4), a video, the rating (per star above 3, with 3+ reviews), orders in the last 90 days (up to 10), a verified seller;
//   5. a new product starts with points that fade to 0 over N days;
//   6. the first supplier bonus: always first (as before) or points.
// Same points: the newer product first, then the cheaper. "Newest" and the price sorts are not changed.
const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');

const NUMS = {      // field -> [column, min, max]
  oe: ['w_oe', 0, 5000], exact: ['w_exact', 0, 5000], start: ['w_start', 0, 5000], words: ['w_words', 0, 5000], near: ['w_near', 0, 5000],
  car: ['w_car', 0, 5000], model: ['w_model', 0, 5000], stock: ['w_stock', 0, 1000], fast: ['w_fast', 0, 100],
  photo: ['w_photo', 0, 200], video: ['w_video', 0, 500], star: ['w_star', 0, 500], sold: ['w_sold', 0, 200], verified: ['w_verified', 0, 500],
  newBoost: ['w_new', 0, 1000], newDays: ['new_days', 1, 365], bonus: ['w_bonus', 0, 5000],
};
const DEFAULTS = { oe: 1000, exact: 400, start: 300, words: 200, near: 50, car: 300, model: 100, outOfStock: 'bottom', stock: 80, fast: 5,
  photo: 15, video: 25, star: 30, sold: 6, verified: 20, newBoost: 60, newDays: 30, bonusMode: 'points', bonus: 150 };

class SortRulesError extends Error {}
let cache = { at: 0, value: null };
function toRules(row) {
  if (!row) return { ...DEFAULTS };
  const r = {};
  for (const [k, [col]] of Object.entries(NUMS)) r[k] = Number(row[col]);
  r.outOfStock = row.out_of_stock; r.bonusMode = row.bonus_mode;
  r.updatedAt = row.updated_at || null;
  return r;
}
async function getSortRules({ fresh = false } = {}) {
  if (!fresh && cache.value && Date.now() - cache.at < 60 * 1000) return cache.value;
  try {
    const { rows } = await db.query('SELECT * FROM product_sort_rules WHERE id = 1');
    cache = { at: Date.now(), value: toRules(rows[0]) };
  } catch { cache = { at: Date.now(), value: { ...DEFAULTS } }; }      // before the migration: the defaults
  return cache.value;
}
function validate(b) {
  const out = {};
  for (const [k, [, min, max]] of Object.entries(NUMS)) {
    const v = b[k] === undefined ? undefined : Number(b[k]);
    if (v === undefined) throw new SortRulesError(`${k} is missing.`);
    if (!Number.isInteger(v) || v < min || v > max) throw new SortRulesError(`${k} must be a whole number from ${min} to ${max}.`);
    out[k] = v;
  }
  if (!['bottom', 'hide', 'normal'].includes(b.outOfStock)) throw new SortRulesError('outOfStock must be bottom, hide or normal.');
  if (!['first', 'points'].includes(b.bonusMode)) throw new SortRulesError('bonusMode must be first or points.');
  out.outOfStock = b.outOfStock; out.bonusMode = b.bonusMode;
  return out;
}
async function saveSortRules(b, by) {
  const v = validate(b || {});
  const cols = Object.values(NUMS).map(([c]) => c);
  const vals = Object.keys(NUMS).map((k) => v[k]);
  await db.query(
    `UPDATE product_sort_rules SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')}, out_of_stock = $${cols.length + 1}, bonus_mode = $${cols.length + 2},
       updated_at = now(), updated_by = $${cols.length + 3} WHERE id = 1`,
    [...vals, v.outOfStock, v.bonusMode, by || null]);
  cache = { at: 0, value: null };
  return getSortRules({ fresh: true });
}

// --- the points ---
const norm = (s) => String(s || '').toLowerCase().replace(/[()（）,，.、/\\|·_-]+/g, ' ').replace(/\s+/g, ' ').trim();
const code = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** the search points of one name; and why */
function nameMatch(name, q, r) {
  const n = norm(name);
  if (!n || !q) return null;
  const words = q.split(' ');
  const nWords = n.split(' ');
  const extra = Math.max(0, nWords.length - words.length) * 8;      // "Fog Lamp" before "Fog Lamp Bracket Left Inner"
  const hasCjk = /[\u4e00-\u9fff]/.test(q);
  if (n === q) return { pts: r.exact, why: 'name = search' };
  if (n.startsWith(q)) return { pts: Math.max(0, r.start - extra), why: 'name starts with the search' };
  if (hasCjk ? n.includes(q) : words.every((w) => nWords.includes(w))) return { pts: Math.max(0, r.words - extra), why: 'every word of the search' };
  return null;
}
function searchPoints(p, search, r) {
  const q = norm(search);
  if (!q) return null;
  const c = code(search);
  if (c.length >= 4 && code(p.oem_number) === c) return { pts: r.oe, why: 'the OE number' };
  let best = null;
  for (const name of [p.name, p.name_ar, p.name_zh]) {
    const m = nameMatch(name, q, r);
    if (m && (!best || m.pts > best.pts)) best = m;
  }
  if (best) return best;
  return { pts: r.near, why: 'near spelling' };      // it is in the list because the search found it (a part of the name, the seller, a near spelling)
}

/** the data the points need, for the products of a list (a few queries for the whole list) */
async function loadFacts(ids, car) {
  if (!ids.length) return { facts: new Map(), fits: new Map(), bonus: new Set() };
  const { rows } = await db.query(
    `SELECT p.id, p.name, p.name_ar, p.name_zh, p.oem_number, p.stock_quantity, p.video_url, p.rating, p.review_count,
            COALESCE(p.went_live_at, p.created_at) AS live_at, s.verification_status,
            (SELECT count(*)::int FROM product_images i WHERE i.product_id = p.id) AS photos
     FROM products p JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ANY($1::text[])`, [ids]);
  const facts = new Map(rows.map((r) => [r.id, { ...r, sold: 0 }]));
  try {
    const { rows: sold } = await db.query(
      `SELECT li.product_id, count(DISTINCT so.order_id)::int AS n FROM order_line_items li
       JOIN supplier_sub_orders so ON so.id = li.sub_order_id JOIN orders o ON o.id = so.order_id
       WHERE li.product_id = ANY($1::text[]) AND o.placed_at > now() - interval '90 days' GROUP BY li.product_id`, [ids]);
    for (const s of sold) if (facts.has(s.product_id)) facts.get(s.product_id).sold = s.n;
  } catch (err) { console.error('[best-match] sold counts (non-fatal):', err.message); }
  const fits = new Map();      // id -> 'car' | 'model'
  if (car && (car.generationId || car.modelId)) {
    const { rows: f } = await db.query(
      `SELECT pfe.product_id, pfe.generation_id, pfe.year, g.model_id FROM product_fitment_entries pfe
       JOIN vehicle_generations g ON g.id = pfe.generation_id
       WHERE pfe.product_id = ANY($1::text[]) AND (pfe.generation_id = $2 OR g.model_id = $3)`, [ids, car.generationId || null, car.modelId || null]);
    for (const x of f) {
      const exact = car.generationId && x.generation_id === car.generationId && (!car.year || x.year == null || Number(x.year) === Number(car.year));
      if (exact) fits.set(x.product_id, 'car');
      else if (!fits.has(x.product_id)) fits.set(x.product_id, 'model');
    }
  }
  let bonus = new Set();
  try {
    const { rows: b } = await db.query(
      `SELECT DISTINCT p.id FROM products p JOIN product_fitment_entries e ON e.product_id = p.id JOIN vehicle_generations g ON g.id = e.generation_id
       JOIN supplier_first_bonus fb ON fb.model_id = g.model_id AND fb.supplier_id = p.supplier_id AND fb.ends_at > now()
       WHERE p.id = ANY($1::text[])`, [ids]);
    bonus = new Set(b.map((x) => x.id));
  } catch { bonus = new Set(); }
  return { facts, fits, bonus };
}

function pointsOf(p, { search, fit, bonus, deliveryDays }, r, now = Date.now()) {
  const why = [];
  let pts = 0;
  const s = searchPoints(p, search, r);
  if (s) { pts += s.pts; why.push(`${s.why} +${s.pts}`); }
  if (fit === 'car') { pts += r.car; why.push(`fits the car +${r.car}`); } else if (fit === 'model') { pts += r.model; why.push(`same model +${r.model}`); }
  const inStock = Number(p.stock_quantity) > 0;
  if (inStock) pts += r.stock; else why.push('out of stock');
  if (deliveryDays != null && Number.isFinite(Number(deliveryDays))) pts += Math.max(0, 10 - Number(deliveryDays)) * r.fast;
  const q = Math.min(4, Number(p.photos) || 0) * r.photo + (p.video_url ? r.video : 0)
    + (Number(p.review_count) >= 3 ? Math.max(0, Number(p.rating) - 3) * r.star : 0) + Math.min(10, Number(p.sold) || 0) * r.sold
    + (p.verification_status === 'verified' ? r.verified : 0);
  pts += q;
  if (q) why.push(`quality +${Math.round(q)}`);
  const ageDays = p.live_at ? (now - new Date(p.live_at).getTime()) / 86400000 : Infinity;
  if (ageDays < r.newDays) { const b = r.newBoost * (1 - ageDays / r.newDays); pts += b; if (b >= 1) why.push(`new +${Math.round(b)}`); }
  if (bonus && r.bonusMode === 'points') { pts += r.bonus; why.push(`first supplier +${r.bonus}`); }
  return { pts: Math.round(pts * 10) / 10, why, inStock, ageDays };
}

/**
 * Best match: sorts a buyer list (items { id, dto }) by the points. ctx: { search, car: { generationId, modelId, year } }.
 * Never throws: on any failure the list comes back as it was.
 */
async function rankBestMatch(items, ctx = {}, rulesGiven) {
  if (!Array.isArray(items) || items.length === 0) return items;
  try {
    const r = rulesGiven || (await getSortRules());
    const { facts, fits, bonus } = await loadFacts(items.map((d) => d.id), ctx.car);
    const now = Date.now();
    const scored = items.map((d, i) => {
      const p = facts.get(d.id);
      if (!p) return { d, i, pts: -Infinity, inStock: true, first: false, ageDays: Infinity };
      const x = pointsOf(p, { search: ctx.search, fit: fits.get(d.id), bonus: bonus.has(d.id), deliveryDays: d.dto && d.dto.estimatedDeliveryDays }, r, now);
      return { d, i, ...x, first: r.bonusMode === 'first' && bonus.has(d.id), price: d.dto ? Number(d.dto.price) : 0 };
    });
    const kept = r.outOfStock === 'hide' ? scored.filter((x) => x.inStock) : scored;
    kept.sort((a, b) => (b.first - a.first)
      || (r.outOfStock === 'bottom' ? (b.inStock - a.inStock) : 0)
      || (b.pts - a.pts) || (a.ageDays - b.ageDays) || ((a.price || 0) - (b.price || 0)) || (a.i - b.i));
    if (ctx.explain) return kept.map((x) => ({ ...x.d, points: x.pts, why: x.why }));
    return kept.map((x) => x.d);
  } catch (err) {
    console.error('[best-match] sorting failed (non-fatal, the list keeps its order):', err.message);
    return items;
  }
}

// --- admin: Products > Sorting ---
const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('products')];
router.get('/sort-rules', ...admin, async (req, res, next) => {
  try { res.json(await getSortRules({ fresh: true })); } catch (err) { next(err); }
});
router.put('/sort-rules', ...admin, async (req, res, next) => {
  try {
    const saved = await saveSortRules(req.body, req.user.sub);
    await logAdminAction(req, 'sort_rules_saved', 'settings', 'product_sort_rules', saved);
    res.json(saved);
  } catch (err) { if (err instanceof SortRulesError) return res.status(400).json({ error: err.message }); next(err); }
});
// POST /sort-rules/preview { rules?, search?, generationId?, year? } -> the first 12 live products in the order the (unsaved) rules give, with their points
router.post('/sort-rules/preview', ...admin, async (req, res, next) => {
  try {
    const b = req.body || {};
    let r;
    try { r = b.rules ? { ...validate(b.rules) } : await getSortRules(); } catch (err) { return res.status(400).json({ error: err.message }); }
    const search = typeof b.search === 'string' ? b.search.trim().slice(0, 100) : '';
    let car = null;
    if (b.generationId) {
      const { rows: [g] } = await db.query('SELECT id, model_id FROM vehicle_generations WHERE id = $1', [String(b.generationId)]);
      if (g) car = { generationId: g.id, modelId: g.model_id, year: b.year ? Number(b.year) : null };
    }
    const params = [];
    let where = "p.status = 'active' AND p.deleted_at IS NULL";
    if (search) { params.push(`%${search}%`); where += ` AND (p.name ILIKE $1 OR p.name_ar ILIKE $1 OR p.name_zh ILIKE $1 OR p.oem_number ILIKE $1)`; }
    const { rows } = await db.query(`SELECT p.id, p.name, p.oem_number, p.price, p.currency_code FROM products p WHERE ${where} ORDER BY p.created_at, p.id LIMIT 400`, params);
    const today = rows.map((x) => x.id);
    const ranked = await rankBestMatch(rows.map((x) => ({ id: x.id, dto: { price: 0 }, row: x })), { search, car, explain: true }, r);
    res.json({ count: rows.length, items: ranked.slice(0, 12).map((x) => ({ id: x.id, name: x.row.name, oemNumber: x.row.oem_number, points: x.points, why: x.why, wasPlace: today.indexOf(x.id) + 1 })) });
  } catch (err) { next(err); }
});

module.exports = { router, rankBestMatch, getSortRules, saveSortRules, validate, SortRulesError, DEFAULTS, _forTests: { searchPoints, pointsOf, norm } };
