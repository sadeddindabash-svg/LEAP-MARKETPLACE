#!/usr/bin/env node
/**
 * Admin portal ready for launch, part 2 (apply patch-admin-launch-ready first).
 *   - Removing a team member who has done any work (a payout, a promo code, a flag, a return, a supplier message) failed with a server
 *     error. Now the account is switched off instead: it cannot sign in, every session ends, its email is freed, its name stays on its work.
 *   - Every page: the flagged number comes with the side-menu counts (not the whole flagged list every 5 seconds); the bell reads the
 *     Overview only for admins who have it (a team member without it was refused twice every 5 seconds, each written to the security log).
 *   - Orders > refused / unanswered list: the items of every row in one query (it was one query per row, every 5 seconds).
 * No migration.
 *   node scripts/patch-admin-launch-ready-2.js            dry run
 *   node scripts/patch-admin-launch-ready-2.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/admin-dashboard/src/App.jsx", "what": "shell: the flagged number from the side-menu counts; the bell only for admins with the Overview", "done": "patch-admin-launch-ready-2", "pairs": [["  useEffect(() => {\n    fetchFlaggedShipments(getStoredToken())\n      .then((data) => setFlaggedCount(data.length))\n      .catch(() => {}); // non-critical -- the sidebar badge just stays at 0 rather than breaking the shell\n    fetchAdminCounts(getStoredToken()).then((c) => setNavCounts((cur) => (sameData(cur, c) ? cur : c))).catch(() => {});      // the side menu's numbers\n    fetchOverview(getStoredToken())", "  // patch-admin-launch-ready-2: the flagged number comes with the side-menu counts (the same count, one query) instead of the whole flagged list with its\n  // photos every 5 seconds on every page; and the bell's numbers (GET /overview) are read only by admins who have the Overview, so a team\n  // member without it is not refused twice every 5 seconds (each refusal was written to the security log).\n  useEffect(() => { if (navCounts && navCounts.flagged !== null && navCounts.flagged !== undefined) setFlaggedCount(Number(navCounts.flagged) || 0); }, [navCounts]);\n  const mayOverview = hasAccess('overview');\n  useEffect(() => {\n    fetchAdminCounts(getStoredToken()).then((c) => setNavCounts((cur) => (sameData(cur, c) ? cur : c))).catch(() => {});      // the side menu's numbers\n    if (mayOverview) fetchOverview(getStoredToken())", false], ["  useAutoRefresh(() => Promise.all([\n    fetchFlaggedShipments(getStoredToken()).then((data) => setFlaggedCount(data.length)),\n    fetchOverview(getStoredToken())", "  useAutoRefresh(() => Promise.all([      // patch-admin-launch-ready-2: flagged comes with the side-menu counts above\n    !mayOverview ? null : fetchOverview(getStoredToken())", false]]}, {"file": "services/api/src/modules/admin-users/routes.js", "what": "the team list leaves out removed members", "done": "patch-admin-launch-ready-2", "pairs": [["    const { rows } = await db.query(\"SELECT id, email, name, is_owner, created_at FROM users WHERE role = 'admin' ORDER BY created_at ASC\");", "    const { rows } = await db.query(\"SELECT id, email, name, is_owner, created_at FROM users WHERE role = 'admin' AND deleted_at IS NULL ORDER BY created_at ASC\");      // patch-admin-launch-ready-2", false], ["    const userCheck = await db.query(\"SELECT id, email, is_owner FROM users WHERE id = $1 AND role = 'admin'\", [req.params.id]);\n    if (userCheck.rows.length === 0) return res.status(404).json({ error: 'Admin user not found' });\n    if (userCheck.rows[0].is_owner) {\n      return res.status(400).json({ error: 'The owner account cannot be removed.' });\n    }\n    await db.query('DELETE FROM users WHERE id = $1', [req.params.id]);", "    const userCheck = await db.query(\"SELECT id, email, is_owner FROM users WHERE id = $1 AND role = 'admin' AND deleted_at IS NULL\", [req.params.id]);\n    if (userCheck.rows.length === 0) return res.status(404).json({ error: 'Admin user not found' });\n    if (userCheck.rows[0].is_owner) {\n      return res.status(400).json({ error: 'The owner account cannot be removed.' });\n    }\n    // patch-admin-launch-ready-2: deleting the row failed (a server error) for anyone who had done any work: payouts, promo codes, flags, returns and supplier\n    // messages point to them. The account is switched off instead: it cannot sign in (every session ends at once), its email is freed so the\n    // person can be invited again, its page permissions are removed, and its name stays on what it did.\n    await db.query(\n      `UPDATE users SET email = $2, password_hash = NULL, two_factor_secret = NULL, two_factor_pending_secret = NULL, two_factor_enabled = false,\n         disabled_at = now(), deleted_at = now(), tokens_valid_after = date_trunc('second', now()) WHERE id = $1 RETURNING id`,\n      [req.params.id, `removed-${req.params.id}@leap.invalid`]);\n    await db.query('DELETE FROM admin_page_permissions WHERE user_id = $1 RETURNING user_id', [req.params.id]);", false]]}, {"file": "services/api/src/modules/orderResponse/helpers.js", "what": "refused orders list: the items of every row in one query", "done": "patch-admin-launch-ready-2", "pairs": [["  const out = [];\n  for (const r of rows) {\n    const { rows: items } = await db.query('SELECT oli.product_id, oli.quantity, oli.unit_price, oli.supplier_unit_price_cny, p.name, p.oem_number FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1', [r.id]);", "  const out = [];\n  // patch-admin-launch-ready-2: the items of every row in ONE query (it was one query per row, one after another, every 5 seconds on Orders; \"Handled\" and \"All\" grow forever)\n  const itemsOf = new Map();\n  if (rows.length) {\n    const { rows: allItems } = await db.query('SELECT oli.sub_order_id, oli.product_id, oli.quantity, oli.unit_price, oli.supplier_unit_price_cny, p.name, p.oem_number FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = ANY($1::int[])', [rows.map((r) => Number(r.id))]);\n    for (const i of allItems) { const k = String(i.sub_order_id); if (!itemsOf.has(k)) itemsOf.set(k, []); itemsOf.get(k).push(i); }\n  }\n  for (const r of rows) {\n    const items = itemsOf.get(String(r.id)) || [];", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-admin-launch-ready-2`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then npm run build in apps/admin-dashboard, push and deploy.");
