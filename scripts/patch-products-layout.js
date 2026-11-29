#!/usr/bin/env node
/**
 * Supplier portal > Products (English and Chinese):
 *  - the search box (name or OEM number, as you type) is in the header, beside the tabs (on All and Low stock);
 *  - Sort is in the filter row, after Category / Part / Car brand / Price;
 *  - product cards at least 270 px wide, the photo place square, everything else under it on as many lines as it needs (name, category,
 *    the cars it fits, then the price, then the stock and Edit); the cards in one row are as tall as the tallest.
 *   node scripts/patch-products-layout.js            dry run
 *   node scripts/patch-products-layout.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "Sort beside the filters; wider cards, square photo, details underneath", "done": "patch-products-layout", "pairs": [["export default function ProductBrowser({ products, lang,", "export default function ProductBrowser({ query = null, onQueryChange = null, products, lang,", false], ["  const [q, setQ] = useState(\"\");\n", "  // patch-products-layout: the search box is in the header, beside the tabs (query / onQueryChange from the page)\n  const [qOwn, setQOwn] = useState(\"\");\n  const q = query != null ? query : qOwn;\n  const setQ = onQueryChange || setQOwn;\n", false], ["        <div style={row}>\n          <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, height: 38, boxSizing: \"border-box\", border: `1px solid ${C.line}`, borderRadius: 10, padding: \"0 12px\", width: 360, maxWidth: \"100%\" }}>\n            <Search size={14} color={C.muted} />\n            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: \"none\", outline: \"none\", background: \"none\", fontSize: 12.5, width: \"100%\", color: C.ink }} />\n          </span>\n          <span style={{ marginLeft: \"auto\" }}>\n            <Pick label={L.sort} value={sort === \"newest\" ? \"\" : sort} onChange={(v) => setSort(v || \"newest\")} font={font} allText={L.sorts.newest}\n              options={Object.entries(L.sorts).filter(([id]) => id !== \"newest\")} />\n          </span>\n        </div>\n        <div style={sep}>\n          <Seg label={L.status}", "        {query == null && (\n        <div style={row}>\n          <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, height: 38, boxSizing: \"border-box\", border: `1px solid ${C.line}`, borderRadius: 10, padding: \"0 12px\", width: 360, maxWidth: \"100%\" }}>\n            <Search size={14} color={C.muted} />\n            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: \"none\", outline: \"none\", background: \"none\", fontSize: 12.5, width: \"100%\", color: C.ink }} />\n          </span>\n          <span style={{ marginLeft: \"auto\", display: \"none\" }}>\n            <Pick label={L.sort} value={sort === \"newest\" ? \"\" : sort} onChange={(v) => setSort(v || \"newest\")} font={font} allText={L.sorts.newest}\n              options={Object.entries(L.sorts).filter(([id]) => id !== \"newest\")} />\n          </span>\n        </div>\n        )}\n        <div style={query == null ? sep : row}>\n          <Seg label={L.status}", false], ["          {filtered && <button type=\"button\" onClick={clear} style={{ ...font, marginLeft: \"auto\", display: \"inline-flex\", alignItems: \"center\", gap: 4, border: \"none\", background: \"none\", color: C.torque, fontSize: 12.5, fontWeight: 800, cursor: \"pointer\" }}><X size={13} /> {L.clear}</button>}", "          {filtered && <button type=\"button\" onClick={clear} style={{ ...font, display: \"inline-flex\", alignItems: \"center\", gap: 4, border: \"none\", background: \"none\", color: C.torque, fontSize: 12.5, fontWeight: 800, cursor: \"pointer\" }}><X size={13} /> {L.clear}</button>}\n          <span style={{ marginLeft: \"auto\" }}>      {/* patch-products-layout: Sort beside the filters */}\n            <Pick label={L.sort} value={sort === \"newest\" ? \"\" : sort} onChange={(v) => setSort(v || \"newest\")} font={font} allText={L.sorts.newest}\n              options={Object.entries(L.sorts).filter(([id]) => id !== \"newest\")} />\n          </span>", false], ["gridTemplateColumns: \"repeat(auto-fill, minmax(220px, 1fr))\"", "gridTemplateColumns: \"repeat(auto-fill, minmax(270px, 1fr))\"", false], ["aspectRatio: \"4 / 3\"", "aspectRatio: \"1 / 1\"", false], ["                <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.3, display: \"-webkit-box\", WebkitLineClamp: 2, WebkitBoxOrient: \"vertical\", overflow: \"hidden\", minHeight: 35 }}>{nameOf(p)}</div>", "                <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.3, overflowWrap: \"anywhere\" }}>{nameOf(p)}</div>", false], ["                <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4, whiteSpace: \"nowrap\", overflow: \"hidden\", textOverflow: \"ellipsis\" }}>{catName(p.category)}{partName(p) ? ` / ${partName(p)}` : \"\"}</div>", "                <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4, lineHeight: 1.4 }}>{catName(p.category)}{partName(p) ? ` / ${partName(p)}` : \"\"}</div>", false], ["                {fits && <div style={{ display: \"inline-block\", maxWidth: \"100%\", marginTop: 6, fontSize: 11, color: C.torqueInk, background: C.torqueBg, borderRadius: 6, padding: \"2px 7px\", whiteSpace: \"nowrap\", overflow: \"hidden\", textOverflow: \"ellipsis\", boxSizing: \"border-box\" }}>{L.fits}: {fits.first}{fits.more > 0 ? ` ${L.more(fits.more)}` : \"\"}</div>}", "                {fits && <div style={{ display: \"inline-block\", maxWidth: \"100%\", marginTop: 6, fontSize: 11, color: C.torqueInk, background: C.torqueBg, borderRadius: 6, padding: \"2px 7px\", lineHeight: 1.45, boxSizing: \"border-box\" }}>{L.fits}: {fits.first}{fits.more > 0 ? ` ${L.more(fits.more)}` : \"\"}</div>}", false], ["              <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 8, padding: \"8px 12px\", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: \"0 0 14px 14px\" }}>", "              <div style={{ ...font, display: \"flex\", flexWrap: \"wrap\", alignItems: \"center\", gap: 8, padding: \"9px 12px\", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: \"0 0 14px 14px\" }}>", false], ["                <span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, whiteSpace: \"nowrap\" }}>{p.currencyCode === \"CNY\" ? \"¥\" : \"$\"}{money(p.price)} <span style={{ fontSize: 10.5, color: C.muted }}>{p.currencyCode === \"CNY\" ? \"RMB\" : p.currencyCode}</span></span>", "                <span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, whiteSpace: \"nowrap\", flex: \"1 0 100%\" }}>{p.currencyCode === \"CNY\" ? \"¥\" : \"$\"}{money(p.price)} <span style={{ fontSize: 10.5, color: C.muted }}>{p.currencyCode === \"CNY\" ? \"RMB\" : p.currencyCode}</span></span>", false], ["                <span style={{ marginLeft: \"auto\" }}>{sk === \"out\"", "                <span>{sk === \"out\"", false], ["                <button type=\"button\" onClick={() => onEdit(p)} style={{ ...font, height: 30, padding: \"0 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 12, fontWeight: 800, color: C.navy, cursor: \"pointer\" }}>{L.edit}</button>", "                <button type=\"button\" onClick={() => onEdit(p)} style={{ ...font, marginLeft: \"auto\", height: 30, padding: \"0 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 12, fontWeight: 800, color: C.navy, cursor: \"pointer\" }}>{L.edit}</button>", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "Products: the search box beside the tabs", "done": "patch-products-layout: the search box beside", "pairs": [["function TopBar({ title, subtitle, tabs }) {", "function TopBar({ title, subtitle, tabs, tabsAside = null }) {", false], ["    {tabs && tabs.tabs.length > 0\n      ? <FolderTabs dark label={tabs.label} tabs={tabs.tabs} activeId={tabs.activeId} onSelect={tabs.onSelect} maxVisible={tabs.maxVisible || 7} />\n", "    {tabs && tabs.tabs.length > 0\n      ? (tabsAside ? <div style={{ position: \"relative\", display: \"flex\", alignItems: \"flex-end\", gap: 12 }}><div style={{ flex: 1, minWidth: 0 }}><FolderTabs dark label={tabs.label} tabs={tabs.tabs} activeId={tabs.activeId} onSelect={tabs.onSelect} maxVisible={tabs.maxVisible || 7} /></div>{tabsAside}</div>      /* patch-products-layout: something beside the tabs (the Products search) */\n        : <FolderTabs dark label={tabs.label} tabs={tabs.tabs} activeId={tabs.activeId} onSelect={tabs.onSelect} maxVisible={tabs.maxVisible || 7} />)\n", false], ["function ProductsPage({ openProductId = null } = {}) {\n  const [tab, setTab] = useState(\"all\");\n", "function ProductsPage({ openProductId = null } = {}) {\n  const [tab, setTab] = useState(\"all\");\n  const [productQuery, setProductQuery] = useState(\"\");      // patch-products-layout: the search box beside the tabs\n", false], ["tabs={{ label: t.products.title, tabs: productTabs, activeId: tab, onSelect: setTab, maxVisible: 7 }} />;", "tabs={{ label: t.products.title, tabs: productTabs, activeId: tab, onSelect: setTab, maxVisible: 7 }}\n    tabsAside={(tab === \"all\" || tab === \"lowStock\") ? (\n      <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, height: 36, boxSizing: \"border-box\", width: 280, maxWidth: \"40vw\", flexShrink: 0, marginBottom: 6, borderRadius: 10, padding: \"0 12px\", background: \"rgba(255,255,255,0.08)\", border: \"1px solid rgba(255,255,255,0.16)\" }}>\n        <Search size={14} color={C.onNavyMuted} />\n        <input data-testid=\"products-search\" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder={lang === \"zh\" ? \"按名称或 OEM 编号搜索…\" : \"Search by name or OEM number…\"} aria-label={lang === \"zh\" ? \"按名称或 OEM 编号搜索\" : \"Search by name or OEM number\"}\n          style={{ border: \"none\", outline: \"none\", background: \"none\", fontSize: 12.5, width: \"100%\", color: \"#fff\", fontFamily: \"inherit\" }} />\n        {productQuery && <button type=\"button\" aria-label={lang === \"zh\" ? \"清除\" : \"Clear\"} onClick={() => setProductQuery(\"\")} style={{ border: \"none\", background: \"none\", color: C.onNavyMuted, cursor: \"pointer\", fontSize: 15, padding: 0 }}>×</button>}\n      </span>\n    ) : null} />;", false], ["          <ProductBrowser products={visibleProducts} lang={lang}", "          <ProductBrowser query={productQuery} onQueryChange={setProductQuery} products={visibleProducts} lang={lang}", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-products-layout`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
