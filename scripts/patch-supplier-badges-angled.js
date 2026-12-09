#!/usr/bin/env node
/* patch-supplier-badges-angled: the Live and Draft badges as a thin band at 45 degrees across the photo's top corner.
 *   Green "在售 / Live" on product cards, red "草稿 / Draft" on draft cards. Arabic: the right-hand corner. A list with tick boxes: the other corner.
 *   Apply after patch-supplier-phone-compact (replaces patch-supplier-badge-ribbon and patch-supplier-badge-angled: do not apply those).
 *   node scripts/patch-supplier-badges-angled.js            dry run
 *   node scripts/patch-supplier-badges-angled.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ProductBrowser.jsx", "what": "Live as a thin band at 45 degrees across the photo corner", "done": "patch-supplier-badges-angled", "pairs": [["const LIVE_TEXT = {", "/** patch-supplier-badges-angled: a thin band at 45 degrees across the photo's top corner (corner: \"left\" | \"right\"); the photo box must clip (overflow hidden). */\nexport function CornerRibbon({ text, color, corner = \"left\", testId }) {\n  const left = corner === \"left\";\n  return (\n    <span data-testid={testId} style={{ position: \"absolute\", top: 0, [left ? \"left\" : \"right\"]: 0, width: 84, height: 84, overflow: \"hidden\", pointerEvents: \"none\", zIndex: 2 }}>\n      <span style={{ position: \"absolute\", top: 16, [left ? \"left\" : \"right\"]: -30, width: 120, transform: `rotate(${left ? -45 : 45}deg)`, textAlign: \"center\", background: color, color: \"#fff\",\n        fontSize: 11, fontWeight: 800, lineHeight: \"14px\", padding: \"3px 0\", whiteSpace: \"nowrap\", boxShadow: \"0 2px 4px rgba(0,0,0,0.25)\" }}>{text}</span>\n    </span>\n  );\n}\nconst LIVE_TEXT = {", false], [" : st === \"active\" ? <span data-testid=\"live-badge\" style={{ fontSize: 11, fontWeight: 800, color: \"#fff\", background: \"#1E9D6B\", borderRadius: 999, padding: \"2px 9px\", whiteSpace: \"nowrap\", boxShadow: \"0 1px 3px rgba(0,0,0,0.2)\" }}>● {LIVE_TEXT[lang] || LIVE_TEXT.en}</span> : pill(", " : st === \"active\" ? null : pill(", false], ["</span>      {/* patch-supplier-lists-light */}", "</span>      {/* patch-supplier-lists-light */}\n                {/* patch-supplier-badges-angled: Live is a green band across the photo's top corner (the other corner when the card has a tick box there) */}\n                {st === \"active\" && !p.hiddenFromBuyers && <CornerRibbon testId=\"live-badge\" text={LIVE_TEXT[lang] || LIVE_TEXT.en} color=\"#1E9D6B\" corner={(lang === \"ar\") === Boolean(selectable) ? \"left\" : \"right\"} />}", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "Draft as a thin band at 45 degrees across the photo corner", "done": "patch-supplier-badges-angled", "pairs": [["import ProductBrowser from \"./ProductBrowser\";", "import ProductBrowser, { CornerRibbon } from \"./ProductBrowser\";      // patch-supplier-badges-angled: CornerRibbon\n//", false], ["<span style={{ ...font, position: 'absolute', insetInlineStart: 10, bottom: 8, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap', color: '#fff', background: '#C8372D', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} data-testid=\"draft-badge\">{d.rejected ? cascadeLabel('草稿 · 已拒绝', 'Draft · rejected') : cascadeLabel('草稿', 'Draft')}</span>", "<CornerRibbon testId=\"draft-badge\" color=\"#C8372D\" corner={lang === \"ar\" ? \"right\" : \"left\"} text={d.rejected ? cascadeLabel('草稿 · 已拒绝', 'Draft · rejected') : cascadeLabel('草稿', 'Draft')} />{/* patch-supplier-badges-angled */}", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-badges-angled`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
