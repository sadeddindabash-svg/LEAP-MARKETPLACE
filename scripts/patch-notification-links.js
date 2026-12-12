#!/usr/bin/env node
/* patch-notification-links: in the supplier portal, clicking a notification now opens what it is about:
 *   an order -> that order's page; a return -> that return; a product -> its edit window; a message from Leap -> Messages;
 *   a holiday / verification note -> that Settings tab; payout account -> Finance; Opportunities -> Opportunities.
 *   It is also marked read (as before). A notification with no place stays on the list.
 *   node scripts/patch-notification-links.js            dry run
 *   node scripts/patch-notification-links.js --write    applies it
 */

const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "a notification opens its order, return, product, messages, settings tab or finance", "done": "patch-notification-links", "pairs": [["// never actually rendered anywhere real.\nfunction SupplierNotificationsPage({ onRefreshBadge }) {\n  const { t } = useLang();", "// never actually rendered anywhere real.\n// patch-notification-links: onOpenLink(n) opens the place the notification is about (its order, return, product, settings tab...).\nfunction SupplierNotificationsPage({ onRefreshBadge, onOpenLink }) {\n  const { t } = useLang();", false], ["        await markNotificationRead(getStoredToken(), n.id);\n        load();\n        onRefreshBadge();", "        await markNotificationRead(getStoredToken(), n.id);\n        onRefreshBadge();", false], ["      }\n    }\n  };\n", "      }\n    }\n    // patch-notification-links: then go to what it is about (a notification with no place stays here)\n    if (onOpenLink && onOpenLink(n)) return;\n    load();\n  };\n", false], ["                key={n.id}\n                onClick={() => openNotification(n)}", "                key={n.id}\n                data-testid=\"supplier-notification\"\n                role=\"button\" tabIndex={0}\n                onKeyDown={(e) => { if (e.key === \"Enter\" || e.key === \" \") { e.preventDefault(); openNotification(n); } }}      // patch-notification-links\n                onClick={() => openNotification(n)}", false], ["        const list = await fetchMyOrders(getStoredToken());\n        const found = Array.isArray(list) ? list.find((x) => String(x.subOrderId) === String(hit.subOrderId)) : null;\n        if (found) { setOpenOrder(found); return; }", "        const list = await fetchMyOrders(getStoredToken());\n        const found = Array.isArray(list) ? list.find((x) => (hit.subOrderId != null && String(x.subOrderId) === String(hit.subOrderId)) || (hit.orderId != null && String(x.orderId) === String(hit.orderId))) : null;      // patch-notification-links: or by the order's number\n        if (found) { setOpenOrder(found); return; }", false], ["    setPage(hit.kind === \"product\" ? \"products\" : \"returns\");\n  };", "    setPage(hit.kind === \"product\" ? \"products\" : \"returns\");\n  };\n\n  // patch-notification-links: a notification opens the place it is about (linkType / linkId from the server); true when it went somewhere\n  const openFromNotification = (n) => {\n    const id = n.linkId == null ? null : String(n.linkId);\n    switch (n.linkType) {\n      case \"order\": if (!id) return false; goFromSearch({ kind: \"order\", orderId: id }); return true;\n      case \"return_case\": goFromSearch({ kind: \"return\", id }); return true;\n      case \"product\": if (!id) return false; goFromSearch({ kind: \"product\", id }); return true;\n      case \"supplier_message\": setOpenOrder(null); setPage(\"messages\"); return true;\n      case \"opportunities\": setOpenOrder(null); setPage(\"opportunities\"); return true;\n      case \"settings\": goFromBanner(id === \"finance\" ? \"finance:payout\" : `settings:${id || \"company\"}`); return true;\n      case \"supplier\": goFromBanner(\"settings:verification\"); return true;\n      case \"page\": if ([\"overview\", \"products\", \"opportunities\", \"partRequests\", \"orders\", \"returns\", \"messages\", \"finance\", \"settings\"].includes(id)) { setOpenOrder(null); setPage(id); return true; } return false;\n      default: return false;\n    }\n  };", false], ["  else if (page === \"finance\") content = <FinancePage key={`finance-${bannerGo.n}`} focusPayout={bannerGo.sub === \"payout\"} />;\n  else if (page === \"settings\") content = <SettingsPage key={`settings-${bannerGo.n}`} startTab={bannerGo.sub === \"verification\" ? \"verification\" : null} />;\n  else if (page === \"notifications\") content = <SupplierNotificationsPage onRefreshBadge={refreshUnreadCount} />;\n  const tabId = openOrder ? \"orders\" : page;", "  else if (page === \"finance\") content = <FinancePage key={`finance-${bannerGo.n}`} focusPayout={bannerGo.sub === \"payout\"} />;\n  else if (page === \"settings\") content = <SettingsPage key={`settings-${bannerGo.n}`} startTab={[\"verification\", \"holidays\", \"notifications\", \"security\"].includes(bannerGo.sub) ? bannerGo.sub : null} />;      // patch-notification-links: + holidays, notifications, security\n  else if (page === \"notifications\") content = <SupplierNotificationsPage onRefreshBadge={refreshUnreadCount} onOpenLink={openFromNotification} />;      // patch-notification-links\n  const tabId = openOrder ? \"orders\" : page;", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-notification-links`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
