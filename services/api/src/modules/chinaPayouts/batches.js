// patch-china-payouts (migration 178): Admin > Payouts > 🇨🇳 China transfers. Suppliers paid in yuan are paid from Leap's Chinese account in a BATCH:
//   1. one admin prepares it: per supplier, what is owed now (the same ledger as "Record payout") and how it is paid: bank transfer or Alipay
//   2. ANOTHER admin approves it (the one who prepared it cannot)
//   3. bank lines: the bank file (Excel) to upload to Leap's online banking; Alipay lines: paid by hand by scanning the supplier's payment code
//   4. each line is marked paid with the bank / Alipay reference (and a receipt): the payout is recorded for EXACTLY the orders the line was
//      prepared with, the supplier is emailed and told in the bell
// While a supplier is in an open batch, the usual "Record payout" is refused for it (the same orders cannot be paid twice).
const ExcelJS = require('exceljs');
const db = require('../../../db/pool');
const privateFiles = require('../shared/privateFiles');
const { ledgerCte, supplierTotals } = require('../payouts/terms');

class BatchError extends Error { constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; } }
const ALIPAY_PERSONAL_LIMIT = 50000;      // a guide shown to the admin: Alipay's usual limit for one transfer to a personal account
const money = (n) => Number(Number(n).toFixed(2));
const norm = (s) => String(s || '').replace(/[\s()（）·.,，、]/g, '').toLowerCase();
const last4 = (n) => String(n || '').replace(/[^0-9A-Za-z]/g, '').slice(-4);
const maskAlipay = (a) => { const v = String(a || ''); if (!v) return ''; if (v.includes('@')) { const [u, d] = v.split('@'); return `${u.slice(0, 2)}***@${d}`; } const n = v.replace(/\D/g, ''); return n.length >= 7 ? `${n.slice(0, 3)}****${n.slice(-4)}` : '****'; };

/** Is a supplier in a batch that is not finished (a line still waiting)? */
async function openItemFor(supplierId, q = db) {
  const { rows } = await q.query(
    `SELECT i.id, i.batch_id FROM payout_batch_items i JOIN payout_batches b ON b.id = i.batch_id
     WHERE i.supplier_id = $1 AND i.status = 'waiting' AND b.status IN ('prepared', 'approved') LIMIT 1`, [supplierId]);
  return rows[0] || null;
}

// What is owed now for one supplier, as the usual "Record payout" counts it: the due orders (one row per sub-order), the released fault
// payments, and what must be taken back (paid, then lost).
async function owedNow(q, supplierId) {
  const { rows: lines } = await q.query(`${ledgerCte('so.supplier_id = $1')} SELECT sub_order_id, net_amount FROM ledger WHERE state = 'owed'`, [supplierId]);
  const subs = Object.values(lines.reduce((acc, r) => { (acc[r.sub_order_id] ||= { id: Number(r.sub_order_id), amount: 0 }).amount += Number(r.net_amount); return acc; }, {}));
  const { rows: adj } = await q.query("SELECT id, amount FROM payout_adjustments WHERE supplier_id = $1 AND payout_id IS NULL AND currency_code <> 'USD'", [supplierId]);
  const { rows: rec } = await q.query(`${ledgerCte('so.supplier_id = $1')} SELECT sub_order_id, net_amount, lost_reason FROM ledger WHERE state = 'recover'`, [supplierId]);
  const recover = Object.values(rec.reduce((acc, r) => { (acc[r.sub_order_id] ||= { subOrderId: Number(r.sub_order_id), amount: 0, reason: r.lost_reason }).amount += Number(r.net_amount); return acc; }, {}));
  const owed = subs.reduce((s, r) => s + r.amount, 0) + adj.reduce((s, r) => s + Number(r.amount), 0);
  const back = recover.reduce((s, r) => s + r.amount, 0);
  return { subOrderIds: subs.map((r) => r.id), adjustmentIds: adj.map((r) => Number(r.id)), recover: recover.map((r) => ({ ...r, amount: money(r.amount) })), owed: money(owed), toRecover: money(back), pay: money(owed - back) };
}

