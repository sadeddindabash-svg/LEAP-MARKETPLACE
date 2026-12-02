#!/usr/bin/env node
/**
 * Buyers see product videos muted (patch-buyer-video-muted), part 1 of 2: migration 179 + API + admin portal. Needs patch-moderation-media-zoom first.
 *  - Migration 179: products.video_muted, ON for every product (old and new).
 *  - Moderation: under the photos and video, the tick "Buyers see it muted" (on by default), saved with Approve.
 *  - Products > a product > Video: the same tick (then Save).
 *  - The buyer's product (GET /catalog/products/:id) says videoMuted; part 2 makes the storefront play it with no sound.
 *   node scripts/patch-buyer-video-muted.js            dry run
 *   node scripts/patch-buyer-video-muted.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/db/migrations/179_product_video_muted.sql", "what": "migration 179: products.video_muted (on for all)", "text": "-- 179 (patch-buyer-video-muted): whether buyers see the product's video muted. On for every product (old and new); Leap unticks it in Moderation\n-- or on the admin product page only where the sound helps the buyer.\nALTER TABLE products ADD COLUMN IF NOT EXISTS video_muted BOOLEAN NOT NULL DEFAULT true;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/catalog/routes.js", "what": "videoMuted: moderation, admin product, the buyer's product", "done": "patch-buyer-video-muted", "pairs": [["p.oem_number, p.created_at, p.video_url,\n        s.name AS supplier_name,", "p.oem_number, p.created_at, p.video_url, p.video_muted,\n        s.name AS supplier_name,", false], ["        videoUrl: r.video_url,\n        supplierName: r.supplier_name,", "        videoUrl: r.video_url,\n        videoMuted: r.video_muted !== false,      // patch-buyer-video-muted\n        supplierName: r.supplier_name,", false], ["    const { action, nameEn, descriptionEn, nameAr, descriptionAr, rejectionReasons, rejectionNote } = req.body || {};", "    const { action, nameEn, descriptionEn, nameAr, descriptionAr, rejectionReasons, rejectionNote, videoMuted } = req.body || {};      // patch-buyer-video-muted: + videoMuted", false], ["    if (action === 'reject') await saveRejection(client, req.params.id, rejection.reasons, rejection.note);\n    else await clearRejection(client, req.params.id);\n", "    if (action === 'reject') await saveRejection(client, req.params.id, rejection.reasons, rejection.note);\n    else await clearRejection(client, req.params.id);\n    if (typeof videoMuted === 'boolean') await client.query('UPDATE products SET video_muted = $1 WHERE id = $2', [videoMuted, req.params.id]);      // patch-buyer-video-muted\n", false], ["      videoUrl: row.video_url,\n", "      videoUrl: row.video_url,\n      videoMuted: row.video_muted !== false,      // patch-buyer-video-muted\n", false], ["      images, videoUrl, fitment, attributes,\n    } = req.body || {};\n", "      images, videoUrl, fitment, attributes, videoMuted,\n    } = req.body || {};\n", false], ["    if (rows.length > 0 && (videoUrl === '' || videoUrl === null)) await client.query('UPDATE products SET video_url = NULL WHERE id = $1', [req.params.id]);", "    if (rows.length > 0 && (videoUrl === '' || videoUrl === null)) await client.query('UPDATE products SET video_url = NULL WHERE id = $1', [req.params.id]);\n    if (rows.length > 0 && typeof videoMuted === 'boolean') await client.query('UPDATE products SET video_muted = $1 WHERE id = $2', [videoMuted, req.params.id]);      // patch-buyer-video-muted", false], ["      fitsVehicleIds: fitmentResult.rows.map((r) => r.vehicle_id),\n      partPhotoUrl: await loadPartPhoto(rows[0]),", "      fitsVehicleIds: fitmentResult.rows.map((r) => r.vehicle_id),\n      videoMuted: rows[0].video_muted !== false,      // patch-buyer-video-muted: the storefront plays the video with no sound\n      partPhotoUrl: await loadPartPhoto(rows[0]),", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "the \"Buyers see it muted\" tick in Moderation and on the product page", "done": "patch-buyer-video-muted", "pairs": [["function AdminVideoBox({ url, onChange, required, maxSeconds, name, panel, sectionTitle, onSessionExpired }) {", "// patch-buyer-video-muted: the tick that decides whether buyers see the video muted (on by default)\nconst VideoMutedTick = ({ on, onChange, note }) => (\n  <label data-testid=\"video-muted-tick\" style={{ ...body, display: \"flex\", alignItems: \"flex-start\", gap: 10, border: `1px solid ${on ? \"#9BD8BE\" : C.line}`, borderRadius: 12, padding: \"9px 12px\", background: on ? \"#E3F4EC\" : \"#fff\", cursor: \"pointer\", marginTop: 12 }}>\n    <input type=\"checkbox\" checked={on} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18, marginTop: 1, accentColor: \"#1E9D6B\", flex: \"none\" }} />\n    <span><b style={{ display: \"block\", fontSize: 13.5, color: C.ink }}>🔇 Buyers see it muted</b><span style={{ fontSize: 12, color: C.muted }}>{note}</span></span>\n  </label>\n);\n\nfunction AdminVideoBox({ url, onChange, required, maxSeconds, name, panel, sectionTitle, onSessionExpired, buyersMuted = true, onBuyersMuted = null }) {", false], ["          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>The ticks are a reminder for the person checking; they are not saved. After Replace or Remove, press Save.</div>\n", "          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>The ticks are a reminder for the person checking; they are not saved. After Replace or Remove, press Save.</div>\n          {onBuyersMuted && <VideoMutedTick on={buyersMuted} onChange={onBuyersMuted} note=\"On: the buyer's video has no sound. Untick only if the sound helps the buyer. Then press Save.\" />}      {/* patch-buyer-video-muted */}\n", false], ["  const [videoUrl, setVideoUrl] = useState(null);      // patch-admin-product-video\n", "  const [videoUrl, setVideoUrl] = useState(null);      // patch-admin-product-video\n  const [videoMuted, setVideoMuted] = useState(true);      // patch-buyer-video-muted\n", false], ["        setVideoUrl(detail.videoUrl || null);      // patch-admin-product-video\n", "        setVideoUrl(detail.videoUrl || null);      // patch-admin-product-video\n        setVideoMuted(detail.videoMuted !== false);      // patch-buyer-video-muted\n", false], ["heightCm, images, videoUrl, fitment });", "heightCm, images, videoUrl, videoMuted, fitment });", false], ["        videoUrl: videoUrl || \"\",      // patch-admin-product-video: \"\" = no video\n", "        videoUrl: videoUrl || \"\",      // patch-admin-product-video: \"\" = no video\n        videoMuted,      // patch-buyer-video-muted\n", false], ["onSessionExpired={onSessionExpired} />      {/* patch-admin-product-video */}", "onSessionExpired={onSessionExpired} buyersMuted={videoMuted} onBuyersMuted={setVideoMuted} />      {/* patch-admin-product-video; patch-buyer-video-muted */}", false], ["  const [mediaReq, setMediaReq] = useState({ minPhotos: 4, videoRequired: true, max: 8 });      // patch-moderation-media-zoom\n", "  const [mediaReq, setMediaReq] = useState({ minPhotos: 4, videoRequired: true, max: 8 });      // patch-moderation-media-zoom\n  const [mutedFor, setMutedFor] = useState({});      // patch-buyer-video-muted: the \"Buyers see it muted\" tick per product (until approved)\n", false], ["maxSeconds={mediaReq.max} />      {/* patch-moderation-media-zoom */}\n", "maxSeconds={mediaReq.max} />      {/* patch-moderation-media-zoom */}\n                    {m.videoUrl && <div style={{ maxWidth: 460, marginBottom: 12, marginTop: -8 }}><VideoMutedTick on={mutedFor[m.id] ?? (m.videoMuted !== false)} onChange={(v) => setMutedFor((x) => ({ ...x, [m.id]: v }))} note=\"On by default. Saved with Approve. Untick only if the sound helps the buyer.\" /></div>}      {/* patch-buyer-video-muted */}\n", false], ["      await moderateProduct(getStoredToken(), productId, \"approve\", {\n        nameEn: nameEn.trim(), descriptionEn: descriptionEn.trim() || undefined,\n        nameAr: nameAr.trim(), descriptionAr: descriptionAr.trim() || undefined,\n      });\n", "      // patch-buyer-video-muted: the approval also saves the \"Buyers see it muted\" tick\n      const item = queue.find((q) => q.id === productId);\n      const videoMuted = mutedFor[productId] ?? (item ? item.videoMuted !== false : true);\n      const res = await fetch(`${API_BASE_URL}/catalog/products/${productId}/moderate`, { method: \"PATCH\", headers: { \"Content-Type\": \"application/json\", Authorization: `Bearer ${getStoredToken()}` },\n        body: JSON.stringify({ action: \"approve\", nameEn: nameEn.trim(), descriptionEn: descriptionEn.trim() || undefined, nameAr: nameAr.trim(), descriptionAr: descriptionAr.trim() || undefined, videoMuted }) });\n      if (res.status === 401) throw new SessionExpiredError(\"Your session has expired. Please log in again.\");\n      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Request failed (${res.status})`); }\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-buyer-video-muted`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\admin-dashboard, npm run build (it must pass), cd ..\\.., push and deploy as usual (deploy.sh runs migration 179).");
