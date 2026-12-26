// patch-part-offers: offer a refused or unanswered part to a supplier who doesn't list it (confirmed with the person via mockup).
//  - Leap (the admin) picks the supplier: same country as the first supplier only, never the first supplier or one that already left or refused
//    this order. The supplier sees the part (name, OEM number, photo, quantity), never Leap's or the first supplier's price.
//  - The supplier accepts with a price per item, the stock they have, and the days to ship; or declines. They have the rules' answer time.
//  - Accepted within the price limit (Orders > Rules > step 4): the part is added to the supplier's products (copied with its photos, live at once,
//    or their existing product with the same OEM number and position is updated), the order moves to them and is accepted for them.
//    Above the limit: it waits for Leap ("Price check": accept or decline). One offer at a time per part.
//  - An offer nobody answers in time expires; Leap is told. With step 4 "If nobody has the part" = "Ask me", a part with no supplier picked
//    within pick_wait_hours (and no offer still open) is cancelled and refunded, as before.
const crypto = require('crypto');
const db = require('../../../db/pool');
const { toCny, MissingRateError, currencyOfSupplier } = require('../shared/supplierCurrency');
const { sameCountry, countryOfSupplier } = require('./sameCountry');
const noAnswer = require('./noAnswer');
const { ResponseError, notifySupplierUsers, announceReassignment } = require('./helpers');

const OPEN = ['open', 'price_check'];
const money = (n) => Number(Number(n).toFixed(2));

const words = {
  supplierOffer: (orderId, h) => ({ title: `Leap offers you an order: ${orderId}`, body: `Leap asks if you can supply a part for order ${orderId}. Open Orders > Offers from Leap and answer within ${h} hours.\nLeap 询问您能否供应订单 ${orderId} 的配件。请在 ${h} 小时内在 订单 > Leap 的报价 中回复。`, titleAr: `يعرض عليك ليب طلبًا: ${orderId}`, bodyAr: `يسألك ليب إن كان بإمكانك توفير قطعة للطلب ${orderId}. افتح الطلبات > عروض ليب وأجب خلال ${h} ساعة.` }),
  supplierOfferDone: (orderId) => ({ title: `Order ${orderId} is yours`, body: `Thank you: order ${orderId} is accepted for you and the part was added to your products. Please prepare and ship it.\n订单 ${orderId} 已为您接受，配件已加入您的产品。请备货并发货。`, titleAr: `الطلب ${orderId} لك`, bodyAr: `شكرًا: تم قبول الطلب ${orderId} لك وأُضيفت القطعة إلى منتجاتك. يرجى تجهيزه وشحنه.` }),
  supplierOfferClosed: (orderId) => ({ title: `Offer closed: ${orderId}`, body: `Leap no longer needs the part for order ${orderId}. Nothing more to do.\nLeap 不再需要订单 ${orderId} 的配件，无需操作。`, titleAr: `أُغلق العرض: ${orderId}`, bodyAr: `لم يعد ليب بحاجة إلى القطعة للطلب ${orderId}. لا شيء آخر.` }),
  adminAccepted: (orderId, name) => ({ title: `${name} took order ${orderId}`, body: `${name} accepted Leap's offer for order ${orderId}: the part was added to their products and the order moved to them.`, titleAr: `قبل ${name} الطلب ${orderId}`, bodyAr: `قبل ${name} عرض ليب للطلب ${orderId}: أُضيفت القطعة إلى منتجاته وانتقل الطلب إليه.` }),
  adminPriceCheck: (orderId, name, pct) => ({ title: `Price check: ${orderId}`, body: `${name} can supply order ${orderId} but asks ${pct}% more than the first supplier (above your limit). Decide in Orders > Refused.`, titleAr: `تحقق من السعر: ${orderId}`, bodyAr: `يستطيع ${name} توفير الطلب ${orderId} لكنه يطلب ${pct}% أكثر من المورّد الأول (فوق حدّك). قرّر في الطلبات > المرفوضة.` }),
  adminDeclined: (orderId, name) => ({ title: `${name} declined: ${orderId}`, body: `${name} cannot supply the part for order ${orderId}. Choose another supplier or cancel in Orders > Refused.`, titleAr: `اعتذر ${name}: ${orderId}`, bodyAr: `لا يستطيع ${name} توفير قطعة الطلب ${orderId}. اختر موردًا آخر أو ألغِ من الطلبات > المرفوضة.` }),
  adminExpired: (orderId, name) => ({ title: `No answer to the offer: ${orderId}`, body: `${name} did not answer Leap's offer for order ${orderId} in time. Choose another supplier or cancel in Orders > Refused.`, titleAr: `لا رد على العرض: ${orderId}`, bodyAr: `لم يرد ${name} على عرض ليب للطلب ${orderId} في الوقت. اختر موردًا آخر أو ألغِ من الطلبات > المرفوضة.` }),
  adminPickNow: (orderId, h) => ({ title: `Nobody lists the part: ${orderId}`, body: `No supplier in the same country lists the part for order ${orderId}. Offer it to a supplier in Orders > Refused within ${h} hours, or it is cancelled and refunded.`, titleAr: `لا أحد يعرض القطعة: ${orderId}`, bodyAr: `لا يوجد مورّد في البلد نفسه يعرض قطعة الطلب ${orderId}. اعرضها على مورّد من الطلبات > المرفوضة خلال ${h} ساعة، وإلا تُلغى ويُسترد المبلغ.` }),
};

