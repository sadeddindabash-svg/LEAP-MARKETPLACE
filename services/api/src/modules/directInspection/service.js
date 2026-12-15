/**
 * Photo check before a supplier ships STRAIGHT TO THE BUYER (patch-direct-inspection, migration 163).
 *
 * A supplier whose warehouse is outside China does not send the part to a Leap hub. After accepting the order it adds 6 photos and sends them;
 * Leap looks at them in Admin > Orders > "Photo check" and either approves them, asks for some photos again, or rejects the part.
 *   draft / redo  -> the supplier is adding photos           submitted -> waiting for Leap
 *   approved      -> the supplier prints the delivery label (the buyer's address, with the courier QR) and ships with its tracking number
 *   rejected      -> the part is not sent; Leap cancels it (Order page > Cancel) or moves it to another supplier
 * On approval the part gets a shipment WITHOUT a hub (hub_shipments.hub_id empty) at "inspected", with the photos as its evidence. From then on
 * the buyer's tracking, the delivery code and the courier link work exactly as for a parcel from a hub.
 */
const db = require('../../../db/pool');

const SLOTS = ['front', 'back', 'part_number', 'side', 'in_box', 'sealed'];
const SLOT_NAMES = {
  front: 'The part, front', back: 'The part, back', part_number: 'Part number / label close-up', side: 'The part, from the side',
  in_box: 'The part in its box', sealed: 'The closed box, order number written on it',
};

class DirectError extends Error {
  constructor(message, status = 400, code = null) { super(message); this.status = status; this.code = code; }
}

