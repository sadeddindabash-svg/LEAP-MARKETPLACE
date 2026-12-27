const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');
const { supplierUnitPriceCny } = require('../shared/supplierMoney');
const { toCny, MissingRateError } = require('../shared/supplierCurrency');      // patch-lang-currency-fixes: suppliers are compared in one currency
const { sameCountry, countryOfSupplier, assertSameCountry } = require('./sameCountry');      // patch-part-offers

/**
 * A supplier did not answer a new order in time (confirmed with the person via mockups: admin > Orders > Rules). The rules, in the order they are followed:
 *   1. wait_hours              how long a supplier has to answer (1 to 72 hours; a reminder every 4 hours)
 *   2. max_resends             send it back to the same supplier 0 to 3 times, each time with the same wait
 *   3. pick_by                 then move it to another supplier with the same OEM number and enough stock: 'price' (lowest price) | 'stock' (most stock),
 *      max_price_increase_pct  only if its price is at most 1 to 15 % above the first supplier's; otherwise the admin is asked
 *      if_too_dear             when every other supplier costs more than that: 'cancel' (cancel and refund) | 'move_anyway' (to the cheapest)
 *   4. if nobody else can take it: the part is cancelled and the buyer refunded
 *   5. refund_mode             'auto': back to the card / PayPal by itself (../payment/refunds.js); a failed refund comes to the admin | 'manual'
 *   6. notify_mode             what the admin is told: 'each' step | 'daily' summary | only 'failures'
 * Fully automatic (confirmed with the person via mockup): nothing waits for the admin except a failure.
 * Orders > Rules shows these as the flow of a pending order, with also: remind_every_hours (1-12), on_refuse ('move' | 'ask': a refused part follows
 * step 4 by itself), new_supplier_mode ('same' | 'once': the new supplier gets one try, then cancel and refund), summary_hour / summary_tz.
 * The buyer always keeps the price they paid when the part moves. Every step is written to sub_order_events.
 */
const DEFAULT_RULES = { waitHours: 24, remindEveryHours: 4, onRefuse: 'move', maxResends: 1, pickBy: 'price', maxPriceIncreasePct: 10, ifTooDear: 'cancel', newSupplierMode: 'same', refundMode: 'auto', notifyMode: 'daily', summaryHour: 9, summaryTz: 'Asia/Riyadh', onLonger: 'all', onShorter: 'new', shorterMinHours: 2, tellSupplierDeadline: true, ifNobody: 'cancel', pickWaitHours: 24 };      // patch-part-offers: ifNobody / pickWaitHours
const { refundPart } = require('../payment/refunds');

class NoAnswerError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