// what kind of waiting part this is: unanswered (moved with moveSubOrder) / a refusal waiting for Leap / a refused (cancelled) part
function kindOf(so) {
  if (so.status === 'pending' && !so.accepted_at && so.refused_at && ['waiting', 'staff'].includes(so.refusal_request_status)) return 'request';
  if (so.status === 'pending' && !so.accepted_at && !so.refused_at && so.escalated_at) return 'unanswered';
  if (so.status === 'cancelled' && so.refused_at && !so.refusal_handled_at) return 'refused';
  return null;
}

async function linesOf(client, subOrderId) {
  const { rows } = await client.query(
    `SELECT oli.id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, oli.supplier_currency, p.name, p.name_zh, p.oem_number, p.category, p.part, p.position, p.brand_id,
            (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order, id LIMIT 1) AS photo
     FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1 ORDER BY oli.id`, [subOrderId]);
  return rows;
}

// suppliers who already left or refused this order (never offered again)
const usedSql = `SELECT x.supplier_id FROM supplier_sub_orders x WHERE x.order_id = $1 AND (x.no_answer_closed_at IS NOT NULL OR x.refused_at IS NOT NULL OR x.id = $2)`;

// GET for the admin: the suppliers it can be offered to (same country), with hints (same brand / same category / already lists the OEM number)
async function offerSuppliers(subOrderId) {
  const { rows: so } = await db.query('SELECT * FROM supplier_sub_orders WHERE id = $1', [subOrderId]);
  if (so.length === 0) throw new ResponseError('Sub-order not found', 404);
  const lines = await linesOf(db, subOrderId);
  const fromCountry = await countryOfSupplier(so[0].supplier_id);
  const { rows } = await db.query(
    `SELECT s.id, s.name, s.country,
            (SELECT count(*)::int FROM products p WHERE p.supplier_id = s.id AND p.status = 'active' AND p.deleted_at IS NULL) AS live_parts,
            EXISTS (SELECT 1 FROM products p WHERE p.supplier_id = s.id AND p.deleted_at IS NULL AND p.brand_id IS NOT NULL AND p.brand_id = ANY($3)) AS same_brand,
            EXISTS (SELECT 1 FROM products p WHERE p.supplier_id = s.id AND p.deleted_at IS NULL AND p.category = ANY($4)) AS same_category,
            EXISTS (SELECT 1 FROM products p WHERE p.supplier_id = s.id AND p.deleted_at IS NULL AND p.oem_number = ANY($5)) AS lists_oem
     FROM suppliers s
     WHERE s.verification_status = 'verified' AND s.frozen_at IS NULL AND s.id NOT IN (${usedSql})
     ORDER BY s.name`,
    [so[0].order_id, subOrderId, lines.map((l) => l.brand_id).filter(Boolean), lines.map((l) => l.category).filter(Boolean), lines.map((l) => l.oem_number).filter(Boolean)]);
  const { rows: offers } = await db.query('SELECT o.*, s.name AS supplier_name FROM supplier_part_offers o JOIN suppliers s ON s.id = o.supplier_id WHERE o.sub_order_id = $1 ORDER BY o.id DESC', [subOrderId]);
  return {
    kind: kindOf(so[0]),
    country: fromCountry,
    pickBy: so[0].pick_by,
    items: lines.map((l) => ({ productId: l.product_id, name: l.name, oemNumber: l.oem_number, quantity: l.quantity, photo: l.photo })),
    suppliers: rows.filter((r) => sameCountry(r.country, fromCountry)).map((r) => ({ id: r.id, name: r.name, country: r.country, liveParts: r.live_parts, sameBrand: r.same_brand, sameCategory: r.same_category, listsOem: r.lists_oem })),
    offers: offers.map(publicOffer),
  };
}

