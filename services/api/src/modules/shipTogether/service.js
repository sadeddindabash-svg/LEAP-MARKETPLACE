// patch-ship-together (migration 217): "Wait and ship together", for real.
//   Offered only when the cart has parts from 2 or more suppliers and EVERY one of them is in China (they all go through the China hub).
//   At the hub, the parcels of such an order are held after inspection: "Confirm packed" waits until every parcel of the order is at the
//   hub; then the staff pack them in one box and ship them with the same tracking number.
//   A parcel that drops out (its part cancelled, or the parcel flagged) frees the others. An admin can free them too ("Ship what is here
//   now"); the admin is told once when an order has waited 7 days for its last parcel.
const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');

const WAIT_DAYS = 7;
const CHINA = new Set(['china', 'cn', 'chn', 'prc', '中国', "people's republic of china", 'peoples republic of china', 'mainland china']);
const isChina = (country) => CHINA.has(String(country || '').trim().toLowerCase());

// a parcel is AT the hub from "received" on; these mean it will not come (or not as it is): the others are not held for it
const AT_HUB = ['received', 'opened', 'inspected', 'packed', 'shipped_to_buyer'];
const DROPPED = ['flagged', 'returned_to_supplier', 'discarded_at_hub'];

/** Can these parts wait and ship together? { suppliers, countries: [{ en, ar }], allowed } (allowed: 2+ suppliers, all in China). */
async function checkProducts(productIds, q = db) {
  const ids = [...new Set((productIds || []).map(String).filter(Boolean))].slice(0, 200);
  if (ids.length === 0) return { suppliers: 0, countries: [], allowed: false };
  const { rows } = await q.query(
    `SELECT DISTINCT p.supplier_id, COALESCE(NULLIF(trim(s.country), ''), '?') AS en, s.country_ar AS ar
     FROM products p JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ANY($1::text[])`, [ids]);
  const suppliers = new Set(rows.map((r) => r.supplier_id)).size;
  const byKey = new Map();
  for (const r of rows) if (!byKey.has(r.en.toLowerCase())) byKey.set(r.en.toLowerCase(), { en: r.en, ar: r.ar || null });
  const countries = [...byKey.values()];
  return { suppliers, countries, allowed: suppliers > 1 && countries.length === 1 && isChina(countries[0].en) };
}

/** The latest delivery date of these parts for the buyer's country ("YYYY-MM-DD"), or null when a part has no estimate. */
async function latestDate(productIds, destinationIsoCode) {
  const catalog = require('../catalog/routes');
  const { rows } = await db.query('SELECT * FROM products WHERE id = ANY($1::text[])', [[...new Set(productIds)]]);
  let maxDays = null;
  for (const r of rows) {
    let dto = catalog.toBuyerProductDto(r, 'en');
    dto = await catalog.attachSupplierSignals(dto, r.supplier_id);
    dto = await catalog.attachDeliveryEstimate(dto, destinationIsoCode);
    if (dto.estimatedDeliveryDays == null) return null;
    const days = Number(dto.estimatedDeliveryDays) + (Number(dto.estimatedDeliveryRange) || 0);      // the end of a "24–27 Dec" range
    if (maxDays === null || days > maxDays) maxDays = days;
  }
  if (maxDays === null) return null;
  const d = new Date(Date.now() + maxDays * 86400000);
  return d.toISOString().slice(0, 10);
}

/**
 * Where a ship-together order stands, or null when the order is not one.
 * { by, released, total, here, waitingFor: [supplier names], allHere, held, firstHereAt }
 *   held: the parcels at the hub must wait (not released, none dropped out, not all here yet)
 */
async function statusOf(orderId, q = db) {
  const { rows: [o] } = await q.query("SELECT id, wait_for_all_shipments, to_char(together_by, 'YYYY-MM-DD') AS together_by, together_released_at FROM orders WHERE id = $1", [orderId]);
  if (!o || !o.wait_for_all_shipments) return null;
  const { rows: parts } = await q.query(
    `SELECT so.id, so.status, so.direct_ship, s.name AS supplier_name, s.country, hs.status AS hub_status,
            (SELECT MIN(e.created_at) FROM hub_shipment_events e WHERE e.shipment_id = hs.id AND e.step = 'received') AS received_at
     FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
     WHERE so.order_id = $1 ORDER BY so.id`, [orderId]);
  if (parts.length < 2 || !parts.every((p) => isChina(p.country))) return null;      // never "together" across countries (as before)
  const live = parts.filter((p) => p.status !== 'cancelled');
  const dropped = live.some((p) => DROPPED.includes(p.hub_status) || p.direct_ship);
  const isHere = (p) => AT_HUB.includes(p.hub_status);
  const here = live.filter(isHere).length;
  const total = live.length;
  const released = Boolean(o.together_released_at) || dropped || total < 2;
  const times = live.map((p) => p.received_at).filter(Boolean).map((t) => new Date(t).getTime());
  return {
    by: o.together_by || null,
    released, releasedAt: o.together_released_at || null,
    total, here, allHere: total > 0 && here === total,
    waitingFor: live.filter((p) => !isHere(p)).map((p) => p.supplier_name),
    held: !released && here < total,
    firstHereAt: times.length ? new Date(Math.min(...times)).toISOString() : null,
  };
}

