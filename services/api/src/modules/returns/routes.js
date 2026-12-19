const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, optionalAuth, requirePageAccess } = require('../auth/middleware');
const { createNotification } = require('../notifications/helpers');
const messages = require('../notifications/messages');
const flow = require('./returnFlow');
const tr = require('./translateMessages');      // patch-returns-translate: each person reads the return in their own language
const limits = require('./returnLimits');      // patch-return-limits: cancel a return, ask again, buyers who return a lot
const conv = require('./conversations');      // the hub's report / the buyer's request open the supplier's conversation; Leap <-> hub (migration 149)      // approve with a refund, where the part goes, part received + stock back (migration 146)

/**
 * Returns/disputes module — BUY-053, SUP-030, and the admin arbitration
 * side of return/dispute handling.
 *
 * CRITICAL: this module maintains TWO SEPARATE message threads per case
 * (buyer<->admin and supplier<->admin) rather than one shared thread —
 * see the header comment in migration 007_return_cases.sql for why this
 * is a structural enforcement of the "no direct buyer<->supplier contact"
 * business rule, not just a UI choice. Every route below only ever reads
 * or writes ONE of the two message tables — there is no code path in this
 * file that could leak one party's messages to the other, even by mistake.
 *
 * ROUTE ORDERING NOTE: the /supplier/me... routes are declared BEFORE the
 * generic admin /:id routes further down. Express matches routes in
 * declaration order, and /:id would otherwise incorrectly swallow
 * /supplier/me (treating "supplier" as the :id param) — this ordering is
 * required, not stylistic.
 */
const router = express.Router();

async function nextCaseId(client) {
  const { rows } = await client.query("SELECT nextval('return_case_id_seq') AS n");
  return `RC-${rows[0].n}`;
}

function toCaseSummaryDto(row) {
  return {
    id: row.id,
    orderId: row.order_id,
    subOrderId: row.sub_order_id,
    buyerId: row.buyer_id,
    guestEmail: row.guest_email,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cancelledAt: row.cancelled_at || null, needsCheck: Boolean(row.needs_check),      // patch-return-limits
    // migration 146: the reason from the list, and what was decided (where the part goes, the refund); never the provider's error text
    ...(({ refundError, refundReference, ...rest }) => rest)(flow.decisionDto(row)),
  };
}

// The admin's view of a case (list and page): the buyer's email, the supplier, the parts, and whether it has waited too long.
const ADMIN_CASE_SQL = `SELECT rc.*, u.email AS buyer_email, s.name AS supplier_name, so.hub_id AS order_hub_id,
         h.name AS return_hub_name, h.address AS return_hub_address,
         (SELECT string_agg(COALESCE(p.name, oli.product_id::text) || ' × ' || oli.quantity, ', ') FROM order_line_items oli LEFT JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = rc.sub_order_id) AS items,
         (rc.status = 'awaiting' AND rc.created_at < now() - make_interval(hours => $1::int)) AS overdue,
         (SELECT COUNT(*) FROM return_case_supplier_messages m WHERE m.case_id = rc.id AND m.sender_role = 'supplier' AND m.created_at > COALESCE(rc.admin_read_at, '-infinity'::timestamptz))::int AS unread_supplier,
         (SELECT COUNT(*) FROM return_case_buyer_messages m WHERE m.case_id = rc.id AND m.sender_role = 'buyer' AND m.created_at > COALESCE(rc.admin_read_at, '-infinity'::timestamptz))::int AS unread_buyer,
         (SELECT COUNT(*) FROM return_case_hub_messages m WHERE m.case_id = rc.id AND m.sender_role = 'hub' AND m.created_at > COALESCE(rc.admin_read_at, '-infinity'::timestamptz))::int AS unread_hub
  FROM return_cases rc
  JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
  JOIN suppliers s ON s.id = so.supplier_id
  LEFT JOIN users u ON u.id = rc.buyer_id
  LEFT JOIN hubs h ON h.id = rc.return_hub_id`;

function toAdminCaseDto(row) {
  const d = flow.decisionDto(row);
  return {
    ...toCaseSummaryDto(row),
    refundError: d.refundError, refundReference: d.refundReference,
    buyerEmail: row.buyer_email || row.guest_email || null,
    supplierName: row.supplier_name || null,
    items: row.items || '',
    orderHubId: row.order_hub_id || null,
    overdue: Boolean(row.overdue),
    unreadSupplier: Number(row.unread_supplier || 0), unreadBuyer: Number(row.unread_buyer || 0),      // patch-returns-messages
    unreadHub: Number(row.unread_hub || 0), source: row.source || 'buyer',      // migration 149
    supplierAskCount: Number(row.supplier_ask_count || 1), supplierAskedAt: row.supplier_asked_at || row.created_at, supplierRemindedAt: row.supplier_reminded_at || null,      // migration 150
    supplierAnswer: row.supplier_answer || null, supplierAnswerNote: row.supplier_answer_note || null, supplierAnsweredAt: row.supplier_answered_at || null,      // migration 147
  };
}

// The hub the buyer was told to send the part to (name and address), for the buyer's own page.
async function withReturnHub(row) {
  if (!row.return_hub_id) return row;
  const { rows } = await db.query('SELECT name, address FROM hubs WHERE id = $1', [row.return_hub_id]);
  return { ...row, return_hub_name: rows[0]?.name || null, return_hub_address: rows[0]?.address || null };
}

async function inTx(fn) {
  const client = await db.getPool().connect();
  try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r; }
  catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; }
  finally { client.release(); }
}
// A supplier or the buyer wrote on a return: the admins' bell (patch-returns-messages). Never fails the request.
async function tellAdminsAboutMessage(caseId, who, message) {
  try {
    const { rows } = await db.query('SELECT order_id FROM return_cases WHERE id = $1', [caseId]);
    const short = String(await tr.toEnglish(message)).replace(/\s+/g, ' ').trim();      // patch-returns-translate: in English
    const { notifyAdmins } = require('../orderResponse/noAnswer');
    await notifyAdmins({ title: `Return ${caseId}: new message from the ${({ supplier: 'supplier', buyer: 'buyer', hub: 'hub' })[who] || who}`, body: short.length > 160 ? `${short.slice(0, 157)}…` : short }, rows[0]?.order_id || null);
  } catch (err) { console.error('[returns] admin notification failed (non-fatal):', err.message); }
}

