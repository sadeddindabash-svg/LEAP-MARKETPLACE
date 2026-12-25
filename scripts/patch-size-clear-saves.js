#!/usr/bin/env node
/* patch-size-clear-saves (API): on the admin product page, saving with all four size boxes empty ("Empty all four", or after a new part
 *   class) now really takes off the product's own weight and size, so it uses its part class's numbers. Before, the server kept the old
 *   numbers for empty boxes, so they came back when the product was opened again. A save that does not send the sizes keeps them.
 *   Needs patch-product-side-boxes first.   node scripts/patch-size-clear-saves.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-size-clear-saves";
const FILES = [
{
"path": "services/api/src/modules/catalog/routes.js",
"edits": [
{
"old": "    if (rows.length > 0 && (videoUrl === '' || videoUrl === null)) await client.query('UPDATE products SET video_url = NULL WHERE id = $1', [req.params.id]);\n    if (rows.length > 0 && typeof videoMuted === 'boolean') await client.query('UPDATE products SET video_muted = $1 WHERE id = $2', [videoMuted, req.params.id]);      // patch-buyer-video-muted      // patch-admin-product-video",
"new": "    if (rows.length > 0 && (videoUrl === '' || videoUrl === null)) await client.query('UPDATE products SET video_url = NULL WHERE id = $1', [req.params.id]);\n    // patch-size-clear-saves: all four sizes sent empty (null) = this product has no size of its own any more, it uses its part class's size.\n    // The COALESCE above keeps the old value for an empty field (meant for a field that was not sent), so \"Empty all four\" never reached the database.\n    const sentEmpty = (k) => Object.prototype.hasOwnProperty.call(req.body || {}, k) && req.body[k] === null;\n    if (rows.length > 0 && ['weightKg', 'lengthCm', 'widthCm', 'heightCm'].every(sentEmpty)) {\n      await client.query('UPDATE products SET weight_kg = NULL, length_cm = NULL, width_cm = NULL, height_cm = NULL WHERE id = $1', [req.params.id]);\n    }\n    if (rows.length > 0 && typeof videoMuted === 'boolean') await client.query('UPDATE products SET video_muted = $1 WHERE id = $2', [videoMuted, req.params.id]);      // patch-buyer-video-muted      // patch-admin-product-video"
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
