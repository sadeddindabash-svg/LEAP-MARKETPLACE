// patch-supplier-page (admin, Suppliers > a supplier): what the redesigned supplier page needs beyond GET /supplier/:id.
//   stats     orders, sales (90 days, and the 90 days before), rating, owed now, answered in time (90 days), waiting for an answer
//   orders    the latest 300 orders sent to it, with how it answered
//   sold90    units sold per product in the last 90 days (the Products tab)
//   finance   the same money picture the supplier sees (owed, not due yet, payouts) -- supplierFinance/queries.js
//   activity  what happened: Leap's actions on it (audit log), its change requests, payouts (latest 150)
// Amounts are in the supplier's own currency (supplier_unit_price_cny holds the supplier's price, as on the Suppliers cards).
const db = require('../../../db/pool');
const { getSupplierFinance } = require('../supplierFinance/queries');

const n2 = (x) => Number(Number(x || 0).toFixed(2));
const ACTIONS = {
  supplier_verified: 'Approved as a supplier', supplier_rejected: 'Application rejected', supplier_more_info: 'More information asked',
  supplier_frozen: 'Frozen', supplier_unfrozen: 'Unfrozen', supplier_deleted: 'Deleted', supplier_country_updated: 'Ships-from country changed',
  supplier_currency_updated: 'Currency changed', supplier_change_approved: 'Change approved', supplier_change_rejected: 'Change rejected',
  supplier_data_exported: 'Supplier data exported', payment_terms_updated: 'Payment terms changed', supplier_payment_terms_updated: 'Payment terms changed',
  supplier_product_delete_allowed: 'Allowed to delete its products', supplier_product_delete_stopped: 'No longer allowed to delete its products',      // patch-supplier-delete-products
};
const CHANGE_ITEMS = { premisesType: 'premises type', licensePhotoUrl: 'license', creditCode: 'credit code', legalRepName: 'legal representative', addressText: 'address', location: 'map position', licenseExpiresOn: 'license date', licenseNoExpiry: 'license date', photos: 'photos' };
const label = (a) => ACTIONS[a] || String(a || '').replace(/^supplier_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const last4 = (s) => String(s || '').replace(/[^0-9A-Za-z]/g, '').slice(-4);

function answerOf(r) {
  if (r.refused_at) return { kind: 'refused', at: r.refused_at, reason: r.refusal_reason || null };
  if (r.no_answer_closed_at) return { kind: 'no_answer', at: r.no_answer_closed_at };
  if (r.accepted_at) return { kind: 'accepted', at: r.accepted_at, minutes: r.placed_at ? Math.max(0, Math.round((new Date(r.accepted_at) - new Date(r.placed_at)) / 60000)) : null, late: Boolean(r.respond_by && new Date(r.accepted_at) > new Date(r.respond_by)) };
  if (r.cancelled_at || r.status === 'cancelled') return { kind: 'cancelled', at: r.cancelled_at };
  if (r.respond_by) return { kind: 'waiting', dueAt: r.respond_by, overdue: new Date(r.respond_by) < new Date() };
  return { kind: 'none' };
}

async function getSupplierDossier(supplierId) {
  const [stats, orders, sold, finance, audit, changes, payouts, deletions] = await Promise.all([      // patch-supplier-delete-products: + deletions
    db.query(
      `SELECT
         (SELECT COUNT(DISTINCT so.order_id) FROM supplier_sub_orders so WHERE so.supplier_id = $1 AND so.status <> 'cancelled' AND so.refused_at IS NULL) AS orders,
         (SELECT MAX(o.placed_at) FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.supplier_id = $1) AS last_order_at,
         (SELECT COALESCE(SUM(oli.quantity * COALESCE(oli.supplier_unit_price_cny, 0)), 0) FROM order_line_items oli JOIN supplier_sub_orders so ON so.id = oli.sub_order_id JOIN orders o ON o.id = so.order_id
            WHERE so.supplier_id = $1 AND so.status <> 'cancelled' AND so.refused_at IS NULL AND o.placed_at > now() - interval '90 days') AS sales90,
         (SELECT COALESCE(SUM(oli.quantity * COALESCE(oli.supplier_unit_price_cny, 0)), 0) FROM order_line_items oli JOIN supplier_sub_orders so ON so.id = oli.sub_order_id JOIN orders o ON o.id = so.order_id
            WHERE so.supplier_id = $1 AND so.status <> 'cancelled' AND so.refused_at IS NULL AND o.placed_at > now() - interval '180 days' AND o.placed_at <= now() - interval '90 days') AS sales_prev90,
         (SELECT AVG(r.rating) FROM product_reviews r JOIN products rp ON rp.id = r.product_id WHERE rp.supplier_id = $1 AND r.status = 'approved') AS rating,
         (SELECT COUNT(*) FROM product_reviews r JOIN products rp ON rp.id = r.product_id WHERE rp.supplier_id = $1 AND r.status = 'approved') AS rating_count,
         (SELECT COUNT(*) FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.supplier_id = $1 AND so.respond_by IS NOT NULL AND o.placed_at > now() - interval '90 days'
            AND (so.accepted_at IS NOT NULL OR so.refused_at IS NOT NULL OR so.no_answer_closed_at IS NOT NULL)) AS answered_n,
         (SELECT COUNT(*) FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.supplier_id = $1 AND so.respond_by IS NOT NULL AND o.placed_at > now() - interval '90 days'
            AND COALESCE(so.accepted_at, so.refused_at) <= so.respond_by) AS in_time_n,
         (SELECT COUNT(*) FROM supplier_sub_orders so WHERE so.supplier_id = $1 AND so.accepted_at IS NULL AND so.refused_at IS NULL AND so.no_answer_closed_at IS NULL AND so.cancelled_at IS NULL
            AND so.status NOT IN ('cancelled', 'delivered') AND so.respond_by IS NOT NULL) AS waiting_n,
         (SELECT MIN(so.respond_by) FROM supplier_sub_orders so WHERE so.supplier_id = $1 AND so.accepted_at IS NULL AND so.refused_at IS NULL AND so.no_answer_closed_at IS NULL AND so.cancelled_at IS NULL
            AND so.status NOT IN ('cancelled', 'delivered') AND so.respond_by IS NOT NULL) AS waiting_first_due`, [supplierId]),
    db.query(
      `SELECT so.id AS sub_order_id, so.order_id, so.status, so.respond_by, so.accepted_at, so.refused_at, so.refusal_reason, so.no_answer_closed_at, so.cancelled_at, so.direct_ship, so.delivered_at,
              o.placed_at, o.status AS order_status, u.name AS buyer_name, u.email AS buyer_email, o.guest_email,
              COALESCE((SELECT SUM(oli.quantity * COALESCE(oli.supplier_unit_price_cny, 0)) FROM order_line_items oli WHERE oli.sub_order_id = so.id), 0) AS amount,
              COALESCE((SELECT SUM(oli.quantity) FROM order_line_items oli WHERE oli.sub_order_id = so.id), 0) AS units
       FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id LEFT JOIN users u ON u.id = o.buyer_id
       WHERE so.supplier_id = $1 ORDER BY o.placed_at DESC NULLS LAST, so.id DESC LIMIT 300`, [supplierId]),
    db.query(
      `SELECT oli.product_id, SUM(oli.quantity)::int AS units FROM order_line_items oli JOIN supplier_sub_orders so ON so.id = oli.sub_order_id JOIN orders o ON o.id = so.order_id
       WHERE so.supplier_id = $1 AND so.status <> 'cancelled' AND so.refused_at IS NULL AND o.placed_at > now() - interval '90 days' GROUP BY oli.product_id`, [supplierId]),
    getSupplierFinance(supplierId),
    db.query(
      `SELECT action, admin_email, details, created_at FROM admin_audit_log
       WHERE (target_type = 'supplier' AND target_id = $1) OR (details ->> 'supplierId' = $1 AND action <> 'payout_recorded')
       ORDER BY created_at DESC LIMIT 150`, [supplierId]),
    db.query("SELECT kind, status, changed, requested, created_at FROM supplier_change_requests WHERE supplier_id = $1 ORDER BY created_at DESC LIMIT 100", [supplierId]).catch(() => ({ rows: [] })),
    db.query(`SELECT p.amount, p.currency_code, p.created_at, u.email FROM payouts p LEFT JOIN users u ON u.id::text = p.created_by_admin_id::text WHERE p.supplier_id = $1 ORDER BY p.created_at DESC LIMIT 50`, [supplierId]),
    db.query('SELECT deleted_count, kept_count, names, created_at FROM supplier_product_deletions WHERE supplier_id = $1::text ORDER BY created_at DESC LIMIT 50', [String(supplierId)]).catch(() => ({ rows: [] })),      // patch-supplier-delete-products
  ]);
  const s = stats.rows[0] || {};
  const answered = Number(s.answered_n) || 0;
  const activity = [
    ...audit.rows.map((r) => ({ at: r.created_at, who: r.admin_email || 'Leap', by: 'admin', title: label(r.action), detail: r.details && (r.details.reason || r.details.message) ? String(r.details.reason || r.details.message).slice(0, 300) : null })),
    ...changes.rows.map((r) => ({
      at: r.created_at, by: 'supplier', who: r.kind === 'bank' && r.status === 'approved' && !(r.changed || []).length ? 'supplier' : 'supplier',
      title: r.kind === 'bank' ? `Asked to change the payout account to ${(r.requested || {}).bankName || ''} •••• ${last4((r.requested || {}).accountNumber)}` : `Asked to change: ${[...new Set((r.changed || []).map((k) => CHANGE_ITEMS[k] || k))].join(', ')}`,
      detail: r.status === 'pending' ? 'waiting for approval' : r.status,
    })),
    ...payouts.rows.map((r) => ({ at: r.created_at, by: 'admin', who: r.email || 'Leap', title: `Payout recorded: ${r.currency_code} ${n2(r.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, detail: null })),
    ...deletions.rows.map((r) => {      // patch-supplier-delete-products: what the supplier deleted itself
      const names = Array.isArray(r.names) ? r.names : [];
      return { at: r.created_at, by: 'supplier', who: 'supplier', title: `Deleted ${r.deleted_count} product${r.deleted_count === 1 ? '' : 's'}`,
        detail: (names.slice(0, 10).join(' · ') + (names.length > 10 ? ` and ${names.length - 10} more` : '') + (r.kept_count ? ` (${r.kept_count} kept: a buyer was waiting)` : '')).slice(0, 300) || null };
    }),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 150);
  return {
    stats: {
      orders: Number(s.orders) || 0, lastOrderAt: s.last_order_at || null, sales90: n2(s.sales90), salesPrev90: n2(s.sales_prev90),
      rating: s.rating === null || s.rating === undefined ? null : Math.round(Number(s.rating) * 10) / 10, ratingCount: Number(s.rating_count) || 0,
      answeredInTimePct: answered ? Math.round((Number(s.in_time_n) / answered) * 100) : null, answered90: answered,
      waitingAnswer: Number(s.waiting_n) || 0, waitingFirstDue: s.waiting_first_due || null,
      owedNow: n2(finance.readyToPay && finance.readyToPay.amount), owedCount: (finance.readyToPay && finance.readyToPay.orderCount) || 0,
    },
    orders: orders.rows.map((r) => ({
      subOrderId: r.sub_order_id, orderId: r.order_id, placedAt: r.placed_at, status: r.status, orderStatus: r.order_status, directShip: Boolean(r.direct_ship), deliveredAt: r.delivered_at,
      buyer: r.buyer_name || r.buyer_email || r.guest_email || '—', amount: n2(r.amount), units: Number(r.units) || 0, answer: answerOf(r),
    })),
    sold90: Object.fromEntries(sold.rows.map((r) => [r.product_id, Number(r.units) || 0])),
    finance,
    activity,
  };
}

module.exports = { getSupplierDossier, answerOf };
