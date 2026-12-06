const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');
const noAnswer = require('./noAnswer');
const { ResponseError, reassignRefused, announceReassignment, notifySupplierUsers, REASON_TEXT } = require('./helpers');

/**
 * patch-refusal-requests: Leap's decision on a supplier's refusal (mockup "Refused orders: requests, decisions and refunds").
 *  A REQUEST (price changed / can't ship in time / other) leaves the part waiting ('waiting', or 'staff' while a staff member has it):
 *    confirm   price: the new price (at most 10% above the old one) goes on the product and on this order (the buyer pays nothing more);
 *              days: the order is accepted with the supplier's days to ship (the buyer is told it comes later); other: accepted with Leap's note.
 *    refuse    the request is turned down: back to the supplier on the original terms with the answer time again; a second refusal cannot ask.
 *    move      to another supplier with the same OEM number (the same choice as for a refused order).
 *    staff     to a Leap staff member, with what to do; it stays open (they decide later with one of the other choices).
 *    cancel    the part is cancelled and its amount goes to the Refunds list (sent to the payment provider with the daily list).
 *  A REFUSED part (out of stock, discontinued, a second refusal: already cancelled) can go to staff or be cancelled and refunded here too
 *  (moving it is the existing "Reassign").
 */
const MAX_INCREASE = 0.10;
const REQUEST_OPEN = ['waiting', 'staff'];
const money = (n) => Number(Number(n).toFixed(2));

