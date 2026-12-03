const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');

/**
 * Limits so returns can't be abused (migration 182, patch-return-limits). Set in Admin > Returns > Rules.
 *   1. A part can be asked for again only `askAgain` time(s) after its return was cancelled.
 *   2. The buyer can cancel a return while Leap has not decided (awaiting / in progress): at most `cancelLimit` every `cancelDays` days, any order.
 *   3. Buyers who return a lot: count their approved / completed returns (by default only the buyer's choice: "doesn't fit" and "other",
 *      in the last 12 months; a wrong or damaged part never counts). The return that would be number `warnAt` shows a warning; after it,
 *      'check' = the buyer can still ask but Leap checks first (the case is tagged), or 'block' = the buyer cannot ask (except for a wrong
 *      or damaged part, which is tagged for Leap to check). An admin can block a buyer by hand, or lift the limit for them.
 *   4. What the admin is told about it: every time / once a day / never (a refused request is not a failure).
 * A guest is the same buyer by e-mail (lower case).
 */
const DEFAULTS = { askAgain: 1, cancelLimit: 1, cancelDays: 7, countMode: 'choice', period: '12m', warnAt: 5, afterMode: 'check', notifyMode: 'each', summaryHour: 9 };
const CHOICE_REASONS = ['doesnt_fit', 'other'];      // plus no code: the app's own words
const FAULT_REASONS = ['wrong_part', 'damaged', 'not_as_described'];
const SUMMARY_TZ = 'Asia/Riyadh';

class ReturnLimitError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

function toRules(r) {
  if (!r) return { ...DEFAULTS, updatedAt: null };
  return {
    askAgain: Number(r.ask_again), cancelLimit: Number(r.cancel_limit), cancelDays: Number(r.cancel_days), countMode: r.count_mode, period: r.period,
    warnAt: Number(r.warn_at), afterMode: r.after_mode, notifyMode: r.notify_mode, summaryHour: Number(r.summary_hour), updatedAt: r.updated_at || null,
  };
}
async function getRules(q = db) {
  const { rows } = await q.query('SELECT * FROM return_limit_rules WHERE id = 1');
  return toRules(rows[0]);
}

async function saveRules(input, adminId) {
  const b = input || {};
  const int = (k, min, max) => {
    const n = Number(b[k]);
    if (!Number.isInteger(n) || n < min || n > max) throw new ReturnLimitError(400, `${k} must be a whole number from ${min} to ${max}.`);
    return n;
  };
  const one = (k, list) => { if (!list.includes(b[k])) throw new ReturnLimitError(400, `${k} must be one of: ${list.join(', ')}`); return b[k]; };
  const v = {
    askAgain: int('askAgain', 0, 2), cancelLimit: int('cancelLimit', 0, 5), cancelDays: int('cancelDays', 1, 60), countMode: one('countMode', ['choice', 'all']),
    period: one('period', ['12m', 'life']), warnAt: int('warnAt', 1, 50), afterMode: one('afterMode', ['check', 'block']),
    notifyMode: one('notifyMode', ['each', 'daily', 'failures']), summaryHour: int('summaryHour', 0, 23),
  };
  const { rows } = await db.query(
    `INSERT INTO return_limit_rules (id, ask_again, cancel_limit, cancel_days, count_mode, period, warn_at, after_mode, notify_mode, summary_hour, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, now(), $10)
     ON CONFLICT (id) DO UPDATE SET ask_again = $1, cancel_limit = $2, cancel_days = $3, count_mode = $4, period = $5, warn_at = $6, after_mode = $7,
       notify_mode = $8, summary_hour = $9, updated_at = now(), updated_by = $10
     RETURNING *`,
    [v.askAgain, v.cancelLimit, v.cancelDays, v.countMode, v.period, v.warnAt, v.afterMode, v.notifyMode, v.summaryHour, adminId ? String(adminId) : null]);
  return toRules(rows[0]);
}

// ---- who the buyer is ----
const normEmail = (e) => String(e || '').trim().toLowerCase();
function buyerOf({ buyerId, guestEmail }) {
  if (buyerId) return { key: `u:${buyerId}`, sql: 'rc.buyer_id = $1', param: buyerId };
  if (guestEmail) return { key: `g:${normEmail(guestEmail)}`, sql: 'rc.buyer_id IS NULL AND lower(trim(rc.guest_email)) = $1', param: normEmail(guestEmail) };
  return null;
}

