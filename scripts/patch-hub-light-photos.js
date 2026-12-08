#!/usr/bin/env node
/**
 * Hub portal: light parcel list, smaller photos, a map that opens in China.
 *   - The parcel list (every parcel the hub ever had) was downloaded twice every 5 seconds: now one shared copy, nothing sent when nothing
 *     changed (204), not read while the tab is hidden; the flag look-ups run only for flagged/returned/discarded parcels.
 *   - Photos are made smaller on the phone before sending (2,000 px, ~0.5 MB): a big Huawei photo was refused (over 10 MB), others slow.
 *   - The parcel page shows the server's small copies (the full photo when tapped).
 *   - Proof of delivery: the coordinates with Copy and an OpenStreetMap link (Google Maps is blocked in China); no page error when a proof
 *     has no photo and no time.
 * Needs patch-supplier-lists-light first (CORS line). No migration.
 *   node scripts/patch-hub-light-photos.js            dry run
 *   node scripts/patch-hub-light-photos.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/index.js", "what": "the hub may read the parcel list version", "done": "patch-hub-light-photos", "pairs": [["'X-Orders-Version' /* patch-supplier-lists-light */]", "'X-Orders-Version' /* patch-supplier-lists-light */, 'X-Shipments-Version' /* patch-hub-light-photos */]", false]]}, {"file": "services/api/src/modules/hub/routes.js", "what": "the parcel list: 204 when nothing changed", "done": "patch-hub-light-photos", "pairs": [["      resolution: r.resolution || null,\n      resolvedAt: r.resolved_at || null,\n    })));\n  } catch (err) {", "      resolution: r.resolution || null,\n      resolvedAt: r.resolved_at || null,\n    }));\n    // patch-hub-light-photos: the hub reloads this every 5 seconds: the same list as last time -> 204, nothing sent (it was every parcel, every time)\n    const body = JSON.stringify(list);\n    const version = require('crypto').createHash('md5').update(body).digest('hex');\n    res.set('X-Shipments-Version', version);\n    if (req.query.v && req.query.v === version) return res.status(204).end();\n    res.type('application/json').send(body);\n  } catch (err) {", false], ["    const family = await parcelFamily(db, rows.map((r) => r.id));      // patch-hub-family-green\n    res.json(rows.map((r) => ({", "    const family = await parcelFamily(db, rows.map((r) => r.id));      // patch-hub-family-green\n    const list = rows.map((r) => ({      // patch-hub-light-photos: the list, then its version", false]]}, {"file": "services/api/src/modules/hub/parcelFamily.js", "what": "only flagged / returned / discarded parcels are looked up (the others need nothing)", "done": "patch-hub-light-photos", "pairs": [["  WHERE hs.id = ANY($1::int[])`;", "  WHERE hs.id = ANY($1::int[]) AND hs.status = ANY($2::text[])`;      // patch-hub-light-photos: only the parcels whose colour depends on it", false]]}, {"file": "apps/hub-portal/src/auth.js", "what": "the parcel list: one shared copy, only what changed", "done": "patch-hub-light-photos", "pairs": [["export function fetchMyShipments(token) {\n  return authedGet(\"/hub/me/shipments\", token);\n}", "// patch-hub-light-photos: the Board and the Shipments screen both read this every 5 seconds: one shared copy, and with its version the API sends nothing (204)\n// when nothing changed. The same list object comes back, so the screen does not redraw.\nlet shipmentsCache = null;      // { token, version, data }\nlet shipmentsInFlight = null;\nexport function fetchMyShipments(token) {\n  if (shipmentsInFlight && shipmentsInFlight.token === token) return shipmentsInFlight.promise;\n  const have = shipmentsCache && shipmentsCache.token === token ? shipmentsCache : null;\n  const promise = (async () => {\n    const response = await fetch(`${API_BASE_URL}/hub/me/shipments${have ? `?v=${encodeURIComponent(have.version)}` : \"\"}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });\n    if (response.status === 401) throw new SessionExpiredError(\"Your session has expired. Please log in again.\");\n    if (response.status === 204 && have) return have.data;\n    const data = await response.json();\n    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);\n    const version = response.headers.get(\"X-Shipments-Version\");\n    shipmentsCache = version ? { token, version, data } : null;\n    return data;\n  })();\n  shipmentsInFlight = { token, promise };\n  promise.then(() => { shipmentsInFlight = null; }, () => { shipmentsInFlight = null; });\n  return promise;\n}\n/** After a step is recorded: the next read fetches the whole list again. */\nexport function forgetShipments() { shipmentsCache = null; }", false], ["export async function uploadEvidencePhoto(token, file, onProgress) {\n  const formData = new FormData();", "// patch-hub-light-photos: a phone photo is made smaller before it is sent: at most 2,000 px on the long side (never under 1,000 px on the short side),\n// JPEG ~0.85 -- about 0.5 MB instead of 3 to 20 MB. A big Huawei photo was refused (over 10 MB), others were slow on mobile data. A photo\n// the browser can't read (HEIC on some phones) is sent as it is.\nexport async function shrinkPhoto(file) {\n  try {\n    if (!file || !/^image\\/(jpeg|png|webp)$/i.test(file.type || \"\") || typeof document === \"undefined\") return file;\n    const url = URL.createObjectURL(file);\n    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });\n    URL.revokeObjectURL(url);\n    const w = img.naturalWidth; const h = img.naturalHeight;\n    if (!w || !h) return file;\n    let scale = Math.min(1, 2000 / Math.max(w, h));\n    if (Math.min(w, h) * scale < 1000) scale = Math.min(1, 1000 / Math.min(w, h));\n    if (scale >= 1 && file.size <= 1.5 * 1024 * 1024) return file;      // already small\n    const canvas = document.createElement(\"canvas\");\n    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);\n    const ctx = canvas.getContext(\"2d\");\n    ctx.fillStyle = \"#fff\"; ctx.fillRect(0, 0, canvas.width, canvas.height);\n    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);\n    const blob = await new Promise((resolve) => canvas.toBlob(resolve, \"image/jpeg\", 0.85));\n    if (!blob || blob.size >= file.size) return file;\n    return new File([blob], (file.name || \"photo\").replace(/\\.[^.]+$/, \"\") + \".jpg\", { type: \"image/jpeg\" });\n  } catch {\n    return file;\n  }\n}\n\nexport async function uploadEvidencePhoto(token, original, onProgress) {\n  const file = await shrinkPhoto(original);      // patch-hub-light-photos\n  const formData = new FormData();", false]]}, {"file": "apps/hub-portal/src/App.jsx", "what": "Shipments screen: no reading while the tab is hidden", "done": "patch-hub-light-photos", "pairs": [["    const interval = setInterval(() => load(false), 5000);", "    const interval = setInterval(() => { if (!document.hidden) load(false); }, 5000);      // patch-hub-light-photos: not while the tab is hidden", false], ["                            <a key={i} href={photoSrc(url)} target=\"_blank\" rel=\"noreferrer\"><img src={photoSrc(url)} alt=\"\"", "                            <a key={i} href={photoSrc(url)} target=\"_blank\" rel=\"noreferrer\"><img src={thumbSrc(url)} loading=\"lazy\" alt=\"\"", false], ["  const photoSrc = (url) => (/^(https?:|data:|blob:)/.test(url) ? url : `${import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\"}${url}`);", "  const photoSrc = (url) => (/^(https?:|data:|blob:)/.test(url) ? url : `${import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\"}${url}`);\n  const thumbSrc = (url) => (/^\\/uploads\\/.+\\.(jpe?g|png|webp)$/i.test(url) ? `${photoSrc(url)}?w=240` : photoSrc(url));      // patch-hub-light-photos: the server's small copy", false], ["          <img src={`${import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\"}${p.url}`} alt=\"\" style={{ width: 80, height: 80, objectFit: \"cover\", borderRadius: 8, border: `1px solid ${C.line}` }} />", "          <img src={`${import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\"}${p.url}${/\\.(jpe?g|png|webp)$/i.test(p.url) ? \"?w=240\" : \"\"}`} alt=\"\" style={{ width: 80, height: 80, objectFit: \"cover\", borderRadius: 8, border: `1px solid ${C.line}` }} />      {/* patch-hub-light-photos */}", false], ["            {proof.photos.map((p) => <a key={p.url} href={`${api}${p.url}`} target=\"_blank\" rel=\"noreferrer\"><img src={`${api}${p.url}`} alt=\"\"", "            {(proof.photos || []).map((p) => <a key={p.url} href={`${api}${p.url}`} target=\"_blank\" rel=\"noreferrer\"><img src={`${api}${p.url}${/\\.(jpe?g|png|webp)$/i.test(p.url) ? \"?w=240\" : \"\"}`} loading=\"lazy\" alt=\"\"", false], ["          {proof.location && <div>{tx.location}: <a href={map(proof.location)} target=\"_blank\" rel=\"noreferrer\" style={{ color: C.torque }}>{tx.map}</a></div>}\n          <div style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>{new Date(proof.deliveredAt || proof.photos[0].submittedAt).toLocaleString()}</div>", "          {proof.location && <HubMapLine location={proof.location} label={tx.location} mapLabel={tx.map} />}      {/* patch-hub-light-photos */}\n          {(proof.deliveredAt || (proof.photos && proof.photos[0] && proof.photos[0].submittedAt)) && <div style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>{new Date(proof.deliveredAt || proof.photos[0].submittedAt).toLocaleString()}</div>}", false], ["function HubDeliveryProof({ proof, attempts }) {", "// patch-hub-light-photos: where the parcel was delivered: the coordinates with Copy, and OpenStreetMap (opens in China; Google Maps does not)\nfunction HubMapLine({ location, label, mapLabel }) {\n  const [copied, setCopied] = useState(false);\n  const coords = `${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)}`;\n  const copy = () => { try { navigator.clipboard.writeText(coords).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {}); } catch { /* select by hand */ } };\n  return (\n    <div style={{ display: \"flex\", gap: 8, alignItems: \"center\", flexWrap: \"wrap\" }}>\n      <span>{label}:</span>\n      <span style={{ fontFamily: \"'JetBrains Mono', monospace\", fontSize: 12 }}>{coords}</span>\n      <button type=\"button\" onClick={copy} style={{ border: `1px solid ${C.line}`, background: \"#fff\", borderRadius: 6, padding: \"2px 8px\", fontSize: 12, cursor: \"pointer\" }}>{copied ? \"✓\" : \"Copy\"}</button>\n      <a href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`} target=\"_blank\" rel=\"noreferrer\" style={{ color: C.torque }}>{mapLabel}</a>\n    </div>\n  );\n}\n\nfunction HubDeliveryProof({ proof, attempts }) {", false], ["  const map = (l) => `https://www.google.com/maps?q=${l.latitude},${l.longitude}`;\n", "  // patch-hub-light-photos: the map link is in HubMapLine (OpenStreetMap)\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-hub-light-photos`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then npm run build in apps/hub-portal, push and deploy.");
