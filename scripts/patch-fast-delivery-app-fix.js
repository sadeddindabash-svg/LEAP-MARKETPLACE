#!/usr/bin/env node
/* patch-fast-delivery-app-fix: buyer app product page: "Undefined name 'shownPrice'" in the small top bar (_ProductSliverBar) -- that bar keeps
 *   the base price; and two unneeded '!' removed. Found by flutter analyze after patch-fast-delivery-screens.
 *   node scripts/patch-fast-delivery-app-fix.js --write
 */
const DONE = 'Then run flutter analyze in apps\\mobile, commit and push.';
const M = "patch-fast-delivery-app-fix";
const FILES = [
{
"path": "apps/mobile/lib/features/catalog/product_screen.dart",
"edits": [
{
"old": "    final fastActive = fast != null && fastOn;\n    final shownPrice = product.price + (fastActive ? fast!.extraUsd : 0);\n    String shownDate(bool isAr) => fastActive ? Product.dateLabelFor(fast!.days, fast.range, isAr) : product.deliveryDateLabel(isAr);\n    final discountPercent = hasDiscount ? (((product.originalPrice! - product.price) / product.originalPrice!) * 100).round() : 0;",
"new": "    final fastActive = fast != null && fastOn;\n    final shownPrice = product.price + (fastActive ? fast.extraUsd : 0);      // patch-fast-delivery-app-fix: no '!' (Dart knows it is set)\n    String shownDate(bool isAr) => fastActive ? Product.dateLabelFor(fast.days, fast.range, isAr) : product.deliveryDateLabel(isAr);\n    final discountPercent = hasDiscount ? (((product.originalPrice! - product.price) / product.originalPrice!) * 100).round() : 0;"
},
{
"old": "                                        Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),\n                                        Text(formatPrice(context, shownPrice), maxLines: 1, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFFF2CA50))),\n                                      ],",
"new": "                                        Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),\n                                        Text(formatPrice(context, product.price), maxLines: 1, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFFF2CA50))),      // patch-fast-delivery-app-fix: the small bar keeps the base price (shownPrice is only on the page)\n                                      ],"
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
