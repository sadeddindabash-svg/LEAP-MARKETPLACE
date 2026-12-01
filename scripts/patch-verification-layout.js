#!/usr/bin/env node
/**
 * Verification documents layout (patch-verification-layout). Supplier portal only. Run after patch-main-brands.
 *  - Contact person fills the left column, so it ends on the same line as Address and location.
 *  - Business details moves below both columns at full width: year, staff and size with Main categories on the left, Main brands on the right.
 *   node scripts/patch-verification-layout.js            dry run
 *   node scripts/patch-verification-layout.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/VerificationPage.jsx", "what": "Contact person ends with Address and location; Business details across both columns", "done": "patch-verification-layout", "pairs": [["          {/* the contact person */}\n          <div style={card}>", "          {/* the contact person (patch-verification-layout: fills the column, so it ends on the same line as Address and location) */}\n          <div style={{ ...card, flex: 1 }}>", false], ["          {/* the business details */}\n          <div style={{ ...card, flex: 1 }}>\n            {head(Building2, t.businessTitle, false)}\n            <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(160px, 1fr))\", gap: 12 }}>\n              {field(\"yearFounded\", t.yearFounded, \"2012\", { inputMode: \"numeric\" })}\n              {field(\"staffCount\", t.staffCount, \"25\", { inputMode: \"numeric\" })}\n              {field(\"warehouseSizeM2\", t.size, \"800\", { inputMode: \"numeric\" })}\n            </div>\n            <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(240px, 1fr))\", gap: 12, marginTop: 12 }}>\n              <BrandPicker value={form.mainBrands} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainBrands: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-brands */}\n              {field(\"mainCategories\", t.categories, t.catsPh)}\n            </div>\n          </div>\n", "", false], ["      {/* save */}", "      {/* the business details (patch-verification-layout: the width of both columns; the numbers and categories on the left, the brands on the right) */}\n      <div data-testid=\"business-details\" style={card}>\n        {head(Building2, t.businessTitle, false)}\n        <div style={{ display: \"flex\", gap: 16, flexWrap: \"wrap\", alignItems: \"flex-start\" }}>\n          <div style={{ flex: \"1 1 420px\", minWidth: 0, display: \"flex\", flexDirection: \"column\", gap: 12 }}>\n            <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(130px, 1fr))\", gap: 12 }}>\n              {field(\"yearFounded\", t.yearFounded, \"2012\", { inputMode: \"numeric\" })}\n              {field(\"staffCount\", t.staffCount, \"25\", { inputMode: \"numeric\" })}\n              {field(\"warehouseSizeM2\", t.size, \"800\", { inputMode: \"numeric\" })}\n            </div>\n            {field(\"mainCategories\", t.categories, t.catsPh)}\n          </div>\n          <div style={{ flex: \"1 1 420px\", minWidth: 0 }}>\n            <BrandPicker value={form.mainBrands} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainBrands: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-brands */}\n          </div>\n        </div>\n      </div>\n\n      {/* save */}", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-verification-layout`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Build the supplier portal (cd apps\\supplier-portal, npm run build), push and deploy as usual.");
