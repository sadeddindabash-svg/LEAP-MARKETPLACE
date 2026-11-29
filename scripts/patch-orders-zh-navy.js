#!/usr/bin/env node
/**
 * Supplier portal > Orders (patch-orders-zh-navy), on every tab (All, Pending, Preparing, Shipped, Dispute):
 *  - Items in the portal's language: the server now sends each item's Chinese name too (the one the supplier entered), so Chinese
 *    shows Chinese names and English shows English ones, in the list, on the order page and in the Excel export. "× quantity" added.
 *  - Navy design: the list in a card with a navy bar (the tab's name, how many, Export in gold), light navy column headings,
 *    navy order numbers, bold navy amounts, pending rows marked with a gold stripe.
 *  API + supplier portal, no migration.
 *   node scripts/patch-orders-zh-navy.js            dry run
 *   node scripts/patch-orders-zh-navy.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/supplier/routes.js", "what": "GET /supplier/me/orders: each item also has nameZh (the Chinese name the supplier entered)", "done": "p.name, p.name_zh AS name_zh", "pairs": [["`SELECT oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name\n", "`SELECT oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name, p.name_zh AS name_zh\n"], ["items: items.map((i) => ({ productId: i.product_id, name: i.name, quantity: i.quantity,", "items: items.map((i) => ({ productId: i.product_id, name: i.name, nameZh: i.name_zh || null, quantity: i.quantity,"]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "Orders: items in the portal's language (list, order page, export) with the quantity; navy list (bar with the tab, count and Export; pending rows marked) on every tab", "done": "patch-orders-zh-navy", "pairs": [["function OrdersPage({ onOpen }) {", "// patch-orders-zh-navy: an order item in the portal's language: the Chinese name the supplier entered in Chinese, the English one in English\n// (an item without a Chinese name shows the English one).\nfunction orderItemName(item, lang) {\n  if (!item) return \"\";\n  return lang === \"zh\" ? (item.nameZh || item.name || \"\") : (item.name || item.nameZh || \"\");\n}\nconst ORDERS_NAVY_CSS = \"[data-orders-navy] thead th{background:#EEF3F7!important;color:#1F5574!important;font-size:11px!important;font-weight:800!important;letter-spacing:.06em;text-transform:uppercase;border-bottom:1px solid #D9E3EB!important}\"\n  + \"[data-orders-navy] tbody tr:hover td{background:rgba(31,85,116,.05)}\";\n\nfunction OrdersPage({ onOpen }) {"], ["      <div style={{ padding: \"16px 24px 0\", display: \"flex\", justifyContent: \"flex-end\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }}>\n        {/* Real export (new) -- closes a real gap: this portal had no\n            export capability anywhere before this, unlike the admin\n            dashboard, which already has it on every list page. */}\n        <button\n          disabled={filtered.length === 0}\n          onClick={() => exportToExcel({\n            filename: `orders-${new Date().toISOString().slice(0, 10)}`,\n            sheetName: lang === \"zh\" ? \"订单\" : \"Orders\",\n            columns: [\n              { header: t.orders.thId, key: \"orderId\", width: 16 },\n              { header: t.orders.thItems, key: \"items\", width: 40 },\n              { header: t.orders.thAmount, key: \"amount\", width: 12 },\n              { header: t.orders.thStatus, key: \"status\", width: 16 },\n            ],\n            rows: filtered.map((o) => ({\n              orderId: o.orderId,\n              items: o.items.map((i) => i.name).join(lang === \"zh\" ? \"，\" : \", \"),\n              amount: o.items.reduce((sum, i) => sum + Number(i.unitPriceCny || 0) * i.quantity, 0).toFixed(2),\n              status: t.statusOrder[o.status] || o.status,\n            })),\n          })}\n          style={toolbarButtonStyle(filtered.length === 0, { fontFamily: lang === \"zh\" ? \"'Noto Sans SC', sans-serif\" : \"'Inter', sans-serif\" })}\n        >\n          <Download size={13} /> {t.orders.export}\n        </button>\n      </div>\n", "      {/* patch-orders-zh-navy: Export is in the navy bar of the list below */}\n"], ["        {loadState === \"ready\" && (\n          <Card>\n            <table style={{ width: \"100%\", borderCollapse: \"collapse\" }}>\n              <thead><tr><Th>{t.orders.thId}</Th>", "        {loadState === \"ready\" && (\n          <div data-orders-navy=\"\" style={{ background: \"#fff\", borderRadius: 14, overflow: \"hidden\", boxShadow: \"0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.08)\" }}>\n            <style>{ORDERS_NAVY_CSS}</style>\n            {/* patch-orders-zh-navy: the navy bar: which tab, how many, Export (every tab: All, Pending, Preparing, Shipped, Dispute) */}\n            <div style={{ display: \"flex\", alignItems: \"center\", gap: 10, padding: \"12px 18px\", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: \"#fff\", flexWrap: \"wrap\" }}>\n              <span aria-hidden=\"true\" style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />\n              <b style={{ fontFamily: lang === \"zh\" ? \"'Noto Sans SC', sans-serif\" : \"'Inter', sans-serif\", fontSize: 15 }}>{lang === \"zh\" ? `${t.orders.filters[filterIdx]}订单` : filterIdx === 0 ? \"All orders\" : `${t.orders.filters[filterIdx]} orders`}</b>\n              <span data-testid=\"orders-bar-count\" style={{ fontSize: 12, fontWeight: 800, background: C.signal, color: C.onSignal, borderRadius: 999, padding: \"2px 9px\" }}>{filtered.length}</span>\n        <button\n          disabled={filtered.length === 0}\n          onClick={() => exportToExcel({\n            filename: `orders-${new Date().toISOString().slice(0, 10)}`,\n            sheetName: lang === \"zh\" ? \"订单\" : \"Orders\",\n            columns: [\n              { header: t.orders.thId, key: \"orderId\", width: 16 },\n              { header: t.orders.thItems, key: \"items\", width: 40 },\n              { header: t.orders.thAmount, key: \"amount\", width: 12 },\n              { header: t.orders.thStatus, key: \"status\", width: 16 },\n            ],\n            rows: filtered.map((o) => ({\n              orderId: o.orderId,\n              items: o.items.map((i) => i.name).join(lang === \"zh\" ? \"，\" : \", \"),\n              amount: o.items.reduce((sum, i) => sum + Number(i.unitPriceCny || 0) * i.quantity, 0).toFixed(2),\n              status: t.statusOrder[o.status] || o.status,\n            })),\n          })}\n          style={{ fontFamily: lang === \"zh\" ? \"'Noto Sans SC', sans-serif\" : \"'Inter', sans-serif\", marginLeft: \"auto\", display: \"inline-flex\", alignItems: \"center\", gap: 6, border: \"none\", borderRadius: 8, padding: \"8px 14px\", fontSize: 12.5, fontWeight: 800, cursor: filtered.length === 0 ? \"default\" : \"pointer\", background: filtered.length === 0 ? \"rgba(255,255,255,0.12)\" : C.signal, color: filtered.length === 0 ? C.onNavyMuted : C.onSignal }}\n        >\n          <Download size={13} /> {t.orders.export}\n        </button>\n            </div>\n            <table style={{ width: \"100%\", borderCollapse: \"collapse\" }}>\n              <thead><tr><Th>{t.orders.thId}</Th>"], ["                    <tr key={o.subOrderId} onClick={() => onOpen(o)} style={{ cursor: \"pointer\" }}>\n                      <Td><PlateChip small>{o.orderId}</PlateChip>", "                    <tr key={o.subOrderId} onClick={() => onOpen(o)} style={{ cursor: \"pointer\", background: o.status === \"pending\" ? \"#FFFBF0\" : undefined }}>\n                      <Td style={o.status === \"pending\" ? { boxShadow: `inset 4px 0 0 ${C.signal}` } : undefined}><span data-testid=\"order-id-chip\" style={{ fontFamily: \"'JetBrains Mono', monospace\", fontSize: 12, fontWeight: 700, background: C.navy, color: \"#fff\", borderRadius: 6, padding: \"4px 8px\", borderLeft: `3px solid ${C.signal}`, whiteSpace: \"nowrap\" }}>{o.orderId}</span>"], ["                      <Td style={{ maxWidth: 260 }}>{o.items.map(i => i.name).join(lang === \"zh\" ? \"，\" : \", \")}</Td>", "                      <Td style={{ maxWidth: 280, fontWeight: 600 }}>{o.items.map((i) => `${orderItemName(i, lang)} ×${i.quantity}`).join(lang === \"zh\" ? \"，\" : \", \")}</Td>"], ["                      <Td align=\"right\" style={{ fontWeight: 700 }}>{cny(amount)}</Td>", "                      <Td align=\"right\" style={{ fontWeight: 800, color: C.navy }}>{cny(amount)}</Td>"], ["              </tbody>\n            </table>\n          </Card>\n        )}\n      </div>\n    </div>\n  );\n}\n// One fault case, as the SUPPLIER sees it", "              </tbody>\n            </table>\n          </div>\n        )}\n      </div>\n    </div>\n  );\n}\n// One fault case, as the SUPPLIER sees it"], ["<span style={{ ...font, fontSize: 13, fontWeight: 600 }}>{it.name}</span><OrderVehicle vehicle={it.vehicle} />", "<span style={{ ...font, fontSize: 13, fontWeight: 600 }}>{orderItemName(it, lang)}</span><OrderVehicle vehicle={it.vehicle} />"], ["              items: o.items.map((i) => i.name).join(lang === \"zh\" ? \"，\" : \", \"),", "              items: o.items.map((i) => `${orderItemName(i, lang)} ×${i.quantity}`).join(lang === \"zh\" ? \"，\" : \", \"),      // patch-orders-zh-navy"]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-orders-zh-navy`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual (the API restarts with the deploy).");