function rulesFromRow(r) {
  if (!r) return { ...DEFAULT_RULES };
  return { waitHours: Number(r.wait_hours ?? 24), maxResends: Number(r.max_resends), pickBy: r.pick_by, maxPriceIncreasePct: Number(r.max_price_increase_pct), ifTooDear: r.if_too_dear || 'cancel', refundMode: r.refund_mode || 'auto', notifyMode: r.notify_mode || 'daily', lastSummaryAt: r.last_summary_at || null, remindEveryHours: Number(r.remind_every_hours ?? 4), onRefuse: r.on_refuse || 'move', newSupplierMode: r.new_supplier_mode || 'same', summaryHour: Number(r.summary_hour ?? 9), summaryTz: r.summary_tz || 'Asia/Riyadh', onLonger: r.on_longer || 'all', onShorter: r.on_shorter || 'new', shorterMinHours: Number(r.shorter_min_hours ?? 2), tellSupplierDeadline: r.tell_supplier_deadline !== false, ifNobody: r.if_nobody || 'cancel', pickWaitHours: Number(r.pick_wait_hours ?? 24), updatedAt: r.updated_at };      // patch-part-offers
}
async function getRules(client = db) {
  const { rows } = await client.query('SELECT * FROM order_no_answer_rules WHERE id = 1');
  return rulesFromRow(rows[0]);
}
async function saveRules(input, adminId) {
  const r = { ...DEFAULT_RULES, ...(input || {}) };
  const wait = Number(r.waitHours); const resends = Number(r.maxResends); const pct = Number(r.maxPriceIncreasePct);
  if (!Number.isInteger(wait) || wait < 1 || wait > 72) throw new NoAnswerError('waitHours must be a whole number of hours from 1 to 72');
  if (!Number.isInteger(resends) || resends < 0 || resends > 3) throw new NoAnswerError('maxResends must be 0, 1, 2 or 3');
  if (!['price', 'stock'].includes(r.pickBy)) throw new NoAnswerError("pickBy must be 'price' or 'stock'");
  if (!Number.isFinite(pct) || pct < 1 || pct > 15) throw new NoAnswerError('maxPriceIncreasePct must be between 1 and 15');
  if (!['cancel', 'move_anyway'].includes(r.ifTooDear)) throw new NoAnswerError("ifTooDear must be 'cancel' or 'move_anyway'");
  if (!['auto', 'manual'].includes(r.refundMode)) throw new NoAnswerError("refundMode must be 'auto' or 'manual'");
  if (!['each', 'daily', 'failures'].includes(r.notifyMode)) throw new NoAnswerError("notifyMode must be 'each', 'daily' or 'failures'");
  const every = Number(r.remindEveryHours); const hour = Number(r.summaryHour);
  if (!Number.isInteger(every) || every < 1 || every > 12) throw new NoAnswerError('remindEveryHours must be a whole number from 1 to 12');
  if (!['move', 'ask'].includes(r.onRefuse)) throw new NoAnswerError("onRefuse must be 'move' or 'ask'");
  if (!['same', 'once'].includes(r.newSupplierMode)) throw new NoAnswerError("newSupplierMode must be 'same' or 'once'");
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new NoAnswerError('summaryHour must be 0 to 23');
  if (!['all', 'new'].includes(r.onLonger)) throw new NoAnswerError("onLonger must be 'all' or 'new'");
  if (!['all', 'new'].includes(r.onShorter)) throw new NoAnswerError("onShorter must be 'all' or 'new'");
  const minLeft = Number(r.shorterMinHours);
  if (!Number.isInteger(minLeft) || minLeft < 1 || minLeft > 12) throw new NoAnswerError('shorterMinHours must be a whole number from 1 to 12');
  const tellDeadline = r.tellSupplierDeadline !== false;
  const pickWait = Number(r.pickWaitHours);      // patch-part-offers: step 4 "If nobody has the part"
  if (!['cancel', 'ask'].includes(r.ifNobody)) throw new NoAnswerError("ifNobody must be 'cancel' or 'ask'");
  if (!Number.isInteger(pickWait) || pickWait < 1 || pickWait > 72) throw new NoAnswerError('pickWaitHours must be a whole number of hours from 1 to 72');
  let tz = typeof r.summaryTz === 'string' && r.summaryTz ? r.summaryTz : 'Asia/Riyadh';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Asia/Riyadh'; }
  const before = await getRules();
  const { rows } = await db.query(
    `INSERT INTO order_no_answer_rules (id, wait_hours, max_resends, pick_by, max_price_increase_pct, if_too_dear, refund_mode, notify_mode, remind_every_hours, on_refuse, new_supplier_mode, summary_hour, summary_tz, on_longer, on_shorter, shorter_min_hours, tell_supplier_deadline, if_nobody, pick_wait_hours, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, now(), $5)
     ON CONFLICT (id) DO UPDATE SET wait_hours = $1, max_resends = $2, pick_by = $3, max_price_increase_pct = $4, if_too_dear = $6, refund_mode = $7, notify_mode = $8,
       remind_every_hours = $9, on_refuse = $10, new_supplier_mode = $11, summary_hour = $12, summary_tz = $13,
       on_longer = $14, on_shorter = $15, shorter_min_hours = $16, tell_supplier_deadline = $17, if_nobody = $18, pick_wait_hours = $19, updated_at = now(), updated_by = $5
     RETURNING *`,
    [wait, resends, r.pickBy, pct, adminId || null, r.ifTooDear, r.refundMode, r.notifyMode, every, r.onRefuse, r.newSupplierMode, hour, tz, r.onLonger, r.onShorter, minLeft, tellDeadline, r.ifNobody, pickWait]
  );
  // A new answer time and the orders already waiting (Orders > Rules > step 1): longer -> they get the extra time too (or not, by the rule);
  // shorter -> they keep their deadline, or get less time but never less than shorterMinHours from now (never made overdue by the change).
  const diff = wait - before.waitHours;
  const waiting = "status = 'pending' AND accepted_at IS NULL AND escalated_at IS NULL AND refused_at IS NULL AND respond_by IS NOT NULL";
  let changed = [];
  if (diff > 0 && r.onLonger === 'all') {
    ({ rows: changed } = await db.query(
      `WITH c AS (SELECT id, respond_by AS old_by FROM supplier_sub_orders WHERE ${waiting})
       UPDATE supplier_sub_orders so SET respond_by = so.respond_by + make_interval(hours => $1) FROM c WHERE so.id = c.id
       RETURNING so.id, so.order_id, so.supplier_id, c.old_by, so.respond_by AS new_by`, [diff]));
  } else if (diff < 0 && r.onShorter === 'all') {
    ({ rows: changed } = await db.query(
      `WITH c AS (SELECT id, respond_by AS old_by FROM supplier_sub_orders WHERE ${waiting})
       UPDATE supplier_sub_orders so SET respond_by = GREATEST(so.respond_by - make_interval(hours => $1), LEAST(so.respond_by, now() + make_interval(hours => $2)))
       FROM c WHERE so.id = c.id AND so.respond_by <> GREATEST(so.respond_by - make_interval(hours => $1), LEAST(so.respond_by, now() + make_interval(hours => $2)))
       RETURNING so.id, so.order_id, so.supplier_id, c.old_by, so.respond_by AS new_by`, [-diff, minLeft]));
  }
  if (changed.length && tellDeadline) {
    for (const c of changed) {
      try { await notifySupplier(c.supplier_id, words.deadlineChanged(c.order_id, c.old_by, c.new_by), c.order_id); } catch (err) { console.error('[no-answer] deadline notice failed (non-fatal):', err.message); }
    }
  }
  const saved = rulesFromRow(rows[0]);
  saved.ordersChanged = changed.length;
  return saved;
}


// The orders waiting for their supplier's first answer right now (for the Rules page preview and its confirmation).
async function waitingOrders() {
  const { rows } = await db.query(
    `SELECT so.id, so.order_id, so.respond_by, so.resend_count, s.name AS supplier_name FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id
     WHERE so.status = 'pending' AND so.accepted_at IS NULL AND so.escalated_at IS NULL AND so.refused_at IS NULL AND so.respond_by IS NOT NULL ORDER BY so.respond_by ASC LIMIT 200`);
  return rows.map((r) => ({ subOrderId: r.id, orderId: r.order_id, supplierName: r.supplier_name, respondBy: r.respond_by, timesSent: (r.resend_count || 0) + 1 }));
}

async function recordEvent(client, { subOrderId, orderId, kind, detail = null, byAdmin = null }) {
  await client.query('INSERT INTO sub_order_events (sub_order_id, order_id, kind, detail, by_admin) VALUES ($1, $2, $3, $4, $5)', [subOrderId, orderId, kind, detail, byAdmin]);
}
async function historyFor(subOrderId) {
  const { rows: so } = await db.query('SELECT order_id FROM supplier_sub_orders WHERE id = $1', [subOrderId]);
  if (so.length === 0) throw new NoAnswerError('Sub-order not found', 404);
  const { rows } = await db.query('SELECT e.*, s.name AS supplier_name FROM sub_order_events e JOIN supplier_sub_orders so ON so.id = e.sub_order_id JOIN suppliers s ON s.id = so.supplier_id WHERE e.order_id = $1 ORDER BY e.created_at, e.id', [so[0].order_id]);
  return rows.map((r) => ({ at: r.created_at, kind: r.kind, detail: r.detail, byAdmin: r.by_admin, subOrderId: r.sub_order_id, supplierName: r.supplier_name }));
}

