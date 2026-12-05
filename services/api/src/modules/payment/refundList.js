const db = require('../../../db/pool');
const ExcelJS = require('exceljs');
const { createNotification } = require('../notifications/helpers');
const { paymentFor, shareOf } = require('./refunds');

/**
 * patch-refusal-requests: Financial > Refunds. Every refund in one list, whatever made it:
 *   part    a cancelled part of an order (cancelled by the buyer or Leap, refused by the supplier, nobody answered)  supplier_sub_orders
 *   return  an approved return                                                                                         return_cases
 *   fault   a fault case closed with a refund                                                                         fault_cases
 * The refund stays where it was made (amount, status, reference); refund_marks only records the daily list: sent to the payment provider
 * (sent_at) or came back failed (failed_at). Status: refunded (the source has its refund date) > failed > sent > to send.
 * The bank's refund file (Refund_Sample.xlsx) gets one row per refund paid by card: masked card, Leap's merchant ID (set on the page),
 * transaction date, auth code, RRN, transaction ID, what was paid and what goes back (in the currency paid). A refund with no card
 * payment (nothing was charged, or paid another way) stays in the list without a bank row.
 */
class RefundError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const SOURCES = ['part', 'return', 'fault'];
const keyOf = (r) => `${r.source}:${r.sourceId}`;
const parseKey = (k) => { const [source, ...rest] = String(k || '').split(':'); const sourceId = rest.join(':'); return SOURCES.includes(source) && sourceId ? { source, sourceId } : null; };
const ddmmyyyy = (d) => { if (!d) return ''; const x = new Date(d); return `${String(x.getUTCDate()).padStart(2, '0')}${String(x.getUTCMonth() + 1).padStart(2, '0')}${x.getUTCFullYear()}`; };

function partWhy(r) {
  if (r.cancelled_by === 'buyer') return 'Cancelled by the buyer';
  if (r.refused_at) return 'Refused by the supplier: cancelled';
  if (r.no_answer_closed_at) return 'No answer from the supplier: cancelled';
  if (r.cancelled_by === 'admin') return 'Cancelled by Leap';
  return 'Cancelled';
}

async function rawRefunds() {
  const { rows: parts } = await db.query(
    `SELECT so.id::text AS source_id, so.order_id, so.refund_needed_amount AS amount, so.refund_issued_at AS refunded_at, so.refund_reference AS reference, so.refund_status, so.refund_error,
            so.cancelled_by, so.refused_at, so.no_answer_closed_at, COALESCE(so.cancelled_at, so.no_answer_closed_at, so.refusal_decided_at, so.refused_at, o.placed_at) AS created_at,
            COALESCE(u.email, o.guest_email) AS buyer
     FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id LEFT JOIN users u ON u.id = o.buyer_id
     WHERE so.refund_needed_amount > 0`);
  const { rows: returns } = await db.query(
    `SELECT rc.id::text AS source_id, rc.order_id, rc.refund_amount AS amount, rc.refund_issued_at AS refunded_at, rc.refund_reference AS reference, rc.refund_status, rc.refund_error,
            COALESCE(rc.received_at, rc.decided_at, rc.created_at) AS created_at, COALESCE(u.email, rc.guest_email, o.guest_email) AS buyer
     FROM return_cases rc JOIN orders o ON o.id = rc.order_id LEFT JOIN users u ON u.id = o.buyer_id
     WHERE rc.refund_amount > 0 AND rc.refund_status IN ('pending', 'failed', 'auto_done', 'manual_done')`);
  const { rows: faults } = await db.query(
    `SELECT fc.id::text AS source_id, so.order_id, fc.refund_amount AS amount, fc.refunded_at, fc.refund_reference AS reference, fc.refund_status, NULL AS refund_error,
            fc.updated_at AS created_at, COALESCE(u.email, o.guest_email) AS buyer
     FROM fault_cases fc JOIN supplier_sub_orders so ON so.id = fc.sub_order_id JOIN orders o ON o.id = so.order_id LEFT JOIN users u ON u.id = o.buyer_id
     WHERE fc.outcome = 'refund' AND fc.refund_amount > 0 AND (fc.status = 'refund_pending' OR fc.refund_status = 'issued')`);
  return [
    ...parts.map((r) => ({ ...r, source: 'part', why: partWhy(r) })),
    ...returns.map((r) => ({ ...r, source: 'return', why: `Return ${r.source_id}` })),
    ...faults.map((r) => ({ ...r, source: 'fault', why: `Fault case ${r.source_id}` })),
  ];
}