const publicOffer = (o) => ({ id: o.id, subOrderId: o.sub_order_id, orderId: o.order_id, supplierId: o.supplier_id, supplierName: o.supplier_name, status: o.status, respondBy: o.respond_by, prices: o.prices, shipDays: o.ship_days, increasePct: o.increase_pct == null ? null : Number(o.increase_pct), newSubOrderId: o.new_sub_order_id, createdAt: o.created_at, answeredAt: o.answered_at, decidedAt: o.decided_at });

async function createOffer(client, { subOrderId, supplierId, adminId }) {
  const { rows } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [subOrderId]);
  if (rows.length === 0) throw new ResponseError('Sub-order not found', 404);
  const so = rows[0];
  if (!kindOf(so)) throw new ResponseError('This part is not waiting for another supplier (it may have been decided already).', 409, 'nothing_to_decide');
  const { rows: open } = await client.query('SELECT 1 FROM supplier_part_offers WHERE sub_order_id = $1 AND status = ANY($2)', [subOrderId, OPEN]);
  if (open.length) throw new ResponseError('An offer for this part is still open. Wait for the answer or withdraw it first.', 409, 'offer_open');
  const { rows: sup } = await client.query("SELECT id, name, country FROM suppliers WHERE id = $1 AND verification_status = 'verified' AND frozen_at IS NULL", [String(supplierId || '')]);
  if (sup.length === 0) throw new ResponseError('Choose an active supplier.');
  const { rows: used } = await client.query(usedSql, [so.order_id, subOrderId]);
  if (used.some((u) => u.supplier_id === sup[0].id)) throw new ResponseError('This supplier already had this order. Choose another one.');
  if (!sameCountry(sup[0].country, await countryOfSupplier(so.supplier_id, client))) throw new ResponseError('The new supplier must be in the same country as the first one.');
  const rules = await noAnswer.getRules(client);
  const { rows: created } = await client.query(
    `INSERT INTO supplier_part_offers (sub_order_id, order_id, from_supplier_id, supplier_id, respond_by, created_by)
     VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5), $6) RETURNING *`, [subOrderId, so.order_id, so.supplier_id, sup[0].id, rules.waitHours, adminId]);
  await noAnswer.recordEvent(client, { subOrderId, orderId: so.order_id, kind: 'offered', detail: `offered to ${sup[0].name} (does not list it), ${rules.waitHours} hours to answer`, byAdmin: adminId });
  return { offer: { ...created[0], supplier_name: sup[0].name }, hours: rules.waitHours };
}

async function withdrawOffer(client, { offerId, adminId }) {
  const { rows } = await client.query("UPDATE supplier_part_offers SET status = 'withdrawn', decided_by = $2, decided_at = now() WHERE id = $1 AND status = ANY($3) RETURNING *", [offerId, adminId, OPEN]);
  if (rows.length === 0) throw new ResponseError('This offer is no longer open.', 409);
  await noAnswer.recordEvent(client, { subOrderId: rows[0].sub_order_id, orderId: rows[0].order_id, kind: 'offer_withdrawn', detail: 'offer withdrawn', byAdmin: adminId });
  return rows[0];
}

