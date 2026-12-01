#!/usr/bin/env node
/**
 * Car photos on "Leap is looking for" and navy Opportunities cards (patch-gap-car-photos). API + supplier portal. No migration.
 *  - API: each gap model now carries its photo: the model's photo from the vehicle catalogue, else its newest generation's.
 *  - Dashboard box: the car photo beside the brand and model name (brand logo on its corner; no photo = the brand logo). The status
 *    ("Few parts · 1", "No supplier yet", "Leap is hiring") moves to the bottom, beside "+ Add parts".
 *  - Opportunities page: the cards are navy, with the same car photo; labels, categories, Leap's note, numbers, demand bar,
 *    "Add parts for this model" and "I can supply this" (its note box opens inside the card) all stay.
 * Run after patch-drop-change-brands.
 *   node scripts/patch-gap-car-photos.js            dry run
 *   node scripts/patch-gap-car-photos.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/supplierGaps/gaps.js", "what": "model photo (or its newest generation's)", "done": "patch-gap-car-photos", "pairs": [["       gen.y0, gen.y1, gen.open_end,\n", "       gen.y0, gen.y1, gen.open_end,\n       COALESCE(NULLIF(m.photo_url, ''), (SELECT g3.photo_url FROM vehicle_generations g3 WHERE g3.model_id = m.id AND COALESCE(g3.photo_url, '') <> ''\n          ORDER BY g3.year_start DESC NULLS LAST, g3.sort_order DESC LIMIT 1)) AS model_photo,      -- patch-gap-car-photos: the model's photo, else its newest generation's\n", false], ["    id: r.id, name: r.name, nameAr: r.name_ar || null, nameZh: r.name_zh || null, years,\n", "    id: r.id, name: r.name, nameAr: r.name_ar || null, nameZh: r.name_zh || null, years,\n    photoUrl: r.model_photo || null,      // patch-gap-car-photos\n", false]]}, {"file": "apps/supplier-portal/src/OpportunitiesPage.jsx", "what": "car photos; status beside Add parts; navy Opportunities cards", "done": "patch-gap-car-photos", "pairs": [["const addParts = (m) =>", "// patch-gap-car-photos: the car's photo (the model's, else its newest generation's) with the brand logo on its corner; no photo = the brand logo\nconst imgSrc = (u) => (/^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);\nexport function CarPhoto({ photo, brandPhoto, brandLabel, size = 96 }) {\n  const [bad, setBad] = useState(false);\n  const [badLogo, setBadLogo] = useState(false);\n  const h = Math.round(size * 0.65);\n  const logo = (s, fs) => (brandPhoto && !badLogo\n    ? <img src={imgSrc(brandPhoto)} alt=\"\" onError={() => setBadLogo(true)} style={{ width: s, height: s, objectFit: \"contain\" }} />\n    : <span style={{ fontSize: fs, fontWeight: 800, color: \"#0B3146\" }}>{initials(brandLabel)}</span>);\n  if (!photo || bad) return <span data-testid=\"car-photo-none\" style={{ width: size, height: h, borderRadius: 10, background: \"#fff\", display: \"grid\", placeItems: \"center\", flex: \"none\" }}>{logo(Math.round(h * 0.62), 18)}</span>;\n  return (\n    <span data-testid=\"car-photo\" style={{ position: \"relative\", width: size, height: h, borderRadius: 10, background: \"linear-gradient(180deg, #F4F6F9, #DCE2E9)\", display: \"grid\", placeItems: \"center\", flex: \"none\" }}>\n      <img src={imgSrc(photo)} alt=\"\" loading=\"lazy\" onError={() => setBad(true)} style={{ width: \"92%\", height: \"88%\", objectFit: \"contain\", borderRadius: 8 }} />\n      <span style={{ position: \"absolute\", insetInlineStart: -6, bottom: -6, width: 26, height: 26, borderRadius: 7, background: \"#fff\", border: \"2px solid #0B3146\", display: \"grid\", placeItems: \"center\", overflow: \"hidden\" }}>{logo(18, 9.5)}</span>\n    </span>\n  );\n}\nconst addParts = (m) =>", false], ["              <div style={{ display: \"flex\", alignItems: \"center\", gap: 10 }}>\n                <span style={{ width: 34, height: 34, borderRadius: 9, background: \"#fff\", color: \"#0B3146\", display: \"grid\", placeItems: \"center\", fontSize: 12.5, fontWeight: 800, flex: \"none\", overflow: \"hidden\" }}>\n                  {m.brandPhoto ? <img src={/^https?:/.test(m.brandPhoto) ? m.brandPhoto : `${API_BASE_URL}${m.brandPhoto}`} alt=\"\" style={{ width: 28, height: 28, objectFit: \"contain\" }} /> : initials(m.brandLabel)}\n                </span>\n                <div style={{ minWidth: 0, flex: 1 }}>\n                  <div style={{ fontSize: 14.5, fontWeight: 800, color: \"#fff\", lineHeight: 1.2, overflow: \"hidden\", textOverflow: \"ellipsis\", whiteSpace: \"nowrap\" }} title={`${m.brandLabel} ${nameOf(lang, m)}`}>{m.brandLabel} {nameOf(lang, m)}</div>\n                  {m.years && <div style={{ fontSize: 11.5, color: ON_NAVY }}>{m.years}</div>}\n                </div>\n                {hire\n                  ? <span style={{ display: \"inline-flex\", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: \"2px 9px\", background: C.signal, color: C.onSignal, whiteSpace: \"nowrap\" }}>★ {say(lang, \"招募中\", \"Hiring\", \"Aranıyor\", \"مطلوب\")}</span>\n                  : <KindPill lang={lang} m={m} small />}\n              </div>\n", "              <div style={{ display: \"flex\", alignItems: \"center\", gap: 12, marginBottom: 4 }}>      {/* patch-gap-car-photos */}\n                <CarPhoto photo={m.photoUrl} brandPhoto={m.brandPhoto} brandLabel={m.brandLabel} />\n                <div style={{ minWidth: 0, flex: 1 }}>\n                  <div style={{ fontSize: 15, fontWeight: 800, color: \"#fff\", lineHeight: 1.2, overflow: \"hidden\", textOverflow: \"ellipsis\", whiteSpace: \"nowrap\" }} title={`${m.brandLabel} ${nameOf(lang, m)}`}>{m.brandLabel} {nameOf(lang, m)}</div>\n                  {m.years && <div style={{ fontSize: 11.5, color: ON_NAVY }}>{m.years}</div>}\n                </div>\n              </div>\n", false], ["              <div style={{ display: \"flex\", alignItems: \"center\", gap: 8, marginTop: \"auto\" }}>\n                {won ? <span style={{ fontSize: 11, fontWeight: 700, color: \"#8FE0BE\" }}>", "              <div style={{ display: \"flex\", alignItems: \"center\", gap: 8, flexWrap: \"wrap\", marginTop: \"auto\" }}>\n                {won ? <span style={{ flexBasis: \"100%\", fontSize: 11, fontWeight: 700, color: \"#8FE0BE\" }}>", false], [": hire && m.hiring.bonus ? <span style={{ fontSize: 11, fontWeight: 700, color: C.signal }}>", ": hire && m.hiring.bonus ? <span style={{ flexBasis: \"100%\", fontSize: 11, fontWeight: 700, color: C.signal }}>", false], ["                <button type=\"button\" data-testid=\"opportunities-add\" onClick", "                <KindPill lang={lang} m={m} />      {/* patch-gap-car-photos: the status beside \"+ Add parts\" */}\n                <button type=\"button\" data-testid=\"opportunities-add\" onClick", false], ["<div key={m.id} data-testid=\"gap-card\" style={{ position: \"relative\", background: m.hiring ? \"#FFFCF2\" : \"#fff\", border: m.hiring ? `2px solid ${C.signal}` : `1px solid ${C.line}`, borderRadius: 12, padding: \"12px 14px\", display: \"flex\", flexDirection: \"column\", gap: 8 }}>\n                  <div><div style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>{nameOf(lang, b)} {nameOf(lang, m)}</div><div style={{ fontSize: 12, color: C.muted }}>{m.years}</div></div>", "<div key={m.id} data-testid=\"gap-card\" data-gap-card=\"\" style={{ position: \"relative\", overflow: \"hidden\", color: \"#fff\", borderRadius: 13, padding: \"12px 14px\", display: \"flex\", flexDirection: \"column\", gap: 9,\n                  background: m.hiring ? \"linear-gradient(150deg, #2A2A1A, #0B3146 45%, #1F5574)\" : \"linear-gradient(150deg, #07202F, #0B3146 55%, #1F5574)\",\n                  border: m.hiring ? \"1.5px solid rgba(249,179,23,0.75)\" : \"1px solid rgba(255,255,255,0.06)\", boxShadow: \"0 1px 3px rgba(11,49,70,0.12), 0 6px 16px rgba(11,49,70,0.16)\" }}>\n                  {/* patch-gap-car-photos: navy card with the car's photo */}\n                  {m.hiring && <span aria-hidden style={{ position: \"absolute\", insetInlineEnd: -50, top: -50, width: 180, height: 180, borderRadius: \"50%\", background: \"radial-gradient(circle, rgba(249,179,23,0.25), rgba(249,179,23,0) 70%)\", pointerEvents: \"none\" }} />}\n                  <div style={{ position: \"relative\", display: \"flex\", alignItems: \"center\", gap: 12, marginBottom: 4 }}>\n                    <CarPhoto photo={m.photoUrl} brandPhoto={b.photoUrl} brandLabel={nameOf(lang, b)} />\n                    <div style={{ minWidth: 0 }}><div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.2, color: \"#fff\" }}>{nameOf(lang, b)} {nameOf(lang, m)}</div><div style={{ fontSize: 11.5, color: \"#9FB4C3\" }}>{m.years}</div></div>\n                  </div>", false], ["background: c.n ? C.gaugeBg : C.redBg, color: c.n ? C.gaugeInk : C.redInk, textDecoration", "background: c.n ? \"rgba(30,157,107,0.22)\" : \"rgba(192,54,44,0.25)\", color: c.n ? \"#8FE0BE\" : \"#FFB4AC\", textDecoration", false], ["{m.hiring && m.hiring.note && <div style={{ fontSize: 12, color: C.amberInk, fontWeight: 600 }}>", "{m.hiring && m.hiring.note && <div style={{ fontSize: 12, color: \"#FFD36B\", fontWeight: 600, fontStyle: \"italic\" }}>", false], ["    <div style={{ background: C.canvas, borderRadius: 8, padding: \"5px 6px\", textAlign: \"center\" }}>\n      <div style={{ fontFamily: \"'JetBrains Mono', monospace\", fontWeight: 800, fontSize: 14, color: C.ink }}>{n}</div>\n      <div style={{ fontSize: 10, color: C.muted }}>{label}</div>", "    <div style={{ background: \"rgba(255,255,255,0.08)\", border: \"1px solid rgba(255,255,255,0.1)\", borderRadius: 8, padding: \"5px 6px\", textAlign: \"center\" }}>\n      <div style={{ fontFamily: \"'JetBrains Mono', monospace\", fontWeight: 800, fontSize: 15, color: \"#fff\" }}>{n}</div>\n      <div style={{ fontSize: 10, color: \"#9FB4C3\" }}>{label}</div>", false], ["{m.demand.emptySearches > 0 && <div style={{ fontSize: 11.5, fontWeight: 700, color: C.redInk }}>", "{m.demand.emptySearches > 0 && <div style={{ fontSize: 11.5, fontWeight: 700, color: \"#FFB4AC\" }}>", false], ["<div style={{ height: 6, borderRadius: 99, background: \"#E8EBEF\", overflow: \"hidden\" }} title=\"demand\"><div style={{ height: \"100%\", width: `${Math.round((m.demand.garage / maxGarage) * 100)}%`, background: C.red }} /></div>", "<div style={{ height: 5, borderRadius: 99, background: \"rgba(255,255,255,0.12)\", overflow: \"hidden\" }} title=\"demand\"><div style={{ height: \"100%\", width: `${Math.round((m.demand.garage / maxGarage) * 100)}%`, background: \"linear-gradient(90deg, #F9B317, #FFD36B)\" }} /></div>", false], ["style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", color: C.ink, fontSize: 12, fontWeight: 800, cursor: \"pointer\" }}>{say(lang, \"我能供应\"", "style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.28)\", background: \"rgba(255,255,255,0.08)\", color: \"#fff\", fontSize: 12, fontWeight: 800, cursor: \"pointer\" }}>{say(lang, \"我能供应\"", false], ["{m.leadSentAt ? <span style={{ fontSize: 11.5, fontWeight: 700, color: C.gaugeInk, alignSelf: \"center\" }}>", "{m.leadSentAt ? <span style={{ fontSize: 11.5, fontWeight: 700, color: \"#8FE0BE\", alignSelf: \"center\" }}>", false], ["<div style={{ borderTop: `1px dashed ${C.line}`, paddingTop: 8 }}>", "<div style={{ position: \"relative\", borderTop: \"1px dashed rgba(255,255,255,0.2)\", paddingTop: 8 }}>", false], ["style={{ ...font, width: \"100%\", boxSizing: \"border-box\", border: `1px solid ${C.line}`, borderRadius: 8, padding: \"7px 9px\", fontSize: 13 }} />", "style={{ ...font, width: \"100%\", boxSizing: \"border-box\", border: \"1px solid rgba(255,255,255,0.25)\", background: \"rgba(255,255,255,0.08)\", color: \"#fff\", borderRadius: 8, padding: \"7px 9px\", fontSize: 13 }} />", false], ["{leadError && <div style={{ fontSize: 12, color: C.redInk }}>{leadError}</div>}", "{leadError && <div style={{ fontSize: 12, color: \"#FFB4AC\" }}>{leadError}</div>}", false], ["onClick={() => sendLead(m)} style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: \"none\", background: C.navy, color: \"#fff\",", "onClick={() => sendLead(m)} style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: \"none\", background: C.signal, color: C.onSignal,", false], ["onClick={() => setOpenLead(null)} style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 12,", "onClick={() => setOpenLead(null)} style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.28)\", background: \"rgba(255,255,255,0.08)\", color: \"#fff\", fontSize: 12,", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-gap-car-photos`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Build the supplier portal (cd apps\\supplier-portal, npm run build), push and deploy as usual (it restarts the API).");
