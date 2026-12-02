#!/usr/bin/env node
/**
 * Moderation: check every photo and the video, with zoom (patch-moderation-media-zoom). Admin portal only. Needs patch-admin-video-muted first.
 *  - The review box shows every photo and the video as 96 px tiles (the video with its length).
 *  - Pointing at one opens a big square preview beside it; the video plays there (muted, looping).
 *  - A click opens it full screen: arrows (or the arrow keys) go through all of them, Esc closes; the video has its controls there.
 *  - A line says "4 photos (4 needed)" and "video 6.4 s (max 8 s)", red when something is missing or too long; a missing
 *    mandatory video is a red "No video" tile.
 *   node scripts/patch-moderation-media-zoom.js            dry run
 *   node scripts/patch-moderation-media-zoom.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/admin-dashboard/src/App.jsx", "what": "Moderation: all photos and the video, zoom on hover, full screen", "done": "patch-moderation-media-zoom", "pairs": [["import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, createContext, useContext } from \"react\";\n", "import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, createContext, useContext } from \"react\";\nimport { createPortal } from \"react-dom\";      // patch-moderation-media-zoom\n", false], ["function ModerationPage({ onSessionExpired }) {\n", "// patch-moderation-media-zoom: in Moderation, every photo and the video as 96 px tiles. Pointing at one opens a big square preview beside it\n// (the video plays there, muted, looping); a click opens it full screen, with arrows (and the keys) through all of them. A line says whether\n// the photos and the video are all there; a missing mandatory video is a red tile.\nfunction ModerationMedia({ images = [], videoUrl = null, minPhotos = 4, videoRequired = true, maxSeconds = 8 }) {\n  const full = (u) => (/^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);\n  const items = [...images.map((u, i) => ({ kind: \"photo\", src: full(u), label: `Photo ${i + 1}` })), ...(videoUrl ? [{ kind: \"video\", src: full(videoUrl), label: \"Video\" }] : [])];\n  const [hover, setHover] = useState(null);      // { i, x, y }\n  const [open, setOpen] = useState(null);      // index shown full screen\n  const [dur, setDur] = useState(null);\n  const ZW = 440;\n  useEffect(() => {\n    if (open === null) return undefined;\n    const onKey = (e) => {\n      if (e.key === \"Escape\") setOpen(null);\n      if (e.key === \"ArrowRight\") setOpen((o) => (o + 1) % items.length);\n      if (e.key === \"ArrowLeft\") setOpen((o) => (o - 1 + items.length) % items.length);\n    };\n    document.addEventListener(\"keydown\", onKey);\n    return () => document.removeEventListener(\"keydown\", onKey);\n  }, [open, items.length]);\n  const enter = (i, e) => {\n    const r = e.currentTarget.getBoundingClientRect();\n    let x = r.right + 14; if (x + ZW > window.innerWidth - 8) x = Math.max(8, r.left - ZW - 14);\n    const y = Math.min(Math.max(8, r.top - 160), window.innerHeight - ZW - 10);\n    setHover({ i, x, y });\n  };\n  const okPhotos = images.length >= minPhotos;\n  const longVideo = dur != null && dur > maxSeconds + 0.05;\n  const chip = (ok, text) => <span style={{ ...body, fontSize: 11.5, fontWeight: 700, borderRadius: 999, padding: \"2px 9px\", border: `1px solid ${ok ? \"#9BD8BE\" : \"#F0B8B2\"}`, background: ok ? \"#E3F4EC\" : \"#FAE6E4\", color: ok ? \"#13714B\" : \"#A82E25\" }}>{ok ? \"✓ \" : \"⚠ \"}{text}</span>;\n  const tile = { position: \"relative\", width: 96, height: 96, borderRadius: 10, overflow: \"hidden\", border: \"2px solid #fff\", boxShadow: \"0 1px 3px rgba(0,0,0,0.15)\", cursor: \"zoom-in\", flex: \"none\", padding: 0, background: \"#DDE5EB\" };\n  const h = hover && items[hover.i];\n  const o = open !== null && items[open];\n  const navBtn = { width: 44, height: 44, borderRadius: \"50%\", border: \"none\", background: \"#fff\", fontSize: 18, fontWeight: 800, cursor: \"pointer\", flex: \"none\" };\n  return (\n    <div data-testid=\"moderation-media\" style={{ marginBottom: 12 }}>\n      <div style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\" }}>\n        {items.map((it, i) => (\n          <button key={it.src} type=\"button\" data-testid={it.kind === \"video\" ? \"media-video\" : \"media-photo\"} aria-label={`${it.label}: zoom`}\n            onMouseEnter={(e) => enter(i, e)} onMouseLeave={() => setHover(null)} onClick={() => { setHover(null); setOpen(i); }}\n            style={tile}>\n            {it.kind === \"photo\"\n              ? <img src={it.src} alt=\"\" style={{ width: \"100%\", height: \"100%\", objectFit: \"cover\", display: \"block\" }} />\n              : <video src={it.src} muted playsInline preload=\"metadata\" onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} style={{ width: \"100%\", height: \"100%\", objectFit: \"cover\", display: \"block\", background: \"#000\" }} />}\n            <span style={{ ...body, position: \"absolute\", left: 5, top: 5, fontSize: 10, fontWeight: 800, color: \"#fff\", background: \"rgba(7,32,47,0.7)\", borderRadius: 6, padding: \"0 5px\" }}>{it.kind === \"video\" ? \"▶\" : i + 1}</span>\n            {it.kind === \"video\" && <span style={{ position: \"absolute\", inset: 0, display: \"grid\", placeItems: \"center\" }}><span style={{ width: 34, height: 34, borderRadius: \"50%\", background: \"rgba(249,179,23,0.95)\", display: \"grid\", placeItems: \"center\", fontSize: 13, color: \"#1a1200\" }}>▶</span></span>}\n            {it.kind === \"video\" && dur != null && <span style={{ ...body, position: \"absolute\", right: 5, bottom: 5, fontSize: 10, fontWeight: 800, color: \"#fff\", background: \"rgba(0,0,0,0.6)\", borderRadius: 6, padding: \"0 5px\" }}>{dur.toFixed(1)} s</span>}\n          </button>\n        ))}\n        {!videoUrl && videoRequired && <div data-testid=\"media-no-video\" style={{ ...body, width: 96, height: 96, borderRadius: 10, border: `1.5px dashed ${C.red}`, background: \"#FFF5F4\", display: \"grid\", placeItems: \"center\", textAlign: \"center\", fontSize: 11, fontWeight: 700, color: \"#A82E25\" }}>No video<br />(mandatory)</div>}\n      </div>\n      <div style={{ display: \"flex\", gap: 8, flexWrap: \"wrap\", alignItems: \"center\", marginTop: 10 }}>\n        {chip(okPhotos, `${images.length} photo${images.length === 1 ? \"\" : \"s\"} (${minPhotos} needed)`)}\n        {videoUrl ? chip(!longVideo, dur != null ? `video ${dur.toFixed(1)} s (max ${maxSeconds} s)` : \"video\") : chip(!videoRequired, videoRequired ? \"no video (mandatory)\" : \"no video\")}\n        <span style={{ ...body, fontSize: 11.5, color: C.muted, fontWeight: 600 }}>Point to zoom · click for full screen</span>\n      </div>\n      {h && createPortal(\n        <div data-testid=\"media-zoom\" style={{ position: \"fixed\", zIndex: 1000, left: hover.x, top: hover.y, width: ZW, height: ZW, borderRadius: 14, background: \"#fff\", boxShadow: \"0 18px 50px rgba(7,32,47,0.35)\", padding: 8, pointerEvents: \"none\", boxSizing: \"border-box\" }}>\n          {h.kind === \"photo\"\n            ? <img src={h.src} alt=\"\" style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", borderRadius: 10, background: C.canvas, display: \"block\" }} />\n            : <video src={h.src} autoPlay muted loop playsInline style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", borderRadius: 10, background: \"#000\", display: \"block\" }} />}\n          <span style={{ ...body, position: \"absolute\", left: 16, bottom: 16, fontSize: 11.5, fontWeight: 800, color: \"#fff\", background: \"rgba(7,32,47,0.75)\", borderRadius: 8, padding: \"3px 9px\" }}>{h.label}{h.kind === \"video\" ? \" · 🔇\" : \"\"}</span>\n        </div>, document.body)}\n      {o && createPortal(\n        <div data-testid=\"media-full\" role=\"dialog\" aria-modal=\"true\" onClick={() => setOpen(null)} style={{ position: \"fixed\", inset: 0, zIndex: 1001, background: \"rgba(7,20,30,0.88)\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", gap: 14, padding: 20 }}>\n          {items.length > 1 && <button type=\"button\" aria-label=\"Previous\" onClick={(e) => { e.stopPropagation(); setOpen((x) => (x - 1 + items.length) % items.length); }} style={navBtn}>←</button>}\n          <div onClick={(e) => e.stopPropagation()} style={{ width: \"min(80vw, 80vh, 760px)\", aspectRatio: \"1 / 1\", borderRadius: 14, overflow: \"hidden\", background: o.kind === \"video\" ? \"#000\" : \"#fff\" }}>\n            {o.kind === \"photo\"\n              ? <img src={o.src} alt=\"\" style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", display: \"block\" }} />\n              : <video key={o.src} src={o.src} autoPlay muted loop controls playsInline style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", display: \"block\" }} />}\n          </div>\n          {items.length > 1 && <button type=\"button\" aria-label=\"Next\" onClick={(e) => { e.stopPropagation(); setOpen((x) => (x + 1) % items.length); }} style={navBtn}>→</button>}\n          <button type=\"button\" aria-label=\"Close\" onClick={() => setOpen(null)} style={{ ...navBtn, position: \"absolute\", top: 20, right: 20 }}>✕</button>\n          <div style={{ ...body, position: \"absolute\", bottom: 22, left: \"50%\", transform: \"translateX(-50%)\", color: \"#fff\", fontSize: 13, fontWeight: 800 }}>{open + 1} of {items.length} · {o.label}</div>\n        </div>, document.body)}\n    </div>\n  );\n}\n\nfunction ModerationPage({ onSessionExpired }) {\n  const [mediaReq, setMediaReq] = useState({ minPhotos: 4, videoRequired: true, max: 8 });      // patch-moderation-media-zoom\n", false], ["    fetchProductRequirements().then((r) => setNameMins({ en: r.nameMinEn ?? 15, ar: r.nameMinAr ?? 15 })).catch(() => {});", "    fetchProductRequirements().then((r) => { setNameMins({ en: r.nameMinEn ?? 15, ar: r.nameMinAr ?? 15 }); setMediaReq({ minPhotos: Number(r.minPhotos) || 4, videoRequired: r.videoRequired !== false, max: Number(r.maxVideoDurationSeconds) || 8 }); }).catch(() => {});      // patch-moderation-media-zoom", false], ["                    {m.images && m.images.length > 0 && (\n                      <div style={{ display: \"flex\", gap: 8, marginBottom: 12 }}>\n                        {m.images.map((url, i) => (\n                          <img key={i} src={`${API_BASE_URL}${url}`} alt=\"\" style={{ width: 64, height: 64, borderRadius: 8, objectFit: \"cover\", border: `1px solid ${C.line}` }} />\n                        ))}\n                      </div>\n                    )}\n", "                    <ModerationMedia images={m.images || []} videoUrl={m.videoUrl || null} minPhotos={mediaReq.minPhotos} videoRequired={mediaReq.videoRequired} maxSeconds={mediaReq.max} />      {/* patch-moderation-media-zoom */}\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-moderation-media-zoom`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\admin-dashboard, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
