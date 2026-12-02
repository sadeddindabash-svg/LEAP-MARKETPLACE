#!/usr/bin/env node
/**
 * Verification documents: Business details and Contact person swap places (patch-verify-swap-boxes). Supplier portal only. Needs patch-main-categories first.
 *  - Business details: the left column under Business license, ending on the same line as Address and location (numbers, then Main categories, then Main brands).
 *  - Contact person: the full-width row at the bottom (name, role, mobile side by side).
 *  - Address and location: the map grows to fill the box; with no pin yet, a placeholder of the same size says how to set it.
 *   node scripts/patch-verify-swap-boxes.js            dry run
 *   node scripts/patch-verify-swap-boxes.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/VerificationPage.jsx", "what": "Business details and Contact person swapped; the map fills its box", "done": "patch-verify-swap-boxes", "pairs": [["          {/* the contact person (patch-verification-layout: fills the column, so it ends on the same line as Address and location) */}\n          <div style={{ ...card, flex: 1 }}>\n            {head(Phone, t.contactTitle, true)}      {/* patch-verify-contact-required */}\n            <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(180px, 1fr))\", gap: 12 }}>\n              {field(\"contactName\", t.contactName, \"\")}\n              {field(\"contactRole\", t.contactRole, \"\")}\n              {field(\"contactPhone\", t.contactPhone, \"+86 138 0000 0000\", { inputMode: \"tel\" })}\n            </div>\n            <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 6 }}>{t.phoneHint}</div>\n          </div>\n", "          {/* patch-verify-swap-boxes: the business details in the left column (where the contact person was); it fills the column, so it ends on the same line as Address and location */}\n          <div data-testid=\"business-details\" style={{ ...card, flex: 1 }}>\n            {head(Building2, t.businessTitle, true)}      {/* patch-verify-contact-required */}\n            <div style={{ display: \"flex\", flexDirection: \"column\", gap: 12 }}>\n              <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(130px, 1fr))\", gap: 12 }}>\n                {field(\"yearFounded\", t.yearFounded, \"2012\", { inputMode: \"numeric\" })}\n                {field(\"staffCount\", t.staffCount, \"25\", { inputMode: \"numeric\" })}\n                {field(\"warehouseSizeM2\", t.size, \"800\", { inputMode: \"numeric\" })}\n              </div>\n              <CategoryPicker value={form.mainCategories} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainCategories: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-categories */}\n              <BrandPicker value={form.mainBrands} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainBrands: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-brands */}\n            </div>\n          </div>\n", false], ["      {/* the business details (patch-verification-layout: the width of both columns; the numbers and categories on the left, the brands on the right) */}\n      <div data-testid=\"business-details\" style={card}>\n        {head(Building2, t.businessTitle, true)}      {/* patch-verify-contact-required */}\n        <div style={{ display: \"flex\", gap: 16, flexWrap: \"wrap\", alignItems: \"flex-start\" }}>\n          <div style={{ flex: \"1 1 420px\", minWidth: 0, display: \"flex\", flexDirection: \"column\", gap: 12 }}>\n            <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(130px, 1fr))\", gap: 12 }}>\n              {field(\"yearFounded\", t.yearFounded, \"2012\", { inputMode: \"numeric\" })}\n              {field(\"staffCount\", t.staffCount, \"25\", { inputMode: \"numeric\" })}\n              {field(\"warehouseSizeM2\", t.size, \"800\", { inputMode: \"numeric\" })}\n            </div>\n            <CategoryPicker value={form.mainCategories} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainCategories: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-categories */}\n          </div>\n          <div style={{ flex: \"1 1 420px\", minWidth: 0 }}>\n            <BrandPicker value={form.mainBrands} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainBrands: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-brands */}\n          </div>\n        </div>\n      </div>\n", "      {/* patch-verify-swap-boxes: the contact person, the width of both columns (where the business details were) */}\n      <div data-testid=\"contact-person\" style={card}>\n        {head(Phone, t.contactTitle, true)}      {/* patch-verify-contact-required */}\n        <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(180px, 1fr))\", gap: 12 }}>\n          {field(\"contactName\", t.contactName, \"\")}\n          {field(\"contactRole\", t.contactRole, \"\")}\n          {field(\"contactPhone\", t.contactPhone, \"+86 138 0000 0000\", { inputMode: \"tel\" })}\n        </div>\n        <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 6 }}>{t.phoneHint}</div>\n      </div>\n", false], ["          {/* the location */}\n          <div style={{ ...card, flex: 1 }}>\n", "          {/* the location */}\n          <div style={{ ...card, flex: 1, display: \"flex\", flexDirection: \"column\" }}>      {/* patch-verify-swap-boxes: the map fills the box */}\n", false], ["                style={{ width: \"100%\", height: 220, border: `1px solid ${C.line}`, borderRadius: 12, marginTop: 12 }} />\n            )}\n", "                style={{ width: \"100%\", flex: \"1 1 220px\", minHeight: 220, border: `1px solid ${C.line}`, borderRadius: 12, marginTop: 12 }} />      /* patch-verify-swap-boxes: fills the rest of the box */\n            )}\n            {!hasPin && (\n              <div data-testid=\"map-empty\" style={{ ...font, flex: \"1 1 220px\", minHeight: 220, marginTop: 12, borderRadius: 12, border: `1.5px dashed ${C.lineStrong}`, background: C.canvas, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", textAlign: \"center\", padding: 16, fontSize: 12.5, fontWeight: 600, color: C.muted }}>\n                <span><MapPin size={22} color={C.muted} style={{ display: \"block\", margin: \"0 auto 6px\" }} />{lang === \"tr\" ? \"Haritada görmek için konumunuzu kullanın veya bir harita bağlantısı yapıştırın.\" : lang === \"ar\" ? \"استخدم موقعي أو الصق رابط خريطة لرؤية موقعك على الخريطة.\" : tx(lang, \"点击“使用我的位置”或粘贴地图链接，即可在地图上看到您的位置。\", \"Use my location or paste a map link to see your place on the map.\")}</span>\n              </div>\n            )}\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-verify-swap-boxes`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