/** How many returns count, how many were cancelled lately, and where the buyer stands: normal / warn / check / blocked (by hand) / blocked_auto. */
async function buyerStats(q, who, rules) {
  const b = buyerOf(who);
  if (!b) return { key: null, counted: 0, cancelledRecent: 0, cancelledTotal: 0, nextCancelAt: null, flag: null, level: 'normal' };
  const { rows: [c] } = await q.query(
    `SELECT
       COUNT(*) FILTER (WHERE rc.status IN ('approved', 'completed')
         AND ($2 = 'all' OR rc.reason_code IS NULL OR rc.reason_code = ANY($3::text[]))
         AND ($4 = 'life' OR COALESCE(rc.decided_at, rc.created_at) > now() - interval '12 months'))::int AS counted,
       COUNT(*) FILTER (WHERE rc.status = 'cancelled')::int AS cancelled_total
     FROM return_cases rc WHERE ${b.sql}`,
    [b.param, rules.countMode, CHOICE_REASONS, rules.period]);
  const { rows: recent } = await q.query(
    `SELECT rc.cancelled_at FROM return_cases rc WHERE ${b.sql} AND rc.status = 'cancelled' AND rc.cancelled_at > now() - make_interval(days => $2::int) ORDER BY rc.cancelled_at`,
    [b.param, rules.cancelDays]);
  const { rows: [flagRow] } = await q.query('SELECT mode FROM buyer_return_flags WHERE buyer_key = $1', [b.key]);
  const flag = flagRow ? flagRow.mode : null;
  const counted = Number(c.counted || 0);
  const next = counted + 1;      // the number the next return would get if it is accepted
  const level = flag === 'blocked' ? 'blocked'
    : flag === 'lifted' || next < rules.warnAt ? 'normal'
    : next === rules.warnAt ? 'warn'
    : rules.afterMode === 'block' ? 'blocked_auto' : 'check';
  // the buyer may cancel again once the oldest cancel in the window is older than cancelDays
  const full = rules.cancelLimit > 0 && recent.length >= rules.cancelLimit;
  const nextCancelAt = full ? new Date(new Date(recent[recent.length - rules.cancelLimit].cancelled_at).getTime() + rules.cancelDays * 86400000).toISOString() : null;
  return { key: b.key, counted, cancelledRecent: recent.length, cancelledTotal: Number(c.cancelled_total || 0), nextCancelAt, canCancel: rules.cancelLimit > 0 && !full, flag, level };
}

/** Before a new return is filed (inside its transaction). Throws ReturnLimitError to refuse it; else says whether Leap checks it first. */
async function checkFiling(client, { buyerId, guestEmail, subOrderId, reasonCode }) {
  const rules = await getRules(client);
  const { rows: [a] } = await client.query("SELECT COUNT(*)::int AS n FROM return_cases WHERE sub_order_id = $1 AND status = 'cancelled'", [subOrderId]);
  if (a.n > rules.askAgain) {
    throw new ReturnLimitError(409, 'You already asked to return this part and cancelled it. If something is wrong with it, contact Leap support.', { code: 'return_asked_too_often' });
  }
  const { rows: done } = await client.query("SELECT id FROM return_cases WHERE sub_order_id = $1 AND status IN ('approved', 'completed') LIMIT 1", [subOrderId]);
  if (done.length) throw new ReturnLimitError(409, 'This part was already returned.', { code: 'return_already_done', caseId: done[0].id });
  const stats = await buyerStats(client, { buyerId, guestEmail }, rules);
  const fault = FAULT_REASONS.includes(reasonCode);
  if (stats.level === 'blocked' || (stats.level === 'blocked_auto' && !fault)) {
    throw new ReturnLimitError(403, 'Returns are closed on this account. If a part is wrong or damaged, contact Leap support.', { code: 'returns_blocked' });
  }
  return { needsCheck: stats.level === 'check' || stats.level === 'blocked_auto', number: stats.counted + 1, stats, rules };
}

const BUYER_TEXT = {
  checkFirst: (counted, rules) => ({
    en: `Leap checks this return before it is accepted, because you returned ${counted} part(s)${rules.countMode === 'choice' ? ' by choice' : ''}${rules.period === '12m' ? ' in the last 12 months' : ''}. We will answer within 48 hours.`,
    ar: `تراجع Leap هذا الإرجاع قبل قبوله، لأنك أرجعت ${counted} قطعة${rules.countMode === 'choice' ? ' باختيارك' : ''}${rules.period === '12m' ? ' خلال آخر 12 شهرًا' : ''}. سنرد خلال 48 ساعة.`,
  }),
  cancelled: (id) => ({ en: `You cancelled return ${id}.`, ar: `ألغيت الإرجاع ${id}.` }),
};