// the supplier's open offers: the part, never a price
async function offersForSupplier(supplierId) {
  const { rows } = await db.query("SELECT * FROM supplier_part_offers WHERE supplier_id = $1 AND status = 'open' AND respond_by > now() ORDER BY respond_by", [supplierId]);
  const out = [];
  for (const o of rows) {
    const lines = await linesOf(db, o.sub_order_id);
    out.push({ id: o.id, orderId: o.order_id, respondBy: o.respond_by, items: lines.map((l) => ({ productId: l.product_id, name: l.name_zh || l.name, nameEn: l.name, oemNumber: l.oem_number, category: l.category, part: l.part, position: l.position, quantity: l.quantity, photo: l.photo })) });
  }
  return out;
}

async function lockOpenOffer(client, offerId, supplierId) {
  const { rows } = await client.query('SELECT * FROM supplier_part_offers WHERE id = $1 FOR UPDATE', [offerId]);
  if (rows.length === 0 || (supplierId && rows[0].supplier_id !== supplierId)) throw new ResponseError('Offer not found', 404);
  return rows[0];
}

// the supplier says yes: { items: [{ productId, price, stock }], shipDays }
async function acceptOffer(client, { offerId, supplierId, items, shipDays }) {
  const offer = await lockOpenOffer(client, offerId, supplierId);
  if (offer.status !== 'open' || new Date(offer.respond_by) <= new Date()) throw new ResponseError('This offer is closed.', 409, 'offer_closed');
  const days = Number(shipDays);
  if (!Number.isInteger(days) || days < 1 || days > 60) throw new ResponseError('Days to ship must be a whole number from 1 to 60.');
  const lines = await linesOf(client, offer.sub_order_id);
  if (!Array.isArray(items) || items.length !== lines.length) throw new ResponseError('Give a price and stock for every item.');
  const currency = await currencyOfSupplier(supplierId, client);
  const prices = []; let total = 0; let oldTotal = 0; let comparable = true;
  for (const l of lines) {
    const it = items.find((x) => x && x.productId === l.product_id);
    const price = Number(it?.price); const stock = Number(it?.stock);
    if (!it || !Number.isFinite(price) || price <= 0 || price > 10000000) throw new ResponseError(`Give a price for ${l.name}.`);
    if (!Number.isInteger(stock) || stock < l.quantity || stock > 1000000) throw new ResponseError(`The stock of ${l.name} must be at least ${l.quantity}.`);
    prices.push({ productId: l.product_id, price: money(price), stock, currency });
    try {
      const cny = currency === 'CNY' ? price : await toCny(price, currency);
      let was = l.supplier_unit_price_cny == null ? null : Number(l.supplier_unit_price_cny);
      if (was != null && l.supplier_currency && l.supplier_currency !== 'CNY') was = await toCny(was, l.supplier_currency);
      if (was == null || !(was > 0)) comparable = false; else { total += cny * l.quantity; oldTotal += was * l.quantity; }
    } catch (err) { if (err instanceof MissingRateError) comparable = false; else throw err; }
  }
  const rules = await noAnswer.getRules(client);
  const pct = comparable && oldTotal > 0 ? Number((((total - oldTotal) / oldTotal) * 100).toFixed(2)) : null;
  const within = pct != null && pct <= rules.maxPriceIncreasePct + 1e-9;
  await client.query('UPDATE supplier_part_offers SET prices = $2, ship_days = $3, increase_pct = $4, answered_at = now() WHERE id = $1', [offerId, JSON.stringify(prices), days, pct]);
  const { rows: s } = await client.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
  if (!within) {      // above the limit, or no first price to compare with: Leap decides
    await client.query("UPDATE supplier_part_offers SET status = 'price_check' WHERE id = $1", [offerId]);
    await noAnswer.recordEvent(client, { subOrderId: offer.sub_order_id, orderId: offer.order_id, kind: 'offer_price_check', detail: `${s[0]?.name} can supply it${pct == null ? ' (no first price to compare with)' : `, ${pct}% above the first supplier`}: Leap decides` });
    return { status: 'price_check', offer: { ...offer, supplier_name: s[0]?.name }, pct };
  }
  const done = await completeOffer(client, { ...offer, prices, ship_days: days }, 'automatic');
  return { status: 'accepted', offer: { ...offer, supplier_name: s[0]?.name }, pct, ...done };
}

