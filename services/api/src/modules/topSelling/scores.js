// patch-top-selling: which parts, brands and models sell most, per country (the buyer's delivery country), for the website and the app.
//  - Sales: the units of paid orders (not waiting for payment, not cancelled, no approved or completed return), by the country of the
//    order's delivery address.
//  - "Orders, then views" (the default): product views and add-to-cart count too (10 points a unit sold, 3 an add-to-cart, 1 a view), so the
//    lists are useful before there are many orders; the old website's page views give Top brands and Top models a starting weight.
//  - A country with fewer sales than the minimum (Admin > Settings > Top selling) shows the list of all countries.
//  - The same OE number sold by several suppliers is one part (shown with its most wanted, then cheapest, product).
// Worked out on demand and kept for 3 hours, per period and way of counting.
const db = require('../../../db/pool');
const { isoCodeForName } = require('../shared/countries');
const { loadCarList, findCar } = require('../smartImport/cars');
const { getSettings } = require('./settings');

const CACHE_MS = 3 * 60 * 60 * 1000;
const PERIOD_DAYS = { 7: 7, 30: 30, all: null };
const SEED_WEIGHT = 0.2;      // one old-website page view, against 1 point for a view on the new website
const ALL = 'ALL';

const cache = new Map();
let seedCache = null;

const oeGroup = (p) => {
  const oe = String(p.oem_number || '').normalize('NFKC').replace(/[\s\-_./\\]+/g, '').toUpperCase();      // SX5-2803 = SX5 2803 = sx52803
  return oe ? `OE:${oe}` : `ID:${p.id}`;
};
const partKey = (s) => String(s || '').trim().toLowerCase();

/** The old website's page views, as { brandId: views } and { modelId: views } (the titles read with the smart import's car reader). */
async function seedWeights(q = db) {
  if (seedCache && Date.now() - seedCache.at < 24 * CACHE_MS) return seedCache;
  const brands = new Map(); const models = new Map();
  try {
    const { views } = require('./oldSiteViews.json');
    const list = await loadCarList(q);
    const brandByName = new Map(list.brands.map((b) => [b.name, b]));
    for (const [title, n] of views) {
      const r = findCar(list, { texts: [title] });
      if (!r.ok) continue;
      const b = brandByName.get(r.brand);
      if (!b) continue;
      brands.set(b.id, (brands.get(b.id) || 0) + n);
      const names = new Set(String(r.model).split('; '));
      for (const x of list.models) if (x.brand.id === b.id && names.has(x.model.name)) models.set(x.model.id, (models.get(x.model.id) || 0) + n);
    }
  } catch (err) {
    console.error('[topSelling] old website views could not be read (non-fatal):', err.message);
  }
  seedCache = { at: Date.now(), brands, models };
  return seedCache;
}

function bucket() { return { units: 0, views: 0, carts: 0, pUnits: 0, pViews: 0, pCarts: 0 }; }