const words = {
  adminPhotos: (orderId, supplierName, round) => ({ title: `Photos to check: order ${orderId}`, body: `${supplierName} sent the inspection photos${round > 1 ? ` again (round ${round})` : ''}. Open Orders > Photo check to approve them.`, titleAr: `صور للفحص: الطلب ${orderId}`, bodyAr: `أرسل ${supplierName} صور الفحص. افتح الطلبات > فحص الصور.` }),
  supplierApproved: (orderId) => ({ title: `Photos approved: ship order ${orderId}`, body: `Leap approved your photos. Print the delivery label in the order, stick it on the box and ship it to the buyer, then enter the tracking number.`, titleAr: `تمت الموافقة على الصور: اشحن الطلب ${orderId}`, bodyAr: `وافقت ليب على صورك. اطبع ملصق التوصيل من الطلب واشحنه إلى المشتري ثم أدخل رقم التتبع.` }),
  // patch-gulf-courier
  supplierApprovedGulf: (orderId, country) => ({ title: `Photos approved: keep order ${orderId} ready`, body: `Leap approved your photos. This parcel goes to a buyer in ${country}: do not send it yourself. Pack it and keep it ready; Leap books its courier to collect it from you and you will see the day in the order.`,
    titleAr: `تمت الموافقة على الصور: جهّز الطلب ${orderId}`, bodyAr: `وافقت Leap على صورك. هذا الطرد لمشترٍ خارج السعودية: لا ترسله بنفسك. جهّزه واحتفظ به؛ ستحجز Leap شركة الشحن لاستلامه منك وسيظهر الموعد في الطلب.` }),
  supplierRedo: (orderId, note) => ({ title: `New photos needed: order ${orderId}`, body: `Leap needs some photos again before you ship${note ? `: ${note}` : '.'} Open the order to add them.`, titleAr: `مطلوب صور جديدة: الطلب ${orderId}`, bodyAr: `تحتاج ليب إلى بعض الصور مرة أخرى قبل الشحن${note ? `: ${note}` : '.'}` }),
  // patch-photo-reject-next: Leap changed a rejection into "take some photos again", or gave the part to another supplier
  supplierReopened: (orderId, names, note) => ({ title: `Take some photos again: order ${orderId}`, body: `Leap changed its decision: do not cancel this order. Please take these photos again: ${names}${note ? `. Leap's note: ${note}` : ''}. Open the order to add them.`, titleAr: `أعد تصوير بعض الصور: الطلب ${orderId}`, bodyAr: `غيّرت ليب قرارها: لا تُلغِ هذا الطلب. يرجى إعادة تصوير هذه الصور: ${names}${note ? `. ملاحظة ليب: ${note}` : ''}. افتح الطلب لإضافتها.` }),
  buyerMoved: (orderId) => ({ title: 'Your part comes from another supplier', body: `Order ${orderId}: Leap's check found a problem with one part, so it will come from another supplier at the same price. It may take a few days longer.`, titleAr: 'قطعتك ستأتي من مورّد آخر', bodyAr: `الطلب ${orderId}: وجد فحص ليب مشكلة في إحدى القطع، لذلك ستأتي من مورّد آخر بنفس السعر. قد يستغرق ذلك بضعة أيام إضافية.` }),
  supplierMovedAway: (orderId) => ({ title: `Order ${orderId} was given to another supplier`, body: `Leap gave your part of order ${orderId} to another supplier after the photo check. Do not ship it. Nothing more to do.`, titleAr: `تم تحويل الطلب ${orderId} إلى مورّد آخر`, bodyAr: `حوّلت ليب جزءك من الطلب ${orderId} إلى مورّد آخر بعد فحص الصور. لا تشحنه. لا شيء آخر مطلوب.` }),
  supplierRejected: (orderId, note) => ({ title: `Do not ship order ${orderId}`, body: `Leap could not accept this part from the photos: ${note}. Do not ship it; Leap will contact you.`, titleAr: `لا تشحن الطلب ${orderId}`, bodyAr: `لم تتمكن ليب من قبول القطعة من الصور: ${note}. لا تشحنها؛ ستتواصل معك ليب.` }),
};

const cleanUrl = (u) => (typeof u === 'string' && u.length <= 600 && (/^\/uploads\/[A-Za-z0-9._-]+$/.test(u) || /^https:\/\/[^\s"'<>]+$/.test(u)) ? u : null);
const cleanText = (s, max = 500) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, max) : null);

function toDto(row) {
  const r = row || {};
  return {
    status: r.status || 'draft', photos: r.photos || {}, supplierNote: r.supplier_note || null, adminNote: r.admin_note || null,
    redoSlots: r.redo_slots || [], rounds: r.rounds || 0, submittedAt: r.submitted_at || null, decidedAt: r.decided_at || null,
    slots: SLOTS.map((key) => ({ key, name: SLOT_NAMES[key] })),
  };
}

async function inTransaction(fn) {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function lockPart(client, subOrderId, supplierId = null) {
  const { rows } = await client.query(
    `SELECT * FROM supplier_sub_orders WHERE id = $1 ${supplierId ? 'AND supplier_id = $2' : ''} FOR UPDATE`, supplierId ? [subOrderId, supplierId] : [subOrderId]);
  const so = rows[0];
  if (!so || so.awaiting_hub) throw new DirectError('Sub-order not found', 404);
  if (!so.direct_ship) throw new DirectError('This order goes through a Leap inspection hub, not straight to the buyer.', 409, 'not_direct');
  const { rows: di } = await client.query('SELECT * FROM direct_inspections WHERE sub_order_id = $1 FOR UPDATE', [so.id]);
  return { so, di: di[0] || null };
}

async function getForSupplier(subOrderId) {
  const { rows } = await db.query('SELECT * FROM direct_inspections WHERE sub_order_id = $1', [subOrderId]);
  return toDto(rows[0]);
}

/** The supplier adds (url) or removes (url null) one of the 6 photos. Only after accepting the order and before Leap's decision. */
async function savePhoto({ supplierId, subOrderId, slot, url }) {
  if (!SLOTS.includes(slot)) throw new DirectError(`slot must be one of: ${SLOTS.join(', ')}`);
  const clean = url === null ? null : cleanUrl(url);
  if (url !== null && !clean) throw new DirectError('Upload the photo first, then save its address.');
  return inTransaction(async (client) => {
    const { so, di } = await lockPart(client, subOrderId, supplierId);
    if (so.status === 'cancelled') throw new DirectError('This order is cancelled.', 409, 'order_cancelled');
    if (so.status !== 'preparing') throw new DirectError(so.status === 'pending' ? 'Accept the order first, then add the photos.' : 'This order has already been shipped.', 409, so.status === 'pending' ? 'accept_first' : 'already_shipped');
    if (di && !['draft', 'redo'].includes(di.status)) throw new DirectError(di.status === 'submitted' ? 'The photos are with Leap for checking.' : 'Leap has already decided on these photos.', 409, 'photos_locked');
    const { rows } = await client.query(
      `INSERT INTO direct_inspections (sub_order_id, photos) VALUES ($1, CASE WHEN $3::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object($2::text, $3::text) END)
       ON CONFLICT (sub_order_id) DO UPDATE SET updated_at = now(),
         photos = CASE WHEN $3::text IS NULL THEN direct_inspections.photos - $2::text ELSE direct_inspections.photos || jsonb_build_object($2::text, $3::text) END
       RETURNING *`, [so.id, slot, clean]);
    return toDto(rows[0]);
  });
}

/** The supplier sends the 6 photos to Leap. */
async function submit({ supplierId, subOrderId, note }) {
  const out = await inTransaction(async (client) => {
    const { so, di } = await lockPart(client, subOrderId, supplierId);
    if (so.status !== 'preparing') throw new DirectError(so.status === 'pending' ? 'Accept the order first, then add the photos.' : 'This order cannot be changed any more.', 409);
    if (!di || !['draft', 'redo'].includes(di.status)) throw new DirectError(di && di.status === 'submitted' ? 'The photos are already with Leap.' : 'Add the photos first.', 409, 'photos_locked');
    const missing = SLOTS.filter((s) => !(di.photos || {})[s]);
    if (missing.length) throw new DirectError(`Add every photo first (missing: ${missing.map((s) => SLOT_NAMES[s]).join(', ')}).`, 400, 'photos_missing');
    const { rows } = await client.query(
      `UPDATE direct_inspections SET status = 'submitted', supplier_note = $2, submitted_at = now(), rounds = rounds + 1, redo_slots = '{}', updated_at = now()
       WHERE sub_order_id = $1 RETURNING *`, [so.id, cleanText(note)]);
    const { rows: s } = await client.query('SELECT name FROM suppliers WHERE id = $1', [so.supplier_id]);
    return { dto: toDto(rows[0]), orderId: so.order_id, supplierName: s[0] ? s[0].name : 'The supplier', round: rows[0].rounds };
  });
  try { await require('../orderResponse/helpers').notifyAdmins(words.adminPhotos(out.orderId, out.supplierName, out.round), out.orderId); } catch (err) { console.warn('[direct] admin notice (non-fatal):', err.message); }
  return out.dto;
}

async function tellSupplier(supplierId, msg, orderId) {
  try { await require('../orderResponse/helpers').notifySupplierUsers(supplierId, msg, orderId); } catch (err) { console.warn('[direct] supplier notice (non-fatal):', err.message); }
}

/** Leap's decision: approve, redo (some photos again), reject. */
async function decide({ adminId, subOrderId, decision, note, slots }) {
  if (!['approve', 'redo', 'reject'].includes(decision)) throw new DirectError('decision must be approve, redo or reject');
  const text = cleanText(note);
  const redoSlots = Array.isArray(slots) ? [...new Set(slots.filter((s) => SLOTS.includes(s)))] : [];
  if (decision === 'redo' && redoSlots.length === 0) throw new DirectError('Tick the photos the supplier must take again.');
  if (decision === 'reject' && !text) throw new DirectError('Write why the part cannot be accepted (the supplier reads it).');
  const so = await inTransaction(async (client) => {
    const { so: part, di } = await lockPart(client, subOrderId);
    if (!di || di.status !== 'submitted') throw new DirectError('There are no photos waiting for a decision on this part.', 409, 'not_submitted');
    if (part.status !== 'preparing') throw new DirectError('This part can no longer be changed (it is cancelled or already shipped).', 409);
    if (decision === 'approve') {
      const { rows: hs } = await client.query(
        `INSERT INTO hub_shipments (sub_order_id, hub_id, status) VALUES ($1, NULL, 'inspected') ON CONFLICT (sub_order_id) DO NOTHING RETURNING id`, [part.id]);
      if (!hs.length) throw new DirectError('This part already has a shipment.', 409);
      const { rows: ev } = await client.query(
        `INSERT INTO hub_shipment_events (shipment_id, step, notes, performed_by) VALUES ($1, 'inspected', $2, $3) RETURNING id`,
        [hs[0].id, `Photo check by Leap (ships straight to the buyer)${text ? `: ${text}` : ''}`, adminId]);
      let i = 0;
      for (const slot of SLOTS) {
        const url = (di.photos || {})[slot];
        if (url) await client.query('INSERT INTO hub_shipment_photos (event_id, url, sort_order) VALUES ($1, $2, $3)', [ev[0].id, url, i++]);
      }
      await client.query(`UPDATE direct_inspections SET status = 'approved', admin_note = $2, decided_at = now(), decided_by = $3, updated_at = now() WHERE sub_order_id = $1`, [part.id, text, adminId]);
    } else if (decision === 'redo') {
      await client.query(
        `UPDATE direct_inspections SET status = 'redo', admin_note = $2, redo_slots = $3::text[], photos = photos - $3::text[], decided_at = now(), decided_by = $4, updated_at = now() WHERE sub_order_id = $1`,
        [part.id, text, redoSlots, adminId]);
    } else {
      await client.query(`UPDATE direct_inspections SET status = 'rejected', admin_note = $2, decided_at = now(), decided_by = $3, updated_at = now() WHERE sub_order_id = $1`, [part.id, text, adminId]);
    }
    return part;
  });
  // after the change is saved, best-effort: the order history and the supplier's notice never undo the decision
  const done = decision === 'approve' ? 'approved' : decision === 'redo' ? 'asked for new photos' : 'rejected';
  try { await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId: so.id, orderId: so.order_id, kind: `photos_${decision}`, detail: `inspection photos ${done}${text ? `: ${text}` : ''}`, byAdmin: adminId }); } catch (err) { console.warn('[direct] history (non-fatal):', err.message); }
  // patch-gulf-courier: a part going to a Gulf buyer is collected by LEAP's courier: the supplier keeps it ready, the admins are told to book the pickup
  let gulf = null;
  if (decision === 'approve') { try { gulf = await require('../localSales/gulfCourier').gulfPartOf(so.id); } catch (err) { gulf = null; } }
  const msg = gulf ? words.supplierApprovedGulf(so.order_id, gulf.toCountry) : decision === 'approve' ? words.supplierApproved(so.order_id) : decision === 'redo' ? words.supplierRedo(so.order_id, text) : words.supplierRejected(so.order_id, text);
  await tellSupplier(so.supplier_id, msg, so.order_id);
  if (gulf) await require('../localSales/gulfCourier').tellAdminsToBook(gulf);
  return adminView(so.id);
}

// ---- patch-photo-reject-next: what Leap does with a part whose photos it rejected (it is still open: not shipped, not cancelled)
async function lockRejected(client, subOrderId) {
  const { so, di } = await lockPart(client, subOrderId);
  if (!di || di.status !== 'rejected') throw new DirectError('Only a part whose photos were rejected can be changed here.', 409, 'not_rejected');
  if (so.status !== 'preparing') throw new DirectError('This part can no longer be changed (it is cancelled or already shipped).', 409);
  const { rows: hs } = await client.query('SELECT 1 FROM hub_shipments WHERE sub_order_id = $1', [so.id]);
  if (hs.length) throw new DirectError('This part already has a shipment.', 409);
  return { so, di };
}
async function history(subOrderId, orderId, kind, detail, adminId) {
  try { await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId, orderId, kind, detail, byAdmin: adminId }); } catch (err) { console.warn('[direct] history (non-fatal):', err.message); }
}

