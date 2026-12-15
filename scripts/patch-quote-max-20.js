#!/usr/bin/env node
/* patch-quote-max-20: a quotation holds up to 20 different parts (was 50). Each part can still have any quantity.
 *   More than 20: refused with "A quotation can hold up to 20 different parts. You have 23: remove 3." (Arabic when the quotation is in Arabic).
 *   Quotations already made are not changed. Only services/api/src/modules/quotations/service.js changes: push and deploy (no build).
 *   node scripts/patch-quote-max-20.js            dry run
 *   node scripts/patch-quote-max-20.js --write    applies it
 */
const DONE = 'Then push and deploy (no portal build needed).';
const M = "patch-quote-max-20";
const FILES = [
{
"path": "services/api/src/modules/quotations/service.js",
"edits": [
{
"old": "const DEFAULT_VALIDITY_DAYS = 7;\nconst MAX_ITEMS = 50;\nconst PARTY_TYPES = ['insurance', 'repair_shop', 'other_party', 'employer', 'other'];",
"new": "const DEFAULT_VALIDITY_DAYS = 7;\nconst MAX_ITEMS = 20;      // patch-quote-max-20: up to 20 different parts (any quantity of each), was 50\nconst PARTY_TYPES = ['insurance', 'repair_shop', 'other_party', 'employer', 'other'];"
},
{
"old": "  if (qty.size === 0) throw fail(400, 'Choose at least one part.', 'quote_items');\n  if (qty.size > MAX_ITEMS) throw fail(400, `A quotation can hold up to ${MAX_ITEMS} parts.`, 'quote_items');\n  const partyType = PARTY_TYPES.includes(input.partyType) ? input.partyType : null;",
"new": "  if (qty.size === 0) throw fail(400, 'Choose at least one part.', 'quote_items');\n  if (qty.size > MAX_ITEMS) {      // patch-quote-max-20: its own code, so the website and the app show this text (not \"choose at least one part\")\n    throw fail(400, input.lang === 'ar' ? `يمكن أن يضم عرض السعر حتى ${MAX_ITEMS} قطعة مختلفة. لديك ${qty.size}: احذف ${qty.size - MAX_ITEMS}.`\n      : `A quotation can hold up to ${MAX_ITEMS} different parts. You have ${qty.size}: remove ${qty.size - MAX_ITEMS}.`, 'quote_too_many');\n  }\n  const partyType = PARTY_TYPES.includes(input.partyType) ? input.partyType : null;"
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
