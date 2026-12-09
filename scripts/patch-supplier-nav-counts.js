#!/usr/bin/env node
/* patch-supplier-nav-counts: numbers in the supplier portal menu (bottom bar on a phone, side menu on a computer or tablet).
 *   Orders: new + active orders (to accept or to ship). Messages: new messages from Leap. Returns: open returns.
 *   Finance (new): payouts made since the supplier last opened Finance (migration 191, POST /supplier-counts/me/payouts-seen).
 *   Phone: "More" shows the total for the pages under it (returns, finance), not just a dot; no empty band under the header tabs.
 *   Apply after patch-supplier-info-tips. The API changes too (the migration runs with the deploy).
 *   node scripts/patch-supplier-nav-counts.js            dry run
 *   node scripts/patch-supplier-nav-counts.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/db/migrations/191_supplier_payouts_seen.sql", "what": "when the supplier last opened Finance (the number beside Finance)", "text": "-- patch-supplier-nav-counts: suppliers.payouts_seen_at: when the supplier last opened Finance. The number beside Finance in the supplier portal is the\n-- payouts recorded after it. Existing suppliers start at now(), so payouts made before this change do not light up. Safe to run twice.\nDO $$\nBEGIN\n  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'suppliers' AND column_name = 'payouts_seen_at') THEN\n    ALTER TABLE suppliers ADD COLUMN payouts_seen_at timestamptz;\n    UPDATE suppliers SET payouts_seen_at = now();\n  END IF;\nEND $$;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/supplierCounts/service.js", "what": "+ payouts: payouts made since the supplier last opened Finance", "done": "patch-supplier-nav-counts", "pairs": [[" *   messages  messages from the Leap team since the supplier last opened Messages (suppliers.messages_read_at, migration 128)\n */", " *   messages  messages from the Leap team since the supplier last opened Messages (suppliers.messages_read_at, migration 128)\n *   payouts   payouts recorded since the supplier last opened Finance (suppliers.payouts_seen_at, migration 191, patch-supplier-nav-counts)\n */", false], ["  const toAccept = Number(o.to_accept); const toShip = Number(o.to_ship);\n  return { orders: { waiting: toAccept + toShip, toAccept, toShip, late: Number(o.late) }, returns: Number(r.n), messages: Number(m.n) };\n}", "  const { rows: [pay] } = await db.query(\n    `SELECT COUNT(*) AS n FROM payouts p JOIN suppliers s ON s.id = p.supplier_id\n     WHERE p.supplier_id = $1 AND p.created_at > COALESCE(s.payouts_seen_at, '-infinity'::timestamptz)`, [supplierId]\n  );\n  const toAccept = Number(o.to_accept); const toShip = Number(o.to_ship);\n  return { orders: { waiting: toAccept + toShip, toAccept, toShip, late: Number(o.late) }, returns: Number(r.n), messages: Number(m.n), payouts: Number(pay.n) };\n}\n\n/** patch-supplier-nav-counts: the supplier opened Finance: the number beside it goes away. */\nasync function markPayoutsSeen(db, supplierId) {\n  await db.query('UPDATE suppliers SET payouts_seen_at = now() WHERE id = $1', [supplierId]);\n}", false], ["module.exports = { countsFor, markMessagesRead };", "module.exports = { countsFor, markMessagesRead, markPayoutsSeen };      // patch-supplier-nav-counts", false]]}, {"file": "services/api/src/modules/supplierCounts/routes.js", "what": "POST /supplier-counts/me/payouts-seen", "done": "patch-supplier-nav-counts", "pairs": [["const { countsFor, markMessagesRead } = require('./service');", "const { countsFor, markMessagesRead, markPayoutsSeen } = require('./service');      // patch-supplier-nav-counts", false], ["module.exports = router;", "// patch-supplier-nav-counts: Finance was opened: payouts made so far are seen\nrouter.post('/me/payouts-seen', requireAuth, requireRole('supplier'), async (req, res, next) => {\n  try { await markPayoutsSeen(db, req.user.supplierId); res.json(await countsFor(db, req.user.supplierId)); } catch (err) { next(err); }\n});\n\nmodule.exports = router;", false]]}, {"file": "apps/supplier-portal/src/menuCounts.js", "what": "a number beside Finance when a payout was made", "done": "patch-supplier-nav-counts", "pairs": [["export const markMenuMessagesRead = (token) => call(\"POST\", \"/supplier-counts/me/messages-read\", token);", "export const markMenuMessagesRead = (token) => call(\"POST\", \"/supplier-counts/me/messages-read\", token);\nexport const markMenuPayoutsSeen = (token) => call(\"POST\", \"/supplier-counts/me/payouts-seen\", token);      // patch-supplier-nav-counts", false], ["  } else return null;\n  if (!n) return null;", "  } else if (id === \"finance\") {      // patch-supplier-nav-counts: payouts made since Finance was last opened\n    n = counts.payouts || 0;\n    tip = tx(lang, tt`${n} 笔新结算款已付`, tt`${n} new ${n === 1 ? \"payout\" : \"payouts\"} paid`);\n  } else return null;\n  if (!n) return null;", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "Finance marks payouts seen when opened", "done": "patch-supplier-nav-counts", "pairs": [["import { fetchMenuCounts, markMenuMessagesRead, menuBadge } from \"./menuCounts\";", "import { fetchMenuCounts, markMenuMessagesRead, markMenuPayoutsSeen, menuBadge } from \"./menuCounts\";      // patch-supplier-nav-counts", false], ["return (page === \"messages\" ? markMenuMessagesRead(token) : fetchMenuCounts(token))", "return (page === \"messages\" ? markMenuMessagesRead(token) : page === \"finance\" ? markMenuPayoutsSeen(token) : fetchMenuCounts(token))", false]]}, {"file": "apps/supplier-portal/src/PhoneNav.jsx", "what": "\"More\" shows how many things wait in the pages under it", "done": "patch-supplier-nav-counts", "pairs": [["  const moreBadge = rest.some((id) => badgeFor(id));", "  // patch-supplier-nav-counts: \"More\" shows the total of the numbers of the pages under it (returns, finance, ...)\n  const moreN = rest.reduce((s, id) => { const b = badgeFor(id); return s + (b ? parseInt(b.text, 10) || 0 : 0); }, 0);\n  const moreBadge = moreN > 0 ? { text: moreN > 99 ? \"99+\" : String(moreN), late: rest.some((id) => { const b = badgeFor(id); return b && b.late; }), tip: \"\" } : null;", false], ["moreBadge ? { text: \"\", dot: true, tip: \"\" } : null,", "moreBadge,", false]]}, {"file": "apps/supplier-portal/src/responsive.js", "what": "no empty band under the header tabs", "done": "patch-supplier-nav-counts", "pairs": [["${P} [data-premises] > button { flex-direction: column; height: auto !important; padding: 10px 4px !important; gap: 4px !important; font-size: 12.5px !important; text-align: center; }\n`;\n", "${P} [data-premises] > button { flex-direction: column; height: auto !important; padding: 10px 4px !important; gap: 4px !important; font-size: 12.5px !important; text-align: center; }\n/* patch-supplier-nav-counts: no empty band under the header tabs on a phone */\n${P} [data-leap-header]:has([data-leap-tabbar]), ${P} [data-leap-header] [data-leap-tabbar] { padding-bottom: 0 !important; }\n`;\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-nav-counts`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy (the API and a migration change too).");