// ---- the words (English and Arabic, like the other order notifications)
const words = {
  buyerMoved: (orderId) => ({ title: 'We found another supplier for your part', body: `Order ${orderId}: the part will now come from another supplier, at the same price. Delivery may change by a day or two.`, titleAr: 'وجدنا مورّدًا آخر لقطعتك', bodyAr: `الطلب ${orderId}: ستصلك القطعة من مورّد آخر وبنفس السعر. قد يتغيّر موعد التوصيل يومًا أو يومين.` }),
  oldSupplierMoved: (orderId) => ({ title: `Order ${orderId} was given to another supplier`, body: `You did not accept or refuse order ${orderId} in time, so it was given to another supplier.`, titleAr: `تم إسناد الطلب ${orderId} إلى مورّد آخر`, bodyAr: `لم تقبل الطلب ${orderId} ولم ترفضه في الوقت المحدد، لذلك أُسند إلى مورّد آخر.` }),
  newSupplier: (orderId, h) => ({ title: `A new order for you: ${orderId}`, body: `Leap assigned order ${orderId} to you. Please accept or refuse it within ${h} hour${h === 1 ? '' : 's'}.`, titleAr: `طلب جديد لك: ${orderId}`, bodyAr: `أسند ليب الطلب ${orderId} إليك. يرجى قبوله أو رفضه خلال ${h} ساعة.` }),
  resent: (orderId, n, h) => ({ title: `Please answer order ${orderId} (${n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`} time)`, body: `Order ${orderId} was sent to you again. Accept or refuse it within ${h} hour${h === 1 ? '' : 's'}.`, titleAr: `يرجى الرد على الطلب ${orderId} (المرة ${n})`, bodyAr: `أُرسل إليك الطلب ${orderId} مرة أخرى. اقبله أو ارفضه خلال ${h} ساعة.` }),
  oldSupplierCancelled: (orderId) => ({ title: `Order ${orderId} was cancelled`, body: `You did not accept or refuse order ${orderId} in time and no other supplier could take it, so it was cancelled.`, titleAr: `تم إلغاء الطلب ${orderId}`, bodyAr: `لم تقبل الطلب ${orderId} ولم ترفضه في الوقت المحدد ولم يتمكن مورّد آخر من توفيره، لذلك أُلغي.` }),
  buyerCancelled: (orderId, items, amount) => ({ title: 'A part of your order was cancelled', body: `Order ${orderId}: no supplier could supply ${items}. We are refunding $${amount}; we will tell you when it has been issued.`, titleAr: 'تم إلغاء قطعة من طلبك', bodyAr: `الطلب ${orderId}: لم يتمكن أي مورّد من توفير ${items}. سنعيد إليك ${amount}$، وسنبلغك عند إتمام الاسترداد.` }),
  buyerCancelledRefunded: (orderId, items, amount) => ({ title: 'A part of your order was cancelled and refunded', body: `Order ${orderId}: no supplier could supply ${items}, so it was cancelled and $${amount} was refunded to your payment method. It may take a few days to appear.`, titleAr: 'أُلغيت قطعة من طلبك واستُرد مبلغها', bodyAr: `الطلب ${orderId}: لم يتمكن أي مورّد من توفير ${items}، فأُلغيت وأُعيد ${amount}$ إلى وسيلة الدفع. قد يستغرق ظهوره بضعة أيام.` }),
  buyerCancelledNotCharged: (orderId, items) => ({ title: 'A part of your order was cancelled', body: `Order ${orderId}: no supplier could supply ${items}, so it was cancelled. You will not be charged for it.`, titleAr: 'أُلغيت قطعة من طلبك', bodyAr: `الطلب ${orderId}: لم يتمكن أي مورّد من توفير ${items}، فأُلغيت. لن يتم تحصيل ثمنها منك.` }),
  buyerRefunded: (orderId, amount, reference) => ({ title: 'Your refund has been issued', body: `Order ${orderId}: your refund of $${amount} has been issued${reference ? ` (reference: ${reference})` : ''}. It may take a few days to appear with your payment provider.`, titleAr: 'تم إصدار المبلغ المسترد', bodyAr: `الطلب ${orderId}: تم إصدار استرداد ${amount}$${reference ? ` (المرجع: ${reference})` : ''}. قد يستغرق ظهوره بضعة أيام لدى مزوّد الدفع.` }),
  deadlineChanged: (orderId, oldBy, newBy) => {
    const f = (d, loc) => new Date(d).toLocaleString(loc, { timeZone: 'Asia/Shanghai', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return { title: `The time to answer order ${orderId} changed`, body: `Please accept or refuse order ${orderId} by ${f(newBy, 'en-GB')} China time (was ${f(oldBy, 'en-GB')}).\n订单 ${orderId} 的答复时间已更改：请在北京时间 ${f(newBy, 'zh-CN')} 前接受或拒绝（原为 ${f(oldBy, 'zh-CN')}）。`,
      titleAr: `تغيّر وقت الرد على الطلب ${orderId}`, bodyAr: `يرجى قبول الطلب ${orderId} أو رفضه قبل ${f(newBy, 'ar')} بتوقيت الصين (كان ${f(oldBy, 'ar')}).` };
  },
  adminRefundFailed: (orderId, amount, error) => ({ title: `Refund failed for order ${orderId}`, body: `The automatic refund of $${amount} did not work (${error}). Refund it by hand, then mark it refunded in Orders > Refused.`, titleAr: `فشل الاسترداد للطلب ${orderId}`, bodyAr: `لم ينجح الاسترداد التلقائي لمبلغ ${amount}$. أعده يدويًا ثم علّمه كمسترد في الطلبات > المرفوضة.` }),
  adminRefundDone: (orderId, amount) => ({ title: `Order ${orderId}: part cancelled and refunded automatically`, body: `No supplier could take a part of order ${orderId}. It was cancelled and $${amount} refunded automatically.`, titleAr: `الطلب ${orderId}: أُلغيت قطعة واستُردّ مبلغها تلقائيًا`, bodyAr: `لم يتمكن أي مورّد من توفير قطعة من الطلب ${orderId}، فأُلغيت واستُرد ${amount}$ تلقائيًا.` }),
  adminSummary: (c) => ({ title: 'Unanswered orders: the last 24 hours', body: `Done automatically: ${c.resent} sent again, ${c.moved} moved to another supplier, ${c.cancelled} cancelled (${c.refunded} refunded). ${c.failed ? `${c.failed} need you: see Orders > Refused.` : 'Nothing needs you.'}`, titleAr: 'الطلبات بلا رد: آخر 24 ساعة', bodyAr: `تم تلقائيًا: ${c.resent} أُعيد إرسالها، ${c.moved} نُقلت إلى مورّد آخر، ${c.cancelled} أُلغيت (${c.refunded} استُردت). ${c.failed ? `${c.failed} تحتاج إليك: انظر الطلبات > المرفوضة.` : 'لا شيء يحتاج إليك.'}` }),
  adminRefund: (orderId, amount) => ({ title: `Refund needed for order ${orderId}`, body: `No supplier could take a part of order ${orderId}, so it was cancelled. Refund $${amount} to the buyer, then mark it refunded in Orders > Refused.`, titleAr: `استرداد مطلوب للطلب ${orderId}`, bodyAr: `لم يتمكن أي مورّد من توفير قطعة من الطلب ${orderId} فأُلغيت. أعد ${amount}$ إلى المشتري ثم علّمها كمستردة في الطلبات > المرفوضة.` }),
  adminAsked: (orderId, supplierName, why) => ({ title: `No answer from ${supplierName} for order ${orderId}`, body: `${why} It has NOT been cancelled. Open Orders > Refused to send it again or give it to another supplier.`, titleAr: `لا رد من ${supplierName} على الطلب ${orderId}`, bodyAr: 'لم يتم إلغاؤه. افتح الطلبات > المرفوضة / بلا رد لإرساله مرة أخرى أو إسناده إلى مورّد آخر.' }),
  adminMovedRefused: (orderId, to) => ({ title: `Order ${orderId} moved automatically`, body: `The supplier refused order ${orderId}, so it was given to ${to} (same OEM number).`, titleAr: `نُقل الطلب ${orderId} تلقائيًا`, bodyAr: `رفض المورّد الطلب ${orderId}، فأُسند إلى ${to} (نفس رقم القطعة).` }),
  adminMoved: (orderId, from, to) => ({ title: `Order ${orderId} moved automatically`, body: `${from} did not answer in time, so the order was given to ${to} (same OEM number).`, titleAr: `نُقل الطلب ${orderId} تلقائيًا`, bodyAr: `لم يرد ${from} في الوقت المحدد، فأُسند الطلب إلى ${to} (نفس رقم القطعة).` }),
};
async function notifySupplier(supplierId, msg, orderId, client = db) {
  const { rows } = await client.query("SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier'", [supplierId]);
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', ...msg, linkType: 'order', linkId: orderId }, client);
}
// What the admin hears, by the rule "Tell me": 'each' = every step; 'daily' = only failures now (the rest in the daily summary); 'failures' = only failures.
async function tellAdmins(kind, msg, orderId) {
  const { notifyMode } = await getRules();
  if (kind === 'failure' || notifyMode === 'each') await notifyAdmins(msg, orderId);
}
async function notifyAdmins(msg, orderId, client = db) {
  const { rows } = await client.query("SELECT id FROM users WHERE role = 'admin'");
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', ...msg, linkType: 'order', linkId: orderId }, client);
}

// ---- choosing the new supplier
// Every other supplier that can take the WHOLE part of the order: each item has a live part with the same OEM number and enough stock.
// Sorted by the rule (lowest total supplier price, or most stock); each with whether its price stays inside the allowed increase.
async function candidatesFor(subOrderId, rules, client = db) {
  const { rows: so } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1', [subOrderId]);
  if (so.length === 0) throw new NoAnswerError('Sub-order not found', 404);
  const { rows: lines } = await client.query('SELECT oli.*, p.oem_number FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1 ORDER BY oli.id', [subOrderId]);
  if (lines.length === 0 || lines.some((l) => !l.oem_number || String(l.oem_number).trim() === '')) return [];
  const fromCountry = await countryOfSupplier(so[0].supplier_id, client);      // patch-part-offers
  const bySupplier = new Map();
  for (const line of lines) {
    let lineOld = line.supplier_unit_price_cny == null ? null : Number(line.supplier_unit_price_cny);      // what the first supplier asked, in yuan too
    if (lineOld != null && line.supplier_currency && line.supplier_currency !== 'CNY') {
      try { lineOld = await toCny(lineOld, line.supplier_currency); } catch (err) { if (err instanceof MissingRateError) lineOld = null; else throw err; }
    }
    const { rows } = await client.query(
      `SELECT p.*, s.name AS supplier_name, s.country AS supplier_country FROM products p JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.oem_number = $1 AND p.supplier_id <> $2 AND p.status = 'active' AND p.stock_quantity >= $3
         AND p.supplier_id NOT IN (SELECT x.supplier_id FROM supplier_sub_orders x WHERE x.order_id = $4 AND (x.no_answer_closed_at IS NOT NULL OR x.refused_at IS NOT NULL))`,      // never back to a supplier that already left or refused this order
      [line.oem_number, so[0].supplier_id, line.quantity, so[0].order_id]
    );
    for (const p of rows) {
      if (!sameCountry(p.supplier_country, fromCountry)) continue;      // patch-part-offers: only a supplier in the same country as the first one
      let cost = supplierUnitPriceCny(p);      // in the supplier's own currency…
      if (cost != null && p.currency_code !== 'CNY') {      // …turned into yuan so a SAR, TRY and CNY supplier can be compared (patch-lang-currency-fixes)
        try { cost = await toCny(cost, p.currency_code); } catch (err) { if (err instanceof MissingRateError) continue; throw err; }      // no rate: not offered, never guessed
      }
      const entry = bySupplier.get(p.supplier_id) || { supplierId: p.supplier_id, supplierName: p.supplier_name, picks: new Map() };
      const prev = entry.picks.get(line.product_id);
      // for one item, the supplier's cheapest live part with that number
      if (!prev || (cost ?? Infinity) < (prev.cost ?? Infinity)) entry.picks.set(line.product_id, { productId: line.product_id, alternativeProductId: p.id, name: p.name, cost, stock: p.stock_quantity, quantity: line.quantity, oldCost: lineOld });
      bySupplier.set(p.supplier_id, entry);
    }
  }
  const out = [];
  for (const e of bySupplier.values()) {
    if (e.picks.size !== lines.length) continue;      // this supplier cannot take every item
    const picks = [...e.picks.values()];
    const total = picks.every((x) => x.cost != null) ? picks.reduce((s, x) => s + x.cost * x.quantity, 0) : null;
    const oldTotal = picks.every((x) => x.oldCost != null) ? picks.reduce((s, x) => s + x.oldCost * x.quantity, 0) : null;
    const increasePct = total != null && oldTotal ? ((total - oldTotal) / oldTotal) * 100 : null;
    const withinPrice = increasePct == null ? true : increasePct <= rules.maxPriceIncreasePct + 1e-9;
    out.push({ supplierId: e.supplierId, supplierName: e.supplierName, totalCny: total == null ? null : Number(total.toFixed(2)), oldTotalCny: oldTotal == null ? null : Number(oldTotal.toFixed(2)), increasePct: increasePct == null ? null : Number(increasePct.toFixed(1)), withinPrice, minStock: Math.min(...picks.map((x) => x.stock)), items: picks.map((x) => ({ productId: x.productId, alternativeProductId: x.alternativeProductId, name: x.name, stock: x.stock, costCny: x.cost })) });
  }
  out.sort((a, b) => (rules.pickBy === 'stock' ? b.minStock - a.minStock || (a.totalCny ?? Infinity) - (b.totalCny ?? Infinity) : (a.totalCny ?? Infinity) - (b.totalCny ?? Infinity) || b.minStock - a.minStock));
  return out;
}

// ---- the two actions (each inside the caller's transaction)
// Send it again to the SAME supplier: 24 more hours, reminders start again, it leaves "needs attention".
async function resendSubOrder(client, { subOrderId, byAdmin = null }) {
  const { waitHours } = await getRules(client);
  const { rows } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [subOrderId]);
  if (rows.length === 0) throw new NoAnswerError('Sub-order not found', 404);
  const so = rows[0];
  if (so.status !== 'pending' || so.accepted_at) throw new NoAnswerError('Only an order the supplier has not answered can be sent again.', 409);
  if (so.awaiting_hub) throw new NoAnswerError('Assign the inspection hub first: the order is sent to the supplier when its hub is assigned.', 409);      // patch-hub-first
  const { rows: hub } = await client.query('SELECT 1 FROM hub_shipments WHERE sub_order_id = $1', [subOrderId]);
  if (hub.length) throw new NoAnswerError('This order is already on its way to the hub.', 409);
  const { rows: updated } = await client.query(
    `UPDATE supplier_sub_orders SET respond_by = now() + make_interval(hours => $2), reminders_sent = 0, last_reminder_at = NULL, escalated_at = NULL,
       resend_count = resend_count + 1, refusal_handled_at = NULL, refusal_handled_by = NULL, refusal_handled_note = NULL WHERE id = $1 RETURNING *`,
    [subOrderId, waitHours]
  );
  const n = updated[0].resend_count + 1;      // the 2nd time it is sent, the 3rd...
  await recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'resent', detail: `sent again (${n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`} time), ${waitHours} hours to answer`, byAdmin });
  return { subOrder: updated[0], timesSent: n, waitHours };
}

