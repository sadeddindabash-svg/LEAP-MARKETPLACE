// patch-top-selling: Admin > Settings > Top selling (one row, migration 236).
const db = require('../../../db/pool');

const DEFAULTS = { showHome: true, showBrand: true, showCar: true, showProduct: true, counts: 'blend', period: '30', minSales: 20, showNumberAbove: 50, pinned: [], hidden: [] };
const KINDS = new Set(['part', 'brand', 'model']);

class TopSellingSettingsError extends Error {}

const cleanItems = (list) => (Array.isArray(list) ? list : [])
  .filter((x) => x && KINDS.has(x.kind) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 120)
  .map((x) => ({ kind: x.kind, id: x.id, label: typeof x.label === 'string' ? x.label.slice(0, 120) : '' }))
  .slice(0, 50);

const fromRow = (r) => (r ? {
  showHome: r.show_home, showBrand: r.show_brand, showCar: r.show_car, showProduct: r.show_product, counts: r.counts, period: r.period,
  minSales: r.min_sales, showNumberAbove: r.show_number_above, pinned: cleanItems(r.pinned), hidden: cleanItems(r.hidden),
  updatedAt: r.updated_at, updatedBy: r.updated_by || null,
} : { ...DEFAULTS });

async function getSettings(q = db) {
  try {
    const { rows } = await q.query('SELECT * FROM top_selling_settings WHERE id = 1');
    return fromRow(rows[0]);
  } catch (err) {
    return { ...DEFAULTS };      // before migration 236
  }
}

/** Checks and saves the settings; throws TopSellingSettingsError (400) with a plain reason. */
async function saveSettings(body, by, q = db) {
  const cur = await getSettings(q);
  const b = body && typeof body === 'object' ? body : {};
  const next = { ...cur };
  for (const k of ['showHome', 'showBrand', 'showCar', 'showProduct']) {
    if (b[k] !== undefined) {
      if (typeof b[k] !== 'boolean') throw new TopSellingSettingsError(`${k} must be true or false`);
      next[k] = b[k];
    }
  }
  if (b.counts !== undefined) {
    if (!['blend', 'orders'].includes(b.counts)) throw new TopSellingSettingsError('Counts must be "blend" (orders, then views) or "orders"');
    next.counts = b.counts;
  }
  if (b.period !== undefined) {
    if (!['7', '30', 'all'].includes(String(b.period))) throw new TopSellingSettingsError('The period must be a week, a month or all time');
    next.period = String(b.period);
  }
  const int = (v, name, lo, hi) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < lo || n > hi) throw new TopSellingSettingsError(`${name} must be a whole number from ${lo} to ${hi}`);
    return n;
  };
  if (b.minSales !== undefined) next.minSales = int(b.minSales, 'The fewest sales', 0, 100000);
  if (b.showNumberAbove !== undefined) next.showNumberAbove = int(b.showNumberAbove, 'Show the number sold above', 0, 1000000);
  if (b.pinned !== undefined) next.pinned = cleanItems(b.pinned);
  if (b.hidden !== undefined) next.hidden = cleanItems(b.hidden);
  const { rows } = await q.query(
    `INSERT INTO top_selling_settings (id, show_home, show_brand, show_car, show_product, counts, period, min_sales, show_number_above, pinned, hidden, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, now(), $11)
     ON CONFLICT (id) DO UPDATE SET show_home = $1, show_brand = $2, show_car = $3, show_product = $4, counts = $5, period = $6, min_sales = $7,
       show_number_above = $8, pinned = $9::jsonb, hidden = $10::jsonb, updated_at = now(), updated_by = $11
     RETURNING *`,
    [next.showHome, next.showBrand, next.showCar, next.showProduct, next.counts, next.period, next.minSales, next.showNumberAbove,
      JSON.stringify(next.pinned), JSON.stringify(next.hidden), by || null]);
  return fromRow(rows[0]);
}

module.exports = { getSettings, saveSettings, TopSellingSettingsError, DEFAULTS };
