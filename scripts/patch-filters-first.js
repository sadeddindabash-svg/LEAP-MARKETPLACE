#!/usr/bin/env node
/**
 * Products: the filter box is always the first box (patch-filters-first). Supplier portal only. Needs patch-tab-names-brand-logos first.
 *  - Export: the filters, then the Export box, then the products to tick. The Export buttons sit beside "Export products (Excel)" and its text
 *    (they drop under it on a narrow screen); "Export selected (N)" is the gold button.
 *  - All products / Low stock / Bulk edit: a message (for example "Prices updated") shows under the filter box, not above it.
 *  - Add single product, Add bulk products, Not published have no filters and do not change.
 *   node scripts/patch-filters-first.js            dry run
 *   node scripts/patch-filters-first.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "a box under the filter box (belowFilters)", "done": "patch-filters-first", "pairs": [["bulkAction = null, selectable = false }) {", "bulkAction = null, selectable = false, belowFilters = null }) {      // patch-filters-first: belowFilters = a box shown under the filter box", false], ["      </div>\n\n      <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 12, marginBottom: 10, fontSize: 12.5, fontWeight: 700, color: C.muted }}>\n        <span data-testid=\"products-showing\">", "      </div>\n      {belowFilters && <div data-testid=\"products-below-filters\" style={{ marginBottom: 12 }}>{belowFilters}</div>}      {/* patch-filters-first: the filter box is always the first box */}\n\n      <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 12, marginBottom: 10, fontSize: 12.5, fontWeight: 700, color: C.muted }}>\n        <span data-testid=\"products-showing\">", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "Products: filters first; Export box under them with its buttons beside the title", "done": "patch-filters-first", "pairs": [["          <Card>\n            <div style={{ padding: 20 }}>\n              <div style={{ ...font, fontSize: 15, fontWeight: 700, color: C.ink }}>{tx(lang, \"导出商品（Excel）\", \"Export products (Excel)\")}</div>\n              <div style={{ ...font, fontSize: 12.5, color: C.muted, margin: \"4px 0 16px\" }}>{tx(lang, \"包含每个字段：第 1 张表是商品及其首张照片，第 2 张表是适配车型。\", \"Every field: sheet 1 the products with their first photo, sheet 2 the cars they fit.\")}</div>\n              <div style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\", alignItems: \"center\" }}>\n                {/* patch-products-select-tabs: export the products ticked below */}\n                {pickedList.length > 0 ? exportButton(pickedList, say4(`导出所选商品 (${pickedList.length})`, `Export selected (${pickedList.length})`, `Seçilenleri dışa aktar (${pickedList.length})`, `تصدير المحدد (${pickedList.length})`), \"products-export-selected\")\n                  : <span data-testid=\"products-export-hint\" style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.muted, padding: \"0 4px\" }}>{say4(\"在下方勾选要导出的商品\", \"Tick products below to export them\", \"Dışa aktarmak için aşağıdan ürün seçin\", \"حدّد المنتجات أدناه لتصديرها\")}</span>}\n                {exportButton(products, tx(lang, tt`导出全部商品 (${products.length})`, tt`Export all products (${products.length})`), \"products-export\")}\n                {exportButton(lowStockProducts, tx(lang, tt`导出库存预警商品 (${lowStockProducts.length})`, tt`Export low-stock products (${lowStockProducts.length})`), \"products-export-low\")}\n              </div>\n              {errorMessage && <div role=\"alert\" style={{ ...font, fontSize: 12, color: C.red, marginTop: 12 }}>{errorMessage}</div>}\n            </div>\n          </Card>\n          {/* patch-products-select-tabs: the products, with their filters, to tick the ones to export */}\n          {loadState === \"ready\" && (\n            <div style={{ marginTop: 16 }}>\n              <ProductBrowser query={productQuery} onQueryChange={setProductQuery} products={products} lang={lang} categoryById={categoryById} partZhByKey={partZhByKey}\n                selectedIds={selectedIds} setSelectedIds={setSelectedIds} onEdit={setEditingProduct} apiBase={API_BASE_URL} selectable\n                reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)} />\n            </div>\n          )}\n        </div>\n", "          {/* patch-filters-first: the filters first, then this Export box (buttons beside the title), then the products to tick */}\n          {(() => {\n            const exportBox = (\n              <Card>\n                <div style={{ padding: \"16px 20px\" }}>\n                  <div style={{ display: \"flex\", alignItems: \"center\", gap: 16, flexWrap: \"wrap\" }}>\n                    <div style={{ flex: \"1 1 320px\" }}>\n                      <div style={{ ...font, fontSize: 15, fontWeight: 700, color: C.ink }}>{tx(lang, \"导出商品（Excel）\", \"Export products (Excel)\")}</div>\n                      <div style={{ ...font, fontSize: 12.5, color: C.muted, marginTop: 4 }}>{tx(lang, \"包含每个字段：第 1 张表是商品及其首张照片，第 2 张表是适配车型。\", \"Every field: sheet 1 the products with their first photo, sheet 2 the cars they fit.\")}</div>\n                    </div>\n                    <div style={{ display: \"flex\", gap: 8, flexWrap: \"wrap\", alignItems: \"center\" }}>\n                      {pickedList.length > 0 ? exportButton(pickedList, say4(`导出所选商品 (${pickedList.length})`, `Export selected (${pickedList.length})`, `Seçilenleri dışa aktar (${pickedList.length})`, `تصدير المحدد (${pickedList.length})`), \"products-export-selected\", true)\n                        : <span data-testid=\"products-export-hint\" style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.muted, padding: \"0 4px\" }}>{say4(\"在下方勾选要导出的商品\", \"Tick products below to export them\", \"Dışa aktarmak için aşağıdan ürün seçin\", \"حدّد المنتجات أدناه لتصديرها\")}</span>}\n                      {exportButton(products, tx(lang, tt`导出全部商品 (${products.length})`, tt`Export all products (${products.length})`), \"products-export\")}\n                      {exportButton(lowStockProducts, tx(lang, tt`导出库存预警商品 (${lowStockProducts.length})`, tt`Export low-stock products (${lowStockProducts.length})`), \"products-export-low\")}\n                    </div>\n                  </div>\n                  {errorMessage && <div role=\"alert\" style={{ ...font, fontSize: 12, color: C.red, marginTop: 12 }}>{errorMessage}</div>}\n                </div>\n              </Card>\n            );\n            return loadState === \"ready\" ? (\n              <ProductBrowser query={productQuery} onQueryChange={setProductQuery} products={products} lang={lang} categoryById={categoryById} partZhByKey={partZhByKey}\n                selectedIds={selectedIds} setSelectedIds={setSelectedIds} onEdit={setEditingProduct} apiBase={API_BASE_URL} selectable belowFilters={exportBox}\n                reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)} />\n            ) : exportBox;\n          })()}\n        </div>\n", false], ["    const exportButton = (list, label, testId) => (\n      <button data-testid={testId} disabled={!ready || list.length === 0 || isExporting} onClick={() => runExport(list)} style={toolbarButtonStyle(!ready || list.length === 0 || isExporting, font)}>", "    const exportButton = (list, label, testId, main = false) => (      // patch-filters-first: main = the gold button\n      <button data-testid={testId} disabled={!ready || list.length === 0 || isExporting} onClick={() => runExport(list)} style={{ ...toolbarButtonStyle(!ready || list.length === 0 || isExporting, font), ...(main && !isExporting ? { background: C.signal, borderColor: C.signal, color: C.onSignal } : {}) }}>", false], ["      {/* patch-bulk-edit-in-filters: Bulk edit's \"Change prices\" is now inside the filter box below (bulkAction) */}\n      {successMessage && (\n        <div style={{ margin: \"14px 24px 0\", padding: \"10px 14px\", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>\n          {successMessage}\n        </div>\n      )}\n", "      {/* patch-bulk-edit-in-filters: Bulk edit's \"Change prices\" is now inside the filter box below (bulkAction) */}\n      {/* patch-filters-first: a message shows under the filter box (belowFilters); only while the products load does it show here */}\n      {successMessage && loadState !== \"ready\" && (\n        <div style={{ margin: \"14px 24px 0\", padding: \"10px 14px\", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>\n          {successMessage}\n        </div>\n      )}\n", false], ["            selectable={tab === \"bulkEdit\"}      /* patch-products-select-tabs: cards are ticked only in Bulk edit (and Export) */\n", "            selectable={tab === \"bulkEdit\"}      /* patch-products-select-tabs: cards are ticked only in Bulk edit (and Export) */\n            belowFilters={successMessage ? <div data-testid=\"products-success\" style={{ padding: \"10px 14px\", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>{successMessage}</div> : null}      /* patch-filters-first */\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-filters-first`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
