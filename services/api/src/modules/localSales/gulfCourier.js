// patch-gulf-courier (migration 197): Saudi → Gulf orders go with LEAP's courier, and LEAP pays the courier.
// After LEAP approves the photos of a Gulf part, the admin is told to book the pickup with LEAP's courier account (on the courier's website),
// then types the courier, tracking number, pickup day and (when known) the courier's cost on the order page. The supplier is told straight
// away; the tracking number is saved on the part, so the supplier's "Mark shipped" (handed to the courier) needs nothing typed. The courier's
// cost goes into Shipping costs (hub_parcel_costs, the same report the hubs fill), so Profits compares it with what the buyer paid for shipping.
// The supplier's payout never changes: it is always the price they typed.
const db = require('../../../db/pool');
const { isoCodeForName } = require('../shared/countries');

const COURIERS = ['Aramex', 'SMSA', 'DHL Express', 'Other'];
class GulfCourierError extends Error { constructor(message, status = 400, code) { super(message); this.status = status; this.code = code; } }

/** A Gulf part: its supplier is in a country with Local sales ON and a route, and the order goes to one of that route's countries. Else null. */
async function gulfPartOf(subOrderId, client = db) {
  const { rows } = await client.query(
    `SELECT so.id, so.order_id, so.supplier_id, so.status, so.direct_ship, so.tracking_number, s.name AS supplier_name, l.iso_code AS from_iso, l.currency_code AS from_currency,
            oa.country, oa.country_en
     FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id
     JOIN local_sale_rules l ON l.enabled AND lower(trim(l.country_name)) = lower(trim(s.country))
     JOIN export_route_settings rs ON rs.from_iso = l.iso_code
     LEFT JOIN order_addresses oa ON oa.order_id = so.order_id
     WHERE so.id = $1`, [subOrderId]);
  const r = rows[0];
  if (!r || !r.direct_ship) return null;
  const to = isoCodeForName(r.country_en || r.country || '');
  if (!to || to === r.from_iso) return null;
  const { rows: c } = await client.query('SELECT to_iso, country_name FROM export_route_countries WHERE from_iso = $1 AND to_iso = $2', [r.from_iso, to]);
  if (!c.length) return null;
  return { subOrderId: r.id, orderId: r.order_id, supplierId: r.supplier_id, supplierName: r.supplier_name, status: r.status, trackingNumber: r.tracking_number,
    fromIso: r.from_iso, fromCurrency: r.from_currency, toIso: to, toCountry: c[0].country_name };
}

const day = (d) => (d ? (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10)) : null);
const toBooking = (b) => (b ? { courier: b.courier, trackingNumber: b.tracking_number, pickupOn: day(b.pickup_on), costSar: b.cost_amount != null ? Number(b.cost_amount) : null,
  bookedAt: b.booked_at, bookedByName: b.booked_by_name || null } : null);

/** For the admin's order page: null when the part is not a Gulf part. */
async function adminView(subOrderId) {
  const part = await gulfPartOf(subOrderId);
  if (!part) return null;
  const { rows: hs } = await db.query('SELECT id, status FROM hub_shipments WHERE sub_order_id = $1', [subOrderId]);
  const { rows: bk } = await db.query('SELECT g.*, u.name AS booked_by_name FROM gulf_shipments g LEFT JOIN users u ON u.id = g.booked_by WHERE g.sub_order_id = $1', [subOrderId]);
  // what the buyer paid for shipping (the shipping lines of the price, kept on each order line at checkout), in the supplier country's money
  const { rows: pl } = await db.query('SELECT COALESCE(SUM(COALESCE(shipping_planned_usd, 0) * quantity), 0) AS usd FROM order_line_items WHERE sub_order_id = $1', [subOrderId]);
  const { rows: fx } = await db.query('SELECT rate FROM fx_rates WHERE currency_pair = $1', [`USD_${part.fromCurrency}`]);
  const rate = fx[0] ? Number(fx[0].rate) : null;
  return {
    ...part, couriers: COURIERS, currency: part.fromCurrency,
    photosApproved: Boolean(hs[0]), shipmentStatus: hs[0] ? hs[0].status : null,
    shippingPaid: rate ? Math.round(Number(pl[0].usd) * rate * 100) / 100 : null,
    booking: toBooking(bk[0]),
  };
}

