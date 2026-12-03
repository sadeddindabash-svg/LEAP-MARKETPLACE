#!/usr/bin/env node
/**
 * Admin: the suppliers' "I can supply this" offers are easy to see.
 *  - Side menu: open offers are added to the Suppliers number (gold), the hover says "N offers to supply (Coverage gaps)".
 *  - Bell list and Overview "Needs you": "Offers to supply a car model" (with the oldest one's age): opens Suppliers > Coverage gaps at the Leads.
 *  - Suppliers: the "🔍 Coverage gaps" button shows "N offers".
 *  - Coverage gaps > Leads: Open (default) / All, each open offer shows its age; Mark handled updates the numbers at once.
 *  - API: /admin-counts adds supplierLeads and supplierLeadsOldestAt. No migration. Run after patch-admin-changes-waiting.
 *   node scripts/patch-admin-supply-offers.js            dry run
 *   node scripts/patch-admin-supply-offers.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/adminCounts/service.js", "what": "counts: open supplier offers", "done": "// patch-admin-supply-offers", "pairs": [["    supplierBankChanges: await one(`SELECT COUNT(*) AS n FROM supplier_change_requests WHERE status = 'pending' AND kind = 'bank'`).catch(() => 0),\n", "    supplierBankChanges: await one(`SELECT COUNT(*) AS n FROM supplier_change_requests WHERE status = 'pending' AND kind = 'bank'`).catch(() => 0),\n    // patch-admin-supply-offers: the suppliers' open \"I can supply this\" offers (Suppliers > Coverage gaps > Leads; migration 175), and the oldest one\n    supplierLeads: await one(`SELECT COUNT(*) AS n FROM supplier_supply_leads WHERE handled_at IS NULL`).catch(() => 0),\n    supplierLeadsOldestAt: await db.query('SELECT MIN(created_at) AS at FROM supplier_supply_leads WHERE handled_at IS NULL').then((r) => r.rows[0].at).catch(() => null),\n", false]]}, {"file": "apps/admin-dashboard/src/adminCounts.js", "what": "Suppliers number: + open offers", "done": "// patch-admin-supply-offers", "pairs": [["    tip = [w ? `${w} ${w === 1 ? \"supplier\" : \"suppliers\"} waiting for approval` : \"\", ch ? `${ch} ${ch === 1 ? \"change\" : \"changes\"} to approve${bk ? ` (${bk} bank ${bk === 1 ? \"account\" : \"accounts\"})` : \"\"}` : \"\"].filter(Boolean).join(\" · \");\n", "    tip = [w ? `${w} ${w === 1 ? \"supplier\" : \"suppliers\"} waiting for approval` : \"\", ch ? `${ch} ${ch === 1 ? \"change\" : \"changes\"} to approve${bk ? ` (${bk} bank ${bk === 1 ? \"account\" : \"accounts\"})` : \"\"}` : \"\"].filter(Boolean).join(\" · \");\n    // patch-admin-supply-offers: + the open \"I can supply this\" offers (gold: good news, nothing is held up)\n    const ld = c.supplierLeads || 0; n += ld;\n    if (ld) tip = [tip, `${ld} ${ld === 1 ? \"offer\" : \"offers\"} to supply (Coverage gaps)`].filter(Boolean).join(\" · \");\n", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "offers: bell, Overview, Coverage gaps button", "done": "// patch-admin-supply-offers", "pairs": [["+ (nav?.navCounts?.supplierChanges || 0);      // patch-admin-changes-waiting", "+ (nav?.navCounts?.supplierChanges || 0) + (nav?.navCounts?.supplierLeads || 0);      // patch-admin-changes-waiting · patch-admin-supply-offers", false], ["    { count: counts.openDisputes, label: \"Open returns/disputes\", page: \"returns\" },\n", "    { count: nav?.navCounts?.supplierLeads || 0, label: \"Offers to supply a car model\", page: \"suppliers\", key: \"supplierLeads\", focus: \"leads\" },      // patch-admin-supply-offers\n    { count: counts.openDisputes, label: \"Open returns/disputes\", page: \"returns\" },\n", false], ["    { page: \"tickets\", count: data.openTickets, tone: \"warn\", title: \"Support tickets\", sub: \"Buyers waiting for an answer\" },\n    { page: \"shippingCosts\", count: data.shippingCostsWaiting || 0,", "    // patch-admin-supply-offers: suppliers who say they can fill a gap (opens Suppliers > Coverage gaps > Leads)\n    { page: \"suppliers\", key: \"supplierLeads\", focus: \"leads\", count: nav?.navCounts?.supplierLeads || 0, tone: \"good\", title: \"Offers to supply a car model\", sub: `Suppliers say they can fill a gap${nav?.navCounts?.supplierLeadsOldestAt ? ` · oldest ${offerAge(nav.navCounts.supplierLeadsOldestAt)}` : \"\"}` },\n    { page: \"tickets\", count: data.openTickets, tone: \"warn\", title: \"Support tickets\", sub: \"Buyers waiting for an answer\" },\n    { page: \"shippingCosts\", count: data.shippingCostsWaiting || 0,", false], ["  const TONE = { bad: { bg: C.redBg, fg: C.redInk }, warn: { bg: C.amberBg, fg: C.amberInk }, info: { bg: C.torqueBg, fg: C.torqueInk } };", "  const TONE = { bad: { bg: C.redBg, fg: C.redInk }, warn: { bg: C.amberBg, fg: C.amberInk }, info: { bg: C.torqueBg, fg: C.torqueInk }, good: { bg: C.gaugeBg, fg: C.gaugeInk } };      // patch-admin-supply-offers: + good", false], ["import { fetchWaitingChanges, changesBySupplier, setSuppliersFocus, takeSuppliersFocus,", "// patch-admin-supply-offers: how long an offer has waited (\"3 h\", \"2 days\")\nconst offerAge = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };\nimport { fetchWaitingChanges, changesBySupplier, setSuppliersFocus, takeSuppliersFocus,", false], ["  const [showGaps, setShowGaps] = useState(false);      // patch-supplier-gaps: the Coverage gaps view\n", "  const [showGaps, setShowGaps] = useState(false);      // patch-supplier-gaps: the Coverage gaps view\n  const [gapsToLeads, setGapsToLeads] = useState(false);      // patch-admin-supply-offers: opened from \"Offers to supply\": go straight to the Leads\n  const supNav = useContext(NavigationContext);\n  const offerCount = (supNav && supNav.navCounts && supNav.navCounts.supplierLeads) || 0;\n", false], ["  useEffect(() => { loadWaiting(); const f = takeSuppliersFocus(); if (f) setSupplierFilter(f); }, []); // eslint-disable-line react-hooks/exhaustive-deps", "  useEffect(() => { loadWaiting(); const f = takeSuppliersFocus(); if (f === \"leads\") { setGapsToLeads(true); setShowGaps(true); } else if (f) setSupplierFilter(f); }, []); // eslint-disable-line react-hooks/exhaustive-deps      // patch-admin-supply-offers: leads", false], [">🔍 Coverage gaps</button>      {/* patch-supplier-gaps */}", ">🔍 Coverage gaps{offerCount > 0 && <span data-testid=\"coverage-gaps-offers\" title=\"Open “I can supply this” offers\" style={{ marginLeft: 8, background: showGaps ? C.navy : C.signal, color: showGaps ? \"#fff\" : C.onSignal, borderRadius: 9, padding: \"1px 7px\", fontSize: 11 }}>{offerCount} {offerCount === 1 ? \"offer\" : \"offers\"}</span>}</button>      {/* patch-supplier-gaps · patch-admin-supply-offers */}", false], ["{showGaps && <CoverageGaps onClose={() => setShowGaps(false)} onOpenSupplier={onOpenSupplier} onSessionExpired={onSessionExpired} />}", "{showGaps && <CoverageGaps focusLeads={gapsToLeads} onClose={() => { setShowGaps(false); setGapsToLeads(false); }} onOpenSupplier={onOpenSupplier} onSessionExpired={onSessionExpired} onLeadsChanged={() => supNav && supNav.refreshCounts && supNav.refreshCounts()} />}", false], ["      navCounts,      // patch-admin-changes-waiting: the side-menu counts (supplier changes waiting) for the Overview and the bell\n", "      navCounts,      // patch-admin-changes-waiting: the side-menu counts (supplier changes waiting) for the Overview and the bell\n      refreshCounts: () => fetchAdminCounts(getStoredToken()).then((c) => setNavCounts(c)).catch(() => {}),      // patch-admin-supply-offers: after Mark handled\n", false]]}, {"file": "apps/admin-dashboard/src/CoverageGaps.jsx", "what": "Leads: Open / All, the age, scroll to them", "done": "// patch-admin-supply-offers", "pairs": [["export default function CoverageGaps({ onClose, onOpenSupplier, onSessionExpired }) {", "// patch-admin-supply-offers: how long an offer has waited\nconst leadAge = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };\n\nexport default function CoverageGaps({ onClose, onOpenSupplier, onSessionExpired, focusLeads = false, onLeadsChanged }) {\n  const [leadView, setLeadView] = useState(\"open\");      // patch-admin-supply-offers: open | all\n  const leadsRef = useRef(null);", false], ["import React, { useEffect, useMemo, useState } from \"react\";", "import React, { useEffect, useMemo, useRef, useState } from \"react\";      // patch-admin-supply-offers: + useRef", false], ["  const handled = async (id) => { try { await api(\"POST\", `/leads/${id}/handled`, {}); load(); } catch (e) { fail(e); } };", "  const handled = async (id) => { try { await api(\"POST\", `/leads/${id}/handled`, {}); load(); if (onLeadsChanged) onLeadsChanged(); } catch (e) { fail(e); } };\n  // patch-admin-supply-offers: opened from \"Offers to supply\": scroll to the Leads once they are loaded\n  useEffect(() => { if (focusLeads && leads && leadsRef.current) leadsRef.current.scrollIntoView({ behavior: \"smooth\", block: \"start\" }); }, [focusLeads, Boolean(leads)]); // eslint-disable-line react-hooks/exhaustive-deps", false], ["          <div style={panel} data-testid=\"supply-leads\">\n            {head(\"Leads\", \"“I can supply this”\", leads ? `${openLeads.length} open` : null)}\n            {!leads ? <div style={{ ...body, padding: 16, color: C.muted }}>Loading…</div> : leads.length === 0 ? <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>No supplier has offered yet.</div> : (\n              <div>\n                {leads.slice(0, 40).map((l) => (", "          <div ref={leadsRef} style={{ ...panel, ...(focusLeads ? { boxShadow: `0 0 0 2px ${C.signal}, 0 4px 12px rgba(11,49,70,0.08)` } : {}) }} data-testid=\"supply-leads\">\n            {head(\"Leads\", \"“I can supply this”\", leads ? `${openLeads.length} open` : null)}\n            {leads && leads.length > 0 && (      /* patch-admin-supply-offers: Open (default) / All */\n              <div style={{ display: \"flex\", gap: 6, padding: \"10px 14px\", borderBottom: `1px solid ${C.line}` }}>\n                {[[\"open\", `Open (${openLeads.length})`], [\"all\", `All (${leads.length})`]].map(([id, label]) => (\n                  <button key={id} type=\"button\" data-testid={`leads-${id}`} aria-pressed={leadView === id} onClick={() => setLeadView(id)} style={{ ...body, height: 28, padding: \"0 11px\", borderRadius: 999, border: `1px solid ${leadView === id ? C.navy : C.line}`, background: leadView === id ? C.navy : \"#fff\", color: leadView === id ? \"#fff\" : C.ink, fontSize: 12, fontWeight: 700, cursor: \"pointer\" }}>{label}</button>\n                ))}\n              </div>\n            )}\n            {!leads ? <div style={{ ...body, padding: 16, color: C.muted }}>Loading…</div> : leads.length === 0 ? <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>No supplier has offered yet.</div> : leadView === \"open\" && openLeads.length === 0 ? <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>No open offers. <button type=\"button\" onClick={() => setLeadView(\"all\")} style={{ ...body, border: \"none\", background: \"none\", padding: 0, color: C.torque, fontWeight: 700, cursor: \"pointer\", fontSize: 13 }}>See all</button></div> : (\n              <div>\n                {(leadView === \"open\" ? openLeads : leads).slice(0, 40).map((l) => (", false], ["                      <b>{l.supplierName}</b> · {l.model}\n", "                      <b>{l.supplierName}</b> · {l.model}{!l.handledAt && <span data-testid=\"lead-age\" title={`Sent ${when(l.createdAt)}`} style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 6, padding: \"1px 6px\" }}>{leadAge(l.createdAt)}</span>}\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-admin-supply-offers`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\admin-dashboard, npm run build (it must pass), cd ..\\.., push and deploy as usual (the API restarts with the deploy).");
