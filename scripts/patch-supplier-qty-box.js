#!/usr/bin/env node
/**
 * Supplier portal, order page (design B of "Supplier order: quantity that stands out"): each item's quantity is a solid gold block
 * (x3, 件 / pcs) on the start side of the gold price box, and the bottom of Items shows the order's total pieces (共 4 件 / 4 pieces in total).
 * Apply after patch-hub-checkout-fixes. Only the supplier portal changes.
 *   node scripts/patch-supplier-qty-box.js            dry run
 *   node scripts/patch-supplier-qty-box.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "order page: the quantity in a gold block and the total pieces", "done": "patch-supplier-qty-box", "pairs": [["                          {/* quantity, price each and the line total in a light gold box (design C) */}\n                          <div data-testid=\"item-amount\" style={{ flexShrink: 0, marginInlineStart: 12, textAlign: \"end\", minWidth: 150, background: \"#FDF3DC\", border: \"1.5px solid #F2A71B\", borderRadius: 10, padding: \"6px 12px\" }}>\n                            <div style={{ ...font, fontSize: 11, fontWeight: 600, color: \"#7A5300\", whiteSpace: \"nowrap\" }}>{o.qty} × {it.quantity}{it.unitPriceCny == null ? \"\" : ` · ${tx(lang, tt`每件 ${cny(it.unitPriceCny)}`, tt`${cny(it.unitPriceCny)} each`)}`}</div>\n                            <div style={{ ...font, fontSize: 14, fontWeight: 900, color: \"#241A05\", whiteSpace: \"nowrap\" }}>{it.unitPriceCny == null ? \"—\" : cny(Number(it.unitPriceCny) * Number(it.quantity || 0))}</div>\n                          </div>", "                          {/* patch-supplier-qty-box: design B: the quantity in a solid gold block on the start side of the gold price box, read before the price */}\n                          <div data-testid=\"item-amount\" style={{ flexShrink: 0, marginInlineStart: 12, display: \"flex\", alignItems: \"stretch\", minWidth: 200, border: \"1.5px solid #F2A71B\", borderRadius: 10, overflow: \"hidden\" }}>\n                            <div data-testid=\"item-qty\" aria-label={`${o.qty} ${it.quantity}`} style={{ background: \"#F9B317\", color: \"#241A05\", padding: \"6px 12px\", minWidth: 56, display: \"flex\", flexDirection: \"column\", alignItems: \"center\", justifyContent: \"center\", lineHeight: 1 }}>\n                              <span style={{ ...font, fontSize: 22, fontWeight: 900, whiteSpace: \"nowrap\" }}>×{it.quantity}</span>\n                              <span style={{ ...font, fontSize: 10, fontWeight: 800, marginTop: 3 }}>{tx(lang, \"件\", \"pcs\")}</span>\n                            </div>\n                            <div style={{ background: \"#FDF3DC\", padding: \"6px 12px\", textAlign: \"end\", flex: 1, display: \"flex\", flexDirection: \"column\", justifyContent: \"center\" }}>\n                              {it.unitPriceCny != null && <div style={{ ...font, fontSize: 11, fontWeight: 600, color: \"#7A5300\", whiteSpace: \"nowrap\" }}>{tx(lang, tt`每件 ${cny(it.unitPriceCny)}`, tt`${cny(it.unitPriceCny)} each`)}</div>}\n                              <div style={{ ...font, fontSize: 14, fontWeight: 900, color: \"#241A05\", whiteSpace: \"nowrap\" }}>{it.unitPriceCny == null ? \"—\" : cny(Number(it.unitPriceCny) * Number(it.quantity || 0))}</div>\n                            </div>\n                          </div>", false], ["                        </div>\n                      ))}\n                    </div>\n                  </Card>\n            );\n            const shippingCard = (", "                        </div>\n                      ))}\n                    </div>\n                    {/* patch-supplier-qty-box: the pieces of the whole order, to check the count when packing */}\n                    <div data-testid=\"items-total-pieces\" style={{ display: \"flex\", justifyContent: \"space-between\", alignItems: \"center\", gap: 12, padding: \"10px 18px\", background: \"#FAFBFC\", borderTop: `1px solid ${C.line}` }}>\n                      <span style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{o.itemsTitle}</span>\n                      <span style={{ ...font, fontSize: 12.5, fontWeight: 900, background: \"#0B3146\", color: \"#F9B317\", borderRadius: 999, padding: \"3px 11px\", whiteSpace: \"nowrap\" }}>\n                        {(() => { const n = order.items.reduce((s, x) => s + Number(x.quantity || 0), 0); return tx(lang, tt`共 ${n} 件`, tt`${n} pieces in total`); })()}\n                      </span>\n                    </div>\n                  </Card>\n            );\n            const shippingCard = (", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-qty-box`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal (npm run build in apps\\supplier-portal), push and deploy.");