// the new supplier's own product for each item: their existing one (same OEM number and position) updated, or a copy (with photos, fitment, details), live at once
async function productFor(client, supplierId, line, price) {
  const { rows: mine } = await client.query(
    'SELECT id FROM products WHERE supplier_id = $1 AND oem_number = $2 AND COALESCE(position, \'\') = COALESCE($3, \'\') AND deleted_at IS NULL ORDER BY (status = \'active\') DESC, created_at DESC LIMIT 1',
    [supplierId, line.oem_number, line.position]);
  if (mine.length) {
    await client.query("UPDATE products SET price = $2, currency_code = $3, stock_quantity = $4, status = 'active', went_live_at = COALESCE(went_live_at, now()), went_live_by = COALESCE(went_live_by, 'offer') WHERE id = $1", [mine[0].id, price.price, price.currency, price.stock]);
    return { id: mine[0].id, copied: false };
  }
  const id = `p_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  await client.query(
    `INSERT INTO products (id, supplier_id, name, category, price, currency_code, stock_quantity, status, name_zh, description, description_zh, part, position, oem_number, name_ar, description_ar,
                           weight_kg, length_cm, width_cm, height_cm, low_stock_threshold, brand_id, video_url, video_muted, went_live_at, went_live_by)
     SELECT $2, $3, name, category, $4, $5, $6, 'active', name_zh, description, description_zh, part, position, oem_number, name_ar, description_ar,
            weight_kg, length_cm, width_cm, height_cm, low_stock_threshold, brand_id, video_url, video_muted, now(), 'offer'
     FROM products WHERE id = $1`, [line.product_id, id, supplierId, price.price, price.currency, price.stock]);
  await client.query('INSERT INTO product_images (product_id, url, sort_order) SELECT $2, url, sort_order FROM product_images WHERE product_id = $1 ORDER BY sort_order, id', [line.product_id, id]);
  await client.query('INSERT INTO product_fitment (product_id, vehicle_id) SELECT $2, vehicle_id FROM product_fitment WHERE product_id = $1', [line.product_id, id]);
  await client.query('INSERT INTO product_fitment_entries (product_id, generation_id, year, engine_id, transmission_id) SELECT $2, generation_id, year, engine_id, transmission_id FROM product_fitment_entries WHERE product_id = $1', [line.product_id, id]);
  await client.query('INSERT INTO product_attributes (product_id, attribute_name, attribute_value) SELECT $2, attribute_name, attribute_value FROM product_attributes WHERE product_id = $1', [line.product_id, id]);
  return { id, copied: true };
}

// the part moves to the new supplier and is accepted for them (they already said yes)
async function completeOffer(client, offer, by) {
  const { rows } = await client.query('SELECT * FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [offer.sub_order_id]);
  const so = rows[0]; const kind = so && kindOf(so);
  if (!kind) throw new ResponseError('This part was decided in the meantime.', 409, 'nothing_to_decide');
  const lines = await linesOf(client, offer.sub_order_id);
  const prices = typeof offer.prices === 'string' ? JSON.parse(offer.prices) : offer.prices;
  const mapping = []; const products = [];
  for (const l of lines) {
    const p = await productFor(client, offer.supplier_id, l, prices.find((x) => x.productId === l.product_id));
    mapping.push({ productId: l.product_id, alternativeProductId: p.id }); products.push(p);
  }
  let moved; let newSubOrderId;
  if (kind === 'unanswered') {
    moved = await noAnswer.moveSubOrder(client, { subOrderId: so.id, mapping, byAdmin: by === 'automatic' ? null : by });
    newSubOrderId = moved.newSubOrderId;
  } else {
    const r = await require('./decisions').decide(client, { subOrderId: so.id, decision: 'move', items: mapping, adminId: by });
    moved = r; newSubOrderId = r.moved.newSubOrderId;
  }
  await client.query("UPDATE supplier_sub_orders SET status = 'preparing', accepted_at = now(), final_try = false WHERE id = $1", [newSubOrderId]);
  await client.query('UPDATE supplier_sub_orders SET pick_by = NULL WHERE id = $1', [so.id]);
  await client.query("UPDATE supplier_part_offers SET status = 'accepted', new_sub_order_id = $2, decided_by = $3, decided_at = now() WHERE id = $1", [offer.id, newSubOrderId, by]);
  const { rows: s } = await client.query('SELECT name FROM suppliers WHERE id = $1', [offer.supplier_id]);
  await noAnswer.recordEvent(client, { subOrderId: newSubOrderId, orderId: offer.order_id, kind: 'offer_accepted', detail: `${s[0]?.name} accepted Leap's offer (ships in ${offer.ship_days} days); ${products.filter((p) => p.copied).length ? 'the part was added to their products' : 'their product was updated'}`, byAdmin: by === 'automatic' ? null : by });
  return { newSubOrderId, kind, moved, products };
}

