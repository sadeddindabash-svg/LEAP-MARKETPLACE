#!/usr/bin/env node
/**
 * Product photos: the admin's setting (Settings > Product requirements > "Photos required") is now the MINIMUM, and a supplier can add up to
 * 4 photos (or the admin's number if it is higher). Not required: 0 to 4. Before, it had to be exactly the admin's number.
 *  - Supplier portal: Add single product (red "Required" places, grey "Optional" ones, "2 of 4 · ✓ required photos added · you can add 2 more"),
 *    Add bulk products, Not published (drafts); 4 languages.
 *  - API: the same rule for one product, bulk rows, finishing a draft, a rejected product sent again; /catalog/product-requirements sends maxPhotos.
 *  - Admin settings: the label says suppliers can add up to 4.
 *   node scripts/patch-photos-up-to-4.js            dry run
 *   node scripts/patch-photos-up-to-4.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/supplier/productValidation.js", "what": "photos: the setting is the minimum, up to 4", "done": "// patch-photos-up-to-4", "pairs": [["  const photoCount = Array.isArray(images) ? images.length : 0;\n  if (requirements.photos_required && photoCount !== requirements.min_photos) {\n    return { valid: false, error: `Exactly ${requirements.min_photos} product photos are required (got ${photoCount})` };\n  }\n  if (!requirements.photos_required && photoCount > requirements.min_photos) {\n    return { valid: false, error: `At most ${requirements.min_photos} product photos are allowed (got ${photoCount})` };\n  }\n", "  const photoError = photoCountError(Array.isArray(images) ? images.length : 0, requirements);\n  if (photoError) return { valid: false, error: photoError };\n", false], ["module.exports = { ALLOWED_POSITIONS, validateFitment, tryMatchCategoryAndPart, tryMatchPosition, tryMatchDimensions, validateCompleteFields };", "// patch-photos-up-to-4: the admin's \"photos\" setting (product_requirements.min_photos) is the MINIMUM when photos are required; a supplier can\n// add up to MAX_SUPPLIER_PHOTOS (or the admin's number when it is higher). Not required: 0 up to that most.\nconst MAX_SUPPLIER_PHOTOS = 4;\nfunction photoLimits(requirements) {\n  const r = requirements || {};\n  const min = r.photos_required ? Math.max(0, Number(r.min_photos) || 0) : 0;\n  return { min, max: Math.max(MAX_SUPPLIER_PHOTOS, Number(r.min_photos) || 0) };\n}\nfunction photoCountError(count, requirements) {\n  const { min, max } = photoLimits(requirements);\n  if (count < min) return `At least ${min} product photo${min === 1 ? ' is' : 's are'} required (got ${count})`;\n  if (count > max) return `At most ${max} product photos are allowed (got ${count})`;\n  return null;\n}\n\nmodule.exports = { ALLOWED_POSITIONS, validateFitment, tryMatchCategoryAndPart, tryMatchPosition, tryMatchDimensions, validateCompleteFields, photoLimits, photoCountError, MAX_SUPPLIER_PHOTOS };", false]]}, {"file": "services/api/src/modules/supplier/routes.js", "what": "photos: at least the setting, up to 4 (one product, bulk, drafts)", "done": "// patch-photos-up-to-4", "pairs": [["const { validateFitment, tryMatchCategoryAndPart, tryMatchPosition, tryMatchDimensions, validateCompleteFields } = require('./productValidation');", "const { validateFitment, tryMatchCategoryAndPart, tryMatchPosition, tryMatchDimensions, validateCompleteFields, photoLimits, photoCountError } = require('./productValidation');      // patch-photos-up-to-4", false], ["  const photoCount = Array.isArray(images) ? images.length : 0;\n  if (requirements.photos_required && photoCount !== requirements.min_photos) {\n    return res.status(400).json({ error: `Exactly ${requirements.min_photos} product photos are required (got ${photoCount}). Upload via POST /uploads/product-image first.` });\n  }\n  if (!requirements.photos_required && photoCount > requirements.min_photos) {\n    return res.status(400).json({ error: `At most ${requirements.min_photos} product photos are allowed (got ${photoCount}).` });\n  }\n", "  const photoCount = Array.isArray(images) ? images.length : 0;\n  const photoError = photoCountError(photoCount, requirements);      // patch-photos-up-to-4: at least the setting, up to 4\n  if (photoError) return res.status(400).json({ error: `${photoError}. Upload via POST /uploads/product-image first.` });\n", false], ["      if (images.length > requirements.min_photos) {\n        results.push({ index: i, success: false, error: `At most ${requirements.min_photos} product photos (got ${images.length})` });", "      if (images.length > photoLimits(requirements).max) {      // patch-photos-up-to-4\n        results.push({ index: i, success: false, error: `At most ${photoLimits(requirements).max} product photos (got ${images.length})` });", false], ["        if (requirements.photos_required ? images.length !== requirements.min_photos : false) missing.push('photos');", "        if (images.length < photoLimits(requirements).min) missing.push('photos');      // patch-photos-up-to-4", false], ["      if (requirements.photos_required && Number(row.photo_count) !== requirements.min_photos) missing.push('photos');", "      if (Number(row.photo_count) < photoLimits(requirements).min) missing.push('photos');      // patch-photos-up-to-4", false]]}, {"file": "services/api/src/modules/catalog/routes.js", "what": "product requirements: maxPhotos", "done": "// patch-photos-up-to-4", "pairs": [["    photosRequired: row.photos_required,\n", "    photosRequired: row.photos_required,\n    maxPhotos: Math.max(4, Number(row.min_photos) || 0),      // patch-photos-up-to-4: a supplier can add up to this many\n", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "photos: at least the setting, up to 4 (add, bulk, drafts)", "done": "// patch-photos-up-to-4", "pairs": [["function AddProductForm({ onCancel, onCreated, prefill, staysOpenAfterSave = false }) {\n", "// patch-photos-up-to-4: the admin's \"photos\" setting is the MINIMUM (when required); a supplier can add up to 4 (or the admin's number if higher)\nconst photoMin = (r) => (r && r.photosRequired ? Math.max(0, Number(r.minPhotos) || 0) : 0);\nconst photoMax = (r) => Math.max(Number(r && r.maxPhotos) || 0, 4, Number(r && r.minPhotos) || 0);\nfunction photoRuleText(lang, r) {\n  const min = photoMin(r); const max = photoMax(r);\n  if (lang === \"tr\") return min ? `${min} zorunlu, en fazla ${max}` : `isteğe bağlı, en fazla ${max}`;\n  if (lang === \"ar\") return min ? `${min} مطلوبة، حتى ${max}` : `اختيارية، حتى ${max}`;\n  return tx(lang, min ? `至少 ${min} 张，最多 ${max} 张` : `选填，最多 ${max} 张`, min ? `${min} required, up to ${max}` : `optional, up to ${max}`);\n}\n\nfunction AddProductForm({ onCancel, onCreated, prefill, staysOpenAfterSave = false }) {\n", false], ["    const room = Math.max(0, requirements.minPhotos - photos.length - pUps.length);", "    const room = Math.max(0, photoMax(requirements) - photos.length - pUps.length);", false], ["    if (requirements.photosRequired && photos.length !== requirements.minPhotos) missing.push(tx(lang, tt`${requirements.minPhotos} 张照片`, tt`exactly ${requirements.minPhotos} photos`));", "    if (photos.length < photoMin(requirements)) missing.push(say4(`至少 ${photoMin(requirements)} 张照片`, `at least ${photoMin(requirements)} photos`, `en az ${photoMin(requirements)} fotoğraf`, `${photoMin(requirements)} صور على الأقل`));", false], ["note={cascadeLabel(tt`${requirements.minPhotos} 张${requirements.photosRequired ? \"，必填\" : \"，选填\"}，最短边 800 像素`, tt`${requirements.minPhotos}${trText(lang, requirements.photosRequired ? \", required\" : \", optional\")}, min 800px`)}", "note={`${photoRuleText(lang, requirements)}${say4(\"，最短边 800 像素\", \", min 800px\", \", en az 800 px\", \"، 800 بكسل على الأقل\")}`}", false], ["              {Array.from({ length: Math.max(0, requirements.minPhotos - photos.length - pUps.length) }, (_, i) => i).map((i) => (\n                <label key={i} style={{\n                  width: 72, height: 72, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: \"flex\",\n                  flexDirection: \"column\", alignItems: \"center\", justifyContent: \"center\", gap: 4, cursor: \"pointer\", color: C.muted,\n                }}>\n                  <ImagePlus size={20} />\n                  <span style={{ fontSize: 10 }}>{cascadeLabel(\"添加\", \"Add\")}</span>", "              {Array.from({ length: Math.max(0, photoMax(requirements) - photos.length - pUps.length) }, (_, i) => i).map((i) => {\n                const needed = photos.length + pUps.length + i < photoMin(requirements);      // patch-photos-up-to-4: required places are red, the others optional\n                return (\n                <label key={i} data-testid={needed ? \"photo-slot-required\" : \"photo-slot-optional\"} style={{\n                  width: 72, height: 72, borderRadius: 8, border: `1.5px dashed ${needed ? \"#E8A9A2\" : C.line}`, background: needed ? \"#FFF8F7\" : \"transparent\", display: \"flex\",\n                  flexDirection: \"column\", alignItems: \"center\", justifyContent: \"center\", gap: 2, cursor: \"pointer\", color: C.muted,\n                }}>\n                  <ImagePlus size={18} />\n                  <span style={{ fontSize: 10 }}>{cascadeLabel(\"添加\", \"Add\")}</span>\n                  <span style={{ fontSize: 9, fontWeight: 800, color: needed ? C.red : C.muted }}>{needed ? say4(\"必填\", \"Required\", \"Zorunlu\", \"مطلوبة\") : say4(\"选填\", \"Optional\", \"İsteğe bağlı\", \"اختيارية\")}</span>", false], ["                  <input type=\"file\" accept=\"image/jpeg,image/png,image/webp\" style={{ display: \"none\" }} onChange={handlePhotoSelect} multiple />\n                </label>\n              ))}\n            </div>\n            {pUps.length > 0 && (\n              <div data-testid=\"photo-count\" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: C.muted, marginTop: 8 }}>\n                {say4(`已上传 ${photos.length} / ${requirements.minPhotos}`, `${photos.length} of ${requirements.minPhotos} uploaded`, `${photos.length} / ${requirements.minPhotos} yüklendi`, `تم رفع ${photos.length} من ${requirements.minPhotos}`)}", "                  <input type=\"file\" accept=\"image/jpeg,image/png,image/webp\" style={{ display: \"none\" }} onChange={handlePhotoSelect} multiple />\n                </label>\n                );\n              })}\n            </div>\n            {(pUps.length > 0 || photos.length > 0 || photoMin(requirements) > 0) && (\n              <div data-testid=\"photo-count\" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: C.muted, marginTop: 8 }}>\n                {(() => {      // patch-photos-up-to-4: \"2 of 4 · ✓ required photos added · you can add 2 more\"\n                  const n = photos.length; const min = photoMin(requirements); const max = photoMax(requirements); const need = Math.max(0, min - n);\n                  return <>\n                    {say4(`${n} / ${max} 张`, `${n} of ${max}`, `${n} / ${max}`, `${n} من ${max}`)}\n                    {min > 0 && (need > 0\n                      ? <span style={{ color: C.red }}> · {say4(`还需 ${need} 张`, `${need} more required`, `${need} tane daha gerekli`, `مطلوب ${need} أخرى`)}</span>\n                      : <span style={{ color: C.gaugeInk || C.gauge }}> · ✓ {say4(\"必填照片已添加\", \"required photos added\", \"zorunlu fotoğraflar eklendi\", \"تمت إضافة الصور المطلوبة\")}</span>)}\n                    {n < max ? ` · ${say4(`还可添加 ${max - n} 张`, `you can add ${max - n} more`, `${max - n} tane daha ekleyebilirsiniz`, `يمكنك إضافة ${max - n} أخرى`)}` : ` · ${say4(\"已达上限\", \"maximum reached\", \"en fazla sayıya ulaşıldı\", \"تم بلوغ الحد الأقصى\")}`}\n                  </>;\n                })()}", false], ["  const photosOk = (r) => (requirements.photosRequired ? r.images.length === requirements.minPhotos : true);", "  const photosOk = (r) => r.images.length >= photoMin(requirements) && r.images.length <= photoMax(requirements);      // patch-photos-up-to-4", false], ["        updateRow(i, (r) => ({ images: r.images.length < requirements.minPhotos ? [...r.images, result.url] : r.images }));", "        updateRow(i, (r) => ({ images: r.images.length < photoMax(requirements) ? [...r.images, result.url] : r.images }));", false], ["<Th>{L(tt`照片（${requirements.minPhotos}${requirements.photosRequired ? '，必填' : '，选填'}）`, tt`Photos (${requirements.minPhotos}, ${requirements.photosRequired ? 'required' : 'optional'})`)}</Th>", "<Th>{L('照片', 'Photos')} ({photoRuleText(lang, requirements)})</Th>", false], ["{Array.from({ length: requirements.minPhotos }, (_, k) => k).map((k) => (r.images[k] ? (", "{Array.from({ length: photoMax(requirements) }, (_, k) => k).map((k) => (r.images[k] ? (", false], ["              tt`商品照片（${requirements.minPhotos} 张${requirements.photosRequired ? \"，必填\" : \"，选填\"}）`,\n              tt`Product photos (${requirements.minPhotos}${requirements.photosRequired ? \", required\" : \", optional\"})`\n            )}", "              \"商品照片\",\n              \"Product photos\"\n            )} ({photoRuleText(lang, requirements)})", false], ["            {Array.from({ length: requirements.minPhotos }, (_, i) => i).map((i) => {", "            {Array.from({ length: photoMax(requirements) }, (_, i) => i).map((i) => {", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "settings: suppliers can add up to 4 photos", "done": "// patch-photos-up-to-4", "pairs": [["\"Photos required (at least)\"", "\"Photos required (at least · suppliers can add up to 4)\"      /* // patch-photos-up-to-4 */", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-photos-up-to-4`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal and the admin (npm run build in apps\\supplier-portal and apps\\admin-dashboard), push and deploy as usual.");
