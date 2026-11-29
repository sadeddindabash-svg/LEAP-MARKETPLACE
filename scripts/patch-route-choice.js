#!/usr/bin/env node
/**
 * Every new order waits for Leap, whatever the supplier's country (run after patch-hub-first and patch-direct-inspection).
 *  - A new order part is not shown to the supplier, and their answer countdown does not start, until an admin assigns its route
 *    (migration 164; replaces the China-only rule).
 *  - Order page > Assign: choose an inspection hub, or "Direct to buyer (photo check)". Either sends it to the supplier with a notice and
 *    starts the countdown. Direct to buyer: after accepting, the supplier sends 6 photos to Orders > Photo check, then ships to the buyer.
 *  - Orders already placed are not changed.
 *   node scripts/patch-route-choice.js            dry run
 *   node scripts/patch-route-choice.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/db/migrations/164_route_choice.sql", "what": "migration 164: every new order waits for its route", "text": "-- patch-route-choice: EVERY new order part waits for Leap to choose its route before the supplier sees it, whatever the supplier's country:\n-- an inspection hub, or \"Direct to buyer (photo check)\". The supplier's answer time (Orders > Rules) starts when the route is chosen.\n-- A part made with its route already known (a hub copied when Leap moves a part to another supplier) starts at once, as before.\n-- Replaces the country rule of migrations 162 and 163. Orders already placed are not changed.\nCREATE OR REPLACE FUNCTION set_sub_order_respond_by() RETURNS trigger AS $$\nBEGIN\n  IF NEW.status = 'pending' THEN\n    IF NEW.hub_id IS NULL AND NOT coalesce(NEW.direct_ship, false) THEN\n      NEW.awaiting_hub := true;\n      NEW.respond_by := NULL;\n    ELSE\n      NEW.awaiting_hub := false;\n      NEW.respond_by := now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24));\n    END IF;\n  END IF;\n  RETURN NEW;\nEND $$ LANGUAGE plpgsql;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/hub/routes.js", "what": "Assign: an inspection hub, or \"Direct to buyer (photo check)\"", "done": "patch-route-choice", "pairs": [["    const { hubId } = req.body || {};\n    if (!hubId) return res.status(400).json({ error: 'hubId is required' });\n", "    const { hubId, direct } = req.body || {};\n    // patch-route-choice: or \"Direct to buyer (photo check)\" for an order still waiting for its route. The supplier gets it now and their answer\n    // time starts; after accepting they send photos for Leap's check, then ship straight to the buyer (patch-direct-inspection).\n    if (direct === true) {\n      const { rows: chosen } = await db.query(\n        `UPDATE supplier_sub_orders SET direct_ship = true, awaiting_hub = false, hub_assigned_at = now(),\n           respond_by = now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24))\n         WHERE id = $1 AND awaiting_hub AND hub_id IS NULL AND status = 'pending'\n         RETURNING id, order_id, supplier_id, respond_by`, [req.params.subOrderId]);\n      if (chosen.length === 0) return res.status(409).json({ error: 'Only an order still waiting for its route can be sent straight to the buyer.', code: 'route_already_chosen' });\n      const part = chosen[0];\n      const hours = Math.max(1, Math.round((new Date(part.respond_by).getTime() - Date.now()) / 3600000));\n      try {\n        await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId: part.id, orderId: part.order_id, kind: 'route_direct', detail: `direct to buyer (photo check): sent to the supplier, ${hours} hours to answer`, byAdmin: req.user.sub });\n      } catch (err) { console.warn('[route] history (non-fatal):', err.message); }\n      try {\n        const { notifySupplierUsers, messages } = require('../orderResponse/helpers');\n        await notifySupplierUsers(part.supplier_id, messages.supplierOrderDirect(part.order_id, hours), part.order_id);\n      } catch (err) { console.warn('[route] supplier notice (non-fatal):', err.message); }\n      return res.json({ subOrderId: part.id, hubId: null, direct: true, respondBy: part.respond_by, sentToSupplier: true });\n    }\n    if (!hubId) return res.status(400).json({ error: 'hubId is required' });\n    const directCheck = await db.query('SELECT direct_ship FROM supplier_sub_orders WHERE id = $1', [req.params.subOrderId]);\n    if (directCheck.rows[0] && directCheck.rows[0].direct_ship) return res.status(409).json({ error: 'This order ships straight to the buyer, so it has no inspection hub.', code: 'direct_to_buyer' });\n", false]]}, {"file": "services/api/src/modules/orderResponse/helpers.js", "what": "the supplier message for a direct-to-buyer order", "done": "supplierOrderDirect", "pairs": [["  // patch-hub-first: the order reaches a China supplier once Leap has chosen its inspection hub\n", "  // patch-route-choice: the order reaches the supplier once Leap has chosen to send it straight to the buyer\n  supplierOrderDirect: (orderId, hours) => ({ title: `A new order for you: ${orderId}`, body: `Order ${orderId} is ready for you. Please accept or refuse it within ${hours} hours. It ships straight to the buyer: after accepting, add the 6 photos in the order for Leap's check, then print the delivery label and ship.`, titleAr: `طلب جديد لك: ${orderId}`, bodyAr: `الطلب ${orderId} جاهز لك. يرجى قبوله أو رفضه خلال ${hours} ساعة. يُشحن مباشرة إلى المشتري: بعد القبول أضف الصور الست في الطلب لفحص ليب، ثم اطبع ملصق التوصيل واشحنه.` }),\n  // patch-hub-first: the order reaches a China supplier once Leap has chosen its inspection hub\n", false]]}, {"file": "apps/admin-dashboard/src/auth.js", "what": "assignDirectToSubOrder", "done": "assignDirectToSubOrder", "pairs": [["export const assignHubToSubOrder = (token, subOrderId, hubId) => fitmentMutate(\"PATCH\", `/hub/assign/${subOrderId}`, token, { hubId });\n", "export const assignHubToSubOrder = (token, subOrderId, hubId) => fitmentMutate(\"PATCH\", `/hub/assign/${subOrderId}`, token, { hubId });\nexport const assignDirectToSubOrder = (token, subOrderId) => fitmentMutate(\"PATCH\", `/hub/assign/${subOrderId}`, token, { direct: true });      // patch-route-choice\n", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "Assign: \"Direct to buyer (photo check)\" next to the hubs", "done": "Direct to buyer (photo check)</option>", "pairs": [["  fetchHubLocations, createHubLocation, deleteHubLocation, assignHubToSubOrder,", "  fetchHubLocations, createHubLocation, deleteHubLocation, assignHubToSubOrder, assignDirectToSubOrder,", false], ["      await assignHubToSubOrder(getStoredToken(), subOrder.subOrderId, selectedHubId);", "      await (selectedHubId === \"__direct__\" ? assignDirectToSubOrder(getStoredToken(), subOrder.subOrderId) : assignHubToSubOrder(getStoredToken(), subOrder.subOrderId, selectedHubId));      // patch-route-choice", false], ["if (Array.isArray(list) && list.length === 1) setSelectedHubId(list[0].id);", "if (!subOrder.awaitingHub && Array.isArray(list) && list.length === 1) setSelectedHubId(list[0].id);", false], ["\"NO INSPECTION HUB YET — the supplier has not got this order. It is sent to them, and their answer time starts, when you assign the hub\"", "\"NO ROUTE YET — the supplier has not got this order. Choose an inspection hub, or Direct to buyer (the supplier sends 6 photos for your check, then ships to the buyer). It is sent to them, and their answer time starts, when you click Assign\"", false], ["            <option value=\"\">Select a hub…</option>\n            {hubs.map((h) => <option key={h.id} value={h.id}>{h.name} ({h.region})</option>)}\n", "            <option value=\"\">{subOrder.awaitingHub ? \"Select a hub or Direct to buyer…\" : \"Select a hub…\"}</option>\n            {hubs.map((h) => <option key={h.id} value={h.id}>{h.name} ({h.region})</option>)}\n            {subOrder.awaitingHub && <option value=\"__direct__\">Direct to buyer (photo check)</option>}\n", false], [">⏸ Starts after hub</span>", ">⏸ Starts after you assign</span>", false], ["so.awaitingHub ? \"Waiting for a hub\" :", "so.awaitingHub ? \"Waiting for you to assign\" :", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-route-choice`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual (deploy.sh runs migration 164 and rebuilds the admin portal).");
