#!/usr/bin/env node
/**
 * Race conditions (two things at the same moment) and one access gap found while checking them. Tested on a test database.
 *  1. Returns: only the order's own buyer (or the guest email it was placed with; or an admin) can open a return. Before, anyone could
 *     open one on ANY order's part by its number. The part is locked, and only ONE open return per part (two taps make one).
 *  2. Promo codes: the code is locked inside the order and checked again there, so two orders at the same moment cannot both use the
 *     last use (or a "new customers only" code twice). Referral rewards are given once (claimed in one step) with a random code.
 *  3. Refunds: each automatic refund is claimed first (migration 157, refund_claims): two admin clicks on Retry, or the admin and the
 *     automatic step together, can never send the same refund twice. Refunds already sent count as sent.
 *  4. Orders: the same order sent twice at the same moment (same idempotency key) answers with the first order, not an error.
 * Needs patch-security-fixes and patch-security-fixes-2 first.
 *   node scripts/patch-race-fixes.js            dry run
 *   node scripts/patch-race-fixes.js --write    applies it
 * Then: cd servicespi ; npm run migrate ; npm run dev
 */
const DATA = {"created": [{"file": "services/api/db/migrations/157_refund_claims.sql", "what": "Migration 157: refund_claims (one refund per part / return)", "text": "-- 157 (patch-race-fixes): every automatic refund is claimed here first, so the same part or return is never refunded twice\n-- (two admin clicks, or the admin and the automatic step at the same moment). key: 'sub:<sub-order id>' or 'return:<return case id>'.\nCREATE TABLE IF NOT EXISTS refund_claims (\n  key         TEXT PRIMARY KEY,\n  claimed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),\n  done        BOOLEAN NOT NULL DEFAULT false,\n  reference   TEXT\n);\n-- refunds already sent before this patch count as sent\nINSERT INTO refund_claims (key, done, reference)\n  SELECT 'sub:' || id, true, refund_reference FROM supplier_sub_orders WHERE refund_issued_at IS NOT NULL\nON CONFLICT (key) DO NOTHING;\nINSERT INTO refund_claims (key, done, reference)\n  SELECT 'return:' || id, true, refund_reference FROM return_cases WHERE refund_issued_at IS NOT NULL\nON CONFLICT (key) DO NOTHING;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/returns/routes.js", "what": "Returns: only the order's own buyer (or its guest email) can open a return, and only one open return per part (locked, so two taps make one)", "done": "    // patch-race-fixes: the part is LOCKED (two taps at once wait for each other), and checked to be the caller's own: before, anyone could", "pairs": [["    const subOrderCheck = await client.query(\n      `SELECT so.id, so.order_id, so.status AS sub_order_status, o.status AS order_status, hs.delivered_at\n       FROM supplier_sub_orders so\n       JOIN orders o ON o.id = so.order_id\n       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id\n       WHERE so.id = $1`,\n      [subOrderId]\n    );\n    if (subOrderCheck.rows.length === 0) {\n      await client.query('ROLLBACK');\n      return res.status(404).json({ error: 'Sub-order not found' });\n    }", "    // patch-race-fixes: the part is LOCKED (two taps at once wait for each other), and checked to be the caller's own: before, anyone could\n    // open a return on any order's part by its number (the numbers simply count up).\n    const subOrderCheck = await client.query(\n      `SELECT so.id, so.order_id, so.status AS sub_order_status, o.status AS order_status, hs.delivered_at, o.buyer_id, o.guest_email\n       FROM supplier_sub_orders so\n       JOIN orders o ON o.id = so.order_id\n       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id\n       WHERE so.id = $1\n       FOR UPDATE OF so`,\n      [subOrderId]\n    );\n    const ownCheck = subOrderCheck.rows[0];\n    const isOwner = ownCheck && (req.user && req.user.role === 'admin' ? true : buyerId ? ownCheck.buyer_id === buyerId\n      : !ownCheck.buyer_id && ownCheck.guest_email && String(ownCheck.guest_email).trim().toLowerCase() === String(guestEmail).trim().toLowerCase());\n    if (subOrderCheck.rows.length === 0 || !isOwner) {\n      await client.query('ROLLBACK');\n      return res.status(404).json({ error: 'Sub-order not found' });\n    }\n    const { rows: openCases } = await client.query(\"SELECT id FROM return_cases WHERE sub_order_id = $1 AND status IN ('awaiting', 'in_progress', 'approved') LIMIT 1\", [subOrderId]);\n    if (openCases.length > 0) {\n      await client.query('ROLLBACK');\n      return res.status(409).json({ error: 'A return is already open for this part.', code: 'return_already_open', caseId: openCases[0].id });\n    }", false]]}, {"file": "services/api/src/modules/promotions/helpers.js", "what": "Promo codes: checked inside the order's own transaction, after locking the code (two orders at once can no longer both use the last use); (…); (…); (…); Referral reward: given once (claimed in one step), with a random code", "done": "// patch-race-fixes: `q` is the order's transaction when placing an order (the code row is locked there first), else the pool.", "pairs": [["async function validatePromoCode(code, buyerId) {\n  const { rows } = await db.query('SELECT * FROM promo_codes WHERE code = $1', [code]);", "// patch-race-fixes: `q` is the order's transaction when placing an order (the code row is locked there first), else the pool.\nasync function validatePromoCode(code, buyerId, q = db) {\n  const { rows } = await q.query('SELECT * FROM promo_codes WHERE code = $1', [code]);", false], ["    const { rows: totalRows } = await db.query(", "    const { rows: totalRows } = await q.query(", false], ["    const { rows: buyerRows } = await db.query(", "    const { rows: buyerRows } = await q.query(", false], ["    const { rows: statsRows } = await db.query(", "    const { rows: statsRows } = await q.query(", false], ["  const rewardCode = `REFREWARD-${Date.now()}`;", "  // patch-race-fixes: claimed in ONE step, so two orders finishing at once cannot both give the reward; the code is random, not the time.\n  const { rows: claimed } = await client.query('UPDATE referrals SET reward_granted = true WHERE id = $1 AND reward_granted = false RETURNING id', [referral.id]);\n  if (claimed.length === 0) return;\n  const rewardCode = `REFREWARD-${require('crypto').randomBytes(5).toString('hex').toUpperCase()}`;", false]]}, {"file": "services/api/src/modules/order/routes.js", "what": "Orders: the promo code is locked and checked inside the order; a repeated order (same idempotency key) at the same moment answers with the first order instead of an error; (…)", "done": "      await client.query('SELECT 1 FROM promo_codes WHERE code = $1 FOR UPDATE', [promoCode]);      // patch-race-fixes: one order at a time per code", "pairs": [["      const validation = await validatePromoCode(promoCode, userId || null);", "      await client.query('SELECT 1 FROM promo_codes WHERE code = $1 FOR UPDATE', [promoCode]);      // patch-race-fixes: one order at a time per code\n      const validation = await validatePromoCode(promoCode, userId || null, client);", false], ["    await client.query('ROLLBACK');\n    if (err.status) return res.status(err.status).json({ error: err.message, ...(err.apiCode ? { code: err.apiCode, ...err.apiDetails } : {}) });", "    await client.query('ROLLBACK');\n    // patch-race-fixes: the same order sent twice at the same moment (a retry): the second one finds the first instead of an error\n    if (err.code === '23505' && idempotencyKey && String(err.constraint || err.message || '').includes('idempotency')) {\n      const { rows: firstRows } = await db.query('SELECT id FROM orders WHERE idempotency_key = $1', [idempotencyKey]);\n      if (firstRows.length > 0) return res.status(200).json({ id: firstRows[0].id, alreadyProcessed: true });\n    }\n    if (err.status) return res.status(err.status).json({ error: err.message, ...(err.apiCode ? { code: err.apiCode, ...err.apiDetails } : {}) });", false]]}, {"file": "services/api/src/modules/payment/refunds.js", "what": "Refunds: each refund is claimed first (one per part or return); a second attempt while one is being sent, or after it was sent, sends nothing", "done": "// patch-race-fixes: `key` names what is refunded ('sub:<id>' a cancelled part, 'return:<id>' a return). It is claimed in refund_claims", "pairs": [["async function refundPart({ orderId, amountUsd }) {\n  try {", "// patch-race-fixes: `key` names what is refunded ('sub:<id>' a cancelled part, 'return:<id>' a return). It is claimed in refund_claims\n// (migration 157) BEFORE the money is sent: a second attempt at the same time, or after a successful one, sends nothing and answers\n// { ok: false, busy: true } (the caller then leaves the status as it is). A failed attempt frees the claim so it can be retried.\n// A claim left by a crash is freed after 10 minutes.\nasync function claimRefund(key) {\n  const { rows } = await db.query(\n    `INSERT INTO refund_claims (key) VALUES ($1)\n     ON CONFLICT (key) DO UPDATE SET claimed_at = now() WHERE refund_claims.done = false AND refund_claims.claimed_at < now() - interval '10 minutes'\n     RETURNING key`, [key]);\n  if (rows.length > 0) return null;\n  const { rows: [c] } = await db.query('SELECT done FROM refund_claims WHERE key = $1', [key]);\n  return c && c.done ? 'This refund was already sent.' : 'This refund is being sent right now. Refresh in a minute.';\n}\nasync function refundPart({ orderId, amountUsd, key }) {\n  if (key) {\n    const busy = await claimRefund(key);\n    if (busy) return { ok: false, busy: true, error: busy };\n    const r = await sendRefund({ orderId, amountUsd });\n    if (r.ok) await db.query('UPDATE refund_claims SET done = true, reference = $2 WHERE key = $1', [key, r.reference || null]);\n    else await db.query('DELETE FROM refund_claims WHERE key = $1 AND done = false', [key]);\n    return r;\n  }\n  return sendRefund({ orderId, amountUsd });\n}\n\nasync function sendRefund({ orderId, amountUsd }) {\n  try {", false]]}, {"file": "services/api/src/modules/orderResponse/noAnswer.js", "what": "(…) the automatic refund after a cancelled part: claimed by its part", "done": "  const r = await refundPart({ orderId: result.order.id, amountUsd: result.amount, key: `sub:${result.subOrderId}` });      // patch-race-fixes", "pairs": [["  const r = await refundPart({ orderId: result.order.id, amountUsd: result.amount });\n", "  const r = await refundPart({ orderId: result.order.id, amountUsd: result.amount, key: `sub:${result.subOrderId}` });      // patch-race-fixes\n  if (r.busy) return { refunded: false, busy: true };\n", false]]}, {"file": "services/api/src/modules/order/cancellation.js", "what": "(…) a cancelled part's refund, and the admin's Retry: claimed by the part; (…)", "done": "  const r = await refundPart({ orderId: p.order.id, amountUsd: p.amount, key: `sub:${p.subOrderId}` });      // patch-race-fixes", "pairs": [["  const r = await refundPart({ orderId: p.order.id, amountUsd: p.amount });\n", "  const r = await refundPart({ orderId: p.order.id, amountUsd: p.amount, key: `sub:${p.subOrderId}` });      // patch-race-fixes\n  if (r.busy) return { refunded: false, busy: true };\n", false], ["    const r = await refundPart({ orderId: so.order_id, amountUsd: Number(so.refund_needed_amount) });\n", "    const r = await refundPart({ orderId: so.order_id, amountUsd: Number(so.refund_needed_amount), key: `sub:${so.id}` });      // patch-race-fixes\n    if (r.busy) return res.status(409).json({ error: r.error });\n", false]]}, {"file": "services/api/src/modules/returns/returnFlow.js", "what": "(…) a return's refund: claimed by the return", "done": "    const r = await refundPart({ orderId: rc.order_id, amountUsd: amount, key: `return:${rc.id}` });      // patch-race-fixes", "pairs": [["    const r = await refundPart({ orderId: rc.order_id, amountUsd: amount });\n", "    const r = await refundPart({ orderId: rc.order_id, amountUsd: amount, key: `return:${rc.id}` });      // patch-race-fixes\n    if (r.busy) return { ok: false, error: r.error };\n", false]]}, {"file": "services/api/src/modules/shared/privateFiles.js", "what": "Private files: if the same file is already private, the public copy is removed too", "done": "  if (fs.existsSync(to)) { if (fs.existsSync(from)) fs.unlinkSync(from); return `private:${m[1]}`; }      // patch-race-fixes: never leave a public copy", "pairs": [["  if (fs.existsSync(to)) return `private:${m[1]}`;\n", "  if (fs.existsSync(to)) { if (fs.existsSync(from)) fs.unlinkSync(from); return `private:${m[1]}`; }      // patch-race-fixes: never leave a public copy\n", false]]}]};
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
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (run patch-security-fixes and patch-security-fixes-2 first, or send this file)' }));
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-race-fixes`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Now: cd services\\api ; npm run migrate ; npm run dev");