async function listRefunds() {
  const raw = await rawRefunds();
  const { rows: marks } = await db.query('SELECT * FROM refund_marks');
  const markOf = new Map(marks.map((m) => [`${m.source}:${m.source_id}`, m]));
  const payments = new Map();
  const out = [];
  for (const r of raw) {
    const m = markOf.get(`${r.source}:${r.source_id}`) || null;
    const failed = m && m.failed_at && (!m.sent_at || new Date(m.failed_at) >= new Date(m.sent_at));
    const status = r.refunded_at ? 'refunded' : failed ? 'failed' : m && m.sent_at ? 'sent' : 'to_send';
    if (!payments.has(r.order_id)) payments.set(r.order_id, await paymentFor(r.order_id));
    const tx = payments.get(r.order_id);
    const amountUsd = Number(r.amount);
    let refundAmount = null;
    if (tx) { try { refundAmount = await shareOf(r.order_id, amountUsd, tx); } catch { refundAmount = null; } }
    out.push({
      key: `${r.source}:${r.source_id}`, source: r.source, sourceId: r.source_id, orderId: r.order_id, why: r.why, buyer: r.buyer || null,
      createdAt: r.created_at, amountUsd, status, sentAt: m?.sent_at || null, failedAt: failed ? m.failed_at : null, failedReason: failed ? m.failed_reason : null,
      refundedAt: r.refunded_at || null, reference: r.reference || null, gatewayError: r.refund_status === 'failed' ? r.refund_error || 'The automatic refund failed.' : null,
      payment: tx ? {
        provider: tx.provider, method: tx.payment_option || null, cardMask: tx.card_mask || null, transactionId: tx.fort_id || tx.gateway_reference || null,
        authCode: tx.authorization_code || null, rrn: tx.reconciliation_reference || null, paidAt: tx.updated_at || tx.created_at, paidAmount: Number(tx.amount), currency: tx.currency_code,
      } : null,
      refundAmount, refundCurrency: tx ? tx.currency_code : 'USD',
    });
  }
  out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return out;
}

async function getSettings() {
  const { rows } = await db.query('SELECT merchant_id, updated_at FROM refund_settings WHERE id = 1');
  return { merchantId: rows[0]?.merchant_id || '', updatedAt: rows[0]?.updated_at || null };
}
async function saveSettings({ merchantId }, adminId) {
  const value = String(merchantId || '').trim();
  if (value.length > 40 || !/^[A-Za-z0-9 _-]*$/.test(value)) throw new RefundError('Merchant ID: letters and numbers only, at most 40.');
  await db.query('INSERT INTO refund_settings (id, merchant_id, updated_at, updated_by) VALUES (1, $1, now(), $2) ON CONFLICT (id) DO UPDATE SET merchant_id = $1, updated_at = now(), updated_by = $2', [value || null, adminId]);
  return getSettings();
}

const pick = (keys) => {
  const list = (Array.isArray(keys) ? keys : []).map(parseKey).filter(Boolean);
  if (list.length === 0) throw new RefundError('Choose at least one refund.');
  if (list.length > 500) throw new RefundError('At most 500 refunds at a time.');
  return list;
};
async function statusesOf(keys) {
  const all = await listRefunds();
  const byKey = new Map(all.map((r) => [r.key, r]));
  return keys.map((k) => byKey.get(`${k.source}:${k.sourceId}`) || null);
}

async function markSent(keys, adminId) {
  const list = pick(keys);
  const rows = await statusesOf(list);
  let n = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (!rows[i] || !['to_send', 'failed'].includes(rows[i].status)) continue;
    await db.query(`INSERT INTO refund_marks (source, source_id, sent_at, sent_by, failed_at, failed_reason, updated_at) VALUES ($1, $2, now(), $3, NULL, NULL, now())
      ON CONFLICT (source, source_id) DO UPDATE SET sent_at = now(), sent_by = $3, failed_at = NULL, failed_reason = NULL, updated_at = now()`, [list[i].source, list[i].sourceId, adminId]);
    n += 1;
  }
  return { marked: n };
}
async function markFailed(keys, reason, adminId) {
  const list = pick(keys);
  const why = String(reason || '').trim().slice(0, 200);
  if (why.length < 3) throw new RefundError('Write why the provider could not pay it.');
  const rows = await statusesOf(list);
  let n = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (!rows[i] || rows[i].status !== 'sent') continue;
    await db.query('UPDATE refund_marks SET failed_at = now(), failed_reason = $3, updated_at = now() WHERE source = $1 AND source_id = $2', [list[i].source, list[i].sourceId, `${why} (by ${adminId})`]);
    n += 1;
  }
  return { marked: n };
}
async function putBack(keys) {
  const list = pick(keys);
  const rows = await statusesOf(list);
  let n = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (!rows[i] || !['sent', 'failed'].includes(rows[i].status)) continue;
    await db.query('DELETE FROM refund_marks WHERE source = $1 AND source_id = $2', [list[i].source, list[i].sourceId]);
    n += 1;
  }
  return { marked: n };
}

