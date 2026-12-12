#!/usr/bin/env node
/* patch-category-colour-squares: supplier portal, Overview (and Opportunities): "Your main categories" as colour squares with sharp corners (applies on top of patch-category-colour-circles).
 *   Each category is a square (no rounded corners) in its own colour (the same colour for every supplier), with a thin white edge. The photo's white
 *   background takes on the colour. A category without a photo shows its first two letters on the same colour. Brand logos are unchanged.
 *   node scripts/patch-category-colour-squares.js            dry run
 *   node scripts/patch-category-colour-squares.js --write    applies it
 */

const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/OpportunitiesPage.jsx", "what": "the main categories are colour squares with sharp corners", "done": "patch-category-colour-squares", "pairs": [["// patch-supplier-tabs-order: the main categories are circles\n// patch-category-colour-circles: each category is a circle in its own colour (the same colour for every supplier, from its id), with a thin\n// white ring; the photo's white background takes on the colour (multiply). No photo = the first two letters on the same colour.\nconst CAT_COLOURS = [\"#FFD36B\", \"#9EC9FF\", \"#8FE0BE\", \"#FFB3A7\", \"#C9B6FF\", \"#FFC58A\"];", "// patch-supplier-tabs-order: the main categories are circles\n// patch-category-colour-squares: each category is a square with sharp corners in its own colour (the same colour for every supplier, from its id), with a thin\n// white edge; the photo's white background takes on the colour (multiply). No photo = the first two letters on the same colour.\nconst CAT_COLOURS = [\"#FFD36B\", \"#9EC9FF\", \"#8FE0BE\", \"#FFB3A7\", \"#C9B6FF\", \"#FFC58A\"];", false], ["}\nconst CAT_CIRCLE = { display: \"inline-grid\", placeItems: \"center\", width: 44, height: 44, borderRadius: \"50%\", overflow: \"hidden\", isolation: \"isolate\", flex: \"none\", boxShadow: \"0 0 0 2px rgba(255,255,255,0.85), 0 2px 6px rgba(0,0,0,0.3)\" };\nfunction MainCategoryPhotos({ data, lang }) {", "}\nconst CAT_SQUARE = { display: \"inline-grid\", placeItems: \"center\", width: 44, height: 44, borderRadius: 0, overflow: \"hidden\", isolation: \"isolate\", flex: \"none\", boxShadow: \"0 0 0 2px rgba(255,255,255,0.85), 0 2px 6px rgba(0,0,0,0.3)\" };\nfunction MainCategoryPhotos({ data, lang }) {", false], ["      {data.categories.map((c) => c.photoUrl\n        ? <span key={c.id} title={catName(lang, c)} data-testid=\"main-category-photo\" data-cat-tile=\"\" style={{ ...CAT_CIRCLE, background: categoryColour(c.id) }}><img src={imgSrc(c.photoUrl)} alt={catName(lang, c)} style={{ width: \"92%\", height: \"92%\", objectFit: \"contain\", mixBlendMode: \"multiply\" }} /></span>\n        : <span key={c.id} title={catName(lang, c)} data-cat-tile=\"\" style={{ ...CAT_CIRCLE, background: categoryColour(c.id), color: \"#0B3146\", fontSize: 15, fontWeight: 800 }}>{String(catName(lang, c)).trim().slice(0, 2).toUpperCase()}</span>)}\n    </>", "      {data.categories.map((c) => c.photoUrl\n        ? <span key={c.id} title={catName(lang, c)} data-testid=\"main-category-photo\" data-cat-tile=\"\" style={{ ...CAT_SQUARE, background: categoryColour(c.id) }}><img src={imgSrc(c.photoUrl)} alt={catName(lang, c)} style={{ width: \"92%\", height: \"92%\", objectFit: \"contain\", mixBlendMode: \"multiply\" }} /></span>\n        : <span key={c.id} title={catName(lang, c)} data-cat-tile=\"\" style={{ ...CAT_SQUARE, background: categoryColour(c.id), color: \"#0B3146\", fontSize: 15, fontWeight: 800 }}>{String(catName(lang, c)).trim().slice(0, 2).toUpperCase()}</span>)}\n    </>", false]]}, {"file": "apps/supplier-portal/src/responsive.js", "what": "sharp corners, and room for the white edge on a phone", "done": "patch-category-colour-squares", "pairs": [["/* patch-supplier-tabs-order: the main categories stay circles on a phone */\n${P} [data-opp-tiles] > [data-cat-tile] { border-radius: 50% !important; }\n/* patch-category-colour-circles: room for the white ring around the colour circles, so the first one is not cut off */\n${P} [data-opp-tiles]:has(> [data-cat-tile]) { padding: 3px 3px 5px !important; }", "/* patch-supplier-tabs-order: the main categories stay circles on a phone */\n${P} [data-opp-tiles] > [data-cat-tile] { border-radius: 0 !important; }      /* patch-category-colour-squares: squares with sharp corners */\n/* patch-category-colour-squares: room for the white edge around the colour squares, so the first one is not cut off */\n${P} [data-opp-tiles]:has(> [data-cat-tile]) { padding: 3px 3px 5px !important; }", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-category-colour-squares`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
