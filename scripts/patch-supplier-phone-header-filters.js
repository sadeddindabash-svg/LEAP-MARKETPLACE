#!/usr/bin/env node
/* patch-supplier-phone-header-filters: the supplier portal on a phone.
 *   Every page's header: the profile photo on the title's line (other side), search and bell under them, no description under the title.
 *   "Leap is looking for": the line "Buyers want them and nobody sells them yet" is gone.
 *   Products (and every product list): one row: Filter (shows how many filters are on) and Sort; Filter opens a full screen with
 *     every filter, "Clear all" and "Show N products".
 *   Computer and tablet: unchanged. Apply after patch-supplier-badges-angled.
 *   node scripts/patch-supplier-phone-header-filters.js            dry run
 *   node scripts/patch-supplier-phone-header-filters.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "on a phone: the filters behind one \"Filter\" button (a full screen of filters), the rest of the box hidden", "done": "patch-supplier-phone-header-filters", "pairs": [["import React, { useMemo, useState } from \"react\";\nimport { Search, Check, X, AlertTriangle, Store } from \"lucide-react\";", "import React, { useMemo, useState } from \"react\";\nimport { Search, Check, X, AlertTriangle, Store, SlidersHorizontal } from \"lucide-react\";      // patch-supplier-phone-header-filters: SlidersHorizontal\nimport { useScreen } from \"./responsive\";      // patch-supplier-phone-header-filters", false], ["  const [stock, setStock] = useState(\"all\");\n", "  const [stock, setStock] = useState(\"all\");\n  const phone = useScreen() === \"phone\";      // patch-supplier-phone-header-filters: on a phone the filters open as their own screen\n  const [sheet, setSheet] = useState(false);\n", false], ["      <div style={{ background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 14, padding: \"12px 14px\", marginBottom: 14 }}>\n        {query == null && (\n        <div style={row}>", "      {phone && (() => {      /* patch-supplier-phone-header-filters: one row: (own search) + Filter (with how many are on) + Sort */\n        const F = { zh: [\"筛选\", \"筛选商品\", \"显示\", \"个商品\", \"清除全部\"], en: [\"Filter\", \"Filter products\", \"Show\", \"products\", \"Clear all\"], tr: [\"Filtre\", \"Ürünleri filtrele\", \"Göster:\", \"ürün\", \"Tümünü temizle\"], ar: [\"تصفية\", \"تصفية المنتجات\", \"عرض\", \"منتج\", \"مسح الكل\"] }[lang] || null;\n        const on = [status !== \"all\", stock !== \"all\", Boolean(category), Boolean(part), Boolean(brand), priceMin !== \"\" || priceMax !== \"\"].filter(Boolean).length;\n        return (\n          <div data-testid=\"pb-filter-bar\" style={{ display: \"flex\", flexWrap: \"nowrap\", alignItems: \"center\", gap: 8, marginBottom: 10 }}>\n            {query == null && (\n              <span style={{ display: \"flex\", flexWrap: \"nowrap\", alignItems: \"center\", gap: 8, height: 40, boxSizing: \"border-box\", border: `1px solid ${C.line}`, borderRadius: 10, padding: \"0 12px\", background: \"#fff\", flex: 1, minWidth: 0 }}>\n                <Search size={14} color={C.muted} />\n                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: \"none\", outline: \"none\", background: \"none\", width: \"100%\", minWidth: 0, color: C.ink }} />\n              </span>\n            )}\n            <button type=\"button\" data-testid=\"pb-filter-open\" onClick={() => setSheet(true)} aria-label={(F || [\"Filter\"])[0]}\n              style={{ ...font, flex: \"none\", display: \"inline-flex\", alignItems: \"center\", gap: 6, height: 40, padding: \"0 14px\", borderRadius: 10, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : \"#fff\", color: on ? \"#fff\" : C.ink, fontSize: 13.5, fontWeight: 800, cursor: \"pointer\" }}>\n              <SlidersHorizontal size={16} />{(F || [\"Filter\"])[0]}\n              {on > 0 && <b style={{ minWidth: 18, height: 18, borderRadius: 999, background: C.signal, color: C.navy, fontSize: 11, display: \"inline-grid\", placeItems: \"center\", padding: \"0 5px\", boxSizing: \"border-box\" }}>{on}</b>}\n            </button>\n            {query != null && (\n              <span data-pb-bar-sort=\"\" style={{ marginInlineStart: \"auto\", minWidth: 0 }}>\n                <Pick label={L.sort} value={sort === \"newest\" ? \"\" : sort} onChange={(v) => setSort(v || \"newest\")} font={font} allText={L.sorts.newest} options={Object.entries(L.sorts).filter(([id]) => id !== \"newest\")} />\n              </span>\n            )}\n          </div>\n        );\n      })()}\n      <div data-pb-filters={phone ? (sheet ? \"open\" : \"closed\") : undefined} style={{ background: \"#fff\", border: `1px solid ${C.line}`, borderRadius: 14, padding: \"12px 14px\", marginBottom: 14 }}>\n        {phone && sheet && (\n          <div data-pb-sheet-head=\"\" style={{ position: \"sticky\", top: 0, zIndex: 2, display: \"flex\", flexWrap: \"nowrap\", alignItems: \"center\", gap: 10, padding: \"14px 0\", margin: \"0 0 4px\", background: \"#fff\", borderBottom: `1px solid ${C.line}` }}>\n            <b style={{ ...font, flex: 1, fontSize: 18, fontWeight: 900, color: C.ink }}>{({ zh: \"筛选商品\", tr: \"Ürünleri filtrele\", ar: \"تصفية المنتجات\" })[lang] || \"Filter products\"}</b>\n            <button type=\"button\" aria-label=\"×\" onClick={() => setSheet(false)} style={{ width: 36, height: 36, border: \"none\", background: C.canvas, borderRadius: 10, display: \"grid\", placeItems: \"center\", cursor: \"pointer\" }}><X size={18} color={C.ink} /></button>\n          </div>\n        )}\n        {query == null && (\n        <div data-pb-search=\"\" style={row}>", false], ["              options={Object.entries(L.sorts).filter(([id]) => id !== \"newest\")} />\n          </span>\n        </div>\n      </div>\n      {belowFilters &&", "              options={Object.entries(L.sorts).filter(([id]) => id !== \"newest\")} />\n          </span>\n        </div>\n        {phone && sheet && (\n          <div data-pb-sheet-foot=\"\" style={{ position: \"sticky\", bottom: 0, display: \"flex\", flexWrap: \"nowrap\", gap: 8, padding: \"12px 0 4px\", marginTop: 14, background: \"#fff\", borderTop: `1px solid ${C.line}` }}>\n            <button type=\"button\" onClick={clear} style={{ ...font, flex: 1, height: 46, borderRadius: 10, border: `1.5px solid ${C.line}`, background: \"#fff\", color: C.ink, fontSize: 14, fontWeight: 800, cursor: \"pointer\" }}>{({ zh: \"清除全部\", tr: \"Tümünü temizle\", ar: \"مسح الكل\" })[lang] || \"Clear all\"}</button>\n            <button type=\"button\" data-testid=\"pb-filter-apply\" onClick={() => setSheet(false)} style={{ ...font, flex: 2, height: 46, borderRadius: 10, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 14, fontWeight: 800, cursor: \"pointer\" }}>{({ zh: `显示 ${shown.length} 个商品`, tr: `${shown.length} ürünü göster`, ar: `عرض ${shown.length} منتج` })[lang] || `Show ${shown.length} products`}</button>\n          </div>\n        )}\n      </div>\n      {belowFilters &&", false]]}, {"file": "apps/supplier-portal/src/responsive.js", "what": "phone header layout; no subtitles; filter screen", "done": "patch-supplier-phone-header-filters", "pairs": [["${P} [data-testid=opportunities-see-all] { height: 30px !important; font-size: 12px !important; }\n`;\n", "${P} [data-testid=opportunities-see-all] { height: 30px !important; font-size: 12px !important; }\n/* patch-supplier-phone-header-filters: phone header: the photo beside the title, search and bell below, no subtitle; no \"buyers want them\" line; product filters behind one button */\n${P} [data-leap-header] > div:nth-child(2) { display: grid !important; grid-template-columns: minmax(0, 1fr) auto; column-gap: 10px !important; row-gap: 10px !important; align-items: center !important; }\n${P} [data-leap-header] > div:nth-child(2) > div:first-child { grid-column: 1; grid-row: 1; }\n${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(3) { display: none !important; }\n${P} [data-leap-header-tools] { display: contents !important; }\n${P} [data-leap-header-tools] > :first-child { grid-column: 1; grid-row: 2; width: 100%; justify-self: stretch; }\n${P} [data-leap-header-tools] > :first-child > * { width: 100% !important; max-width: none !important; box-sizing: border-box; }\n${P} [data-leap-header-tools] > :nth-child(2) { grid-column: 2; grid-row: 2; }\n${P} [data-leap-header-tools] > :last-child { grid-column: 2; grid-row: 1; justify-self: end; }\n${P} [data-opp-text] { display: none !important; }\n${P} [data-pb-filters=closed] { display: none !important; }\n${P} [data-pb-filters=open] { position: fixed; inset: 0; z-index: 1000; margin: 0 !important; border: none !important; border-radius: 0 !important; padding: 0 16px 12px !important; overflow-y: auto; display: flex; flex-direction: column; }\n${P} [data-pb-filters=open] > [data-pb-search] { display: none !important; }\n${P} [data-pb-filters=open] > [data-pb-segs], ${P} [data-pb-filters=open] > [data-pb-picks] { margin-top: 12px !important; padding-top: 12px !important; }\n${P} [data-pb-filters=open] > [data-pb-sheet-foot] { margin-top: auto !important; }\n${P} [data-pb-bar-sort] label { height: 40px !important; }\n${P} [data-pb-bar-sort] select { max-width: 110px !important; }\n`;\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-phone-header-filters`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
