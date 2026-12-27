const express = require('express');
const { emailLanguageForAddress, emailSubject } = require('../email/language');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { createNotification } = require('../notifications/helpers');
const { sendTransactionalEmail } = require('../email/client');
const { logAdminAction } = require('../audit/helpers');
const faultCases = require('../faultCases/helpers');
const returnConversations = require('../returns/conversations');      // patch-returns-conversations (migration 149)
const messages = require('../notifications/messages');
const { getReturnAddress } = require('../supplierReturnAddress/helpers');
const { getHubAddressRow } = require('../addressEnglish/helpers');
const deliveryProof = require('../deliveryProof/helpers');
const inspection = require('../inspection/service');
const { parcelFamily } = require('./parcelFamily');      // patch-hub-family-green
const draftPhotos = require('../draftPhotos/service');      // the photos being added for a step, shared by the portal and the app (migration 130)      // the inspection list (migration 129)
const parcelCosts = require('../parcelCosts/service');      // the Shipping cost step (migration 127)

const DAMAGE_TYPES = ['physical_damage', 'water_damage', 'missing_parts', 'wrong_item', 'other'];
const { deliveryNotificationEmail, shippingNotificationEmail } = require('../email/templates');

/**
 * Inspection hub module (migration 011) — new business requirement:
 * every order now routes Supplier -> Hub -> Buyer, never supplier direct
 * to buyer. See that migration's header comment for the full design.
 *
 * Three audiences share this module:
 *   - Admin: manage hub locations, assign a hub to a sub-order
 *   - Hub staff (role='hub_staff', scoped to req.user.hubId): their own
 *     hub's inbound queue and step-by-step shipment workflow
 *   - (Suppliers don't call this module directly — buyers don't call
 *     it directly either, but the mobile buyer app's tracking screen
 *     does reflect real hub status: see
 *     apps/mobile/lib/features/orders/tracking_screen.dart, which reads
 *     hub milestones off the order detail response. That fast-follow
 *     has already shipped; this comment previously said otherwise.)
 */
const router = express.Router();

const { STATUS_ORDER } = require('../shared/hubStatusOrder');
const shipTogether = require('../shipTogether/service');      // patch-ship-together

function toHubDto(row) {
  return { id: row.id, name: row.name, region: row.region, address: row.address, dailyCapacity: row.daily_capacity, createdAt: row.created_at };
}

// ============================================================
// Admin: manage hub locations. GET is public (not sensitive, and the
// admin assignment picker + any future public "where's my hub" page
// both want it) — writes are admin-only.
// ============================================================

router.get('/locations', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM hubs ORDER BY name');
    res.json(rows.map(toHubDto));
  } catch (err) {
    next(err);
  }
});