function flowError(res, err, next) {
  if (err instanceof flow.ReturnFlowError) return res.status(err.status).json({ error: err.message });
  return next(err);
}

function toSupplierCaseDto(row) {
  return {
    id: row.id,
    orderId: row.order_id,
    subOrderId: row.sub_order_id,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // migration 147: what the supplier checks before answering. The buyer's photos of the part, never the buyer's name or messages.
    reasonCode: row.reason_code || null,
    items: row.item_list || [],
    photos: row.photo_urls || [],
    supplierAnswer: row.supplier_answer || null,
    supplierAnswerNote: row.supplier_answer_note || null,
    supplierAnsweredAt: row.supplier_answered_at || null,
    canAnswer: ['awaiting', 'in_progress'].includes(row.status) && !row.has_fault,      // not once the hub was told to send the part back
    sendBack: row.send_back ?? null,
    receivedAt: row.received_at || null,
    receivedCondition: row.received_condition || null,
    // patch-returns-hub-evidence: the hub flagged the parcel at inspection: its note, the kind of problem and its photos
    source: row.source || 'buyer', hasFault: Boolean(row.has_fault),      // migration 149
    askCount: Number(row.supplier_ask_count || 1), costBearer: row.cost_bearer || null,      // migration 150
    buyerRequest: row.buyer_request ? row.buyer_request.split('\n\n').slice(1).join('\n\n') || null : null,      // the buyer's words from their first request
    hubEvidence: row.hub_flag ? { notes: row.hub_flag.notes || null, damageType: row.hub_flag.damageType || null, at: row.hub_flag.at, photos: row.hub_flag.photos || [], by: row.hub_flag.by && row.hub_flag.by.name ? row.hub_flag.by : null } : null,      // patch-flags-simple: by = the hub person's name and photo (no email)
    flagSimple: row.source === 'hub' && row.flag_flow === 'simple',      // patch-flags-simple: answered once (fault or not, the part, what the buyer gets)
    supplierChoice: row.supplier_part_choice ? { part: row.supplier_part_choice, buyer: row.supplier_buyer_choice, eta: row.supplier_replace_eta ? new Date(row.supplier_replace_eta).toLocaleDateString('en-CA') : null } : null,
  };
}
// The parts and the buyer's photos, for the supplier's list and case (migration 147)
const SUPPLIER_CASE_EXTRA = `,
  (SELECT json_agg(url ORDER BY sort_order) FROM return_case_photos WHERE case_id = rc.id) AS photo_urls,
  (SELECT json_agg(json_build_object('name', COALESCE(p.name, oli.product_id::text), 'quantity', oli.quantity, 'productId', oli.product_id) ORDER BY oli.product_id)
     FROM order_line_items oli LEFT JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = rc.sub_order_id) AS item_list,
  (SELECT json_build_object('notes', e.notes, 'damageType', e.damage_type, 'at', e.created_at,
            'photos', (SELECT json_agg(ph.url ORDER BY ph.sort_order) FROM hub_shipment_photos ph WHERE ph.event_id = e.id),
            'by', (SELECT json_build_object('name', u.name, 'avatarUrl', u.avatar_url) FROM users u WHERE u.id = e.performed_by))
     FROM hub_shipment_events e JOIN hub_shipments hs ON hs.id = e.shipment_id
     WHERE hs.sub_order_id = rc.sub_order_id AND e.step = 'flagged' ORDER BY e.created_at DESC LIMIT 1) AS hub_flag,
  EXISTS (SELECT 1 FROM fault_cases fc WHERE fc.sub_order_id = rc.sub_order_id) AS has_fault,
  (SELECT m.message FROM return_case_supplier_messages m WHERE m.case_id = rc.id AND m.sender_role = 'buyer' ORDER BY m.created_at, m.id LIMIT 1) AS buyer_request`;      // patch-returns-hub-evidence

// ============================================================
// Buyer-facing: create a return request (guest checkout compatible).
// ============================================================

