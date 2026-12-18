#!/usr/bin/env node
/* patch-fit-names-fix: the cars a part fits lost their brand-Arabic and MODEL names (an SQL comment in patch-garage-optional-year cut the line).
 * The website showed "BAIC 2020–2022" without "EU5", and the app showed "Universal: fits all vehicles". This puts the names back.
 *   node scripts/patch-fit-names-fix.js --write
 */
const DONE = 'Then push and deploy (no app build needed).';
const M = "patch-fit-names-fix";
const FILES = [
{
"path": "services/api/src/modules/orderVehicles/productCars.js",
"edits": [
{
"old": "\nasync function readFitment(q, productIds) {\n  const { rows } = await q.query(\n    `SELECT pfe.id AS entry_id, pfe.product_id, pfe.generation_id, pfe.year, m.id AS model_id, b.name AS brand,      -- patch-garage-optional-year: + the model b.name_ar AS brand_ar, b.name_zh AS brand_zh, m.name AS model, m.name_ar AS model_ar, m.name_zh AS model_zh,\n            g.name AS generation_name, g.year_start AS generation_start, g.year_end AS generation_end, (SELECT COUNT(*)::int FROM vehicle_versions vv WHERE vv.generation_id = pfe.generation_id) AS version_count,",
"new": "\n// patch-fit-names-fix: the brand and model names of a part's cars (an SQL comment had cut them off; patch-garage-optional-year adds m.id AS model_id)\nasync function readFitment(q, productIds) {\n  const { rows } = await q.query(\n    `SELECT pfe.id AS entry_id, pfe.product_id, pfe.generation_id, pfe.year, m.id AS model_id, b.name AS brand, b.name_ar AS brand_ar, b.name_zh AS brand_zh, m.name AS model, m.name_ar AS model_ar, m.name_zh AS model_zh,\n            g.name AS generation_name, g.year_start AS generation_start, g.year_end AS generation_end, (SELECT COUNT(*)::int FROM vehicle_versions vv WHERE vv.generation_id = pfe.generation_id) AS version_count,"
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