// Leap's answer to a price above the limit
async function decidePriceCheck(client, { offerId, adminId, accept }) {
  const offer = await lockOpenOffer(client, offerId);
  if (offer.status !== 'price_check') throw new ResponseError('This offer is not waiting for a price check.', 409);
  if (accept) return { status: 'accepted', offer, ...(await completeOffer(client, offer, adminId)) };
  await client.query("UPDATE supplier_part_offers SET status = 'declined', decided_by = $2, decided_at = now() WHERE id = $1", [offerId, adminId]);
  await noAnswer.recordEvent(client, { subOrderId: offer.sub_order_id, orderId: offer.order_id, kind: 'offer_declined', detail: 'Leap did not accept the price', byAdmin: adminId });
  return { status: 'declined', offer };
}

async function declineOffer(client, { offerId, supplierId }) {
  const offer = await lockOpenOffer(client, offerId, supplierId);
  if (offer.status !== 'open') throw new ResponseError('This offer is closed.', 409, 'offer_closed');
  await client.query("UPDATE supplier_part_offers SET status = 'declined', answered_at = now() WHERE id = $1", [offerId]);
  const { rows: s } = await client.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
  await noAnswer.recordEvent(client, { subOrderId: offer.sub_order_id, orderId: offer.order_id, kind: 'offer_declined', detail: `${s[0]?.name} cannot supply it` });
  return { offer: { ...offer, supplier_name: s[0]?.name } };
}

// ---- the notices, after the commit (never undo the action)
async function announce(kind, r) {
  try {
    const orderId = r.offer.order_id; const name = r.offer.supplier_name || 'The supplier';
    if (kind === 'created') await notifySupplierUsers(r.offer.supplier_id, words.supplierOffer(orderId, r.hours), orderId);
    else if (kind === 'withdrawn') await notifySupplierUsers(r.offer.supplier_id, words.supplierOfferClosed(orderId), orderId);
    else if (kind === 'declined') await noAnswer.tellAdmins('failure', words.adminDeclined(orderId, name), orderId);
    else if (kind === 'expired') await noAnswer.tellAdmins('failure', words.adminExpired(orderId, name), orderId);
    else if (kind === 'price_check') await noAnswer.tellAdmins('failure', words.adminPriceCheck(orderId, name, r.pct == null ? '?' : r.pct), orderId);
    else if (kind === 'price_declined') await notifySupplierUsers(r.offer.supplier_id, words.supplierOfferClosed(orderId), orderId);
    else if (kind === 'accepted') {
      await notifySupplierUsers(r.offer.supplier_id, words.supplierOfferDone(orderId), orderId);
      if (r.kind === 'unanswered') { const m = r.moved; const { rows } = await db.query('SELECT buyer_id FROM orders WHERE id = $1', [orderId]); if (rows[0]?.buyer_id) await require('../notifications/helpers').createNotification({ userId: rows[0].buyer_id, type: 'order_status', ...noAnswer.words.buyerMoved(orderId), linkType: 'order', linkId: orderId }); await notifySupplierUsers(m.oldSupplierId, noAnswer.words.oldSupplierMoved(orderId), orderId); }
      else { const { rows } = await db.query('SELECT buyer_id FROM orders WHERE id = $1', [orderId]); if (rows[0]?.buyer_id) await require('../notifications/helpers').createNotification({ userId: rows[0].buyer_id, type: 'order_status', ...require('./helpers').messages.partReassigned(orderId), linkType: 'order', linkId: orderId }); if (r.moved?.decision === 'move' && r.moved.so?.status === 'pending') await notifySupplierUsers(r.moved.supplierId, require('./decisions').words.supplierMoved(orderId), orderId); }
      await noAnswer.tellAdmins('info', words.adminAccepted(orderId, name), orderId);
    }
  } catch (err) { console.error('[part-offers] notices failed (non-fatal):', err.message); }
}

