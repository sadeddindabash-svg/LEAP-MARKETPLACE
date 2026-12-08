// patch-hub-family-green: where a flagged parcel's story stands, for the hub's colours (green / red / yellow, mockup "Hub parcel colours").
//   familyDelivered     a parcel of the same order (the same supplier) was delivered: the replacement, or the order itself. The flagged one is done too.
//   flagOpen            the flag still needs someone: not decided yet, or decided but the part is not yet returned / discarded at the hub.
//   replacementPending  decided: a replacement is on its way (and nothing is left for the hub to do with the old part).
//   refunded            decided: the buyer is refunded.
// Only parcels that are flagged, returned to the supplier or discarded get these; every other parcel keeps its own step.
const RED = ['flagged', 'returned_to_supplier', 'discarded_at_hub'];
const WAITING = ['awaiting_supplier', 'awaiting_admin'];

const FAMILY_SQL = `
  SELECT hs.id, hs.status, hs.resolved_at, hs.resolution,
         fcx.status AS fc_status, fcx.outcome AS fc_outcome, fcx.hub_return AS fc_hub_return,
         fcx.replacement_delivered_at AS fc_repl_delivered_at, fcx.replacement_order_id AS fc_repl_order_id,
         sib.order_id AS sib_order_id
  FROM hub_shipments hs
  JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
  JOIN orders o ON o.id = so.order_id
  LEFT JOIN LATERAL (SELECT fc.* FROM fault_cases fc WHERE fc.shipment_id = hs.id ORDER BY fc.created_at DESC, fc.id DESC LIMIT 1) fcx ON true
  LEFT JOIN LATERAL (
    SELECT so2.order_id FROM hub_shipments h2
    JOIN supplier_sub_orders so2 ON so2.id = h2.sub_order_id
    JOIN orders o2 ON o2.id = so2.order_id
    WHERE h2.id <> hs.id AND h2.status = 'delivered' AND so2.supplier_id = so.supplier_id
      AND COALESCE(o2.replacement_of, o2.id) = COALESCE(o.replacement_of, o.id)
    ORDER BY h2.updated_at DESC LIMIT 1
  ) sib ON hs.status = ANY($2::text[])
  WHERE hs.id = ANY($1::int[]) AND hs.status = ANY($2::text[])`;      // patch-hub-light-photos: only the parcels whose colour depends on it

function toFamily(r) {
  if (!RED.includes(r.status)) return { familyDelivered: false, familyDeliveredOrderId: null, flagOpen: false, replacementPending: false, refunded: false };
  const familyDelivered = Boolean(r.fc_repl_delivered_at || r.sib_order_id);
  const decided = r.fc_status ? !WAITING.includes(r.fc_status) : Boolean(r.resolved_at);
  const partWaiting = Boolean(r.fc_status) && decided && r.fc_status !== 'completed' && !r.fc_hub_return;
  return {
    familyDelivered,
    familyDeliveredOrderId: familyDelivered ? (r.fc_repl_delivered_at && r.fc_repl_order_id) || r.sib_order_id || null : null,
    flagOpen: !familyDelivered && (!decided || partWaiting),
    replacementPending: !familyDelivered && decided && (r.fc_outcome === 'replacement' || r.resolution === 'replacement_requested'),
    refunded: r.fc_outcome === 'refund' || r.resolution === 'fault_refund',
  };
}

// one query for many parcels: a Map of parcel id -> the fields above
async function parcelFamily(client, ids) {
  const out = new Map();
  const list = (ids || []).map(Number).filter(Number.isInteger);
  if (!list.length) return out;
  const { rows } = await client.query(FAMILY_SQL, [list, RED]);
  rows.forEach((r) => out.set(Number(r.id), toFamily(r)));
  return out;
}

module.exports = { parcelFamily, toFamily, RED };
