// patch-moderation-filters: the filters, sort and counts of Moderation (design confirmed with the person via mockup).
// One light row per waiting product (no photos or texts), filtered and sorted here, so the filters cover the whole waiting list and not
// only the first page. The same definitions give the list (GET /catalog/moderation-queue?f=&sort=&offset=&limit=) and the counts
// beside each filter (GET /catalog/moderation-queue/facets?f=&q=).
const db = require('../../../db/pool');
const { sideOfZh, isTwin } = require('./sideSwap');
const { missingOf, requirementsOf } = require('./moderationMore');

const DAY = 24 * 60 * 60 * 1000;
const ageDays = (r, now) => (now - new Date(r.created_at).getTime()) / DAY;

// each filter: kind 'one' (pick one) or 'many' (any of the ticked ones); options [value, label, test(row, ctx)]
// dynamic filters (supplier, category, car make) get their options from the rows
const FILTERS = [
  { id: 'status', title: 'Status', kind: 'one', options: [
    ['ready', 'Ready to approve', (r) => !r.spot && !r.missing.length],
    ['missing', 'Missing something', (r) => r.missing.length > 0],
    ['answered', 'Supplier answered', (r) => r.answered],
    ['noEn', 'No English name yet', (r) => !r.hasEn],
  ] },
  { id: 'missing', title: 'What is missing', kind: 'many', options: [
    ['price', 'Price', (r) => r.missing.includes('price')],
    ['category', 'Category', (r) => r.missing.includes('category')],
    ['part', 'Part', (r) => r.missing.includes('part')],
    ['photos', 'Photos', (r) => r.missing.includes('photos')],
    ['video', 'Video', (r) => r.missing.includes('video')],
  ] },
  { id: 'texts', title: 'Names and texts', kind: 'many', options: [
    ['copied', 'Copied from the other side', (r) => r.copied],
    ['auto', 'Filled in by machine', (r) => r.auto],
    ['en', 'English name filled in', (r) => r.hasEn],
    ['ar', 'Arabic name filled in', (r) => r.hasAr],
  ] },
  { id: 'side', title: 'Side', kind: 'many', options: [
    ['L', 'Left', (r) => r.side === 'L'], ['R', 'Right', (r) => r.side === 'R'],
    ['F', 'Front', (r) => r.side === 'F'], ['B', 'Rear', (r) => r.side === 'B'],
    ['none', 'No side', (r) => !r.side],
  ] },
  { id: 'twin', title: 'Other side', kind: 'many', options: [
    ['live', 'Other side is live', (r) => r.twin === 'live'],
    ['waiting', 'Other side also waiting', (r) => r.twin === 'waiting'],
    ['none', 'No other side found', (r) => Boolean(r.side) && r.twin === 'none'],
  ] },
  { id: 'supplier', title: 'Supplier', kind: 'many', dynamic: (r) => (r.supplierId ? [[r.supplierId, r.supplierName || 'Supplier']] : []) },
  { id: 'category', title: 'Category', kind: 'many', dynamic: (r) => (r.category ? [[r.category, r.categoryName || r.category]] : [['none', 'No category']]) },
  { id: 'make', title: 'Car make', kind: 'many', dynamic: (r) => (r.makes.length ? r.makes.map((m) => [m, m]) : [['none', 'No car yet']]) },
  { id: 'price', title: 'Price', kind: 'range' },
  { id: 'date', title: 'Submitted', kind: 'one', options: [
    ['day', 'Last 24 hours', (r, c) => ageDays(r, c.now) <= 1],
    ['week', 'Last 7 days', (r, c) => ageDays(r, c.now) <= 7],
    ['month', 'Last 30 days', (r, c) => ageDays(r, c.now) <= 30],
    ['older', 'Older than 30 days', (r, c) => ageDays(r, c.now) > 30],
  ] },
  { id: 'media', title: 'Photos and video', kind: 'many', options: [
    ['p0', 'No photos', (r) => r.photos === 0],
    ['pSome', 'Some photos, not enough', (r, c) => r.photos > 0 && r.photos < c.minPhotos],
    ['pOk', 'Enough photos', (r, c) => r.photos >= c.minPhotos],
    ['v1', 'Has a video', (r) => r.video],
    ['v0', 'No video', (r) => !r.video],
  ] },
  { id: 'checks', title: 'Checks', kind: 'many', options: [
    ['problem', 'Problems found by the rules', (r) => r.problems > 0],
    ['spot', 'Spot check (already live)', (r) => r.spot],
    ['noCar', 'No car fitment', (r) => !r.makes.length],
    ['newSupplier', 'New supplier (under 30 days)', (r, c) => Boolean(r.supplierSince) && c.now - new Date(r.supplierSince).getTime() < 30 * DAY],
  ] },
];
const SORTS = {
  old: (a, b) => (b.spot - a.spot) || (new Date(a.created_at) - new Date(b.created_at)),
  newest: (a, b) => (b.spot - a.spot) || (new Date(b.created_at) - new Date(a.created_at)),
  ready: (a, b) => (a.missing.length - b.missing.length) || (new Date(a.created_at) - new Date(b.created_at)),
  missing: (a, b) => (b.missing.length - a.missing.length) || (new Date(a.created_at) - new Date(b.created_at)),
  priceHi: (a, b) => ((b.price ?? -1) - (a.price ?? -1)) || (new Date(a.created_at) - new Date(b.created_at)),
  priceLo: (a, b) => ((a.price ?? Infinity) - (b.price ?? Infinity)) || (new Date(a.created_at) - new Date(b.created_at)),
  supplier: (a, b) => String(a.supplierName || '').localeCompare(String(b.supplierName || '')) || (new Date(a.created_at) - new Date(b.created_at)),
  oem: (a, b) => String(a.oem || '').localeCompare(String(b.oem || '')),
};
const SORT_IDS = Object.keys(SORTS);