/** After the commit of a new return that is over the limit: Leap's note in the buyer's thread and the admins (by the rule). Never throws. */
async function afterFiledOverLimit({ caseId, orderId, counted, rules }) {
  try {
    const t = BUYER_TEXT.checkFirst(counted, rules);
    await db.query("INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)", [caseId, `${t.en}\n${t.ar}`]);
    if (rules.notifyMode === 'each') {
      await notifyAdmins({ title: `Return ${caseId}: check this buyer first`, body: `The buyer already has ${counted} return(s)${rules.countMode === 'choice' ? ' by choice' : ''}${rules.period === '12m' ? ' in 12 months' : ''}. This return waits for your decision.` }, orderId);
    }
  } catch (err) { console.error('[returns] limit note failed (non-fatal):', err.message); }
}

async function notifyAdmins(msg, orderId) {
  const { rows } = await db.query("SELECT id FROM users WHERE role = 'admin'");
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', ...msg, linkType: 'order', linkId: orderId });
}

/** POST /returns/my-cases/:id/cancel (inside a transaction): the buyer (or the guest by e-mail) cancels their return while Leap has not decided. */
async function cancelByBuyer(client, { caseId, userId, guestEmail }) {
  const { rows: [rc] } = await client.query('SELECT * FROM return_cases WHERE id = $1 FOR UPDATE', [caseId]);
  const own = rc && ((userId && rc.buyer_id === userId) || (!rc.buyer_id && guestEmail && normEmail(rc.guest_email) === normEmail(guestEmail)));
  if (!own) throw new ReturnLimitError(404, 'Return case not found');
  if (rc.source === 'hub') throw new ReturnLimitError(409, 'This return was opened by Leap. Write to Leap from the return page.', { code: 'not_buyer_return' });
  if (!['awaiting', 'in_progress'].includes(rc.status)) throw new ReturnLimitError(409, 'Leap has already decided this return, so it can no longer be cancelled.', { code: 'already_decided' });
  const rules = await getRules(client);
  if (rules.cancelLimit === 0) throw new ReturnLimitError(403, 'Returns cannot be cancelled. Write to Leap from the return page.', { code: 'cancel_not_allowed' });
  const stats = await buyerStats(client, { buyerId: rc.buyer_id, guestEmail: rc.guest_email }, rules);
  if (!stats.canCancel) {
    throw new ReturnLimitError(429, `You can cancel a return again from ${new Date(stats.nextCancelAt).toISOString().slice(0, 10)}.`, { code: 'cancel_limit', nextCancelAt: stats.nextCancelAt });
  }
  const { rows: [updated] } = await client.query("UPDATE return_cases SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1 RETURNING *", [caseId]);
  const t = BUYER_TEXT.cancelled(caseId);
  await client.query("INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)", [caseId, `${t.en}\n${t.ar}`]);
  await client.query("INSERT INTO return_case_supplier_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)", [caseId, `买家已取消退货 ${caseId}，无需处理。\nThe buyer cancelled return ${caseId}. Nothing to do.`]);
  return { rc: updated, rules };
}

/** After the commit: tell the supplier (always) and the admins (by the rule). Never throws. */
async function afterCancel({ rc, rules }) {
  try {
    const { rows } = await db.query("SELECT u.id FROM users u JOIN supplier_sub_orders so ON so.supplier_id = u.supplier_id WHERE so.id = $1 AND u.role = 'supplier'", [rc.sub_order_id]);
    for (const u of rows) await createNotification({ userId: u.id, type: 'return_status', title: `买家已取消退货 · Return ${rc.id} cancelled by the buyer`, body: `订单 ${rc.order_id}：无需处理 · Order ${rc.order_id}: nothing to do.`, linkType: 'return_case', linkId: rc.id });
    if (rules.notifyMode === 'each') await notifyAdmins({ title: `Return ${rc.id} cancelled by the buyer`, body: `Order ${rc.order_id}: the buyer cancelled the return before Leap decided.` }, rc.order_id);
  } catch (err) { console.error('[returns] cancel notification failed (non-fatal):', err.message); }
}

/** Admin: block the buyer of this case, lift the limit for them, or back to the normal rules. */
async function setBuyerFlag(caseId, mode, adminId) {
  if (!['blocked', 'lifted', 'normal'].includes(mode)) throw new ReturnLimitError(400, "mode must be 'blocked', 'lifted' or 'normal'.");
  const { rows: [rc] } = await db.query('SELECT buyer_id, guest_email FROM return_cases WHERE id = $1', [caseId]);
  if (!rc) throw new ReturnLimitError(404, 'Return case not found');
  const b = buyerOf({ buyerId: rc.buyer_id, guestEmail: rc.guest_email });
  if (!b) throw new ReturnLimitError(409, 'This return has no buyer.');
  if (mode === 'normal') await db.query('DELETE FROM buyer_return_flags WHERE buyer_key = $1', [b.key]);
  else await db.query(`INSERT INTO buyer_return_flags (buyer_key, mode, set_by, set_at) VALUES ($1, $2, $3, now())
                       ON CONFLICT (buyer_key) DO UPDATE SET mode = $2, set_by = $3, set_at = now()`, [b.key, mode, adminId ? String(adminId) : null]);
  return adminInfo(db, { buyer_id: rc.buyer_id, guest_email: rc.guest_email, needs_check: false });
}

