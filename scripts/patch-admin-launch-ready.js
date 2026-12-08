#!/usr/bin/env node
/**
 * Admin portal ready for launch.
 *   - Orders (and the Overview, which reads the same list): the status of every order in 2 queries (it was 5 per order, all at once, every
 *     5 seconds: 5,000 orders -> 25,000 queries); nothing sent when nothing changed (204), one shared copy for the two pages.
 *   - Settings -> Team: All Products, Delivery Rules, Countries & Currencies, Payment Methods, Payment Providers, Profits, Shipping costs and
 *     Refunds can now be given to a team member (saving failed before, so only the owner could use them).
 *   - Supplier portal texts (Settings) need the Settings permission; the Overview's hidden-products box needs Overview or Categories.
 * Needs patch-category-visibility first. No migration.
 *   node scripts/patch-admin-launch-ready.js            dry run
 *   node scripts/patch-admin-launch-ready.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/order/routes.js", "what": "the status of many orders in 2 queries", "done": "patch-admin-launch-ready", "pairs": [["async function computeDisplayStatus(orderId) {", "// patch-admin-launch-ready: the same three answers as computeDisplayStatus, partsDeliveredOf and computeHubStatus, for a whole list in 2 queries.\n// The Orders page (and the Overview) read every order every 5 seconds: it was 5 queries per order, all at once (5,000 orders -> 25,000).\n// (FAULT_HUB is declared above)\nfunction displayStatusFrom(orderStatus, subOrders, hasReturn) {\n  if (orderStatus === 'to_pay') return 'to_pay';\n  if (orderStatus === 'cancelled' || (subOrders.length > 0 && subOrders.every((so) => so.status === 'cancelled'))) return 'cancelled';\n  if (hasReturn) return 'returns';\n  { const live = subOrders.filter((so) => so.status !== 'cancelled'); if (live.length > 0 && live.every((so) => so.hub_status === 'delivered')) return 'delivered'; }\n  if (subOrders.some((so) => FAULT_HUB.includes(so.hub_status) && !so.flag_resolved_at)) return 'dispute';\n  if (subOrders.some((so) => FAULT_HUB.includes(so.hub_status) && so.flag_resolved_at)) return 'returns';\n  return subOrders.some((so) => ['shipped_to_buyer', 'delivered'].includes(so.hub_status)) ? 'shipped' : 'to_ship';\n}\nfunction hubStatusFrom(subOrders) {\n  const rows = subOrders.filter((so) => so.has_hub).map((so) => ({ status: FAULT_HUB.includes(so.hub_status) && so.flag_resolved_at ? 'closed' : so.hub_status }));\n  if (rows.length === 0) return null;\n  let least = null; let leastIdx = Infinity;\n  for (const row of rows) {\n    const idx = STATUS_ORDER.indexOf(row.status);\n    const eff = idx === -1 ? STATUS_ORDER.length : idx;\n    if (eff < leastIdx) { leastIdx = eff; least = row.status; }\n  }\n  return least;\n}\nasync function batchOrderStatuses(orders) {\n  const out = new Map();\n  if (!orders.length) return out;\n  const ids = orders.map((o) => String(o.id));\n  const [{ rows: subs }, { rows: rets }] = await Promise.all([\n    db.query(\n      `SELECT so.order_id, so.status, hs.status AS hub_status, hs.resolved_at AS flag_resolved_at, (hs.id IS NOT NULL) AS has_hub\n       FROM supplier_sub_orders so LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id\n       WHERE so.order_id::text = ANY($1::text[])`, [ids]),\n    db.query(\"SELECT DISTINCT order_id FROM return_cases WHERE order_id::text = ANY($1::text[]) AND status <> 'cancelled'\", [ids]),\n  ]);\n  const subsOf = new Map(); subs.forEach((s) => { const k = String(s.order_id); if (!subsOf.has(k)) subsOf.set(k, []); subsOf.get(k).push(s); });\n  const withReturn = new Set(rets.map((r) => String(r.order_id)));\n  for (const o of orders) {\n    const list = subsOf.get(String(o.id)) || [];\n    const live = list.filter((so) => so.status !== 'cancelled');\n    out.set(String(o.id), {\n      displayStatus: displayStatusFrom(o.status, list, withReturn.has(String(o.id))),\n      parts: { partsDelivered: live.filter((so) => so.hub_status === 'delivered').length, partsTotal: live.length },\n      hubStatus: hubStatusFrom(list),\n    });\n  }\n  return out;\n}\n\nasync function computeDisplayStatus(orderId) {", false], ["    const withDisplayStatus = await Promise.all(rows.map(async (o) => {", "    const statusOf = await batchOrderStatuses(rows);      // patch-admin-launch-ready: 2 queries for the whole list\n    const withDisplayStatus = await Promise.all(rows.map(async (o) => {", false], ["        displayStatus: buyerSafeDisplayStatus(await computeDisplayStatus(o.id), isAdmin),", "        displayStatus: buyerSafeDisplayStatus(statusOf.get(String(o.id)).displayStatus, isAdmin),      // patch-admin-launch-ready", false], ["        ...(await partsDeliveredOf(o.id)),      // patch-photo-progress", "        ...statusOf.get(String(o.id)).parts,      // patch-photo-progress      // patch-admin-launch-ready", false], ["        hubStatus: isAdmin ? await computeHubStatus(o.id) : null,", "        hubStatus: isAdmin ? statusOf.get(String(o.id)).hubStatus : null,      // patch-admin-launch-ready", false], ["    const filtered = status ? withDisplayStatus.filter((o) => o.displayStatus === status) : withDisplayStatus;\n    res.json(filtered);", "    const filtered = status ? withDisplayStatus.filter((o) => o.displayStatus === status) : withDisplayStatus;\n    // patch-admin-launch-ready: the admin reloads every 5 seconds: the same list as last time -> 204, nothing sent\n    const version = require('crypto').createHash('md5').update(JSON.stringify(filtered)).digest('hex');\n    res.set('X-Orders-Version', version);\n    if (req.query.v && req.query.v === version) return res.status(204).end();\n    res.json(filtered);", false]]}, {"file": "apps/admin-dashboard/src/auth.js", "what": "orders: ask only for what changed (Overview and Orders share it)", "done": "patch-admin-launch-ready", "pairs": [["export function fetchOrders(token) {\n  return authedGet(\"/order\", token);\n}", "// patch-admin-launch-ready: read every 5 seconds by the Orders page and the Overview: one shared copy, and the API answers 204 when nothing changed\nlet ordersCache = null;      // { token, version, data }\nexport async function fetchOrders(token) {\n  const have = ordersCache && ordersCache.token === token ? ordersCache : null;\n  const response = await fetch(`${API_BASE_URL}/order${have ? `?v=${encodeURIComponent(have.version)}` : \"\"}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });\n  if (response.status === 401) throw new SessionExpiredError(\"Your session has expired. Please log in again.\");\n  if (response.status === 204 && have) return have.data;\n  const data = await response.json();\n  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);\n  const version = response.headers.get(\"X-Orders-Version\");\n  ordersCache = version ? { token, version, data } : null;\n  return data;\n}", false]]}, {"file": "services/api/src/modules/admin-users/routes.js", "what": "every page of the menu can be given to a team member", "done": "patch-admin-launch-ready", "pairs": [["const VALID_PAGE_IDS = [\n  'overview', 'orders', 'suppliers', 'moderation', 'returns', 'vehicleData',\n  'categories', 'supplierMessages', 'promoCodes', 'hubs', 'pricing', 'flagged',\n  'payouts', 'tickets', 'settings', 'reviews',\n];", "const VALID_PAGE_IDS = [\n  'overview', 'orders', 'suppliers', 'moderation', 'returns', 'vehicleData',\n  'categories', 'supplierMessages', 'promoCodes', 'hubs', 'pricing', 'flagged',\n  'payouts', 'tickets', 'settings', 'reviews',\n  // patch-admin-launch-ready: the other pages of the side menu. Before, ticking them in Settings -> Team failed to save, so only the owner could use them.\n  'allProducts', 'products', 'deliveryRules', 'markets', 'paymentMethods', 'paymentProviders', 'profits', 'shippingCosts', 'refunds',\n];", false]]}, {"file": "services/api/src/modules/auth/middleware.js", "what": "a page given in the menu opens the API it uses", "done": "patch-admin-launch-ready", "pairs": [["  const { rows: permRows } = await db.query(\n    'SELECT 1 FROM admin_page_permissions WHERE user_id = $1 AND page_id = $2',\n    [userId, pageId]\n  );\n  return permRows.length > 0;", "  // patch-admin-launch-ready: the menu calls some pages differently from the API they use: \"All Products\" (allProducts) uses products; \"Countries &\n  // Currencies\" (markets) and \"Payment Providers\" (paymentProviders) use paymentMethods.\n  const ALIASES = { products: ['products', 'allProducts'], paymentMethods: ['paymentMethods', 'markets', 'paymentProviders'] };\n  const { rows: permRows } = await db.query(\n    'SELECT 1 FROM admin_page_permissions WHERE user_id = $1 AND page_id = ANY($2::text[])',\n    [userId, ALIASES[pageId] || [pageId]]\n  );\n  return permRows.length > 0;", false]]}, {"file": "services/api/src/modules/supplierTexts/routes.js", "what": "supplier portal texts: Settings permission", "done": "patch-admin-launch-ready", "pairs": [["const { requireAuth, requireRole } = require('../auth/middleware');", "const { requireAuth, requireRole: roleOnly, adminRoleWithPages } = require('../auth/middleware');\n// patch-admin-launch-ready: the admin routes here also need the Settings page (before, any admin could change the supplier portal's texts)\nconst requireRole = adminRoleWithPages(roleOnly, ['settings']);", false]]}, {"file": "services/api/src/modules/catalog/routes.js", "what": "the Overview count: Overview or Categories permission", "done": "patch-admin-launch-ready", "pairs": [["router.get('/visibility/unpriced', requireAuth, requireRole('admin'), async (req, res, next) => {", "router.get('/visibility/unpriced', requireAuth, requireRole('admin'), require('../auth/middleware').requireAnyPageAccess('overview', 'categories'), async (req, res, next) => {      // patch-admin-launch-ready", false]]}, {"file": "apps/admin-dashboard/src/FlagsSimple.jsx", "what": "flag rules summary: steady list keys", "done": "patch-admin-launch-ready", "pairs": [["{plain.map((t) => <li key={t} style={{ margin: \"4px 0\" }}>{t}</li>)}", "{plain.map((t, i) => <li key={i} style={{ margin: \"4px 0\" }}>{t}</li>)}{/* patch-admin-launch-ready */}", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-admin-launch-ready`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then npm run build in apps/admin-dashboard, push and deploy.");