// POST /returns  { subOrderId, reason, message, guestEmail?, photos? }
router.post('/', optionalAuth, async (req, res, next) => {
  const { subOrderId, message, guestEmail, photos } = req.body || {};
  // migration 146: the reason from the list (website); the app may still send its own words as `reason`
  const reasonCode = flow.REASONS[req.body?.reasonCode] ? req.body.reasonCode : null;
  const reason = typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim() : reasonCode ? flow.REASONS[reasonCode].en : null;
  if (!subOrderId || !reason || !message) {
    return res.status(400).json({ error: 'subOrderId, reason, and message are required' });
  }
  if (photos !== undefined && !Array.isArray(photos)) {
    return res.status(400).json({ error: 'photos must be an array of URLs if provided' });
  }
  const buyerId = req.user ? req.user.sub : null;
  if (!buyerId && !guestEmail) {
    return res.status(400).json({ error: 'guestEmail is required when not logged in' });
  }

  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    // patch-race-fixes: the part is LOCKED (two taps at once wait for each other), and checked to be the caller's own: before, anyone could
    // open a return on any order's part by its number (the numbers simply count up).
    const subOrderCheck = await client.query(
      `SELECT so.id, so.order_id, so.status AS sub_order_status, o.status AS order_status, hs.delivered_at, o.buyer_id, o.guest_email
       FROM supplier_sub_orders so
       JOIN orders o ON o.id = so.order_id
       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
       WHERE so.id = $1
       FOR UPDATE OF so`,
      [subOrderId]
    );
    const ownCheck = subOrderCheck.rows[0];
    const isOwner = ownCheck && (req.user && req.user.role === 'admin' ? true : buyerId ? ownCheck.buyer_id === buyerId
      : !ownCheck.buyer_id && ownCheck.guest_email && String(ownCheck.guest_email).trim().toLowerCase() === String(guestEmail).trim().toLowerCase());
    if (subOrderCheck.rows.length === 0 || !isOwner) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Sub-order not found' });
    }
    const { rows: openCases } = await client.query("SELECT id FROM return_cases WHERE sub_order_id = $1 AND status IN ('awaiting', 'in_progress', 'approved') LIMIT 1", [subOrderId]);
    if (openCases.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A return is already open for this part.', code: 'return_already_open', caseId: openCases[0].id });
    }
    const orderId = subOrderCheck.rows[0].order_id;
    const deliveredAt = subOrderCheck.rows[0].delivered_at;
    if (subOrderCheck.rows[0].sub_order_status === 'cancelled' || subOrderCheck.rows[0].order_status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'A cancelled order cannot be returned.' });
    }

    if (!deliveredAt) {      // patch-return-after-delivery: before delivery the buyer cancels the part, or writes to Leap
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This part has not been delivered yet, so it cannot be returned. You can cancel it while it has not shipped, or write to Leap.', code: 'not_delivered' });
    }
    // Real return window (migration 024) -- confirmed: admin-
    // configurable, 3-7 real days. Only enforced once a real delivery
    // has actually happened; an undelivered sub-order has no real
    // window to have expired yet.
    if (deliveredAt) {
      const { rows: settingRows } = await client.query("SELECT value FROM platform_settings WHERE key = 'return_window_days'");
      const windowDays = Number(settingRows[0]?.value ?? 7);
      const deadline = new Date(deliveredAt);
      deadline.setDate(deadline.getDate() + windowDays);
      if (new Date() > deadline) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `The return window (${windowDays} days after delivery) has passed for this order.` });
      }
    }

    // patch-return-limits: asked again too often after a cancel, already returned, returns closed, or over the limit (then Leap checks first)
    let limit;
    try { limit = await limits.checkFiling(client, { buyerId: ownCheck.buyer_id, guestEmail: ownCheck.guest_email, subOrderId, reasonCode }); }
    catch (e) {
      if (!(e instanceof limits.ReturnLimitError)) throw e;
      await client.query('ROLLBACK');
      return res.status(e.status).json({ error: e.message, ...e.extra });
    }
    const id = await nextCaseId(client);
    await client.query(
      `INSERT INTO return_cases (id, order_id, sub_order_id, buyer_id, guest_email, reason, reason_code) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, orderId, subOrderId, buyerId, buyerId ? null : guestEmail, reason, reasonCode]
    );
    await client.query(
      `INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'buyer', $2)`,
      [id, message]
    );
    if (limit.needsCheck) await client.query('UPDATE return_cases SET needs_check = true, buyer_return_number = $2 WHERE id = $1', [id, limit.number]);      // patch-return-limits
    await conv.copyBuyerRequest(client, { caseId: id, reason, message });      // the supplier sees this first request only (migration 149)
    // Optional evidence photos (migration 043) -- deliberately optional,
    // not required: unlike a hub inspection step (mandatory photo per
    // step) or a supplier's product listing (mandatory minimum photo
    // count), a buyer's return request has no equivalent hard business
    // rule requiring one. Photos genuinely help arbitration, but
    // forcing one on, say, a "wrong item shipped" claim where the
    // packing slip alone tells the whole story would be friction with
    // no real benefit.
    if (Array.isArray(photos) && photos.length > 0) {
      for (let i = 0; i < photos.length; i++) {
        await client.query('INSERT INTO return_case_photos (case_id, url, sort_order) VALUES ($1, $2, $3)', [id, photos[i], i]);
      }
    }
    await client.query('COMMIT');
    await flow.afterFiled({ id, orderId, subOrderId, reasonCode });
    if (limit.needsCheck) await limits.afterFiledOverLimit({ caseId: id, orderId, counted: limit.stats.counted, rules: limit.rules });      // patch-return-limits      // the supplier is told (never fails the request)
    try {
      const { notifyAdmins } = require('../orderResponse/noAnswer');
      await notifyAdmins({ title: `New return ${id}`, body: `Order ${orderId}: ${reason}` }, orderId);      // and the admins, at the same moment (migration 149)
    } catch (err) { console.error('[returns] admin notification failed (non-fatal):', err.message); }
    res.status(201).json({ id, orderId, subOrderId, reason, reasonCode, status: 'awaiting', needsCheck: limit.needsCheck });      // patch-return-limits
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ============================================================
// Supplier-facing (declared BEFORE the admin /:id routes — see note above).
// Only ever touches the supplier<->admin thread for cases tied to their
// own sub-orders. Never sees the buyer's thread or identity.
// ============================================================

router.get('/supplier/me', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT rc.*${SUPPLIER_CASE_EXTRA} FROM return_cases rc
       JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
       WHERE so.supplier_id = $1
       ORDER BY rc.created_at DESC, rc.id DESC`,      // patch-flags-simple: the newest return first, then the next
      [req.user.supplierId]
    );
    res.json(await tr.forSupplierList(rows.map(toSupplierCaseDto), req.user.supplierId));      // patch-returns-translate
  } catch (err) {
    next(err);
  }
});

