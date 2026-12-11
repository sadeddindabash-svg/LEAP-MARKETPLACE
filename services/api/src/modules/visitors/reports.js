// patch-visitors: the figures of Admin > Visitors (migration 193). Every report takes the same filters:
//   from, to   the first and last day, YYYY-MM-DD, in Riyadh time (Today, 7 days, 30 days, a quarter or a year: the page works out the days)
//   country    a 2-letter country code, or empty for all countries
//   who        all | in (signed-in buyers) | guest
// Counts come back as plain numbers. Gender and age come only from buyers who answered the two optional questions in their profile.
const { CAR_JOIN, CAR_COLUMNS, buyerName } = require('../shared/carName');
const { deviceGroup } = require('./track');

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const n = (v) => Number(v) || 0;

class ReportInputError extends Error {}

/** The checked filters, and the period just before (same number of days) for the "vs previous" figures. */
function filtersOf(q) {
  const from = String(q.from || '');
  const to = String(q.to || '');
  if (!DAY.test(from) || !DAY.test(to)) throw new ReportInputError('from and to must be days written YYYY-MM-DD.');
  const a = new Date(`${from}T00:00:00Z`); const b = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || a > b) throw new ReportInputError('from must be a real day on or before to.');
  const days = Math.round((b - a) / 86400000) + 1;
  if (days > 400) throw new ReportInputError('Choose at most 400 days.');
  const country = typeof q.country === 'string' && /^[A-Za-z]{2}$/.test(q.country) ? q.country.toUpperCase() : null;
  const who = q.who === 'in' || q.who === 'guest' ? q.who : 'all';
  const shift = (d, k) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  return { from, to, days, country, who, prevFrom: shift(a, -days), prevTo: shift(a, -1) };
}

// The visitor events inside the filters: $1 from, $2 to, $3 country, $4 who.
const EVENTS = `SELECT * FROM visitor_events
  WHERE created_at >= ($1::date)::timestamp AT TIME ZONE 'Asia/Riyadh' AND created_at < (($2::date) + 1)::timestamp AT TIME ZONE 'Asia/Riyadh'
    AND ($3::text IS NULL OR country = $3::text)
    AND ($4::text = 'all' OR (($4::text = 'in') = (user_id IS NOT NULL)))`;
const args = (f, prev = false) => [prev ? f.prevFrom : f.from, prev ? f.prevTo : f.to, f.country, f.who];

async function totals(db, f, prev) {
  const { rows } = await db.query(
    `WITH e AS (${EVENTS})
     SELECT (SELECT count(DISTINCT visitor_id) FROM e) AS visitors,
            (SELECT count(DISTINCT user_id) FROM e) AS signed_in,
            (SELECT count(*) FROM e WHERE kind = 'page') AS page_views,
            (SELECT count(*) FROM e WHERE kind = 'cart') AS cart_adds,
            (SELECT count(*) FROM e WHERE kind = 'share') AS shares,
            (SELECT count(DISTINCT visitor_id) FROM e WHERE kind = 'cart') AS carters,
            (SELECT count(DISTINCT visitor_id) FROM e WHERE kind = 'order' AND visitor_id IN (SELECT visitor_id FROM e WHERE kind = 'cart')) AS carters_ordered`,
    args(f, prev)
  );
  const r = rows[0] || {};
  const carters = n(r.carters);
  return {
    visitors: n(r.visitors), signedIn: n(r.signed_in), pageViews: n(r.page_views), cartAdds: n(r.cart_adds), shares: n(r.shares),
    cartToOrderPct: carters ? Math.round((n(r.carters_ordered) / carters) * 1000) / 10 : null,
  };
}