// Give it to ANOTHER supplier: the old part is closed ("no answer", its units go back on the shelf), a new part is made for the new supplier
// at the buyer's same price, the new supplier has 24 hours. mapping: [{ productId, alternativeProductId }] for every item, all from ONE supplier.
async function moveSubOrder(client, { subOrderId, mapping, byAdmin = null, automatic = false }) {
  const { rows } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [subOrderId]);
  if (rows.length === 0) throw new NoAnswerError('Sub-order not found', 404);
  const old = rows[0];
  if (old.status !== 'pending' || old.accepted_at) throw new NoAnswerError('Only an order the supplier has not answered can be moved here.', 409);
  const { rows: hub } = await client.query('SELECT 1 FROM hub_shipments WHERE sub_order_id = $1', [subOrderId]);
  if (hub.length) throw new NoAnswerError('This order is already on its way to the hub.', 409);
  const { rows: lines } = await client.query('SELECT * FROM order_line_items WHERE sub_order_id = $1 ORDER BY id', [subOrderId]);
  if (!Array.isArray(mapping) || mapping.length !== lines.length) throw new NoAnswerError('Choose another supplier for every item of the order.');
  const picks = []; let newSupplier = null;
  for (const line of lines) {
    const m = mapping.find((x) => x && x.productId === line.product_id);
    if (!m || !m.alternativeProductId) throw new NoAnswerError('Choose another supplier for every item of the order.');
    const { rows: orig } = await client.query('SELECT oem_number FROM products WHERE id = $1', [line.product_id]);
    const { rows: alt } = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [m.alternativeProductId]);
    if (alt.length === 0 || alt[0].status !== 'active') throw new NoAnswerError('That part is not available.');
    if (alt[0].supplier_id === old.supplier_id) throw new NoAnswerError('The new part must come from a different supplier.');
    await assertSameCountry(client, old.supplier_id, alt[0].supplier_id, NoAnswerError);      // patch-part-offers
    if (!orig[0].oem_number || alt[0].oem_number !== orig[0].oem_number) throw new NoAnswerError('The new part must have the same OEM number.');
    if (alt[0].stock_quantity < line.quantity) throw new NoAnswerError(`Not enough stock of ${alt[0].name}.`, 409);
    if (newSupplier && newSupplier !== alt[0].supplier_id) throw new NoAnswerError('Choose parts from ONE supplier (one new order).');
    newSupplier = alt[0].supplier_id; picks.push({ line, alt: alt[0] });
  }
  const { newSupplierMode } = await getRules(client);
  const { rows: created } = await client.query("INSERT INTO supplier_sub_orders (order_id, supplier_id, status, hub_id, final_try) VALUES ($1, $2, 'pending', $3, $4) RETURNING id", [old.order_id, newSupplier, old.hub_id, newSupplierMode === 'once']);
  for (const { line, alt } of picks) {
    await client.query('INSERT INTO order_line_items (sub_order_id, product_id, quantity, unit_price, supplier_unit_price_cny, fast_delivery, fast_extra_usd, delivery_rule_id, ship_method, ship_method_zh) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [created[0].id, alt.id, line.quantity, line.unit_price, supplierUnitPriceCny(alt), line.fast_delivery === true, line.fast_extra_usd ?? null, line.delivery_rule_id ?? null, line.ship_method ?? null, line.ship_method_zh ?? null]);      // patch-fast-delivery: the part keeps its delivery method when it moves
    await client.query('UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2', [line.quantity, alt.id]);
    await client.query('UPDATE products SET stock_quantity = stock_quantity + $1 WHERE id = $2', [line.quantity, line.product_id]);      // the first supplier never confirmed: its units go back on the shelf
  }
  await client.query(
    `UPDATE supplier_sub_orders SET status = 'cancelled', no_answer_closed_at = now(), reassigned_to_sub_order_id = $2, refusal_handled_at = now(), refusal_handled_by = $3,
       refusal_handled_note = COALESCE(refusal_handled_note, $4) WHERE id = $1`,
    [subOrderId, created[0].id, byAdmin || 'automatic', automatic ? 'Moved automatically: no answer in 24 hours' : null]
  );
  const { rows: names } = await client.query('SELECT id, name FROM suppliers WHERE id = ANY($1)', [[old.supplier_id, newSupplier]]);
  const nameOf = (id) => names.find((x) => x.id === id)?.name || id;
  await recordEvent(client, { subOrderId, orderId: old.order_id, kind: automatic ? 'moved_auto' : 'moved_admin', detail: `given to ${nameOf(newSupplier)} (same OEM number)`, byAdmin });
  await recordEvent(client, { subOrderId: created[0].id, orderId: old.order_id, kind: 'sent', detail: `sent to ${nameOf(newSupplier)}, ${(await getRules(client)).waitHours} hours to answer`, byAdmin });
  const { rows: orderRows } = await client.query('SELECT id, buyer_id FROM orders WHERE id = $1', [old.order_id]);
  return { newSubOrderId: created[0].id, newSupplierId: newSupplier, oldSupplierId: old.supplier_id, fromName: nameOf(old.supplier_id), toName: nameOf(newSupplier), order: orderRows[0], waitHours: (await getRules(client)).waitHours };
}

