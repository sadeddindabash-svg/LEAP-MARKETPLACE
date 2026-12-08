#!/usr/bin/env node
/**
 * Supplier portal: light lists, and "approved, not visible yet".
 *   - Orders: the lines and cars of every order in 2 queries (it was 2 per order, one after another, every 5 seconds); when nothing
 *     changed the API answers 204 and nothing is sent.
 *   - My Drafts: photos, cars and shipping in 3 queries (it was 3 per draft).
 *   - Products: an approved product whose part has no weight and size (buyers can't see it) shows "Approved · not visible yet" with the
 *     reason (Leap is setting the shipping size); it goes back to "Live" once the part has its size.
 * Needs patch-supplier-mass-ready first. No migration.
 *   node scripts/patch-supplier-lists-light.js            dry run
 *   node scripts/patch-supplier-lists-light.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/index.js", "what": "the portal may read the orders list version", "done": "patch-supplier-lists-light", "pairs": [["exposedHeaders: ['X-Total-Count', 'Retry-After', 'X-Products-Version']", "exposedHeaders: ['X-Total-Count', 'Retry-After', 'X-Products-Version', 'X-Orders-Version' /* patch-supplier-lists-light */]", false]]}, {"file": "services/api/src/modules/supplier/routes.js", "what": "orders: the lines and cars of every order in 2 queries (not 2 per order)", "done": "patch-supplier-lists-light", "pairs": [["    const result = [];\n    for (const so of subOrders) {\n      const { rows: items } = await db.query(\n        `SELECT oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name, p.name_zh AS name_zh\n         FROM order_line_items oli JOIN products p ON p.id = oli.product_id\n         WHERE oli.sub_order_id = $1`,\n        [so.id]\n      );\n      const productCars = await loadProductCars(db, items.map((i) => i.product_id));      // the part's photo and the car(s) it is listed for: never the buyer's car", "    // patch-supplier-lists-light: the lines of every order, and their cars, in 2 queries (it was 2 queries per order, one after another, every 5 seconds)\n    const { rows: allLines } = subOrders.length ? await db.query(\n      `SELECT oli.sub_order_id, oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name, p.name_zh AS name_zh\n       FROM order_line_items oli JOIN products p ON p.id = oli.product_id\n       WHERE oli.sub_order_id = ANY($1)\n       ORDER BY oli.id`,\n      [subOrders.map((so) => so.id)]\n    ) : { rows: [] };\n    const linesOf = new Map();\n    allLines.forEach((l) => { const k = String(l.sub_order_id); if (!linesOf.has(k)) linesOf.set(k, []); linesOf.get(k).push(l); });\n    const productCars = await loadProductCars(db, allLines.map((i) => i.product_id));      // the part's photo and the car(s) it is listed for: never the buyer's car\n    const result = [];\n    for (const so of subOrders) {\n      const items = linesOf.get(String(so.id)) || [];", false], ["          items: items.map((i) => ({ productId: i.product_id, name: i.name, nameZh: i.name_zh || null, quantity: i.quantity, unitPriceCny: i.supplier_unit_price_cny == null ? null : Number(i.supplier_unit_price_cny), vehicle: productCars.get(i.product_id) || null })),\n      });\n    }\n    res.json(result);", "          items: items.map((i) => ({ productId: i.product_id, name: i.name, nameZh: i.name_zh || null, quantity: i.quantity, unitPriceCny: i.supplier_unit_price_cny == null ? null : Number(i.supplier_unit_price_cny), vehicle: productCars.get(i.product_id) || null })),\n      });\n    }\n    // patch-supplier-lists-light: the portal reloads every 5 seconds: the same list as last time -> 204, nothing sent\n    const version = crypto.createHash('md5').update(JSON.stringify(result)).digest('hex');\n    res.set('X-Orders-Version', version);\n    if (req.query.v && req.query.v === version) return res.status(204).end();\n    res.json(result);", false], ["    const dtos = await Promise.all(rows.map(async (row) => {\n      const dto = await attachImagesAndFitment(toProductDto(row));\n      if (row.rejected_at) return { ...dto, missing: [] };      // rejected by Leap: it shows its reasons instead", "    const withAll = await attachManyImagesAndFitment(rows.map(toProductDto));      // patch-supplier-lists-light: 3 queries, not 3 per draft\n    const dtos = await Promise.all(rows.map(async (row, idx) => {\n      const dto = withAll[idx];\n      if (row.rejected_at) return { ...dto, missing: [] };      // rejected by Leap: it shows its reasons instead", false], ["    shippingSource: shipped[i].shipping_source, images: images.get(d.id) || [], fitment: fitment.get(d.id) || [],\n  }));", "    shippingSource: shipped[i].shipping_source, images: images.get(d.id) || [], fitment: fitment.get(d.id) || [],\n    // patch-supplier-lists-light: approved, but buyers can't see it until Leap sets the weight and size of its part (it can't be priced)\n    hiddenFromBuyers: d.status === 'active' && !shipped[i].shipping_source,\n  }));", false], ["       coalesce((SELECT string_agg(md5(pfe::text), '' ORDER BY md5(pfe::text))\n                 FROM product_fitment_entries pfe JOIN products p ON p.id = pfe.product_id WHERE p.supplier_id = $1 AND p.deleted_at IS NULL), '')\n", "       coalesce((SELECT string_agg(md5(pfe::text), '' ORDER BY md5(pfe::text))\n                 FROM product_fitment_entries pfe JOIN products p ON p.id = pfe.product_id WHERE p.supplier_id = $1 AND p.deleted_at IS NULL), '') || '|' ||\n       coalesce((SELECT string_agg(cp.id || ':' || coalesce(cp.weight_kg::text, '') || coalesce(cp.length_cm::text, '') || coalesce(cp.width_cm::text, '') || coalesce(cp.height_cm::text, ''), ',' ORDER BY cp.id) FROM category_parts cp), '')      -- patch-supplier-lists-light: a part's new weight and size\n", false]]}, {"file": "apps/supplier-portal/src/auth.js", "what": "orders: ask only for what changed", "done": "patch-supplier-lists-light", "pairs": [["export function fetchMyOrders(token) {\n  return authedGet(\"/supplier/me/orders\", token);\n}", "// patch-supplier-lists-light: reloaded every 5 seconds; with the last version the API answers 204 when nothing changed, and the same list is returned again\nlet ordersCache = null;      // { token, version, data }\nexport async function fetchMyOrders(token) {\n  const have = ordersCache && ordersCache.token === token ? ordersCache : null;\n  const response = await fetch(`${API_BASE_URL}/supplier/me/orders${have ? `?v=${encodeURIComponent(have.version)}` : \"\"}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });\n  if (response.status === 401) throw new SessionExpiredError(apiMessage(\"Your session has expired. Please log in again.\"));\n  if (response.status === 204 && have) return have.data;\n  const data = await response.json();\n  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);\n  const version = response.headers.get(\"X-Orders-Version\");\n  ordersCache = version ? { token, version, data } : null;\n  return data;\n}", false]]}, {"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "English: approved, not visible yet", "done": "patch-supplier-lists-light", "pairs": [["    statuses: { all: \"All\", active: \"Live\", translating: \"In review\", rejected: \"Rejected\", inactive: \"Hidden\" },", "    statuses: { all: \"All\", active: \"Live\", translating: \"In review\", rejected: \"Rejected\", inactive: \"Hidden\" },\n    notVisible: \"Approved · not visible yet\", notVisibleWhy: \"Leap is setting the shipping size for this part. It shows to buyers as soon as that is done: nothing to do on your side.\",      // patch-supplier-lists-light", false], ["    statuses: { all: \"全部\", active: \"上架中\", translating: \"审核中\", rejected: \"已拒绝\", inactive: \"已下架\" },", "    statuses: { all: \"全部\", active: \"上架中\", translating: \"审核中\", rejected: \"已拒绝\", inactive: \"已下架\" },\n    notVisible: \"已通过 · 暂未展示\", notVisibleWhy: \"Leap 正在为此配件设置运输尺寸，设置完成后买家即可看到，您无需操作。\",      // patch-supplier-lists-light", false], ["                <span style={{ position: \"absolute\", insetInlineStart: 10, bottom: 8 }}>{pill(L.statuses[st] || st, look[0], look[1])}</span>", "                <span style={{ position: \"absolute\", insetInlineStart: 10, bottom: 8 }} title={p.hiddenFromBuyers ? (L.notVisibleWhy || \"Leap is setting the shipping size for this part.\") : undefined} data-testid={p.hiddenFromBuyers ? \"not-visible-yet\" : undefined}>{p.hiddenFromBuyers ? pill(L.notVisible || \"Approved · not visible yet\", \"#8A5A12\", \"#FDF3E1\") : pill(L.statuses[st] || st, look[0], look[1])}</span>      {/* patch-supplier-lists-light */}", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-lists-light`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then npm run build in apps/supplier-portal, push and deploy.");
