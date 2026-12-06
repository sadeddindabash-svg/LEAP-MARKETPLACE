const db = require('../../../db/pool');
const helpers = require('./helpers');
const { createNotification } = require('../notifications/helpers');

/**
 * patch-flags-simple (migration 185): a hub flag in three steps.
 *   1. the hub flags the parcel (as before; the return case is marked flag_flow = 'simple')
 *   2. the supplier answers ONCE: a fault or not; if a fault, what happens to the part (back to them / discarded at the hub) and what the
 *      buyer gets (a replacement by a date / a refund)
 *   3. Leap decides with one call (decideFlag), filled in from the supplier's answer; or the rules decide (flag_rules): the supplier
 *      agreed -> their choice at once; no answer in time -> a fault the supplier pays, the buyer refunded. Parts worth less than the
 *      "cheap" limit are discarded at the hub instead of shipped back, when the rules decide.
 * Then everything follows by itself: the fault case is opened, the replacement order made or the refund put in Financial > Refunds, the
 * supplier paid when Leap is at fault, the hub told what to do with the part, the case closed when all is done (helpers.maybeComplete).
 * Flags opened before this patch keep the old steps (flag_flow is null).
 */
const { FaultCaseError } = helpers;
const VERDICTS = ['fault', 'ok'];
const BUYER = ['replace', 'refund', 'part'];
const PARTS = ['back', 'discard', 'keep'];
const PAYS = ['supplier', 'leap'];
const RULE_LIMITS = { answerHours: [4, 72], cheapDiscardUsd: [0, 200] };

const dateOnly = (v) => {
  if (!v) return null;
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  return String(v).slice(0, 10);
};

async function getRules(q = db) {
  const { rows } = await q.query('SELECT * FROM flag_rules WHERE id = 1');
  const r = rows[0] || {};
  return {
    answerHours: r.answer_hours == null ? 24 : Number(r.answer_hours),
    onNoAnswer: r.on_no_answer || 'ask',
    onAgree: r.on_agree || 'auto',
    cheapDiscardUsd: r.cheap_discard_usd == null ? 5 : Number(r.cheap_discard_usd),
    tell: r.tell || 'daily',
    updatedAt: r.updated_at || null,
  };
}

async function saveRules(body, adminId) {
  const b = body || {};
  const cur = await getRules();
  const next = { ...cur };
  const num = (key) => {
    if (b[key] === undefined) return;
    const v = Number(b[key]);
    const [lo, hi] = RULE_LIMITS[key];
    if (!Number.isFinite(v) || v < lo || v > hi) throw new FaultCaseError(`${key} must be between ${lo} and ${hi}.`);
    next[key] = key === 'answerHours' ? Math.round(v) : Math.round(v * 100) / 100;
  };
  const pick = (key, allowed) => {
    if (b[key] === undefined) return;
    if (!allowed.includes(b[key])) throw new FaultCaseError(`${key} must be one of: ${allowed.join(', ')}.`);
    next[key] = b[key];
  };
  num('answerHours'); num('cheapDiscardUsd');
  pick('onNoAnswer', ['ask', 'fault_refund']); pick('onAgree', ['auto', 'ask']); pick('tell', ['every', 'daily', 'fail']);
  await db.query(
    `INSERT INTO flag_rules (id, answer_hours, on_no_answer, on_agree, cheap_discard_usd, tell, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $5, now(), $6)
     ON CONFLICT (id) DO UPDATE SET answer_hours = $1, on_no_answer = $2, on_agree = $3, cheap_discard_usd = $4, tell = $5, updated_at = now(), updated_by = $6`,
    [next.answerHours, next.onNoAnswer, next.onAgree, next.cheapDiscardUsd, next.tell, adminId || null]
  );
  return getRules();
}

/** What the buyer paid for the parcel's parts (list prices, USD): decides the "cheap part" rule. */
async function partValue(q, subOrderId) {
  const { rows } = await q.query('SELECT COALESCE(SUM(unit_price * quantity), 0) AS v FROM order_line_items WHERE sub_order_id = $1', [subOrderId]);
  return Number(rows[0].v);
}

