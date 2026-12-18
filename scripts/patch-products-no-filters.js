#!/usr/bin/env node
/* patch-products-no-filters: the supplier portal's Products tabs no longer show the filter box (Status, Stock, Category, Part, Car brand,
 * Price, Sort), on desktop and phone. The tabs and the search stay; "Bulk edit" moves beside "Showing N of N"; the list is newest first.
 *   node scripts/patch-products-no-filters.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-products-no-filters";
const FILES = [
{
"path": "apps/supplier-portal/src/ProductBrowser.jsx",
"edits": [
{
"old": "  );\n  const row = { display: \"flex\", flexWrap: \"wrap\", gap: 10, alignItems: \"center\" };\n  const sep = { ...row, marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${C.line}` };\n\n  return (\n    <div data-testid=\"supplier-product-browser\">\n      {phone && (() => {      /* patch-supplier-phone-header-filters: one row: (own search) + Filter (with how many are on) + Sort */\n        const F = { zh: [\"筛选\", \"筛选商品\", \"显示\", \"个商品\", \"清除全部\"], en: [\"Filter\", \"Filter products\", \"Show\", \"products\", \"Clear all\"], tr: [\"Filtre\", \"Ürünleri filtrele\", \"Göster:\", \"ürün\", \"Tümünü temizle\"], ar: [\"تصفية\", \"تصفية المنتجات\", \"عرض\", \"منتج\", \"مسح الكل\"] }[lang] || null;",
"new": "  );\n  // patch-products-no-filters: the filter box (status, stock, category, part, car brand, price, sort) is not shown on any Products tab; the tabs and the search choose\n  const SHOW_FILTERS = false;\n  const row = { display: \"flex\", flexWrap: \"wrap\", gap: 10, alignItems: \"center\" };\n  const sep = { ...row, marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${C.line}` };\n\n  return (\n    <div data-testid=\"supplier-product-browser\">\n      {phone && (SHOW_FILTERS || query == null) && (() => {      /* patch-supplier-phone-header-filters: one row: (own search) + Filter (with how many are on) + Sort */\n        const F = { zh: [\"筛选\", \"筛选商品\", \"显示\", \"个商品\", \"清除全部\"], en: [\"Filter\", \"Filter products\", \"Show\", \"products\", \"Clear all\"], tr: [\"Filtre\", \"Ürünleri filtrele\", \"Göster:\", \"ürün\", \"Tümünü temizle\"], ar: [\"تصفية\", \"تصفية المنتجات\", \"عرض\", \"منتج\", \"مسح الكل\"] }[lang] || null;"
},
{
"old": "            )}\n            <button type=\"button\" data-testid=\"pb-filter-open\" onClick={() => setSheet(true)} aria-label={(F || [\"Filter\"])[0]}\n              style={{ ...font, flex: \"none\", display: \"inline-flex\", alignItems: \"center\", gap: 6, height: 40, padding: \"0 14px\", borderRadius: 10, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : \"#fff\", color: on ? \"#fff\" : C.ink, fontSize: 13.5, fontWeight: 800, cursor: \"pointer\" }}>\n              <SlidersHorizontal size={16} />{(F || [\"Filter\"])[0]}\n              {on > 0 && <b style={{ minWidth: 18, height: 18, borderRadius: 999, background: C.signal, color: C.navy, fontSize: 11, display: \"inline-grid\", placeItems: \"center\", padding: \"0 5px\", boxSizing: \"border-box\" }}>{on}</b>}\n            </button>\n            {query != null && (",
"new": "            )}\n            {SHOW_FILTERS && <button type=\"button\" data-testid=\"pb-filter-open\" onClick={() => setSheet(true)} aria-label={(F || [\"Filter\"])[0]}\n              style={{ ...font, flex: \"none\", display: \"inline-flex\", alignItems: \"center\", gap: 6, height: 40, padding: \"0 14px\", borderRadius: 10, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : \"#fff\", color: on ? \"#fff\" : C.ink, fontSize: 13.5, fontWeight: 800, cursor: \"pointer\" }}>\n              <SlidersHorizontal size={16} />{(F || [\"Filter\"])[0]}\n              {on > 0 && <b style={{ minWidth: 18, height: 18, borderRadius: 999, background: C.signal, color: C.navy, fontSize: 11, display: \"inline-grid\", placeItems: \"center\", padding: \"0 5px\", boxSizing: \"border-box\" }}>{on}</b>}\n            </button>}\n            {query != null && ("
},
{
"old": "      })()}\n      <div data-pb-filters={phone ? (sheet ? \"open\" : \"closed\") : undefined} style={{ background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 14, padding: \"12px 14px\", marginBottom: 14 }}>",
"new": "      })()}\n      {SHOW_FILTERS && (\n      <div data-pb-filters={phone ? (sheet ? \"open\" : \"closed\") : undefined} style={{ background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 14, padding: \"12px 14px\", marginBottom: 14 }}>"
},
{
"old": "      </div>\n      {belowFilters && <div data-testid=\"products-below-filters\" style={{ marginBottom: 12 }}>{belowFilters}</div>}      {/* patch-filters-first: the filter box is always the first box */}\n\n      <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 12, marginBottom: 10, fontSize: 12.5, fontWeight: 700, color: C.muted }}>\n        <span data-testid=\"products-showing\">{L.showing(shown.length, products.length)}</span>\n        {selectable && shown.length > 0 && (",
"new": "      </div>\n      )}\n      {!SHOW_FILTERS && query == null && !phone && (      /* patch-products-no-filters: a page without the header search keeps its own search box (a phone has it in its own bar) */\n        <div data-pb-search=\"\" style={{ ...row, marginBottom: 14 }}>\n          <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, height: 38, boxSizing: \"border-box\", border: `1px solid ${C.line}`, borderRadius: 10, padding: \"0 12px\", width: 360, maxWidth: \"100%\", background: \"#fff\" }}>\n            <Search size={14} color={C.muted} />\n            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: \"none\", outline: \"none\", background: \"none\", fontSize: 12.5, width: \"100%\" }} />\n          </span>\n        </div>\n      )}\n      {belowFilters && <div data-testid=\"products-below-filters\" style={{ marginBottom: 12 }}>{belowFilters}</div>}      {/* patch-filters-first: the filter box is always the first box */}\n\n      <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 12, marginBottom: 10, fontSize: 12.5, fontWeight: 700, color: C.muted }}>\n        <span data-testid=\"products-showing\">{L.showing(shown.length, products.length)}</span>\n        {!SHOW_FILTERS && bulkAction && <span data-testid=\"products-bulk-action\">{bulkAction}</span>}      {/* patch-products-no-filters: Bulk edit moves beside the count */}\n        {selectable && shown.length > 0 && ("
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