router.get('/supplier/me/:id', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT rc.*${SUPPLIER_CASE_EXTRA} FROM return_cases rc
       JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
       WHERE rc.id = $1 AND so.supplier_id = $2`,
      [req.params.id, req.user.supplierId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Return case not found' });

    const { rows: supplierMessages } = await db.query(
      'SELECT sender_role, message, created_at FROM return_case_supplier_messages WHERE case_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    res.json(await tr.forSupplierCase({      // patch-returns-translate: in the supplier's portal language
      ...toSupplierCaseDto(rows[0]),
      messages: supplierMessages.map((m) => ({ senderRole: m.sender_role, message: m.message, createdAt: m.created_at })),
    }, req.user.supplierId));
  } catch (err) {
    next(err);
  }
});

// POST /returns/supplier/me/:id/answer  { answer: 'accept' | 'decline', note }   migration 147
// The supplier's view on the return, after checking the buyer's photos. A "decline" needs a reason. It can be changed until the admin decides;
// the admin still makes the decision. It is written into the supplier thread and the admins are told.
router.post('/supplier/me/:id/answer', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const answer = req.body?.answer;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
    if (!['accept', 'decline'].includes(answer)) return res.status(400).json({ error: 'answer must be "accept" or "decline".' });
    if (answer === 'decline' && note.length < 3) return res.status(400).json({ error: 'Please say why you do not accept the return.' });
    // patch-flags-simple: a hub flag (simple flow) is answered once: a fault or not; if a fault, what happens to the part and what the buyer gets
    const { rows: [pre] } = await db.query('SELECT source, flag_flow FROM return_cases WHERE id = $1', [req.params.id]);
    const simple = Boolean(pre && pre.source === 'hub' && pre.flag_flow === 'simple');
    let choice = { part: null, buyer: null, eta: null };
    if (simple && answer === 'accept') {
      const part = req.body?.part; const buyer = req.body?.buyer; const eta = typeof req.body?.eta === 'string' ? req.body.eta.slice(0, 10) : '';
      if (!['back', 'discard'].includes(part)) return res.status(400).json({ error: 'Choose what happens to the part: sent back to you, or discarded at the hub.' });
      if (!['replace', 'refund'].includes(buyer)) return res.status(400).json({ error: 'Choose what the buyer gets: a replacement from you, or a refund.' });
      if (buyer === 'replace') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(eta) || Number.isNaN(Date.parse(eta))) return res.status(400).json({ error: 'Give the date you ship the replacement.' });
        if (eta < new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10)) return res.status(400).json({ error: 'The replacement date cannot be in the past.' });
      }
      choice = { part, buyer, eta: buyer === 'replace' ? eta : null };
    }
    const { rows } = await db.query(
      `UPDATE return_cases rc SET supplier_answer = $3, supplier_answer_note = $4, supplier_answered_at = now(), updated_at = now()
       FROM supplier_sub_orders so
       WHERE rc.id = $1 AND so.id = rc.sub_order_id AND so.supplier_id = $2 AND rc.status IN ('awaiting', 'in_progress')
         AND NOT EXISTS (SELECT 1 FROM fault_cases fc WHERE fc.sub_order_id = rc.sub_order_id)
       RETURNING rc.*`,
      [req.params.id, req.user.supplierId, answer, note || null]
    );
    if (rows.length === 0) {
      const own = await db.query('SELECT rc.status FROM return_cases rc JOIN supplier_sub_orders so ON so.id = rc.sub_order_id WHERE rc.id = $1 AND so.supplier_id = $2', [req.params.id, req.user.supplierId]);
      if (own.rows.length === 0) return res.status(404).json({ error: 'Return case not found' });
      return res.status(409).json({ error: 'Leap has already decided this return (or the hub is sending the part back), so the answer can no longer be changed.' });
    }
    const text = answer === 'accept'
      ? `同意退货${note ? `：${note}` : ''}\nAccepts the return${note ? `: ${note}` : ''}`
      : `不同意退货：${note}\nDoes not accept the return: ${note}`;
    if (simple) await db.query('UPDATE return_cases SET supplier_part_choice = $2, supplier_buyer_choice = $3, supplier_replace_eta = $4 WHERE id = $1', [req.params.id, choice.part, choice.buyer, choice.eta]);
    const choiceText = simple && answer === 'accept'
      ? `\n${choice.part === 'back' ? '配件：退回给我' : '配件：质检中心销毁'}；${choice.buyer === 'replace' ? `买家：我补发新件（${choice.eta} 前发货）` : '买家：退款'}\n${choice.part === 'back' ? 'The part: send it back to me' : 'The part: discard it at the hub'}; ${choice.buyer === 'replace' ? `the buyer: a replacement from me, shipped by ${choice.eta}` : 'the buyer: a refund'}`
      : '';
    await db.query("INSERT INTO return_case_supplier_messages (case_id, sender_role, message) VALUES ($1, 'supplier', $2)", [req.params.id, text + choiceText]);
    try {
      const { notifyAdmins } = require('../orderResponse/noAnswer');
      await notifyAdmins({ title: `Return ${req.params.id}: the supplier ${answer === 'accept' ? 'accepts' : 'does not accept'}`, body: answer === 'accept' ? `The supplier accepts return ${req.params.id}${note ? `: ${note}` : '.'}` : `The supplier does not accept return ${req.params.id}: ${note}` }, rows[0].order_id);
    } catch (err) { console.error('[returns] admin notification failed (non-fatal):', err.message); }
    // migration 149: the supplier accepted a return the hub found: the hub is told at once to send the part back to the supplier's return address
    // patch-flags-simple: the simple flow follows the flag rules (with "do what they chose", a yes is carried out at once); old flags keep the old step
    const sentBack = simple ? await require('../faultCases/decide').afterSupplierAnswer(req.params.id).then((r) => ({ done: Boolean(r.done) }))
      : answer === 'accept' && rows[0].source === 'hub' ? await conv.sendBackAfterSupplierAccepts(req.params.id) : { done: false };
    const { rows: [full] } = await db.query(`SELECT rc.*${SUPPLIER_CASE_EXTRA} FROM return_cases rc WHERE rc.id = $1`, [req.params.id]);
    res.json({ ...toSupplierCaseDto(full), sentToHub: sentBack.done, hasReturnAddress: sentBack.hasReturnAddress ?? null });
  } catch (err) {
    next(err);
  }
});

// POST /returns/supplier/me/:id/messages — supplier replies to admin.
router.post('/supplier/me/:id/messages', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message is required' });

    const ownershipCheck = await db.query(
      `SELECT rc.id FROM return_cases rc
       JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
       WHERE rc.id = $1 AND so.supplier_id = $2`,
      [req.params.id, req.user.supplierId]
    );
    if (ownershipCheck.rows.length === 0) return res.status(404).json({ error: 'Return case not found' });

    await db.query(`INSERT INTO return_case_supplier_messages (case_id, sender_role, message) VALUES ($1, 'supplier', $2)`, [req.params.id, message]);
    await db.query('UPDATE return_cases SET updated_at = now() WHERE id = $1', [req.params.id]);
    await tellAdminsAboutMessage(req.params.id, 'supplier', message);      // patch-returns-messages
    res.status(201).json({ senderRole: 'supplier', message });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Buyer-facing: view and continue your OWN return cases (login required).
// Declared BEFORE the generic admin /:id routes below, for the same
// reason /supplier/me... is — otherwise /my-cases would be swallowed by
// /:id. Symmetric with the supplier-facing view: a buyer here sees ONLY
// their own buyer<->admin thread, never the supplier<->admin thread —
// same structural isolation, enforced in the other direction.
// ============================================================

router.get('/my-cases', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM return_cases WHERE buyer_id = $1 ORDER BY updated_at DESC', [req.user.sub]);
    res.json(rows.map(toCaseSummaryDto));
  } catch (err) {
    next(err);
  }
});

// GET /returns/my-cases/:id — real gap closed here: previously
// requireAuth only, so a guest who filed a return (POST / above
// supports guestEmail) could never check on it again. Now optionalAuth,
// matching the EXACT security pattern GET /order/:id already uses: a
// logged-in buyer sees their own case as before, OR a guest supplying
// the real ?guestEmail= this case was actually filed under (a second
// factor beyond just knowing the case ID, same reasoning as the order
// module's own header comment).
router.get('/my-cases/:id', optionalAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM return_cases WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Return case not found' });
    const caseRow = rows[0];

    const isOwningBuyer = req.user && caseRow.buyer_id && req.user.sub === caseRow.buyer_id;
    const guestEmailMatches = caseRow.guest_email && req.query.guestEmail && req.query.guestEmail === caseRow.guest_email;
    if (!isOwningBuyer && !guestEmailMatches) return res.status(404).json({ error: 'Return case not found' });

    const { rows: buyerMessages } = await db.query(
      'SELECT sender_role, message, created_at FROM return_case_buyer_messages WHERE case_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    const { rows: photoRows } = await db.query('SELECT url FROM return_case_photos WHERE case_id = $1 ORDER BY sort_order', [req.params.id]);
    // Deliberately NOT including supplierMessages here — see header note.
    res.json(await tr.forBuyer({      // patch-returns-translate: Leap's messages in the buyer's language
      ...toCaseSummaryDto(await withReturnHub(caseRow)),
      messages: buyerMessages.map((m) => ({ senderRole: m.sender_role, message: m.message, createdAt: m.created_at })),
      photos: photoRows.map((p) => p.url),
    }, caseRow.id));
  } catch (err) {
    next(err);
  }
});

// POST /returns/my-cases/:id/messages  { message, guestEmail? } — buyer
// OR guest (matching email) follows up on their own case. Same
// optionalAuth + guestEmail-match pattern as the GET above.
router.post('/my-cases/:id/messages', optionalAuth, async (req, res, next) => {
  try {
    const { message, guestEmail } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message is required' });

    const { rows } = await db.query('SELECT * FROM return_cases WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Return case not found' });
    const caseRow = rows[0];

    const isOwningBuyer = req.user && caseRow.buyer_id && req.user.sub === caseRow.buyer_id;
    const guestEmailMatches = caseRow.guest_email && guestEmail && guestEmail === caseRow.guest_email;
    if (!isOwningBuyer && !guestEmailMatches) return res.status(404).json({ error: 'Return case not found' });

    await db.query(`INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'buyer', $2)`, [req.params.id, message]);
    await db.query('UPDATE return_cases SET updated_at = now() WHERE id = $1', [req.params.id]);
    await tellAdminsAboutMessage(req.params.id, 'buyer', message);      // patch-returns-messages
    res.status(201).json({ senderRole: 'buyer', message });
  } catch (err) {
    next(err);
  }
});

// POST /returns/my-cases/:id/cancel  { guestEmail? }   the buyer cancels their return while Leap has not decided (patch-return-limits)
router.post('/my-cases/:id/cancel', optionalAuth, async (req, res, next) => {
  try {
    const result = await inTx((c) => limits.cancelByBuyer(c, { caseId: req.params.id, userId: req.user ? req.user.sub : null, guestEmail: req.body?.guestEmail || null }));
    await limits.afterCancel(result);
    res.json(toCaseSummaryDto(result.rc));
  } catch (err) {
    if (err instanceof limits.ReturnLimitError) return res.status(err.status).json({ error: err.message, ...err.extra });
    next(err);
  }
});

// ============================================================
// Hub staff: the returned parts the buyers send to THIS hub (migration 146), and "Received". Declared before the admin /:id routes.
// ============================================================

router.get('/hub/me', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT rc.id, rc.order_id, rc.reason, rc.reason_code, rc.decided_at, rc.received_at, rc.received_condition, rc.restocked_qty, s.name AS supplier_name,
              (SELECT json_agg(json_build_object('name', COALESCE(p.name, oli.product_id::text), 'quantity', oli.quantity) ORDER BY oli.product_id)
                 FROM order_line_items oli LEFT JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = rc.sub_order_id) AS items
       FROM return_cases rc
       JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
       JOIN suppliers s ON s.id = so.supplier_id
       WHERE rc.return_hub_id = $1 AND rc.send_back = true
         AND ((rc.received_at IS NULL AND rc.status = 'approved') OR rc.received_at > now() - interval '30 days')
       ORDER BY (rc.received_at IS NOT NULL), COALESCE(rc.received_at, rc.decided_at) DESC`,
      [req.user.hubId]
    );
    res.json(rows.map((r) => ({
      id: r.id, orderId: r.order_id, reason: r.reason, reasonCode: r.reason_code || null, approvedAt: r.decided_at,
      receivedAt: r.received_at || null, receivedCondition: r.received_condition || null, restockedQty: r.restocked_qty, supplierName: r.supplier_name, items: r.items || [],
    })));
  } catch (err) {
    next(err);
  }
});

