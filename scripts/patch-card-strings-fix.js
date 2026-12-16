#!/usr/bin/env node
/* patch-card-strings-fix: the buyer app did not build ("The key status_to_pay conflicts with another existing key"): the card payment
 *   patch added the text "To pay" that the app already had. The second copy is removed. Changes apps/mobile/lib/core/app_strings.dart only.
 *   node scripts/patch-card-strings-fix.js            dry run
 *   node scripts/patch-card-strings-fix.js --write    applies it
 */
const DONE = 'Then build the app again (same command), and install it only if the build ends with "Built".';
const M = "patch-card-strings-fix";
const FILES = [
{
"path": "apps/mobile/lib/core/app_strings.dart",
"edits": [
{
"old": "    'place_order': {'en': 'Place order', 'ar': 'إتمام الطلب'},\n    // patch-card-payment-screens: card payment through Amazon Payment Services\n    'status_to_pay': {'en': 'To pay', 'ar': 'بانتظار الدفع'},\n    'place_order_and_pay': {'en': 'Place order and pay', 'ar': 'إتمام الطلب والدفع'},",
"new": "    'place_order': {'en': 'Place order', 'ar': 'إتمام الطلب'},\n    // patch-card-payment-screens: card payment through Amazon Payment Services (patch-card-strings-fix: 'status_to_pay' is already further down)\n    'place_order_and_pay': {'en': 'Place order and pay', 'ar': 'إتمام الطلب والدفع'},"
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
