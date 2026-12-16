#!/usr/bin/env node
/* patch-remove-bulk-tab: Products tabs (confirmed with the person via mockup).
 *   "Add bulk products" is removed: suppliers add many products with "Add from a file", which reads any file (Leap's old template too).
 *   Every Products tab is shown in one row, no "More".
 *   Needs patch-smart-import first.
 *   node scripts/patch-remove-bulk-tab.js            dry run
 *   node scripts/patch-remove-bulk-tab.js --write    applies it
 */
const DONE = 'Then build the supplier portal, push and deploy.';
const M = "patch-remove-bulk-tab";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "  useEffect(() => { if (tab !== \"add\") setAddDetailed(false); }, [tab]);\n  const mode = [\"add\", \"bulk\", \"drafts\", \"fromFile\"].includes(tab) ? tab : \"list\";      // patch-smart-import: + fromFile\n  const [products, setProducts] = useState([]);",
"new": "  useEffect(() => { if (tab !== \"add\") setAddDetailed(false); }, [tab]);\n  const mode = [\"add\", \"drafts\", \"fromFile\"].includes(tab) ? tab : \"list\";      // patch-smart-import: + fromFile; patch-remove-bulk-tab: no \"bulk\"\n  const [products, setProducts] = useState([]);"
},
{
"old": "    { id: \"add\", label: sayTab(\"添加单个商品\", \"Add single product\", \"Tek ürün ekle\", \"إضافة منتج واحد\") },\n    { id: \"bulk\", label: sayTab(\"批量添加商品\", \"Add bulk products\", \"Toplu ürün ekle\", \"إضافة منتجات بالجملة\") },\n    { id: \"fromFile\", label: sayTab(\"从文件添加\", \"Add from a file\", \"Dosyadan ekle\", \"من ملف\") },      // patch-smart-import",
"new": "    { id: \"add\", label: sayTab(\"添加单个商品\", \"Add single product\", \"Tek ürün ekle\", \"إضافة منتج واحد\") },\n    // patch-remove-bulk-tab: \"Add bulk products\" removed; \"Add from a file\" reads any file, Leap's old template too\n    { id: \"fromFile\", label: sayTab(\"从文件添加\", \"Add from a file\", \"Dosyadan ekle\", \"من ملف\") },      // patch-smart-import"
},
{
"old": "  ];\n  const header = <TopBar title={t.products.title} subtitle={ready ? t.products.subtitle(products.length) : \"…\"} tabs={{ label: t.products.title, tabs: productTabs, activeId: tab, onSelect: setTab, maxVisible: 7 }}\n    tabsAside={null} />;      // patch-supplier-info-tips: no \"Search by name or OEM number\" box (the search at the top finds products)",
"new": "  ];\n  const header = <TopBar title={t.products.title} subtitle={ready ? t.products.subtitle(products.length) : \"…\"} tabs={{ label: t.products.title, tabs: productTabs, activeId: tab, onSelect: setTab, maxVisible: productTabs.length }}      // patch-remove-bulk-tab: every tab shown, no \"More\"\n    tabsAside={null} />;      // patch-supplier-info-tips: no \"Search by name or OEM number\" box (the search at the top finds products)"
},
{
"old": "  if (tab === \"priceStock\") return <div>{header}<div style={{ padding: 24 }}><PriceStockPanel products={products} onDone={load} /></div></div>;      // patch-supplier-bulk-cars\n  if (mode === \"bulk\") return <div>{header}<div style={{ padding: 24 }}><BulkUploadPanel onCancel={() => setTab(\"all\")} onImported={load} /></div></div>;\n  if (mode === \"fromFile\") return <div>{header}<div style={{ padding: 24 }}><SmartImport onSaved={load} /></div></div>;      // patch-smart-import",
"new": "  if (tab === \"priceStock\") return <div>{header}<div style={{ padding: 24 }}><PriceStockPanel products={products} onDone={load} /></div></div>;      // patch-supplier-bulk-cars\n  if (mode === \"fromFile\") return <div>{header}<div style={{ padding: 24 }}><SmartImport onSaved={load} /></div></div>;      // patch-smart-import"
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
