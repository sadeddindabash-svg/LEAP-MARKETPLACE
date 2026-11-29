#!/usr/bin/env node
/**
 * Supplier Overview in Chinese = the same boxes as in English:
 *  - "Orders" (the pie): the names beside it kept breaking one character per line in Chinese, making the box and the first row taller.
 *    Now colour | name | number in fixed columns, names break only between words, the pie the same size in both languages.
 *  - Row 2, last box: in Chinese it had the same title as row 1's "Top products"; now 畅销商品 (Top-selling products).
 *   node scripts/patch-overview-zh-same.js            dry run
 *   node scripts/patch-overview-zh-same.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Overview in Chinese: same boxes as English", "done": "patch-overview-zh-same", "pairs": [["    topProductsTitle: lang === \"zh\" ? \"热销商品（按销量）\" : \"Top-selling products\",", "    topProductsTitle: lang === \"zh\" ? \"畅销商品\" : \"Top-selling products\",      // patch-overview-zh-same: not the same title as \"Top products (by units sold)\"", false], ["      <div data-testid=\"outcomes-pie\" style={{ display: \"flex\", alignItems: \"center\", gap: 28, padding: \"16px 20px\" }}>\n        <svg width=\"150\" height=\"150\" viewBox=\"0 0 140 140\" role=\"img\"", "      <div data-testid=\"outcomes-pie\" style={{ display: \"flex\", alignItems: \"center\", gap: 16, padding: \"16px 18px\" }}>\n        <svg width=\"116\" height=\"116\" viewBox=\"0 0 140 140\" role=\"img\" style={{ flexShrink: 0 }}", false], ["        <div style={{ flex: 1 }}>\n          {total === 0 && <div style={{ fontSize: 12.5, color: C.muted }}>{x.empty}</div>}", "        <div style={{ flex: 1, minWidth: 0 }}>\n          {total === 0 && <div style={{ fontSize: 12.5, color: C.muted }}>{x.empty}</div>}", false], ["              <div key={s.key} data-testid={`outcome-${s.key}`} style={{ display: \"flex\", justifyContent: \"space-between\", alignItems: \"center\", padding: \"7px 0\", borderBottom: `1px solid ${C.line}` }}>\n                <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, fontSize: 12.5 }}><i style={{ display: \"inline-block\", width: 11, height: 11, borderRadius: 3, background: s.color }} />{x[s.key]}</span>\n                <b style={{ fontSize: 14 }}>{n} <span style={{ color: C.muted, fontWeight: 400, fontSize: 11.5 }}>{total > 0 ? `${Math.round((n / total) * 100)}%` : \"0%\"}</span></b>", "              // patch-overview-zh-same: colour | name | number + share, in fixed columns, so Chinese keeps the English shape (names break only between words)\n              <div key={s.key} data-testid={`outcome-${s.key}`} style={{ display: \"grid\", gridTemplateColumns: \"11px minmax(0, 1fr) auto\", columnGap: 8, alignItems: \"center\", padding: \"7px 0\", borderBottom: `1px solid ${C.line}` }}>\n                <i style={{ display: \"inline-block\", width: 11, height: 11, borderRadius: 3, background: s.color }} />\n                <span style={{ fontSize: 12.5, lineHeight: 1.35, wordBreak: \"keep-all\", overflowWrap: \"break-word\" }}>{x[s.key]} <span style={{ color: C.muted, fontSize: 11, whiteSpace: \"nowrap\" }}>· {total > 0 ? `${Math.round((n / total) * 100)}%` : \"0%\"}</span></span>\n                <b style={{ fontSize: 14, textAlign: \"right\", whiteSpace: \"nowrap\" }}>{n}</b>", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-overview-zh-same`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