// Nobody can take it: the part is cancelled, its units go back on the first supplier's shelf, and a refund of what the buyer paid for it is
// recorded (done by hand in Stripe / PayPal, then marked refunded in Orders > Refused). The whole order is cancelled when every part is.
async function cancelForRefund(client, { subOrderId, byAdmin = null }) {
  const { rows } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [subOrderId]);
  if (rows.length === 0) throw new NoAnswerError('Sub-order not found', 404);
  const so = rows[0];
  if (so.status !== 'pending' || so.accepted_at) throw new NoAnswerError('Only an order the supplier has not answered can be cancelled here.', 409);
  const { rows: lines } = await client.query('SELECT oli.*, p.name FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1', [subOrderId]);
  const amount = Number(lines.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0).toFixed(2));
  for (const l of lines) await client.query('UPDATE products SET stock_quantity = stock_quantity + $1 WHERE id = $2', [l.quantity, l.product_id]);
  await client.query("UPDATE supplier_sub_orders SET status = 'cancelled', no_answer_closed_at = now(), refund_needed_amount = $2, refund_status = 'pending' WHERE id = $1", [subOrderId, amount]);
  const { rows: siblings } = await client.query('SELECT status FROM supplier_sub_orders WHERE order_id = $1', [so.order_id]);
  if (siblings.every((x) => x.status === 'cancelled')) await client.query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [so.order_id]);
  await recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'cancelled_refund', detail: `no supplier could take it: cancelled, refund $${amount.toFixed(2)} needed`, byAdmin });
  const { rows: orderRows } = await client.query('SELECT id, buyer_id FROM orders WHERE id = $1', [so.order_id]);
  return { order: orderRows[0], supplierId: so.supplier_id, amount, items: lines.map((l) => l.name).join(', '), subOrderId };
}
async function announceCancel(result, { tellBuyer = true } = {}) {
  try {
    const amount = result.amount.toFixed(2);
    if (tellBuyer && result.order.buyer_id) await createNotification({ userId: result.order.buyer_id, type: 'order_status', ...words.buyerCancelled(result.order.id, result.items, amount), linkType: 'order', linkId: result.order.id });
    await notifySupplier(result.supplierId, words.oldSupplierCancelled(result.order.id), result.order.id);
  } catch (err) { console.error('[no-answer] cancel notifications failed (non-fatal):', err.message); }
}

