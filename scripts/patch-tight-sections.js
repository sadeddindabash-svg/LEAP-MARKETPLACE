#!/usr/bin/env node
/* patch-tight-sections: buyer app product page: the big empty gap under "صور المنتج" (Product photos) and under "أحدث المنتجات" (Newest products).
 *   A list inside the page with no padding of its own adds the phone's status-bar height above itself; now it adds none.
 *   node scripts/patch-tight-sections.js --write
 */
const DONE = 'Then run flutter analyze in apps\\mobile, then commit and push.';
const M = "patch-tight-sections";
const FILES = [
{
"path": "apps/mobile/lib/widgets/product_photos_section.dart",
"edits": [
{
"old": "            shrinkWrap: true,\n            physics: const NeverScrollableScrollPhysics(),",
"new": "            shrinkWrap: true,\n            padding: EdgeInsets.zero,      // patch-tight-sections: without it the list adds the phone's status-bar height above (and the nav-bar height below) itself\n            physics: const NeverScrollableScrollPhysics(),"
}
]
},
{
"path": "apps/mobile/lib/widgets/lazy_product_grid.dart",
"edits": [
{
"old": "                shrinkWrap: true,\n                physics: const NeverScrollableScrollPhysics(),",
"new": "                shrinkWrap: true,\n                padding: EdgeInsets.zero,      // patch-tight-sections: without it the list adds the phone's status-bar height above (and the nav-bar height below) itself\n                physics: const NeverScrollableScrollPhysics(),"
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
