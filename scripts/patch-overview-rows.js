#!/usr/bin/env node
/**
 * Supplier portal > Overview, in 3 rows:
 *   1. Payout summary | Order status breakdown | Orders | Top products (by units sold)
 *   2. Orders per day (last 7 days) | Recent orders | Low-stock products | Top-selling products
 *   3. Revenue trend (last 30 days)
 * The 4 number boxes (total orders, pending orders, listings, pending returns) are removed.
 *   node scripts/patch-overview-rows.js            dry run
 *   node scripts/patch-overview-rows.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Overview: 3 rows (4 + 4 + revenue trend), KPI boxes removed", "done": "patch-overview-rows", "pairs": [], "block": {"from": "        {/* Row 1: Payout summary | Order status breakdown | Orders. Row 2: Orders per day | Recent orders | Low-stock products. On a narrow window the rows wrap. */}\n", "to": "      </div>\n    </div>\n  );\n}\n\nfunction Field(", "text": "        {/* patch-overview-rows: Row 1: Payout summary | Order status breakdown | Orders | Top products (by units sold).\n            Row 2: Orders per day | Recent orders | Low-stock products | Top-selling products. Row 3: Revenue trend (last 30 days). On a narrow window the rows wrap. */}\n        <div data-testid=\"overview-row-1\" style={{ display: \"flex\", gap: 16, flexWrap: \"wrap\", alignItems: \"stretch\" }}>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part=\"payout\" />}\n          </div>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part=\"status\" />}\n          </div>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            {data.analytics && data.analytics.outcomes && <OrderOutcomesCard outcomes={data.analytics.outcomes} lang={lang} style={{ flex: 1 }} />}\n          </div>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            <Card title={l.topProductsTitle} style={{ flex: 1 }}>\n              <div style={{ padding: 6 }}>\n                {data.topProducts.length === 0 && <div style={{ padding: 20, textAlign: \"center\", ...font, fontSize: 12.5, color: C.muted }}>{l.noProducts}</div>}\n                {data.topProducts.map((p, i) => (\n                  <div key={p.id} style={{ display: \"flex\", alignItems: \"center\", gap: 12, padding: \"10px 12px\", borderBottom: i < data.topProducts.length - 1 ? `1px solid ${C.line}` : \"none\" }}>\n                    <div style={{ width: 34, height: 34, borderRadius: 8, background: C.canvas, display: \"flex\", alignItems: \"center\", justifyContent: \"center\" }}>\n                      <PackageSearch size={16} color={C.ink} />\n                    </div>\n                    <div style={{ flex: 1 }}>\n                      <div style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{p.name}</div>\n                    </div>\n                    <span style={{ ...disp, fontSize: 15, fontWeight: 700 }}>{p.units} {l.unitsSold}</span>\n                  </div>\n                ))}\n              </div>\n            </Card>\n          </div>\n        </div>\n\n        <div data-testid=\"overview-row-2\" style={{ display: \"flex\", gap: 16, flexWrap: \"wrap\", alignItems: \"stretch\" }}>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            <Card title={l.trendTitle} style={{ flex: 1 }}>\n              <div style={{ padding: \"16px 18px 8px\", height: 220 }}>\n                {dayTrend.length === 0 ? (\n                  <div style={{ display: \"flex\", alignItems: \"center\", justifyContent: \"center\", height: \"100%\", ...font, fontSize: 12.5, color: C.muted }}>{l.noOrders}</div>\n                ) : (\n                  <ResponsiveContainer width=\"100%\" height=\"100%\">\n                    <AreaChart data={dayTrend} margin={{ left: 0, right: 10, top: 6, bottom: 0 }}>\n                      <defs>\n                        <linearGradient id=\"ordersFillSupplier\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\">\n                          <stop offset=\"0%\" stopColor={C.signal} stopOpacity={0.28} />\n                          <stop offset=\"100%\" stopColor={C.signal} stopOpacity={0} />\n                        </linearGradient>\n                      </defs>\n                      <CartesianGrid stroke={C.line} vertical={false} />\n                      <XAxis dataKey=\"d\" tick={{ fontSize: 11, fill: C.muted, fontFamily: lang === \"zh\" ? \"Noto Sans SC\" : \"Inter\" }} axisLine={{ stroke: C.line }} tickLine={false} />\n                      <YAxis tick={{ fontSize: 11, fill: C.muted, fontFamily: \"Inter\" }} axisLine={false} tickLine={false} width={30} allowDecimals={false} />\n                      <Tooltip formatter={(v) => [v, lang === \"zh\" ? \"订单\" : \"Orders\"]} contentStyle={{ fontFamily: lang === \"zh\" ? \"Noto Sans SC\" : \"Inter\", fontSize: 12, borderRadius: 8, border: `1px solid ${C.line}` }} />\n                      <Area type=\"monotone\" dataKey=\"v\" stroke={C.signal} strokeWidth={2.5} fill=\"url(#ordersFillSupplier)\" />\n                    </AreaChart>\n                  </ResponsiveContainer>\n                )}\n              </div>\n            </Card>\n          </div>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            <Card title={l.recentOrdersTitle} style={{ flex: 1 }}>\n              <div style={{ padding: 6 }}>\n                {data.recentOrders.length === 0 && <div style={{ padding: 20, textAlign: \"center\", ...font, fontSize: 12.5, color: C.muted }}>{l.noRecent}</div>}\n                {data.recentOrders.map((o, i) => (\n                  <div key={o.subOrderId} style={{ display: \"flex\", justifyContent: \"space-between\", alignItems: \"center\", padding: \"10px 12px\", borderBottom: i < data.recentOrders.length - 1 ? `1px solid ${C.line}` : \"none\" }}>\n                    <div>\n                      <div style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{o.orderId}</div>\n                      <div style={{ ...font, fontSize: 10.5, color: C.muted, marginTop: 2 }}>{new Date(o.placedAt).toLocaleDateString(uiLocale())}</div>\n                    </div>\n                    <Badge label={t.statusOrder[o.status] || o.status} statusKey={o.status} />\n                  </div>\n                ))}\n              </div>\n            </Card>\n          </div>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part=\"lowStock\" />}\n          </div>\n          <div style={{ flex: \"1 1 260px\", minWidth: 0, display: \"flex\", flexDirection: \"column\" }}>\n            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part=\"topSelling\" />}\n          </div>\n        </div>\n\n        <div data-testid=\"overview-row-3\">\n          {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part=\"rest\" />}\n        </div>\n"}}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-overview-rows`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