// ---- the scheduled check (every 15 minutes; safe to run twice: each step claims its rows first)
async function inTransaction(fn) {
  const client = await db.getPool().connect();
  try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r; }
  catch (err) { await client.query('ROLLBACK'); throw err; }
  finally { client.release(); }
}

async function checkOffers(now = new Date()) {
  const done = { expired: 0, cancelled: 0 };
  const { rows: expired } = await db.query(
    `UPDATE supplier_part_offers o SET status = 'expired' FROM suppliers s WHERE s.id = o.supplier_id AND o.status = 'open' AND o.respond_by <= $1 RETURNING o.*, s.name AS supplier_name`, [now]);
  for (const o of expired) {
    await noAnswer.recordEvent(db, { subOrderId: o.sub_order_id, orderId: o.order_id, kind: 'offer_expired', detail: `${o.supplier_name} did not answer the offer in time` });
    await announce('expired', { offer: o }); done.expired++;
  }
  // "Ask me" with no supplier picked in time: cancelled and refunded, as before
  const { rows: due } = await db.query(
    `UPDATE supplier_sub_orders so SET pick_by = NULL WHERE so.pick_by IS NOT NULL AND so.pick_by <= $1
       AND NOT EXISTS (SELECT 1 FROM supplier_part_offers o WHERE o.sub_order_id = so.id AND o.status = ANY($2)) RETURNING so.*`, [now, OPEN]);
  for (const so of due) {
    try {
      const kind = kindOf(so);
      if (kind === 'unanswered') {
        const result = await inTransaction((c) => noAnswer.cancelForRefund(c, { subOrderId: so.id }));
        await noAnswer.announceCancel(result, { tellBuyer: false });
        await noAnswer.refundAfterCancel(result);
      } else if (kind === 'refused') {
        const { rows: lines } = await db.query('SELECT oli.quantity, oli.unit_price, p.name FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = $1', [so.id]);
        const amount = money(lines.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0));
        await db.query("UPDATE supplier_sub_orders SET refund_needed_amount = $2, refund_status = 'pending' WHERE id = $1", [so.id, amount]);
        await noAnswer.recordEvent(db, { subOrderId: so.id, orderId: so.order_id, kind: 'cancelled_refund', detail: `no supplier was picked in time: refund $${amount.toFixed(2)} needed` });
        const { rows: order } = await db.query('SELECT * FROM orders WHERE id = $1', [so.order_id]);
        await noAnswer.refundAfterCancel({ order: order[0], supplierId: so.supplier_id, amount, items: lines.map((l) => l.name).join(', '), subOrderId: so.id });
      } else continue;
      done.cancelled++;
    } catch (err) { console.error('[part-offers] cancel after the pick time failed (non-fatal):', err.message); }
  }
  return done;
}

// step 4 "If nobody has the part" = "Ask me": Leap has pick_wait_hours to offer it to a supplier
async function askToPick(subOrderId, orderId, rules) {
  await db.query('UPDATE supplier_sub_orders SET pick_by = now() + make_interval(hours => $2) WHERE id = $1', [subOrderId, rules.pickWaitHours]);
  await noAnswer.recordEvent(db, { subOrderId, orderId, kind: 'asked_admin', detail: `nobody in the same country lists it: Leap has ${rules.pickWaitHours} hours to offer it to a supplier` });
  await noAnswer.tellAdmins('failure', words.adminPickNow(orderId, rules.pickWaitHours), orderId);
}

module.exports = { OPEN, words, kindOf, offerSuppliers, createOffer, withdrawOffer, offersForSupplier, acceptOffer, declineOffer, decidePriceCheck, completeOffer, checkOffers, askToPick, announce, publicOffer, inTransaction };
