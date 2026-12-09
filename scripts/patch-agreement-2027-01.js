#!/usr/bin/env node
/* patch-agreement-2027-01: Supplier Agreement version 2027-01 (Chinese and English).
 *   New: fake or unsafe parts (section 2), prices and stock (new section 3), holidays (section 4), changes to this agreement (section 8).
 *   New sign-ups record version 2027-01; suppliers who signed 2026-12 keep that version on record.
 *   node scripts/patch-agreement-2027-01.js            dry run
 *   node scripts/patch-agreement-2027-01.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/public/supplier-agreement.html", "what": "Supplier Agreement 2027-01: fake parts, prices and stock, holidays, changes", "done": "patch-agreement-2027-01", "pairs": [["版本 Version 2026-12 · Leap Auto Parts", "版本 Version 2027-01 · Leap Auto Parts", false], ["may edit translations or remove a product.</p>\n  </section>\n", "may edit translations or remove a product.</p>\n    <!-- patch-agreement-2027-01: fake parts -->\n    <p class=\"zh\"><b>假冒或不安全配件：</b>如您提供假冒或不安全的配件，由此产生的全部费用和索赔（包括退款、运费、质检费用以及买家或第三方的索赔）均由您承担，Leap 可以立即关闭您的账户。</p>\n    <p><b>Fake or unsafe parts:</b> if you supply counterfeit or unsafe parts, you bear all resulting costs and claims, including refunds, shipping, inspection costs and claims from buyers or third parties, and Leap may close your account immediately.</p>\n  </section>\n\n  <section>\n    <h2>3. 价格与库存 · Prices and stock</h2>\n    <p class=\"zh\">您必须及时更新门户中的价格和库存。因“缺货”多次拒单的，Leap 可以暂停您的账户或下架相关商品。</p>\n    <p>You keep your prices and stock in the portal up to date. If you repeatedly refuse orders because a part is out of stock, Leap may suspend your account or remove the products concerned.</p>\n  </section>\n", false], ["<h2>3. 订单与发货 · Orders and shipping</h2>", "<h2>4. 订单与发货 · Orders and shipping</h2>", false], ["Leap does not pay it separately.</p>\n  </section>", "Leap does not pay it separately.</p>\n    <p class=\"zh\"><b>休假：</b>您须提前在门户中设置休假日期（例如春节）。休假期间您不会收到新订单；休假开始前收到的订单仍须按时处理。</p>\n    <p><b>Holidays:</b> you set your closing dates in the portal in advance (for example, Chinese New Year). You receive no new orders while closed; orders received before your holiday starts must still be handled on time.</p>\n  </section>", false], ["<h2>4. 退货与质量", "<h2>5. 退货与质量", false], ["<h2>5. 付款", "<h2>6. 付款", false], ["<h2>6. 终止", "<h2>7. 终止", false], ["orders already placed must still be completed.</p>\n  </section>", "orders already placed must still be completed.</p>\n  </section>\n\n  <section>\n    <h2>8. 协议变更 · Changes to this agreement</h2>\n    <p class=\"zh\">Leap 可以更新本协议，并会在新版本生效前至少 14 天通过门户通知您。新版本生效后您继续销售，即表示您接受新版本。</p>\n    <p>Leap may update this agreement and will tell you through the portal at least 14 days before a new version takes effect. If you keep selling after it takes effect, you accept the new version.</p>\n  </section>", false]]}, {"file": "services/api/src/modules/supplierSignup/routes.js", "what": "new suppliers accept version 2027-01", "done": "patch-agreement-2027-01", "pairs": [["const AGREEMENT_VERSION = '2026-12';      // patch-agreement-shipping: prices include local shipping fees", "const AGREEMENT_VERSION = '2027-01';      // patch-agreement-2027-01: fake parts, prices and stock, holidays, changes (2026-12: prices include local shipping fees)", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-agreement-2027-01`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