const words = {
  supplierConfirmedPrice: (orderId, list) => ({ title: `New price confirmed: ${orderId}`, body: `Leap confirmed your new price (${list}). The order is accepted: please prepare and ship it.`, titleAr: `تم تأكيد السعر الجديد: ${orderId}`, bodyAr: `أكد ليب سعرك الجديد. تم قبول الطلب: يرجى تجهيزه وشحنه.` }),
  supplierConfirmedDays: (orderId, days) => ({ title: `${days} days confirmed: ${orderId}`, body: `Leap confirmed that you ship order ${orderId} within ${days} days. The order is accepted.`, titleAr: `تم تأكيد ${days} أيام: ${orderId}`, bodyAr: `أكد ليب أن تشحن الطلب ${orderId} خلال ${days} أيام. تم قبول الطلب.` }),
  supplierConfirmed: (orderId, note) => ({ title: `Request confirmed: ${orderId}`, body: `Leap confirmed your request for order ${orderId}. The order is accepted: please prepare and ship it.${note ? ` Leap's note: ${note}` : ''}`, titleAr: `تم تأكيد طلبك: ${orderId}`, bodyAr: `أكد ليب طلبك للطلب ${orderId}. تم قبول الطلب.${note ? ` ملاحظة ليب: ${note}` : ''}` }),
  supplierDeclined: (orderId, hours, note) => ({ title: `Request not accepted: ${orderId}`, body: `Leap did not accept your request for order ${orderId}${note ? ` (${note})` : ''}. Please accept it on the original terms within ${hours} hours.`, titleAr: `لم يُقبل طلبك: ${orderId}`, bodyAr: `لم يقبل ليب طلبك للطلب ${orderId}${note ? ` (${note})` : ''}. يرجى قبوله بالشروط الأصلية خلال ${hours} ساعة.` }),
  supplierCancelled: (orderId) => ({ title: `Order ${orderId} was cancelled`, body: `Leap cancelled your part of order ${orderId}. Nothing more to do.`, titleAr: `تم إلغاء الطلب ${orderId}`, bodyAr: `ألغى ليب جزءك من الطلب ${orderId}. لا شيء آخر مطلوب.` }),
  supplierMoved: (orderId) => ({ title: `Order ${orderId} was given to another supplier`, body: `Leap gave your part of order ${orderId} to another supplier. Nothing more to do.`, titleAr: `تم تحويل الطلب ${orderId} إلى مورّد آخر`, bodyAr: `حوّل ليب جزءك من الطلب ${orderId} إلى مورّد آخر.` }),
  buyerLater: (orderId, days) => ({ title: `Your part comes a few days later`, body: `A part of order ${orderId} needs up to ${days} more days to ship. Nothing else changes.`, titleAr: 'تصل قطعتك بعد أيام قليلة', bodyAr: `تحتاج قطعة من الطلب ${orderId} حتى ${days} أيام إضافية للشحن. لا شيء آخر يتغير.` }),
  buyerCancelled: (orderId, items, amount) => ({ title: `A part of order ${orderId} was cancelled`, body: `${items} could not be supplied, so it was cancelled. $${amount} will be refunded to the way you paid in a few days.`, titleAr: `تم إلغاء قطعة من الطلب ${orderId}`, bodyAr: `تعذّر توفير ${items} فتم إلغاؤها. سيُعاد $${amount} إلى وسيلة الدفع خلال أيام قليلة.` }),
  adminRequest: (orderId, supplierName, reason, what) => ({ title: `${supplierName} asks about order ${orderId}`, body: `${supplierName} refused: ${REASON_TEXT[reason].en}${what ? ` (${what})` : ''}. Decide in Orders > Refused orders or on the order page.`, titleAr: `${supplierName} يطلب بخصوص الطلب ${orderId}`, bodyAr: `${supplierName}: ${REASON_TEXT[reason].ar}. قرّر من الطلبات > الطلبات المرفوضة.` }),
  staffAssigned: (orderId, note) => ({ title: `Order ${orderId} was given to you`, body: `Please handle the supplier's refusal on order ${orderId}${note ? `: ${note}` : '.'} Open Orders > Refused orders > Assigned to me.`, titleAr: `أُسند إليك الطلب ${orderId}`, bodyAr: `يرجى معالجة رفض المورّد للطلب ${orderId}${note ? `: ${note}` : '.'}` }),
};

const requestSummary = (so) => {
  if (so.refusal_reason === 'price_changed') return (so.refusal_request_prices || []).map((p) => `${p.was == null ? '?' : Number(p.was).toFixed(2)} → ${Number(p.asked).toFixed(2)}`).join(', ');
  if (so.refusal_reason === 'cannot_ship_in_time') return so.refusal_request_days ? `${so.refusal_request_days} days to ship` : '';
  return so.refusal_note || '';
};

// After a request is saved (never part of it): the admins are told.
async function announceRequest(result) {
  try {
    const { rows } = await db.query('SELECT name FROM suppliers WHERE id = $1', [result.subOrder.supplier_id]);
    await noAnswer.notifyAdmins(words.adminRequest(result.order.id, rows[0]?.name || 'A supplier', result.reason, requestSummary(result.subOrder)), result.order.id);
  } catch (err) { console.error('[refusal-requests] admin notice failed (non-fatal):', err.message); }
}

// The money of a part: what the buyer paid for its lines (US dollars, as every refund amount).
async function partValue(client, subOrderId) {
  const { rows } = await client.query('SELECT oli.quantity, oli.unit_price, p.name FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1', [subOrderId]);
  return { amount: money(rows.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0)), names: rows.map((l) => l.name).join(', ') || 'the part' };
}

async function decide(client, { subOrderId, decision, note, staffId, items, adminId }) {
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';
  const { rows } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [subOrderId]);
  if (rows.length === 0) throw new ResponseError('Sub-order not found', 404);
  const so = rows[0];
  const isRequest = REQUEST_OPEN.includes(so.refusal_request_status) && so.status === 'pending';
  const isRefused = so.status === 'cancelled' && so.refused_at && !so.refusal_handled_at;
  if (!isRequest && !isRefused) throw new ResponseError('This order has no refusal waiting for a decision (it may have been decided already).', 409, 'nothing_to_decide');
  const allowed = isRequest
    ? (so.refusal_reason === 'discontinued' || so.refusal_reason === 'out_of_stock' || so.refusal_no_request ? ['move', 'staff', 'cancel'] : ['confirm', 'refuse', 'move', 'staff', 'cancel'])      // patch-leap-decides-share
    : ['move', 'staff', 'cancel'];
  if (!allowed.includes(decision)) throw new ResponseError(`decision must be one of: ${allowed.join(', ')}`);
  const { rows: [order] } = await client.query('SELECT id, buyer_id, guest_email FROM orders WHERE id = $1', [so.order_id]);
  const base = { subOrderId, orderId: so.order_id, order, supplierId: so.supplier_id, decision };
  const stamp = async (status, extra = '', params = []) => client.query(
    `UPDATE supplier_sub_orders SET refusal_request_status = $2, refusal_decided_at = now(), refusal_decided_by = $3, refusal_admin_note = $4${extra} WHERE id = $1`,
    [subOrderId, status, adminId, cleanNote || null, ...params]);

  if (decision === 'confirm') {
    if (so.refusal_reason === 'price_changed') {
      const prices = Array.isArray(so.refusal_request_prices) ? so.refusal_request_prices : [];
      if (prices.length === 0) throw new ResponseError('The supplier did not give a new price.');
      for (const p of prices) {
        if (p.was != null && Number(p.asked) > Number(p.was) * (1 + MAX_INCREASE) + 0.005) {
          throw new ResponseError(`The new price ${Number(p.asked).toFixed(2)} is more than 10% above ${Number(p.was).toFixed(2)}. Choose another decision.`, 409, 'price_over_limit');
        }
      }
      for (const p of prices) {
        await client.query('UPDATE products SET price = $1 WHERE id = $2 AND supplier_id = $3', [p.asked, p.productId, so.supplier_id]);
        await client.query('UPDATE order_line_items SET supplier_unit_price_cny = $1 WHERE sub_order_id = $2 AND product_id = $3', [p.asked, subOrderId, p.productId]);
      }
    }
    await client.query("UPDATE supplier_sub_orders SET status = 'preparing', accepted_at = now(), refused_at = NULL WHERE id = $1", [subOrderId]);
    await stamp('confirmed');
    await noAnswer.recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'request_confirmed', detail: `${REASON_TEXT[so.refusal_reason].en} confirmed${requestSummary(so) ? `: ${requestSummary(so)}` : ''}`, byAdmin: adminId });
    return { ...base, so, note: cleanNote };
  }
  if (decision === 'refuse') {
    const { waitHours } = await noAnswer.getRules();
    await client.query(`UPDATE supplier_sub_orders SET refused_at = NULL, refusal_no_request = true, respond_by = now() + make_interval(hours => $2), reminders_sent = 0, last_reminder_at = NULL WHERE id = $1`, [subOrderId, waitHours || 24]);
    await stamp('declined');
    await noAnswer.recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'request_declined', detail: cleanNote || null, byAdmin: adminId });
    return { ...base, so, note: cleanNote, hours: waitHours || 24 };
  }
  if (decision === 'staff') {
    const { rows: staff } = await client.query("SELECT id, name, email FROM users WHERE id = $1 AND role = 'admin' AND deleted_at IS NULL AND disabled_at IS NULL", [String(staffId || '')]);
    if (staff.length === 0) throw new ResponseError('Choose the staff member.');
    if (cleanNote.length < 3) throw new ResponseError('Write what the staff member should do.');
    if (isRequest) await stamp('staff', ', refusal_staff_id = $5, refusal_staff_note = $4', [staff[0].id]);
    else await client.query("UPDATE supplier_sub_orders SET refusal_request_status = 'staff', refusal_staff_id = $2, refusal_staff_note = $3, refusal_decided_by = $4, refusal_decided_at = now() WHERE id = $1", [subOrderId, staff[0].id, cleanNote, adminId]);
    await noAnswer.recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'sent_to_staff', detail: `to ${staff[0].name || staff[0].email}: ${cleanNote}`, byAdmin: adminId });
    return { ...base, so, staff: staff[0], note: cleanNote };
  }
  // move and cancel: a waiting request is first closed as a refusal (its stock goes back, as for any refusal that is not "out of stock")
  if (isRequest) {
    const { rows: lines } = await client.query('SELECT product_id, quantity FROM order_line_items WHERE sub_order_id = $1', [subOrderId]);
    // patch-leap-decides-share: out of stock (stock already 0) and discontinued (no longer sold) keep what the refusal did to the product
    if (!['out_of_stock', 'discontinued'].includes(so.refusal_reason)) for (const l of lines) await client.query('UPDATE products SET stock_quantity = stock_quantity + $1 WHERE id = $2 AND supplier_id = $3', [l.quantity, l.product_id, so.supplier_id]);
    await client.query("UPDATE supplier_sub_orders SET status = 'cancelled', refused_at = COALESCE(refused_at, now()) WHERE id = $1", [subOrderId]);
  }
  if (decision === 'move') {
    const r = await reassignRefused(client, { subOrderId, adminId, mapping: items });
    await stamp(isRequest ? 'moved' : so.refusal_request_status || 'moved');
    await noAnswer.recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'moved', detail: 'given to another supplier (same OEM number)', byAdmin: adminId });
    return { ...base, so, moved: r };
  }
  // cancel and refund
  const { amount, names } = await partValue(client, subOrderId);
  await client.query(
    `UPDATE supplier_sub_orders SET status = 'cancelled', cancelled_at = COALESCE(cancelled_at, now()), refund_needed_amount = $2, refund_status = $3,
       refusal_handled_at = now(), refusal_handled_by = $4, refusal_handled_note = $5 WHERE id = $1`,
    [subOrderId, amount > 0 ? amount : null, amount > 0 ? 'pending' : null, adminId, cleanNote ? `Cancelled and refunded: ${cleanNote}` : 'Cancelled and refunded']);
  await stamp('cancelled');
  const { rows: siblings } = await client.query('SELECT status FROM supplier_sub_orders WHERE order_id = $1', [so.order_id]);
  if (siblings.every((s) => s.status === 'cancelled')) await client.query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [so.order_id]);
  await noAnswer.recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'cancelled_refund', detail: amount > 0 ? `cancelled by Leap: refund $${amount.toFixed(2)} in the Refunds list` : 'cancelled by Leap (nothing was paid)', byAdmin: adminId });
  return { ...base, so, amount, names };
}

