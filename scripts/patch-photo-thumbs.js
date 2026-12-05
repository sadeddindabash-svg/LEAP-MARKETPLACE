#!/usr/bin/env node
/**
 * Small photos for lists. Lists showed photos at thumbnail size but downloaded the full photo (car photos of 120-160 kB each on Opportunities).
 * Now the API makes a small WebP copy of a photo once (sizes 120, 240 or 480 px only, kept on disk) and the admin, supplier and hub portals
 * ask for it whenever a photo is shown small. Photos shown big keep the full original. Private files are never touched. If a copy cannot be
 * made, the original is sent. Needs sharp on the server (already there). No database change. The website already resizes its own photos.
 *   node scripts/patch-photo-thumbs.js            dry run
 *   node scripts/patch-photo-thumbs.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/src/modules/uploads/thumbs.js", "what": "small WebP copies of photos for lists", "text": "// patch-photo-thumbs: small copies of photos for lists.  GET /uploads/<photo>.png?w=240  sends a WebP copy whose longest side is 240 px.\n// Only the sizes in SIZES are made (nobody can make the server create endless copies). Each copy is made once with sharp, kept on disk in\n// THUMB_CACHE_DIR (default services/api/thumb-cache) and sent with the same year-long \"immutable\" cache as the photos (a photo's address never\n// changes its content). Private files (/uploads/p/...) and downloads (?download=1) are never touched. If sharp is missing, the photo is not\n// found, or a copy cannot be made, the request simply goes on to the original photo, so a photo never goes missing.\nconst fs = require('fs');\nconst path = require('path');\nconst crypto = require('crypto');\n\nlet sharp = null;\ntry { sharp = require('sharp'); } catch (e) { console.warn('[thumbs] sharp is not installed: lists get the full photos'); }\n\nconst SIZES = new Set([120, 240, 480]);\nconst UPLOAD_DIR = path.join(__dirname, '../../../uploads');\nconst CACHE_DIR = process.env.THUMB_CACHE_DIR || path.join(__dirname, '../../../thumb-cache');\nconst MAX_SOURCE = 40 * 1024 * 1024;      // a bigger file is sent as it is\nconst PHOTO = /^\\/(?!p\\/)[A-Za-z0-9._\\/-]+\\.(png|jpe?g|webp)$/i;\nconst MAKING = new Map();      // copy file -> promise, so one copy is made once even when many lists ask at the same moment\n\nasync function makeCopy(src, out, w) {\n  const tmp = `${out}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;\n  try {\n    await sharp(src, { failOn: 'error' }).rotate()\n      .resize({ width: w, height: w, fit: 'inside', withoutEnlargement: true })\n      .webp({ quality: 78, effort: 4 })\n      .toFile(tmp);\n    fs.renameSync(tmp, out);\n  } catch (e) {\n    try { fs.unlinkSync(tmp); } catch { /* none */ }\n    throw e;\n  }\n}\n\nfunction thumbs(req, res, next) {\n  if (!sharp || (req.method !== 'GET' && req.method !== 'HEAD')) return next();\n  const w = Number(req.query.w);\n  if (!SIZES.has(w) || req.query.download !== undefined) return next();\n  let rel;\n  try { rel = decodeURIComponent(req.path); } catch { return next(); }\n  if (!PHOTO.test(rel) || rel.includes('..')) return next();\n  const src = path.join(UPLOAD_DIR, rel);\n  if (!src.startsWith(UPLOAD_DIR + path.sep)) return next();\n  let st;\n  try { st = fs.statSync(src); } catch { return next(); }\n  if (!st.isFile() || st.size > MAX_SOURCE) return next();\n  const name = crypto.createHash('sha1').update(`${rel}|${st.size}|${st.mtimeMs}`).digest('hex');\n  const out = path.join(CACHE_DIR, String(w), name.slice(0, 2), `${name}.webp`);\n  const send = () => {\n    res.set('Cache-Control', 'public, max-age=31536000, immutable');\n    res.type('image/webp');\n    res.sendFile(out, { maxAge: 31536000000, immutable: true }, (err) => { if (err && !res.headersSent) next(); });\n  };\n  if (fs.existsSync(out)) return send();\n  let job = MAKING.get(out);\n  if (!job) {\n    job = (async () => { fs.mkdirSync(path.dirname(out), { recursive: true }); await makeCopy(src, out, w); })();\n    MAKING.set(out, job);\n    job.then(() => MAKING.delete(out), () => MAKING.delete(out));\n  }\n  job.then(send, (e) => {\n    console.warn('[thumbs] could not make a small copy, sending the photo:', rel, e.message);\n    res.set('Cache-Control', 'public, max-age=3600');      // the original under this address only for an hour, so a later try can make the copy\n    next();\n  });\n}\n\nmodule.exports = { thumbs, SIZES };\n"}], "replaced": [], "anchored": [{"file": "services/api/src/index.js", "what": "the API sends small photo copies (?w=)", "done": "// patch-photo-thumbs", "pairs": [["app.use('/uploads/p', require('./modules/shared/privateFiles').router);", "app.use('/uploads', require('./modules/uploads/thumbs').thumbs);      // patch-photo-thumbs: ?w=120|240|480 sends a small WebP copy for lists (made once, kept on disk)\napp.use('/uploads/p', require('./modules/shared/privateFiles').router);", false]]}, {"file": "apps/admin-dashboard/src/photoProgress.js", "what": "lists ask for small photo copies", "done": "// patch-photo-thumbs", "pairs": [["let lazy = null;", "// patch-photo-thumbs: a photo from the API's /uploads shown small (a list thumbnail) is asked for as a small copy (?w=120|240|480, a WebP made\n// once by the server), chosen from the size the photo really takes on the screen, sharp on high-density screens. A photo shown big (a zoom,\n// a viewer), a photo whose size is not known yet, and a photo inside data-leap-full=\"1\" keep the full original.\nconst THUMB_SIZES = [120, 240, 480];\nlet API_ORIGIN = \"\";\ntry { API_ORIGIN = new URL(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").origin; } catch { /* none */ }\nfunction smaller(img, url) {\n  if (img.closest(\"[data-leap-full='1']\")) return url;\n  let u;\n  try { u = new URL(url); } catch { return url; }\n  if (u.search || u.hash || !/^\\/uploads\\/(?!p\\/)[A-Za-z0-9._\\/-]+\\.(png|jpe?g|webp)$/i.test(u.pathname)) return url;\n  if (!(u.origin === API_ORIGIN || /^api(-cn)?\\./i.test(u.hostname))) return url;\n  const r = img.getBoundingClientRect();\n  const side = Math.max(r.width, r.height);\n  if (!(side > 0)) return url;\n  const need = side * Math.min(window.devicePixelRatio || 1, 3) * 1.15;\n  const w = THUMB_SIZES.find((s) => s >= need);\n  if (!w) return url;\n  u.searchParams.set(\"w\", String(w));\n  return u.href;\n}\n\nlet lazy = null;", false], ["  const url = wanted(img);\n  if (!url || img.dataset.leapFrom === url) return;", "  const first = wanted(img);\n  if (!first) return;\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small\n  if (img.dataset.leapFrom === url) return;", false]]}, {"file": "apps/supplier-portal/src/photoProgress.js", "what": "lists ask for small photo copies", "done": "// patch-photo-thumbs", "pairs": [["let lazy = null;", "// patch-photo-thumbs: a photo from the API's /uploads shown small (a list thumbnail) is asked for as a small copy (?w=120|240|480, a WebP made\n// once by the server), chosen from the size the photo really takes on the screen, sharp on high-density screens. A photo shown big (a zoom,\n// a viewer), a photo whose size is not known yet, and a photo inside data-leap-full=\"1\" keep the full original.\nconst THUMB_SIZES = [120, 240, 480];\nlet API_ORIGIN = \"\";\ntry { API_ORIGIN = new URL(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").origin; } catch { /* none */ }\nfunction smaller(img, url) {\n  if (img.closest(\"[data-leap-full='1']\")) return url;\n  let u;\n  try { u = new URL(url); } catch { return url; }\n  if (u.search || u.hash || !/^\\/uploads\\/(?!p\\/)[A-Za-z0-9._\\/-]+\\.(png|jpe?g|webp)$/i.test(u.pathname)) return url;\n  if (!(u.origin === API_ORIGIN || /^api(-cn)?\\./i.test(u.hostname))) return url;\n  const r = img.getBoundingClientRect();\n  const side = Math.max(r.width, r.height);\n  if (!(side > 0)) return url;\n  const need = side * Math.min(window.devicePixelRatio || 1, 3) * 1.15;\n  const w = THUMB_SIZES.find((s) => s >= need);\n  if (!w) return url;\n  u.searchParams.set(\"w\", String(w));\n  return u.href;\n}\n\nlet lazy = null;", false], ["  const url = wanted(img);\n  if (!url || img.dataset.leapFrom === url) return;", "  const first = wanted(img);\n  if (!first) return;\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small\n  if (img.dataset.leapFrom === url) return;", false]]}, {"file": "apps/hub-portal/src/photoProgress.js", "what": "lists ask for small photo copies", "done": "// patch-photo-thumbs", "pairs": [["let lazy = null;", "// patch-photo-thumbs: a photo from the API's /uploads shown small (a list thumbnail) is asked for as a small copy (?w=120|240|480, a WebP made\n// once by the server), chosen from the size the photo really takes on the screen, sharp on high-density screens. A photo shown big (a zoom,\n// a viewer), a photo whose size is not known yet, and a photo inside data-leap-full=\"1\" keep the full original.\nconst THUMB_SIZES = [120, 240, 480];\nlet API_ORIGIN = \"\";\ntry { API_ORIGIN = new URL(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").origin; } catch { /* none */ }\nfunction smaller(img, url) {\n  if (img.closest(\"[data-leap-full='1']\")) return url;\n  let u;\n  try { u = new URL(url); } catch { return url; }\n  if (u.search || u.hash || !/^\\/uploads\\/(?!p\\/)[A-Za-z0-9._\\/-]+\\.(png|jpe?g|webp)$/i.test(u.pathname)) return url;\n  if (!(u.origin === API_ORIGIN || /^api(-cn)?\\./i.test(u.hostname))) return url;\n  const r = img.getBoundingClientRect();\n  const side = Math.max(r.width, r.height);\n  if (!(side > 0)) return url;\n  const need = side * Math.min(window.devicePixelRatio || 1, 3) * 1.15;\n  const w = THUMB_SIZES.find((s) => s >= need);\n  if (!w) return url;\n  u.searchParams.set(\"w\", String(w));\n  return u.href;\n}\n\nlet lazy = null;", false], ["  const url = wanted(img);\n  if (!url || img.dataset.leapFrom === url) return;", "  const first = wanted(img);\n  if (!first) return;\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small\n  if (img.dataset.leapFrom === url) return;", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-photo-thumbs`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the admin, the supplier portal and the hub portal (npm run build in each), push and deploy (the API restarts).");
