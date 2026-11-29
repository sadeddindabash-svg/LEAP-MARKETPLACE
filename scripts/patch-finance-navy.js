#!/usr/bin/env node
/**
 * Supplier portal > Finance (patch-finance-navy): the page in the portal's navy.
 *  - The payment-terms line: a navy strip. Row 1: Ready to be paid in navy with a gold top edge; Not due yet, Paid out so far
 *    (and To be recovered) and Payout account white with a navy top edge, navy icons and navy amounts; Edit in navy.
 *  - Row 2: navy title bars, light navy column headings, navy order chips, the status as a coloured pill, amounts in bold navy.
 *  Frontend only. Run AFTER patch-finance-rows.
 *   node scripts/patch-finance-navy.js            dry run
 *   node scripts/patch-finance-navy.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Finance in navy: navy terms strip, boxes with navy/gold top edges and navy amounts, navy title bars, navy order chips, status pills", "done": "patch-finance-navy", "pairs": [["function FinancePage({ focusPayout = false } = {}) {", "// patch-finance-navy: the Finance page's boxes and title bars in the portal's navy\nconst FIN_NAVY_CSS = \"[data-finance-navy] thead th{background:#EEF3F7!important;color:#1F5574!important;border-bottom:1px solid #D9E3EB!important}\";\nfunction FinanceKpi({ navy = false, label, value, sub, icon: Icon, tone = null }) {\n  const font = useBodyFont();\n  return (\n    <div data-testid=\"finance-kpi\" style={{ ...font, minWidth: 0, borderRadius: 14, padding: \"14px 16px\", borderTop: `4px solid ${navy ? C.signal : C.navy}`, background: navy ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : \"#fff\", color: navy ? \"#fff\" : C.ink, boxShadow: navy ? \"0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)\" : \"0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)\" }}>\n      <div style={{ display: \"flex\", alignItems: \"center\", justifyContent: \"space-between\", gap: 8 }}>\n        <span style={{ fontSize: 12.5, fontWeight: 700, color: navy ? C.onNavyMuted : C.muted }}>{label}</span>\n        {Icon && <span aria-hidden=\"true\" style={{ width: 28, height: 28, borderRadius: 8, background: navy ? \"rgba(249,179,23,0.16)\" : C.navy, display: \"inline-flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}><Icon size={15} color={C.signal} /></span>}\n      </div>\n      <div style={{ fontSize: 24, fontWeight: 900, margin: \"6px 0 2px\", color: navy ? \"#fff\" : tone || C.navy, whiteSpace: \"nowrap\", overflow: \"hidden\", textOverflow: \"ellipsis\" }}>{value}</div>\n      <div style={{ fontSize: 12, color: navy ? C.onNavyMuted : C.muted }}>{sub}</div>\n    </div>\n  );\n}\nfunction FinanceCardHead({ title }) {\n  const font = useBodyFont();\n  return (\n    <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 10, padding: \"13px 18px\", borderRadius: \"14px 14px 0 0\", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: \"#fff\", fontSize: 14.5, fontWeight: 800 }}>\n      <span aria-hidden=\"true\" style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />{title}\n    </div>\n  );\n}\n\nfunction FinancePage({ focusPayout = false } = {}) {"], ["  return (\n    <div>\n      <TopBar title={fi.title} subtitle={finance ? fi.subtitle(finance.returnWindowDays) : \"\"} />", "  return (\n    <div data-finance-navy=\"\">\n      <style>{FIN_NAVY_CSS}</style>\n      <TopBar title={fi.title} subtitle={finance ? fi.subtitle(finance.returnWindowDays) : \"\"} />"], ["<div data-testid=\"payment-terms-banner\" style={{ ...font, background: C.torqueBg || \"#EAF1FA\", color: C.torque, borderRadius: 10, padding: \"10px 14px\", fontSize: 13, fontWeight: 700 }}>{fi.termBanner(fi.terms[finance.paymentTerm](finance.paymentTermDays))}</div>", "<div data-testid=\"payment-terms-banner\" style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 10, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: \"#fff\", borderRadius: 10, padding: \"9px 14px\", fontSize: 13, fontWeight: 700 }}><span aria-hidden=\"true\" style={{ width: 26, height: 26, borderRadius: 8, background: \"rgba(249,179,23,0.18)\", display: \"inline-flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}><Wallet size={14} color={C.signal} /></span>{fi.termBanner(fi.terms[finance.paymentTerm](finance.paymentTermDays))}</div>"], ["<KpiCard navy label={fi.kpiReady}", "<FinanceKpi navy label={fi.kpiReady}"], ["<KpiCard label={fi.kpiRecover}", "<FinanceKpi label={fi.kpiRecover}"], ["<KpiCard label={fi.kpiWaiting}", "<FinanceKpi label={fi.kpiWaiting}"], ["<KpiCard label={fi.kpiPaid}", "<FinanceKpi label={fi.kpiPaid}"], ["sub={fi.kpiRecoverSub(finance.toRecover.count)} icon={RotateCcw} accent={C.red} />", "sub={fi.kpiRecoverSub(finance.toRecover.count)} icon={RotateCcw} accent={C.red} tone={C.red} />"], ["<div data-testid=\"finance-payout-account\" style={{ background: \"#fff\", borderRadius: 14, padding: \"14px 16px\", ", "<div data-testid=\"finance-payout-account\" style={{ background: \"#fff\", borderRadius: 14, borderTop: `4px solid ${C.navy}`, padding: \"14px 16px\", "], ["<button onClick={() => setIsEditing(true)} style={{ ...font, padding: \"4px 10px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 12, fontWeight: 700,", "<button onClick={() => setIsEditing(true)} style={{ ...font, padding: \"4px 10px\", borderRadius: 8, border: `1px solid ${C.navy}`, background: C.navy, color: \"#fff\", fontSize: 12, fontWeight: 700,"], ["<div style={{ display: \"flex\", alignItems: \"center\", gap: 8, fontSize: 15, fontWeight: 800, color: C.ink }}><CreditCard size={17} color={C.muted} />", "<div style={{ display: \"flex\", alignItems: \"center\", gap: 8, fontSize: 15, fontWeight: 800, color: C.navy }}><CreditCard size={17} color={C.navySoft} />"], ["<Card title={fi.ordersTitle} style={{ flex: 1 }}>", "<Card style={{ flex: 1 }}>\n                    <FinanceCardHead title={fi.ordersTitle} />"], ["<Card title={fi.recordsTitle} style={{ flex: 1 }}>", "<Card style={{ flex: 1 }}>\n              <FinanceCardHead title={fi.recordsTitle} />"], ["<Td style={{ fontWeight: 600 }}>{o.orderId}</Td>", "<Td><span style={{ fontFamily: \"'JetBrains Mono', monospace\", fontSize: 12, fontWeight: 700, background: C.navy, color: \"#fff\", borderRadius: 6, padding: \"3px 8px\", borderLeft: `3px solid ${C.signal}`, whiteSpace: \"nowrap\" }}>{o.orderId}</span></Td>"], ["<Td style={{ color: o.state === \"recover\" ? C.red : o.state === \"owed\" ? C.gauge : C.muted, fontWeight: 600 }}>{fi.states[o.state] || o.state}</Td>", "<Td><span style={{ fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: \"3px 10px\", whiteSpace: \"nowrap\", ...(o.state === \"recover\" ? { background: \"#FBE7E5\", color: \"#B42318\" } : o.state === \"owed\" ? { background: \"#E6F4EA\", color: \"#1E7A34\" } : o.state === \"on_hold\" ? { background: \"#EEF0F3\", color: \"#4B5563\" } : { background: \"#FDF3DC\", color: \"#8A5A12\" }) }}>{fi.states[o.state] || o.state}</span></Td>"], ["<Td align=\"right\" style={{ color: o.state === \"recover\" ? C.red : C.ink, fontWeight: 600 }}>{o.state === \"recover\"", "<Td align=\"right\" style={{ color: o.state === \"recover\" ? C.red : C.navy, fontWeight: 800 }}>{o.state === \"recover\""]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-finance-navy`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
