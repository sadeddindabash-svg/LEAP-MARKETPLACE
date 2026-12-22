#!/usr/bin/env node
/* patch-photo-cap-1000 (API): buyers get photos of at most 1,000 px (was 1,200): the size of Leap's finished photos, and above Google
 *   Shopping's 500 px minimum. Needs patch-photo-public-cap. Push and deploy, then purge Cloudflare's cache once.
 *   node scripts/patch-photo-cap-1000.js --write
 */
const DONE = 'Then push and deploy, and purge Cloudflare\'s cache once (Caching > Configuration > Purge Everything).';
const M = "patch-photo-cap-1000";
const FILES = [
{
"path": "services/api/src/modules/uploads/thumbs.js",
"edits": [
{
"old": "// patch-photo-public-cap (protection step 3): buyers never get the full stored photo. Any other request for a photo under /uploads (no ?w size above,\n// ?download=1, a size not in SIZES, an old link) gets a copy whose longest side is at most PUBLIC_MAX px (1,200 by default; PHOTO_PUBLIC_MAX_PX in\n// .env, 480 to 1,600). A photo already that small is sent as it is (most of Leap's finished photos are 1,000 px). The copy is WebP (it keeps\n// transparency), made once and kept on disk like the small copies. Admins and hub staff who send their sign-in get the full file.\n// The photo pipeline, imports and every server job read the files from the disk, so they still use the full photos.\nconst PUBLIC_MAX = Math.min(1600, Math.max(480, parseInt(process.env.PHOTO_PUBLIC_MAX_PX, 10) || 1200));\nconst SMALL = new Map();      // photo|size|time -> true when it is already within PUBLIC_MAX (no copy needed)",
"new": "// patch-photo-public-cap (protection step 3): buyers never get the full stored photo. Any other request for a photo under /uploads (no ?w size above,\n// ?download=1, a size not in SIZES, an old link) gets a copy whose longest side is at most PUBLIC_MAX px (1,000 by default, patch-photo-cap-1000:\n// the size of Leap's finished photos, and above Google Shopping's 500 px minimum; PHOTO_PUBLIC_MAX_PX in .env, 480 to 1,600). A photo already\n// that small is sent as it is (Leap's finished photos are 1,000 px). The copy is WebP (it keeps\n// transparency), made once and kept on disk like the small copies. Admins and hub staff who send their sign-in get the full file.\n// The photo pipeline, imports and every server job read the files from the disk, so they still use the full photos.\nconst PUBLIC_MAX = Math.min(1600, Math.max(480, parseInt(process.env.PHOTO_PUBLIC_MAX_PX, 10) || 1000));      // patch-photo-cap-1000\nconst SMALL = new Map();      // photo|size|time -> true when it is already within PUBLIC_MAX (no copy needed)"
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