/** Overview: the six figures (and the period before), countries, gender and age, devices, where visitors came from, signed in or guest. */
async function summary(db, q) {
  const f = filtersOf(q);
  const [now, before] = [await totals(db, f, false), await totals(db, f, true)];
  const p = args(f);
  const countries = (await db.query(`WITH e AS (${EVENTS}) SELECT country, count(DISTINCT visitor_id) AS visitors FROM e GROUP BY country ORDER BY 2 DESC, 1`, p)).rows
    .map((r) => ({ code: r.country || null, visitors: n(r.visitors) }));
  const people = (await db.query(
    `WITH e AS (${EVENTS})
     SELECT u.gender, u.age_range, count(*) AS people FROM users u WHERE u.id IN (SELECT DISTINCT user_id FROM e WHERE user_id IS NOT NULL)
     GROUP BY u.gender, u.age_range`, p)).rows;
  const gender = { male: 0, female: 0, prefer_not: 0 }; const age = { '18-24': 0, '25-34': 0, '35-44': 0, '45-54': 0, '55+': 0 };
  let buyers = 0; let answered = 0;
  for (const r of people) {
    const k = n(r.people); buyers += k;
    if (r.gender || r.age_range) answered += k;
    if (r.gender && gender[r.gender] !== undefined) gender[r.gender] += k;
    if (r.age_range && age[r.age_range] !== undefined) age[r.age_range] += k;
  }
  const latest = (await db.query(`WITH e AS (${EVENTS}) SELECT DISTINCT ON (visitor_id) visitor_id, device FROM e ORDER BY visitor_id, created_at DESC`, p)).rows;
  const devices = { 'Android app': 0, 'iPhone app': 0, 'Phone browser': 0, Computer: 0 };
  for (const r of latest) devices[deviceGroup(r.device)] += 1;
  const first = (await db.query(`WITH e AS (${EVENTS}) SELECT DISTINCT ON (visitor_id) visitor_id, source FROM e ORDER BY visitor_id, created_at ASC`, p)).rows;
  const sources = {};
  for (const r of first) { const s = r.source || 'direct'; sources[s] = (sources[s] || 0) + 1; }
  const split = (await db.query(`WITH e AS (${EVENTS}) SELECT count(DISTINCT visitor_id) FILTER (WHERE user_id IS NOT NULL) AS buyers, count(DISTINCT visitor_id) AS everyone FROM e`, p)).rows[0] || {};
  return {
    period: { from: f.from, to: f.to, days: f.days, previousFrom: f.prevFrom, previousTo: f.prevTo },
    totals: now, previous: before, countries,
    people: { buyers, answered, gender, age },
    devices, sources: Object.entries(sources).map(([source, visitors]) => ({ source, visitors })).sort((a, b) => b.visitors - a.visitors),
    signedIn: { buyers: n(split.buyers), guests: n(split.everyone) - n(split.buyers) },
  };
}

const guestName = (visitorId) => `Guest ${String(visitorId).replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}`;

/** Visitors: one row per visitor, the latest first, 50 a page. ?q= looks in the name, the city and the guest name. */
async function list(db, q) {
  const f = filtersOf(q);
  const search = typeof q.q === 'string' && q.q.trim() ? q.q.trim().toLowerCase().slice(0, 60) : null;
  const page = Math.max(0, Math.min(1000, parseInt(q.page, 10) || 0));
  const { rows } = await db.query(
    `WITH e AS (${EVENTS}), v AS (
       SELECT visitor_id, max(created_at) AS last_at,
              count(*) FILTER (WHERE kind = 'page') AS pages, count(*) FILTER (WHERE kind = 'cart') AS cart,
              count(*) FILTER (WHERE kind = 'share') AS shares, count(DISTINCT order_id) FILTER (WHERE kind = 'order') AS orders,
              (array_agg(user_id ORDER BY created_at DESC) FILTER (WHERE user_id IS NOT NULL))[1] AS user_id,
              (array_agg(country ORDER BY created_at DESC))[1] AS country, (array_agg(city ORDER BY created_at DESC))[1] AS city,
              (array_agg(device ORDER BY created_at DESC))[1] AS device, (array_agg(source ORDER BY created_at ASC))[1] AS source
       FROM e GROUP BY visitor_id)
     SELECT v.*, u.name, u.gender, u.age_range, count(*) OVER () AS total
     FROM v LEFT JOIN users u ON u.id = v.user_id
     WHERE $5::text IS NULL OR position($5::text IN lower(coalesce(u.name, '') || ' ' || coalesce(v.city, '') || ' guest ' || left(regexp_replace(v.visitor_id, '[^A-Za-z0-9]', '', 'g'), 4))) > 0
     ORDER BY v.last_at DESC LIMIT 50 OFFSET $6`,
    [...args(f), search, page * 50]
  );
  return {
    total: rows.length ? n(rows[0].total) : 0, page,
    visitors: rows.map((r) => ({
      visitorId: r.visitor_id, buyer: Boolean(r.user_id), name: r.user_id ? (r.name || 'Buyer') : guestName(r.visitor_id),
      country: r.country || null, city: r.city || null, gender: r.gender || null, ageRange: r.age_range || null,
      device: r.device || null, source: r.source || 'direct', pages: n(r.pages), cart: n(r.cart), shares: n(r.shares), orders: n(r.orders),
      lastAt: r.last_at, online: Date.now() - new Date(r.last_at).getTime() < 5 * 60 * 1000,
    })),
  };
}

