// patch-shippers: the shippers' statements (see ./service.js). Made by themselves at the end of each period, then paid by two admins.
const db = require('../../../db/pool');
const { ShipperError, TZ, r2, priceFor, one, dto } = require('./service');
const { startOf, step, label } = require('../profits/service');

const KIND_OF = { daily: 'day', weekly: 'week', monthly: 'month' };
const iso = (d) => d.toISOString().slice(0, 10);
const ts = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const bandsOf = (s) => (typeof s.weight_bands === 'string' ? JSON.parse(s.weight_bands) : s.weight_bands || []).map(([kg, p]) => [Number(kg), Number(p)]);

async function nowLocal(q = db) {
  const { rows } = await q.query(`SELECT to_char(now() AT TIME ZONE '${TZ}', 'YYYY-MM-DD"T"HH24:MI:SS') AS t`);
  return new Date(`${rows[0].t}Z`);
}

/** The parcels (and failed tries) of a shipper not paid yet (not on a live line), from its "pay from" day up to `before` (Riyadh time). */
async function dueItems(s, before) {
  const payFrom = String(s.pay_from instanceof Date ? s.pay_from.toISOString() : s.pay_from).slice(0, 10);
  const items = [];
  if (s.kind === 'hub') {
    const { rows } = await db.query(
      `SELECT pc.id AS ref_id, so.order_id, pc.amount, pc.currency, pc.amount_usd, pc.carrier, ev.at
       FROM hub_parcel_costs pc JOIN hub_shipments hs ON hs.id = pc.shipment_id JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
       JOIN LATERAL (SELECT MIN(e.created_at) AS at FROM hub_shipment_events e WHERE e.shipment_id = hs.id AND e.step = 'shipped_to_buyer') ev ON ev.at IS NOT NULL
       WHERE hs.hub_id = $1 AND pc.state IN ('cleared', 'approved')
         AND (ev.at AT TIME ZONE '${TZ}') < $2::timestamp AND (ev.at AT TIME ZONE '${TZ}') >= $3::date
         AND NOT EXISTS (SELECT 1 FROM shipper_statement_lines l WHERE l.kind = 'parcel_cost' AND l.ref_id = pc.id AND NOT l.removed)
       ORDER BY ev.at`, [s.hub_id, ts(before), payFrom]);
    let rate = null;
    for (const r of rows) {
      let amount = Number(r.amount);
      if (r.currency !== s.currency) {      // the hub entered it in another currency: the same dollars, in the shipper's currency
        if (rate === null) rate = await require('../parcelCosts/service').rateToUsd(db, s.currency);
        amount = Number(r.amount_usd) / rate;
      }
      items.push({ kind: 'parcel_cost', refId: r.ref_id, orderId: r.order_id, at: r.at, detail: `${r.carrier || 'Carrier'}${r.currency !== s.currency ? ` · entered ${r.currency} ${Number(r.amount).toFixed(2)}` : ''}`, weightKg: null, amount: r2(amount) });
    }
    return items;
  }
  const bands = bandsOf(s);
  const { rows: delivered } = await db.query(
    `SELECT hs.id AS ref_id, so.order_id, hs.delivered_at AS at,
            (SELECT COALESCE(SUM(COALESCE(p.weight_kg, 0) * oli.quantity), 0) FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = hs.sub_order_id) AS weight_kg
     FROM hub_shipments hs JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
     WHERE hs.status = 'delivered' AND hs.delivered_at IS NOT NULL
       AND EXISTS (SELECT 1 FROM delivery_proofs dp JOIN delivery_drivers d ON d.id = dp.driver_id
                   WHERE dp.shipment_id = hs.id AND dp.marked_delivered AND lower(trim(d.company)) = lower(trim($1)))
       AND (hs.delivered_at AT TIME ZONE '${TZ}') < $2::timestamp AND (hs.delivered_at AT TIME ZONE '${TZ}') >= $3::date
       AND NOT EXISTS (SELECT 1 FROM shipper_statement_lines l WHERE l.kind = 'delivery' AND l.ref_id = hs.id AND NOT l.removed)
     ORDER BY hs.delivered_at`, [s.driver_company, ts(before), payFrom]);
  for (const r of delivered) {
    const kg = r2(Number(r.weight_kg) || 0);
    items.push({ kind: 'delivery', refId: r.ref_id, orderId: r.order_id, at: r.at, detail: 'Delivered (buyer code)', weightKg: kg, amount: priceFor(kg, bands, s.extra_per_kg) });
  }
  if (Number(s.failed_try_fee) > 0) {
    const { rows: tries } = await db.query(
      `SELECT da.id AS ref_id, so.order_id, da.created_at AS at, da.reason
       FROM delivery_attempts da JOIN delivery_drivers d ON d.id = da.driver_id JOIN hub_shipments hs ON hs.id = da.shipment_id JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
       WHERE lower(trim(d.company)) = lower(trim($1))
         AND (da.created_at AT TIME ZONE '${TZ}') < $2::timestamp AND (da.created_at AT TIME ZONE '${TZ}') >= $3::date
         AND NOT EXISTS (SELECT 1 FROM shipper_statement_lines l WHERE l.kind = 'failed_try' AND l.ref_id = da.id AND NOT l.removed)
       ORDER BY da.created_at`, [s.driver_company, ts(before), payFrom]);
    const WHY = { not_home: 'not home', wrong_address: 'wrong address', refused: 'refused', other: 'other' };
    for (const r of tries) items.push({ kind: 'failed_try', refId: r.ref_id, orderId: r.order_id, at: r.at, detail: `Failed try (${WHY[r.reason] || r.reason || 'other'})`, weightKg: null, amount: r2(s.failed_try_fee) });
  }
  return items;
}