/** Undo a rejection: the supplier takes the chosen photos again and sends them back to Leap's check. */
async function reopen({ adminId, subOrderId, slots, note }) {
  const text = cleanText(note);
  const redoSlots = Array.isArray(slots) ? [...new Set(slots.filter((s) => SLOTS.includes(s)))] : [];
  if (redoSlots.length === 0) throw new DirectError('Tick the photos the supplier must take again.');
  const so = await inTransaction(async (client) => {
    const { so: part } = await lockRejected(client, subOrderId);
    await client.query(
      `UPDATE direct_inspections SET status = 'redo', admin_note = $2, redo_slots = $3::text[], photos = photos - $3::text[], decided_at = now(), decided_by = $4, updated_at = now() WHERE sub_order_id = $1`,
      [part.id, text, redoSlots, adminId]);
    return part;
  });
  const names = redoSlots.map((k) => SLOT_NAMES[k] || k).join(', ');
  await history(so.id, so.order_id, 'photos_reopened', `rejection undone: ${names} to take again${text ? `: ${text}` : ''}`, adminId);
  await tellSupplier(so.supplier_id, words.supplierReopened(so.order_id, names, text), so.order_id);
  return adminView(so.id);
}

/** Other suppliers' parts with the same OEM number and enough stock (the same list as for a refused part). */
async function alternatives(subOrderId) {
  const { rows } = await db.query(
    `SELECT so.status, di.status AS photo_status FROM supplier_sub_orders so LEFT JOIN direct_inspections di ON di.sub_order_id = so.id WHERE so.id = $1`, [subOrderId]);
  if (!rows.length) throw new DirectError('Sub-order not found', 404);
  if (rows[0].photo_status !== 'rejected' || rows[0].status !== 'preparing') throw new DirectError('Only a part whose photos were rejected can be changed here.', 409, 'not_rejected');
  return require('../orderResponse/helpers').alternativesFor(subOrderId);
}

