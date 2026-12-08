#!/usr/bin/env node
/**
 * Admin portal: product photos have the same limit as in the supplier portal.
 *   All Products > a product: at most 4 photos (or the "Photos required" number when it is higher), like suppliers. The Photos header shows
 *   "3 of 4"; when full, "+ Add photo" is replaced by "Full · replace or remove a photo" (Replace still works). The API refuses more too.
 *   A product that already has more photos (from before) can still be saved; it just cannot get more, and the header says how many are over.
 * No migration.
 *   node scripts/patch-admin-photo-limit.js            dry run
 *   node scripts/patch-admin-photo-limit.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/catalog/routes.js", "what": "the admin save: at most as many photos as a supplier may add", "done": "patch-admin-photo-limit", "pairs": [["      if (images.length < minPhotos) {\n        return res.status(400).json({ error: `At least ${minPhotos} photo${minPhotos === 1 ? '' : 's'} required` });\n      }\n    }", "      if (images.length < minPhotos) {\n        return res.status(400).json({ error: `At least ${minPhotos} photo${minPhotos === 1 ? '' : 's'} required` });\n      }\n      // patch-admin-photo-limit: the same most a supplier may add (4, or the \"Photos required\" number when higher). A product that already has more (from\n      // before this limit) can still be saved, but not given more.\n      if (!Array.isArray(images) || images.some((u) => typeof u !== 'string' || !u.trim())) return res.status(400).json({ error: 'images must be a list of photo links' });\n      const maxPhotos = Math.max(4, Number(rules && rules.min_photos) || 0);\n      if (images.length > maxPhotos) {\n        const { rows: [had] } = await db.query('SELECT COUNT(*)::int AS n FROM product_images WHERE product_id = $1', [req.params.id]);\n        if (images.length > Math.max(maxPhotos, had ? had.n : 0)) return res.status(400).json({ error: `At most ${maxPhotos} photos per product` });\n      }\n    }", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "edit page: read the most photos", "done": "patch-admin-photo-limit", "pairs": [["setVideoReq({ required: r.videoRequired !== false, max: Number(r.maxVideoDurationSeconds) || 8 }); }).catch(() => {});      // patch-admin-product-video: + the video rules", "setVideoReq({ required: r.videoRequired !== false, max: Number(r.maxVideoDurationSeconds) || 8 }); setPhotoMax(Math.max(4, Number(r.maxPhotos) || 0, Number(r.minPhotos) || 0)); }).catch(() => {});      // patch-admin-product-video: + the video rules      // '''+M+''': + the most photos", false], ["  const [videoReq, setVideoReq] = useState({ required: true, max: 8 });", "  const [videoReq, setVideoReq] = useState({ required: true, max: 8 });\n  const [photoMax, setPhotoMax] = useState(4);      // patch-admin-photo-limit: the same most a supplier may add", false], ["  const handleUploadPhoto = async (e) => {\n    const file = e.target.files?.[0];\n    if (!file) return;", "  const handleUploadPhoto = async (e) => {\n    const file = e.target.files?.[0];\n    if (e.target) e.target.value = \"\";      // patch-admin-photo-limit: the same file can be picked again after removing it\n    if (!file) return;\n    if (images.length >= photoMax) { setErrorMessage(`At most ${photoMax} photos per product. Remove one first, or use Replace on a photo.`); return; }", false], ["            {sectionTitle(`Photos (${images.length})`,\n              <label style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.onSignal, background: C.signal, border: `1px solid ${C.signalDark}`, borderRadius: 8, padding: \"6px 12px\", cursor: isUploadingPhoto ? \"default\" : \"pointer\" }}>\n                {isUploadingPhoto ? \"Uploading…\" : \"+ Add photo\"}\n                <input type=\"file\" accept=\"image/*\" onChange={handleUploadPhoto} disabled={isUploadingPhoto} style={{ display: \"none\" }} />\n              </label>)}", "            {sectionTitle(`Photos (${images.length} of ${photoMax})`,      // patch-admin-photo-limit\n              images.length >= photoMax ? (\n                <span style={{ ...body, fontSize: 12, fontWeight: 700, color: images.length > photoMax ? C.red : C.muted }}>\n                  {images.length > photoMax ? `${images.length - photoMax} over the limit · remove ${images.length - photoMax === 1 ? \"one\" : \"some\"}` : \"Full · replace or remove a photo\"}\n                </span>\n              ) : (\n              <label style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.onSignal, background: C.signal, border: `1px solid ${C.signalDark}`, borderRadius: 8, padding: \"6px 12px\", cursor: isUploadingPhoto ? \"default\" : \"pointer\" }}>\n                {isUploadingPhoto ? \"Uploading…\" : \"+ Add photo\"}\n                <input type=\"file\" accept=\"image/*\" onChange={handleUploadPhoto} disabled={isUploadingPhoto} style={{ display: \"none\" }} />\n              </label>))}", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-admin-photo-limit`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then npm run build in apps/admin-dashboard, push and deploy.");
