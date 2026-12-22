#!/usr/bin/env node
/* patch-mark-new-photos (API): a photo just added to a product went live WITHOUT the Leap mark (the list of product photos refreshed only
 *   every 2 minutes, and the clean copy was sent with a year-long cache, so Cloudflare kept it). Now a photo not in the list is looked up in
 *   the database at once, and a photo file under a day old that is not on a product yet is sent with a 2-minute cache only.
 *   After deploying: purge Cloudflare's cache and the website's photo cache once (the clean copies already kept).
 *   node scripts/patch-mark-new-photos.js --write
 */
const DONE = 'Then commit, push and deploy (no migration); then clear the caches once.';
const M = "patch-mark-new-photos";
const FILES = [
{
"path": "services/api/src/modules/uploads/mark.js",
"edits": [
{
"old": "  if (!productFiles.at && productFiles.loading) await productFiles.loading;\n  return productFiles.set.has(rel);\n}",
"new": "  if (!productFiles.at && productFiles.loading) await productFiles.loading;\n  if (productFiles.set.has(rel)) return true;\n  return askedNow(rel);      // patch-mark-new-photos: a photo added in the last 2 minutes is not in the list yet: ask the database\n}\n// patch-mark-new-photos: a photo just added to a product was sent WITHOUT the mark until the list above refreshed (up to 2 minutes), with the\n// year-long cache, so Cloudflare kept that clean copy for buyers. Now a file not in the list is looked up at once (a \"no\" is remembered 20 s).\nconst notProduct = new Map();      // rel -> when the database said \"not a product photo\"\nasync function askedNow(rel) {\n  const t = notProduct.get(rel);\n  if (t && Date.now() - t < 20 * 1000) return false;\n  try {\n    const { rows } = await db.query(\n      `SELECT p.supplier_id FROM product_images i LEFT JOIN products p ON p.id = i.product_id\n       WHERE i.url = $1 OR right(i.url, length($1)) = $1 LIMIT 1`, [`/uploads${rel}`]);\n    if (rows.length) {\n      productFiles.set.add(rel);\n      if (rows[0].supplier_id && !productFiles.owner.has(rel)) productFiles.owner.set(rel, String(rows[0].supplier_id));\n      notProduct.delete(rel);\n      return true;\n    }\n  } catch { return false; }\n  if (notProduct.size > 5000) notProduct.clear();\n  notProduct.set(rel, Date.now());\n  return false;\n}\n/** patch-mark-new-photos: a photo file under a day old that is not a product photo YET (being added in a portal, not saved): sent with a\n *  2-minute cache instead of a year, so once it becomes a product photo the marked one reaches buyers (and Cloudflare) at once. */\nfunction shortCacheIfNew(src, res) {\n  try {\n    if (Date.now() - fs.statSync(src).mtimeMs > 24 * 3600 * 1000) return;\n    const wh = res.writeHead;\n    res.writeHead = function writeHead(...a) { if (!/private/.test(String(res.getHeader('Cache-Control') || ''))) res.setHeader('Cache-Control', 'public, max-age=120'); return wh.apply(this, a); };\n  } catch { /* no file: as before */ }\n}"
},
{
"old": "    if (require('./thumbs').staffAsking(req)) return next();\n    if (!(await isProductPhoto(rel))) return next();\n    const src = path.join(UPLOAD_DIR, rel);",
"new": "    if (require('./thumbs').staffAsking(req)) return next();\n    if (!(await isProductPhoto(rel))) { if (rel.startsWith('/') && !rel.includes('..')) shortCacheIfNew(path.join(UPLOAD_DIR, rel), res); return next(); }      // patch-mark-new-photos\n    const src = path.join(UPLOAD_DIR, rel);"
},
{
"old": "\nconst _forTests = { reset() { cache = { at: 0, value: null }; productFiles = { at: 0, set: new Set(), owner: new Map(), loading: null }; OVERLAYS.clear(); } };\nmodule.exports = { marked, router, getMark, saveMark, newFeedKey, makePass, passOk, makeSupplierPass, supplierPassOk, feedCode, codeOk, drawMarked, MarkError, _forTests };",
"new": "\nconst _forTests = { reset() { cache = { at: 0, value: null }; productFiles = { at: 0, set: new Set(), owner: new Map(), loading: null }; notProduct.clear(); OVERLAYS.clear(); } };\nmodule.exports = { marked, router, getMark, saveMark, newFeedKey, makePass, passOk, makeSupplierPass, supplierPassOk, feedCode, codeOk, drawMarked, MarkError, _forTests };"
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
