#!/usr/bin/env node
/**
 * Supplier portal > Products > Bulk edit (patch-bulk-edit-in-filters): "Change prices" (with "N selected") moves into the filter box
 * under it, at the right end of the Status / Stock row, as a navy pill with the gold button. The separate strip above the filters is gone.
 * Frontend only. Run after patch-product-cards-navy.
 *   node scripts/patch-bulk-edit-in-filters.js            dry run
 *   node scripts/patch-bulk-edit-in-filters.js --write    applies it
 */
const DATA = {"created":[],"replaced":[],"anchored":[{"file":"apps/supplier-portal/src/ProductBrowser.jsx","what":"bulkAction: a button at the right end of the Status / Stock row (Bulk edit: Change prices)","done":"bulkAction","pairs":[["onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(\", \") }) {","onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(\", \"), bulkAction = null }) {      // patch-bulk-edit-in-filters: bulkAction"],["          <Seg label={L.stock} value={stock} onChange={setStock} font={font} options={[\"all\", \"in\", \"low\", \"out\"].map((s) => [s, L.stocks[s]])} />\n","          <Seg label={L.stock} value={stock} onChange={setStock} font={font} options={[\"all\", \"in\", \"low\", \"out\"].map((s) => [s, L.stocks[s]])} />\n          {bulkAction && <span style={{ marginLeft: \"auto\" }}>{bulkAction}</span>}\n"]]},{"file":"apps/supplier-portal/src/App.jsx","what":"Products > Bulk edit: \"Change prices\" inside the filter box (the separate strip above it is gone)","done":"patch-bulk-edit-in-filters","pairs":[["      {/* Bulk edit: tick products (here, or under All / Low stock), then change their prices together */}\n      {tab === \"bulkEdit\" && (\n        <div data-testid=\"products-bulk-edit\" style={{ margin: \"16px 24px 0\", padding: \"12px 16px\", borderRadius: 12, border: `1px solid ${C.line}`, background: C.card, display: \"flex\", alignItems: \"center\", justifyContent: \"space-between\", gap: 12, flexWrap: \"wrap\" }}>\n          <span style={{ fontSize: 13, fontWeight: 700, color: selectedIds.size === 0 ? C.muted : C.ink }}>{selectedIds.size === 0 ? (lang === \"zh\" ? \"请先勾选要调整价格的商品\" : \"Tick the products whose prices you want to change\") : t.products.bulkPriceSelected(selectedIds.size)}</span>\n          <button\n            disabled={selectedIds.size === 0}\n            onClick={() => setShowBulkPriceModal(true)}\n            style={{ ...toolbarButtonStyle(selectedIds.size === 0, { fontFamily: lang === \"zh\" ? \"'Noto Sans SC', sans-serif\" : \"'Inter', sans-serif\" }), background: selectedIds.size === 0 ? C.card : C.signal, color: selectedIds.size === 0 ? C.ink : C.onSignal, border: \"none\" }}\n          >\n            <Settings size={13} /> {lang === \"zh\" ? \"调整价格\" : \"Change prices\"}\n          </button>\n        </div>\n      )}\n","      {/* patch-bulk-edit-in-filters: Bulk edit's \"Change prices\" is now inside the filter box below (bulkAction) */}\n"],["            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)} />","            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)}\n            bulkAction={tab === \"bulkEdit\" ? (\n              <span data-testid=\"products-bulk-edit\" style={{ display: \"inline-flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\", padding: \"5px 5px 5px 14px\", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, fontFamily: lang === \"zh\" ? \"'Noto Sans SC', sans-serif\" : \"'Inter', sans-serif\" }}>\n                <span style={{ fontSize: 12.5, fontWeight: selectedIds.size === 0 ? 600 : 700, color: selectedIds.size === 0 ? C.onNavyMuted : \"#fff\" }}>{selectedIds.size === 0 ? (lang === \"zh\" ? \"请先勾选要调整价格的商品\" : \"Tick the products whose prices you want to change\") : t.products.bulkPriceSelected(selectedIds.size)}</span>\n                <button type=\"button\" disabled={selectedIds.size === 0} onClick={() => setShowBulkPriceModal(true)}\n                  style={{ fontFamily: \"inherit\", display: \"inline-flex\", alignItems: \"center\", gap: 6, border: \"none\", borderRadius: 8, padding: \"8px 14px\", fontSize: 12.5, fontWeight: 800, cursor: selectedIds.size === 0 ? \"default\" : \"pointer\", background: selectedIds.size === 0 ? \"rgba(255,255,255,0.12)\" : C.signal, color: selectedIds.size === 0 ? C.onNavyMuted : C.onSignal }}>\n                  <Settings size={13} /> {lang === \"zh\" ? \"调整价格\" : \"Change prices\"}\n                </button>\n              </span>\n            ) : null} />"]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-bulk-edit-in-filters`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