/** Give a rejected part to another supplier (same OEM number, ONE supplier). The buyer keeps the price; the new part waits for its route (hub or
 *  straight to the buyer), as every new part does. The rejected unit goes back on sale only when restock is true. */
async function moveRejected({ adminId, subOrderId, mapping, restock = false }) {
  const result = await inTransaction(async (client) => {
    const { so: old } = await lockRejected(client, subOrderId);
    const { rows: lines } = await client.query('SELECT * FROM order_line_items WHERE sub_order_id = $1 ORDER BY id', [old.id]);
    if (!Array.isArray(mapping) || mapping.length !== lines.length) throw new DirectError('Choose another supplier for every item of the part.');
    const { supplierUnitPriceCny } = require('../shared/supplierMoney');
    const picks = []; let newSupplier = null;
    for (const line of lines) {
      const m = mapping.find((x) => x && String(x.productId) === String(line.product_id));
      if (!m || !m.alternativeProductId) throw new DirectError('Choose another supplier for every item of the part.');
      const { rows: orig } = await client.query('SELECT oem_number FROM products WHERE id = $1', [line.product_id]);
      const { rows: alt } = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [m.alternativeProductId]);
      if (!alt.length || alt[0].status !== 'active') throw new DirectError('That part is not available.');
      if (alt[0].supplier_id === old.supplier_id) throw new DirectError('The new part must come from a different supplier.');
      if (!orig[0] || !orig[0].oem_number || alt[0].oem_number !== orig[0].oem_number) throw new DirectError('The new part must have the same OEM number.');
      if (alt[0].stock_quantity < line.quantity) throw new DirectError(`Not enough stock of ${alt[0].name}.`, 409);
      if (newSupplier && newSupplier !== alt[0].supplier_id) throw new DirectError('Choose parts from ONE supplier (one new order).');
      newSupplier = alt[0].supplier_id; picks.push({ line, alt: alt[0] });
    }
    const { rows: created } = await client.query("INSERT INTO supplier_sub_orders (order_id, supplier_id, status, hub_id) VALUES ($1, $2, 'pending', NULL) RETURNING id", [old.order_id, newSupplier]);
    for (const { line, alt } of picks) {
      await client.query('INSERT INTO order_line_items (sub_order_id, product_id, quantity, unit_price, supplier_unit_price_cny) VALUES ($1, $2, $3, $4, $5)', [created[0].id, alt.id, line.quantity, line.unit_price, supplierUnitPriceCny(alt)]);
      await client.query('UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2', [line.quantity, alt.id]);
      if (restock) await client.query('UPDATE products SET stock_quantity = stock_quantity + $1 WHERE id = $2', [line.quantity, line.product_id]);
    }
    await client.query(
      `UPDATE supplier_sub_orders SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancelled_by_admin = $3, cancel_reason = 'Photos rejected: given to another supplier',
         reassigned_to_sub_order_id = $2 WHERE id = $1`, [old.id, created[0].id, adminId]);
    const { rows: names } = await client.query('SELECT id, name FROM suppliers WHERE id = ANY($1)', [[old.supplier_id, newSupplier]]);
    const nameOf = (id) => (names.find((x) => x.id === id) || {}).name || id;
    const { rows: order } = await client.query('SELECT id, buyer_id FROM orders WHERE id = $1', [old.order_id]);
    return { old, newSubOrderId: created[0].id, newSupplierId: newSupplier, fromName: nameOf(old.supplier_id), toName: nameOf(newSupplier), order: order[0] };
  });
  const { old, order } = result;
  await history(old.id, old.order_id, 'moved_admin', `photos rejected: given to ${result.toName} (same OEM number)${restock ? '; the rejected unit is back on sale' : '; the rejected unit stays off sale'}`, adminId);
  await history(result.newSubOrderId, old.order_id, 'sent', `from ${result.fromName} after the photo check: choose its route (hub or straight to the buyer)`, adminId);
  await tellSupplier(old.supplier_id, words.supplierMovedAway(old.order_id), old.order_id);
  try {
    if (order && order.buyer_id) await require('../notifications/helpers').createNotification({ userId: order.buyer_id, type: 'order_status', ...words.buyerMoved(order.id), linkType: 'order', linkId: order.id });
  } catch (err) { console.warn('[direct] buyer notice (non-fatal):', err.message); }
  return { subOrderId: old.id, orderId: old.order_id, movedTo: { subOrderId: result.newSubOrderId, supplierId: result.newSupplierId, supplierName: result.toName }, restocked: Boolean(restock) };
}