// After the decision is saved (never part of it): who is told what.
async function announceDecision(r) {
  const tellBuyer = async (msg) => { if (r.order?.buyer_id) await createNotification({ userId: r.order.buyer_id, type: 'order_status', ...msg, linkType: 'order', linkId: r.orderId }); };
  try {
    if (r.decision === 'confirm') {
      if (r.so.refusal_reason === 'price_changed') await notifySupplierUsers(r.supplierId, words.supplierConfirmedPrice(r.orderId, (r.so.refusal_request_prices || []).map((p) => Number(p.asked).toFixed(2)).join(', ')), r.orderId);
      else if (r.so.refusal_reason === 'cannot_ship_in_time') { await notifySupplierUsers(r.supplierId, words.supplierConfirmedDays(r.orderId, r.so.refusal_request_days), r.orderId); await tellBuyer(words.buyerLater(r.orderId, r.so.refusal_request_days)); }
      else await notifySupplierUsers(r.supplierId, words.supplierConfirmed(r.orderId, r.note), r.orderId);
    } else if (r.decision === 'refuse') await notifySupplierUsers(r.supplierId, words.supplierDeclined(r.orderId, r.hours, r.note), r.orderId);
    else if (r.decision === 'staff') await createNotification({ userId: r.staff.id, type: 'supplier_message', ...words.staffAssigned(r.orderId, r.note), linkType: 'order', linkId: r.orderId });
    else if (r.decision === 'move') { await notifySupplierUsers(r.supplierId, words.supplierMoved(r.orderId), r.orderId); await announceReassignment(r.moved); }
    else if (r.decision === 'cancel') { await notifySupplierUsers(r.supplierId, words.supplierCancelled(r.orderId), r.orderId); if (r.amount > 0) await tellBuyer(words.buyerCancelled(r.orderId, r.names, r.amount.toFixed(2))); }
  } catch (err) { console.error('[refusal-requests] notices failed (non-fatal):', err.message); }
}

// The staff members a refusal can be given to: every active admin account.
async function staffList() {
  const { rows } = await db.query("SELECT id, name, email FROM users WHERE role = 'admin' AND deleted_at IS NULL AND disabled_at IS NULL ORDER BY COALESCE(name, email)");
  return rows.map((u) => ({ id: u.id, name: u.name || u.email, email: u.email }));
}

module.exports = { MAX_INCREASE, REQUEST_OPEN, words, decide, announceDecision, announceRequest, staffList, requestSummary };
