#!/usr/bin/env node
/**
 * Products tab names + Opportunities brand logos (patch-tab-names-brand-logos). Supplier portal only. Needs patch-products-select-tabs first.
 *  - Products tabs, in all 4 languages: "Add single product", "Add bulk products", "Not published", and "Export" / "Bulk edit" without a count.
 *  - Opportunities page: the main brands at the top show as logo squares (the same as the Overview box); a brand without a logo shows its first 2 letters.
 *   node scripts/patch-tab-names-brand-logos.js            dry run
 *   node scripts/patch-tab-names-brand-logos.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Products tab names", "done": "patch-tab-names-brand-logos", "pairs": [["    { id: \"add\", label: t.products.addProduct },\n    { id: \"bulk\", label: t.products.bulkUpload },\n    { id: \"drafts\", label: tx(lang, \"我的草稿（未发布）\", \"My Drafts (Not published)\") },", "    // patch-tab-names-brand-logos: clearer tab names, in every language\n    { id: \"add\", label: sayTab(\"添加单个商品\", \"Add single product\", \"Tek ürün ekle\", \"إضافة منتج واحد\") },\n    { id: \"bulk\", label: sayTab(\"批量添加商品\", \"Add bulk products\", \"Toplu ürün ekle\", \"إضافة منتجات بالجملة\") },\n    { id: \"drafts\", label: sayTab(\"未发布\", \"Not published\", \"Yayınlanmadı\", \"غير منشورة\") },", false], ["    { id: \"export\", label: selectedIds.size > 0 ? `${t.products.export} (${selectedIds.size})` : t.products.export },", "    { id: \"export\", label: t.products.export },", false], ["    { id: \"bulkEdit\", label: selectedIds.size > 0 ? `${t.products.bulkPriceUpdate} (${selectedIds.size})` : t.products.bulkPriceUpdate },", "    { id: \"bulkEdit\", label: t.products.bulkPriceUpdate },      // patch-tab-names-brand-logos: no count in the tab name (the count shows on the buttons)", false], ["  const productTabs = [\n", "  const sayTab = (zh, en, trS, arS) => (lang === \"tr\" ? trS : lang === \"ar\" ? arS : tx(lang, zh, en));      // patch-tab-names-brand-logos\n  const productTabs = [\n", false]]}, {"file": "apps/supplier-portal/src/OpportunitiesPage.jsx", "what": "Opportunities: main brands as logos", "done": "patch-tab-names-brand-logos", "pairs": [["export default function OpportunitiesPage({ onAddParts, onPickBrands }) {", "// patch-tab-names-brand-logos: the Main brands as logo squares, the same as in the Overview box\nfunction MainBrandLogos({ data }) {\n  return (\n    <>\n      {data.mainBrands.map((name) => {\n        const br = data.brands.find((x) => String(x.name).trim().toLowerCase() === String(name).trim().toLowerCase());\n        return br && br.photoUrl\n          // patch-brand-logo-square: a 44 x 44 white square with the logo at 90%; no logo = the first two letters in a see-through square\n          ? <span key={name} title={name} data-testid=\"main-brand-logo\" style={{ display: \"inline-grid\", placeItems: \"center\", width: 44, height: 44, borderRadius: 9, background: \"#fff\", boxShadow: \"0 1px 3px rgba(0,0,0,0.25)\", flex: \"none\" }}><img src={imgSrc(br.photoUrl)} alt={name} style={{ width: \"90%\", height: \"90%\", objectFit: \"contain\" }} /></span>\n          : <span key={name} title={name} style={{ display: \"inline-grid\", placeItems: \"center\", width: 44, height: 44, borderRadius: 9, background: \"rgba(255,255,255,0.1)\", border: \"1px solid rgba(255,255,255,0.2)\", color: \"#fff\", fontSize: 15, fontWeight: 800, flex: \"none\" }}>{String(name).trim().slice(0, 2).toUpperCase()}</span>;\n      })}\n    </>\n  );\n}\n\nexport default function OpportunitiesPage({ onAddParts, onPickBrands }) {", false], ["      <div style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 4 }}>\n        {say(lang, \"根据您的主营品牌：\", \"Based on your main brands: \", \"Ana markalarınıza göre: \", \"بناءً على ماركاتك الرئيسية: \")}{data.mainBrands.join(\", \")}\n", "      <div style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 8, display: \"flex\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }}>      {/* patch-tab-names-brand-logos */}\n        <span>{say(lang, \"根据您的主营品牌：\", \"Based on your main brands: \", \"Ana markalarınıza göre: \", \"بناءً على ماركاتك الرئيسية: \")}</span><MainBrandLogos data={data} />\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-tab-names-brand-logos`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
