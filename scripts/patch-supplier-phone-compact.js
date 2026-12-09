#!/usr/bin/env node
/* patch-supplier-phone-compact: the supplier portal on a phone, more compact.
 *   Header: smaller title, the subtitle on one line, no lone tab (the title already says it).
 *   "Leap is looking for": smaller text, photos and buttons; a smaller box.
 *   Overview boxes (payout summary, order status, orders, top products, trend, recent orders, low stock, top selling): as tall as
 *     what they hold, on a phone and a tablet (more data = taller, less = shorter). Computer: as before.
 *   Order list (every tab): order number and status on top; each product with its price on one line; the total when there are several.
 *   Apply after patch-supplier-more-fixes.
 *   node scripts/patch-supplier-phone-compact.js            dry run
 *   node scripts/patch-supplier-phone-compact.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "phone order cards: number and status on top, each product with its price on one line", "done": "patch-supplier-phone-compact", "pairs": [["            <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, flexWrap: \"wrap\", width: \"100%\" }}>\n              <span style={{ fontFamily: \"'JetBrains Mono', monospace\", fontSize: 12, fontWeight: 700, background: C.navy, color: \"#fff\", borderRadius: 6, padding: \"2px 7px\" }}>{o.orderId}</span>\n              <span style={{ marginInlineStart: \"auto\" }}><AnswerCountdownChip order={o} /></span>\n            </span>\n            <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>{o.items.map((i) => `${orderItemName(i, lang)} ×${i.quantity}`).join(tx(lang, \"，\", \", \"))}</span>\n            <span style={{ display: \"flex\", alignItems: \"center\", gap: 8, width: \"100%\" }}>\n              <OrderRowStatus o={o} label={t.statusOrder[o.status] || o.status} />\n              <span style={{ marginInlineStart: \"auto\", fontSize: 15, fontWeight: 800, color: C.navy, fontVariantNumeric: \"tabular-nums\" }}>{cny(amount)}</span>\n            </span>\n            {pending && <span style={{ display: \"flex\", alignItems: \"center\", justifyContent: \"center\", height: 44, borderRadius: 10, background: C.signal, color: C.onSignal, fontSize: 14, fontWeight: 800 }}>{tx(lang, \"接单或拒绝\", \"Accept or refuse\")}</span>}\n", "            {/* patch-supplier-phone-compact: the order number and its status on top; then each product with its price on one line; the total when there are several */}\n            <span style={{ display: \"flex\", flexWrap: \"nowrap\", alignItems: \"center\", gap: 8, width: \"100%\" }}>\n              <span style={{ fontFamily: \"'JetBrains Mono', monospace\", fontSize: 12, fontWeight: 700, background: C.navy, color: \"#fff\", borderRadius: 6, padding: \"2px 7px\", whiteSpace: \"nowrap\" }}>{o.orderId}</span>\n              <span style={{ marginInlineStart: \"auto\" }}><OrderRowStatus o={o} label={t.statusOrder[o.status] || o.status} /></span>\n            </span>\n            <span data-testid=\"order-card-items\" style={{ display: \"flex\", flexDirection: \"column\", gap: 4, width: \"100%\" }}>\n              {o.items.map((i, k) => (\n                <span key={k} data-testid=\"order-card-item\" style={{ display: \"flex\", flexWrap: \"nowrap\", alignItems: \"baseline\", gap: 10, width: \"100%\" }}>\n                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, lineHeight: 1.35, overflow: \"hidden\", textOverflow: \"ellipsis\", whiteSpace: \"nowrap\" }}>{orderItemName(i, lang)} <span style={{ color: C.muted, fontWeight: 800 }}>×{i.quantity}</span></span>\n                  <span style={{ fontSize: 14, fontWeight: 800, color: C.navy, fontVariantNumeric: \"tabular-nums\", whiteSpace: \"nowrap\" }}>{i.unitPriceCny == null ? \"—\" : cny(Number(i.unitPriceCny) * Number(i.quantity || 0))}</span>\n                </span>\n              ))}\n              {o.items.length > 1 && (\n                <span data-testid=\"order-card-total\" style={{ display: \"flex\", flexWrap: \"nowrap\", alignItems: \"baseline\", gap: 10, width: \"100%\", borderTop: `1px dashed ${C.line}`, paddingTop: 5, marginTop: 1 }}>\n                  <span style={{ flex: 1, fontSize: 12.5, fontWeight: 700, color: C.muted }}>{tx(lang, \"合计\", \"Total\")}</span>\n                  <span style={{ fontSize: 15, fontWeight: 900, color: C.navy, fontVariantNumeric: \"tabular-nums\", whiteSpace: \"nowrap\" }}>{cny(amount)}</span>\n                </span>\n              )}\n            </span>\n            {pending && (\n              <span style={{ display: \"flex\", flexWrap: \"nowrap\", alignItems: \"center\", gap: 10, width: \"100%\" }}>\n                <AnswerCountdownChip order={o} />\n                <span style={{ flex: 1, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", height: 40, borderRadius: 10, background: C.signal, color: C.onSignal, fontSize: 14, fontWeight: 800 }}>{tx(lang, \"接单或拒绝\", \"Accept or refuse\")}</span>\n              </span>\n            )}\n", false]]}, {"file": "apps/supplier-portal/src/components/PageChrome.jsx", "what": "a phone does not show a lone tab", "done": "patch-supplier-phone-compact", "pairs": [["  if (!tabs || tabs.length === 0) return null;\n", "  if (!tabs || tabs.length === 0) return null;\n  if (screen === \"phone\" && tabs.length === 1) return null;      // patch-supplier-phone-compact: a lone tab repeats the page title\n", false]]}, {"file": "apps/supplier-portal/src/responsive.js", "what": "phone and tablet: boxes as tall as what they hold; compact header and \"Leap is looking for\"", "done": "patch-supplier-phone-compact", "pairs": [["${P} button[data-rr-grid] > :nth-child(6) { display: block !important; grid-column: 1; grid-row: 3; font-size: 11.5px !important; padding-inline-start: 42px; }\n`;\n", "${P} button[data-rr-grid] > :nth-child(6) { display: block !important; grid-column: 1; grid-row: 3; font-size: 11.5px !important; padding-inline-start: 42px; }\n/* patch-supplier-phone-compact: every overview box as tall as what it holds (phone and tablet); a compact header and \"Leap is looking for\" on a phone */\n${PT(\"[data-testid=overview-row-1] > div\")}, ${PT(\"[data-testid=overview-row-2] > div\")} { height: auto !important; overflow: visible !important; }\n${P} [data-ov-navy], ${P} [data-ov-navy] [data-testid=overview-row-1], ${P} [data-ov-navy] [data-testid=overview-row-2] { gap: 12px !important; }\n${P} [data-leap-page] [data-testid=outcomes-pie] [data-testid^=outcome-][style*=\"grid-template-columns\"] { grid-template-columns: 11px minmax(0, 1fr) auto !important; }\n${P} [data-leap-header] { padding-top: 12px !important; }\n${P} [data-leap-header]:not(:has([data-leap-tabbar])) { padding-bottom: 12px !important; }\n${P} [data-leap-header] > div:nth-child(2) { gap: 8px !important; }\n${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:first-child { margin-bottom: 2px !important; }\n${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(2) { font-size: 20px !important; line-height: 26px !important; }\n${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(3) { font-size: 11.5px !important; line-height: 16px !important; margin-top: 2px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n${P} [data-testid=opportunities-box] { padding: 14px !important; }\n${P} [data-testid=opportunities-box] [style*=\"font-size: 21px\"] { font-size: 17px !important; line-height: 1.3 !important; }\n${P} [data-opp-tiles] > * { width: 44px !important; height: 44px !important; border-radius: 9px !important; }\n${P} [data-testid=opportunities-box] [data-opp-who] { gap: 4px !important; }\n${P} [data-testid=opportunities-box] > div:last-child { gap: 8px !important; margin-top: 12px !important; }\n${P} [data-testid=opportunities-card] { padding: 10px 12px !important; gap: 6px !important; }\n${P} [data-testid=opportunities-card] > div:first-child { margin-bottom: 0 !important; gap: 10px !important; }\n${P} [data-testid=opportunities-card] [data-testid^=car-photo] { zoom: 0.72; }\n${P} [data-testid=opportunities-card] [style*=\"font-size: 15px\"] { font-size: 14px !important; }\n${P} [data-testid=opportunities-card] button { height: 28px !important; font-size: 11.5px !important; }\n${P} [data-testid=opportunities-see-all] { height: 30px !important; font-size: 12px !important; }\n`;\n", false]]}, {"file": "apps/supplier-portal/src/i18n/ar.js", "what": "texts for patch-supplier-phone-compact", "done": "patch-supplier-phone-compact", "pairs": [["  \"Edit payout account\": \"تعديل حساب الدفع\",\n};", "  \"Edit payout account\": \"تعديل حساب الدفع\",\n  // patch-supplier-phone-compact\n  \"Total\": \"الإجمالي\",\n};", false]]}, {"file": "apps/supplier-portal/src/i18n/tr.js", "what": "texts for patch-supplier-phone-compact", "done": "patch-supplier-phone-compact", "pairs": [["  \"Edit payout account\": \"Ödeme hesabını düzenle\",\n};", "  \"Edit payout account\": \"Ödeme hesabını düzenle\",\n  // patch-supplier-phone-compact\n  \"Total\": \"Toplam\",\n};", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-phone-compact`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
