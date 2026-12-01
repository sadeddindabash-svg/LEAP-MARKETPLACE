#!/usr/bin/env node
/**
 * Main brands from a list (patch-main-brands). Run AFTER patch-supplier-lock. Supplier portal + API, no migration.
 *  - Supplier portal, Settings > Verification documents > Business details > Main brands: a searchable dropdown of Leap's vehicle brands
 *    (Vehicle data), shown as chips (Chinese / Arabic names where set), at most 10. Brands typed before stay as chips.
 *  - API: at most 10 main brands (saved as before: "Toyota, Nissan, ..."; repeats dropped).
 *   node scripts/patch-main-brands.js            dry run
 *   node scripts/patch-main-brands.js --write    applies it
 */

const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/supplierVerification/helpers.js", "what": "at most 10 main brands", "done": "patch-main-brands", "pairs": [["    mainBrands: text(b.mainBrands, 400),", "    mainBrands: brandList(text(b.mainBrands, 400)),      // patch-main-brands: at most 10", false], ["// The supplier's form -> the values to save. Throws VerificationError with a message the supplier can act on.", "// patch-main-brands: Main brands (picked from Leap's vehicle brands in the supplier portal): at most 10, written as \"A, B, C\"\nconst MAX_BRANDS = 10;\nfunction brandList(s) {\n  if (!s) return null;\n  const out = [];\n  for (const x of s.split(/[,，、;；]/).map((y) => y.trim()).filter(Boolean)) if (!out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x.slice(0, 60));\n  if (out.length > MAX_BRANDS) throw new VerificationError(`Main brands: at most ${MAX_BRANDS}`);\n  return out.length ? out.join(', ') : null;\n}\n\n// The supplier's form -> the values to save. Throws VerificationError with a message the supplier can act on.", false]]}, {"file": "apps/supplier-portal/src/VerificationPage.jsx", "what": "Main brands: a dropdown of Leap's vehicle brands, at most 10", "done": "patch-main-brands", "pairs": [["brands: \"主营品牌\", categories: \"主营类目\", brandsPh: \"例如：丰田、日产、现代\", catsPh: \"例如：刹车系统、滤清器\",", "brands: \"主营品牌\", categories: \"主营类目\", brandsPh: \"例如：丰田、日产、现代\", catsPh: \"例如：刹车系统、滤清器\",\n    // patch-main-brands: chosen from Leap's vehicle brands, at most 10\n    brandsSearch: \"搜索品牌\", brandsFull: \"已选 10 个品牌\", brandsHint: \"最多选择 10 个您供应配件的汽车品牌。列表来自 Leap 的车辆品牌。\", brandsFullHint: \"您已选择 10 个品牌（上限）。删除一个才能添加其他品牌。\",\n    brandsNone: \"没有找到该品牌\", brandsTooMany: \"主营品牌最多 10 个：请删除多余的品牌。\", brandsRemove: \"删除\",", false], ["brands: \"Main brands\", categories: \"Main categories\", brandsPh: \"e.g. Toyota, Nissan, Hyundai\", catsPh: \"e.g. Brakes, Filters\",", "brands: \"Main brands\", categories: \"Main categories\", brandsPh: \"e.g. Toyota, Nissan, Hyundai\", catsPh: \"e.g. Brakes, Filters\",\n    // patch-main-brands: chosen from Leap's vehicle brands, at most 10\n    brandsSearch: \"Search brands\", brandsFull: \"10 brands picked\", brandsHint: \"Pick up to 10 car brands you sell parts for. The list is Leap's vehicle brands.\", brandsFullHint: \"You've picked 10 brands, the most allowed. Remove one to add another.\",\n    brandsNone: \"No brand found\", brandsTooMany: \"Main brands: at most 10. Remove the extra ones.\", brandsRemove: \"Remove\",", false], ["export default function VerificationPage() {", "// patch-main-brands: Main brands, picked from Leap's vehicle brands (Vehicle data), at most 10. Saved as before: the names, separated by commas.\n// Brands typed before (free text) are kept as chips, even if not in the list.\nconst MAX_BRANDS = 10;\nexport const splitBrands = (s) => { const out = []; for (const x of String(s || \"\").split(/[,，、;；]/).map((y) => y.trim()).filter(Boolean)) if (!out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x); return out; };\nfunction BrandPicker({ value, onChange, lang, t, font }) {\n  const [all, setAll] = useState(null);\n  const [q, setQ] = useState(\"\");\n  const [open, setOpen] = useState(false);\n  const wrap = React.useRef(null);\n  useEffect(() => {\n    fetch(`${API_BASE_URL}/fitment/brands`).then((r) => (r.ok ? r.json() : [])).then((rows) => setAll(Array.isArray(rows) ? rows : [])).catch(() => setAll([]));\n  }, []);\n  useEffect(() => {\n    if (!open) return undefined;\n    const off = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };\n    document.addEventListener(\"mousedown\", off);\n    return () => document.removeEventListener(\"mousedown\", off);\n  }, [open]);\n  const picked = splitBrands(value);\n  const label = (b) => (lang === \"zh\" && b.nameZh) || (lang === \"ar\" && b.nameAr) || b.name;\n  const shown = (name) => { const b = (all || []).find((x) => x.name.toLowerCase() === name.toLowerCase()); return b ? label(b) : name; };\n  const has = (name) => picked.some((p) => p.toLowerCase() === name.toLowerCase());\n  const full = picked.length >= MAX_BRANDS;\n  const set = (list) => onChange(list.join(\", \"));\n  const toggle = (name) => { if (has(name)) set(picked.filter((p) => p.toLowerCase() !== name.toLowerCase())); else if (!full) set([...picked, name]); };\n  const ql = q.trim().toLowerCase();\n  const list = (all || []).filter((b) => !ql || [b.name, b.nameZh, b.nameAr].some((n) => n && n.toLowerCase().includes(ql)));\n  return (\n    <div ref={wrap} data-testid=\"brand-picker\" style={{ position: \"relative\", minWidth: 0 }}>\n      <div style={{ display: \"flex\", justifyContent: \"space-between\", alignItems: \"baseline\", gap: 8 }}>\n        <span style={{ ...font, display: \"block\", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 5 }}>{t.brands}</span>\n        <span data-testid=\"brand-count\" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: picked.length > MAX_BRANDS ? C.redInk : full ? C.amberInk : C.muted }}>{picked.length} / {MAX_BRANDS}</span>\n      </div>\n      <div onClick={() => setOpen(true)} style={{ ...font, display: \"flex\", flexWrap: \"wrap\", gap: 6, alignItems: \"center\", minHeight: 40, boxSizing: \"border-box\", border: `1px solid ${picked.length > MAX_BRANDS ? C.red : open ? C.navy : C.lineStrong}`, borderRadius: 10, padding: \"5px 8px\", background: \"#fff\", cursor: \"text\" }}>\n        {picked.map((p) => (\n          <span key={p} style={{ display: \"inline-flex\", alignItems: \"center\", gap: 4, background: C.navy, color: \"#fff\", borderRadius: 999, padding: \"3px 4px 3px 10px\", fontSize: 12, fontWeight: 700 }}>\n            {shown(p)}\n            <button type=\"button\" aria-label={`${t.brandsRemove} ${p}`} onClick={(e) => { e.stopPropagation(); set(picked.filter((x) => x !== p)); }} style={{ border: \"none\", background: \"transparent\", color: C.signal, cursor: \"pointer\", padding: \"0 3px\", display: \"flex\" }}><X size={12} /></button>\n          </span>\n        ))}\n        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} disabled={full && !open} placeholder={full ? t.brandsFull : picked.length ? t.brandsSearch : t.brandsPh} aria-label={t.brands}\n          onKeyDown={(e) => { if (e.key === \"Escape\") setOpen(false); if (e.key === \"Enter\") { e.preventDefault(); const first = list.find((b) => !has(b.name)); if (first && !full) { toggle(first.name); setQ(\"\"); } } }}\n          style={{ ...font, border: \"none\", outline: \"none\", flex: \"1 1 120px\", minWidth: 100, height: 28, fontSize: 13.5, background: \"transparent\", color: C.ink }} />\n      </div>\n      {open && (\n        <div role=\"listbox\" aria-multiselectable=\"true\" style={{ position: \"absolute\", zIndex: 30, insetInlineStart: 0, insetInlineEnd: 0, top: \"100%\", marginTop: 4, maxHeight: 240, overflowY: \"auto\", background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: \"0 8px 24px rgba(11,49,70,0.14)\" }}>\n          {all === null && <div style={{ ...font, padding: \"9px 12px\", fontSize: 12.5, color: C.muted }}>…</div>}\n          {all !== null && list.length === 0 && <div style={{ ...font, padding: \"9px 12px\", fontSize: 12.5, color: C.muted }}>{t.brandsNone}</div>}\n          {list.map((b) => {\n            const on = has(b.name); const off = full && !on;\n            return (\n              <div key={b.id} role=\"option\" aria-selected={on} aria-disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!off) { toggle(b.name); setQ(\"\"); } }}\n                style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 9, padding: \"8px 12px\", fontSize: 13, fontWeight: on ? 800 : 500, color: off ? C.muted : C.ink, background: on ? C.goldTint : \"#fff\", cursor: off ? \"default\" : \"pointer\", borderBottom: `1px solid ${C.line}`, opacity: off ? 0.55 : 1 }}>\n                <span style={{ width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${on ? C.gauge : C.lineStrong}`, background: on ? C.gauge : \"#fff\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}>{on && <Check size={11} color=\"#fff\" />}</span>\n                {b.photoUrl && <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt=\"\" style={{ width: 20, height: 20, objectFit: \"contain\" }} onError={(e) => { e.currentTarget.style.display = \"none\"; }} />}\n                {label(b)}{label(b) !== b.name && <span style={{ color: C.muted, fontWeight: 500 }}>{b.name}</span>}\n              </div>\n            );\n          })}\n        </div>\n      )}\n      <span style={{ ...font, display: \"block\", fontSize: 11.5, marginTop: 5, color: picked.length > MAX_BRANDS ? C.redInk : full ? C.amberInk : C.muted, fontWeight: full ? 700 : 500 }}>{picked.length > MAX_BRANDS ? t.brandsTooMany : full ? t.brandsFullHint : t.brandsHint}</span>\n    </div>\n  );\n}\n\nexport default function VerificationPage() {", false], ["              {field(\"mainBrands\", t.brands, t.brandsPh)}", "              <BrandPicker value={form.mainBrands} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainBrands: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-brands */}", false], ["    if (form.licensePhotoUrl && !form.licenseNoExpiry && !form.licenseExpiresOn) { setError(t.expiryNeeded); return; }", "    if (form.licensePhotoUrl && !form.licenseNoExpiry && !form.licenseExpiresOn) { setError(t.expiryNeeded); return; }\n    if (splitBrands(form.mainBrands).length > MAX_BRANDS) { setError(t.brandsTooMany); return; }      // patch-main-brands", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-main-brands`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