// Refunded: through each source's own "refunded" step (its history, the buyer's message), one refund at a time.
async function markRefunded(keys, reference, adminId) {
  const list = pick(keys);
  const ref = String(reference || '').trim().slice(0, 120);
  if (ref.length < 3) throw new RefundError("Enter the provider's reference for these refunds (for example the batch or file name).");
  const rows = await statusesOf(list);
  const done = []; const failed = [];
  const noAnswer = require('../orderResponse/noAnswer');
  const flow = require('../returns/returnFlow');
  const faults = require('../faultCases/helpers');
  for (let i = 0; i < list.length; i += 1) {
    const k = list[i];
    if (!rows[i] || rows[i].status === 'refunded') continue;
    try {
      if (k.source === 'part') {
        const r = await noAnswer.inTransaction((c) => noAnswer.markRefunded(c, { subOrderId: Number(k.sourceId), reference: ref, byAdmin: adminId }));
        await noAnswer.announceRefunded(r);
      } else if (k.source === 'return') {
        const r = await noAnswer.inTransaction((c) => flow.markRefunded(c, { caseId: k.sourceId, reference: ref, adminId }));
        await flow.notifyBuyer(r.rc, r.text);
        await flow.maybeComplete(k.sourceId);
      } else {
        await noAnswer.inTransaction((c) => faults.markRefunded(c, { caseId: Number(k.sourceId), reference: ref, adminId }));
      }
      done.push(`${k.source}:${k.sourceId}`);
    } catch (err) { failed.push({ key: `${k.source}:${k.sourceId}`, error: err.message }); }
  }
  return { refunded: done.length, failed };
}

// The bank's refund request file (the columns and order of Refund_Sample.xlsx). Only refunds paid by card.
async function exportWorkbook(keys) {
  const all = await listRefunds();
  const wanted = keys && keys.length ? new Set(keys) : null;
  const list = all.filter((r) => (wanted ? wanted.has(r.key) : r.status === 'to_send') && r.payment && r.refundAmount > 0 && r.status !== 'refunded');
  const { merchantId } = await getSettings();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  ws.columns = [
    { header: 'Request Number', width: 16 }, { header: 'Masked Card #', width: 20 }, { header: 'Merchant ID', width: 16 }, { header: 'Transaction Date ', width: 18 },
    { header: 'Post Date ', width: 14 }, { header: 'Auth Code', width: 12 }, { header: 'RRN ', width: 16 }, { header: 'Transaction ID (E-commerce) ', width: 28 },
    { header: 'Transaction Amount', width: 20 }, { header: 'Refund Amount', width: 16 },
  ];
  ws.getRow(1).font = { bold: true };
  list.forEach((r, i) => {
    const row = ws.addRow([i + 1, r.payment.cardMask || '', merchantId || '', ddmmyyyy(r.payment.paidAt), ddmmyyyy(r.payment.paidAt), r.payment.authCode || '', r.payment.rrn || '', r.payment.transactionId || '', Number(r.payment.paidAmount.toFixed(2)), Number(r.refundAmount.toFixed(2))]);
    for (const c of [2, 3, 4, 5, 6, 7, 8]) row.getCell(c).numFmt = '@';
    for (const c of [9, 10]) row.getCell(c).numFmt = '0.00';
  });
  const buffer = await wb.xlsx.writeBuffer();
  return { buffer, count: list.length, skipped: (wanted ? all.filter((r) => wanted.has(r.key)) : all.filter((r) => r.status === 'to_send')).length - list.length };
}

// At 10:00 (Riyadh) once a day, while refunds wait to be sent: one bell for the admins.
async function dailyReminder(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', hour12: false }).format(now)) % 24;
  if (hour !== 10) return false;
  const { rows } = await db.query('SELECT last_reminder_at FROM refund_settings WHERE id = 1');
  if (rows[0]?.last_reminder_at && now - new Date(rows[0].last_reminder_at) < 20 * 3600 * 1000) return false;
  await db.query('UPDATE refund_settings SET last_reminder_at = $1 WHERE id = 1', [now]);
  const waiting = (await listRefunds()).filter((r) => r.status === 'to_send' || r.status === 'failed');
  if (waiting.length === 0) return false;
  const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL");
  for (const a of admins) {
    await createNotification({ userId: a.id, type: 'supplier_message', title: `${waiting.length} refund${waiting.length === 1 ? '' : 's'} to send today`, body: 'Open Financial > Refunds, download today\'s list and send it to the payment provider.', titleAr: `${waiting.length} استرداد للإرسال اليوم`, bodyAr: 'افتح المالية > المبالغ المستردة وأرسل قائمة اليوم إلى مزوّد الدفع.', linkType: 'page', linkId: 'refunds' });
  }
  return true;
}

module.exports = { RefundError, keyOf, parseKey, listRefunds, getSettings, saveSettings, markSent, markFailed, putBack, markRefunded, exportWorkbook, dailyReminder, ddmmyyyy };
