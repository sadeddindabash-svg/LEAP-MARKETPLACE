#!/usr/bin/env node
/* patch-supplier-join-logos: the ?join=1 welcome page: the LEAP animated logo beside "LEAP AUTO PARTS"; under the greeting, the six brands
 *   (Changan, Haval, Chery, Jetour, MG, Geely) as their logos from LEAP's brand list (Admin > vehicle brands; the name when no
 *   logo is uploaded) and a gold "50+ brands". Still one phone screen.
 *   Apply after patch-supplier-join-one-screen.
 *   node scripts/patch-supplier-join-logos.js            dry run
 *   node scripts/patch-supplier-join-logos.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/JoinWelcomeOneScreen.jsx", "what": "the LEAP logo beside the name; the brands as their logos", "done": "patch-supplier-join-logos", "pairs": [["import React from \"react\";\nimport { useLang } from \"./langContext\";", "import React, { useEffect, useState } from \"react\";\nimport { useLang } from \"./langContext\";\nimport { API_BASE_URL } from \"./auth\";      // patch-supplier-join-logos: the brand logos uploaded in LEAP (GET /fitment/brands, no login needed)\n\n// patch-supplier-join-logos: the six brands shown, in this order; each uses its logo from LEAP's brand list, or its name when no logo was uploaded\nconst SHOW_BRANDS = [\n  { key: \"changan\", zh: \"长安\", en: \"Changan\" }, { key: \"haval\", zh: \"哈弗\", en: \"Haval\" }, { key: \"chery\", zh: \"奇瑞\", en: \"Chery\" },\n  { key: \"jetour\", zh: \"捷途\", en: \"Jetour\" }, { key: \"mg\", zh: \"名爵\", en: \"MG\" }, { key: \"geely\", zh: \"吉利\", en: \"Geely\" },\n];\nconst logoSrc = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);\nfunction useBrandLogos() {\n  const [logos, setLogos] = useState({});\n  useEffect(() => {\n    let alive = true;\n    fetch(`${API_BASE_URL}/fitment/brands`).then((r) => (r.ok ? r.json() : [])).then((list) => {\n      if (!alive || !Array.isArray(list)) return;\n      const found = {};\n      for (const b of SHOW_BRANDS) {\n        const hit = list.find((x) => String(x.name || \"\").trim().toLowerCase() === b.key)\n          || list.find((x) => String(x.name || \"\").toLowerCase().replace(/[^a-z]/g, \"\").startsWith(b.key));\n        if (hit && hit.photoUrl) found[b.key] = logoSrc(hit.photoUrl);\n      }\n      setLogos(found);\n    }).catch(() => {});\n    return () => { alive = false; };\n  }, []);\n  return logos;\n}\nfunction BrandLogo({ b, src, lang }) {\n  const [bad, setBad] = useState(false);\n  return (\n    <span style={{ display: \"flex\", flexDirection: \"column\", alignItems: \"center\", gap: 3, minWidth: 0 }}>\n      <span style={{ width: 40, height: 40, borderRadius: \"50%\", background: \"#fff\", border: \"1.5px solid #E4E6EA\", boxShadow: \"0 2px 6px rgba(11,49,70,0.08)\", display: \"grid\", placeItems: \"center\", overflow: \"hidden\" }}>\n        {src && !bad\n          ? <img src={src} alt={b.en} loading=\"lazy\" onError={() => setBad(true)} style={{ width: \"72%\", height: \"72%\", objectFit: \"contain\" }} />\n          : <span style={{ fontSize: 11, fontWeight: 800, color: \"#0B3146\" }}>{lang === \"zh\" ? b.zh : b.en.slice(0, 3)}</span>}\n      </span>\n      <span style={{ fontSize: 10.5, fontWeight: 700, color: \"#0B3146\", whiteSpace: \"nowrap\" }}>{lang === \"zh\" ? b.zh : b.en}</span>\n    </span>\n  );\n}", false], ["            <span style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: \"0.16em\", color: GOLD }}>LEAP AUTO PARTS</span>", "            <span style={{ display: \"flex\", alignItems: \"center\", gap: 10 }}>\n              <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={40} height={40} style={{ display: \"block\", flex: \"none\" }} />{/* patch-supplier-join-logos: the LEAP animated logo (same as the login page) */}\n              <span style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: \"0.16em\", color: GOLD }}>LEAP AUTO PARTS</span>\n            </span>", false], ["          <div style={{ display: \"flex\", flexWrap: \"wrap\", gap: 6, marginTop: v(8, 1.3, 14) }}>\n            {t.brands.map((b, i) => <span key={b} style={{ fontSize: 12, fontWeight: 700, borderRadius: 999, padding: \"3px 10px\", background: i === t.brands.length - 1 ? GOLD : NAVY, color: i === t.brands.length - 1 ? NAVY : \"#fff\" }}>{b}</span>)}\n          </div>", "          <div data-testid=\"join-brand-logos\" style={{ display: \"grid\", gridTemplateColumns: \"repeat(7, minmax(0, 1fr))\", gap: 2, marginTop: v(8, 1.4, 14), paddingTop: v(8, 1.3, 12), borderTop: \"1px dashed #E4E6EA\" }}>\n            {SHOW_BRANDS.map((b) => <BrandLogo key={b.key} b={b} src={logos[b.key]} lang={lang} />)}\n            <span style={{ display: \"flex\", flexDirection: \"column\", alignItems: \"center\", gap: 3 }}>\n              <span style={{ width: 40, height: 40, borderRadius: \"50%\", background: GOLD, color: NAVY, display: \"grid\", placeItems: \"center\", fontSize: 13, fontWeight: 900 }}>50+</span>\n              <span style={{ fontSize: 10.5, fontWeight: 700, color: NAVY, whiteSpace: \"nowrap\" }}>{lang === \"zh\" ? \"品牌\" : \"brands\"}</span>\n            </span>\n          </div>", false], ["  const t = lang === \"zh\" ? TEXT.zh : TEXT.en;", "  const t = lang === \"zh\" ? TEXT.zh : TEXT.en;\n  const logos = useBrandLogos();      // patch-supplier-join-logos", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-join-logos`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