/** Cancel a rejected part: the buyer is told and refunded (Orders > Rules), the supplier is told. The rejected unit stays off sale unless restock. */
async function cancelRejected({ adminId, subOrderId, restock = false, reason }) {
  const cancellation = require('../order/cancellation');
  const why = cleanText(reason, 300) || 'The part did not pass Leap\'s photo check';
  const result = await inTransaction(async (client) => {
    const { rows: so0 } = await client.query('SELECT order_id FROM supplier_sub_orders WHERE id = $1', [subOrderId]);
    if (!so0.length) throw new DirectError('Sub-order not found', 404);
    await client.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [so0[0].order_id]);
    const { so } = await lockRejected(client, subOrderId);
    const r = await cancellation.cancelParts(client, { orderId: so.order_id, subOrderIds: [so.id], by: 'admin', reason: why, adminId, restock: Boolean(restock) });
    return { so, r };
  });
  if (!restock) await history(result.so.id, result.so.order_id, 'stock_kept_off', 'the rejected unit was not put back on sale', adminId);
  await cancellation.afterCancel(result.r, { by: 'admin', reasonText: why });
  return { subOrderId: result.so.id, orderId: result.so.order_id, cancelled: true, orderCancelled: result.r.orderCancelled, restocked: Boolean(restock) };
}