async function recount(statementId) {
  const { rows } = await db.query(
    `UPDATE shipper_statements st SET total = COALESCE((SELECT SUM(l.amount) FROM shipper_statement_lines l WHERE l.statement_id = st.id AND NOT l.removed), 0)
     WHERE st.id = $1 RETURNING total`, [statementId]);
  return rows[0] ? Number(rows[0].total) : 0;
}

/** Makes the statement of every active shipper's last closed period (if it has anything to pay). Safe to run twice. */
async function makeStatements(now) {
  const at = now ? new Date(now) : await nowLocal();
  const { rows: shippers } = await db.query('SELECT * FROM shippers WHERE active ORDER BY id');
  const made = [];
  for (const s of shippers) {
    const kind = KIND_OF[s.schedule] || 'week';
    const end = startOf(kind, at);
    const start = step(kind, end, -1);
    const items = await dueItems(s, end);
    if (!items.length) continue;
    const { rows: st } = await db.query(
      `INSERT INTO shipper_statements (shipper_id, period_start, period_end, label, currency) VALUES ($1, $2::date, $3::date, $4, $5)
       ON CONFLICT (shipper_id, period_start) DO NOTHING RETURNING id`, [s.id, iso(start), iso(end), label(kind, start), s.currency]);
    if (!st.length) continue;
    for (const it of items) {
      await db.query(
        `INSERT INTO shipper_statement_lines (statement_id, kind, ref_id, order_id, happened_at, detail, weight_kg, amount) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (kind, ref_id) WHERE NOT removed DO NOTHING`,
        [st[0].id, it.kind, it.refId, it.orderId, it.at instanceof Date ? it.at.toISOString() : it.at, it.detail, it.weightKg, it.amount]);
    }
    const total = await recount(st[0].id);
    const { rows: n } = await db.query('SELECT COUNT(*) AS n FROM shipper_statement_lines WHERE statement_id = $1', [st[0].id]);
    if (Number(n[0].n) === 0) { await db.query('DELETE FROM shipper_statements WHERE id = $1', [st[0].id]); continue; }
    made.push({ shipperId: s.id, statementId: st[0].id, total });
  }
  return made;
}

