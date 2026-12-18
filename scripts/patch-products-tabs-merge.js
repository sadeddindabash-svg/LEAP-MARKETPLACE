#!/usr/bin/env node
/* patch-products-tabs-merge: supplier portal Products: "Bulk edit" is part of "All" (tick products, then Change prices / Delete);
 * the "Bulk edit", "Price & stock file" and "Photos to improve" tabs are removed (6 tabs instead of 9).
 *   node scripts/patch-products-tabs-merge.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-products-tabs-merge";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "  useEffect(() => {\n    if (tab !== \"bulkEdit\") return undefined;\n    let live = true;",
"new": "  useEffect(() => {\n    if (tab !== \"bulkEdit\" && tab !== \"all\") return undefined;      // patch-products-tabs-merge: Bulk edit is part of All\n    let live = true;"
},
{
"old": "    { id: \"export\", label: t.products.export },      // patch-products-select-tabs: the ticked products are shared by Export and Bulk edit\n    { id: \"bulkEdit\", label: t.products.bulkPriceUpdate },      // patch-tab-names-brand-logos: no count in the tab name (the count shows on the buttons)\n    { id: \"priceStock\", label: sayTab(\"价格库存文件\", \"Price & stock file\", \"Fiyat ve stok dosyası\", \"ملف السعر والمخزون\") },      // patch-supplier-bulk-cars\n    { id: \"photos\", label: sayTab(\"待改进照片\", \"Photos to improve\", \"Fotoğrafları iyileştir\", \"صور للتحسين\") + (photoCount > 0 ? ` (${photoCount})` : \"\") },      // patch-product-photos\n  ];",
"new": "    { id: \"export\", label: t.products.export },      // patch-products-select-tabs: the ticked products are shared by Export and Bulk edit\n    // patch-products-tabs-merge: \"Bulk edit\" is now part of \"All\" (tick products there); \"Price & stock file\" and \"Photos to improve\" are removed\n  ];"
},
{
"old": "            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)}\n            selectable={tab === \"bulkEdit\"}      /* patch-products-select-tabs: cards are ticked only in Bulk edit (and Export) */\n            belowFilters={successMessage ? <div data-testid=\"products-success\" style={{ padding: \"10px 14px\", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>{successMessage}</div> : null}      /* patch-filters-first */\n            bulkAction={tab === \"bulkEdit\" ? (\n              <span data-testid=\"products-bulk-edit\" style={{ display: \"inline-flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\", padding: \"5px 5px 5px 14px\", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, fontFamily: tx(lang, \"'Noto Sans SC', sans-serif\", \"'Inter', sans-serif\") }}>",
"new": "            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)}\n            selectable={tab === \"bulkEdit\" || tab === \"all\"}      /* patch-products-tabs-merge: All ticks cards and has Bulk edit's buttons (Export ticks its own) */\n            belowFilters={successMessage ? <div data-testid=\"products-success\" style={{ padding: \"10px 14px\", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>{successMessage}</div> : null}      /* patch-filters-first */\n            bulkAction={tab === \"bulkEdit\" || tab === \"all\" ? (\n              <span data-testid=\"products-bulk-edit\" style={{ display: \"inline-flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\", padding: \"5px 5px 5px 14px\", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, fontFamily: tx(lang, \"'Noto Sans SC', sans-serif\", \"'Inter', sans-serif\") }}>"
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