/** One part, for the admin (the Order page and the Photo check list). */
async function adminView(subOrderId) {
  const { rows } = await db.query(
    `SELECT so.id, so.order_id, so.status AS part_status, so.direct_ship, s.name AS supplier_name, s.country AS supplier_country, o.placed_at,
            di.status, di.photos, di.supplier_note, di.admin_note, di.redo_slots, di.rounds, di.submitted_at, di.decided_at, di.decided_by,
            hs.status AS shipment_status
     FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id JOIN orders o ON o.id = so.order_id
     LEFT JOIN direct_inspections di ON di.sub_order_id = so.id LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
     WHERE so.id = $1`, [subOrderId]);
  if (!rows.length) throw new DirectError('Sub-order not found', 404);
  const r = rows[0];
  const { rows: items } = await db.query(
    `SELECT oli.product_id, oli.quantity, p.name,
            (SELECT pi.url FROM product_images pi WHERE pi.product_id = oli.product_id ORDER BY pi.sort_order LIMIT 1) AS photo
     FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1 ORDER BY oli.id`, [r.id]);
  let buyerCountry = null;
  try { const addr = await require('../addressEnglish/helpers').getHubAddressRow(r.order_id); buyerCountry = addr ? addr.country : null; } catch (err) { /* no address yet */ }
  return {
    subOrderId: r.id, orderId: r.order_id, partStatus: r.part_status, directShip: r.direct_ship, supplierName: r.supplier_name, supplierCountry: r.supplier_country,
    buyerCountry, placedAt: r.placed_at, shipmentStatus: r.shipment_status || null,
    items: items.map((i) => ({ productId: i.product_id, name: i.name, quantity: i.quantity, photo: i.photo || null })),
    ...toDto(r.status ? r : null),
  };
}