// After the cancel: refund by itself (rule 5 = auto) through the provider the buyer paid with. Done -> the row closes as "done automatically" and
// the buyer is told; failed (or rule 5 = by hand) -> the row stays in "Needs you" with the reason, and the admin is told.
async function refundAfterCancel(result) {
  const { refundMode } = await getRules();
  const amount = result.amount.toFixed(2);
  if (refundMode !== 'auto') {
    try { if (result.order.buyer_id) await createNotification({ userId: result.order.buyer_id, type: 'order_status', ...words.buyerCancelled(result.order.id, result.items, amount), linkType: 'order', linkId: result.order.id }); } catch (err) { console.error('[no-answer] buyer notice failed (non-fatal):', err.message); }
    await tellAdmins('failure', words.adminRefund(result.order.id, amount), result.order.id); return { refunded: false };
  }
  const r = await refundPart({ orderId: result.order.id, amountUsd: result.amount, key: `sub:${result.subOrderId}` });      // patch-race-fixes
  if (r.busy) return { refunded: false, busy: true };
  if (r.ok) {
    await db.query(
      `UPDATE supplier_sub_orders SET refund_status = 'auto_done', refund_issued_at = now(), refund_reference = $2, refund_provider = $3, refund_error = NULL,
         refusal_handled_at = now(), refusal_handled_by = 'automatic', refusal_handled_note = $4 WHERE id = $1`,
      [result.subOrderId, r.reference, r.provider, `Refunded automatically (${r.note})`]
    );
    await recordEvent(db, { subOrderId: result.subOrderId, orderId: result.order.id, kind: 'refunded', detail: `refunded automatically: ${r.note} (${r.reference})` });
    const msg = r.reference === 'no-payment-taken' ? words.buyerCancelledNotCharged(result.order.id, result.items) : words.buyerCancelledRefunded(result.order.id, result.items, amount);
    try { if (result.order.buyer_id) await createNotification({ userId: result.order.buyer_id, type: 'order_status', ...msg, linkType: 'order', linkId: result.order.id }); } catch (err) { console.error('[no-answer] buyer refund notice failed (non-fatal):', err.message); }
    await tellAdmins('info', words.adminRefundDone(result.order.id, amount), result.order.id);
    return { refunded: true };
  }
  await db.query("UPDATE supplier_sub_orders SET refund_status = 'failed', refund_error = $2, refund_provider = $3 WHERE id = $1", [result.subOrderId, String(r.error).slice(0, 300), r.provider || null]);
  await recordEvent(db, { subOrderId: result.subOrderId, orderId: result.order.id, kind: 'refund_failed', detail: r.error });
  try { if (result.order.buyer_id) await createNotification({ userId: result.order.buyer_id, type: 'order_status', ...words.buyerCancelled(result.order.id, result.items, amount), linkType: 'order', linkId: result.order.id }); } catch (err) { console.error('[no-answer] buyer notice failed (non-fatal):', err.message); }
  await tellAdmins('failure', words.adminRefundFailed(result.order.id, amount, r.error), result.order.id);
  return { refunded: false };
}

