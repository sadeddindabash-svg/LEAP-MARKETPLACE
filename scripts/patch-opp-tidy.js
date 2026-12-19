#!/usr/bin/env node
/* patch-opp-tidy: supplier portal
 *   - Opportunities: no "Your main categories" line; the 4 numbers 2 x 2 at the top right of the box; no All / Leap is hiring / … buttons
 *     (every car shows, most wanted first)
 *   - Order page, Order items: the item's part number (OE number) beside its name, in the website's sand chip ("Part No." / 配件号)
 *   Server + supplier portal: push and deploy. Needs patch-products-tidy.
 *   node scripts/patch-opp-tidy.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-opp-tidy";
const FILES = [
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "    const { rows: allLines } = subOrders.length ? await db.query(\n      `SELECT oli.sub_order_id, oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name, p.name_zh AS name_zh\n       FROM order_line_items oli JOIN products p ON p.id = oli.product_id",
"new": "    const { rows: allLines } = subOrders.length ? await db.query(\n      `SELECT oli.sub_order_id, oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name, p.name_zh AS name_zh, p.oem_number      /* patch-opp-tidy: the item's part number */\n       FROM order_line_items oli JOIN products p ON p.id = oli.product_id"
},
{
"old": "          replacementShipBy: so.replacement_ship_by ? new Date(so.replacement_ship_by).toLocaleDateString('en-CA') : null,\n          items: items.map((i) => ({ productId: i.product_id, name: i.name, nameZh: i.name_zh || null, quantity: i.quantity, unitPriceCny: i.supplier_unit_price_cny == null ? null : Number(i.supplier_unit_price_cny), vehicle: productCars.get(i.product_id) || null })),\n      });",
"new": "          replacementShipBy: so.replacement_ship_by ? new Date(so.replacement_ship_by).toLocaleDateString('en-CA') : null,\n          items: items.map((i) => ({ productId: i.product_id, name: i.name, nameZh: i.name_zh || null, oemNumber: i.oem_number || null /* patch-opp-tidy */, quantity: i.quantity, unitPriceCny: i.supplier_unit_price_cny == null ? null : Number(i.supplier_unit_price_cny), vehicle: productCars.get(i.product_id) || null })),\n      });"
}
]
},
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "                        <div key={i} style={{ display: \"flex\", justifyContent: \"space-between\", padding: \"12px 12px\", borderBottom: i < order.items.length - 1 ? `1px solid ${C.line}` : \"none\" }}>\n                          <div style={{ minWidth: 0 }}><span style={{ ...font, fontSize: 13, fontWeight: 600 }}>{orderItemName(it, lang)}</span><OrderVehicle vehicle={it.vehicle} /></div>\n                          {/* patch-supplier-qty-box: design B: the quantity in a solid gold block on the start side of the gold price box, read before the price */}",
"new": "                        <div key={i} style={{ display: \"flex\", justifyContent: \"space-between\", padding: \"12px 12px\", borderBottom: i < order.items.length - 1 ? `1px solid ${C.line}` : \"none\" }}>\n                          <div style={{ minWidth: 0 }}><span style={{ ...font, fontSize: 13, fontWeight: 600 }}>{orderItemName(it, lang)}</span><PartNoChip item={it} lang={lang} /><OrderVehicle vehicle={it.vehicle} /></div>\n                          {/* patch-supplier-qty-box: design B: the quantity in a solid gold block on the start side of the gold price box, read before the price */}"
},
{
"old": "// (an item without a Chinese name shows the English one).\nfunction orderItemName(item, lang) {",
"new": "// (an item without a Chinese name shows the English one).\n// patch-opp-tidy: the item's part number (OE number), in the website's sand chip\nfunction PartNoChip({ item, lang }) {\n  if (!item || !item.oemNumber) return null;\n  return (\n    <span data-testid=\"item-part-no\" style={{ display: \"inline-block\", whiteSpace: \"nowrap\", borderRadius: 6, padding: \"1px 8px\", background: \"#F1ECE0\", color: \"#5B4A1D\", fontSize: 12, fontWeight: 500, marginInlineStart: 8, verticalAlign: \"middle\" }}>\n      <span style={{ color: \"#8A7440\", marginInlineEnd: 5 }}>{tx(lang, \"配件号\", \"Part No.\")}</span>\n      <bdi dir=\"ltr\" style={{ fontFamily: \"'JetBrains Mono', ui-monospace, monospace\" }}>{item.oemNumber}</bdi>\n    </span>\n  );\n}\n\nfunction orderItemName(item, lang) {"
},
{
"old": "              <div style={{ flex: 1, minWidth: 0 }}>\n                <div style={{ ...font, fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.3, overflowWrap: \"anywhere\" }}>{orderItemName(it, lang)}</div>\n                {car && <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 1.4, overflowWrap: \"anywhere\" }}>{car}</div>}",
"new": "              <div style={{ flex: 1, minWidth: 0 }}>\n                <div style={{ ...font, fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.3, overflowWrap: \"anywhere\" }}>{orderItemName(it, lang)}<PartNoChip item={it} lang={lang} /></div>\n                {car && <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 1.4, overflowWrap: \"anywhere\" }}>{car}</div>}"
}
]
},
{
"path": "apps/supplier-portal/src/OpportunitiesPage.jsx",
"edits": [
{
"old": "  );\n  const match = (m) => filter === \"all\" || (filter === \"hire\" ? Boolean(m.hiring) : m.kind === filter);\n  const chips = [[\"all\", say(lang, \"全部\", \"All\", \"Tümü\", \"الكل\"), t.models, null], [\"hire\", say(lang, \"Leap 正在招募\", \"Leap is hiring\", \"Leap arıyor\", \"Leap توظّف\"), t.hiring, C.signal],\n    [\"none\", say(lang, \"暂无供应商\", \"No supplier yet\", \"Henüz tedarikçi yok\", \"لا يوجد مورد بعد\"), t.none, C.red], [\"few\", say(lang, \"配件很少\", \"Few parts\", \"Az parça\", \"قطع قليلة\"), t.few, C.amber],\n    [\"cat\", say(lang, \"缺少类别\", \"Missing categories\", \"Eksik kategoriler\", \"فئات ناقصة\"), t.cat, C.torque]];\n\n  const header = (\n    <div style={{ background: navyGrad, color: \"#fff\", borderRadius: 14, padding: \"18px 20px\" }}>\n      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: \"0.08em\", textTransform: \"uppercase\", color: C.signal }}>{say(lang, \"机会 · 您的主营品牌\", \"Opportunities · your main brands\", \"Fırsatlar · ana markalarınız\", \"فرص · ماركاتك الرئيسية\")}</div>",
"new": "  );\n  const match = () => true;      // patch-opp-tidy: always every car\n  const chips = [[\"all\", say(lang, \"全部\", \"All\", \"Tümü\", \"الكل\"), t.models, null], [\"hire\", say(lang, \"Leap 正在招募\", \"Leap is hiring\", \"Leap arıyor\", \"Leap توظّف\"), t.hiring, C.signal],\n    [\"none\", say(lang, \"暂无供应商\", \"No supplier yet\", \"Henüz tedarikçi yok\", \"لا يوجد مورد بعد\"), t.none, C.red], [\"few\", say(lang, \"配件很少\", \"Few parts\", \"Az parça\", \"قطع قليلة\"), t.few, C.amber],\n    [\"cat\", say(lang, \"缺少类别\", \"Missing categories\", \"Eksik kategoriler\", \"فئات ناقصة\"), t.cat, C.torque]];\n\n  const header = (\n    <div style={{ background: navyGrad, color: \"#fff\", borderRadius: 14, padding: \"18px 20px\", display: \"flex\", gap: 20, alignItems: \"flex-start\", flexWrap: \"wrap\" }}>      {/* patch-opp-tidy: the text, and the 4 numbers 2 x 2 at the top right */}\n      <div style={{ flex: \"1 1 420px\", minWidth: 0 }}>\n      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: \"0.08em\", textTransform: \"uppercase\", color: C.signal }}>{say(lang, \"机会 · 您的主营品牌\", \"Opportunities · your main brands\", \"Fırsatlar · ana markalarınız\", \"فرص · ماركاتك الرئيسية\")}</div>"
},
{
"old": "      </div>\n      {data.ownCategories && (\n        <div data-opp-who=\"\" style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 8, display: \"flex\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }}>      {/* patch-main-categories: the Main categories as photos */}\n          <span data-opp-cap=\"\">{say(lang, \"您的主营类目：\", \"Your main categories: \", \"Ana kategorileriniz: \", \"فئاتك الرئيسية: \")}</span><span data-opp-tiles=\"\" style={{ display: \"contents\" }}><MainCategoryPhotos data={data} lang={lang} /></span>\n        </div>\n      )}\n      <div data-opp-sum=\"\" style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\", marginTop: 12 }}>      {/* patch-supplier-phone-fixes: 4 in a row on a phone */}\n        {[[t.none, say(lang, \"暂无供应商\", \"no supplier\", \"tedarikçi yok\", \"بلا مورد\")], [t.few + t.cat, say(lang, \"配件少或缺类别\", \"few parts or categories\", \"az parça / kategori\", \"قطع أو فئات قليلة\")], [t.buyers.toLocaleString(), say(lang, \"位买家拥有这些车\", \"buyers with these cars\", \"bu araçlara sahip alıcı\", \"مشترٍ يملكون هذه السيارات\")], [t.hiring, say(lang, \"Leap 正在招募\", \"Leap is hiring\", \"Leap arıyor\", \"Leap توظّف\")]].map(([n, l]) => (",
"new": "      </div>\n      {/* patch-opp-tidy: no \"Your main categories\" line */}\n      </div>\n      <div data-opp-sum=\"\" style={{ display: \"grid\", gridTemplateColumns: \"repeat(2, minmax(140px, 1fr))\", gap: 10, flex: \"0 0 auto\" }}>      {/* patch-supplier-phone-fixes: 4 in a row on a phone */}\n        {[[t.none, say(lang, \"暂无供应商\", \"no supplier\", \"tedarikçi yok\", \"بلا مورد\")], [t.few + t.cat, say(lang, \"配件少或缺类别\", \"few parts or categories\", \"az parça / kategori\", \"قطع أو فئات قليلة\")], [t.buyers.toLocaleString(), say(lang, \"位买家拥有这些车\", \"buyers with these cars\", \"bu araçlara sahip alıcı\", \"مشترٍ يملكون هذه السيارات\")], [t.hiring, say(lang, \"Leap 正在招募\", \"Leap is hiring\", \"Leap arıyor\", \"Leap توظّف\")]].map(([n, l]) => ("
},
{
"old": "      <div style={{ display: \"flex\", gap: 6, flexWrap: \"wrap\", alignItems: \"center\" }}>\n        {chips.map(([id, label, n, dot]) => (\n          <button key={id} type=\"button\" aria-pressed={filter === id} onClick={() => setFilter(id)}\n            style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: `1px solid ${filter === id ? C.navy : C.line}`, background: filter === id ? C.navy : \"#fff\", color: filter === id ? \"#fff\" : C.ink, fontSize: 12, fontWeight: 700, cursor: \"pointer\", display: \"inline-flex\", alignItems: \"center\", gap: 6 }}>\n            {dot && <span style={{ width: 8, height: 8, borderRadius: \"50%\", background: dot }} />}{label} <span style={{ opacity: 0.75 }}>{n}</span>\n          </button>\n        ))}\n        <span style={{ marginInlineStart: \"auto\", fontSize: 12, color: C.muted }}>{say(lang, \"按需求排序\", \"Sorted by demand\", \"Talebe göre sıralı\", \"مرتبة حسب الطلب\")}</span>{/* patch-remove-change-brands-2: no \"Change main brands\" link here */}",
"new": "      <div style={{ display: \"flex\", gap: 6, flexWrap: \"wrap\", alignItems: \"center\" }}>\n        {/* patch-opp-tidy: no All / Leap is hiring / No supplier yet / Few parts / Missing categories buttons: every car shows */}\n        <span style={{ marginInlineStart: \"auto\", fontSize: 12, color: C.muted }}>{say(lang, \"按需求排序\", \"Sorted by demand\", \"Talebe göre sıralı\", \"مرتبة حسب الطلب\")}</span>{/* patch-remove-change-brands-2: no \"Change main brands\" link here */}"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
