#!/usr/bin/env node
/* patch-big-import-files: "Add from a file" reads files up to 200 MB (was 40 MB), e.g. Excel catalogues full of big photos.
 *   Server: the upload is saved to a temporary file on disk (not kept in memory) and always deleted after reading; a file over 40 MB
 *   is read alone (tested: a 144 MB Excel with 51 photos used about 1.1 GB of memory and took about 20 s); a file over 200 MB gets a
 *   clear message instead of "Network error".
 *   Supplier portal: a file over 200 MB is refused straight away, before the upload, with the Compress Pictures tip.
 *   node scripts/patch-big-import-files.js --write
 */
const DONE = 'Then push and deploy (no app build needed).';
const M = "patch-big-import-files";
const FILES = [
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "// product (the portal saves with bulk-import, fromFile). At most 40 MB, and two files read at the same time across all suppliers.\nconst smartUpload = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 1 }, defParamCharset: 'utf8' });\nlet smartReading = 0;\nrouter.post('/me/products/import-file', requireAuth, requireRole('supplier'), (req, res, next) => smartUpload.single('file')(req, res, async (upErr) => {\n  if (upErr) return res.status(400).json({ error: upErr.code === 'LIMIT_FILE_SIZE' ? 'This file is larger than 40 MB: split it, or save the photos smaller.' : upErr.message });\n  if (!req.file) return res.status(400).json({ error: 'Choose a file' });\n  if (smartReading >= 2) return res.status(503).json({ error: 'Leap is reading other files right now. Please try again in a minute.', code: 'busy' });\n  smartReading += 1;\n  try {\n    res.json(await require('../smartImport/service').readSupplierFile(db, req.user.supplierId, { name: String(req.file.originalname || 'file').slice(0, 200), data: req.file.buffer }));\n  } catch (err) {\n    next(err);\n  } finally {\n    smartReading -= 1;\n  }",
"new": "// product (the portal saves with bulk-import, fromFile). At most 40 MB, and two files read at the same time across all suppliers.\n// patch-big-import-files: files up to 200 MB (catalogues full of big photos). The upload goes to a temporary file on disk (not memory);\n// a file over 40 MB is read alone (about 1 GB of memory for a 144 MB file, tested), and the temporary file is always deleted.\nconst SMART_MAX_MB = 200;\nconst SMART_BIG_MB = 40;\nconst smartTmp = require('path').join(require('os').tmpdir(), 'leap-import');\nconst smartUpload = require('multer')({\n  storage: require('multer').diskStorage({\n    destination: (req, file, cb) => require('fs').mkdir(smartTmp, { recursive: true }, (err) => cb(err, smartTmp)),\n    filename: (req, file, cb) => cb(null, `${Date.now()}-${require('crypto').randomBytes(6).toString('hex')}`),\n  }),\n  limits: { fileSize: SMART_MAX_MB * 1024 * 1024, files: 1 }, defParamCharset: 'utf8',\n});\nlet smartReading = 0;\nlet smartBigReading = false;\nrouter.post('/me/products/import-file', requireAuth, requireRole('supplier'), (req, res, next) => smartUpload.single('file')(req, res, async (upErr) => {\n  const tmpPath = req.file && req.file.path;\n  const dropTmp = () => { if (tmpPath) require('fs').unlink(tmpPath, () => {}); };\n  if (upErr) { dropTmp(); return res.status(400).json({ error: upErr.code === 'LIMIT_FILE_SIZE' ? `This file is larger than ${SMART_MAX_MB} MB: split it, or compress its pictures in Excel (Picture Format → Compress Pictures).` : upErr.message, code: upErr.code === 'LIMIT_FILE_SIZE' ? 'too_big' : undefined }); }\n  if (!req.file) return res.status(400).json({ error: 'Choose a file' });\n  const big = req.file.size > SMART_BIG_MB * 1024 * 1024;\n  if (smartReading >= 2 || (big && (smartBigReading || smartReading >= 1))) {\n    dropTmp();\n    return res.status(503).json({ error: 'Leap is reading other files right now. Please try again in a minute.', code: 'busy' });\n  }\n  smartReading += 1;\n  if (big) smartBigReading = true;\n  try {\n    const data = await require('fs').promises.readFile(tmpPath);\n    res.json(await require('../smartImport/service').readSupplierFile(db, req.user.supplierId, { name: String(req.file.originalname || 'file').slice(0, 200), data }));\n  } catch (err) {\n    next(err);\n  } finally {\n    smartReading -= 1;\n    if (big) smartBigReading = false;\n    dropTmp();\n  }"
}
]
},
{
"path": "apps/supplier-portal/src/SmartImport.jsx",
"edits": [
{
"old": "\nexport default function SmartImport({ onSaved, onSessionExpired }) {",
"new": "\nconst IMPORT_MAX_MB = 200;      // patch-big-import-files: the same limit as the server\n\nexport default function SmartImport({ onSaved, onSessionExpired }) {"
},
{
"old": "    for (const [i, f] of chosen.entries()) {      // one file at a time: the big PDFs take a while\n      const mb = Math.max(0.3, (f.size || 0) / 1048576);",
"new": "    for (const [i, f] of chosen.entries()) {      // one file at a time: the big PDFs take a while\n      if ((f.size || 0) > IMPORT_MAX_MB * 1048576) {      // patch-big-import-files: say so straight away, before a long upload\n        const mbText = Math.round(f.size / 1048576);\n        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'error', error: `This file is ${mbText} MB; the most Leap can read is ${IMPORT_MAX_MB} MB. Split it into smaller files, or make the pictures smaller in Excel: click a picture → Picture Format → Compress Pictures → untick \"Apply only to this picture\" → choose 150 ppi → OK, then save.` } : x)));\n        continue;\n      }\n      const mb = Math.max(0.3, (f.size || 0) / 1048576);"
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