router.post('/locations', requireAuth, requireRole('admin'), requirePageAccess('hubs'), async (req, res, next) => {
  try {
    const { name, region, address, dailyCapacity } = req.body || {};
    if (!name || !region) return res.status(400).json({ error: 'name and region are required' });
    if (dailyCapacity !== undefined && (!Number.isInteger(dailyCapacity) || dailyCapacity <= 0)) {
      return res.status(400).json({ error: 'dailyCapacity must be a positive whole number' });
    }
    const id = `hub_${Date.now()}`;
    await db.query(
      'INSERT INTO hubs (id, name, region, address, daily_capacity) VALUES ($1, $2, $3, $4, COALESCE($5, 50))',
      [id, name.trim(), region.trim(), address || null, dailyCapacity || null]
    );
    const { rows } = await db.query('SELECT * FROM hubs WHERE id = $1', [id]);
    res.status(201).json(toHubDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

// Real, admin-configurable hub capacity (migration 042) -- separate
// PATCH from the create endpoint above since editing an existing
// real hub's capacity is a distinct real action from creating one.
router.patch('/locations/:id', requireAuth, requireRole('admin'), requirePageAccess('hubs'), async (req, res, next) => {
  try {
    const { dailyCapacity } = req.body || {};
    if (dailyCapacity === undefined) return res.status(400).json({ error: 'dailyCapacity is required' });
    if (!Number.isInteger(dailyCapacity) || dailyCapacity <= 0) {
      return res.status(400).json({ error: 'dailyCapacity must be a positive whole number' });
    }
    const { rows } = await db.query('UPDATE hubs SET daily_capacity = $1 WHERE id = $2 RETURNING *', [dailyCapacity, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Hub not found' });
    res.json(toHubDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.delete('/locations/:id', requireAuth, requireRole('admin'), requirePageAccess('hubs'), async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM hubs WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Hub not found' });
    res.status(204).end();
  } catch (err) {
    if (err && err.code === '23503') {
      return res.status(409).json({ error: 'Cannot delete — one or more staff accounts or shipments reference this hub. Reassign or remove those first.' });
    }
    next(err);
  }
});

// GET /hub/workload — admin-only, real current workload vs real
// capacity for every real hub (migration 042). "In-hub workload" is
// deliberately defined as every real stage BEFORE shipped_to_buyer
// (awaiting_receipt, received, opened, inspected, packed) plus
// flagged -- once a real shipment ships to the buyer, it has
// physically left the hub's premises and is no longer really part of
// its active workload, even though the real database row isn't
// deleted.
router.get('/workload', requireAuth, requireRole('admin'), requirePageAccess('hubs'), async (req, res, next) => {
  try {
    const { rows: hubs } = await db.query('SELECT * FROM hubs ORDER BY name');
    const { rows: workloadRows } = await db.query(
      `SELECT hub_id, status, COUNT(*) AS n
       FROM hub_shipments
       WHERE status NOT IN ('shipped_to_buyer', 'delivered', 'returned_to_supplier', 'discarded_at_hub')
         AND NOT (status = 'flagged' AND resolved_at IS NOT NULL)
       GROUP BY hub_id, status`
    );
    const byHub = {};
    for (const row of workloadRows) {
      if (!byHub[row.hub_id]) byHub[row.hub_id] = {};
      byHub[row.hub_id][row.status] = Number(row.n);
    }

    res.json(hubs.map((h) => {
      const stageCounts = byHub[h.id] || {};
      const totalWorkload = Object.values(stageCounts).reduce((sum, n) => sum + n, 0);
      return {
        id: h.id,
        name: h.name,
        region: h.region,
        dailyCapacity: h.daily_capacity,
        totalWorkload,
        utilizationPercent: h.daily_capacity > 0 ? Math.round((totalWorkload / h.daily_capacity) * 100) : 0,
        stageCounts: {
          awaitingReceipt: stageCounts.awaiting_receipt || 0,
          received: stageCounts.received || 0,
          opened: stageCounts.opened || 0,
          inspected: stageCounts.inspected || 0,
          packed: stageCounts.packed || 0,
          flagged: stageCounts.flagged || 0,
        },
      };
    }));
  } catch (err) {
    next(err);
  }
});

// GET /hub/performance — admin-only, real average processing time
// per stage transition, for every real hub.
//
// CONFIRMED, deliberate design: only the 5 real LINEAR stages
// (received -> opened -> inspected -> packed -> shipped_to_buyer) are
// used to compute a real "time in previous stage" average via a real
// window function (LAG) comparing each real event's timestamp to the
// one immediately before it, for the SAME real shipment. 'flagged'
// events are deliberately excluded from this ordering -- a flag can
// happen at any point and doesn't represent a normal, linear
// processing step, so including it would distort what "average time
// to move from X to Y" actually means. A flagged shipment's OTHER,
// real linear events still count normally.
router.get('/performance', requireAuth, requireRole('admin'), requirePageAccess('hubs'), async (req, res, next) => {
  try {
    const { rows: hubs } = await db.query('SELECT id, name, region FROM hubs ORDER BY name');
    const { rows: perfRows } = await db.query(`
      WITH linear_events AS (
        SELECT hse.shipment_id, hs.hub_id, hse.step, hse.created_at,
               LAG(hse.created_at) OVER (PARTITION BY hse.shipment_id ORDER BY hse.created_at) AS prev_created_at
        FROM hub_shipment_events hse
        JOIN hub_shipments hs ON hs.id = hse.shipment_id
        WHERE hse.step NOT IN ('flagged', 'returned_to_supplier', 'discarded_at_hub')
      )
      SELECT hub_id, step, AVG(EXTRACT(EPOCH FROM (created_at - prev_created_at))) AS avg_seconds, COUNT(*) AS sample_count
      FROM linear_events
      WHERE prev_created_at IS NOT NULL
      GROUP BY hub_id, step
    `);

    const byHub = {};
    for (const row of perfRows) {
      if (!byHub[row.hub_id]) byHub[row.hub_id] = {};
      byHub[row.hub_id][row.step] = { avgSeconds: Math.round(Number(row.avg_seconds)), sampleCount: Number(row.sample_count) };
    }

    res.json(hubs.map((h) => ({
      id: h.id,
      name: h.name,
      region: h.region,
      stageTimes: {
        toOpened: byHub[h.id]?.opened || null,
        toInspected: byHub[h.id]?.inspected || null,
        toPacked: byHub[h.id]?.packed || null,
        toShippedToBuyer: byHub[h.id]?.shipped_to_buyer || null,
      },
    })));
  } catch (err) {
    next(err);
  }
});

// What each outcome does to the buyer-facing RETURN CASE that the flag opened automatically.
// Chosen by the platform owner: resolving the shipment closes the case with a matching status and
// tells the buyer, so there is one decision and one place to make it.
//   - A false alarm ("continue_processing") is `rejected`: the quality concern was not upheld.
//   - A confirmed problem that ends the shipment (return to supplier / discard) is `approved`.
//   - A replacement is still being arranged, so the case stays `in_progress`.
// The wording is deliberately plain and promises nothing the system can't do: it has no automated
// refund, so the problem outcomes only say the team will follow up. Edit the text here.
const FLAG_RESOLUTIONS = {
  continue_processing: {
    caseStatus: 'rejected',
    buyerMessage: 'We inspected your item and found no problem with it, so no return is needed. Your order will continue on its way to you as normal.\nفحصنا منتجك ولم نجد أي مشكلة فيه، لذلك لا حاجة للإرجاع. سيواصل طلبك طريقه إليك كالمعتاد.',
  },
};

// PATCH /hub/flagged/:id/resolve { resolution, resolutionNotes? } — admin-only (migration 090).
//
// - continue_processing: the shipment goes back to the last real step it completed, so the hub can
//   carry on and the order can finally be delivered (and the supplier paid).
// - return_to_supplier / discard / replacement_requested: the shipment deliberately STAYS 'flagged'
//   (an honest record of where it stopped); `resolved_at` is what removes it from the queue and from
//   the hub's workload.
// The linked return case is updated only while it is still open (awaiting / in_progress): if an admin
// has already finalised it by hand, their decision and message stand and nothing is sent twice.
// Everything that must agree happens in ONE transaction; the buyer notification goes out after the
// commit and can never undo or block the resolution.
router.patch('/flagged/:id/resolve', requireAuth, requireRole('admin'), requirePageAccess('flagged'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { resolution, resolutionNotes } = req.body || {};
    const outcome = FLAG_RESOLUTIONS[resolution];
    if (!outcome) {
      return res.status(400).json({
        error: resolution
          ? `Only "continue_processing" (no fault -- the hub's data was wrong) is recorded here. A real fault is a fault case: POST /fault-cases.`
          : 'resolution is required: "continue_processing" (no fault).',
      });
    }
    const notes = typeof resolutionNotes === 'string' && resolutionNotes.trim() ? resolutionNotes.trim() : null;

    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM hub_shipments WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Shipment not found' });
    }
    const shipment = rows[0];
    if (shipment.status !== 'flagged' || shipment.resolved_at) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This shipment is not an unresolved flag.' });
    }
    const { rows: openFault } = await client.query('SELECT 1 FROM fault_cases WHERE shipment_id = $1', [shipment.id]);
    if (openFault.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'A real fault has already been confirmed for this shipment, so it cannot be recorded as "no fault".' });
    }

    let newStatus = 'flagged';
    if (resolution === 'continue_processing') {
      const { rows: last } = await client.query(
        `SELECT step FROM hub_shipment_events WHERE shipment_id = $1 AND step != 'flagged' ORDER BY created_at DESC, id DESC LIMIT 1`,
        [shipment.id]
      );
      newStatus = last.length > 0 ? last[0].step : 'awaiting_receipt';
    }
    const { rows: updated } = await client.query(
      `UPDATE hub_shipments SET status = $1, resolution = $2, resolution_notes = $3, resolved_at = now(), resolved_by = $4, updated_at = now()
       WHERE id = $5 RETURNING *`,
      [newStatus, resolution, notes, req.user.sub, shipment.id]
    );

    let returnCase = null;
    let notify = null;
    const { rows: caseRows } = await client.query(
      'SELECT * FROM return_cases WHERE sub_order_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
      [shipment.sub_order_id]
    );
    if (caseRows.length > 0) {
      const rc = caseRows[0];
      returnCase = { id: rc.id, status: rc.status, updated: false };
      if (rc.status === 'awaiting' || rc.status === 'in_progress') {
        await client.query('UPDATE return_cases SET status = $1, updated_at = now() WHERE id = $2', [outcome.caseStatus, rc.id]);
        await client.query(
          `INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)`,
          [rc.id, outcome.buyerMessage]
        );
        returnCase = { id: rc.id, status: outcome.caseStatus, updated: true };
        notify = { userId: rc.buyer_id, caseId: rc.id, orderId: rc.order_id, status: outcome.caseStatus, statusChanged: rc.status !== outcome.caseStatus };
      }
    }
    await client.query('COMMIT');

    // After the commit: best-effort. A guest buyer has no account to notify.
    if (notify && notify.userId) {
      try {
        await createNotification({
          userId: notify.userId,
          type: 'return_status',
          ...messages.returnUpdated(notify.caseId, notify.statusChanged ? notify.status : null),
          linkType: 'order',
          linkId: notify.orderId,
        });
      } catch (notifyErr) {
        console.error('[flag-resolution] buyer notification failed (non-fatal):', notifyErr.message);
      }
    }
    await logAdminAction(req, 'flagged_shipment_resolved', 'hub_shipment', String(shipment.id), {
      resolution, returnCaseId: returnCase ? returnCase.id : null, returnCaseStatus: returnCase ? returnCase.status : null,
    });
    res.json({
      id: updated[0].id, status: updated[0].status, resolution: updated[0].resolution,
      resolutionNotes: updated[0].resolution_notes, resolvedAt: updated[0].resolved_at, returnCase,
    });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* already rolled back */ }
    next(err);
  } finally {
    client.release();
  }
});

// PATCH /hub/assign/:subOrderId  { hubId } — admin assigns which hub a
// sub-order routes through. Required before a supplier can mark it shipped.
router.patch('/assign/:subOrderId', requireAuth, requireRole('admin'), requirePageAccess('hubs'), require('../auth/middleware').requireFunction(['orders', 'assign'], ['hubs', 'assign']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { hubId, direct } = req.body || {};
    // patch-ship-together: the parts of a "ship together" order all go through ONE hub: never straight to the buyer, and the other parts follow
    const { rows: [togetherRow] } = await db.query(
      'SELECT o.id FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.id = $1 AND o.wait_for_all_shipments AND o.together_released_at IS NULL', [req.params.subOrderId]);
    if (togetherRow && direct === true) return res.status(409).json({ error: 'The buyer asked for one delivery: every part of this order goes through the same hub.', code: 'ship_together' });
    // patch-route-choice: or "Direct to buyer (photo check)" for an order still waiting for its route. The supplier gets it now and their answer
    // time starts; after accepting they send photos for Leap's check, then ship straight to the buyer (patch-direct-inspection).
    if (direct === true) {
      const { rows: chosen } = await db.query(
        `UPDATE supplier_sub_orders SET direct_ship = true, awaiting_hub = false, hub_assigned_at = now(),
           respond_by = now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24))
         WHERE id = $1 AND awaiting_hub AND hub_id IS NULL AND status = 'pending'
         RETURNING id, order_id, supplier_id, respond_by`, [req.params.subOrderId]);
      if (chosen.length === 0) return res.status(409).json({ error: 'Only an order still waiting for its route can be sent straight to the buyer.', code: 'route_already_chosen' });
      const part = chosen[0];
      const hours = Math.max(1, Math.round((new Date(part.respond_by).getTime() - Date.now()) / 3600000));
      try {
        await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId: part.id, orderId: part.order_id, kind: 'route_direct', detail: `direct to buyer (photo check): sent to the supplier, ${hours} hours to answer`, byAdmin: req.user.sub });
      } catch (err) { console.warn('[route] history (non-fatal):', err.message); }
      try {
        const { notifySupplierUsers, messages } = require('../orderResponse/helpers');
        await notifySupplierUsers(part.supplier_id, messages.supplierOrderDirect(part.order_id, hours), part.order_id);
      } catch (err) { console.warn('[route] supplier notice (non-fatal):', err.message); }
      return res.json({ subOrderId: part.id, hubId: null, direct: true, respondBy: part.respond_by, sentToSupplier: true });
    }
    if (!hubId) return res.status(400).json({ error: 'hubId is required' });
    const directCheck = await db.query('SELECT direct_ship FROM supplier_sub_orders WHERE id = $1', [req.params.subOrderId]);
    if (directCheck.rows[0] && directCheck.rows[0].direct_ship) return res.status(409).json({ error: 'This order ships straight to the buyer, so it has no inspection hub.', code: 'direct_to_buyer' });
    const hubCheck = await db.query('SELECT id FROM hubs WHERE id = $1', [hubId]);
    if (hubCheck.rows.length === 0) return res.status(404).json({ error: 'Hub not found' });

    // patch-hub-first: an order from a China supplier waits for its hub (awaiting_hub, migration 162). Assigning the hub sends it to the
    // supplier and starts their answer time (Orders > Rules) from now. Other orders: only the hub changes, as before.
    const { rows } = await db.query(
      `WITH prev AS (SELECT id, awaiting_hub FROM supplier_sub_orders WHERE id = $2 FOR UPDATE)
       UPDATE supplier_sub_orders so SET hub_id = $1, hub_assigned_at = COALESCE(so.hub_assigned_at, now()),
         respond_by = CASE WHEN prev.awaiting_hub AND so.status = 'pending'
                           THEN now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24))
                           ELSE so.respond_by END,
         awaiting_hub = false
       FROM prev WHERE so.id = prev.id
       RETURNING so.id, so.hub_id, so.order_id, so.supplier_id, so.status, so.respond_by, prev.awaiting_hub AS was_waiting`,
      [hubId, req.params.subOrderId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Sub-order not found' });
    const assigned = rows[0];
    const sentNow = Boolean(assigned.was_waiting) && assigned.status === 'pending';
    if (sentNow) {
      // best-effort, after the change: a failed notice never undoes the assignment
      const hours = Math.max(1, Math.round((new Date(assigned.respond_by).getTime() - Date.now()) / 3600000));
      try {
        await require('../orderResponse/noAnswer').recordEvent(db, { subOrderId: assigned.id, orderId: assigned.order_id, kind: 'hub_assigned', detail: `inspection hub assigned: sent to the supplier, ${hours} hours to answer`, byAdmin: req.user.sub });
      } catch (err) { console.warn('[hub-first] history (non-fatal):', err.message); }
      try {
        const { notifySupplierUsers, messages } = require('../orderResponse/helpers');
        await notifySupplierUsers(assigned.supplier_id, messages.supplierOrderReady(assigned.order_id, hours), assigned.order_id);
      } catch (err) { console.warn('[hub-first] supplier notice (non-fatal):', err.message); }
    }
    // patch-ship-together: the other parts of a ship-together order that have not reached a hub yet go to the same hub (each as if assigned by hand)
    const followed = [];
    if (togetherRow) {
      const { rows: others } = await db.query(
        `SELECT so.id FROM supplier_sub_orders so LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
         WHERE so.order_id = $1 AND so.id <> $2 AND so.status <> 'cancelled' AND NOT COALESCE(so.direct_ship, false) AND hs.id IS NULL
           AND (so.hub_id IS DISTINCT FROM $3)`, [assigned.order_id, assigned.id, assigned.hub_id]);
      for (const o of others) {
        try {
          const { rows: [b] } = await db.query(
            `WITH prev AS (SELECT id, awaiting_hub FROM supplier_sub_orders WHERE id = $2 FOR UPDATE)
             UPDATE supplier_sub_orders so SET hub_id = $1, hub_assigned_at = COALESCE(so.hub_assigned_at, now()),
               respond_by = CASE WHEN prev.awaiting_hub AND so.status = 'pending'
                                 THEN now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24))
                                 ELSE so.respond_by END,
               awaiting_hub = false
             FROM prev WHERE so.id = prev.id
             RETURNING so.id, so.order_id, so.supplier_id, so.status, so.respond_by, prev.awaiting_hub AS was_waiting`, [assigned.hub_id, o.id]);
          followed.push(o.id);
          if (b && b.was_waiting && b.status === 'pending') {
            const hours = Math.max(1, Math.round((new Date(b.respond_by).getTime() - Date.now()) / 3600000));
            try {
              const { notifySupplierUsers, messages } = require('../orderResponse/helpers');
              await notifySupplierUsers(b.supplier_id, messages.supplierOrderReady(b.order_id, hours), b.order_id);
            } catch (err) { console.warn('[ship-together] supplier notice (non-fatal):', err.message); }
          }
        } catch (err) { console.warn(`[ship-together] could not move part ${o.id} to the hub (non-fatal):`, err.message); }
      }
    }
    res.json({ subOrderId: assigned.id, hubId: assigned.hub_id, respondBy: assigned.respond_by || null, sentToSupplier: sentNow, followed });
  } catch (err) {
    next(err);
  }
});

// GET /hub/flagged — admin-only, real queue of every flagged shipment
// across ALL hubs (unlike GET /hub/me/shipments, which is scoped to one
// hub's own staff). This is the actual answer to "where do I find a
// flagged shipment" — before this existed, an admin could only discover
// one by already knowing which order to open, with no queue and no
// notification at all.
router.get('/flagged', requireAuth, requireRole('admin'), requirePageAccess('flagged'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT hs.id, hs.status, hs.created_at, hs.updated_at, so.id AS sub_order_id, so.order_id,
              s.name AS supplier_name, h.name AS hub_name
       FROM hub_shipments hs
       JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
       JOIN suppliers s ON s.id = so.supplier_id
       LEFT JOIN hubs h ON h.id = hs.hub_id
       WHERE hs.resolved_at IS NULL AND hs.status IN ('flagged', 'returned_to_supplier', 'discarded_at_hub')
       ORDER BY hs.updated_at DESC`
    );
    const flagRules = await require('../faultCases/decide').getRules();      // patch-flags-simple
    const shipments = await Promise.all(rows.map(async (r) => {
      const events = await attachEventsAndPhotos(r);
      // The flag itself is always the LAST event on a flagged shipment
      // (see POST /hub/me/shipments/:id/events -- the flagged branch is
      // terminal), so this is the specific note/photos an admin needs
      // to actually understand what's wrong, not just that something is.
      const flagEvent = events.find((e) => e.step === 'flagged') || events[events.length - 1];
      // Real, auto-created return case (new) -- see the flagging
      // handler's own comment. Looked up by sub_order_id rather than a
      // new stored link/column: a sub-order's hub_shipment is unique
      // (migration 011), and this flag always creates exactly one case
      // for it, so the most recent matching case IS the one this flag
      // created. Falls back to null for any flag from before this
      // feature existed, which genuinely has no linked case.
      const { rows: caseRows } = await db.query(
        `SELECT id, supplier_answer, supplier_answer_note, supplier_part_choice, supplier_buyer_choice, supplier_replace_eta, flag_flow, created_at FROM return_cases WHERE sub_order_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [r.sub_order_id]
      );
      // The fault case (migration 091), if an admin has confirmed a real fault. Null while the flag is
      // still waiting for a verdict.
      const { rows: faultRows } = await db.query('SELECT * FROM fault_cases WHERE shipment_id = $1', [r.id]);
      // The shipment's items, so the admin can tick which ones are faulty when confirming a real fault.
      const { rows: itemRows } = await db.query(
        `SELECT oli.product_id, oli.quantity, oli.unit_price, p.name
         FROM order_line_items oli LEFT JOIN products p ON p.id = oli.product_id
         WHERE oli.sub_order_id = $1 ORDER BY oli.product_id`,
        [r.sub_order_id]
      );
      return {
        items: itemRows.map((i) => ({ productId: i.product_id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) })),
        id: r.id, subOrderId: r.sub_order_id, orderId: r.order_id,
        supplierName: r.supplier_name, hubName: r.hub_name,
        // when it was FLAGGED (the flag event), not the row's last update: later hub steps touch updated_at
        flaggedAt: flagEvent?.createdAt || r.updated_at, flagNote: flagEvent?.notes || null,
        flagPhotos: flagEvent?.photos || [], damageType: flagEvent?.damageType || null,
        returnCaseId: caseRows[0]?.id || null,
        // the supplier's answer on the return (patch-fault-overrule-reason): a refusal needs Leap's reason to confirm the fault
        supplierAnswer: caseRows[0]?.supplier_answer || null, supplierAnswerNote: caseRows[0]?.supplier_answer_note || null,
        // patch-flags-simple: the supplier's one answer (the part, what the buyer gets), who flagged it, and when the supplier's time runs out
        supplierChoice: caseRows[0] && caseRows[0].supplier_part_choice ? { part: caseRows[0].supplier_part_choice, buyer: caseRows[0].supplier_buyer_choice, eta: caseRows[0].supplier_replace_eta ? new Date(caseRows[0].supplier_replace_eta).toLocaleDateString('en-CA') : null } : null,
        flagFlow: caseRows[0]?.flag_flow || null, flaggedBy: flagEvent?.performer || null,
        answerDueAt: caseRows[0] ? new Date(new Date(caseRows[0].created_at).getTime() + flagRules.answerHours * 3600 * 1000).toISOString() : null,
        partValue: Number(itemRows.reduce((sum, i) => sum + Number(i.unit_price) * i.quantity, 0).toFixed(2)), cheapDiscardUsd: flagRules.cheapDiscardUsd,
        hubStatus: r.status,
        // false = the supplier has no return address yet, so the hub would not know where to send a faulty unit (migration 092)
        supplierReturnAddressOnFile: (await getReturnAddress((await db.query('SELECT supplier_id FROM supplier_sub_orders WHERE id = $1', [r.sub_order_id])).rows[0].supplier_id)) !== null,
        faultCase: faultRows[0] ? await faultCases.toAdminDto(db, faultRows[0]) : null,
      };
    }));
    res.json(shipments);
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Hub staff: their own hub's shipments only, scoped to req.user.hubId —
// same ownership-via-WHERE-clause pattern used for suppliers.
// ============================================================