const productLabel = (r) => (r && r.name ? buyerName(r, 'en') : null);

/** One visitor: the facts and everything they did in the period (the latest 300 things), newest last. */
async function visitor(db, visitorId, q) {
  const f = filtersOf(q);
  if (typeof visitorId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(visitorId)) throw new ReportInputError('Unknown visitor.');
  const { rows } = await db.query(
    `SELECT * FROM (
       SELECT e.kind, e.path, e.title, e.query, e.product_id, e.order_id, e.channel, e.quantity, e.created_at, e.country, e.city, e.device, e.source, e.user_id,
              p.name, p.name_ar, p.oem_number, ${CAR_COLUMNS}
       FROM (${EVENTS}) e LEFT JOIN products p ON p.id = e.product_id ${CAR_JOIN}
       WHERE e.visitor_id = $5 ORDER BY e.created_at DESC LIMIT 300) x ORDER BY created_at ASC`,
    [...args(f), visitorId]
  );
  const last = rows[rows.length - 1] || null;
  const userId = [...rows].reverse().find((r) => r.user_id)?.user_id || null;
  let user = null;
  if (userId) user = (await db.query('SELECT id, name, email, gender, age_range, created_at FROM users WHERE id = $1', [userId])).rows[0] || null;
  return {
    visitorId, buyer: Boolean(user), name: user ? (user.name || 'Buyer') : guestName(visitorId), email: user ? user.email : null,
    gender: user ? user.gender : null, ageRange: user ? user.age_range : null, buyerSince: user ? user.created_at : null,
    country: last ? last.country : null, city: last ? last.city : null, device: last ? last.device : null, source: rows[0] ? (rows[0].source || 'direct') : null,
    lastAt: last ? last.created_at : null,
    events: rows.map((r) => ({ kind: r.kind, at: r.created_at, path: r.path, title: r.title, query: r.query, productId: r.product_id, product: productLabel(r),
      oem: r.oem_number || null, orderId: r.order_id, channel: r.channel, quantity: r.quantity })),
  };
}

/** Pages: views, visitors, the average time before the next page (under 30 minutes) and how often the visit ended there. */
async function pages(db, q) {
  const f = filtersOf(q);
  const { rows } = await db.query(
    `WITH e AS (${EVENTS}), s AS (
       SELECT path, title, visitor_id, created_at, lead(created_at) OVER (PARTITION BY visitor_id ORDER BY created_at) AS next_at FROM e WHERE kind = 'page')
     SELECT path, (array_agg(title ORDER BY created_at DESC) FILTER (WHERE title IS NOT NULL))[1] AS title,
            count(*) AS views, count(DISTINCT visitor_id) AS visitors,
            avg(EXTRACT(EPOCH FROM next_at - created_at)) FILTER (WHERE next_at IS NOT NULL AND next_at - created_at < interval '30 minutes') AS avg_seconds,
            count(*) FILTER (WHERE next_at IS NULL OR next_at - created_at >= interval '30 minutes') AS exits
     FROM s GROUP BY path ORDER BY views DESC, path LIMIT 100`,
    args(f)
  );
  return { pages: rows.map((r) => ({ path: r.path, title: r.title || null, views: n(r.views), visitors: n(r.visitors),
    avgSeconds: r.avg_seconds === null || r.avg_seconds === undefined ? null : Math.round(Number(r.avg_seconds)), exitPct: n(r.views) ? Math.round((n(r.exits) / n(r.views)) * 100) : 0 })) };
}

