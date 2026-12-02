#!/usr/bin/env node
/**
 * Products: ticking products only in Export and Bulk edit (patch-products-select-tabs). Supplier portal only.
 *  - All products / Low stock: no "Select all shown" and no tick boxes on the cards (a card is just opened with Edit).
 *  - Export and Bulk edit: click anywhere on a card to tick it (gold border + gold tick); "Select all shown" and "Clear" above the cards.
 *  - Export now shows the products with their filters, and "Export selected (N)" next to "Export all" and "Export low-stock".
 *  - The ticked products are shared by both tabs; both tab names show how many are ticked.
 *   node scripts/patch-products-select-tabs.js            dry run
 *   node scripts/patch-products-select-tabs.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "cards can be ticked only when selectable", "done": "patch-products-select-tabs", "pairs": [["    min: \"min\", max: \"max\", all: \"All\", clear: \"Clear filters\",", "    min: \"min\", max: \"max\", all: \"All\", clear: \"Clear filters\", clearPicked: \"Clear\",      // patch-products-select-tabs", false], ["    min: \"最低\", max: \"最高\", all: \"全部\", clear: \"清除筛选\",", "    min: \"最低\", max: \"最高\", all: \"全部\", clear: \"清除筛选\", clearPicked: \"清除\",", false], ["selectedIds, setSelectedIds, onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(\", \"), bulkAction = null }) {", "selectedIds, setSelectedIds, onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(\", \"), bulkAction = null, selectable = false }) {      // patch-products-select-tabs: ticking only where it leads to an action (Export, Bulk edit)", false], ["        {shown.length > 0 && (\n          <label style={{ marginInlineStart: \"auto\"", "        {selectable && shown.length > 0 && (\n          <label style={{ marginInlineStart: \"auto\"", false], ["            {L.selectShown}\n          </label>\n        )}\n", "            {L.selectShown}\n          </label>\n        )}\n        {selectable && selectedIds.size > 0 && (\n          <button type=\"button\" data-testid=\"products-clear-picked\" onClick={() => setSelectedIds(new Set())} style={{ ...font, border: `1px solid ${C.lineStrong}`, background: \"#fff\", borderRadius: 8, padding: \"3px 10px\", fontSize: 12, fontWeight: 700, color: C.ink, cursor: \"pointer\" }}>{L.clearPicked}</button>\n        )}\n", false], ["          const picked = selectedIds.has(p.id);", "          const picked = selectable && selectedIds.has(p.id);", false], ["<div key={p.id} data-testid=\"supplier-product-card\" style={{ position: \"relative\", display: \"flex\",", "<div key={p.id} data-testid=\"supplier-product-card\" onClick={selectable ? () => toggle(p.id) : undefined} style={{ cursor: selectable ? \"pointer\" : undefined, position: \"relative\", display: \"flex\",", false], ["              <label title={nameOf(p)} style={{ position: \"absolute\", insetInlineStart: 18, top: 18,", "              {selectable && <label title={nameOf(p)} onClick={(e) => e.stopPropagation()} style={{ position: \"absolute\", insetInlineStart: 18, top: 18,", false], ["                {picked && <Check size={14} color={C.onSignal} strokeWidth={3} />}\n              </label>\n", "                {picked && <Check size={14} color={C.onSignal} strokeWidth={3} />}\n              </label>}\n", false], ["onClick={() => onEdit(p)}", "onClick={(e) => { e.stopPropagation(); onEdit(p); }}", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "Export shows the products to tick; ticking only in Export and Bulk edit", "done": "patch-products-select-tabs", "pairs": [["    { id: \"export\", label: t.products.export },", "    { id: \"export\", label: selectedIds.size > 0 ? `${t.products.export} (${selectedIds.size})` : t.products.export },      // patch-products-select-tabs: the ticked products are shared by Export and Bulk edit", false], ["              <div style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\" }}>\n                {exportButton(products, tx(lang, tt`导出全部商品", "              <div style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\", alignItems: \"center\" }}>\n                {/* patch-products-select-tabs: export the products ticked below */}\n                {pickedList.length > 0 ? exportButton(pickedList, say4(`导出所选商品 (${pickedList.length})`, `Export selected (${pickedList.length})`, `Seçilenleri dışa aktar (${pickedList.length})`, `تصدير المحدد (${pickedList.length})`), \"products-export-selected\")\n                  : <span data-testid=\"products-export-hint\" style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.muted, padding: \"0 4px\" }}>{say4(\"在下方勾选要导出的商品\", \"Tick products below to export them\", \"Dışa aktarmak için aşağıdan ürün seçin\", \"حدّد المنتجات أدناه لتصديرها\")}</span>}\n                {exportButton(products, tx(lang, tt`导出全部商品", false], ["    const font = { fontFamily: tx(lang, \"'Noto Sans SC', sans-serif\", \"'Inter', sans-serif\") };\n    const exportButton = (list, label, testId) => (", "    const font = { fontFamily: tx(lang, \"'Noto Sans SC', sans-serif\", \"'Inter', sans-serif\") };\n    const say4 = (zh, en, trS, arS) => (lang === \"tr\" ? trS : lang === \"ar\" ? arS : tx(lang, zh, en));      // patch-products-select-tabs\n    const pickedList = products.filter((p) => selectedIds.has(p.id));\n    const exportButton = (list, label, testId) => (", false], ["              {errorMessage && <div role=\"alert\" style={{ ...font, fontSize: 12, color: C.red, marginTop: 12 }}>{errorMessage}</div>}\n            </div>\n          </Card>\n        </div>\n      </div>\n    );\n  }\n", "              {errorMessage && <div role=\"alert\" style={{ ...font, fontSize: 12, color: C.red, marginTop: 12 }}>{errorMessage}</div>}\n            </div>\n          </Card>\n          {/* patch-products-select-tabs: the products, with their filters, to tick the ones to export */}\n          {loadState === \"ready\" && (\n            <div style={{ marginTop: 16 }}>\n              <ProductBrowser query={productQuery} onQueryChange={setProductQuery} products={products} lang={lang} categoryById={categoryById} partZhByKey={partZhByKey}\n                selectedIds={selectedIds} setSelectedIds={setSelectedIds} onEdit={setEditingProduct} apiBase={API_BASE_URL} selectable\n                reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)} />\n            </div>\n          )}\n        </div>\n        {editingProduct && <EditProductModal product={editingProduct} onClose={() => setEditingProduct(null)} onSaved={() => { setEditingProduct(null); load(); }} />}\n      </div>\n    );\n  }\n", false], ["            selectedIds={selectedIds} setSelectedIds={setSelectedIds} onEdit={setEditingProduct} apiBase={API_BASE_URL}\n            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)}\n            bulkAction=", "            selectedIds={selectedIds} setSelectedIds={setSelectedIds} onEdit={setEditingProduct} apiBase={API_BASE_URL}\n            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)}\n            selectable={tab === \"bulkEdit\"}      /* patch-products-select-tabs: cards are ticked only in Bulk edit (and Export) */\n            bulkAction=", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-products-select-tabs`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