/** What the admin sees on a case about its buyer. */
async function adminInfo(q, rc) {
  const rules = await getRules(q);
  const s = await buyerStats(q, { buyerId: rc.buyer_id, guestEmail: rc.guest_email }, rules);
  return { counted: s.counted, cancelledTotal: s.cancelledTotal, cancelledRecent: s.cancelledRecent, level: s.level, flag: s.flag, warnAt: rules.warnAt, countMode: rules.countMode, period: rules.period, afterMode: rules.afterMode };
}

/**
 * The buyer's order page (GET /order/:id, not for admins): each part gets its return (when one is open or decided: the steps, View, Cancel)
 * or a note about the limits. A part with a return that is not cancelled cannot be asked for again (returnable false).
 */
async function decorateOrder(q, order, subOrders) {
  if (!subOrders.length) return;
  const rules = await getRules(q);
  const { rows: cases } = await q.query('SELECT * FROM return_cases WHERE sub_order_id = ANY($1::int[]) ORDER BY created_at DESC, id DESC', [subOrders.map((s) => s.subOrderId)]);
  const stats = await buyerStats(q, { buyerId: order.buyer_id, guestEmail: order.guest_email }, rules);
  for (const so of subOrders) {
    const mine = cases.filter((c) => Number(c.sub_order_id) === Number(so.subOrderId));
    const latest = mine[0];
    if (latest && latest.status !== 'cancelled') {
      const open = ['awaiting', 'in_progress'].includes(latest.status);
      const buyerCase = latest.source !== 'hub';
      so.returnCase = {
        id: latest.id, status: latest.status, createdAt: latest.created_at, decidedAt: latest.decided_at || null, sendBack: latest.send_back ?? null,
        receivedAt: latest.received_at || null, refundAmount: latest.refund_amount == null ? null : Number(latest.refund_amount), refundedAt: latest.refund_issued_at || null,
        needsCheck: Boolean(latest.needs_check),
        canCancel: open && buyerCase && stats.canCancel,
        cancelAgainAt: open && buyerCase && rules.cancelLimit > 0 && !stats.canCancel ? stats.nextCancelAt : null,
        cancelNotAllowed: open && buyerCase && rules.cancelLimit === 0,
      };
      so.returnable = false;
      continue;
    }
    if (so.returnable === false) continue;
    const cancels = mine.filter((c) => c.status === 'cancelled').length;
    if (cancels > rules.askAgain) { so.returnable = false; so.returnNotice = { kind: 'asked_too_often' }; continue; }
    if (stats.level === 'blocked' || stats.level === 'blocked_auto') { so.returnable = false; so.returnNotice = { kind: 'blocked' }; continue; }
    if (stats.level === 'warn') so.returnNotice = { kind: 'warn', number: stats.counted + 1, countMode: rules.countMode, period: rules.period };
    else if (stats.level === 'check') so.returnNotice = { kind: 'check', counted: stats.counted, countMode: rules.countMode, period: rules.period };
  }
}

/** Once a day (rule "Tell me" = daily, at the hour set, Riyadh time): returns that need a check and returns the buyers cancelled. Safe to call often. */
async function sendDailySummary(now = new Date()) {
  const rules = await getRules();
  if (rules.notifyMode !== 'daily') return false;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: SUMMARY_TZ }).format(now)) % 24;
  if (hour < rules.summaryHour) return false;
  const { rows: claimed } = await db.query(
    "UPDATE return_limit_rules SET last_summary_at = now() WHERE id = 1 AND (last_summary_at IS NULL OR last_summary_at < now() - interval '20 hours') RETURNING id");
  if (!claimed.length) return false;
  const { rows: [s] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE needs_check AND created_at > now() - interval '24 hours')::int AS checks,
            COUNT(*) FILTER (WHERE status = 'cancelled' AND cancelled_at > now() - interval '24 hours')::int AS cancels
     FROM return_cases`);
  if (!s.checks && !s.cancels) return true;
  await notifyAdmins({ title: 'Returns: the last 24 hours', body: `${s.checks} new return(s) from buyers over the limit (Leap checks first) · ${s.cancels} return(s) cancelled by the buyer.` }, null);
  return true;
}

module.exports = { DEFAULTS, CHOICE_REASONS, FAULT_REASONS, ReturnLimitError, getRules, saveRules, buyerStats, checkFiling, afterFiledOverLimit, cancelByBuyer, afterCancel, setBuyerFlag, adminInfo, decorateOrder, sendDailySummary };
