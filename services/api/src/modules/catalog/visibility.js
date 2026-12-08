// patch-category-visibility: what buyers really see in a category (mockup "Why a product is missing from its category").
// For every part: how many products are on sale, and why the others are hidden:
//   review (waiting for review) · draft (not finished) · rejected · frozen (supplier frozen) · inactive (hidden by the supplier or an admin)
//   unpriced (on sale but its part has no weight/size, or no shipping rule fits: buyers never see it)
//   spelling (on sale, part name written differently: now matched anyway, fixable in one click)
// Products whose part is not one of the category's parts any more are listed apart (noPart).
const db = require('../../../db/pool');

const key = (s) => String(s || '').trim().toLowerCase();
const empty = () => ({ total: 0, onSale: 0, review: 0, draft: 0, rejected: 0, frozen: 0, inactive: 0, unpriced: 0, spelling: 0 });

function reasonOf(p) {
  if (p.status === 'draft') return 'draft';
  if (p.status === 'translating') return 'review';
  if (p.status !== 'active') {
    if (p.hidden_by_freeze || p.frozen_at) return 'frozen';
    if (p.rejected_at) return 'rejected';
    return 'inactive';
  }
  return null;
}

/**
 * @param canPrice async (row) => true when the buyer price can be worked out (catalog routes pass their own pricing)
 */
async function categoryVisibility(categoryId, canPrice) {
  const { rows: parts } = await db.query('SELECT id, name_en FROM category_parts WHERE category_id = $1', [categoryId]);
  const { rows: products } = await db.query(
    `SELECT p.*, s.frozen_at FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.category = $1 AND p.deleted_at IS NULL`, [categoryId]);
  const byKey = new Map(parts.map((pt) => [key(pt.name_en), pt]));
  const out = new Map(parts.map((pt) => [String(pt.id), empty()]));
  const noPart = new Map();
  for (const p of products) {
    const pt = byKey.get(key(p.part));
    if (!pt) { const k = p.part || '(no part)'; noPart.set(k, (noPart.get(k) || 0) + 1); continue; }
    const v = out.get(String(pt.id));
    v.total += 1;
    const why = reasonOf(p);
    if (why) { v[why] += 1; continue; }
    if (!(await canPrice(p))) { v.unpriced += 1; continue; }
    v.onSale += 1;
    if (p.part !== pt.name_en) v.spelling += 1;
  }
  return { parts: Object.fromEntries(out), noPart: [...noPart.entries()].map(([part, count]) => ({ part, count })) };
}

/** Approved products buyers can't see because they can't be priced, grouped by category and part (for the Overview). Cached 10 minutes. */
let cache = null;
async function unpricedSummary(canPrice, { fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cache.at < 10 * 60 * 1000) return cache.data;
  const { rows } = await db.query(
    `SELECT p.*, c.name_en AS category_name FROM products p LEFT JOIN product_categories c ON c.id = p.category
     WHERE p.status = 'active' AND p.deleted_at IS NULL`);
  const groups = new Map();
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50);
    const ok = await Promise.all(chunk.map((r) => canPrice(r).catch(() => true)));
    chunk.forEach((r, k) => {
      if (ok[k]) return;
      const g = `${r.category}|${key(r.part)}`;
      if (!groups.has(g)) groups.set(g, { categoryId: r.category, category: r.category_name || r.category, part: r.part || '(no part)', count: 0 });
      groups.get(g).count += 1;
    });
  }
  const parts = [...groups.values()].sort((a, b) => b.count - a.count);
  const data = { hidden: parts.reduce((s, g) => s + g.count, 0), parts, checkedAt: new Date().toISOString() };
  cache = { at: Date.now(), data };
  return data;
}

/** Rewrites the part name of this category's products that only differ by capitals or spaces. Returns how many. */
async function fixSpelling(categoryId, partId) {
  const { rows: [pt] } = await db.query('SELECT id, name_en FROM category_parts WHERE id = $1 AND category_id = $2', [partId, categoryId]);
  if (!pt) return null;
  const { rows } = await db.query(
    `UPDATE products SET part = $1 WHERE category = $2 AND deleted_at IS NULL AND lower(btrim(part)) = lower(btrim($1)) AND part IS DISTINCT FROM $1 RETURNING id`,
    [pt.name_en, categoryId]);
  return rows.length;
}

module.exports = { categoryVisibility, unpricedSummary, fixSpelling, reasonOf };