/** Every product's sales and visits per country (and ALL), for the period, with the period before it (for "climbed"). */
async function loadActivity(period, q = db) {
  const days = PERIOD_DAYS[period] === undefined ? 30 : PERIOD_DAYS[period];
  const now = Date.now();
  const since = days ? new Date(now - days * 86400000) : null;
  const before = days ? new Date(now - 2 * days * 86400000) : null;
  const act = new Map();      // productId -> Map(country -> bucket)
  const add = (pid, country, field, n) => {
    if (!act.has(pid)) act.set(pid, new Map());
    const m = act.get(pid);
    for (const c of country ? [country, ALL] : [ALL]) {
      if (!m.has(c)) m.set(c, bucket());
      m.get(c)[field] += n;
    }
  };
  const { rows: sales } = await q.query(
    `SELECT li.product_id, oa.country, SUM(li.quantity)::int AS units, ($1::timestamptz IS NULL OR o.placed_at >= $1) AS cur
       FROM order_line_items li
       JOIN supplier_sub_orders so ON so.id = li.sub_order_id
       JOIN orders o ON o.id = so.order_id
       LEFT JOIN order_addresses oa ON oa.order_id = o.id
      WHERE o.status NOT IN ('cancelled', 'to_pay') AND so.status <> 'cancelled'
        AND (o.payment_status IS NULL OR o.payment_status = 'paid')
        AND NOT EXISTS (SELECT 1 FROM return_cases rc WHERE rc.sub_order_id = so.id AND rc.status IN ('approved', 'completed'))
        AND ($2::timestamptz IS NULL OR o.placed_at >= $2)
      GROUP BY li.product_id, oa.country, cur`, [since, before]);
  for (const r of sales) add(r.product_id, r.country ? isoCodeForName(r.country) : null, r.cur ? 'units' : 'pUnits', r.units);
  const { rows: visits } = await q.query(
    `SELECT product_id, country, kind, COUNT(*)::int AS n, ($1::timestamptz IS NULL OR created_at >= $1) AS cur
       FROM visitor_events
      WHERE product_id IS NOT NULL AND kind IN ('product', 'cart') AND ($2::timestamptz IS NULL OR created_at >= $2)
      GROUP BY product_id, country, kind, cur`, [since, before]);
  for (const r of visits) {
    const field = r.kind === 'cart' ? 'carts' : 'views';
    add(r.product_id, r.country ? String(r.country).toUpperCase() : null, r.cur ? field : `p${field[0].toUpperCase()}${field.slice(1)}`, r.n);
  }
  return act;
}

const scoreOf = (b, counts, prev) => {
  const u = prev ? b.pUnits : b.units; const c = prev ? b.pCarts : b.carts; const v = prev ? b.pViews : b.views;
  return counts === 'orders' ? u : u * 10 + c * 3 + v;
};