/** For the supplier's order: { toCountry, booked, courier, trackingNumber, pickupOn } or null. */
async function supplierView(subOrderId) {
  const part = await gulfPartOf(subOrderId);
  if (!part) return null;
  const { rows } = await db.query('SELECT * FROM gulf_shipments WHERE sub_order_id = $1', [subOrderId]);
  const b = rows[0];
  return { toCountry: part.toCountry, booked: Boolean(b), courier: b ? b.courier : null, trackingNumber: b ? b.tracking_number : null, pickupOn: b ? day(b.pickup_on) : null };
}

/** Saves (or corrects) the booking; the courier's cost, when given, goes into Shipping costs. Tells the supplier after it is saved. */
async function book({ adminId, subOrderId, body }) {
  const b = body || {};
  const courier = String(b.courier || '').trim();
  if (!COURIERS.includes(courier)) throw new GulfCourierError(`Courier must be one of: ${COURIERS.join(', ')}.`);
  const tracking = String(b.trackingNumber || '').replace(/\s/g, '');
  if (tracking.length < 4 || tracking.length > 60 || !/^[A-Za-z0-9-]+$/.test(tracking)) throw new GulfCourierError('Enter the tracking number (4 to 60 letters or digits).');
  const pickupOn = String(b.pickupOn || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupOn) || Number.isNaN(new Date(`${pickupOn}T00:00:00Z`).getTime())) throw new GulfCourierError('Enter the pickup day.');
  let cost = null;
  if (b.costSar !== undefined && b.costSar !== null && b.costSar !== '') {
    cost = Number(b.costSar);
    if (!Number.isFinite(cost) || cost <= 0 || cost > 100000) throw new GulfCourierError("The courier's cost must be a number above 0 (or leave it empty for now).");
    cost = Math.round(cost * 100) / 100;
  }
  const client = await db.getPool().connect();
  let part; let first = false;
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM supplier_sub_orders WHERE id = $1 FOR UPDATE', [subOrderId]);
    part = await gulfPartOf(subOrderId, client);
    if (!part) throw new GulfCourierError('This part does not go to a Gulf buyer.', 404, 'not_gulf');
    if (['cancelled', 'refused'].includes(part.status)) throw new GulfCourierError('This part is cancelled.', 409, 'cancelled');
    const { rows: hs } = await client.query('SELECT id, status FROM hub_shipments WHERE sub_order_id = $1 FOR UPDATE', [subOrderId]);
    if (!hs.length) throw new GulfCourierError('Approve the inspection photos first, then book the courier.', 409, 'photos_not_approved');
    if (hs[0].status === 'delivered') throw new GulfCourierError('This parcel is already delivered.', 409, 'delivered');
    const { rows: had } = await client.query('SELECT sub_order_id FROM gulf_shipments WHERE sub_order_id = $1', [subOrderId]);
    first = had.length === 0;
    await client.query(
      `INSERT INTO gulf_shipments (sub_order_id, courier, tracking_number, pickup_on, cost_amount, cost_currency, booked_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (sub_order_id) DO UPDATE SET courier = EXCLUDED.courier, tracking_number = EXCLUDED.tracking_number, pickup_on = EXCLUDED.pickup_on,
         cost_amount = EXCLUDED.cost_amount, cost_currency = EXCLUDED.cost_currency, updated_at = now(), updated_by = $7`,
      [subOrderId, courier, tracking, pickupOn, cost, part.fromCurrency, adminId || null]);
    // the supplier's "Mark shipped" uses this number (they only hand the parcel to the courier)
    if (part.status !== 'shipped') await client.query('UPDATE supplier_sub_orders SET tracking_number = $2 WHERE id = $1', [subOrderId, tracking]);
    if (cost != null) {
      const pc = require('../parcelCosts/service');
      const rate = await pc.rateToUsd(client, part.fromCurrency);
      const amountUsd = Math.round(cost * rate * 100) / 100;
      const planned = await pc.plannedFor(client, hs[0].id);
      const result = pc.classify(planned.usd, amountUsd);
      // typed by an admin: nothing waits for another admin (an "over" is already approved)
      const state = result === 'over' ? 'approved' : 'cleared';
      await client.query(
        `INSERT INTO hub_parcel_costs (shipment_id, amount, currency, rate_to_usd, amount_usd, planned_usd, planned_estimated, carrier, result, state, entered_by, decided_by, decided_at, admin_note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $10 = 'approved' THEN $11 END, CASE WHEN $10 = 'approved' THEN now() END, 'Gulf courier, paid by LEAP')
         ON CONFLICT (shipment_id) DO UPDATE SET amount = EXCLUDED.amount, currency = EXCLUDED.currency, rate_to_usd = EXCLUDED.rate_to_usd, amount_usd = EXCLUDED.amount_usd,
           planned_usd = EXCLUDED.planned_usd, planned_estimated = EXCLUDED.planned_estimated, carrier = EXCLUDED.carrier, result = EXCLUDED.result, state = EXCLUDED.state,
           entered_by = EXCLUDED.entered_by, entered_at = now(), decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at, admin_note = EXCLUDED.admin_note`,
        [hs[0].id, cost, part.fromCurrency, rate, amountUsd, planned.usd, planned.estimated, courier, result, state, adminId || null]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  // after the booking is saved, best-effort: the supplier's notice and the order history never undo it
  const when = new Date(`${pickupOn}T12:00:00Z`);
  const en = when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const ar = when.toLocaleDateString('ar-SA-u-ca-gregory', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const msg = {
    title: first ? `Courier booked: order ${part.orderId}` : `Courier booking changed: order ${part.orderId}`,
    body: `${courier} collects this parcel on ${en}. Tracking number ${tracking}. Write the order number on the box and hand it to the courier, then press "Mark as shipped". LEAP pays the courier.`,
    titleAr: first ? `تم حجز الشحن: الطلب ${part.orderId}` : `تغيّر موعد الشحن: الطلب ${part.orderId}`,
    bodyAr: `ستستلم ${courier} هذا الطرد يوم ${ar}. رقم التتبع ${tracking}. اكتب رقم الطلب على الصندوق وسلّمه للمندوب، ثم اضغط "تعليم كمشحون". LEAP تدفع أجرة الشحن.`,
  };
  try { await require('../orderResponse/helpers').notifySupplierUsers(part.supplierId, msg, part.orderId); } catch (err) { console.warn('[gulf-courier] supplier notice (non-fatal):', err.message); }
  try { await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId: part.subOrderId, orderId: part.orderId, kind: 'gulf_courier', detail: `Gulf courier ${first ? 'booked' : 'changed'}: ${courier} ${tracking}, pickup ${pickupOn}${cost != null ? `, cost ${cost} ${part.fromCurrency}` : ''}`, byAdmin: adminId }); } catch (err) { /* the history is best-effort */ }
  return adminView(subOrderId);
}

/** After LEAP approves the photos of a Gulf part: every admin is told straight away to book the pickup (best-effort). */
async function tellAdminsToBook(part) {
  try {
    const { createNotification } = require('../notifications/helpers');
    const { rows } = await db.query("SELECT id FROM users WHERE role = 'admin'");
    for (const u of rows) {
      await createNotification({ userId: u.id, type: 'supplier_message', title: `Book the courier: order ${part.orderId} to ${part.toCountry}`,
        body: `The photos are approved. Book the pickup from ${part.supplierName} with LEAP's courier account, then type the tracking number on the order page.`, linkType: 'order', linkId: part.orderId });
    }
  } catch (err) { console.warn('[gulf-courier] admin notice (non-fatal):', err.message); }
}

module.exports = { COURIERS, GulfCourierError, gulfPartOf, adminView, supplierView, book, tellAdminsToBook };
