// patch-account-delete-steps: what a buyer must finish before deleting their account (step 1, "Finish these first").
//  - an order still on its way: not cancelled, placed in the last 120 days, with a part not delivered yet and no return case
//    (an order with a return case is shown by its return below). Older ones never block, so an order that was never marked
//    delivered cannot lock an account for ever;
//  - a return still open, or one whose refund is not paid yet (waiting for the part, pending or failed).
// The same check runs again on the server when the account is deleted, so the app cannot skip it.
const db = require('../../../db/pool');

const REASONS = ['cheaper_elsewhere', 'slow_delivery', 'no_longer_needed', 'too_many_messages', 'other'];

async function deletionBlockers(userId) {
  const { rows: orders } = await db.query(
    `SELECT o.id, o.placed_at,
            bool_or(hs.status = 'shipped_to_buyer') AS shipped
       FROM orders o
       JOIN supplier_sub_orders so ON so.order_id = o.id AND so.status <> 'cancelled'
       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
      WHERE o.buyer_id = $1
        AND o.status <> 'cancelled'
        AND o.placed_at > now() - interval '120 days'
        AND NOT EXISTS (SELECT 1 FROM return_cases rc WHERE rc.order_id = o.id)
      GROUP BY o.id, o.placed_at
     HAVING bool_or(hs.status IS DISTINCT FROM 'delivered')
      ORDER BY o.placed_at DESC
      LIMIT 20`,
    [userId]
  );
  const { rows: returns } = await db.query(
    `SELECT id, order_id, status, refund_status
       FROM return_cases
      WHERE buyer_id = $1
        AND (status IN ('awaiting', 'in_progress')
             OR (status IN ('approved', 'completed') AND refund_status IN ('waiting_part', 'pending', 'failed')))
      ORDER BY id DESC
      LIMIT 20`,
    [userId]
  );
  return [
    ...orders.map((o) => ({ kind: 'order', id: o.id, shipped: Boolean(o.shipped) })),
    ...returns.map((r) => ({
      kind: 'return', id: String(r.id), orderId: r.order_id,
      refundPending: ['approved', 'completed'].includes(r.status),
    })),
  ];
}

module.exports = { deletionBlockers, REASONS };
