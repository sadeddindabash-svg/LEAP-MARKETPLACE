#!/usr/bin/env node
/**
 * Orders from China: the inspection hub comes first.
 *  - A new order part from a supplier whose country is China waits for Leap to assign its inspection hub (migration 162).
 *    Until then the supplier does not see it (orders, overview, menu numbers, weekly digest) and cannot answer it.
 *  - Assigning the hub (admin > order > "Assign") sends it to the supplier with a notice, and the answer time from
 *    Orders > Rules starts from that moment. The countdown and reminders then work as before.
 *  - Admin Orders: "⏸ Starts after hub" in Supplier answer, "Waiting for a hub" on the part; the "Need assign" tab lists them.
 *  - Suppliers in other countries, and orders already placed, are not changed.
 *   node scripts/patch-hub-first.js            dry run
 *   node scripts/patch-hub-first.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/db/migrations/162_hub_first.sql", "what": "migration 162: China orders wait for their hub", "text": "-- patch-hub-first: an order from a supplier whose warehouse is in China waits for Leap to choose its inspection hub.\n-- Until then the supplier does not see it, and the supplier's answer time (Orders > Rules) starts only when the hub is assigned.\n-- Suppliers in other countries are not changed. Orders already placed are not changed.\nALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS awaiting_hub BOOLEAN NOT NULL DEFAULT false;\nALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS hub_assigned_at TIMESTAMPTZ;\nCREATE INDEX IF NOT EXISTS idx_sub_orders_awaiting_hub ON supplier_sub_orders (supplier_id) WHERE awaiting_hub;\n\nCREATE OR REPLACE FUNCTION set_sub_order_respond_by() RETURNS trigger AS $$\nBEGIN\n  IF NEW.status = 'pending' THEN\n    IF NEW.hub_id IS NULL AND EXISTS (\n      SELECT 1 FROM suppliers s WHERE s.id = NEW.supplier_id\n        AND (lower(btrim(coalesce(s.country, ''))) IN ('china', 'cn', 'chn', 'prc', 'mainland china', 'people''s republic of china', '中国', '中国大陆')\n             OR btrim(coalesce(s.country_ar, '')) = 'الصين')) THEN\n      NEW.awaiting_hub := true;\n      NEW.respond_by := NULL;\n    ELSE\n      NEW.respond_by := now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24));\n    END IF;\n  END IF;\n  RETURN NEW;\nEND $$ LANGUAGE plpgsql;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/hub/routes.js", "what": "assigning the hub sends the order to the supplier and starts the answer time", "done": "patch-hub-first", "pairs": [["    const { rows } = await db.query(\n      'UPDATE supplier_sub_orders SET hub_id = $1 WHERE id = $2 RETURNING id, hub_id',\n      [hubId, req.params.subOrderId]\n    );\n    if (rows.length === 0) return res.status(404).json({ error: 'Sub-order not found' });\n    res.json({ subOrderId: rows[0].id, hubId: rows[0].hub_id });", "    // patch-hub-first: an order from a China supplier waits for its hub (awaiting_hub, migration 162). Assigning the hub sends it to the\n    // supplier and starts their answer time (Orders > Rules) from now. Other orders: only the hub changes, as before.\n    const { rows } = await db.query(\n      `WITH prev AS (SELECT id, awaiting_hub FROM supplier_sub_orders WHERE id = $2 FOR UPDATE)\n       UPDATE supplier_sub_orders so SET hub_id = $1, hub_assigned_at = COALESCE(so.hub_assigned_at, now()),\n         respond_by = CASE WHEN prev.awaiting_hub AND so.status = 'pending'\n                           THEN now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24))\n                           ELSE so.respond_by END,\n         awaiting_hub = false\n       FROM prev WHERE so.id = prev.id\n       RETURNING so.id, so.hub_id, so.order_id, so.supplier_id, so.status, so.respond_by, prev.awaiting_hub AS was_waiting`,\n      [hubId, req.params.subOrderId]\n    );\n    if (rows.length === 0) return res.status(404).json({ error: 'Sub-order not found' });\n    const assigned = rows[0];\n    const sentNow = Boolean(assigned.was_waiting) && assigned.status === 'pending';\n    if (sentNow) {\n      // best-effort, after the change: a failed notice never undoes the assignment\n      const hours = Math.max(1, Math.round((new Date(assigned.respond_by).getTime() - Date.now()) / 3600000));\n      try {\n        await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId: assigned.id, orderId: assigned.order_id, kind: 'hub_assigned', detail: `inspection hub assigned: sent to the supplier, ${hours} hours to answer`, byAdmin: req.user.sub });\n      } catch (err) { console.warn('[hub-first] history (non-fatal):', err.message); }\n      try {\n        const { notifySupplierUsers, messages } = require('../orderResponse/helpers');\n        await notifySupplierUsers(assigned.supplier_id, messages.supplierOrderReady(assigned.order_id, hours), assigned.order_id);\n      } catch (err) { console.warn('[hub-first] supplier notice (non-fatal):', err.message); }\n    }\n    res.json({ subOrderId: assigned.id, hubId: assigned.hub_id, respondBy: assigned.respond_by || null, sentToSupplier: sentNow });", false]]}, {"file": "services/api/src/modules/orderResponse/helpers.js", "what": "the supplier message \"order ready\" and no answer before the hub is assigned", "done": "supplierOrderReady", "pairs": [["  supplierNewAssignment: (orderId) => ({ title: `A new order for you: ${orderId}`, body: `Leap assigned order ${orderId} to you. Please accept or refuse it within 24 hours.`, titleAr: `طلب جديد لك: ${orderId}`, bodyAr: `أسند ليب الطلب ${orderId} إليك. يرجى قبوله أو رفضه خلال 24 ساعة.` }),\n", "  supplierNewAssignment: (orderId) => ({ title: `A new order for you: ${orderId}`, body: `Leap assigned order ${orderId} to you. Please accept or refuse it within 24 hours.`, titleAr: `طلب جديد لك: ${orderId}`, bodyAr: `أسند ليب الطلب ${orderId} إليك. يرجى قبوله أو رفضه خلال 24 ساعة.` }),\n  // patch-hub-first: the order reaches a China supplier once Leap has chosen its inspection hub\n  supplierOrderReady: (orderId, hours) => ({ title: `A new order for you: ${orderId}`, body: `Order ${orderId} is ready for you. Please accept or refuse it within ${hours} hours, then send it to the inspection hub shown on the order.`, titleAr: `طلب جديد لك: ${orderId}`, bodyAr: `الطلب ${orderId} جاهز لك. يرجى قبوله أو رفضه خلال ${hours} ساعة، ثم إرساله إلى مركز الفحص الظاهر في الطلب.` }),\n", false], ["  if (rows.length === 0) throw new ResponseError('Sub-order not found', 404);\n  const hub = await client.query('SELECT status FROM hub_shipments WHERE sub_order_id = $1 FOR UPDATE', [subOrderId]);", "  if (rows.length === 0 || rows[0].awaiting_hub) throw new ResponseError('Sub-order not found', 404);      // patch-hub-first: not the supplier's until its hub is assigned\n  const hub = await client.query('SELECT status FROM hub_shipments WHERE sub_order_id = $1 FOR UPDATE', [subOrderId]);", false]]}, {"file": "services/api/src/modules/orderResponse/noAnswer.js", "what": "\"send again\" waits for the hub", "done": "patch-hub-first", "pairs": [["  if (so.status !== 'pending' || so.accepted_at) throw new NoAnswerError('Only an order the supplier has not answered can be sent again.', 409);\n", "  if (so.status !== 'pending' || so.accepted_at) throw new NoAnswerError('Only an order the supplier has not answered can be sent again.', 409);\n  if (so.awaiting_hub) throw new NoAnswerError('Assign the inspection hub first: the order is sent to the supplier when its hub is assigned.', 409);      // patch-hub-first\n", false]]}, {"file": "services/api/src/modules/supplier/routes.js", "what": "orders waiting for their hub are hidden from the supplier (orders list, overview)", "done": "patch-hub-first: hidden until", "pairs": [["       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id\n       WHERE so.supplier_id = $1\n       ORDER BY o.placed_at DESC`,\n      [req.user.supplierId]", "       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id\n       WHERE so.supplier_id = $1 AND NOT so.awaiting_hub      -- patch-hub-first: hidden until Leap assigns the hub\n       ORDER BY o.placed_at DESC`,\n      [req.user.supplierId]", false], ["      db.query('SELECT COUNT(*) AS n FROM supplier_sub_orders WHERE supplier_id = $1', [supplierId]),\n      db.query(`SELECT COUNT(*) AS n FROM supplier_sub_orders WHERE supplier_id = $1 AND status IN ('pending', 'preparing')`, [supplierId]),", "      db.query('SELECT COUNT(*) AS n FROM supplier_sub_orders WHERE supplier_id = $1 AND NOT awaiting_hub', [supplierId]),\n      db.query(`SELECT COUNT(*) AS n FROM supplier_sub_orders WHERE supplier_id = $1 AND NOT awaiting_hub AND status IN ('pending', 'preparing')`, [supplierId]),", false], ["           WHERE so.supplier_id = $1 AND o.placed_at >= date_trunc('day', now()) - interval '6 days' GROUP BY 1", "           WHERE so.supplier_id = $1 AND NOT so.awaiting_hub AND o.placed_at >= date_trunc('day', now()) - interval '6 days' GROUP BY 1", false], ["         WHERE so.supplier_id = $1\n         GROUP BY p.id, p.name ORDER BY units DESC LIMIT 4", "         WHERE so.supplier_id = $1 AND NOT so.awaiting_hub\n         GROUP BY p.id, p.name ORDER BY units DESC LIMIT 4", false], ["         WHERE so.supplier_id = $1\n         ORDER BY o.placed_at DESC LIMIT 5", "         WHERE so.supplier_id = $1 AND NOT so.awaiting_hub\n         ORDER BY o.placed_at DESC LIMIT 5", false]]}, {"file": "services/api/src/modules/supplierCounts/service.js", "what": "menu numbers leave out orders waiting for their hub", "done": "NOT so.awaiting_hub", "pairs": [["     WHERE so.supplier_id = $1 AND so.status IN ('pending', 'preparing') AND so.refused_at IS NULL`", "     WHERE so.supplier_id = $1 AND so.status IN ('pending', 'preparing') AND so.refused_at IS NULL AND NOT so.awaiting_hub`", false]]}, {"file": "services/api/src/modules/supplierDigest/send.js", "what": "weekly digest leaves out orders waiting for their hub", "done": "NOT so.awaiting_hub", "pairs": [["     WHERE so.supplier_id = $1 AND o.placed_at >= $2`", "     WHERE so.supplier_id = $1 AND o.placed_at >= $2 AND NOT so.awaiting_hub`", false]]}, {"file": "services/api/src/modules/order/routes.js", "what": "admin: which parts wait for their hub", "done": "patch-hub-first", "pairs": [["so.respond_by, so.accepted_at, so.escalated_at, so.refused_at, so.resend_count,\n              so.no_answer_closed_at", "so.respond_by, so.accepted_at, so.escalated_at, so.refused_at, so.resend_count, so.awaiting_hub,\n              so.no_answer_closed_at", false], ["...(isAdmin ? { answerWaiting: isAwaitingAnswer(so), respondBy: so.respond_by || null, answerWindowHours, timesSent: (so.resend_count || 0) + 1 } : {}),", "...(isAdmin ? { answerWaiting: isAwaitingAnswer(so), respondBy: so.respond_by || null, answerWindowHours, timesSent: (so.resend_count || 0) + 1, awaitingHub: Boolean(so.awaiting_hub) } : {}),", false], ["                so.respond_by, so.accepted_at, so.escalated_at, so.refused_at,\n                hs.status AS hub_status", "                so.respond_by, so.accepted_at, so.escalated_at, so.refused_at, so.awaiting_hub,\n                hs.status AS hub_status", false], ["        if (p.part_status === 'cancelled' || p.refused) continue;\n        e.active++;", "        if (p.awaiting_hub && p.part_status === 'pending') { const a = answerByOrder[p.order_id] || (answerByOrder[p.order_id] = { dueAt: null, waiting: 0 }); a.hubWait = (a.hubWait || 0) + 1; }      // patch-hub-first\n        if (p.part_status === 'cancelled' || p.refused) continue;\n        e.active++;", false], ["answerWaiting: answerByOrder[o.id]?.waiting || 0, answerWindowHours: answerWindow }", "answerWaiting: answerByOrder[o.id]?.waiting || 0, answerWindowHours: answerWindow, awaitingHub: answerByOrder[o.id]?.hubWait || 0 }", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "Orders: \"⏸ Starts after hub\", \"Waiting for a hub\"", "done": "Starts after hub", "pairs": [["function AdminAnswerChip({ dueAt, windowHours, waiting, testId }) {\n  const now = useAdminNowTick(Boolean(dueAt));\n  const left = adminAnswerLeft(dueAt, windowHours, now);\n  if (!left) return <span style={{ color: C.muted }}>—</span>;", "function AdminAnswerChip({ dueAt, windowHours, waiting, testId, awaitingHub = 0 }) {\n  const now = useAdminNowTick(Boolean(dueAt));\n  const left = adminAnswerLeft(dueAt, windowHours, now);\n  // patch-hub-first: a China supplier's order is not sent to them before its hub is assigned, so their time has not started\n  if (!left && awaitingHub > 0) return <span data-testid={testId} title=\"Not sent to the supplier yet: it is sent, and their answer time starts, when you assign the inspection hub\" style={{ ...body, display: \"inline-flex\", alignItems: \"center\", gap: 5, borderRadius: 8, padding: \"4px 9px\", fontWeight: 800, fontSize: 12, whiteSpace: \"nowrap\", color: C.amber, background: C.amberBg }}>⏸ Starts after hub</span>;\n  if (!left) return <span style={{ color: C.muted }}>—</span>;", false], ["waiting={o.answerWaiting} testId=", "waiting={o.answerWaiting} awaitingHub={o.awaitingHub} testId=", true], ["<Badge label={so.status === \"cancelled\" ? \"Cancelled\" : \"Waiting for the supplier\"}", "<Badge label={so.status === \"cancelled\" ? \"Cancelled\" : so.awaitingHub ? \"Waiting for a hub\" : \"Waiting for the supplier\"}", false], ["          NO INSPECTION HUB ASSIGNED — required before the supplier can ship\n", "          {subOrder.awaitingHub ? \"NO INSPECTION HUB YET — the supplier has not got this order. It is sent to them, and their answer time starts, when you assign the hub\" : \"NO INSPECTION HUB ASSIGNED — required before the supplier can ship\"}\n", false], ["      fetchHubLocations().then(setHubs).catch((e) => setErrorMessage(e.message));", "      fetchHubLocations().then((list) => { setHubs(list); if (Array.isArray(list) && list.length === 1) setSelectedHubId(list[0].id); }).catch((e) => setErrorMessage(e.message));      // one hub: already picked", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-hub-first`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual (deploy.sh runs migration 162 and rebuilds the admin portal).");