async function attachEventsAndPhotos(shipmentRow) {
  const { rows: events } = await db.query(
    `SELECT hse.*, u.email AS performed_by_email, u.name AS performed_by_name, u.avatar_url AS performed_by_avatar      -- patch-flags-simple
     FROM hub_shipment_events hse LEFT JOIN users u ON u.id = hse.performed_by
     WHERE hse.shipment_id = $1 ORDER BY hse.created_at ASC`,
    [shipmentRow.id]
  );
  const eventsWithPhotos = await Promise.all(events.map(async (e) => {
    const { rows: photos } = await db.query('SELECT url FROM hub_shipment_photos WHERE event_id = $1 ORDER BY sort_order', [e.id]);
    return {
      id: e.id, step: e.step, notes: e.notes, trackingNumber: e.tracking_number,
      performedBy: e.performed_by_email, createdAt: e.created_at,
      photos: photos.map((p) => p.url), damageType: e.damage_type,
      performer: e.performed_by ? { name: e.performed_by_name || null, email: e.performed_by_email || null, avatarUrl: e.performed_by_avatar || null } : null,      // patch-flags-simple
    };
  }));
  return eventsWithPhotos;
}

// patch-fast-delivery: how each parcel is shipped (Delivery Rules: shipping method). A parcel with a part the buyer paid faster delivery for
// goes by that faster method (a box cannot go two ways). -> Map(subOrderId -> { fast, shipMethod, shipMethodZh })
async function shipMethodsFor(subOrderIds) {
  const out = new Map();
  if (!subOrderIds.length) return out;
  const { rows } = await db.query(
    `SELECT sub_order_id, fast_delivery, ship_method, ship_method_zh FROM order_line_items WHERE sub_order_id = ANY($1::int[]) ORDER BY fast_delivery DESC, id`,
    [subOrderIds.map(Number)]);
  for (const r of rows) {
    const k = Number(r.sub_order_id);
    const was = out.get(k);
    if (!was || (r.fast_delivery && !was.fast)) out.set(k, { fast: r.fast_delivery === true, shipMethod: r.ship_method || null, shipMethodZh: r.ship_method_zh || null });
    else if (!was.shipMethod && r.ship_method && r.fast_delivery === was.fast) out.set(k, { ...was, shipMethod: r.ship_method, shipMethodZh: r.ship_method_zh || null });
  }
  return out;
}