// ---- reading
function statementDto(st, lines, shipper) {
  return {
    id: st.id, shipperId: st.shipper_id, shipperName: st.shipper_name, shipperKind: st.shipper_kind, country: st.country,
    periodStart: iso(new Date(st.period_start)), periodEnd: iso(new Date(st.period_end)), label: st.label, currency: st.currency, total: Number(st.total), status: st.status,
    preparedBy: st.prepared_by_email || st.prepared_by || null, preparedById: st.prepared_by || null, preparedAt: st.prepared_at,
    approvedBy: st.approved_by_email || st.approved_by || null, approvedAt: st.approved_at,
    paidAt: st.paid_at, reference: st.reference || null, receiptUrl: st.receipt_url || null, emailedAt: st.emailed_at || null, createdAt: st.created_at,
    lines: lines ? lines.map((l) => ({ id: l.id, kind: l.kind, orderId: l.order_id, at: l.happened_at, detail: l.detail, weightKg: l.weight_kg === null ? null : Number(l.weight_kg),
      weightCorrected: l.weight_corrected, amount: Number(l.amount), removed: l.removed, removeReason: l.remove_reason || null })) : undefined,
    lineCount: st.line_count === undefined ? undefined : Number(st.line_count),
    shipper: shipper || undefined,
  };
}
const ST_SQL = `SELECT st.*, s.name AS shipper_name, s.kind AS shipper_kind, s.country,
  (SELECT COUNT(*) FROM shipper_statement_lines l WHERE l.statement_id = st.id AND NOT l.removed) AS line_count
  FROM shipper_statements st JOIN shippers s ON s.id = st.shipper_id`;

async function listStatements({ status } = {}) {
  const where = status === 'open' ? "WHERE st.status <> 'paid'" : status === 'paid' ? "WHERE st.status = 'paid'" : '';
  const { rows } = await db.query(`${ST_SQL} ${where} ORDER BY (st.status = 'paid'), st.period_start DESC, st.id DESC LIMIT 300`);
  return rows.map((st) => statementDto(st));
}
async function getStatement(id, { forAdmin = true } = {}) {
  const { rows } = await db.query(`${ST_SQL} WHERE st.id = $1`, [id]);
  if (!rows.length) throw new ShipperError('Statement not found', 404);
  const { rows: lines } = await db.query('SELECT * FROM shipper_statement_lines WHERE statement_id = $1 ORDER BY removed, happened_at, id', [id]);
  const full = forAdmin && ['approved', 'paid'].includes(rows[0].status);      // the full account only once a second admin approved
  const shipper = forAdmin ? dto(await one(rows[0].shipper_id), { fullAccount: full }) : undefined;
  return statementDto(rows[0], lines, shipper);
}

// ---- before paying: remove a line (it goes to the next statement) or correct a parcel's weight
async function lockOpen(id) {
  const { rows } = await db.query('SELECT * FROM shipper_statements WHERE id = $1', [id]);
  if (!rows.length) throw new ShipperError('Statement not found', 404);
  if (rows[0].status !== 'open') throw new ShipperError('Lines can be changed only before the payment is prepared (cancel it first).', 409, 'not_open');
  return rows[0];
}
async function removeLine(id, lineId, reason, adminId) {
  await lockOpen(id);
  const why = typeof reason === 'string' ? reason.trim().slice(0, 300) : '';
  if (!why) throw new ShipperError('Write why the line is removed (it goes to the next statement).', 400, 'reason');
  const { rows } = await db.query('UPDATE shipper_statement_lines SET removed = true, remove_reason = $3, removed_by = $4 WHERE id = $2 AND statement_id = $1 AND NOT removed RETURNING id', [id, lineId, why, adminId || null]);
  if (!rows.length) throw new ShipperError('Line not found', 404);
  await recount(id);
  return getStatement(id);
}
async function correctWeight(id, lineId, weightKg) {
  const st = await lockOpen(id);
  const kg = Number(weightKg);
  if (!(kg > 0) || kg > 1000) throw new ShipperError('Enter the weight in kg (above 0).', 400, 'weight');
  const { rows: s } = await db.query('SELECT * FROM shippers WHERE id = $1', [st.shipper_id]);
  const amount = priceFor(kg, bandsOf(s[0]), s[0].extra_per_kg);
  const { rows } = await db.query(
    "UPDATE shipper_statement_lines SET weight_kg = $3, weight_corrected = true, amount = $4 WHERE id = $2 AND statement_id = $1 AND kind = 'delivery' AND NOT removed RETURNING id",
    [id, lineId, r2(kg), amount]);
  if (!rows.length) throw new ShipperError('Only a delivered parcel\'s weight can be corrected.', 404);
  await recount(id);
  return getStatement(id);
}

