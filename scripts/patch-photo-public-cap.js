#!/usr/bin/env node
/* patch-photo-public-cap (API): protection step 3. Buyers never get the full stored photo any more: any photo under /uploads that is bigger
 *   than 1,200 px on its longest side is sent as a 1,200 px copy (made once, kept on disk), also through ?download=1, sizes that are not offered,
 *   and old links. Photos already that small (most finished photos are 1,000 px) are sent as they are; list sizes (?w=120/240/480) do not change.
 *   Admins and hub staff who send their sign-in get the full file; every server job reads the files from the disk, as before.
 *   PHOTO_PUBLIC_MAX_PX in .env changes the 1,200 (480 to 1,600). Push and deploy, then purge Cloudflare's cache once.
 *   node scripts/patch-photo-public-cap.js --write
 */
const DONE = 'Then push and deploy, and purge Cloudflare\'s cache once (Caching > Configuration > Purge Everything).';
const M = "patch-photo-public-cap";
const FILES = [
{
"path": "services/api/src/index.js",
"edits": [
{
"old": "app.use('/uploads', require('./modules/uploads/thumbs').thumbs);      // patch-photo-thumbs: ?w=120|240|480 sends a small WebP copy for lists (made once, kept on disk)\napp.use('/uploads/p', require('./modules/shared/privateFiles').router);      // patch-security-fixes-2: private files, by signed link only",
"new": "app.use('/uploads', require('./modules/uploads/thumbs').thumbs);      // patch-photo-thumbs: ?w=120|240|480 sends a small WebP copy for lists (made once, kept on disk)\napp.use('/uploads', require('./modules/uploads/thumbs').capped);      // patch-photo-public-cap: everything else: at most 1,200 px for buyers (protection step 3)\napp.use('/uploads/p', require('./modules/shared/privateFiles').router);      // patch-security-fixes-2: private files, by signed link only"
}
]
},
{
"path": "services/api/src/modules/uploads/thumbs.js",
"edits": [
{
"old": "\nmodule.exports = { thumbs, SIZES };\n",
"new": "\n// patch-photo-public-cap (protection step 3): buyers never get the full stored photo. Any other request for a photo under /uploads (no ?w size above,\n// ?download=1, a size not in SIZES, an old link) gets a copy whose longest side is at most PUBLIC_MAX px (1,200 by default; PHOTO_PUBLIC_MAX_PX in\n// .env, 480 to 1,600). A photo already that small is sent as it is (most of Leap's finished photos are 1,000 px). The copy is WebP (it keeps\n// transparency), made once and kept on disk like the small copies. Admins and hub staff who send their sign-in get the full file.\n// The photo pipeline, imports and every server job read the files from the disk, so they still use the full photos.\nconst PUBLIC_MAX = Math.min(1600, Math.max(480, parseInt(process.env.PHOTO_PUBLIC_MAX_PX, 10) || 1200));\nconst SMALL = new Map();      // photo|size|time -> true when it is already within PUBLIC_MAX (no copy needed)\nfunction staffAsking(req) {\n  const h = req.headers.authorization || '';\n  if (!h.startsWith('Bearer ')) return false;\n  try {\n    const p = require('jsonwebtoken').verify(h.slice(7), require('../../config/env').env.jwtSecret);\n    return Boolean(p && p.sub && p.purpose !== '2fa' && (p.role === 'admin' || p.role === 'hub_staff'));\n  } catch { return false; }\n}\nfunction capped(req, res, next) {\n  if (!sharp || (req.method !== 'GET' && req.method !== 'HEAD')) return next();\n  let rel;\n  try { rel = decodeURIComponent(req.path); } catch { return next(); }\n  if (!PHOTO.test(rel) || rel.includes('..')) return next();\n  if (staffAsking(req)) return next();\n  const src = path.join(UPLOAD_DIR, rel);\n  if (!src.startsWith(UPLOAD_DIR + path.sep)) return next();\n  let st;\n  try { st = fs.statSync(src); } catch { return next(); }\n  if (!st.isFile()) return next();\n  const key = `${rel}|${st.size}|${st.mtimeMs}`;\n  if (SMALL.has(key)) return next();\n  const name = crypto.createHash('sha1').update(key).digest('hex');\n  const out = path.join(CACHE_DIR, `max${PUBLIC_MAX}`, name.slice(0, 2), `${name}.webp`);\n  const send = () => {\n    res.set('Cache-Control', 'public, max-age=31536000, immutable');\n    res.type('image/webp');\n    if (req.query.download !== undefined) res.attachment(`${path.basename(rel).replace(/\\.[^.]+$/, '')}.webp`);\n    res.sendFile(out, { maxAge: 31536000000, immutable: true }, (err) => { if (err && !res.headersSent) res.status(404).end(); });\n  };\n  if (fs.existsSync(out)) return send();\n  let job = MAKING.get(out);\n  if (!job) {\n    job = (async () => {\n      const meta = await sharp(src, { failOn: 'none' }).metadata();\n      const w = meta.autoOrient ? meta.autoOrient.width : meta.width; const h = meta.autoOrient ? meta.autoOrient.height : meta.height;\n      if (!(w > 0 && h > 0)) throw new Error('not a picture');\n      if (Math.max(w, h) <= PUBLIC_MAX) return 'small';\n      fs.mkdirSync(path.dirname(out), { recursive: true });\n      const tmp = `${out}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;\n      try {\n        await sharp(src, { failOn: 'error' }).rotate().resize({ width: PUBLIC_MAX, height: PUBLIC_MAX, fit: 'inside', withoutEnlargement: true })\n          .webp({ quality: 85, effort: 4 }).toFile(tmp);\n        fs.renameSync(tmp, out);\n      } catch (e) {\n        try { fs.unlinkSync(tmp); } catch { /* none */ }\n        throw e;\n      }\n      return 'copy';\n    })();\n    MAKING.set(out, job);\n    job.then(() => MAKING.delete(out), () => MAKING.delete(out));\n  }\n  job.then((what) => {\n    if (what === 'small') { if (SMALL.size > 50000) SMALL.clear(); SMALL.set(key, true); return next(); }\n    return send();\n  }, (e) => {\n    // never the full photo to a buyer: if no copy can be made, the photo is not sent (the next try makes it)\n    console.warn('[photos] could not make the public copy:', rel, e.message);\n    res.set('Cache-Control', 'no-store');\n    res.status(503).end();\n  });\n}\n\nmodule.exports = { thumbs, capped, SIZES, PUBLIC_MAX };\n"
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
