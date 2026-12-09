#!/usr/bin/env node
/* patch-admin-message-any-supplier: the admin can write to any supplier, with no order and no earlier message.
 *   Suppliers > Supplier Messages: a gold "New message" button opens the list of every supplier (search by name, country or email);
 *     picking one opens the conversation beside the list (empty if new). The supplier reads it under Messages, translated.
 *   A supplier's page: a gold "Message" button opens that supplier's conversation.
 *   Admin portal only; the server already allows it (POST /supplier-messages/admin/:supplierId).
 *   node scripts/patch-admin-message-any-supplier.js            dry run
 *   node scripts/patch-admin-message-any-supplier.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/admin-dashboard/src/App.jsx", "what": "start a conversation with any supplier: \"New message\" on Supplier Messages, \"Message\" on a supplier's page", "done": "patch-admin-message-any-supplier", "pairs": [["  const [inboxQuery, setInboxQuery] = useState(\"\"); const [inboxFilter, setInboxFilter] = useState(\"all\");      // patch-suppliers-redesign", "  const [inboxQuery, setInboxQuery] = useState(\"\"); const [inboxFilter, setInboxFilter] = useState(\"all\");      // patch-suppliers-redesign\n  const [picking, setPicking] = useState(false);      // patch-admin-message-any-supplier: the \"New message\" supplier list", false], ["        {loadState === \"loading\" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}\n        {loadState === \"ready\" && inbox.length === 0 && (", "        {loadState === \"loading\" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}\n        {loadState === \"ready\" && (      /* patch-admin-message-any-supplier: write to any supplier, with or without an order or an earlier message */\n          <button type=\"button\" data-testid=\"new-supplier-message\" onClick={() => setPicking(true)}\n            style={{ ...body, width: \"100%\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", gap: 8, height: 42, marginBottom: 14, borderRadius: 10, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 13.5, fontWeight: 800, cursor: \"pointer\", boxShadow: SHADOW.goldRaised }}>\n            <Plus size={16} /> New message\n          </button>\n        )}\n        {picking && <SupplierPicker inbox={inbox} onClose={() => setPicking(false)} onSessionExpired={onSessionExpired}\n          onPick={(s) => { setPicking(false); setOpenSupplier({ supplierId: s.id, supplierName: s.name }); }} />}\n        {loadState === \"ready\" && inbox.length === 0 && (", false], ["function SupplierMessagesPage({ onSessionExpired, initialSupplier }) {", "// patch-admin-message-any-supplier: the list of every supplier, to start (or open) a conversation. Search by name, country or email; Esc or a click outside closes it.\nfunction SupplierPicker({ inbox, onPick, onClose, onSessionExpired }) {\n  const [list, setList] = useState(null);\n  const [error, setError] = useState(null);\n  const [q, setQ] = useState(\"\");\n  useEffect(() => {\n    fetchSuppliers(getStoredToken()).then(setList).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });\n    const key = (e) => { if (e.key === \"Escape\") onClose(); };\n    window.addEventListener(\"keydown\", key);\n    return () => window.removeEventListener(\"keydown\", key);\n  }, []); // eslint-disable-line react-hooks/exhaustive-deps\n  const has = new Set((inbox || []).map((e) => e.supplierId));\n  const n = q.trim().toLowerCase();\n  const shown = (list || []).filter((s) => !n || [s.name, s.country, s.contactEmail].some((v) => v && String(v).toLowerCase().includes(n)))\n    .sort((a, b) => String(a.name || \"\").localeCompare(String(b.name || \"\")));\n  return (\n    <div role=\"dialog\" aria-modal=\"true\" aria-label=\"New message\" data-testid=\"supplier-picker\" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}\n      style={{ position: \"fixed\", inset: 0, zIndex: 1200, background: \"rgba(7,32,47,0.45)\", display: \"grid\", placeItems: \"center\", padding: 16 }}>\n      <div style={{ width: 460, maxWidth: \"100%\", maxHeight: \"calc(100vh - 32px)\", display: \"flex\", flexDirection: \"column\", background: \"#fff\", borderRadius: 16, overflow: \"hidden\", boxShadow: \"0 24px 60px rgba(0,0,0,0.35)\" }}>\n        <div style={{ display: \"flex\", alignItems: \"center\", justifyContent: \"space-between\", padding: \"14px 18px\", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: \"#fff\" }}>\n          <b style={{ ...body, fontSize: 16 }}>New message: choose a supplier</b>\n          <button type=\"button\" aria-label=\"Close\" onClick={onClose} style={{ border: \"none\", background: \"none\", cursor: \"pointer\", color: \"#fff\", display: \"grid\", placeItems: \"center\", padding: 0 }}><X size={18} /></button>\n        </div>\n        <div style={{ padding: \"12px 16px\", borderBottom: `1px solid ${C.line}` }}>\n          <div style={{ display: \"flex\", alignItems: \"center\", gap: 8, height: 40, boxSizing: \"border-box\", border: `1px solid ${C.line}`, borderRadius: 10, padding: \"0 12px\" }}>\n            <Search size={14} color={C.muted} />\n            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder=\"Search by name, country or email…\" aria-label=\"Search suppliers\" data-leap-plain=\"\"\n              style={{ ...body, fontSize: 13, border: \"none\", outline: \"none\", background: \"none\", width: \"100%\" }} />\n          </div>\n        </div>\n        <div style={{ overflowY: \"auto\", flex: 1, minHeight: 120 }}>\n          {error && <div role=\"alert\" style={{ ...body, fontSize: 12.5, color: C.redInk, padding: 16 }}>{error}</div>}\n          {!list && !error && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 16 }}>Loading…</div>}\n          {list && shown.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 16, textAlign: \"center\" }}>No supplier matches.</div>}\n          {shown.map((s, i) => (\n            <button key={s.id} type=\"button\" data-testid=\"picker-supplier\" onClick={() => onPick(s)}\n              style={{ ...body, width: \"100%\", display: \"flex\", alignItems: \"center\", gap: 12, padding: \"11px 16px\", border: \"none\", borderTop: i ? `1px solid ${C.line}` : \"none\", background: \"#fff\", textAlign: \"left\", cursor: \"pointer\", color: C.ink }}>\n              <span aria-hidden=\"true\" style={{ width: 36, height: 36, borderRadius: 10, background: C.navy, color: C.signal, display: \"grid\", placeItems: \"center\", fontWeight: 800, fontSize: 13, flex: \"none\" }}>{String(s.name || \"?\").split(/\\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(\"\")}</span>\n              <span style={{ flex: 1, minWidth: 0 }}>\n                <b style={{ display: \"block\", fontSize: 13.5, whiteSpace: \"nowrap\", overflow: \"hidden\", textOverflow: \"ellipsis\" }}>{s.name}</b>\n                <span style={{ display: \"block\", fontSize: 11.5, color: C.muted }}>{s.country ? <><CountryFlag country={s.country} /> {s.country}</> : \"—\"}</span>\n              </span>\n              {has.has(s.id) && <span style={{ fontSize: 11, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 999, padding: \"2px 8px\", whiteSpace: \"nowrap\" }}>Has messages</span>}\n            </button>\n          ))}\n        </div>\n      </div>\n    </div>\n  );\n}\n\nfunction SupplierMessagesPage({ onSessionExpired, initialSupplier }) {", false], ["      actions={<>\n        <SupplierDetailActions supplier={supplier}", "      actions={<>\n        {pageNav && pageNav.onMessageSupplier && (      /* patch-admin-message-any-supplier */\n          <button type=\"button\" data-testid=\"message-this-supplier\" onClick={() => pageNav.onMessageSupplier(supplier.id || supplierId, supplier.name)}\n            style={{ ...body, display: \"inline-flex\", alignItems: \"center\", gap: 6, height: 36, padding: \"0 14px\", borderRadius: 9, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: \"pointer\", boxShadow: SHADOW.goldRaised }}>\n            <MessageSquare size={15} /> Message\n          </button>\n        )}\n        <SupplierDetailActions supplier={supplier}", false], ["      onOpenSupplier: setOpenSupplier,\n      onNavigateToPage:", "      onOpenSupplier: setOpenSupplier,\n      onMessageSupplier: (supplierId, supplierName) => { setOpenSupplier(null); setOpenOrder(null); setMessageSupplier({ supplierId, supplierName }); setPage(\"supplierMessages\"); },      // patch-admin-message-any-supplier\n      onNavigateToPage:", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-admin-message-any-supplier`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the admin portal, push and deploy.");