// ---- paying: prepare (one admin) -> approve (ANOTHER admin) -> paid (reference, receipt)
async function adminOf(adminId) {
  const { rows } = await db.query('SELECT id, email FROM users WHERE id = $1', [adminId]);
  return { id: String(adminId), email: rows[0] ? rows[0].email : null };
}
async function prepare(id, adminId) {
  const st = await lockOpen(id);
  if (!(Number(st.total) > 0)) throw new ShipperError('Nothing to pay on this statement.', 409, 'empty');
  const a = await adminOf(adminId);
  await db.query("UPDATE shipper_statements SET status = 'prepared', prepared_by = $2, prepared_by_email = $3, prepared_at = now() WHERE id = $1 AND status = 'open'", [id, a.id, a.email]);
  return getStatement(id);
}
async function approve(id, adminId) {
  const { rows } = await db.query('SELECT * FROM shipper_statements WHERE id = $1', [id]);
  if (!rows.length) throw new ShipperError('Statement not found', 404);
  if (rows[0].status !== 'prepared') throw new ShipperError('Only a prepared payment can be approved.', 409);
  if (String(rows[0].prepared_by) === String(adminId)) throw new ShipperError('You prepared this payment, so another admin must approve it.', 403, 'same_admin');
  const a = await adminOf(adminId);
  await db.query("UPDATE shipper_statements SET status = 'approved', approved_by = $2, approved_by_email = $3, approved_at = now() WHERE id = $1 AND status = 'prepared'", [id, a.id, a.email]);
  return getStatement(id);
}
async function cancel(id) {
  const { rows } = await db.query("UPDATE shipper_statements SET status = 'open', prepared_by = NULL, prepared_by_email = NULL, prepared_at = NULL, approved_by = NULL, approved_by_email = NULL, approved_at = NULL WHERE id = $1 AND status IN ('prepared', 'approved') RETURNING id", [id]);
  if (!rows.length) throw new ShipperError('Only a prepared or approved payment can be cancelled.', 409);
  return getStatement(id);
}
async function markPaid(id, adminId, { reference, receiptUrl } = {}) {
  const ref = typeof reference === 'string' ? reference.trim().slice(0, 120) : '';
  if (!ref) throw new ShipperError('Enter the bank (or Alipay) reference.', 400, 'reference');
  const receipt = typeof receiptUrl === 'string' && receiptUrl.trim() ? receiptUrl.trim().slice(0, 500) : null;
  const { rows } = await db.query("UPDATE shipper_statements SET status = 'paid', paid_by = $2, paid_at = now(), reference = $3, receipt_url = $4 WHERE id = $1 AND status = 'approved' RETURNING *", [id, String(adminId), ref, receipt]);
  if (!rows.length) throw new ShipperError('Only an approved payment can be marked paid.', 409);
  const st = await getStatement(id);
  await tellShipper(st).catch((err) => console.warn('[shippers] notice (non-fatal):', err.message));
  return getStatement(id);
}