async function productRows(db, ids) {
  if (ids.length === 0) return new Map();
  const { rows } = await db.query(`SELECT p.id, p.name, p.name_ar, p.oem_number, ${CAR_COLUMNS} FROM products p ${CAR_JOIN} WHERE p.id = ANY($1::text[])`, [ids]);
  return new Map(rows.map((r) => [r.id, r]));
}

/** Added to cart: per product, times added, people, still in a cart now (live) and orders. */
async function cart(db, q) {
  const f = filtersOf(q);
  const { rows } = await db.query(
    `WITH e AS (${EVENTS})
     SELECT product_id, count(*) FILTER (WHERE kind = 'cart') AS added, count(DISTINCT visitor_id) FILTER (WHERE kind = 'cart') AS people,
            count(DISTINCT order_id) FILTER (WHERE kind = 'order') AS ordered
     FROM e WHERE product_id IS NOT NULL AND kind IN ('cart', 'order') GROUP BY product_id
     HAVING count(*) FILTER (WHERE kind = 'cart') > 0 ORDER BY added DESC, product_id LIMIT 100`,
    args(f)
  );
  const ids = rows.map((r) => r.product_id);
  const info = await productRows(db, ids);
  const inCart = new Map();
  if (ids.length) {
    const c = await db.query(`SELECT ci.product_id, count(DISTINCT ci.cart_id) AS carts FROM cart_items ci JOIN carts c ON c.id = ci.cart_id
      WHERE c.merged_into IS NULL AND ci.product_id = ANY($1::text[]) GROUP BY ci.product_id`, [ids]);
    for (const r of c.rows) inCart.set(r.product_id, n(r.carts));
  }
  return { products: rows.map((r) => ({ productId: r.product_id, product: productLabel(info.get(r.product_id)) || 'Removed product', oem: info.get(r.product_id)?.oem_number || null,
    added: n(r.added), people: n(r.people), inCartNow: inCart.get(r.product_id) || 0, ordered: n(r.ordered) })) };
}

/** Shared: per product, shares, where (when known), links opened, and orders by people who opened a shared link of it first. */
async function shared(db, q) {
  const f = filtersOf(q);
  const p = args(f);
  const { rows } = await db.query(
    `WITH e AS (${EVENTS})
     SELECT product_id, count(*) FILTER (WHERE kind = 'share') AS shares, count(*) FILTER (WHERE kind = 'share_open') AS opened,
            (SELECT count(DISTINCT o.order_id) FROM e o WHERE o.kind = 'order' AND o.product_id = x.product_id
               AND EXISTS (SELECT 1 FROM e so WHERE so.kind = 'share_open' AND so.visitor_id = o.visitor_id AND so.product_id = o.product_id AND so.created_at <= o.created_at)) AS orders
     FROM e x WHERE product_id IS NOT NULL AND kind IN ('share', 'share_open') GROUP BY product_id ORDER BY shares DESC, opened DESC, product_id LIMIT 100`, p);
  const ch = (await db.query(`WITH e AS (${EVENTS}) SELECT product_id, coalesce(channel, 'sheet') AS channel, count(*) AS shares FROM e WHERE kind = 'share' AND product_id IS NOT NULL GROUP BY 1, 2`, p)).rows;
  const channels = new Map();
  for (const r of ch) { if (!channels.has(r.product_id)) channels.set(r.product_id, {}); channels.get(r.product_id)[r.channel] = n(r.shares); }
  const info = await productRows(db, rows.map((r) => r.product_id));
  return { products: rows.map((r) => ({ productId: r.product_id, product: productLabel(info.get(r.product_id)) || 'Removed product', oem: info.get(r.product_id)?.oem_number || null,
    shares: n(r.shares), channels: channels.get(r.product_id) || {}, opened: n(r.opened), orders: n(r.orders) })) };
}

module.exports = { summary, list, visitor, pages, cart, shared, filtersOf, ReportInputError, guestName };