// The admin refunded the buyer by hand: record it (with the payment provider's reference), close the row and tell the buyer.
async function markRefunded(client, { subOrderId, reference, byAdmin }) {
  const ref = typeof reference === 'string' ? reference.trim().slice(0, 120) : '';
  if (ref.length < 3) throw new NoAnswerError('Enter the payment reference of the refund (from Stripe or PayPal).');
  const { rows } = await client.query(
    `UPDATE supplier_sub_orders SET refund_status = 'manual_done', refund_issued_at = now(), refund_reference = $2, refusal_handled_at = now(), refusal_handled_by = $3, refusal_handled_note = $4
     WHERE id = $1 AND refund_needed_amount IS NOT NULL AND refund_issued_at IS NULL RETURNING *`,
    [subOrderId, ref, byAdmin, `Refunded (${ref})`]
  );
  if (rows.length === 0) throw new NoAnswerError('There is no refund waiting for this order.', 409);
  await recordEvent(client, { subOrderId, orderId: rows[0].order_id, kind: 'refunded', detail: `refund $${Number(rows[0].refund_needed_amount).toFixed(2)} issued (${ref})`, byAdmin });
  const { rows: orderRows } = await client.query('SELECT id, buyer_id FROM orders WHERE id = $1', [rows[0].order_id]);
  return { order: orderRows[0], amount: Number(rows[0].refund_needed_amount), reference: ref };
}
async function announceRefunded(result) {
  try { if (result.order.buyer_id) await createNotification({ userId: result.order.buyer_id, type: 'order_status', ...words.buyerRefunded(result.order.id, result.amount.toFixed(2), result.reference), linkType: 'order', linkId: result.order.id }); }
  catch (err) { console.error('[no-answer] refund notification failed (non-fatal):', err.message); }
}

async function announceMove(result, automatic) {
  try {
    if (result.order.buyer_id) await createNotification({ userId: result.order.buyer_id, type: 'order_status', ...words.buyerMoved(result.order.id), linkType: 'order', linkId: result.order.id });
    await notifySupplier(result.oldSupplierId, words.oldSupplierMoved(result.order.id), result.order.id);
    await notifySupplier(result.newSupplierId, words.newSupplier(result.order.id, result.waitHours || 24), result.order.id);
    if (automatic) await tellAdmins('info', words.adminMoved(result.order.id, result.fromName, result.toName), result.order.id);
  } catch (err) { console.error('[no-answer] move notifications failed (non-fatal):', err.message); }
}
async function announceResend(subOrder, timesSent, waitHours = 24) {
  try { await notifySupplier(subOrder.supplier_id, words.resent(subOrder.order_id, timesSent, waitHours), subOrder.order_id); }
  catch (err) { console.error('[no-answer] resend notification failed (non-fatal):', err.message); }
}

async function inTransaction(fn) {
  const client = await db.getPool().connect();
  try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r; }
  catch (err) { await client.query('ROLLBACK'); throw err; }
  finally { client.release(); }
}