const PART_TEXT = {
  back: ['质检中心将把配件退回给您', 'the hub sends the part back to you', 'Send the part back to the supplier (the return label is on the parcel page).'],
  discard: ['质检中心将销毁配件（拍照留证）', 'the hub discards the part (with a photo)', 'Discard the part at the hub and take a photo.'],
  keep: ['配件留在质检中心', 'the part stays at the hub', 'Keep the part at the hub: nothing to send.'],
};

async function supplierUsers(client, subOrderId) {
  const { rows } = await client.query(
    "SELECT u.id FROM users u JOIN supplier_sub_orders so ON so.supplier_id = u.supplier_id WHERE so.id = $1 AND u.role = 'supplier'", [subOrderId]);
  return rows.map((r) => r.id);
}

/**
 * Leap's decision on a flagged parcel, in one transaction. verdict 'ok' = no fault (the hub carries on); 'fault' = buyer: replace | refund |
 * part (refundAmount), part: back | discard | keep, pays: supplier | leap, eta: the replacement's ship-by date (default: the supplier's).
 * A decision that differs from the supplier's answer needs a note for the supplier (not when the rules decide). Returns notifications to
 * send after the commit.
 */
async function decideFlag(client, { shipmentId, verdict, buyer, refundAmount, part, pays, eta, note, adminId = null, byRule = null }) {
  if (!VERDICTS.includes(verdict)) throw new FaultCaseError("verdict must be 'fault' or 'ok'.");
  const { rows: [shipment] } = await client.query('SELECT * FROM hub_shipments WHERE id = $1 FOR UPDATE', [Number(shipmentId)]);
  if (!shipment) throw new FaultCaseError('Shipment not found', 404);
  if (shipment.status !== 'flagged' || shipment.resolved_at) throw new FaultCaseError('This shipment is not an unresolved flag.');
  const { rows: existing } = await client.query('SELECT 1 FROM fault_cases WHERE shipment_id = $1', [shipment.id]);
  if (existing.length > 0) throw new FaultCaseError('This flag has already been decided.', 409);
  const { rows: [rc] } = await client.query('SELECT * FROM return_cases WHERE sub_order_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE', [shipment.sub_order_id]);
  const { rows: [so] } = await client.query('SELECT order_id FROM supplier_sub_orders WHERE id = $1', [shipment.sub_order_id]);
  const orderId = so.order_id;
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';

  if (verdict === 'fault') {
    if (!BUYER.includes(buyer)) throw new FaultCaseError("buyer must be 'replace', 'refund' or 'part'.");
    if (!PARTS.includes(part)) throw new FaultCaseError("part must be 'back', 'discard' or 'keep'.");
    if (!PAYS.includes(pays)) throw new FaultCaseError("pays must be 'supplier' or 'leap'.");
  }
  let differs = false;
  if (rc && rc.supplier_answer === 'decline') differs = verdict === 'fault';
  else if (rc && rc.supplier_answer === 'accept') {
    differs = verdict !== 'fault'
      || (rc.supplier_buyer_choice && rc.supplier_buyer_choice !== (buyer === 'replace' ? 'replace' : 'refund'))
      || (rc.supplier_part_choice && rc.supplier_part_choice !== part);
  }
  if (differs && !byRule && cleanNote.length < 3) throw new FaultCaseError('You decided differently from the supplier: write a short note for them. It is sent to the supplier.');

  const notifications = [];
  const toSupplier = async (zh, en) => {
    if (!rc) return;
    await client.query("INSERT INTO return_case_supplier_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)",
      [rc.id, `${zh}${cleanNote ? `\n备注：${cleanNote}` : ''}\n${en}${cleanNote ? `\nNote: ${cleanNote}` : ''}`]);
    for (const id of await supplierUsers(client, shipment.sub_order_id)) {
      notifications.push({ userId: id, type: 'return_status', title: `平台已决定 · Leap decided (${orderId})`, body: `${zh}\n${en}`, linkType: 'return_case', linkId: rc.id });
    }
  };
  const toHub = async (text) => { if (rc) await client.query("INSERT INTO return_case_hub_messages (case_id, sender_role, sender_id, message) VALUES ($1, 'admin', $2, $3)", [rc.id, adminId, text]); };

  if (verdict === 'ok') {
    const { rows: last } = await client.query(
      "SELECT step FROM hub_shipment_events WHERE shipment_id = $1 AND step != 'flagged' ORDER BY created_at DESC, id DESC LIMIT 1", [shipment.id]);
    const newStatus = last.length > 0 ? last[0].step : 'awaiting_receipt';
    await client.query(
      `UPDATE hub_shipments SET status = $1, resolution = 'continue_processing', resolution_notes = $2, resolved_at = now(), resolved_by = $3, updated_at = now() WHERE id = $4`,
      [newStatus, cleanNote || null, adminId, shipment.id]);
    if (rc) {
      if (['awaiting', 'in_progress'].includes(rc.status)) {
        const { FLAG_RESOLUTIONS } = require('../hub/routes');      // lazy: hub/routes loads the fault case helpers
        const outcome = FLAG_RESOLUTIONS.continue_processing;
        await client.query('UPDATE return_cases SET status = $1, updated_at = now() WHERE id = $2', [outcome.caseStatus, rc.id]);
        await client.query("INSERT INTO return_case_buyer_messages (case_id, sender_role, message) VALUES ($1, 'admin', $2)", [rc.id, outcome.buyerMessage]);
        if (rc.buyer_id) notifications.push({ userId: rc.buyer_id, type: 'return_status', ...require('../notifications/messages').returnUpdated(rc.id, outcome.caseStatus), linkType: 'order', linkId: rc.order_id });
      }
      await client.query('UPDATE return_cases SET flag_rule_done_at = COALESCE(flag_rule_done_at, now()) WHERE id = $1', [rc.id]);
    }
    await toSupplier('平台判定：没有质量问题，质检中心继续处理此订单。', 'Leap decided: no fault. The hub carries on with this order.');
    await toHub('Leap decided: no fault. Carry on with this parcel from where it stopped.');
    return { verdict, orderId, notifications };
  }

  let etaDate = null;
  if (buyer === 'replace') {
    etaDate = typeof eta === 'string' && eta ? eta.slice(0, 10) : dateOnly(rc && rc.supplier_replace_eta);
    if (!etaDate || !/^\d{4}-\d{2}-\d{2}$/.test(etaDate) || Number.isNaN(Date.parse(etaDate))) throw new FaultCaseError('A replacement needs the date the supplier ships it (YYYY-MM-DD).');
  }
  const { rows: lines } = await client.query('SELECT product_id FROM order_line_items WHERE sub_order_id = $1', [shipment.sub_order_id]);
  const made = await helpers.createFaultCase(client, { shipmentId: shipment.id, items: lines.map((l) => l.product_id), costBearer: pays, notes: cleanNote || null, adminId });
  // the supplier already answered (or the rules decided): no separate "Can you replace?" question in this flow
  notifications.push(...made.notifications.filter((n) => !/^Can you replace\?/.test(n.title || '')));
  const fcId = made.faultCase.id;
  await client.query(
    `UPDATE fault_cases SET part_action = $2, decided_by_rule = $3, supplier_can_replace = $4, supplier_eta = $5, supplier_note = $6,
            supplier_answered_at = COALESCE(supplier_answered_at, now()), status = 'awaiting_admin', updated_at = now() WHERE id = $1`,
    [fcId, part, byRule, buyer === 'replace', etaDate, rc ? rc.supplier_answer_note : null]);
  if (part === 'keep') await client.query("UPDATE fault_cases SET hub_return = 'kept', hub_returned_at = now() WHERE id = $1", [fcId]);
  const outcome = buyer === 'replace'
    ? await helpers.confirmReplacement(client, { caseId: fcId, adminId })
    : await helpers.confirmRefund(client, { caseId: fcId, amount: buyer === 'part' ? refundAmount : undefined, adminId });
  notifications.push(...outcome.notifications);
  if (pays === 'leap') {
    try { await helpers.releaseSupplierPayment(client, { caseId: fcId, adminId, localShippingAmount: null, note: 'Released with the decision' }); }
    catch (err) { if (!(err instanceof FaultCaseError)) throw err; }      // already paid out: nothing to release
  }
  if (rc) await client.query('UPDATE return_cases SET flag_rule_done_at = COALESCE(flag_rule_done_at, now()) WHERE id = $1', [rc.id]);

  const p = PART_TEXT[part];
  const buyerZh = buyer === 'replace' ? `请在 ${etaDate} 前补发新件（订单 ${outcome.replacementOrderId}）` : '买家将获得退款';
  const buyerEn = buyer === 'replace' ? `please ship the replacement (order ${outcome.replacementOrderId}) by ${etaDate}` : 'the buyer is refunded';
  const paysZh = pays === 'leap' ? 'Leap 承担费用：原订单货款将在下次结算支付' : '费用由您承担';
  const paysEn = pays === 'leap' ? "Leap bears the cost: you are paid for the original order in your next payout" : 'you bear the cost';
  await toSupplier(`平台已确认质量问题：${p[0]}；${buyerZh}；${paysZh}。`, `Leap confirmed the fault: ${p[1]}; ${buyerEn}; ${paysEn}.`);
  await toHub(`Leap decided: ${p[2]}`);
  return { verdict, orderId, faultCaseId: fcId, replacementOrderId: outcome.replacementOrderId || null, notifications };
}