/** ?f= (JSON) to a clean filter: only known filters and values, at most 50 values each; price as numbers. */
function parseFilter(raw) {
  let f = {};
  if (typeof raw === 'string' && raw.length && raw.length <= 4000) { try { f = JSON.parse(raw); } catch { f = {}; } }
  if (!f || typeof f !== 'object' || Array.isArray(f)) f = {};
  const out = {};
  for (const d of FILTERS) {
    if (d.kind === 'range') {
      const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));
      const min = num(f.priceMin); const max = num(f.priceMax);
      if (min != null) out.priceMin = min;
      if (max != null) out.priceMax = max;
      continue;
    }
    const v = Array.isArray(f[d.id]) ? f[d.id].filter((x) => typeof x === 'string' && x.length <= 200).slice(0, 50) : [];
    const known = d.options ? v.filter((x) => d.options.some((o) => o[0] === x)) : v;
    if (known.length) out[d.id] = d.kind === 'one' ? known.slice(0, 1) : [...new Set(known)];
  }
  return out;
}
const sortOf = (s) => (SORT_IDS.includes(s) ? s : 'old');

function testOf(d, value) {
  if (d.options) { const o = d.options.find((x) => x[0] === value); return o ? o[2] : () => false; }
  return (r) => d.dynamic(r).some(([v]) => v === value);
}
function passes(r, f, ctx, skip) {
  for (const d of FILTERS) {
    if (d.id === skip) continue;
    if (d.kind === 'range') {
      if (f.priceMin != null && !(r.price != null && r.price >= f.priceMin)) return false;
      if (f.priceMax != null && !(r.price != null && r.price <= f.priceMax)) return false;
      continue;
    }
    const on = f[d.id];
    if (on && on.length && !on.some((v) => testOf(d, v)(r, ctx))) return false;
  }
  return true;
}