// The wait is over and nobody answered: follow the rules in their order. Returns 'resent' | 'moved' | 'cancelled' | { asked: why }.
async function applyRules(row, rules) {
  if (row.final_try) {      // a new supplier under "one try only": no second chance, no further move
    const result = await inTransaction((c) => cancelForRefund(c, { subOrderId: row.id }));
    await announceCancel(result, { tellBuyer: false });
    await refundAfterCancel(result);
    return 'cancelled';
  }
  if (row.resend_count < rules.maxResends) {
    const r = await inTransaction((c) => resendSubOrder(c, { subOrderId: row.id }));
    await announceResend(r.subOrder, r.timesSent, r.waitHours);
    return 'resent';
  }
  const list = await candidatesFor(row.id, rules);
  const best = list.find((x) => x.withinPrice);
  if (best) {
    const result = await inTransaction((c) => moveSubOrder(c, { subOrderId: row.id, mapping: best.items, automatic: true }));
    await announceMove(result, true);
    return 'moved';
  }
  if (list.length && rules.ifTooDear === 'move_anyway') {
    const cheapest = [...list].sort((x, y) => (x.totalCny ?? Infinity) - (y.totalCny ?? Infinity))[0];
    const result = await inTransaction((c) => moveSubOrder(c, { subOrderId: row.id, mapping: cheapest.items, automatic: true }));
    await announceMove(result, true);
    return 'moved';
  }
  if (rules.ifNobody === 'ask') {      // patch-part-offers: step 4 "If nobody has the part" = "Ask me": Leap offers it to a supplier who doesn't list it
    await require('./offers').askToPick(row.id, row.order_id, rules);
    return 'asked_pick';
  }
  const result = await inTransaction((c) => cancelForRefund(c, { subOrderId: row.id }));
  await announceCancel(result, { tellBuyer: false });      // the buyer hears once, after the refund (refunded / not charged / refund on its way)
  await refundAfterCancel(result);
  return 'cancelled';
}

// A supplier REFUSED a new part (Orders > Rules > step 2 "Refuses: move to another supplier"). The part is already cancelled by the refusal.
// 'ask' -> as before (buyer told the part is unavailable, admin told). 'move' -> step 4 by itself: another supplier with the same OEM number
// within the price limit (or the cheapest, by the rule), else cancel and refund. Never throws (the refusal itself is already saved).
async function afterRefusal(result, announceRefusal, reassignRefused, announceReassignment) {
  try {
    const rules = await getRules();
    if (rules.onRefuse !== 'move') return announceRefusal(result);
    const subOrderId = result.subOrder.id; const orderId = result.order.id;
    await recordEvent(db, { subOrderId, orderId, kind: 'refused', detail: `refused: ${result.reason}` });
    const list = await candidatesFor(subOrderId, rules);
    let best = list.find((x) => x.withinPrice);
    if (!best && list.length && rules.ifTooDear === 'move_anyway') best = [...list].sort((x, y) => (x.totalCny ?? Infinity) - (y.totalCny ?? Infinity))[0];
    if (best) {
      const moved = await inTransaction(async (c) => {
        const r = await reassignRefused(c, { subOrderId, adminId: 'automatic', mapping: best.items.map((i) => ({ productId: i.productId, alternativeProductId: i.alternativeProductId })) });
        if (rules.newSupplierMode === 'once') await c.query('UPDATE supplier_sub_orders SET final_try = true WHERE id = $1', [r.newSubOrderId]);
        await recordEvent(c, { subOrderId, orderId, kind: 'moved_auto', detail: `given to ${best.supplierName} (same OEM number)` });
        await recordEvent(c, { subOrderId: r.newSubOrderId, orderId, kind: 'sent', detail: `sent to ${best.supplierName}, ${rules.waitHours} hours to answer` });
        return r;
      });
      await announceReassignment(moved);
      await tellAdmins('info', words.adminMovedRefused(orderId, best.supplierName), orderId);
      return 'moved';
    }
    if (rules.ifNobody === 'ask') {      // patch-part-offers: "Ask me": Leap has pick_wait_hours to offer it to a supplier who doesn't list it
      await require('./offers').askToPick(subOrderId, orderId, rules);
      return 'asked';
    }
    // nobody (or all too dear with "cancel"): the refused part is refunded
    const { rows: lines } = await db.query('SELECT oli.quantity, oli.unit_price, p.name FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1', [subOrderId]);
    const amount = Number(lines.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0).toFixed(2));
    await db.query("UPDATE supplier_sub_orders SET refund_needed_amount = $2, refund_status = 'pending' WHERE id = $1", [subOrderId, amount]);
    await recordEvent(db, { subOrderId, orderId, kind: 'cancelled_refund', detail: `refused and no other supplier could take it: refund $${amount.toFixed(2)} needed` });
    await refundAfterCancel({ order: result.order, supplierId: result.subOrder.supplier_id, amount, items: lines.map((l) => l.name).join(', '), subOrderId });
    return 'cancelled';
  } catch (err) {
    console.error('[no-answer] automatic step after a refusal failed, telling the admin:', err.message);
    try { await announceRefusal(result); } catch (e) { /* non-fatal */ }
    return 'asked';
  }
}

// Once a day (rule 6 = daily): one summary of what was done automatically in the last 24 hours. Safe to call often.
async function sendDailySummary(now = new Date()) {
  const rules = await getRules();
  if (rules.notifyMode !== 'daily') return false;
  const last = rules.lastSummaryAt ? new Date(rules.lastSummaryAt) : null;
  const localHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: rules.summaryTz || 'Asia/Riyadh', hour: '2-digit', hour12: false }).format(now)) % 24;
  if (localHour !== rules.summaryHour) return false;      // sent at the hour chosen in Orders > Rules (the admin's time)
  if (last && now - last < 20 * 3600 * 1000) return false;      // once a day
  const since = last || new Date(now - 24 * 3600 * 1000);
  const { rows } = await db.query('SELECT kind, count(*)::int AS n FROM sub_order_events WHERE created_at > $1 GROUP BY kind', [since]);
  const n = (k) => rows.find((x) => x.kind === k)?.n || 0;
  const c = { resent: n('resent'), moved: n('moved_auto'), cancelled: n('cancelled_refund'), refunded: n('refunded'), failed: n('refund_failed') + n('asked_admin') };
  await db.query('UPDATE order_no_answer_rules SET last_summary_at = $1 WHERE id = 1', [now]);
  if (c.resent + c.moved + c.cancelled + c.failed === 0) return false;
  await notifyAdmins(words.adminSummary(c), null);
  return true;
}

module.exports = { waitingOrders, DEFAULT_RULES, NoAnswerError, getRules, saveRules, recordEvent, historyFor, candidatesFor, resendSubOrder, moveSubOrder, cancelForRefund, refundAfterCancel, markRefunded, announceMove, announceResend, announceCancel, announceRefunded, applyRules, afterRefusal, sendDailySummary, inTransaction, words, notifyAdmins, tellAdmins };