// ---- migration 149: the hub's conversation with Leap about the parcels it flagged ----
// GET /returns/hub/me/conversations   each return this hub found (open, or closed in the last 30 days), with its messages and how many are new
router.get('/hub/me/conversations', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT rc.id, rc.order_id, rc.status, rc.hub_read_at, rc.updated_at, hs.id AS shipment_id, s.name AS supplier_name,
              (SELECT json_agg(json_build_object('name', COALESCE(p.name, oli.product_id::text), 'quantity', oli.quantity) ORDER BY oli.product_id)
                 FROM order_line_items oli LEFT JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = rc.sub_order_id) AS items,
              (SELECT json_agg(json_build_object('senderRole', m.sender_role, 'message', m.message, 'createdAt', m.created_at) ORDER BY m.created_at, m.id)
                 FROM return_case_hub_messages m WHERE m.case_id = rc.id) AS messages
       FROM return_cases rc
       JOIN hub_shipments hs ON hs.sub_order_id = rc.sub_order_id
       JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
       JOIN suppliers s ON s.id = so.supplier_id
       WHERE rc.source = 'hub' AND hs.hub_id = $1 AND (rc.status NOT IN ('completed', 'rejected') OR rc.updated_at > now() - interval '30 days')
       ORDER BY rc.updated_at DESC`,
      [req.user.hubId]
    );
    res.json(rows.map((r) => {
      const messages = r.messages || [];
      const readAt = r.hub_read_at ? new Date(r.hub_read_at).getTime() : 0;
      return {
        caseId: r.id, orderId: r.order_id, status: r.status, shipmentId: r.shipment_id, supplierName: r.supplier_name, items: r.items || [], messages,
        unread: messages.filter((m) => m.senderRole === 'admin' && new Date(m.createdAt).getTime() > readAt).length,
      };
    }));
  } catch (err) {
    next(err);
  }
});

async function hubOwnsCase(caseId, hubId) {
  const { rows } = await db.query(
    `SELECT rc.id, rc.order_id FROM return_cases rc JOIN hub_shipments hs ON hs.sub_order_id = rc.sub_order_id WHERE rc.id = $1 AND rc.source = 'hub' AND hs.hub_id = $2`,
    [caseId, hubId]);
  return rows[0] || null;
}

// POST /returns/hub/me/conversations/:id/messages  { message }   reaches Leap only
router.post('/hub/me/conversations/:id/messages', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 4000) : '';
    if (!message) return res.status(400).json({ error: 'message is required' });
    const rc = await hubOwnsCase(req.params.id, req.user.hubId);
    if (!rc) return res.status(404).json({ error: 'Return case not found' });
    await db.query("INSERT INTO return_case_hub_messages (case_id, sender_role, sender_id, message) VALUES ($1, 'hub', $2, $3)", [rc.id, req.user.sub, message]);
    await db.query('UPDATE return_cases SET updated_at = now(), hub_read_at = now() WHERE id = $1', [rc.id]);
    await tellAdminsAboutMessage(rc.id, 'hub', message);
    res.status(201).json({ senderRole: 'hub', message });
  } catch (err) {
    next(err);
  }
});

// POST /returns/hub/me/conversations/:id/read   the hub opened the conversation
router.post('/hub/me/conversations/:id/read', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const rc = await hubOwnsCase(req.params.id, req.user.hubId);
    if (!rc) return res.status(404).json({ error: 'Return case not found' });
    await db.query('UPDATE return_cases SET hub_read_at = now() WHERE id = $1', [rc.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /returns/hub/me/:id/received  { condition: 'good' | 'damaged' }   good = back to stock
router.post('/hub/me/:id/received', requireAuth, requireRole('hub_staff'), async (req, res, next) => {
  try {
    const result = await inTx((c) => flow.markReceived(c, { caseId: req.params.id, condition: req.body?.condition, userId: req.user.sub, hubId: req.user.hubId }));
    await flow.afterReceived(result);
    res.json({ id: req.params.id, receivedAt: result.rc.received_at, receivedCondition: result.rc.received_condition, restockedQty: result.restocked });
  } catch (err) {
    flowError(res, err, next);
  }
});

// ============================================================
// Admin-facing: full arbitration — sees both threads, sets status.
// These generic /:id routes MUST come after /supplier/me... and
// /my-cases... above.
// ============================================================

// ---- patch-return-limits: Admin > Returns > Rules, and one buyer's limit (declared before /:id) ----
const limitFail = (res, err, next) => (err instanceof limits.ReturnLimitError ? res.status(err.status).json({ error: err.message }) : next(err));
router.get('/rules', requireAuth, requireRole('admin'), requirePageAccess('returns'), async (req, res, next) => {
  try { res.json(await limits.getRules()); } catch (err) { next(err); }
});
router.put('/rules', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'rules']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const saved = await limits.saveRules(req.body, req.user.sub);
    try { await require('../audit/helpers').logAdminAction(req, 'return_limit_rules_saved', 'settings', 'return_limit_rules', saved); } catch (e) { console.error('[returns] audit log failed (non-fatal):', e.message); }
    res.json(saved);
  } catch (err) { limitFail(res, err, next); }
});
// POST /returns/:id/buyer-limit  { mode: 'blocked' | 'lifted' | 'normal' }   block this case's buyer, lift the limit for them, or back to the rules
router.post('/:id/buyer-limit', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'limits']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const info = await limits.setBuyerFlag(req.params.id, req.body?.mode, req.user.sub);
    try { await require('../audit/helpers').logAdminAction(req, 'return_buyer_limit_set', 'return_case', req.params.id, { mode: req.body?.mode }); } catch (e) { console.error('[returns] audit log failed (non-fatal):', e.message); }
    res.json(info);
  } catch (err) { limitFail(res, err, next); }
});

router.get('/', requireAuth, requireRole('admin'), requirePageAccess('returns'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`${ADMIN_CASE_SQL} ORDER BY rc.updated_at DESC`, [flow.OVERDUE_HOURS]);
    res.json(await tr.forAdminList(rows.map(toAdminCaseDto)));      // patch-returns-translate: a free-text reason in English
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, requireRole('admin'), requirePageAccess('returns'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM return_cases WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Return case not found' });

    const { rows: buyerMessages } = await db.query(
      'SELECT sender_role, message, created_at FROM return_case_buyer_messages WHERE case_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    const { rows: supplierMessages } = await db.query(
      'SELECT sender_role, message, created_at FROM return_case_supplier_messages WHERE case_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    const { rows: photoRows } = await db.query('SELECT url FROM return_case_photos WHERE case_id = $1 ORDER BY sort_order', [req.params.id]);
    const { rows: [full] } = await db.query(`${ADMIN_CASE_SQL} WHERE rc.id = $2`, [flow.OVERDUE_HOURS, req.params.id]);
    const faultCase = await flow.isFaultCase(db, rows[0].sub_order_id);
    await db.query('UPDATE return_cases SET admin_read_at = now() WHERE id = $1', [req.params.id]);      // the admin opened it: its messages are read (patch-returns-messages)
    res.json(await tr.forAdmin({      // patch-returns-translate: the buyer's, the supplier's and the hub's words in English
      ...toAdminCaseDto(full),
      buyerLimits: await limits.adminInfo(db, rows[0]),      // patch-return-limits: the buyer's returns so far, Lift / Block
      partValue: await flow.partValue(db, rows[0].sub_order_id),
      hubMessages: (await db.query('SELECT m.sender_role, m.message, m.created_at, u.name, u.email, u.avatar_url FROM return_case_hub_messages m LEFT JOIN users u ON u.id = m.sender_id WHERE m.case_id = $1 ORDER BY m.created_at, m.id', [req.params.id])).rows
        .map((m) => ({ senderRole: m.sender_role, message: m.message, createdAt: m.created_at, sender: m.sender_role === 'hub' && (m.name || m.email) ? { name: m.name || null, email: m.email || null, avatarUrl: m.avatar_url || null } : null })),      // patch-flags-simple      // migration 149
      faultCase,
      canApprove: ['awaiting', 'in_progress'].includes(full.status) && !faultCase,
      buyerMessages: buyerMessages.map((m) => ({ senderRole: m.sender_role, message: m.message, createdAt: m.created_at })),
      supplierMessages: supplierMessages.map((m) => ({ senderRole: m.sender_role, message: m.message, createdAt: m.created_at })),
      photos: photoRows.map((p) => p.url),
    }));
  } catch (err) {
    next(err);
  }
});

// POST /returns/:id/buyer-messages — admin replies to the buyer.
router.post('/:id/buyer-messages', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'msg']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message is required' });
    const caseCheck = await db.query('SELECT id FROM return_cases WHERE id = $1', [req.params.id]);
    if (caseCheck.rows.length === 0) return res.status(404).json({ error: 'Return case not found' });

    await db.query(`INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)`, [req.params.id, message]);
    await db.query('UPDATE return_cases SET updated_at = now() WHERE id = $1', [req.params.id]);
    res.status(201).json({ senderRole: 'admin', message });
  } catch (err) {
    next(err);
  }
});

// POST /returns/:id/supplier-messages — admin messages the supplier.
router.post('/:id/supplier-messages', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'msg']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message is required' });
    const caseCheck = await db.query('SELECT id FROM return_cases WHERE id = $1', [req.params.id]);
    if (caseCheck.rows.length === 0) return res.status(404).json({ error: 'Return case not found' });

    await db.query(`INSERT INTO return_case_supplier_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)`, [req.params.id, message]);
    await db.query('UPDATE return_cases SET updated_at = now() WHERE id = $1', [req.params.id]);
    res.status(201).json({ senderRole: 'admin', message });
  } catch (err) {
    next(err);
  }
});

// POST /returns/:id/ask-supplier-again  { note }   after the supplier did not accept: ask them to look again (migration 150)
// Their earlier answer stays in the conversation; the answer buttons come back, and a new 48 hours starts for the reminder.
router.post('/:id/ask-supplier-again', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'askAgain']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
    if (note.length < 3) return res.status(400).json({ error: 'Write what the supplier should look at again (it is sent to them).' });
    const { rows } = await db.query(
      `UPDATE return_cases SET supplier_answer = NULL, supplier_answer_note = NULL, supplier_answered_at = NULL,
         supplier_asked_at = now(), supplier_ask_count = COALESCE(supplier_ask_count, 1) + 1, supplier_reminded_at = NULL, updated_at = now()
       WHERE id = $1 AND supplier_answer = 'decline' AND status IN ('awaiting', 'in_progress') RETURNING *`,
      [req.params.id]);
    if (rows.length === 0) return res.status(409).json({ error: 'Only an open return the supplier did not accept can be asked again.' });
    const rc = rows[0];
    await db.query("INSERT INTO return_case_supplier_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)", [rc.id,
      `平台请您重新考虑这次退货（第 ${rc.supplier_ask_count} 次）：${note}\nLeap asks you to look at this return again (request ${rc.supplier_ask_count}): ${note}`]);
    try {
      const { rows: users } = await db.query("SELECT u.id FROM users u JOIN supplier_sub_orders so ON so.supplier_id = u.supplier_id WHERE so.id = $1 AND u.role = 'supplier'", [rc.sub_order_id]);
      for (const u of users) await createNotification({ userId: u.id, type: 'return_status', title: `请重新考虑退货 ${rc.id} · Please look at return ${rc.id} again`, body: note, linkType: 'return_case', linkId: rc.id });
    } catch (err) { console.error('[returns] supplier notification failed (non-fatal):', err.message); }
    res.json({ ok: true, askCount: rc.supplier_ask_count });
  } catch (err) {
    next(err);
  }
});

// POST /returns/:id/hub-messages  { message }   the admin writes to the hub that found the problem (migration 149)
router.post('/:id/hub-messages', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'msg']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 4000) : '';
    if (!message) return res.status(400).json({ error: 'message is required' });
    const { rows } = await db.query("SELECT id FROM return_cases WHERE id = $1 AND source = 'hub'", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'This return did not come from a hub.' });
    await db.query("INSERT INTO return_case_hub_messages (case_id, sender_role, sender_id, message) VALUES ($1, 'admin', $2, $3)", [req.params.id, req.user.sub, message]);
    await db.query('UPDATE return_cases SET updated_at = now() WHERE id = $1', [req.params.id]);
    res.status(201).json({ senderRole: 'admin', message });
  } catch (err) {
    next(err);
  }
});

// ---- migration 146: the admin's decision and what follows ----
const adminOnly = [requireAuth, requireRole('admin'), requirePageAccess('returns')];

// POST /returns/:id/approve  { amount, sendBack, hubId, refundWhen: 'now' | 'on_receipt', note }
router.post('/:id/approve', ...adminOnly, require('../auth/middleware').requireFunction(['returns', 'approve']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { amount, sendBack, hubId, refundWhen, note, costBearer, overruleReason } = req.body || {};
    const result = await inTx((c) => flow.approve(c, { caseId: req.params.id, adminId: req.user.sub, amount, sendBack, hubId, refundWhen, note, costBearer, overruleReason }));
    await flow.afterApprove(result);      // waits for an automatic refund, so the page shows how it went
    const { rows: [rc] } = await db.query('SELECT * FROM return_cases WHERE id = $1', [req.params.id]);
    res.json(toCaseSummaryDto(await withReturnHub(rc)));
  } catch (err) {
    flowError(res, err, next);
  }
});

// POST /returns/:id/received  { condition }   the admin records the part as received (when the hub did not)
router.post('/:id/received', ...adminOnly, require('../auth/middleware').requireFunction(['returns', 'approve']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const result = await inTx((c) => flow.markReceived(c, { caseId: req.params.id, condition: req.body?.condition, userId: req.user.sub }));
    await flow.afterReceived(result);
    res.json({ id: req.params.id, restockedQty: result.restocked });
  } catch (err) {
    flowError(res, err, next);
  }
});

// POST /returns/:id/refunded  { reference }   the admin refunded the buyer by hand
router.post('/:id/refunded', ...adminOnly, require('../auth/middleware').requireFunction(['returns', 'refund']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const result = await inTx((c) => flow.markRefunded(c, { caseId: req.params.id, reference: req.body?.reference, adminId: req.user.sub }));
    await flow.notifyBuyer(result.rc, result.text);
    await flow.maybeComplete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    flowError(res, err, next);
  }
});

// POST /returns/:id/retry-refund   try the automatic refund again
router.post('/:id/retry-refund', ...adminOnly, require('../auth/middleware').requireFunction(['returns', 'refund']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const r = await flow.refundReturn(req.params.id, { forceAuto: true, byAdmin: req.user.sub });
    if (r.ok) return res.json({ ok: true, reference: r.reference });
    res.status(/no refund waiting/i.test(r.error || '') ? 409 : 502).json({ error: r.error || 'The refund did not go through.' });
  } catch (err) {
    next(err);
  }
});

// PATCH /returns/:id  { status }
router.patch('/:id', requireAuth, requireRole('admin'), requirePageAccess('returns'), require('../auth/middleware').requireFunction(['returns', 'approve']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!['awaiting', 'in_progress', 'approved', 'rejected', 'completed'].includes(status)) {
      return res.status(400).json({ error: "status must be one of: awaiting, in_progress, approved, rejected, completed" });
    }
    const { rows: [current] } = await db.query('SELECT status, refund_issued_at, received_at FROM return_cases WHERE id = $1', [req.params.id]);
    if (current && (current.refund_issued_at || current.received_at) && status !== current.status && status !== 'completed') {
      return res.status(409).json({ error: 'The money or the part has already come back on this return, so it can only be marked completed.' });
    }
    const { rows } = await db.query(
      `UPDATE return_cases SET status = $1, updated_at = now(),
         refund_status = CASE WHEN $1 IN ('rejected', 'awaiting', 'in_progress') AND refund_issued_at IS NULL THEN NULL ELSE refund_status END
       WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Return case not found' });

    // Real trigger #2 (of the 4 confirmed for notifications — see
    // migration 019's header comment): a real return case status
    // change notifies the real buyer. Skipped for a guest return case
    // (buyer_id is null) -- no real account to attach a notification to.
    // Links to the real ORDER, not the return case itself -- the mobile
    // app has a real order detail screen showing the return request
    // inline, but no separate return-case-specific screen to navigate to.
    // patch-returns-conversations: only major news reaches the buyer (approved / rejected / completed), not "in progress" or "awaiting"
    if (['approved', 'rejected', 'completed'].includes(status)) await createNotification({
      userId: rows[0].buyer_id,
      type: 'return_status',
      ...messages.returnUpdated(rows[0].id, status),
      linkType: 'order',
      linkId: rows[0].order_id,
    });

    res.json(toCaseSummaryDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
