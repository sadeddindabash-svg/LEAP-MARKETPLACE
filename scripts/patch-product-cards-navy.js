#!/usr/bin/env node
/**
 * Supplier portal > Products: the product cards in navy, like the Overview boxes (gradient, raised shadow), the photo on a light square inside
 * the card, name and price white, category and the cars it fits light blue-grey, Edit a gold button. Run after patch-products-layout.
 *   node scripts/patch-product-cards-navy.js            dry run
 *   node scripts/patch-product-cards-navy.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "product cards in navy", "done": "patch-product-cards-navy", "pairs": [["background: \"#fff\", borderRadius: 14, border: `1px solid ${picked ? C.signal : C.line}`, boxShadow: picked ? `0 0 0 2px ${C.signal}` : \"0 1px 2px rgba(11,49,70,0.05)\" }}>", "background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: \"#C9D6E0\", borderRadius: 14, border: `1px solid ${picked ? C.signal : C.navyDeep}`, boxShadow: picked ? `0 0 0 2px ${C.signal}, 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)` : \"0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)\" }}>      {/* patch-product-cards-navy: the Overview boxes' navy */}", false], ["aspectRatio: \"1 / 1\", background: C.canvas, borderRadius: \"14px 14px 0 0\",", "aspectRatio: \"1 / 1\", background: C.canvas, borderRadius: 10, margin: \"10px 10px 0\",", false], ["<label title={nameOf(p)} style={{ position: \"absolute\", left: 10, top: 10,", "<label title={nameOf(p)} style={{ position: \"absolute\", left: 18, top: 18,", false], ["<div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.3, overflowWrap: \"anywhere\" }}>", "<div style={{ fontSize: 13.5, fontWeight: 800, color: \"#fff\", lineHeight: 1.3, overflowWrap: \"anywhere\" }}>", false], ["<div style={{ fontSize: 11.5, color: C.muted, marginTop: 4, lineHeight: 1.4 }}>{catName(p.category)}", "<div style={{ fontSize: 11.5, color: C.onNavyMuted, marginTop: 4, lineHeight: 1.4 }}>{catName(p.category)}", false], ["fontSize: 11, color: C.torqueInk, background: C.torqueBg, borderRadius: 6, padding: \"2px 7px\", lineHeight: 1.45,", "fontSize: 11, color: \"#CFE0FA\", background: \"rgba(156,195,240,0.16)\", borderRadius: 6, padding: \"2px 7px\", lineHeight: 1.45,", false], ["marginTop: 6, fontSize: 11, color: C.redInk }}><AlertTriangle", "marginTop: 6, fontSize: 11, color: \"#FFB4AC\" }}><AlertTriangle", false], ["padding: \"9px 12px\", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: \"0 0 14px 14px\" }}>", "padding: \"9px 12px\", borderTop: \"1px solid rgba(255,255,255,0.1)\", background: \"rgba(0,0,0,0.12)\", borderRadius: \"0 0 14px 14px\" }}>", false], ["<span style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, whiteSpace: \"nowrap\", flex: \"1 0 100%\" }}>", "<span style={{ fontSize: 14.5, fontWeight: 800, color: \"#fff\", whiteSpace: \"nowrap\", flex: \"1 0 100%\" }}>", false], ["{money(p.price)} <span style={{ fontSize: 10.5, color: C.muted }}>", "{money(p.price)} <span style={{ fontSize: 10.5, color: C.onNavyMuted }}>", false], ["marginLeft: \"auto\", height: 30, padding: \"0 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 12, fontWeight: 800, color: C.navy, cursor: \"pointer\" }}>{L.edit}", "marginLeft: \"auto\", height: 30, padding: \"0 14px\", borderRadius: 8, border: \"none\", background: C.signal, fontSize: 12, fontWeight: 800, color: C.onSignal, cursor: \"pointer\" }}>{L.edit}", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-product-cards-navy`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