/** Admin > Orders > Photo check: the photos waiting for Leap, oldest first. */
async function queue() {
  const { rows } = await db.query(
    `SELECT di.sub_order_id FROM direct_inspections di JOIN supplier_sub_orders so ON so.id = di.sub_order_id
     WHERE di.status = 'submitted' AND so.status = 'preparing' ORDER BY di.submitted_at ASC LIMIT 200`);
  const out = [];
  for (const r of rows) out.push(await adminView(r.sub_order_id));
  return out;
}

/**
 * The supplier marks a direct part shipped (inside supplier/routes.js's own transaction): the shipment made at approval goes to
 * "shipped_to_buyer" with the courier's tracking number, and the courier's link (delivery code) is made, as when a hub ships.
 */
async function markShippedDirect(client, { subOrderId, trackingNumber, userId }) {
  const { rows } = await client.query('SELECT * FROM hub_shipments WHERE sub_order_id = $1 FOR UPDATE', [subOrderId]);
  const shipment = rows[0];
  if (!shipment || shipment.status !== 'inspected') throw new DirectError('Leap has not approved the inspection photos for this order yet.', 409, 'photos_not_approved');
  await client.query(`INSERT INTO hub_shipment_events (shipment_id, step, notes, tracking_number, performed_by) VALUES ($1, 'shipped_to_buyer', 'Shipped by the supplier straight to the buyer', $2, $3)`, [shipment.id, trackingNumber, userId]);
  await client.query(`UPDATE hub_shipments SET status = 'shipped_to_buyer', updated_at = now() WHERE id = $1`, [shipment.id]);
  await require('../deliveryProof/helpers').ensureProofLink(shipment.id, client);
  return shipment.id;
}

/** The buyer's "your order has shipped" email, after the change is saved (best-effort, like the hub's). */
async function sendShippedEmail(orderId, trackingNumber) {
  try {
    const { rows } = await db.query('SELECT buyer_id, guest_email FROM orders WHERE id = $1', [orderId]);
    let to = rows[0] ? rows[0].guest_email : null; let recipientName = null;
    if (rows[0] && rows[0].buyer_id) { const { rows: u } = await db.query('SELECT email, name FROM users WHERE id = $1', [rows[0].buyer_id]); if (u[0]) { to = u[0].email; recipientName = u[0].name; } }
    if (!to) return;
    const { emailLanguageForAddress, emailSubject } = require('../email/language');
    const { shippingNotificationEmail } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const lang = await emailLanguageForAddress(to);
    const { html, text } = shippingNotificationEmail({ recipientName, orderId, trackingNumber, lang });
    await sendTransactionalEmail({ to, subject: emailSubject('orderShipped', lang, { orderId }), html, text, fallbackLogLabel: 'order-shipped' });
  } catch (err) { console.error('[direct] shipped email failed (non-fatal):', err.message); }
}

module.exports = { SLOTS, SLOT_NAMES, DirectError, toDto, getForSupplier, savePhoto, submit, decide, adminView, queue, markShippedDirect, sendShippedEmail, reopen, alternatives, moveRejected, cancelRejected };      // patch-photo-reject-next