// The checks shown beside each supplier. "block" ones stop the method being used.
function checksFor(s, pm, pending) {
  const out = [];
  const legal = [s.name, s.legal_name, s.legal_rep_name].filter(Boolean).map(norm);
  const bank = pm && pm.bank_name && pm.account_number ? true : false;
  const ali = pm && pm.alipay_account && pm.alipay_name ? true : false;
  if (!pm) out.push({ level: 'block', text: 'No payout account yet' });
  if (pending) out.push({ level: 'warn', text: 'A new payout account is waiting for approval (Suppliers): this pays the account in use' });
  if (bank && pm.account_type === 'company' && !legal.includes(norm(pm.account_holder_name))) out.push({ level: 'warn', text: `Bank account name "${pm.account_holder_name}" is not the company name on file: check it` });
  if (bank && pm.account_type === 'personal' && s.legal_rep_name && norm(pm.account_holder_name) !== norm(s.legal_rep_name)) out.push({ level: 'warn', text: `Personal account of "${pm.account_holder_name}", not the legal representative (${s.legal_rep_name})` });
  if (ali && !legal.includes(norm(pm.alipay_name))) out.push({ level: 'warn', text: `Alipay real name "${pm.alipay_name}" is not the company or its legal representative: check it` });
  if (pm && !ali) out.push({ level: 'info', text: 'No Alipay yet: bank transfer only' });
  if (pm && ali && !pm.alipay_qr_url) out.push({ level: 'info', text: 'No Alipay payment code: pay to the Alipay account instead' });
  return { checks: out, hasBank: bank, hasAlipay: ali };
}

/** The suppliers paid in yuan that are owed something now, with their payout account and checks. */
async function candidates() {
  const totals = await supplierTotals(db);
  const { rows: sups } = await db.query(
    `SELECT s.id, s.name, s.currency_code, s.payment_term, s.payment_term_days, v.legal_rep_name, NULL::text AS legal_name,
            pm.bank_name, pm.account_number, pm.account_holder_name, pm.account_type, pm.branch_name, pm.bank_code, pm.alipay_account, pm.alipay_name, pm.alipay_qr_url,
            (SELECT 1 FROM supplier_change_requests r WHERE r.supplier_id = s.id AND r.kind = 'bank' AND r.status = 'pending' LIMIT 1) AS pending
     FROM suppliers s LEFT JOIN supplier_verification v ON v.supplier_id = s.id LEFT JOIN supplier_payout_methods pm ON pm.supplier_id = s.id
     WHERE s.currency_code = 'CNY' ORDER BY s.name`);
  const out = [];
  for (const s of sups) {
    const t = totals[s.id];
    if (!t || !(Number(t.payNow) > 0)) continue;
    const open = await openItemFor(s.id);
    const pm = s.bank_name || s.alipay_account ? s : null;
    const c = checksFor(s, pm, Boolean(s.pending));
    out.push({
      supplierId: s.id, supplierName: s.name, payNow: money(t.payNow), owed: money(Number(t.owed.amount) + Number(t.adjustments.amount)), toRecover: money(t.toRecover.amount), orders: t.owed.count,
      bank: c.hasBank ? { bankName: s.bank_name, branchName: s.branch_name || null, accountLast4: last4(s.account_number), holder: s.account_holder_name, accountType: s.account_type || null } : null,
      alipay: c.hasAlipay ? { account: maskAlipay(s.alipay_account), name: s.alipay_name, hasCode: Boolean(s.alipay_qr_url) } : null,
      suggested: c.hasBank && (!c.hasAlipay || Number(t.payNow) > ALIPAY_PERSONAL_LIMIT) ? 'bank' : c.hasAlipay ? 'alipay' : c.hasBank ? 'bank' : null,
      checks: c.checks, inBatch: open ? open.batch_id : null,
    });
  }
  return { suppliers: out, alipayLimit: ALIPAY_PERSONAL_LIMIT };
}

const accountSnapshot = (pm, method) => (method === 'bank'
  ? { method, bankName: pm.bank_name, branchName: pm.branch_name || null, bankCode: pm.bank_code || null, accountNumber: pm.account_number, holder: pm.account_holder_name, accountType: pm.account_type || null }
  : { method, alipayAccount: pm.alipay_account, alipayName: pm.alipay_name, alipayQrUrl: pm.alipay_qr_url || null });