router.get('/me/shipments', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT hs.id, hs.status, hs.created_at, hs.updated_at, so.id AS sub_order_id, so.order_id, s.name AS supplier_name, o.replacement_of, hs.resolution, hs.resolved_at
       FROM hub_shipments hs
       JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
       JOIN orders o ON o.id = so.order_id
       JOIN suppliers s ON s.id = so.supplier_id
       WHERE hs.hub_id = $1
       ORDER BY hs.created_at DESC, hs.id DESC`,      // patch-hub-newest-first: the newest parcel on top
      [req.user.hubId]
    );
    const family = await parcelFamily(db, rows.map((r) => r.id));      // patch-hub-family-green
    const methods = await shipMethodsFor(rows.map((r) => r.sub_order_id));      // patch-fast-delivery
    // patch-ship-together: the parcels of a "ship together" order (only orders with a parcel still at the hub are looked at)
    const togetherOf = new Map();
    for (const r of rows) {
      if (togetherOf.has(r.order_id) || ['shipped_to_buyer', 'delivered'].includes(r.status)) continue;
      togetherOf.set(r.order_id, await shipTogether.statusOf(r.order_id).catch(() => null));
    }
    const list = rows.map((r) => ({      // patch-hub-light-photos: the list, then its version
      ...(family.get(Number(r.id)) || {}),      // patch-hub-family-green: familyDelivered, flagOpen, replacementPending, refunded (the colours)
      together: togetherOf.get(r.order_id) || null,      // patch-ship-together: { total, here, allHere, held, released, waitingFor }
      ...(methods.get(Number(r.sub_order_id)) || { fast: false, shipMethod: null, shipMethodZh: null }),      // patch-fast-delivery: how the parcel is shipped
      id: r.id, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at,
      subOrderId: r.sub_order_id, orderId: r.order_id, supplierName: r.supplier_name,
      replacementFor: r.replacement_of || null, // a free REPLACEMENT for a faulty unit (migration 095): the order the buyer paid for
      // How the platform closed a flag (null while it is still open): lets the hub show a closed flag as CLOSED, not as an open problem.
      resolution: r.resolution || null,
      resolvedAt: r.resolved_at || null,
    }));
    // patch-hub-light-photos: the hub reloads this every 5 seconds: the same list as last time -> 204, nothing sent (it was every parcel, every time)
    const body = JSON.stringify(list);
    const version = require('crypto').createHash('md5').update(body).digest('hex');
    res.set('X-Shipments-Version', version);
    if (req.query.v && req.query.v === version) return res.status(204).end();
    res.type('application/json').send(body);
  } catch (err) {
    next(err);
  }
});

// The last step of a delivered parcel, "Delivered", for the hub's history: when and how it was confirmed (the courier link with the buyer's code).
function deliveredStep(row, proof) {
  return {
    id: `delivered-${row.id}`, step: 'delivered', notes: null, trackingNumber: null, damageType: null,
    performedBy: proof && proof.driver && proof.driver.name ? proof.driver.name : null, createdAt: row.delivered_at,
    photos: proof ? proof.photos.map((p) => p.url) : [],
  };
}

router.get('/me/shipments/:id', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT hs.*, so.order_id, s.name AS supplier_name
       FROM hub_shipments hs
       JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
       JOIN suppliers s ON s.id = so.supplier_id
       WHERE hs.id = $1 AND hs.hub_id = $2`,
      [req.params.id, req.user.hubId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Shipment not found' });

    const { rows: items } = await db.query(
      `SELECT oli.product_id, oli.quantity, oli.received_quantity, oli.inspection_checks, oli.fast_delivery, oli.ship_method, oli.ship_method_zh, p.name, p.part, p.position, p.oem_number
       FROM order_line_items oli JOIN products p ON p.id = oli.product_id
       WHERE oli.sub_order_id = $1`,
      [rows[0].sub_order_id]
    );
    // Confirmed with the person: a fully flexible attribute list per
    // real item -- fetched separately since product_attributes is
    // its own one-to-many table, not columns on products itself.
    const itemsWithAttributes = await Promise.all(items.map(async (i) => {
      const { rows: attrRows } = await db.query(
        'SELECT attribute_name, attribute_value FROM product_attributes WHERE product_id = $1 ORDER BY attribute_name',
        [i.product_id]
      );
      return {
        productId: i.product_id,
        name: i.name,
        quantity: i.quantity,
        receivedQuantity: i.received_quantity,
        part: i.part,
        position: i.position,
        oemNumber: i.oem_number,
        fast: i.fast_delivery === true, shipMethod: i.ship_method || null, shipMethodZh: i.ship_method_zh || null,      // patch-fast-delivery
        attributes: attrRows.map((a) => ({ name: a.attribute_name, value: a.attribute_value })),
        // the inspection list (migration 129): the same lines on the hub portal and the hub app, and the ones already ticked
        ...inspection.inspectionFields(i, attrRows),
      };
    }));

    // Confirmed with the person: real "shipment X of Y" context --
    // every real hub_shipment sharing this same real order_id
    // (across every real supplier that order split into), ordered
    // consistently by id so the index is deterministic across
    // real requests.
    const { rows: siblingRows } = await db.query(
      `SELECT hs2.id, hs2.status, s2.name AS supplier_name
       FROM hub_shipments hs2
       JOIN supplier_sub_orders so2 ON so2.id = hs2.sub_order_id
       JOIN suppliers s2 ON s2.id = so2.supplier_id
       WHERE so2.order_id = $1
       ORDER BY hs2.id ASC`,
      [rows[0].order_id]
    );
    const shipmentIndex = siblingRows.findIndex((s) => String(s.id) === String(rows[0].id)) + 1;
    const totalShipments = siblingRows.length;
    const otherShipments = siblingRows
      .filter((s) => String(s.id) !== String(rows[0].id))
      .map((s) => ({ supplierName: s.supplier_name, status: s.status }));

    // Confirmed with the person: the real, permanent delivery address
    // snapshot for this order (migration 030) -- captured once at
    // order confirmation, never a live reference to a buyer's saved
    // address that could silently change later.
    // The hub reads ENGLISH (migration 094): hub staff cannot read an address the buyer typed in Arabic. The original is never changed.
    const hubAddress = await getHubAddressRow(rows[0].order_id);
    const addressRows = hubAddress ? [hubAddress] : [];
    // A REPLACEMENT for a faulty unit (migration 095) is handled like any other shipment, but staff are told what it is.
    const { rows: replacementRows } = await db.query('SELECT replacement_of FROM orders WHERE id = $1', [rows[0].order_id]);
    const deliveryAddress = addressRows.length > 0
      ? {
          recipientName: addressRows[0].recipient_name,
          phone: addressRows[0].phone,
          country: addressRows[0].country,
          city: addressRows[0].city,
          streetAddress: addressRows[0].street_address,
          postalCode: addressRows[0].postal_code,
          state: addressRows[0].state,
          nationalAddress: addressRows[0].national_address,
          // 'auto' = produced automatically from an Arabic address and not yet confirmed by the buyer or an admin
          englishSource: addressRows[0].english_source,
        }
      : null;

    const events = await attachEventsAndPhotos(rows[0]);
    const proof = await deliveryProof.loadProofForShipment(rows[0].id, { forAdmin: true });

    res.json({
      ...((await parcelFamily(db, [rows[0].id])).get(Number(rows[0].id)) || {}),      // patch-hub-family-green
      id: rows[0].id, status: rows[0].status, createdAt: rows[0].created_at, updatedAt: rows[0].updated_at,
      orderId: rows[0].order_id, supplierName: rows[0].supplier_name,
      together: await shipTogether.statusOf(rows[0].order_id).catch(() => null),      // patch-ship-together
      // Outcome of a flag once an admin has resolved it (migration 090); null until then. The admin's
      // internal note (resolution_notes) is deliberately NOT included: hub staff need the outcome, not
      // the platform's private remarks.
      draftPhotos: await draftPhotos.listFor(db, rows[0].id),      // the photos being added for the next step, a flag, or a fault return (migration 130)
      resolution: rows[0].resolution, resolvedAt: rows[0].resolved_at,
      faultCase: await (async () => {
        const { rows: fc } = await db.query('SELECT * FROM fault_cases WHERE shipment_id = $1', [rows[0].id]);
        return fc[0] ? faultCases.toHubDto(db, fc[0]) : null;
      })(),
      shipmentIndex, totalShipments, otherShipments,
      ...((await shipMethodsFor([rows[0].sub_order_id])).get(Number(rows[0].sub_order_id)) || { fast: false, shipMethod: null, shipMethodZh: null }),      // patch-fast-delivery
      items: itemsWithAttributes,
      deliveryAddress,
      replacementFor: replacementRows[0] ? replacementRows[0].replacement_of : null, // the order the buyer paid for, or null for a normal shipment
      // ending with "Delivered" once the delivery is confirmed with the buyer's code (the hub no longer confirms it itself)
      events: rows[0].status === 'delivered' && rows[0].delivered_at ? [...events, deliveredStep(rows[0], proof)] : events,
      deliveredAt: rows[0].delivered_at || null, deliveryConfirmedBy: rows[0].delivery_confirmed_by || null,
      // proof of delivery from the partner driver and every "couldn't deliver" (migration 120); the buyer's code is never shown to the hub
      deliveryProof: proof,
      deliveryAttempts: await deliveryProof.loadAttemptsForShipment(rows[0].id),
    });
  } catch (err) {
    next(err);
  }
});