/** The ranked tables of one period and way of counting: per country { units, score, parts, brands, models }. */
async function tables(period, counts, q = db) {
  const key = `${period}|${counts}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const act = await loadActivity(period, q);
  const ids = [...act.keys()];
  const { rows: prods } = ids.length ? await q.query(
    `SELECT p.id, p.oem_number, p.part, p.price, (p.status = 'active' AND p.deleted_at IS NULL) AS live,
            COALESCE(array_agg(DISTINCT vm.id) FILTER (WHERE vm.id IS NOT NULL), '{}') AS models,
            COALESCE(array_agg(DISTINCT vm.brand_id) FILTER (WHERE vm.brand_id IS NOT NULL), '{}') AS brands
       FROM products p
       LEFT JOIN product_fitment_entries fe ON fe.product_id = p.id
       LEFT JOIN vehicle_generations g ON g.id = fe.generation_id
       LEFT JOIN vehicle_models vm ON vm.id = g.model_id
      WHERE p.id = ANY($1)
      GROUP BY p.id`, [ids]) : { rows: [] };
  const info = new Map(prods.map((p) => [p.id, p]));
  const out = new Map();
  const t = (c) => {
    if (!out.has(c)) out.set(c, { units: 0, score: 0, parts: new Map(), brands: new Map(), models: new Map() });
    return out.get(c);
  };
  const bump = (map, k, s, ps, u) => { const e = map.get(k) || { score: 0, prev: 0, units: 0 }; e.score += s; e.prev += ps; e.units += u; map.set(k, e); };
  for (const [pid, byCountry] of act) {
    const p = info.get(pid);
    if (!p) continue;
    for (const [c, b] of byCountry) {
      const s = scoreOf(b, counts, false); const ps = scoreOf(b, counts, true);
      if (!s && !ps) continue;
      const tc = t(c);
      tc.units += b.units; tc.score += s;
      const g = oeGroup(p);
      const e = tc.parts.get(g) || { score: 0, prev: 0, units: 0, part: partKey(p.part), products: new Map(), models: new Set(), brands: new Set() };
      e.score += s; e.prev += ps; e.units += b.units;
      e.products.set(pid, (e.products.get(pid) || 0) + s);
      p.models.forEach((m) => e.models.add(m)); p.brands.forEach((x) => e.brands.add(x));
      tc.parts.set(g, e);
      for (const m of p.models) bump(tc.models, m, s, ps, b.units);
      for (const x of p.brands) bump(tc.brands, x, s, ps, b.units);
    }
  }
  if (counts === 'blend') {
    const seed = await seedWeights(q);
    const all = t(ALL);
    for (const [b, n] of seed.brands) bump(all.brands, b, n * SEED_WEIGHT, n * SEED_WEIGHT, 0);
    for (const [m, n] of seed.models) bump(all.models, m, n * SEED_WEIGHT, n * SEED_WEIGHT, 0);
  }
  const value = { out, info };
  cache.set(key, { at: Date.now(), value });
  return value;
}

function forget() { cache.clear(); }

const ranked = (map) => [...map.entries()].filter(([, e]) => e.score > 0).sort((a, b) => b[1].score - a[1].score || String(a[0]).localeCompare(String(b[0])));
const prevRanks = (map) => new Map([...map.entries()].filter(([, e]) => e.prev > 0).sort((a, b) => b[1].prev - a[1].prev).map(([k], i) => [k, i + 1]));

/** What one buyer sees: the country used (theirs, or ALL when it has too few sales), "best" or "popular", and the ranked entries. */
async function view({ country, period, allCountries = false, q = db } = {}) {
  const s = await getSettings(q);
  const per = ['7', '30', 'all'].includes(String(period)) ? String(period) : s.period;
  const { out, info } = await tables(per, s.counts, q);
  const enough = (tc) => Boolean(tc) && (tc.units >= s.minSales || (s.counts === 'blend' && tc.score >= s.minSales * 10));
  const own = country && out.get(String(country).toUpperCase());
  const scope = !allCountries && own && enough(own) ? String(country).toUpperCase() : ALL;      // allCountries: a narrow list (one car, one brand) too short in the buyer's country
  const tc = out.get(scope) || { units: 0, score: 0, parts: new Map(), brands: new Map(), models: new Map() };
  const best = tc.units >= s.minSales;
  const shown = s.counts === 'orders' ? best : true;
  const hidden = new Set(s.hidden.map((h) => `${h.kind}:${h.id}`));
  const pinned = (kind) => s.pinned.filter((p) => p.kind === kind).map((p) => String(p.id));
  const order = (kind, list) => {
    const keep = list.filter(([k]) => !hidden.has(`${kind}:${k}`));
    const pins = pinned(kind);
    const first = pins.map((id) => keep.find(([k]) => String(k) === id) || [id, { score: 0, prev: 0, units: 0, pinned: true }]);
    return [...first, ...keep.filter(([k]) => !pins.includes(String(k)))];
  };
  // the part groups, each with the product to show (live, most wanted, then cheapest)
  const partsAll = ranked(tc.parts).map(([g, e]) => {
    // a hidden product: the same part from another supplier can still show
    const live = [...e.products.entries()].map(([pid, sc]) => ({ pid, sc, p: info.get(pid) })).filter((x) => x.p && x.p.live && !hidden.has(`part:${x.pid}`))
      .sort((a, b) => b.sc - a.sc || Number(a.p.price || 0) - Number(b.p.price || 0));
    return live.length ? [live[0].pid, { ...e, group: g }] : null;
  }).filter(Boolean);
  return {
    settings: s, period: per, country: country ? String(country).toUpperCase() : null, scope, mode: best ? 'best' : 'popular', shown,
    parts: order('part', partsAll),
    brands: order('brand', ranked(tc.brands)), brandPrev: prevRanks(tc.brands),
    models: order('model', ranked(tc.models)),
  };
}

module.exports = { view, tables, seedWeights, forget, oeGroup, partKey, ALL };