async function inTransaction(work) {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await work(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function tellAdmins(rules, { title, body, orderId, failed = false }) {
  if (!failed && rules.tell !== 'every') return;
  try {
    const { notifyAdmins } = require('../orderResponse/noAnswer');
    await notifyAdmins({ title, body }, orderId || null);
  } catch (err) { console.error('[flags] admin notice failed (non-fatal):', err.message); }
}

async function ruleDecision(client, rc, shipmentId, rules, kind) {
  let part = kind === 'supplier_agreed' ? (rc.supplier_part_choice || 'back') : 'back';
  if (part === 'back' && rules.cheapDiscardUsd > 0 && (await partValue(client, rc.sub_order_id)) < rules.cheapDiscardUsd) part = 'discard';
  const buyer = kind === 'supplier_agreed' && rc.supplier_buyer_choice === 'replace' ? 'replace' : 'refund';
  return decideFlag(client, { shipmentId, verdict: 'fault', buyer, part, pays: 'supplier', eta: dateOnly(rc.supplier_replace_eta), adminId: null, byRule: kind });
}

/** After the supplier answered a simple-flow hub flag: with "do what they chose" and a yes, decide at once. Never throws. */
async function afterSupplierAnswer(caseId) {
  try {
    const rules = await getRules();
    const out = await inTransaction(async (client) => {
      const { rows: [rc] } = await client.query('SELECT * FROM return_cases WHERE id = $1 FOR UPDATE', [caseId]);
      if (!rc || rc.source !== 'hub' || rc.flag_flow !== 'simple' || rc.supplier_answer !== 'accept' || rules.onAgree !== 'auto') return null;
      const { rows: [hs] } = await client.query("SELECT id FROM hub_shipments WHERE sub_order_id = $1 AND status = 'flagged' AND resolved_at IS NULL", [rc.sub_order_id]);
      if (!hs) return null;
      const { rows: fc } = await client.query('SELECT 1 FROM fault_cases WHERE shipment_id = $1', [hs.id]);
      if (fc.length) return null;
      return ruleDecision(client, rc, hs.id, rules, 'supplier_agreed');
    });
    if (!out) return { done: false };
    await helpers.sendNotifications(out.notifications);
    await tellAdmins(rules, { title: `Flag on ${out.orderId} decided by your rules`, body: 'The supplier agreed it is a fault; their choice was carried out.', orderId: out.orderId });
    return { done: true, ...out };
  } catch (err) {
    console.error('[flags] automatic decision failed:', err.message);
    const rules = await getRules().catch(() => ({ tell: 'fail' }));
    await tellAdmins(rules, { title: `Return ${caseId}: the automatic decision failed`, body: `${err.message} Decide it in Flagged.`, failed: true });
    return { done: false, error: err.message };
  }
}

/** Every 15 minutes (orderResponse/check.js): the "no answer in time" rule and the daily summary. Safe to run twice. */
async function runFlagRules(now = new Date()) {
  const rules = await getRules();
  let decided = 0;
  const { rows } = await db.query(
    `SELECT rc.id, rc.order_id, hs.id AS shipment_id, rc.flag_rule_notified_at
     FROM return_cases rc JOIN hub_shipments hs ON hs.sub_order_id = rc.sub_order_id
     WHERE rc.flag_flow = 'simple' AND rc.source = 'hub' AND rc.status IN ('awaiting', 'in_progress') AND rc.supplier_answer IS NULL
       AND rc.flag_rule_done_at IS NULL AND hs.status = 'flagged' AND hs.resolved_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM fault_cases fc WHERE fc.shipment_id = hs.id)
       AND rc.created_at < $2::timestamptz - make_interval(hours => $1::int)`, [rules.answerHours, now.toISOString()]);
  for (const r of rows) {
    if (rules.onNoAnswer !== 'fault_refund') {
      if (!r.flag_rule_notified_at) {
        await db.query('UPDATE return_cases SET flag_rule_notified_at = now() WHERE id = $1', [r.id]);
        await tellAdmins(rules, { title: `Flag on ${r.order_id}: no answer from the supplier`, body: `The supplier did not answer in ${rules.answerHours} hours. Decide it in Flagged.`, orderId: r.order_id });
      }
      continue;
    }
    const claimed = await db.query('UPDATE return_cases SET flag_rule_done_at = now() WHERE id = $1 AND flag_rule_done_at IS NULL RETURNING *', [r.id]);
    if (!claimed.rows.length) continue;
    try {
      const out = await inTransaction((client) => ruleDecision(client, claimed.rows[0], r.shipment_id, rules, 'no_answer'));
      await helpers.sendNotifications(out.notifications);
      await tellAdmins(rules, { title: `Flag on ${r.order_id} decided by your rules`, body: `No answer from the supplier in ${rules.answerHours} hours: a fault the supplier pays, the buyer refunded.`, orderId: r.order_id });
      decided++;
    } catch (err) {
      await db.query('UPDATE return_cases SET flag_rule_done_at = NULL WHERE id = $1', [r.id]).catch(() => {});
      await tellAdmins(rules, { title: `Flag on ${r.order_id}: the automatic decision failed`, body: `${err.message} Decide it in Flagged.`, orderId: r.order_id, failed: true });
    }
  }
  // the daily summary (10:00, Riyadh time)
  if (rules.tell === 'daily') {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', hour12: false }).format(now)) % 24;
    const { rows: [fr] } = await db.query('SELECT last_summary_at FROM flag_rules WHERE id = 1');
    if (hour === 10 && fr && !(fr.last_summary_at && now - new Date(fr.last_summary_at) < 20 * 3600 * 1000)) {
      await db.query('UPDATE flag_rules SET last_summary_at = $1 WHERE id = 1', [now.toISOString()]);
      const { rows: [c] } = await db.query(
        `SELECT (SELECT COUNT(*) FROM hub_shipments hs WHERE hs.status = 'flagged' AND hs.resolved_at IS NULL AND NOT EXISTS (SELECT 1 FROM fault_cases fc WHERE fc.shipment_id = hs.id))::int AS open,
                (SELECT COUNT(*) FROM fault_cases WHERE decided_by_rule IS NOT NULL AND created_at > $1::timestamptz - interval '24 hours')::int AS auto`, [now.toISOString()]);
      if (c.open || c.auto) {
        const { notifyAdmins } = require('../orderResponse/noAnswer');
        await notifyAdmins({ title: `Flags today: ${c.open} waiting, ${c.auto} decided by your rules`, body: 'Open Flagged to see them.' }, null).catch(() => {});
      }
    }
  }
  return { decided };
}

module.exports = { getRules, saveRules, decideFlag, afterSupplierAnswer, runFlagRules, partValue, inTransaction };