// GET /me/shipments/:id/address-label -- confirmed with the person
// via mockup before implementing: a real, focused PDF containing
// just the delivery address (recipient, phone, full address, order
// ID) -- deliberately NOT the existing full itemized order receipt
// (a different real document for a different real audience). Mirrors
// the exact same real pdfkit/Arabic-font pattern already established
// in order/routes.js's own receipt generator.
router.get('/me/shipments/:id/address-label', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT hs.id, so.order_id
       FROM hub_shipments hs
       JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
       WHERE hs.id = $1 AND hs.hub_id = $2`,
      [req.params.id, req.user.hubId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Shipment not found' });

    // The label is printed from the ENGLISH address (migration 094), never the Arabic original.
    const addr = await getHubAddressRow(rows[0].order_id);
    if (!addr) return res.status(404).json({ error: 'No delivery address on file for this order' });

    // Confirmed with the person: the real "Shipment: 1 of 2" field --
    // same real sibling-shipment query/ordering already established
    // in the main shipment detail endpoint above, for a real,
    // deterministic index across every real supplier this order split
    // into.
    const { rows: siblingRows } = await db.query(
      `SELECT hs2.id
       FROM hub_shipments hs2
       JOIN supplier_sub_orders so2 ON so2.id = hs2.sub_order_id
       WHERE so2.order_id = $1
       ORDER BY hs2.id ASC`,
      [rows[0].order_id]
    );
    const shipmentIndex = siblingRows.findIndex((s) => String(s.id) === String(rows[0].id)) + 1;
    const totalShipments = siblingRows.length;

    const PDFDocument = require('pdfkit');
    const path = require('path');
    const fs = require('fs');

    // Confirmed critical fix, found via the person's own real server
    // crash log: doc.font() only reads a font file lazily on first
    // use -- if that happened AFTER res.setHeader/doc.pipe(res) had
    // already started the real response stream, a genuinely missing
    // file would crash the ENTIRE server process (a second, different
    // response can't be sent on an already-streaming one). Validated
    // here, before any header is set or the stream begins, so a
    // missing font cleanly returns a real 500 JSON error instead.
    const regularFontPath = path.join(__dirname, '../../../assets/noto-sans-arabic-regular.ttf');
    const boldFontPath = path.join(__dirname, '../../../assets/noto-sans-arabic-bold.ttf');
    const logoPath = path.join(__dirname, '../../../assets/leap-logo.png');
    if (!fs.existsSync(regularFontPath) || !fs.existsSync(boldFontPath) || !fs.existsSync(logoPath)) {
      return res.status(500).json({ error: 'Server is missing a required asset file -- contact support' });
    }

    // The courier's link (migration 096) is created BEFORE the PDF starts streaming, so it always exists by the time the label reaches anyone. If it
    // cannot be created the label is still produced, just without the QR.
    let proofLink = null;
    try { proofLink = await deliveryProof.ensureProofLink(rows[0].id); } catch (linkErr) { console.error('Could not create the courier link for the label (non-fatal):', linkErr.message); }

    // The label (design C, see ./addressLabelPdf.js): 4×6 in, black and white, only what the driver needs; the driver's link as a big QR only
    // (it is no longer printed as text).
    const { SIZE, drawAddressLabel } = require('./addressLabelPdf');
    const labelLogoPath = path.join(__dirname, '../../../assets/leap-logo-label.png');      // the Leap circle in black and white
    let qr = null;
    if (proofLink) {
      try { qr = require('qrcode').create(proofLink.url, { errorCorrectionLevel: 'M' }); } catch (qrErr) { console.error('Could not make the courier QR for the label (non-fatal):', qrErr.message); }
    }
    const doc = new PDFDocument({ margin: 0, size: SIZE });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="LEAP-address-${rows[0].order_id}.pdf"`);
    doc.pipe(res);
    drawAddressLabel(doc, {
      orderId: rows[0].order_id, parcel: [shipmentIndex, totalShipments], name: addr.recipient_name, phone: addr.phone,
      addressLines: [addr.street_address, [addr.city, addr.state, addr.postal_code].filter(Boolean).join(', '), addr.country].filter(Boolean),
      addressCode: addr.country === 'Saudi Arabia' ? addr.national_address : null, qr, arabic: require('../hub/addressLabelPdf').arabicSideOf(addr),      // patch-labels-redesign: the Arabic side
      logoPath: fs.existsSync(labelLogoPath) ? labelLogoPath : null, fonts: { arabicRegular: regularFontPath, arabicBold: boldFontPath },
    }, require('bidi-js')());
    doc.end();
  } catch (err) {
    next(err);
  }
});

