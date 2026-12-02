#!/usr/bin/env node
/**
 * Product photos: a progress pie with its % inside each photo (patch-photo-progress-pie). Supplier portal only. Needs patch-stock-video-progress first.
 *  - Add single product, Product photos: each photo picked shows at once (dimmed) with a gold pie and its % inside while it uploads; several
 *    upload together; when one is done it clears with a short "✓". A failed one turns red with Retry (the same photo) and X.
 *  - Under the photos: "2 of 4 uploaded · uploading…" (and why one failed). Only as many photos as places left are taken.
 *    Submit waits while a photo is uploading.
 *   node scripts/patch-photo-progress-pie.js            dry run
 *   node scripts/patch-photo-progress-pie.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Add single product: a progress pie with % inside each photo", "done": "patch-photo-progress-pie", "pairs": [["function AddProductForm({ onCancel, onCreated, prefill, staysOpenAfterSave = false }) {", "// patch-photo-progress-pie: an upload that reports its progress (fetch cannot): onPct(0..99) while sending; resolves with the server's answer\nfunction xhrUpload(url, field, file, onPct, onXhr) {\n  return new Promise((resolve, reject) => {\n    const xhr = new XMLHttpRequest(); if (onXhr) onXhr(xhr);\n    xhr.open(\"POST\", url);\n    xhr.setRequestHeader(\"Authorization\", `Bearer ${getStoredToken()}`);\n    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) onPct(Math.min(99, Math.round((ev.loaded * 100) / ev.total))); };\n    xhr.onload = () => { let data = null; try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; } if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data); else reject(new Error((data && data.error) || `Upload failed (${xhr.status})`)); };\n    xhr.onerror = () => reject(new Error(\"network\"));\n    xhr.onabort = () => reject(Object.assign(new Error(\"cancelled\"), { cancelled: true }));\n    const fd = new FormData(); fd.append(field, file); xhr.send(fd);\n  });\n}\n\nfunction AddProductForm({ onCancel, onCreated, prefill, staysOpenAfterSave = false }) {", false], ["  // Photos\n  const [photos, setPhotos] = useState([]); // [{ url, width, height }]\n  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);\n", "  // Photos\n  const [photos, setPhotos] = useState([]); // [{ url, width, height }]\n  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);\n  const [pUps, setPUps] = useState([]);      // patch-photo-progress-pie: photos uploading: [{ id, file, preview, pct, stage: up|err, error }]\n  const [freshPhotos, setFreshPhotos] = useState(() => new Set());      // just uploaded: a short \"✓\"\n  const photoXhrs = React.useRef({});\n  const photoBusy = pUps.some((u) => u.stage === \"up\");\n", false], ["  const handlePhotoSelect = async (e) => {\n    const files = Array.from(e.target.files || []);\n    e.target.value = \"\"; // allow re-selecting the same file later\n    setIsUploadingPhoto(true);\n    setError(null);\n    for (const file of files) {\n      try {\n        const result = await uploadProductImage(getStoredToken(), file);\n        setPhotos((prev) => [...prev, result]);\n      } catch (err) {\n        setError(err.message);\n      }\n    }\n    setIsUploadingPhoto(false);\n  };\n", "  // patch-photo-progress-pie: each photo shows at once (dimmed) with a pie and its % inside while it uploads; several upload together; a failed one turns red with Retry\n  const sendPhoto = (id, file) => {\n    setPUps((list) => list.map((u) => (u.id === id ? { ...u, stage: \"up\", pct: 0, error: null } : u)));\n    xhrUpload(`${API_BASE_URL}/uploads/product-image`, \"image\", file, (pct) => setPUps((list) => list.map((u) => (u.id === id ? { ...u, pct } : u))), (x) => { photoXhrs.current[id] = x; })\n      .then((result) => {\n        setPUps((list) => { const u = list.find((x) => x.id === id); if (u) URL.revokeObjectURL(u.preview); return list.filter((x) => x.id !== id); });\n        setPhotos((prev) => [...prev, result]);\n        setFreshPhotos((f) => new Set([...f, result.url]));\n        setTimeout(() => setFreshPhotos((f) => { const n = new Set(f); n.delete(result.url); return n; }), 1800);\n      })\n      .catch((err) => {\n        if (err.cancelled) return;\n        const msg = err.message === \"network\" ? say4(\"网络连接中断，请重试。\", \"The connection dropped: try again.\", \"Bağlantı koptu: tekrar deneyin.\", \"انقطع الاتصال: حاول مرة أخرى.\") : err.message;\n        setPUps((list) => list.map((u) => (u.id === id ? { ...u, stage: \"err\", error: msg } : u)));\n      })\n      .finally(() => { delete photoXhrs.current[id]; });\n  };\n  const dropPhotoUp = (id) => {\n    const x = photoXhrs.current[id]; if (x) x.abort();\n    setPUps((list) => { const u = list.find((y) => y.id === id); if (u) URL.revokeObjectURL(u.preview); return list.filter((y) => y.id !== id); });\n  };\n  const handlePhotoSelect = (e) => {\n    const room = Math.max(0, requirements.minPhotos - photos.length - pUps.length);\n    const files = Array.from(e.target.files || []).slice(0, room);\n    e.target.value = \"\"; // allow re-selecting the same file later\n    setError(null);\n    const added = files.map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, preview: URL.createObjectURL(file), pct: 0, stage: \"up\", error: null }));\n    setPUps((list) => [...list, ...added]);\n    added.forEach((u) => sendPhoto(u.id, u.file));\n  };\n", false], ["    if (isUploadingVideo) { setSaveSuccess(false); setError(say4(", "    if (photoBusy) { setSaveSuccess(false); setError(say4(\"请等待照片上传完成。\", \"Wait for the photos to finish uploading.\", \"Fotoğrafların yüklenmesinin bitmesini bekleyin.\", \"انتظر حتى ينتهي رفع الصور.\")); return; }      // patch-photo-progress-pie\n    if (isUploadingVideo) { setSaveSuccess(false); setError(say4(", false], ["              {Array.from({ length: requirements.minPhotos }, (_, i) => i).map((i) => {\n                const p = photos[i];\n                if (p) {\n                  return (\n                    <div key={p.url} style={{ position: \"relative\", width: 72, height: 72 }}>\n                      <img src={`${API_BASE_URL}${p.url}`} alt=\"\" style={{ width: 72, height: 72, objectFit: \"cover\", borderRadius: 8, border: `1px solid ${C.line}` }} />\n                      <button\n                        onClick={() => removePhoto(p.url)}\n                        style={{ position: \"absolute\", top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: \"50%\", border: \"none\", background: C.red, color: \"#fff\", cursor: \"pointer\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\" }}\n                      >\n                        <X size={12} />\n                      </button>\n                    </div>\n                  );\n                }\n                return (\n                  <label key={i} style={{\n                    width: 72, height: 72, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: \"flex\",\n                    flexDirection: \"column\", alignItems: \"center\", justifyContent: \"center\", gap: 4, cursor: \"pointer\", color: C.muted,\n                  }}>\n                    {isUploadingPhoto ? <span style={{ fontSize: 11 }}>...</span> : <ImagePlus size={20} />}\n                    <span style={{ fontSize: 10 }}>{cascadeLabel(\"添加\", \"Add\")}</span>\n                    <input type=\"file\" accept=\"image/jpeg,image/png,image/webp\" style={{ display: \"none\" }} onChange={handlePhotoSelect} disabled={isUploadingPhoto} />\n                  </label>\n                );\n              })}\n            </div>\n", "              {/* patch-photo-progress-pie: the photos uploaded, then the ones uploading (a pie with its % inside), then the empty places */}\n              {photos.map((p) => (\n                <div key={p.url} style={{ position: \"relative\", width: 72, height: 72 }}>\n                  <img src={`${API_BASE_URL}${p.url}`} alt=\"\" style={{ width: 72, height: 72, objectFit: \"cover\", borderRadius: 8, border: `1px solid ${C.line}` }} />\n                  <button\n                    onClick={() => removePhoto(p.url)}\n                    style={{ position: \"absolute\", top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: \"50%\", border: \"none\", background: C.red, color: \"#fff\", cursor: \"pointer\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\" }}\n                  >\n                    <X size={12} />\n                  </button>\n                  {freshPhotos.has(p.url) && <span data-testid=\"photo-fresh\" style={{ position: \"absolute\", insetInlineStart: 4, bottom: 4, fontSize: 9.5, fontWeight: 800, background: C.gaugeBg, color: C.gaugeInk, borderRadius: 5, padding: \"0 5px\" }}>✓</span>}\n              </div>\n              ))}\n              {pUps.map((u) => {\n                const bad = u.stage === \"err\";\n                return (\n                  <div key={u.id} data-testid=\"photo-uploading\" title={u.error || u.file.name} style={{ position: \"relative\", width: 72, height: 72, borderRadius: 8, overflow: \"hidden\", border: `1px solid ${bad ? C.red : C.line}` }}>\n                    <img src={u.preview} alt=\"\" style={{ width: \"100%\", height: \"100%\", objectFit: \"cover\", display: \"block\" }} />\n                    <div style={{ position: \"absolute\", inset: 0, background: bad ? \"rgba(120,20,12,0.55)\" : \"rgba(7,32,47,0.45)\", display: \"grid\", placeItems: \"center\" }}>\n                      <div role=\"progressbar\" aria-valuemin={0} aria-valuemax={100} aria-valuenow={u.pct} style={{ width: 44, height: 44, borderRadius: \"50%\", background: bad ? C.red : `conic-gradient(${C.signal} ${u.pct}%, rgba(255,255,255,0.28) 0)`, display: \"grid\", placeItems: \"center\", boxShadow: \"0 2px 8px rgba(0,0,0,0.25)\" }}>\n                        <b style={{ width: 31, height: 31, borderRadius: \"50%\", background: \"rgba(7,32,47,0.85)\", color: \"#fff\", fontSize: 10, fontWeight: 800, display: \"grid\", placeItems: \"center\" }}>{bad ? \"!\" : `${u.pct}%`}</b>\n                      </div>\n                    </div>\n                    {bad && <button type=\"button\" data-testid=\"photo-retry\" onClick={() => sendPhoto(u.id, u.file)} style={{ position: \"absolute\", left: \"50%\", bottom: 3, transform: \"translateX(-50%)\", border: \"none\", borderRadius: 6, padding: \"1px 7px\", background: \"#fff\", color: C.ink, fontSize: 10, fontWeight: 800, cursor: \"pointer\" }}>{say4(\"重试\", \"Retry\", \"Tekrar\", \"إعادة\")}</button>}\n                    <button type=\"button\" aria-label={say4(\"移除\", \"Remove\", \"Kaldır\", \"إزالة\")} onClick={() => dropPhotoUp(u.id)} style={{ position: \"absolute\", top: 3, insetInlineEnd: 3, width: 18, height: 18, borderRadius: \"50%\", border: \"none\", background: \"rgba(0,0,0,0.55)\", color: \"#fff\", cursor: \"pointer\", display: \"grid\", placeItems: \"center\", padding: 0 }}><X size={11} /></button>\n                  </div>\n                );\n              })}\n              {Array.from({ length: Math.max(0, requirements.minPhotos - photos.length - pUps.length) }, (_, i) => i).map((i) => (\n                <label key={i} style={{\n                  width: 72, height: 72, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: \"flex\",\n                  flexDirection: \"column\", alignItems: \"center\", justifyContent: \"center\", gap: 4, cursor: \"pointer\", color: C.muted,\n                }}>\n                  <ImagePlus size={20} />\n                  <span style={{ fontSize: 10 }}>{cascadeLabel(\"添加\", \"Add\")}</span>\n                  <input type=\"file\" accept=\"image/jpeg,image/png,image/webp\" style={{ display: \"none\" }} onChange={handlePhotoSelect} multiple />\n                </label>\n              ))}\n            </div>\n            {pUps.length > 0 && (\n              <div data-testid=\"photo-count\" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: C.muted, marginTop: 8 }}>\n                {say4(`已上传 ${photos.length} / ${requirements.minPhotos}`, `${photos.length} of ${requirements.minPhotos} uploaded`, `${photos.length} / ${requirements.minPhotos} yüklendi`, `تم رفع ${photos.length} من ${requirements.minPhotos}`)}\n                {photoBusy ? ` · ${say4(\"上传中…\", \"uploading…\", \"yükleniyor…\", \"جارٍ الرفع…\")}` : \"\"}\n                {pUps.some((u) => u.stage === \"err\") && <span style={{ display: \"block\", color: C.redInk, marginTop: 2 }}>{pUps.find((u) => u.stage === \"err\").error}</span>}\n              </div>\n            )}\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-photo-progress-pie`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