/** 1. Prepare: { items: [{ supplierId, method: 'bank' | 'alipay' }], note? } */
async function prepare(body, admin) {
  const items = Array.isArray(body && body.items) ? body.items : [];
  if (!items.length) throw new BatchError('Choose at least one supplier.');
  if (items.length > 200) throw new BatchError('At most 200 suppliers in one batch.');
  const ids = items.map((i) => String(i && i.supplierId || ''));
  if (new Set(ids).size !== ids.length) throw new BatchError('A supplier is in the list twice.');
  const note = typeof (body && body.note) === 'string' ? body.note.trim().slice(0, 500) || null : null;
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE payout_batch_items IN SHARE ROW EXCLUSIVE MODE');      // two admins preparing at once cannot put a supplier in two batches
    const { rows: b } = await client.query('INSERT INTO payout_batches (status, note, prepared_by, prepared_by_email) VALUES ($1, $2, $3, $4) RETURNING id', ['prepared', note, String(admin.id), admin.email || null]);
    const batchId = b[0].id;
    for (const it of items) {
      const method = it.method;
      if (method !== 'bank' && method !== 'alipay') throw new BatchError('Each supplier is paid by bank or alipay.');
      const { rows: s } = await client.query('SELECT s.id, s.name, s.currency_code, pm.* FROM suppliers s LEFT JOIN supplier_payout_methods pm ON pm.supplier_id = s.id WHERE s.id = $1', [it.supplierId]);
      if (!s[0]) throw new BatchError(`Supplier ${it.supplierId} not found`, 404);
      const sup = s[0];
      if (sup.currency_code !== 'CNY') throw new BatchError(`${sup.name} is not paid in yuan: use "Record payout" for it.`);
      if (await openItemFor(sup.id, client)) throw new BatchError(`${sup.name} is already in a batch that is not finished.`, 409);
      if (method === 'bank' && !(sup.bank_name && sup.account_number)) throw new BatchError(`${sup.name} has no bank account on file.`);
      if (method === 'alipay' && !(sup.alipay_account && sup.alipay_name)) throw new BatchError(`${sup.name} has no Alipay on file.`);
      const o = await owedNow(client, sup.id);
      if (!(o.pay > 0)) throw new BatchError(`Nothing to pay ${sup.name} now${o.toRecover > 0 ? ` (${o.toRecover.toFixed(2)} must still be taken back)` : ''}.`);
      await client.query(
        `INSERT INTO payout_batch_items (batch_id, supplier_id, method, amount, sub_order_ids, adjustment_ids, recover, account) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [batchId, sup.id, method, o.pay.toFixed(2), o.subOrderIds, o.adjustmentIds, JSON.stringify(o.recover), JSON.stringify(accountSnapshot(sup, method))]);
    }
    await client.query('COMMIT');
    return getBatch(batchId);
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
}

/** 2. Approve: by an admin other than the one who prepared it. */
async function approve(batchId, admin) {
  const { rows } = await db.query('SELECT * FROM payout_batches WHERE id = $1', [batchId]);
  const b = rows[0];
  if (!b) throw new BatchError('Batch not found', 404);
  if (b.status !== 'prepared') throw new BatchError(`This batch is already ${b.status}.`, 409);
  if (String(b.prepared_by) === String(admin.id)) throw new BatchError('You prepared this batch, so another admin must approve it.', 403);
  const { rows: up } = await db.query("UPDATE payout_batches SET status = 'approved', approved_by = $2, approved_by_email = $3, approved_at = now() WHERE id = $1 AND status = 'prepared' RETURNING id", [batchId, String(admin.id), admin.email || null]);
  if (!up.length) throw new BatchError('This batch was already approved or cancelled.', 409);
  return getBatch(batchId);
}

/** Cancel: only while nothing in it is paid. */
async function cancel(batchId) {
  const { rows } = await db.query("SELECT count(*)::int AS n FROM payout_batch_items WHERE batch_id = $1 AND status = 'paid'", [batchId]);
  if (rows[0].n > 0) throw new BatchError('Part of this batch is already paid: skip the lines that will not be paid instead.', 409);
  const { rows: up } = await db.query("UPDATE payout_batches SET status = 'cancelled', closed_at = now() WHERE id = $1 AND status IN ('prepared', 'approved') RETURNING id", [batchId]);
  if (!up.length) throw new BatchError('This batch cannot be cancelled now.', 409);
  return getBatch(batchId);
}

async function closeIfFinished(q, batchId) {
  await q.query(`UPDATE payout_batches SET status = 'done', closed_at = now() WHERE id = $1 AND status = 'approved'
    AND NOT EXISTS (SELECT 1 FROM payout_batch_items WHERE batch_id = $1 AND status = 'waiting')`, [batchId]);
}

const receiptUrlOf = (u) => {
  if (!u) return null;
  const signed = privateFiles.fromLink(u);
  const v = signed || u;
  if (typeof v !== 'string' || !(/^\/uploads\/[A-Za-z0-9._-]+$/.test(v) || /^https:\/\/[^\s]+$/.test(v)) || v.length > 500) throw new BatchError('The receipt is not a file uploaded here.');
  return privateFiles.makePrivate(v);
};

/** 4. Mark a line paid: { reference, receiptUrl? }. Records the payout for exactly the orders the line was prepared with. */
async function markPaid(batchId, itemId, body, admin) {
  const reference = typeof (body && body.reference) === 'string' ? body.reference.trim() : '';
  if (!/^[0-9A-Za-z\-_/.]{6,64}$/.test(reference)) throw new BatchError('Enter the bank or Alipay reference of the transfer (6 to 64 letters and digits).');
  const receipt = receiptUrlOf(body && body.receiptUrl);
  const client = await db.getPool().connect();
  let item; let payoutId;
  try {
    await client.query('BEGIN');
    const { rows: b } = await client.query('SELECT * FROM payout_batches WHERE id = $1 FOR UPDATE', [batchId]);
    if (!b[0]) throw new BatchError('Batch not found', 404);
    if (b[0].status !== 'approved') throw new BatchError(b[0].status === 'prepared' ? 'This batch must be approved by another admin first.' : `This batch is ${b[0].status}.`, 409);
    const { rows: it } = await client.query("SELECT * FROM payout_batch_items WHERE id = $1 AND batch_id = $2 FOR UPDATE", [itemId, batchId]);
    item = it[0];
    if (!item) throw new BatchError('Line not found', 404);
    if (item.status !== 'waiting') throw new BatchError(`This line is already ${item.status}.`, 409);
    const { rows: dup } = await client.query("SELECT 1 FROM payout_batch_items WHERE reference = $1 AND status = 'paid' LIMIT 1", [reference]);
    if (dup.length) throw new BatchError('This reference was already used for another payment.', 409);
    const subIds = item.sub_order_ids || [];
    if (subIds.length) {
      const { rows: taken } = await client.query('SELECT sub_order_id FROM payout_sub_orders WHERE sub_order_id = ANY($1::int[])', [subIds]);
      if (taken.length) throw new BatchError('Some of these orders were already paid in another payout. Skip this line and check the supplier in Payouts.', 409);
    }
    const label = item.method === 'bank' ? 'bank transfer' : 'Alipay';
    const { rows: p } = await client.query(
      `INSERT INTO payouts (supplier_id, amount, currency_code, notes, created_by_admin_id) VALUES ($1, $2, 'CNY', $3, $4) RETURNING *`,
      [item.supplier_id, Number(item.amount).toFixed(2), `China batch #${batchId} · ${label} · ref ${reference}`, String(admin.id)]);
    payoutId = p[0].id;
    for (const id of subIds) await client.query('INSERT INTO payout_sub_orders (payout_id, sub_order_id) VALUES ($1, $2)', [payoutId, id]);
    if ((item.adjustment_ids || []).length) await client.query('UPDATE payout_adjustments SET payout_id = $1 WHERE id = ANY($2::int[]) AND payout_id IS NULL', [payoutId, item.adjustment_ids]);
    for (const r of item.recover || []) {
      await client.query('INSERT INTO supplier_recoveries (sub_order_id, supplier_id, amount, reason, payout_id) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (sub_order_id) DO NOTHING',
        [r.subOrderId, item.supplier_id, Number(r.amount).toFixed(2), r.reason || 'lost after payout', payoutId]);
    }
    await client.query(`UPDATE payout_batch_items SET status = 'paid', reference = $2, receipt_url = $3, payout_id = $4, paid_at = now(), paid_by = $5, paid_by_email = $6 WHERE id = $1`,
      [item.id, reference, receipt, payoutId, String(admin.id), admin.email || null]);
    await closeIfFinished(client, batchId);
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  tellSupplier(item, payoutId).catch((err) => console.error('[china-payouts] supplier notice failed (non-fatal):', err.message));
  return { ...(await getBatch(batchId)), payoutId };
}

/** Skip a line (it will not be paid in this batch): the supplier stays owed and can go in the next one. */
async function skip(batchId, itemId, body) {
  const reason = typeof (body && body.reason) === 'string' ? body.reason.trim().slice(0, 300) : '';
  if (!reason) throw new BatchError('Write why this line is not paid.');
  const { rows } = await db.query("UPDATE payout_batch_items SET status = 'skipped', skipped_reason = $3 WHERE id = $1 AND batch_id = $2 AND status = 'waiting' RETURNING id", [itemId, batchId, reason]);
  if (!rows.length) throw new BatchError('This line cannot be skipped now.', 409);
  await closeIfFinished(db, batchId);
  return getBatch(batchId);
}

async function tellSupplier(item, payoutId) {
  const { rows: sup } = await db.query('SELECT country, portal_language FROM suppliers WHERE id = $1', [item.supplier_id]);
  const { rows: users } = await db.query("SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier'", [item.supplier_id]);
  const { payoutEmail, supplierEmailLang } = require('../email/supplierEmails');
  const { sendTransactionalEmail } = require('../email/client');
  const lang = supplierEmailLang(sup[0]);
  const { rows: n } = await db.query('SELECT count(*)::int AS n FROM payout_sub_orders WHERE payout_id = $1', [payoutId]);
  const mail = payoutEmail({ lang, amount: Number(item.amount), currency: 'CNY', orderCount: n[0].n });
  if (users[0] && users[0].email) await sendTransactionalEmail({ to: users[0].email, subject: mail.subject, html: mail.html, text: mail.text, fallbackLogLabel: 'payout-confirmation' });
  try {
    const { createNotification } = require('../notifications/helpers');
    const say = (zh, en, tr, ar) => ({ zh, en, tr, ar }[lang] || en);
    const amt = `¥${Number(item.amount).toFixed(2)}`;
    const how = item.method === 'bank' ? say('银行转账', 'bank transfer', 'banka havalesi', 'تحويل بنكي') : say('支付宝', 'Alipay', 'Alipay', 'Alipay');
    for (const u of users) {
      await createNotification({ userId: u.id, type: 'payout', title: say(`已付款 ${amt}`, `Paid: ${amt}`, `Ödendi: ${amt}`, `تم الدفع: ${amt}`),
        body: say(`Leap 已通过${how}向您付款 ${amt}。参考号和回单见“财务”。`, `Leap paid you ${amt} by ${how}. The reference and the receipt are in Finance.`, `Leap size ${how} ile ${amt} ödedi. Referans ve dekont Finans'ta.`, `دفعت لك Leap ${amt} عبر ${how}. المرجع والإيصال في المالية.`),
        linkType: null, linkId: null });
    }
  } catch (err) { console.error('[china-payouts] bell failed (non-fatal):', err.message); }
}

function itemDto(r, full) {
  const a = r.account || {};
  return {
    id: r.id, supplierId: r.supplier_id, supplierName: r.supplier_name, method: r.method, amount: Number(r.amount), orders: (r.sub_order_ids || []).length,
    recovered: money((r.recover || []).reduce((s, x) => s + Number(x.amount), 0)),
    account: a.method === 'bank'
      ? { bankName: a.bankName, branchName: a.branchName, bankCode: full ? a.bankCode : null, accountNumber: full ? a.accountNumber : null, accountLast4: last4(a.accountNumber), holder: a.holder, accountType: a.accountType }
      : { alipayAccount: full ? a.alipayAccount : maskAlipay(a.alipayAccount), alipayName: a.alipayName, alipayQrUrl: full && a.alipayQrUrl ? privateFiles.viewUrl(a.alipayQrUrl) : null, hasCode: Boolean(a.alipayQrUrl) },
    status: r.status, reference: r.reference, receiptUrl: r.receipt_url ? privateFiles.viewUrl(r.receipt_url) : null, payoutId: r.payout_id, paidAt: r.paid_at, paidByEmail: r.paid_by_email, skippedReason: r.skipped_reason,
  };
}
async function getBatch(batchId) {
  const { rows } = await db.query('SELECT * FROM payout_batches WHERE id = $1', [batchId]);
  if (!rows[0]) throw new BatchError('Batch not found', 404);
  const b = rows[0];
  const { rows: items } = await db.query('SELECT i.*, s.name AS supplier_name FROM payout_batch_items i JOIN suppliers s ON s.id = i.supplier_id WHERE i.batch_id = $1 ORDER BY i.method, s.name', [batchId]);
  const full = b.status === 'approved';      // the full account numbers and the payment codes only once approved (to pay)
  const list = items.map((r) => itemDto(r, full));
  const sum = (f) => money(list.filter(f).reduce((s, x) => s + x.amount, 0));
  return { id: b.id, status: b.status, note: b.note, preparedByEmail: b.prepared_by_email, preparedBy: b.prepared_by, approvedByEmail: b.approved_by_email, createdAt: b.created_at, approvedAt: b.approved_at, closedAt: b.closed_at,
    total: sum(() => true), bankTotal: sum((x) => x.method === 'bank'), alipayTotal: sum((x) => x.method === 'alipay'), paidTotal: sum((x) => x.status === 'paid'), items: list };
}
async function listBatches() {
  const { rows } = await db.query(
    `SELECT b.*, (SELECT count(*)::int FROM payout_batch_items i WHERE i.batch_id = b.id) AS lines, (SELECT COALESCE(sum(amount), 0) FROM payout_batch_items i WHERE i.batch_id = b.id) AS total,
            (SELECT count(*)::int FROM payout_batch_items i WHERE i.batch_id = b.id AND i.status = 'waiting') AS waiting
     FROM payout_batches b ORDER BY b.created_at DESC LIMIT 50`);
  return rows.map((b) => ({ id: b.id, status: b.status, lines: b.lines, waiting: b.waiting, total: money(b.total), preparedByEmail: b.prepared_by_email, approvedByEmail: b.approved_by_email, createdAt: b.created_at, closedAt: b.closed_at }));
}

/** 3. The bank file: one row per bank line, in a general layout (收款人户名 / 收款账号 / 开户银行 / 开户支行 / 联行号 / 金额 / 用途). */
async function bankFile(batchId) {
  const { rows: b } = await db.query('SELECT status FROM payout_batches WHERE id = $1', [batchId]);
  if (!b[0]) throw new BatchError('Batch not found', 404);
  if (b[0].status !== 'approved') throw new BatchError('The bank file is ready once another admin approves the batch.', 409);
  const { rows } = await db.query("SELECT i.*, s.name AS supplier_name FROM payout_batch_items i JOIN suppliers s ON s.id = i.supplier_id WHERE i.batch_id = $1 AND i.method = 'bank' AND i.status = 'waiting' ORDER BY s.name", [batchId]);
  if (!rows.length) throw new BatchError('No bank transfer is waiting in this batch.', 409);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('批量转账');
  ws.columns = [
    { header: '序号 No.', key: 'n', width: 8 }, { header: '收款人户名 Payee name', key: 'holder', width: 34 }, { header: '收款账号 Account number', key: 'acct', width: 26 },
    { header: '开户银行 Bank', key: 'bank', width: 22 }, { header: '开户支行 Branch', key: 'branch', width: 28 }, { header: '联行号 Bank code', key: 'code', width: 16 },
    { header: '账户类型 Type', key: 'type', width: 12 }, { header: '金额 Amount (CNY)', key: 'amount', width: 16 }, { header: '用途/附言 Note', key: 'note', width: 26 },
  ];
  rows.forEach((r, i) => {
    const a = r.account || {};
    ws.addRow({ n: i + 1, holder: a.holder, acct: String(a.accountNumber || '').replace(/\s+/g, ''), bank: a.bankName, branch: a.branchName || '', code: a.bankCode || '',
      type: a.accountType === 'personal' ? '对私 personal' : a.accountType === 'company' ? '对公 company' : '', amount: Number(Number(r.amount).toFixed(2)), note: `LEAP B${batchId}-${r.id} 货款` });
  });
  ws.getColumn('acct').numFmt = '@';
  ws.getColumn('amount').numFmt = '0.00';
  ws.getRow(1).font = { bold: true };
  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  ws.addRow({});
  ws.addRow({ holder: `合计 Total: ${rows.length}`, amount: Number(total.toFixed(2)) }).font = { bold: true };
  return { buffer: await wb.xlsx.writeBuffer(), name: `leap-china-batch-${batchId}-bank.xlsx`, lines: rows.length, total: money(total) };
}

/** Supplier: its payouts paid through a batch, with the method, the reference and the receipt (Finance). */
async function receiptsForSupplier(supplierId) {
  const { rows } = await db.query(
    `SELECT i.id, i.method, i.amount, i.reference, i.receipt_url, i.paid_at, i.payout_id, i.account FROM payout_batch_items i
     WHERE i.supplier_id = $1 AND i.status = 'paid' ORDER BY i.paid_at DESC LIMIT 50`, [supplierId]);
  return rows.map((r) => ({ id: r.id, method: r.method, amount: Number(r.amount), reference: r.reference, receiptUrl: r.receipt_url ? privateFiles.viewUrl(r.receipt_url) : null, paidAt: r.paid_at, payoutId: r.payout_id,
    to: r.method === 'bank' ? `${(r.account || {}).bankName || ''} •••• ${last4((r.account || {}).accountNumber)}` : `${maskAlipay((r.account || {}).alipayAccount)}` }));
}

// patch-admin-pay-panel: Payouts > Amount owed > "Pay…": one supplier paid in yuan, by one admin, straight away (the same as "Record payout",
// with how it was paid, the reference and/or the receipt). Saved as a one-line batch already paid, so the supplier's Finance shows it with
// the China transfers, and a supplier in an unfinished batch cannot be paid twice.
async function payOneView(supplierId) {
  const { rows } = await db.query(
    `SELECT s.id, s.name, s.currency_code, v.legal_rep_name, NULL::text AS legal_name,
            pm.bank_name, pm.account_number, pm.account_holder_name, pm.account_type, pm.branch_name, pm.bank_code, pm.alipay_account, pm.alipay_name, pm.alipay_qr_url,
            (SELECT 1 FROM supplier_change_requests r WHERE r.supplier_id = s.id AND r.kind = 'bank' AND r.status = 'pending' LIMIT 1) AS pending
     FROM suppliers s LEFT JOIN supplier_verification v ON v.supplier_id = s.id LEFT JOIN supplier_payout_methods pm ON pm.supplier_id = s.id WHERE s.id = $1`, [supplierId]);
  const s = rows[0];
  if (!s) throw new BatchError('Supplier not found', 404);
  if (s.currency_code !== 'CNY') throw new BatchError(`${s.name} is not paid in yuan: use "Record payout".`);
  const pm = s.bank_name || s.alipay_account ? s : null;
  const c = checksFor(s, pm, Boolean(s.pending));
  const o = await owedNow(db, s.id);
  const open = await openItemFor(s.id);
  const { rows: last } = await db.query("SELECT method FROM payout_batch_items WHERE supplier_id = $1 AND status = 'paid' ORDER BY paid_at DESC NULLS LAST LIMIT 1", [s.id]);
  return {
    supplierId: s.id, supplierName: s.name, currency: 'CNY', pay: o.pay, owed: o.owed, toRecover: o.toRecover, orders: o.subOrderIds.length,
    bank: c.hasBank ? { bankName: s.bank_name, branchName: s.branch_name || null, bankCode: s.bank_code || null, accountNumber: s.account_number, holder: s.account_holder_name, accountType: s.account_type || null } : null,
    alipay: c.hasAlipay ? { account: s.alipay_account, name: s.alipay_name, qrUrl: s.alipay_qr_url ? privateFiles.viewUrl(s.alipay_qr_url) : null } : null,
    checks: c.checks.filter((x) => x.level !== 'info'), inBatch: open ? open.batch_id : null, lastMethod: last[0] ? last[0].method : null,
    suggested: c.hasBank && (!c.hasAlipay || o.pay > ALIPAY_PERSONAL_LIMIT) ? 'bank' : c.hasAlipay ? 'alipay' : c.hasBank ? 'bank' : null,
  };
}

/** { method: 'bank' | 'alipay', reference?, receiptUrl?, expectedAmount }: the reference or the receipt (or both) is needed. */
async function payOne(supplierId, body, admin) {
  const method = body && body.method;
  if (method !== 'bank' && method !== 'alipay') throw new BatchError('Choose how it was paid: bank or alipay.');
  const reference = typeof (body && body.reference) === 'string' ? body.reference.trim() : '';
  if (reference && !/^[0-9A-Za-z\-_/.]{4,64}$/.test(reference)) throw new BatchError('The reference is 4 to 64 letters and digits.');
  const receipt = receiptUrlOf(body && body.receiptUrl);
  if (!reference && !receipt) throw new BatchError('Add the payment reference or the receipt.');
  const expected = Number(body && body.expectedAmount);
  const client = await db.getPool().connect();
  let item; let payoutId; let batchId;
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE payout_batch_items IN SHARE ROW EXCLUSIVE MODE');      // never two payments of the same orders at once
    const { rows: s } = await client.query('SELECT s.id, s.name, s.currency_code, pm.* FROM suppliers s LEFT JOIN supplier_payout_methods pm ON pm.supplier_id = s.id WHERE s.id = $1', [supplierId]);
    if (!s[0]) throw new BatchError('Supplier not found', 404);
    const sup = s[0];
    if (sup.currency_code !== 'CNY') throw new BatchError(`${sup.name} is not paid in yuan: use "Record payout".`);
    const open = await openItemFor(sup.id, client);
    if (open) throw new BatchError(`${sup.name} is in China transfer batch #${open.batch_id}, which is not finished: pay it there.`, 409);
    if (method === 'bank' && !(sup.bank_name && sup.account_number)) throw new BatchError(`${sup.name} has no bank account on file.`);
    if (method === 'alipay' && !(sup.alipay_account && sup.alipay_name)) throw new BatchError(`${sup.name} has no Alipay on file.`);
    const o = await owedNow(client, sup.id);
    if (!(o.pay > 0)) throw new BatchError(`Nothing to pay ${sup.name} now.`, 409);
    if (Number.isFinite(expected) && Math.abs(expected - o.pay) > 0.005) throw new BatchError(`What is owed changed to ¥${o.pay.toFixed(2)} while this was open. Close it, check, and pay again.`, 409);
    if (reference) {
      const { rows: dup } = await client.query("SELECT 1 FROM payout_batch_items WHERE reference = $1 AND status = 'paid' LIMIT 1", [reference]);
      if (dup.length) throw new BatchError('This reference was already used for another payment.', 409);
    }
    if (o.subOrderIds.length) {
      const { rows: taken } = await client.query('SELECT sub_order_id FROM payout_sub_orders WHERE sub_order_id = ANY($1::int[])', [o.subOrderIds]);
      if (taken.length) throw new BatchError('Some of these orders were already paid. Reload Payouts.', 409);
    }
    const { rows: b } = await client.query(
      `INSERT INTO payout_batches (status, note, prepared_by, prepared_by_email, approved_by, approved_by_email, approved_at) VALUES ('approved', $1, $2, $3, $2, $3, now()) RETURNING id`,
      ['Paid one supplier from Payouts > Amount owed', String(admin.id), admin.email || null]);
    batchId = b[0].id;
    const { rows: it } = await client.query(
      `INSERT INTO payout_batch_items (batch_id, supplier_id, method, amount, sub_order_ids, adjustment_ids, recover, account) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [batchId, sup.id, method, o.pay.toFixed(2), o.subOrderIds, o.adjustmentIds, JSON.stringify(o.recover), JSON.stringify(accountSnapshot(sup, method))]);
    item = it[0];
    const label = method === 'bank' ? 'bank transfer' : 'Alipay';
    const { rows: p } = await client.query(
      `INSERT INTO payouts (supplier_id, amount, currency_code, notes, created_by_admin_id) VALUES ($1, $2, 'CNY', $3, $4) RETURNING *`,
      [sup.id, o.pay.toFixed(2), `${label}${reference ? ` · ref ${reference}` : ' · receipt attached'}`, String(admin.id)]);
    payoutId = p[0].id;
    for (const id of o.subOrderIds) await client.query('INSERT INTO payout_sub_orders (payout_id, sub_order_id) VALUES ($1, $2)', [payoutId, id]);
    if (o.adjustmentIds.length) await client.query('UPDATE payout_adjustments SET payout_id = $1 WHERE id = ANY($2::int[]) AND payout_id IS NULL', [payoutId, o.adjustmentIds]);
    for (const r of o.recover) {
      await client.query('INSERT INTO supplier_recoveries (sub_order_id, supplier_id, amount, reason, payout_id) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (sub_order_id) DO NOTHING',
        [r.subOrderId, sup.id, Number(r.amount).toFixed(2), r.reason || 'lost after payout', payoutId]);
    }
    await client.query(`UPDATE payout_batch_items SET status = 'paid', reference = $2, receipt_url = $3, payout_id = $4, paid_at = now(), paid_by = $5, paid_by_email = $6 WHERE id = $1`,
      [item.id, reference || null, receipt, payoutId, String(admin.id), admin.email || null]);
    await closeIfFinished(client, batchId);
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  tellSupplier(item, payoutId).catch((err) => console.error('[china-payouts] supplier notice failed (non-fatal):', err.message));
  return { payoutId, batchId, amount: Number(item.amount), method };
}

module.exports = { BatchError, candidates, prepare, approve, cancel, markPaid, skip, getBatch, listBatches, bankFile, receiptsForSupplier, openItemFor, owedNow, ALIPAY_PERSONAL_LIMIT, payOneView, payOne };