// PATCH /me/shipments/:id/items/:productId/received  { receivedQuantity }
// Confirmed with the person: records the real, actual quantity a hub
// worker counted on arrival for this specific item, separate from
// the real quantity that was originally ordered. Deliberately does
// NOT auto-flag on a real mismatch -- explicitly confirmed, the
// worker decides for themselves whether to actually flag the
// shipment; this just records the real count.
router.patch('/me/shipments/:id/items/:productId/received', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const { receivedQuantity } = req.body || {};
    if (!Number.isInteger(receivedQuantity) || receivedQuantity < 0) {
      return res.status(400).json({ error: 'receivedQuantity must be a whole number of 0 or more' });
    }
    const { rows } = await db.query('SELECT sub_order_id FROM hub_shipments WHERE id = $1 AND hub_id = $2', [req.params.id, req.user.hubId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Shipment not found' });
    const { rows: updated } = await db.query(
      'UPDATE order_line_items SET received_quantity = $1 WHERE sub_order_id = $2 AND product_id = $3 RETURNING id',
      [receivedQuantity, rows[0].sub_order_id, req.params.productId]
    );
    if (updated.length === 0) return res.status(404).json({ error: 'Item not found on this shipment' });
    res.json({ productId: req.params.productId, receivedQuantity });
  } catch (err) {
    next(err);
  }
});

