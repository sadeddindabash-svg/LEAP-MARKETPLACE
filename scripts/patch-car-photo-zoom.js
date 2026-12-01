#!/usr/bin/env node
/**
 * Car photo zoom + bigger brand logo (patch-car-photo-zoom). Supplier portal only. Run after patch-car-photo-pop.
 *  Pointing at a car photo (dashboard box and Opportunities cards) opens a big preview beside it (340 px, with the car name and years);
 *  it closes when the mouse leaves or the page scrolls. On a phone: tap the photo to open, tap again to close.
 *  A car with no photo shows its brand logo twice as big in the same white box.
 *   node scripts/patch-car-photo-zoom.js            dry run
 *   node scripts/patch-car-photo-zoom.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/OpportunitiesPage.jsx", "what": "big preview on the car photo; brand logo twice as big", "done": "patch-car-photo-zoom", "pairs": [["export function CarPhoto({ photo, brandPhoto, brandLabel, size = 96 }) {\n  const [bad, setBad] = useState(false);\n  const [badLogo, setBadLogo] = useState(false);\n  const [pop, setPop] = useState(false);      // patch-car-photo-pop\n  const h = Math.round(size * 0.65);\n  const logo = (s, fs) => (brandPhoto && !badLogo\n    ? <img src={imgSrc(brandPhoto)} alt=\"\" onError={() => setBadLogo(true)} style={{ width: s, height: s, objectFit: \"contain\" }} />\n    : <span style={{ fontSize: fs, fontWeight: 800, color: \"#0B3146\" }}>{initials(brandLabel)}</span>);\n  if (!photo || bad) return <span data-testid=\"car-photo-none\" style={{ width: size, height: h, borderRadius: 10, background: \"#fff\", display: \"grid\", placeItems: \"center\", flex: \"none\" }}>{logo(Math.round(h * 0.62), 18)}</span>;\n  return (\n    <span data-testid=\"car-photo\" data-pop={pop ? \"1\" : \"0\"} style={{ position: \"relative\", width: size, height: h, borderRadius: 10, background: \"linear-gradient(180deg, #F4F6F9, #DCE2E9)\", display: \"block\", flex: \"none\", overflow: pop ? \"visible\" : \"hidden\" }}>\n      {/* patch-car-photo-pop: a cut-out car photo (transparent background) is drawn bigger than its light box, standing out of it with a\n          shadow; a normal photo (with its own background) fills the box instead. No brand logo on a car that has a photo. */}\n      <img src={imgSrc(photo)} alt=\"\" loading=\"lazy\" onError={() => setBad(true)} onLoad={(e) => setPop(isCutout(e.currentTarget))}\n        style={pop\n          ? { position: \"absolute\", left: \"50%\", bottom: -5, transform: \"translateX(-50%)\", width: Math.round(size * 1.25), height: Math.round(h * 1.2), objectFit: \"contain\", objectPosition: \"center bottom\", filter: \"drop-shadow(0 5px 6px rgba(0,0,0,0.35))\", pointerEvents: \"none\" }\n          : { display: \"block\", width: \"100%\", height: \"100%\", objectFit: \"cover\", borderRadius: 10 }} />\n    </span>\n  );\n}\n", "export function CarPhoto({ photo, brandPhoto, brandLabel, size = 96, title = \"\", sub = \"\" }) {\n  const [bad, setBad] = useState(false);\n  const [badLogo, setBadLogo] = useState(false);\n  const [pop, setPop] = useState(false);      // patch-car-photo-pop\n  const [zoom, setZoom] = useState(null);      // patch-car-photo-zoom: where the big preview opens, or null\n  const h = Math.round(size * 0.65);\n  useEffect(() => {      // the preview closes when the page scrolls\n    if (!zoom) return undefined;\n    const close = () => setZoom(null);\n    window.addEventListener(\"scroll\", close, true);\n    return () => window.removeEventListener(\"scroll\", close, true);\n  }, [zoom]);\n  if (!photo || bad) {\n    // patch-car-photo-zoom: the brand logo twice as big in the same white box\n    return (\n      <span data-testid=\"car-photo-none\" style={{ width: size, height: h, borderRadius: 10, background: \"#fff\", display: \"grid\", placeItems: \"center\", flex: \"none\" }}>\n        {brandPhoto && !badLogo\n          ? <img src={imgSrc(brandPhoto)} alt=\"\" onError={() => setBadLogo(true)} style={{ width: size - 14, height: h - 12, objectFit: \"contain\" }} />\n          : <span style={{ fontSize: 36, fontWeight: 800, color: \"#0B3146\" }}>{initials(brandLabel)}</span>}\n      </span>\n    );\n  }\n  const W = 340;\n  const open = (el) => {\n    const r = el.getBoundingClientRect();\n    const right = r.right + 12 + W <= window.innerWidth - 8;\n    const left = right ? r.right + 12 : Math.max(8, r.left - 12 - W);\n    const top = Math.max(8, Math.min(r.top - 20, window.innerHeight - 280));\n    setZoom({ left, top, origin: right ? \"top left\" : \"top right\" });\n  };\n  return (\n    <span data-testid=\"car-photo\" data-pop={pop ? \"1\" : \"0\"}\n      onPointerEnter={(e) => { if (e.pointerType === \"mouse\") open(e.currentTarget); }}\n      onPointerLeave={(e) => { if (e.pointerType === \"mouse\") setZoom(null); }}\n      onClick={(e) => { if (zoom && e.nativeEvent && e.nativeEvent.pointerType === \"mouse\") return; e.stopPropagation(); if (zoom) setZoom(null); else open(e.currentTarget); }}\n      style={{ position: \"relative\", width: size, height: h, borderRadius: 10, background: \"linear-gradient(180deg, #F4F6F9, #DCE2E9)\", display: \"block\", flex: \"none\", overflow: pop ? \"visible\" : \"hidden\", cursor: \"zoom-in\" }}>\n      {/* patch-car-photo-pop: a cut-out car photo (transparent background) is drawn bigger than its light box, standing out of it with a\n          shadow; a normal photo (with its own background) fills the box instead. No brand logo on a car that has a photo. */}\n      <img src={imgSrc(photo)} alt=\"\" loading=\"lazy\" onError={() => setBad(true)} onLoad={(e) => setPop(isCutout(e.currentTarget))}\n        style={pop\n          ? { position: \"absolute\", left: \"50%\", bottom: -5, transform: \"translateX(-50%)\", width: Math.round(size * 1.25), height: Math.round(h * 1.2), objectFit: \"contain\", objectPosition: \"center bottom\", filter: \"drop-shadow(0 5px 6px rgba(0,0,0,0.35))\", pointerEvents: \"none\" }\n          : { display: \"block\", width: \"100%\", height: \"100%\", objectFit: \"cover\", borderRadius: 10 }} />\n      {/* patch-car-photo-zoom: the big preview, on top of everything (pointing at the photo with a mouse, or a tap on a phone) */}\n      {zoom && createPortal(\n        <div data-testid=\"car-photo-zoom\" onClick={() => setZoom(null)} style={{ position: \"fixed\", zIndex: 2000, left: zoom.left, top: zoom.top, width: W, background: \"#fff\", borderRadius: 16, padding: \"10px 10px 12px\", boxShadow: \"0 20px 50px rgba(7,32,47,0.45), 0 2px 6px rgba(7,32,47,0.2)\", transformOrigin: zoom.origin, animation: \"leapZoomIn .14s ease-out\" }}>\n          <style>{\"@keyframes leapZoomIn{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-testid=car-photo-zoom]{animation:none!important}}\"}</style>\n          <div style={{ height: 200, borderRadius: 12, background: \"linear-gradient(180deg, #F4F6F9, #DCE2E9)\", display: \"grid\", placeItems: \"center\", overflow: \"hidden\" }}>\n            <img src={imgSrc(photo)} alt=\"\" style={pop ? { width: \"94%\", height: \"94%\", objectFit: \"contain\", filter: \"drop-shadow(0 10px 12px rgba(0,0,0,0.3))\" } : { width: \"100%\", height: \"100%\", objectFit: \"cover\" }} />\n          </div>\n          {(title || sub) && (\n            <div style={{ display: \"flex\", alignItems: \"baseline\", gap: 8, marginTop: 8, padding: \"0 4px\" }}>\n              <b style={{ fontSize: 15, fontWeight: 800, color: \"#0B3146\" }}>{title}</b><span style={{ fontSize: 12, color: \"#5B6470\" }}>{sub}</span>\n            </div>\n          )}\n        </div>, document.body)}\n    </span>\n  );\n}\n", false], ["import { tx, localeOf } from \"./i18n\";\n", "import { tx, localeOf } from \"./i18n\";\nimport { createPortal } from \"react-dom\";      // patch-car-photo-zoom\n", false], ["<CarPhoto photo={m.photoUrl} brandPhoto={m.brandPhoto} brandLabel={m.brandLabel} />", "<CarPhoto photo={m.photoUrl} brandPhoto={m.brandPhoto} brandLabel={m.brandLabel} title={`${m.brandLabel} ${nameOf(lang, m)}`} sub={m.years} />", false], ["<CarPhoto photo={m.photoUrl} brandPhoto={b.photoUrl} brandLabel={nameOf(lang, b)} />", "<CarPhoto photo={m.photoUrl} brandPhoto={b.photoUrl} brandLabel={nameOf(lang, b)} title={`${nameOf(lang, b)} ${nameOf(lang, m)}`} sub={m.years} />", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-car-photo-zoom`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Build the supplier portal (cd apps\\supplier-portal, npm run build), push and deploy as usual.");
