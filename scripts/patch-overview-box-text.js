#!/usr/bin/env node
/**
 * Dashboard "Leap is looking for" box: the car names were invisible (patch-overview-box-text). Supplier portal only. Run after patch-supplier-devices.
 *  The dashboard turns dark text white for its navy boxes; this box is white, so its car names and title came out white on white.
 *  It now uses its own navy and grey.
 *   node scripts/patch-overview-box-text.js            dry run
 *   node scripts/patch-overview-box-text.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/OpportunitiesPage.jsx", "what": "the box's text in its own navy and grey", "done": "patch-overview-box-text", "pairs": [["export function OpportunitiesBox({ onOpen, onPickBrands }) {\n  const { lang } = useLang();\n  const font = useBodyFont();\n  const { data } = useGaps();\n  if (!data) return null;\n  const shell = { ...font, background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 13, padding: \"12px 16px\", boxShadow: \"0 1px 2px rgba(11,49,70,0.06)\" };\n  if (!data.mainBrands.length) {\n    return (\n      <div data-testid=\"opportunities-box\" style={{ ...shell, display: \"flex\", gap: 12, alignItems: \"center\", flexWrap: \"wrap\", border: `2px dashed ${C.lineStrong}` }}>\n        <div style={{ flex: \"1 1 300px\", fontSize: 13, color: C.muted }}><b style={{ color: C.ink }}>🔍 {say(lang, \"Leap 正在寻找的车型\", \"Leap is looking for\", \"Leap'in aradığı modeller\", \"تبحث Leap عن\")}</b><br />{say(lang, \"选择您供应配件的汽车品牌，我们会告诉您买家需要哪些车型。\", \"Pick the car brands you sell parts for, and we'll show you which models buyers want.\", \"Parça sattığınız araç markalarını seçin, alıcıların hangi modelleri aradığını gösterelim.\", \"اختر ماركات السيارات التي تبيع قطعها، وسنريك الموديلات التي يطلبها المشترون.\")}</div>\n        <button type=\"button\" onClick={onPickBrands} style={{ ...font, height: 34, padding: \"0 14px\", borderRadius: 9, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: \"pointer\" }}>{say(lang, \"选择主营品牌\", \"Pick my main brands\", \"Ana markalarımı seç\", \"اختر ماركاتي الرئيسية\")}</button>\n      </div>\n    );\n  }\n  const top = data.brands.flatMap((b) => b.models.map((m) => ({ ...m, brandLabel: nameOf(lang, b) }))).slice(0, 3);\n  if (!top.length) return null;\n  return (\n    <div data-testid=\"opportunities-box\" style={shell}>\n      <div style={{ display: \"flex\", alignItems: \"center\", gap: 10 }}>\n        <b style={{ fontSize: 14, color: C.ink }}>🔍 {say(lang, \"Leap 正在寻找的车型\", \"Leap is looking for\", \"Leap'in aradığı modeller\", \"تبحث Leap عن\")}</b>\n        <button type=\"button\" onClick={onOpen} style={{ ...font, marginInlineStart: \"auto\", border: \"none\", background: \"none\", color: C.torque, fontWeight: 800, fontSize: 12.5, cursor: \"pointer\" }}>{say(lang, `查看全部 ${data.totals.models} 个 →`, `See all ${data.totals.models} →`, `Tümünü gör (${data.totals.models}) →`, `عرض الكل (${data.totals.models}) ←`)}</button>\n      </div>\n      <div style={{ display: \"flex\", flexDirection: \"column\", gap: 6, marginTop: 8 }}>\n        {top.map((m) => (\n          <div key={m.id} style={{ display: \"flex\", gap: 8, alignItems: \"center\", flexWrap: \"wrap\", fontSize: 13 }}>\n            <KindPill lang={lang} m={m} small />\n            <span style={{ fontWeight: 700, color: C.ink }}>{m.brandLabel} {nameOf(lang, m)}</span>\n            {m.demand.garage > 0 && <span style={{ color: C.muted }}>· {say(lang, `${m.demand.garage} 位买家`, `${m.demand.garage} buyers`, `${m.demand.garage} alıcı`, `${m.demand.garage} مشترٍ`)}</span>}\n          </div>\n        ))}\n      </div>\n    </div>\n  );\n}\n\n", "// patch-overview-box-text: the dashboard turns the usual dark text (C.ink) white and the grey (C.muted) pale for its navy boxes; this box is\n// white, so it uses its own navy and grey (the car names were invisible)\nconst INK = \"#0B3146\";\nconst MUTED = \"#5B6470\";\nexport function OpportunitiesBox({ onOpen, onPickBrands }) {\n  const { lang } = useLang();\n  const font = useBodyFont();\n  const { data } = useGaps();\n  if (!data) return null;\n  const shell = { ...font, background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 13, padding: \"12px 16px\", boxShadow: \"0 1px 2px rgba(11,49,70,0.06)\" };\n  if (!data.mainBrands.length) {\n    return (\n      <div data-testid=\"opportunities-box\" style={{ ...shell, display: \"flex\", gap: 12, alignItems: \"center\", flexWrap: \"wrap\", border: `2px dashed ${C.lineStrong}` }}>\n        <div style={{ flex: \"1 1 300px\", fontSize: 13, color: MUTED }}><b style={{ color: INK }}>🔍 {say(lang, \"Leap 正在寻找的车型\", \"Leap is looking for\", \"Leap'in aradığı modeller\", \"تبحث Leap عن\")}</b><br />{say(lang, \"选择您供应配件的汽车品牌，我们会告诉您买家需要哪些车型。\", \"Pick the car brands you sell parts for, and we'll show you which models buyers want.\", \"Parça sattığınız araç markalarını seçin, alıcıların hangi modelleri aradığını gösterelim.\", \"اختر ماركات السيارات التي تبيع قطعها، وسنريك الموديلات التي يطلبها المشترون.\")}</div>\n        <button type=\"button\" onClick={onPickBrands} style={{ ...font, height: 34, padding: \"0 14px\", borderRadius: 9, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: \"pointer\" }}>{say(lang, \"选择主营品牌\", \"Pick my main brands\", \"Ana markalarımı seç\", \"اختر ماركاتي الرئيسية\")}</button>\n      </div>\n    );\n  }\n  const top = data.brands.flatMap((b) => b.models.map((m) => ({ ...m, brandLabel: nameOf(lang, b) }))).slice(0, 3);\n  if (!top.length) return null;\n  return (\n    <div data-testid=\"opportunities-box\" style={shell}>\n      <div style={{ display: \"flex\", alignItems: \"center\", gap: 10 }}>\n        <b style={{ fontSize: 14, color: INK }}>🔍 {say(lang, \"Leap 正在寻找的车型\", \"Leap is looking for\", \"Leap'in aradığı modeller\", \"تبحث Leap عن\")}</b>\n        <button type=\"button\" onClick={onOpen} style={{ ...font, marginInlineStart: \"auto\", border: \"none\", background: \"none\", color: C.torque, fontWeight: 800, fontSize: 12.5, cursor: \"pointer\" }}>{say(lang, `查看全部 ${data.totals.models} 个 →`, `See all ${data.totals.models} →`, `Tümünü gör (${data.totals.models}) →`, `عرض الكل (${data.totals.models}) ←`)}</button>\n      </div>\n      <div style={{ display: \"flex\", flexDirection: \"column\", gap: 6, marginTop: 8 }}>\n        {top.map((m) => (\n          <div key={m.id} style={{ display: \"flex\", gap: 8, alignItems: \"center\", flexWrap: \"wrap\", fontSize: 13 }}>\n            <KindPill lang={lang} m={m} small />\n            <span style={{ fontWeight: 700, color: INK }}>{m.brandLabel} {nameOf(lang, m)}</span>\n            {m.demand.garage > 0 && <span style={{ color: MUTED }}>· {say(lang, `${m.demand.garage} 位买家`, `${m.demand.garage} buyers`, `${m.demand.garage} alıcı`, `${m.demand.garage} مشترٍ`)}</span>}\n          </div>\n        ))}\n      </div>\n    </div>\n  );\n}\n\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-overview-box-text`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Build the supplier portal (cd apps\\supplier-portal, npm run build), push and deploy as usual.");