/** Light rows of every product waiting in Moderation (and the spot checks), with what the filters need. searchSql/params: the Moderation search. */
async function loadLight({ searchSql = '', params = [] } = {}, q = db) {
  const { rows } = await q.query(`
    SELECT p.id, p.name, p.name_ar, p.name_zh, p.category, pc.name_en AS category_name, p.part, p.price, p.created_at, p.video_url, p.status,
           p.texts_auto, p.auto_problems, p.spot_check_due, p.texts_copied_from, p.supplier_answered_at, p.supplier_id, p.oem_number,
           s.name AS supplier_name, s.created_at AS supplier_created_at,
           (SELECT COUNT(*) FROM product_images i WHERE i.product_id = p.id)::int AS photos,
           ARRAY(SELECT DISTINCT vb.name FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id
                   JOIN vehicle_models vm ON vm.id = g.model_id JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE fe.product_id = p.id ORDER BY vb.name) AS makes
      FROM products p
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      LEFT JOIN product_categories pc ON pc.id = p.category
     WHERE (p.status = 'translating' OR (p.status = 'active' AND p.spot_check_due)) AND p.deleted_at IS NULL
       ${searchSql}`, params);
  const reqs = await requirementsOf(q);
  // the other side (the same rule as GET side-twin): same supplier, the same Chinese name except the side, the same category and part when both have one
  const key = (supplierId, s) => `${supplierId}|${s.kind}|${s.kind === 'FR' ? s.base.replace(/[前后]/g, '#') : s.base}`;
  const suppliers = [...new Set(rows.map((r) => r.supplier_id).filter(Boolean))];
  const { rows: live } = suppliers.length
    ? await q.query("SELECT id, supplier_id, name_zh, category, part, status FROM products WHERE status IN ('translating', 'active') AND deleted_at IS NULL AND supplier_id = ANY($1)", [suppliers])
    : { rows: [] };
  const byKey = new Map();
  for (const c of live) {
    const s = sideOfZh(c.name_zh);
    if (!s) continue;
    const k = key(c.supplier_id, s);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(c);
  }
  return rows.map((r) => {
    const s = sideOfZh(r.name_zh);
    let twin = 'none';
    if (s && r.supplier_id) {
      const same = (byKey.get(key(r.supplier_id, s)) || []).filter((c) => c.id !== r.id && isTwin(r.name_zh, c.name_zh)
        && !(r.category && c.category && r.part && c.part && (r.category !== c.category || r.part !== c.part)));
      if (same.some((c) => c.status === 'active')) twin = 'live';
      else if (same.some((c) => c.status === 'translating')) twin = 'waiting';
    }
    return {
      id: r.id, created_at: r.created_at, oem: r.oem_number,
      supplierId: r.supplier_id, supplierName: r.supplier_name, supplierSince: r.supplier_created_at,
      category: r.category || null, categoryName: r.category_name || null, part: r.part || null,
      price: Number(r.price) > 0 ? Number(r.price) : null, photos: Number(r.photos) || 0, video: Boolean(r.video_url),
      missing: r.status === 'translating' ? missingOf(r, r.photos, reqs) : [],
      hasEn: Boolean(r.name && r.name.trim()), hasAr: Boolean(r.name_ar && r.name_ar.trim()),
      copied: Boolean(r.texts_copied_from), auto: Boolean(r.texts_auto), answered: Boolean(r.supplier_answered_at),
      problems: (r.auto_problems || []).length, spot: r.spot_check_due ? 1 : 0,
      side: s ? s.side : null, twin, makes: r.makes || [],
    };
  });
}

/** The ids to show, in order, and how many match. */
function pick(rows, f, sort, { now = Date.now(), minPhotos = 4 } = {}) {
  const ctx = { now, minPhotos };
  const list = rows.filter((r) => passes(r, f, ctx)).sort(SORTS[sortOf(sort)]);
  return list;
}

/** The counts beside every filter option: each filter counts over the rows that pass all the OTHER filters. */
function facets(rows, f, { now = Date.now(), minPhotos = 4 } = {}) {
  const ctx = { now, minPhotos };
  const out = [];
  for (const d of FILTERS) {
    if (d.kind === 'range') {
      const prices = rows.filter((r) => passes(r, f, ctx, d.id) && r.price != null).map((r) => r.price);
      out.push({ id: d.id, title: d.title, kind: d.kind, min: prices.length ? Math.min(...prices) : null, max: prices.length ? Math.max(...prices) : null });
      continue;
    }
    const base = rows.filter((r) => passes(r, f, ctx, d.id));
    let options;
    if (d.options) {
      options = d.options.map(([value, label, test]) => ({ value, label, count: base.filter((r) => test(r, ctx)).length }));
    } else {
      const seen = new Map();
      for (const r of rows) for (const [v, label] of d.dynamic(r)) if (!seen.has(v)) seen.set(v, { value: v, label, count: 0 });
      for (const r of base) for (const [v] of d.dynamic(r)) seen.get(v).count += 1;
      options = [...seen.values()].sort((a, b) => (b.count - a.count) || String(a.label).localeCompare(String(b.label)));
      // keep the ticked ones even when nothing matches them now; at most 200 others
      const ticked = new Set(f[d.id] || []);
      options = options.filter((o, i) => i < 200 || ticked.has(o.value));
    }
    out.push({ id: d.id, title: d.title, kind: d.kind, options });
  }
  return out;
}

module.exports = { FILTERS, SORT_IDS, parseFilter, sortOf, loadLight, pick, facets, passes };
