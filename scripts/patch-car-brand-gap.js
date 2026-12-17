#!/usr/bin/env node
/* patch-car-brand-gap: "Add from a file" now finds a car written as brand + short model ("BAIC EU5", "JETOUR X70", "HAVAL H6").
 *   The brand and model were joined without a space before matching, so a short model name looked like part of a longer word and was refused.
 *   Now the model is looked for with and without the brand's name. Tested: LEP.xlsx 83 of 83 (BAIC EU5); the 13 earlier example files unchanged.
 *   node scripts/patch-car-brand-gap.js            dry run
 *   node scripts/patch-car-brand-gap.js --write    applies it
 */
const DONE = 'Then push and deploy.';
const M = "patch-car-brand-gap";
const FILES = [
{
"path": "services/api/src/modules/smartImport/cars.js",
"edits": [
{
"old": "  const ctext = compact(text.replace(/(?<!\\d)\\d\\.\\d\\s*[TL]?(?![a-z])/gi, ' ').replace(/(?<!\\d)(\\d{2}|\\d{4})\\s*款/g, ' ').replace(/\\((?:19|20)\\d{2}[^)]*\\)/g, ' ').replace(/(?<!\\d)(?:19|20)\\d{2}(?:\\s*[-~+]\\s*(?:(?:19|20)\\d{2})?)?(?!\\d)/g, ' '));\n  const pick = (cands) => {\n    const hits = []; let rest = ctext;\n    const flat = cands.flatMap((m) => m.aliases.map((a) => ({ a, m }))).sort((x, y) => y.a.length - x.a.length);",
"new": "  const ctext = compact(text.replace(/(?<!\\d)\\d\\.\\d\\s*[TL]?(?![a-z])/gi, ' ').replace(/(?<!\\d)(\\d{2}|\\d{4})\\s*款/g, ' ').replace(/\\((?:19|20)\\d{2}[^)]*\\)/g, ' ').replace(/(?<!\\d)(?:19|20)\\d{2}(?:\\s*[-~+]\\s*(?:(?:19|20)\\d{2})?)?(?!\\d)/g, ' '));\n  // patch-car-brand-gap: the brand's own name is taken out of the text first. Written together (\"BAIC EU5\" -> \"baiceu5\"), the brand's\n  // last letter stood right before a short model name, and the check against \"l7 inside xl7x\" then refused EU5, X70, H6, U5...\n  let base = ctext;\n  for (const bk of list.brandKeys.filter((x) => brands.some((b) => b.id === x.brand.id))) {\n    for (const k of [...bk.keys].sort((x, y) => y.length - x.length)) { if (k.length >= 2) base = base.split(k).join('|'.repeat(k.length)); }\n  }\n  const pick = (cands) => {\n    const first = pickIn(cands, ctext);      // as written (\"Haval Jolion\" is the model's own name)\n    const more = pickIn(cands, base).filter((m) => !first.some((f) => f.model.id === m.model.id));      // and without the brand (\"BAIC EU5\")\n    return [...first, ...more];\n  };\n  const pickIn = (cands, from) => {\n    const hits = []; let rest = from;\n    const flat = cands.flatMap((m) => m.aliases.map((a) => ({ a, m }))).sort((x, y) => y.a.length - x.a.length);"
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
