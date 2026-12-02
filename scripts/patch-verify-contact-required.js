#!/usr/bin/env node
/**
 * Verification documents: Contact person and Business details are required (patch-verify-contact-required). API + supplier portal + admin.
 *  - They count as required items (7 instead of 5): "required" tag, a red * on every field (name, role, mobile; year, staff, size, main brands,
 *    main categories), an amber border while empty, and they appear in "Still missing". Leap is told a supplier is complete only when all 7 are there.
 *  - Saving a half-filled form still works (so a supplier can save as they go); Legal representative stays optional.
 *  - Admin: the supplier card and list count 7 and name what is missing.
 *   node scripts/patch-verify-contact-required.js            dry run
 *   node scripts/patch-verify-contact-required.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/VerificationPage.jsx", "what": "contact person and business details required", "done": "patch-verify-contact-required", "pairs": [["  const has = { license: Boolean(form.licensePhotoUrl), creditCode: Boolean(String(form.creditCode).trim()), outsidePhotos: form.photos.outside.length > 0, insidePhotos: form.photos.inside.length > 0, location: Boolean((form.latitude !== \"\" && form.longitude !== \"\") || String(form.addressText).trim()) };", "  const filled = (k) => String(form[k] == null ? \"\" : form[k]).trim() !== \"\";      // patch-verify-contact-required\n  const has = { license: Boolean(form.licensePhotoUrl), creditCode: Boolean(String(form.creditCode).trim()), outsidePhotos: form.photos.outside.length > 0, insidePhotos: form.photos.inside.length > 0, location: Boolean((form.latitude !== \"\" && form.longitude !== \"\") || String(form.addressText).trim()),\n    // patch-verify-contact-required: the contact person and the business details are required too (every field)\n    contact: [\"contactName\", \"contactRole\", \"contactPhone\"].every(filled),\n    business: [\"yearFounded\", \"staffCount\", \"warehouseSizeM2\", \"mainCategories\"].every(filled) && splitBrands(form.mainBrands).length > 0 };", false], ["{t.items[k]}", "{({ ...t.items, contact: t.contactTitle, business: t.businessTitle })[k]}", false], ["            {head(Phone, t.contactTitle, false)}", "            {head(Phone, t.contactTitle, true)}      {/* patch-verify-contact-required */}", false], ["        {head(Building2, t.businessTitle, false)}", "        {head(Building2, t.businessTitle, true)}      {/* patch-verify-contact-required */}", false], ["  const field = (k, lab, ph, extra = {}) => (\n    <label style={{ display: \"block\", minWidth: 0 }}>\n      <span style={label}>{lab}</span>\n      <input value={form[k]} onChange={set(k)} placeholder={ph} aria-label={lab} style={input} {...extra} />", "  // patch-verify-contact-required: the contact person and business fields are required: a red * and an amber border while empty\n  const REQ_FIELDS = [\"contactName\", \"contactRole\", \"contactPhone\", \"yearFounded\", \"staffCount\", \"warehouseSizeM2\", \"mainCategories\"];\n  const field = (k, lab, ph, extra = {}) => (\n    <label style={{ display: \"block\", minWidth: 0 }}>\n      <span style={label}>{lab}{REQ_FIELDS.includes(k) && <span style={{ color: C.red, marginInlineStart: 3 }}>*</span>}</span>\n      <input value={form[k]} onChange={set(k)} placeholder={ph} aria-label={lab} aria-required={REQ_FIELDS.includes(k) || undefined} style={REQ_FIELDS.includes(k) && !String(form[k] == null ? \"\" : form[k]).trim() ? { ...input, borderColor: C.amber } : input} {...extra} />", false], ["<span style={{ ...font, display: \"block\", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 5 }}>{t.brands}</span>", "<span style={{ ...font, display: \"block\", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 5 }}>{t.brands}<span style={{ color: C.red, marginInlineStart: 3 }}>*</span></span>", false]]}, {"file": "services/api/src/modules/supplierVerification/helpers.js", "what": "contact + business count as required items", "done": "patch-verify-contact-required", "pairs": [["const REQUIRED = ['license', 'creditCode', 'outsidePhotos', 'insidePhotos', 'location'];", "const REQUIRED = ['license', 'creditCode', 'outsidePhotos', 'insidePhotos', 'location', 'contact', 'business'];      // patch-verify-contact-required: + the contact person and the business details", false], ["    location: Boolean(v && ((v.latitude !== null && v.latitude !== undefined) || v.address_text)),\n  };", "    location: Boolean(v && ((v.latitude !== null && v.latitude !== undefined) || v.address_text)),\n    // patch-verify-contact-required: every field of the contact person and of the business details\n    contact: Boolean(v && [v.contact_name, v.contact_role, v.contact_phone].every((x) => x != null && String(x).trim() !== '')),\n    business: Boolean(v && [v.year_founded, v.staff_count, v.warehouse_size_m2, v.main_categories].every((x) => x != null && String(x).trim() !== '')\n      && String(v.main_brands || '').split(/[,，、]/).some((x) => x.trim())),\n  };", false]]}, {"file": "apps/admin-dashboard/src/SupplierVerificationCard.jsx", "what": "missing names", "done": "patch-verify-contact-required", "pairs": [["const MISSING = { license: \"license photo\", creditCode: \"credit code\", outsidePhotos: \"outside photo\", insidePhotos: \"inside photo\", location: \"location\" };", "const MISSING = { license: \"license photo\", creditCode: \"credit code\", outsidePhotos: \"outside photo\", insidePhotos: \"inside photo\", location: \"location\", contact: \"contact person\", business: \"business details\" };      // patch-verify-contact-required", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-verify-contact-required`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Build BOTH portals (cd apps\\supplier-portal, npm run build; cd apps\\admin-dashboard, npm run build), push and deploy.");
