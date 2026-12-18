#!/usr/bin/env node
/* patch-stock-defaults: a new product starts at 100 pieces and warns at 10 pieces or fewer (was 0/1/10 pieces and 5).
 *   Server: no stock given = 100 (one product, bulk and Add from a file); migration 216 sets the database defaults (100 and 10).
 *   Supplier portal: the stock boxes start at 100 (Add product, the one-row add, bulk). Products already listed keep their own numbers.
 *   node scripts/patch-stock-defaults.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-stock-defaults";
const FILES = [
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "      [id, req.user.supplierId, nameZh, descriptionZh || null, category, part, derivedPosition, oemNumber,\n        price, supplierCurrency, stockQuantity || 0,\n        // a product whose part has a weight and size stores none of its own: it always uses the part's (migration 104)",
"new": "      [id, req.user.supplierId, nameZh, descriptionZh || null, category, part, derivedPosition, oemNumber,\n        price, supplierCurrency, stockQuantity === undefined || stockQuantity === null || stockQuantity === '' ? 100 : Number(stockQuantity) || 0,      // patch-stock-defaults: none given = 100\n        // a product whose part has a weight and size stores none of its own: it always uses the part's (migration 104)"
},
{
"old": "      if (noPrice) price = 0;      // patch-smart-import: a draft until the supplier adds the price\n      // patch-supplier-mass-ready: the row's stock, 1 to 100 as for one product (the portal sends the file's Stock column, else the number on the page); none: 1\n      const stockGiven = item.stockQuantity !== undefined && item.stockQuantity !== null && item.stockQuantity !== '';\n      const stock = stockGiven ? Number(item.stockQuantity) : 1;\n      if (!Number.isInteger(stock) || stock < 1 || stock > 100) {",
"new": "      if (noPrice) price = 0;      // patch-smart-import: a draft until the supplier adds the price\n      // patch-supplier-mass-ready: the row's stock, 1 to 100 as for one product (the portal sends the file's Stock column, else the number on the page); none: 100 (patch-stock-defaults)\n      const stockGiven = item.stockQuantity !== undefined && item.stockQuantity !== null && item.stockQuantity !== '';\n      const stock = stockGiven ? Number(item.stockQuantity) : 100;\n      if (!Number.isInteger(stock) || stock < 1 || stock > 100) {"
}
]
},
{
"path": "services/api/db/migrations/216_stock_defaults.sql",
"create": "-- patch-stock-defaults: a new product without a stock number gets 100 pieces, and warns at 10 pieces or fewer (was 5).\n-- Products already listed keep their own numbers.\nALTER TABLE products ALTER COLUMN stock_quantity SET DEFAULT 100;\nALTER TABLE products ALTER COLUMN low_stock_threshold SET DEFAULT 10;\n"
},
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "  const [price, setPrice] = useState(\"\");\n  const [stock, setStock] = useState(\"\");\n  const stockN = Number(stock);      // patch-stock-video-progress: stock 1 to 100",
"new": "  const [price, setPrice] = useState(\"\");\n  const [stock, setStock] = useState(\"100\");      // patch-stock-defaults: 100 pieces unless the supplier changes it\n  const stockN = Number(stock);      // patch-stock-video-progress: stock 1 to 100"
},
{
"old": "  const [step, setStep] = useState('setup'); // 'setup' | 'preview' | 'results'\n  const [stockEach, setStockEach] = useState(10);      // patch-supplier-mass-ready: the stock of every row that has none in the file (1 to 100)\n  const [error, setError] = useState(null);",
"new": "  const [step, setStep] = useState('setup'); // 'setup' | 'preview' | 'results'\n  const [stockEach, setStockEach] = useState(100);      // patch-stock-defaults: was 10      // patch-supplier-mass-ready: the stock of every row that has none in the file (1 to 100)\n  const [error, setError] = useState(null);"
}
]
},
{
"path": "apps/supplier-portal/src/OneRowAdd.jsx",
"edits": [
{
"old": "import React, { useEffect, useMemo, useRef, useState } from \"react\";",
"new": "// patch-stock-defaults: a new product starts at 100 pieces\nimport React, { useEffect, useMemo, useRef, useState } from \"react\";"
},
{
"old": "  const both = (zh, en) => (lang === \"zh\" && zh && zh !== en ? `${zh} / ${en}` : en);\n  const [f, setF] = useState({ oe: \"\", name: \"\", price: \"\", stock: 10, brandId: \"\", modelId: \"\", from: \"\", to: \"\", category: \"\", part: \"\", position: \"\" });\n  const [brands, setBrands] = useState([]);",
"new": "  const both = (zh, en) => (lang === \"zh\" && zh && zh !== en ? `${zh} / ${en}` : en);\n  const [f, setF] = useState({ oe: \"\", name: \"\", price: \"\", stock: 100, brandId: \"\", modelId: \"\", from: \"\", to: \"\", category: \"\", part: \"\", position: \"\" });\n  const [brands, setBrands] = useState([]);"
},
{
"old": "      setImages([]); setVideo(null); setPartGuess(false);\n      setF((x) => (again ? { ...x, oe: \"\", name: \"\", price: \"\", part: \"\", position: \"\" } : { oe: \"\", name: \"\", price: \"\", stock: 10, brandId: \"\", modelId: \"\", from: \"\", to: \"\", category: \"\", part: \"\", position: \"\" }));\n    } catch (err) { failed(err); } finally { setBusy(false); }",
"new": "      setImages([]); setVideo(null); setPartGuess(false);\n      setF((x) => (again ? { ...x, oe: \"\", name: \"\", price: \"\", part: \"\", position: \"\" } : { oe: \"\", name: \"\", price: \"\", stock: 100, brandId: \"\", modelId: \"\", from: \"\", to: \"\", category: \"\", part: \"\", position: \"\" }));\n    } catch (err) { failed(err); } finally { setBusy(false); }"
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