/** For a hub parcel: may it be packed now? { ok } or { ok: false, error, code } */
async function packCheck(client, shipment) {
  const { rows: [so] } = await client.query('SELECT order_id FROM supplier_sub_orders WHERE id = $1', [shipment.sub_order_id]);
  if (!so) return { ok: true };
  const st = await statusOf(so.order_id, client);
  if (!st || !st.held) return { ok: true };
  const waiting = st.total - st.here;
  return {
    ok: false, code: 'ship_together_waiting',
    error: `The buyer asked for one delivery: keep this parcel on the hold shelf until the other ${waiting === 1 ? 'parcel arrives' : `${waiting} parcels arrive`} (${st.waitingFor.join(', ')}). 买家要求合并发货：请等待其他包裹到齐后再打包。`,
  };
}

/** "Ship what is here now" (admin): the parcels at the hub stop waiting; the buyer is told. */
async function release(orderId, req) {
  const { rows } = await db.query(
    'UPDATE orders SET together_released_at = now() WHERE id = $1 AND wait_for_all_shipments AND together_released_at IS NULL RETURNING buyer_id', [orderId]);
  if (rows.length === 0) return false;
  try {
    await require('../audit/helpers').logAdminAction(req, 'ship_together_released', 'order', orderId);
  } catch (err) { console.warn('[ship-together] audit (non-fatal):', err.message); }
  if (rows[0].buyer_id) {
    try {
      await createNotification({
        userId: rows[0].buyer_id, type: 'order_status', linkType: 'order', linkId: orderId,
        title: 'Some of your parts are on their way first',
        body: `Order ${orderId}: some parts are taking longer, so we are sending the ones that are ready now. The rest will follow.`,
        titleAr: 'بعض قطعك في الطريق أولاً',
        bodyAr: `الطلب ${orderId}: بعض القطع تتأخر، لذلك نرسل لك الجاهزة الآن، والباقي يتبعها.`,
      });
    } catch (err) { console.warn('[ship-together] buyer notice (non-fatal):', err.message); }
  }
  return true;
}

/** Orders whose first parcel has waited WAIT_DAYS at the hub for the last one: the admins are told once. */
async function checkLate() {
  const { rows } = await db.query(
    `SELECT o.id FROM orders o WHERE o.wait_for_all_shipments AND o.together_released_at IS NULL AND o.together_alerted_at IS NULL
       AND o.status NOT IN ('cancelled', 'delivered') AND o.placed_at > now() - interval '120 days'`);
  let told = 0;
  for (const { id } of rows) {
    try {
      const st = await statusOf(id);
      if (!st || !st.held || !st.firstHereAt) continue;
      if (Date.now() - new Date(st.firstHereAt).getTime() < WAIT_DAYS * 86400000) continue;
      const claimed = await db.query('UPDATE orders SET together_alerted_at = now() WHERE id = $1 AND together_alerted_at IS NULL RETURNING id', [id]);
      if (claimed.rows.length === 0) continue;
      await require('../orderResponse/noAnswer').notifyAdmins({
        title: `Ship together: order ${id} has waited ${WAIT_DAYS} days`,
        body: `${st.here} of ${st.total} parcels are at the hub, waiting for ${st.waitingFor.join(', ')}. Open the order to chase the supplier, cancel that part, or press "Ship what is here now".`,
      }, id);
      told += 1;
    } catch (err) {
      console.error(`[ship-together] check of ${id} failed (non-fatal):`, err.message);
    }
  }
  return told;
}

function startScheduledCheck() {
  const tick = () => checkLate().catch((err) => console.error('[ship-together] check failed (non-fatal, will retry):', err.message));
  setTimeout(tick, 90 * 1000);
  setInterval(tick, 60 * 60 * 1000);      // every hour
}

module.exports = { WAIT_DAYS, isChina, checkProducts, latestDate, statusOf, packCheck, release, checkLate, startScheduledCheck };
