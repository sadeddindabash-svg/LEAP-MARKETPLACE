#!/usr/bin/env node
/* patch-bulk-no-sample-row: the bulk template's example product no longer appears in the upload. Apply AFTER patch-bulk-same-oe-names.
 *   - The template's Products sheet has no example row any more (it sat below the empty rows, was never deleted and was read in with
 *     every upload, with a car Leap does not have: "None of these years is in Leap's car list: CS15 2023…"). The example is on the Help sheet.
 *   - Templates downloaded before: the old example row (34116792217 · Front brake disc 300mm / 前刹车盘 300mm) is skipped quietly.
 *   Only apps/supplier-portal/src/App.jsx changes. No server change.
 *   node scripts/patch-bulk-no-sample-row.js            dry run
 *   node scripts/patch-bulk-no-sample-row.js --write    applies it
 */
const DONE = 'Then build the supplier portal, push and deploy.';
const M = "patch-bulk-no-sample-row";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "  }\n  const b0 = brands[0]; const k0 = cats[0];\n  const sample = sheet.addRow(['34116792217', cur === 'CNY' ? '前刹车盘 300mm' : 'Front brake disc 300mm', 200, 10,\n    b0 ? both(b0.nameZh, b0.name) : '', b0 && b0.models[0] ? both(b0.models[0].nameZh, b0.models[0].name) : '', years[3] || '', years[1] || '',\n    k0 ? both(k0.nameZh, k0.nameEn) : '', k0 && k0.parts[0] ? both(k0.parts[0].nameZh, k0.parts[0].nameEn) : '', positions[0] || '']);\n  sample.eachCell((cell) => { cell.alignment = centre; });\n  sample.height = 78.6;\n\n  [\n    ['下拉列表 / Lists'],",
"new": "  }\n  // patch-bulk-no-sample-row: no example product in the product sheet any more (it sat below the empty rows, was never deleted and was read\n  // in with every upload, with a car Leap does not have). The example is on the Help sheet instead.\n\n  [\n    ['示例 / Example'],\n    ['一行 = 一个商品，例如：34116792217 · 前刹车盘 300mm · 200 · 库存 10 · 品牌、车型、年份、分类、部件从下拉列表选择。', 'One row = one product, for example: 34116792217 · Front brake disc 300mm · 200 · stock 10 · Brand, Model, years, Category and Part picked from the lists.'],\n    [''],\n    ['下拉列表 / Lists'],"
},
{
"old": "  ].forEach((line) => help.addRow(line));\n  help.getRow(1).font = { bold: true }; help.getRow(7).font = { bold: true };\n  help.columns = [{ width: 80 }, { width: 90 }];",
"new": "  ].forEach((line) => help.addRow(line));\n  help.getRow(1).font = { bold: true }; help.getRow(4).font = { bold: true }; help.getRow(10).font = { bold: true };      // patch-bulk-no-sample-row: + Example\n  help.columns = [{ width: 80 }, { width: 90 }];"
},
{
"old": "    if (!oemNumber && !itemName) return; // a genuinely blank row, not a real item\n    items.push({",
"new": "    if (!oemNumber && !itemName) return; // a genuinely blank row, not a real item\n    // patch-bulk-no-sample-row: the example row of templates downloaded before this change is not a product: skipped quietly\n    if (String(oemNumber ?? '').trim() === '34116792217' && ['front brake disc 300mm', '前刹车盘 300mm'].includes(String(itemName ?? '').trim().toLowerCase())) return;\n    items.push({"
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
