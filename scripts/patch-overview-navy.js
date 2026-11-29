#!/usr/bin/env node
/**
 * Supplier Overview (English and Chinese): every box in the admin's "Total sales" look: navy gradient, soft shine on top, raised shadow;
 * title small, in capitals and gold; numbers white; other text light blue-grey; graphs and the pie on navy. Overview only.
 *   node scripts/patch-overview-navy.js            dry run
 *   node scripts/patch-overview-navy.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Overview boxes in the admin \"Total sales\" look", "done": "patch-overview-navy", "pairs": [["      <div style={{ padding: 24, display: \"flex\", flexDirection: \"column\", gap: 20 }}>\n        {/* patch-overview-rows: Row 1", "      <div data-ov-navy=\"\" style={{ padding: 24, display: \"flex\", flexDirection: \"column\", gap: 20 }}>\n        {/* patch-overview-navy: every box in the admin \"Total sales\" look: navy gradient, soft shine, raised shadow, small gold title, white numbers,\n            light text, graphs on navy (English and Chinese) */}\n        <style>{\"[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]{position:relative;background:linear-gradient(135deg,#07202F,#0B3146 55%,#1F5574)!important;border-color:#07202F!important;box-shadow:0 1px 3px rgba(11,49,70,.12),0 3px 6px rgba(11,49,70,.2),0 10px 24px rgba(11,49,70,.18)!important;color:#C9D6E0}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]::before{content:\\\"\\\";position:absolute;left:0;right:0;top:0;height:45%;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,0));pointer-events:none}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]>div:first-child[style*=\\\"border-bottom\\\"]{background:transparent!important;border-bottom:none!important;padding:14px 18px 4px!important}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]>div:first-child[style*=\\\"border-bottom\\\"]>span{color:#F9B317!important;font-size:11px!important;font-weight:700!important;letter-spacing:.08em;text-transform:uppercase}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]>div:first-child[style*=\\\"border-bottom\\\"]>span>span[aria-hidden]{display:none}[data-ov-navy] [style*=\\\"color: rgb(20, 23, 28)\\\"]{color:#fff!important}[data-ov-navy] [style*=\\\"color: rgb(99, 107, 120)\\\"]{color:#9FB4C3!important}[data-ov-navy] [style*=\\\"border-bottom: 1px solid rgb(228, 230, 234)\\\"]{border-bottom-color:rgba(255,255,255,.1)!important}[data-ov-navy] [style*=\\\"background: rgb(228, 230, 234)\\\"],[data-ov-navy] [style*=\\\"background: rgb(238, 240, 243)\\\"],[data-ov-navy] [style*=\\\"background: rgb(245, 246, 248)\\\"]{background:rgba(255,255,255,.12)!important}[data-ov-navy] .recharts-cartesian-grid line{stroke:rgba(255,255,255,.1)}[data-ov-navy] .recharts-cartesian-axis-line{stroke:rgba(255,255,255,.15)}[data-ov-navy] .recharts-cartesian-axis-tick text{fill:#9FB4C3!important}[data-ov-navy] [data-testid=outcomes-pie] circle[stroke=\\\"#E4E6EA\\\"]{stroke:rgba(255,255,255,.12)}[data-ov-navy] [data-testid=outcomes-pie] text{fill:#9FB4C3!important}[data-ov-navy] [data-testid=outcomes-pie] [data-testid=outcomes-total]{fill:#fff!important}[data-ov-navy] svg[class*=\\\"lucide\\\"]{color:#F9B317}\"}</style>\n        {/* patch-overview-rows: Row 1", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-overview-navy`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