// ---- the files (Excel, PDF) and telling the shipper
const KIND_TEXT = { parcel_cost: 'Parcel shipping', delivery: 'Delivered', failed_try: 'Failed try' };
async function excelOf(st) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Statement');
  ws.addRow([`Leap Auto Parts: statement for ${st.shipperName}`]); ws.addRow([`${st.label} · ${st.currency}`]); ws.addRow([]);
  ws.addRow(['Order', 'Date', 'What', 'Weight (kg)', `Amount (${st.currency})`]);
  for (const l of st.lines.filter((x) => !x.removed)) ws.addRow([l.orderId, l.at ? new Date(l.at).toISOString().slice(0, 10) : '', `${KIND_TEXT[l.kind] || l.kind}${l.detail ? ` · ${l.detail}` : ''}`, l.weightKg, l.amount]);
  ws.addRow([]); ws.addRow(['Total', '', '', '', st.total]);
  if (st.reference) ws.addRow(['Paid', st.paidAt ? new Date(st.paidAt).toISOString().slice(0, 10) : '', `Reference ${st.reference}`]);
  ws.columns.forEach((c, i) => { c.width = [16, 12, 44, 12, 16][i]; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
function pdfOf(st) {
  const PDFDocument = require('pdfkit');
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const parts = []; doc.on('data', (b) => parts.push(b)); doc.on('end', () => resolve(Buffer.concat(parts))); doc.on('error', reject);
    doc.fontSize(16).text('Leap Auto Parts', { continued: false }).fontSize(12).text(`Statement for ${st.shipperName}`).fontSize(10).fillColor('#555').text(`${st.label} · ${st.currency}`).moveDown();
    doc.fillColor('#000');
    for (const l of st.lines.filter((x) => !x.removed)) {
      doc.text(`${l.orderId || ''}   ${l.at ? new Date(l.at).toISOString().slice(0, 10) : ''}   ${KIND_TEXT[l.kind] || l.kind}${l.weightKg !== null ? ` · ${l.weightKg} kg` : ''}${l.detail ? ` · ${l.detail}` : ''}`, { continued: true })
        .text(`   ${st.currency} ${l.amount.toFixed(2)}`, { align: 'right' });
    }
    doc.moveDown().fontSize(12).text(`Total: ${st.currency} ${st.total.toFixed(2)}`, { align: 'right' });
    if (st.reference) doc.fontSize(10).text(`Paid ${st.paidAt ? new Date(st.paidAt).toISOString().slice(0, 10) : ''} · reference ${st.reference}`, { align: 'right' });
    doc.end();
  });
}
async function tellShipper(st) {
  const { rows } = await db.query('SELECT * FROM shippers WHERE id = $1', [st.shipperId]);
  const s = rows[0];
  if (s.kind === 'hub') {
    const { createNotification } = require('../notifications/helpers');
    const { rows: staff } = await db.query("SELECT id FROM users WHERE role = 'hub_staff' AND hub_id = $1", [s.hub_id]);
    for (const u of staff) {
      await createNotification({ userId: u.id, type: 'supplier_message', title: `Leap paid ${st.currency} ${st.total.toFixed(2)} for ${st.label}`,
        body: `Reference ${st.reference}. See Settings › Payments.`, titleAr: `دفعت ليب ${st.currency} ${st.total.toFixed(2)} عن ${st.label}`, bodyAr: `المرجع ${st.reference}.`, linkType: null, linkId: null });
    }
  }
  if (s.email) {
    const client = require('../email/client');
    if (!client.isEmailConfigured()) return;
    const [xlsx, pdf] = await Promise.all([excelOf(st), pdfOf(st)]);
    const n = st.lines.filter((l) => !l.removed).length;
    const text = `Hello ${s.contact_name || s.name},\n\nLeap Auto Parts paid ${st.currency} ${st.total.toFixed(2)} for ${st.label} (${n} line${n === 1 ? '' : 's'}) to ${s.bank_name} ${mask4(s.account)}, reference ${st.reference}.\nThe statement is attached (PDF and Excel). Questions: reply to this email.\n\nLeap Auto Parts`;
    await client.sendEmail({ to: s.email, subject: `Leap Auto Parts: your statement for ${st.label}`, text, html: `<p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`,
      attachments: [{ filename: `statement-${st.id}.pdf`, content: pdf }, { filename: `statement-${st.id}.xlsx`, content: xlsx }] });
    await db.query('UPDATE shipper_statements SET emailed_at = now() WHERE id = $1', [st.id]);
  }
}
const mask4 = (a) => (a ? `···· ${String(a).replace(/\s+/g, '').slice(-4)}` : '');

// ---- the hub's own view (hub portal: Settings › Payments): its statements, what Leap owes it
async function forHub(hubId) {
  const { rows: s } = await db.query("SELECT * FROM shippers WHERE kind = 'hub' AND hub_id = $1", [hubId]);
  if (!s.length) return { registered: false, owed: 0, currency: null, statements: [] };
  const { rows } = await db.query(`${ST_SQL} WHERE st.shipper_id = $1 ORDER BY st.period_start DESC LIMIT 60`, [s[0].id]);
  const list = [];
  for (const st of rows) list.push(await getStatement(st.id, { forAdmin: false }));
  return { registered: true, currency: s[0].currency, schedule: s[0].schedule, owed: r2(list.filter((x) => x.status !== 'paid').reduce((a, x) => a + x.total, 0)),
    statements: list.map((x) => ({ ...x, lines: x.lines.filter((l) => !l.removed), preparedBy: undefined, preparedById: undefined, approvedBy: undefined })) };
}

function startScheduledShipperStatements() {
  const tick = async () => { try { await makeStatements(); } catch (err) { console.error('[shippers] statements failed (non-fatal, retried in an hour):', err.message); } };
  setTimeout(tick, 2 * 60 * 1000);
  setInterval(tick, 60 * 60 * 1000);
}

module.exports = { dueItems, makeStatements, listStatements, getStatement, removeLine, correctWeight, prepare, approve, cancel, markPaid, excelOf, pdfOf, forHub, startScheduledShipperStatements };
