#!/usr/bin/env node
/**
 * Mobile app: "BOTTOM OVERFLOWED BY 2.8 PIXELS" under the product name on the product cards (home, category, search, wishlist...).
 *  - The name box (2 lines) now clips anything that measures taller than it, so the yellow stripe cannot appear.
 *  - Every line of the card title is a fixed height (bold name, part number chip, Arabic and years all the same), so the 2 lines fit.
 *  - Takes back the 8 px that patch-product-card-overflow added to the card, if that patch was run.
 * Safe whether or not patch-product-card-overflow / patch-product-title-fit were run. App only (no API change).
 *   node scripts/patch-product-title-clip.js            dry run
 *   node scripts/patch-product-title-clip.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/mobile/lib/widgets/product_title.dart", "what": "Card title: every line exactly the font's line height (the part-number chip and years no longer make a line taller); (the 2-line title); (the sliding second row: its height is the line height); (the first row); (the second row)", "done": "  // patch-product-title-fit: every line of the card title is exactly fontSize x height tall, whatever mix of fonts is in it", "pairs": [["  TextStyle get pn => base.copyWith(", "  // patch-product-title-fit: every line of the card title is exactly fontSize x height tall, whatever mix of fonts is in it\n  // (bold name, the smaller monospace part number, Arabic, the years). Without it 2 lines came out ~2.8 px taller than their box.\n  StrutStyle get strut => StrutStyle(fontSize: base.fontSize, height: base.height, forceStrutHeight: base.height != null, leading: base.height != null ? 0 : null);\n  TextStyle get pn => base.copyWith(", false], ["      return Text.rich(all, maxLines: 2, overflow: TextOverflow.ellipsis);\n", "      return Text.rich(all, maxLines: 2, overflow: TextOverflow.ellipsis, strutStyle: look.strut);\n", false], ["    final rowHeight = p.height;\n", "    final rowHeight = look.base.height != null ? (look.base.fontSize ?? 14) * look.base.height! : p.height;\n", false], ["          Text.rich(_spans(toks.sublist(0, first), look, isAr), maxLines: 1, softWrap: false, overflow: TextOverflow.clip),\n", "          Text.rich(_spans(toks.sublist(0, first), look, isAr), maxLines: 1, softWrap: false, overflow: TextOverflow.clip, strutStyle: look.strut),\n", false], ["            child: Text.rich(restSpan, maxLines: 1, softWrap: false),\n", "            child: Text.rich(restSpan, maxLines: 1, softWrap: false, strutStyle: look.strut),\n", false]]}, {"file": "apps/mobile/lib/widgets/product_card.dart", "what": "Product card: the name box clips anything past its 2 lines instead of showing the overflow stripe; (if there) card height back to 156 (undoes patch-product-card-overflow)", "done": "                // patch-product-title-clip: the title may measure a few px taller than its 2 lines on some fonts; it is clipped, never a yellow stripe", "pairs": [["                child: ProductTitle(title: p.fitTitle, name: _truncatedName(p.name), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, height: 1.3)),\n", "                // patch-product-title-clip: the title may measure a few px taller than its 2 lines on some fonts; it is clipped, never a yellow stripe\n                child: ClipRect(\n                  child: OverflowBox(\n                    alignment: AlignmentDirectional.topStart,\n                    minHeight: 0,\n                    maxHeight: double.infinity,\n                    child: ProductTitle(title: p.fitTitle, name: _truncatedName(p.name), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, height: 1.3)),\n                  ),\n                ),\n", false], ["  // patch-product-card-overflow: +8 spare (was 156) -- some phones/fonts drew the lines a few px taller (\"bottom overflowed by 2.8 px\").\n  return imageHeight + 164;\n", "  // patch-product-title-clip: back to 156 -- the overflow was inside the title, not the card's height.\n  return imageHeight + 156;\n", "maybe"]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-product-title-clip`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Stop the app (q in the flutter run window) and start it again with flutter run, or press R (capital).");