// POST /hub/me/shipments/:id/draft-photos/add | remove  { purpose: 'step' | 'flag' | 'fault_return', url } -- an evidence photo added to (or taken
// off) the form being filled in, kept until the step is confirmed, so the hub portal and the hub app show the same photos (migration 130).
// Answers { draftPhotos: { step, flag, fault_return } }.
for (const action of ['add', 'remove']) {
  router.post(`/me/shipments/:id/draft-photos/${action}`, requireAuth, requireRole('hub_staff'), async (req, res, next) => {
    try {
      const { purpose, url } = req.body || {};
      const list = await draftPhotos[action](db, { shipmentId: req.params.id, hubId: req.user.hubId, userId: req.user.sub, purpose, url });
      res.json({ draftPhotos: list });
    } catch (err) {
      if (err instanceof draftPhotos.DraftPhotoError) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });
}

// PUT /hub/me/shipments/:id/items/:productId/checks  { checked: [key, ...] } -- the inspection list's ticks for one item (migration 129), while
// the shipment is being inspected (opened). Answers { productId, checkedKeys }.
router.put('/me/shipments/:id/items/:productId/checks', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    res.json(await inspection.saveChecks(db, { shipmentId: req.params.id, hubId: req.user.hubId, productId: req.params.productId, checked: (req.body || {}).checked }));
  } catch (err) {
    if (err instanceof inspection.InspectionError) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

// POST /hub/me/shipments/:id/events  { step, notes?, photos: [url,...], trackingNumber? }
// Advances a shipment to its next real step. Enforces:
//   - ownership (this hub's shipment only)
//   - correct step order (can't skip ahead, can't go backward)
//   - at least 1 evidence photo per step (mandatory, matching the real
//     "evidence at each step" requirement)
//   - trackingNumber required specifically for the shipped_to_buyer step
router.post('/me/shipments/:id/events', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  const { step, notes, photos, trackingNumber, damageType } = req.body || {};
  if (!step) return res.status(400).json({ error: 'step is required' });
  if (!Array.isArray(photos) || photos.length < 1) {
    return res.status(400).json({ error: 'At least 1 evidence photo is required for this step' });
  }
  if ((step === 'shipped_to_buyer' || step === 'returned_to_supplier') && !trackingNumber) {
    return res.status(400).json({ error: `trackingNumber is required for the ${step} step` });
  }
  // Optional kind-of-problem for a flag (migration 090). Only meaningful on 'flagged'; ignored otherwise.
  if (damageType !== undefined && damageType !== null && !DAMAGE_TYPES.includes(damageType)) {
    return res.status(400).json({ error: `damageType must be one of: ${DAMAGE_TYPES.join(', ')}` });
  }

  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const shipCheck = await client.query('SELECT * FROM hub_shipments WHERE id = $1 AND hub_id = $2 FOR UPDATE', [req.params.id, req.user.hubId]);
    if (shipCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Shipment not found' });
    }
    const shipment = shipCheck.rows[0];

    // The parcel's real shipping cost (migration 127) must be recorded -- and, when it is dearer than planned, approved by an admin -- before it ships.
    if (step === 'shipped_to_buyer') {
      const cost = await parcelCosts.shipCheck(client, shipment.id);
      if (!cost.allowed) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: cost.error, code: cost.code });
      }
    }

    // The inspection list (migration 129): every line ticked and every item's received quantity entered, and equal to the order -- a different
    // quantity is flagged, and goes on only after Leap reviewed the flag and chose to continue.
    if (step === 'inspected') {
      const ok = await inspection.inspectCheck(client, shipment);
      if (!ok.allowed) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: ok.error, code: ok.code, gaps: ok.gaps });
      }
    }

    // The supplier's striped "hub use only" label must be removed or fully covered before the parcel is packed for the buyer, so a delivery driver
    // never scans the wrong code. ALLOW_TEST_SHORTCUTS=true in services/api/.env (automated tests only) skips it.
    // patch-ship-together: a parcel of a "ship together" order is packed only when every parcel of the order is at the hub
    if (step === 'packed') {
      const together = await shipTogether.packCheck(client, shipment);
      if (!together.ok) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: together.error, code: together.code });
      }
    }
    if (step === 'packed' && (req.body || {}).supplierLabelCovered !== true && process.env.ALLOW_TEST_SHORTCUTS !== 'true') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: "Remove the supplier's striped \"hub use only\" label, or cover it fully with the delivery label, and tick it before \"Confirm Packed\".", code: 'supplier_label_not_covered' });
    }

    let returnNotifications = [];
    if (step === 'flagged') {
      if (shipment.status === 'shipped_to_buyer' || shipment.status === 'flagged') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Cannot flag a shipment that is already ${shipment.status}` });
      }
    } else if (step === 'returned_to_supplier' || step === 'discarded_at_hub') {
      // The unit physically leaves the hub. Only for a flagged shipment whose fault an admin has CONFIRMED
      // (a fault case exists) and that hasn't been returned/discarded yet.
      if (shipment.status !== 'flagged') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Only a flagged shipment can be returned or discarded (this one is "${shipment.status}")` });
      }
      // patch-flags-simple: Leap's decision says what happens to the part; the hub cannot do the other thing
      const { rows: [pa] } = await client.query('SELECT part_action FROM fault_cases WHERE shipment_id = $1', [shipment.id]);
      if (pa && pa.part_action && pa.part_action !== (step === 'returned_to_supplier' ? 'back' : 'discard')) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: pa.part_action === 'back' ? 'Leap decided this part goes back to the supplier.' : pa.part_action === 'discard' ? 'Leap decided this part is discarded at the hub.' : 'Leap decided this part stays at the hub.' });
      }
      try {
        const returned = await faultCases.recordHubReturn(client, { shipmentId: shipment.id, method: step === 'returned_to_supplier' ? 'returned' : 'discarded' });
        returnNotifications = returned.notifications;
      } catch (faultErr) {
        await client.query('ROLLBACK');
        if (faultErr instanceof faultCases.FaultCaseError) return res.status(faultErr.status).json({ error: faultErr.message });
        throw faultErr;
      }
    } else {
      const currentIdx = STATUS_ORDER.indexOf(shipment.status);
      const expectedNext = currentIdx >= 0 && currentIdx < STATUS_ORDER.length - 1 ? STATUS_ORDER[currentIdx + 1] : null;
      if (step !== expectedNext) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: expectedNext
            ? `Out-of-order step: this shipment is at "${shipment.status}", the next valid step is "${expectedNext}", not "${step}"`
            : `This shipment is already at its final step ("${shipment.status}") and cannot be advanced further`,
        });
      }
    }

    const eventRes = await client.query(
      `INSERT INTO hub_shipment_events (shipment_id, step, notes, tracking_number, performed_by, damage_type) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [shipment.id, step, notes || null, (step === 'shipped_to_buyer' || step === 'returned_to_supplier') ? trackingNumber : null, req.user.sub, step === 'flagged' ? (damageType || null) : null]
    );
    const eventId = eventRes.rows[0].id;
    for (let i = 0; i < photos.length; i++) {
      await client.query('INSERT INTO hub_shipment_photos (event_id, url, sort_order) VALUES ($1, $2, $3)', [eventId, photos[i], i]);
    }
    await draftPhotos.clearFor(client, shipment.id);      // the photos now belong to this step's event (migration 130)
    await client.query('UPDATE hub_shipments SET status = $1, updated_at = now() WHERE id = $2', [step, shipment.id]);

    // Real, automatic return-case creation on a real flag (new) --
    // closes a gap this project's own README explicitly flagged as not
    // yet wired: "flag a quality issue" previously only made the
    // shipment visible to admin via GET /hub/flagged, with no real
    // dispute case actually opened -- an admin had to notice the flag
    // and manually start one elsewhere. Now genuinely automatic, in the
    // SAME transaction as the flag itself (atomic -- either both
    // happen, or neither does). No new migration/column needed to link
    // them: GET /hub/flagged below finds the matching case by joining
    // on sub_order_id, since a sub-order's hub_shipment is unique
    // (migration 011) and this flag always creates the case for it.
    if (step === 'flagged') {
      const { rows: subOrderRows } = await client.query(
        `SELECT so.order_id, o.buyer_id, o.guest_email
         FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id
         WHERE so.id = $1`,
        [shipment.sub_order_id]
      );
      const { order_id: orderId, buyer_id: buyerId, guest_email: guestEmail } = subOrderRows[0];
      const { rows: seqRows } = await client.query("SELECT nextval('return_case_id_seq') AS n");
      const caseId = `RC-${seqRows[0].n}`;
      await client.query(
        `INSERT INTO return_cases (id, order_id, sub_order_id, buyer_id, guest_email, reason, source, flag_flow) VALUES ($1, $2, $3, $4, $5, $6, 'hub', 'simple')`,      // patch-flags-simple: the simple flow
        [caseId, orderId, shipment.sub_order_id, buyerId, buyerId ? null : guestEmail, 'Quality issue flagged during hub inspection']
      );
      // The hub's report opens the hub's conversation with Leap and the supplier's conversation at once; Leap and the supplier are told after the
      // commit. The buyer is not messaged now: they hear major news only (a confirmed fault, the refund or the replacement).
      returnNotifications.push(...(await returnConversations.onHubFlag(client, { caseId, shipment, notes, damageType, userId: req.user.sub })));
    }

    // The hub shipping the parcel to the BUYER is the real "your order has shipped" moment, and the tracking number
    // that matters to the buyer is THIS one (hub -> buyer), not the supplier's domestic number to the hub.
    let shippedOrderId = null;
    if (step === 'shipped_to_buyer') {
      await deliveryProof.ensureProofLink(shipment.id, client); // the courier's link (migration 096) exists once the parcel is on its way
      const { rows: orderRows } = await client.query(
        `SELECT so.order_id, o.buyer_id FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.id = $1`, [shipment.sub_order_id]
      );
      shippedOrderId = orderRows[0].order_id;
      await createNotification({
        userId: orderRows[0].buyer_id, type: 'order_status', ...messages.orderShipped(shippedOrderId, trackingNumber),
        linkType: 'order', linkId: shippedOrderId,
      }, client);
    }

    await client.query('COMMIT');
    await faultCases.sendNotifications(returnNotifications);
    const { rows: updated } = await db.query('SELECT * FROM hub_shipments WHERE id = $1', [shipment.id]);
    res.status(201).json({ id: updated[0].id, status: updated[0].status, updatedAt: updated[0].updated_at });

    // Best-effort email AFTER the response, so a slow or unreachable mail server can never block the hub (same rule as
    // the delivery email below).
    if (shippedOrderId) {
      (async () => {
        try {
          const { rows: orderRows } = await db.query('SELECT buyer_id, guest_email FROM orders WHERE id = $1', [shippedOrderId]);
          let recipientEmail = orderRows[0]?.guest_email || null;
          let recipientName = null;
          if (orderRows[0]?.buyer_id) {
            const { rows: userRows } = await db.query('SELECT email, name FROM users WHERE id = $1', [orderRows[0].buyer_id]);
            if (userRows.length > 0) { recipientEmail = userRows[0].email; recipientName = userRows[0].name; }
          }
          if (recipientEmail) {
            const lang = await emailLanguageForAddress(recipientEmail);
            const { html, text } = shippingNotificationEmail({ recipientName, orderId: shippedOrderId, trackingNumber, lang });
            await sendTransactionalEmail({ to: recipientEmail, subject: emailSubject('orderShipped', lang, { orderId: shippedOrderId }), html, text, fallbackLogLabel: 'order-shipped' });
          }
        } catch (err) {
          console.error('Order shipped email failed (non-fatal):', err.message);
        }
      })();
    }
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// PATCH /me/shipments/:id/confirm-delivery { deliveryNote } — real
// manual delivery confirmation (migration 027, corrected from where
// this previously and incorrectly lived on the supplier's own
// endpoint). CONFIRMED design: real carrier tracking (the 17TRACK
// webhook) is the preferred, trusted path -- confirming delivery
// yourself here is a real, deliberate fallback, requiring a real short
// note explaining why (e.g. real tracking never updated), rather than
// a single click. Only valid once this shipment has genuinely reached
// 'shipped_to_buyer' -- there's no real "delivered" without a real
// completed final leg first.
router.patch('/me/shipments/:id/confirm-delivery', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  // Delivery is confirmed only with the buyer's code (the courier link): the hub can no longer mark a parcel delivered.
  // ALLOW_TEST_MANUAL_DELIVERY=true in services/api/.env keeps the old way, for automated tests only.
  if (process.env.ALLOW_TEST_MANUAL_DELIVERY !== 'true') {
    return res.status(403).json({ error: "Delivery is confirmed only with the buyer's code: the driver scans the parcel's QR code and enters the code the buyer gives him. The hub cannot mark a parcel delivered.", code: 'delivery_by_buyer_code_only' });
  }
  const { deliveryNote } = req.body || {};
  if (!deliveryNote || !deliveryNote.trim()) {
    return res.status(400).json({ error: 'A short note is required when manually confirming delivery yourself (e.g. why real carrier tracking didn\'t confirm it).' });
  }

  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const shipCheck = await client.query('SELECT * FROM hub_shipments WHERE id = $1 AND hub_id = $2 FOR UPDATE', [req.params.id, req.user.hubId]);
    if (shipCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Shipment not found' });
    }
    const shipment = shipCheck.rows[0];
    if (shipment.status === 'delivered') {
      await client.query('ROLLBACK');
      if (shipment.delivery_confirmed_by === 'carrier') {
        return res.status(400).json({ error: 'This shipment was already confirmed delivered by real carrier tracking.' });
      }
      return res.status(400).json({ error: 'This shipment is already marked delivered.' });
    }
    if (shipment.status !== 'shipped_to_buyer') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `This shipment must reach "shipped_to_buyer" before it can be confirmed delivered (currently: "${shipment.status}").` });
    }

    const { rows } = await client.query(
      `UPDATE hub_shipments SET status = 'delivered', delivered_at = now(), delivery_confirmed_by = 'hub_manual', delivery_note = $1, updated_at = now()
       WHERE id = $2 RETURNING *`,
      [deliveryNote.trim(), shipment.id]
    );

    // Real trigger (matches the same real class of notification as the
    // supplier's own 'shipped' one): a real final delivery notifies the
    // real buyer.
    const { rows: subOrderRows } = await client.query('SELECT order_id FROM supplier_sub_orders WHERE id = $1', [shipment.sub_order_id]);
    const orderId = subOrderRows[0]?.order_id;
    const { rows: orderRows } = await client.query('SELECT buyer_id FROM orders WHERE id = $1', [orderId]);
    await createNotification({
      userId: orderRows[0]?.buyer_id,
      type: 'order_status',
      ...messages.orderDelivered(orderId),
      linkType: 'order',
      linkId: orderId,
    }, client);

    await client.query('COMMIT');
    await faultCases.onShipmentDelivered(shipment.sub_order_id); // if this was a REPLACEMENT for a faulty unit, the fault case notes it (and may complete)

    // REAL BUG FOUND AND FIXED HERE, reported by an actual person: the
    // real response used to be sent AFTER attempting this email, with
    // no timeout configured on the SMTP transport at all (see
    // email/client.js) -- a slow or unreachable SMTP server could hang
    // this await forever, meaning the client's request stayed
    // "Pending" indefinitely even though the actual, critical status
    // update above had already succeeded and committed. A real,
    // best-effort side effect (this comment's own original words) must
    // never be able to block the real, already-successful response --
    // res.json now happens FIRST, and the email send genuinely runs
    // fire-and-forget afterward (not awaited by the response at all).
    res.json({ id: rows[0].id, status: rows[0].status, deliveredAt: rows[0].delivered_at, deliveryConfirmedBy: rows[0].delivery_confirmed_by });

    (async () => {
      try {
        const { rows: orderRows2 } = await db.query('SELECT buyer_id, guest_email FROM orders WHERE id = $1', [orderId]);
        let recipientEmail = orderRows2[0]?.guest_email || null;
        let recipientName = null;
        if (orderRows2[0]?.buyer_id) {
          const { rows: userRows } = await db.query('SELECT email, name FROM users WHERE id = $1', [orderRows2[0].buyer_id]);
          if (userRows.length > 0) { recipientEmail = userRows[0].email; recipientName = userRows[0].name; }
        }
        if (recipientEmail) {
          const lang = await emailLanguageForAddress(recipientEmail);
          const { html, text } = deliveryNotificationEmail({ recipientName, orderId, lang });
          await sendTransactionalEmail({ to: recipientEmail, subject: emailSubject('orderDelivered', lang, { orderId }), html, text, fallbackLogLabel: 'order-delivered-hub-manual' });
        }
      } catch (err) {
        console.error('Hub-confirmed delivery email failed (non-fatal):', err.message);
      }
    })();
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
module.exports.FLAG_RESOLUTIONS = FLAG_RESOLUTIONS;      // patch-flags-simple: faultCases/decide.js uses the same buyer message
