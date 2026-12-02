// patch-supplier-lock (migration 174): the supplier's payout account. The first one is saved straight away; after that a change is a REQUEST:
// payouts keep going to the current account until an admin approves it, the supplier is emailed at once (so a stranger who got into the
// account cannot quietly move the money), and every request is kept (the account history).
const db = require('../../../db/pool');
const notify = require('./notify');
const privateFiles = require('../shared/privateFiles');      // patch-china-payouts: the Alipay payment code is a private file

class BankError extends Error { constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; } }
const last4 = (n) => String(n || '').replace(/[^0-9A-Za-z]/g, '').slice(-4);
const masked = (n) => (n ? `•••• ${last4(n)}` : '');
// patch-china-payouts (migration 178): suppliers paid in yuan also give the Chinese bank details and their Alipay (account, real name, payment code)
const EXTRA = ['accountType', 'branchName', 'bankCode', 'alipayAccount', 'alipayName', 'alipayQrUrl'];
const extrasOf = (row) => ({ accountType: row.account_type || null, branchName: row.branch_name || null, bankCode: row.bank_code || null,
  alipayAccount: row.alipay_account || null, alipayName: row.alipay_name || null, alipayQrUrl: row.alipay_qr_url ? privateFiles.viewUrl(row.alipay_qr_url) : null });
const toDto = (row) => (row ? { bankName: row.bank_name, accountNumber: row.account_number, accountHolderName: row.account_holder_name, ...extrasOf(row), updatedAt: row.updated_at } : null);
const maskAlipay = (a) => { const v = String(a || ''); if (!v) return ''; if (v.includes('@')) { const [u, d] = v.split('@'); return `${u.slice(0, 2)}***@${d}`; } const n = v.replace(/\D/g, ''); return n.length >= 7 ? `${n.slice(0, 3)}****${n.slice(-4)}` : '****'; };
const qrKey = (u) => (u ? privateFiles.key(u) || u : null);
function readExtras(b) {
  const opt = (v, max, label) => {
    if (v == null || v === '') return null;
    if (typeof v !== 'string') throw new BankError(`${label} is not valid.`);
    const x = v.trim().replace(/\s+/g, ' ');
    if (!x) return null;
    if (x.length > max) throw new BankError(`${label} is too long (at most ${max} characters).`);
    return x;
  };
  const accountType = b.accountType == null || b.accountType === '' ? null : b.accountType;
  if (accountType !== null && accountType !== 'company' && accountType !== 'personal') throw new BankError('accountType must be company or personal.');
  const bankCode = opt(b.bankCode, 20, 'The bank code');
  if (bankCode && !/^[0-9]{6,20}$/.test(bankCode)) throw new BankError('The bank code (联行号) may only have digits.');
  const alipayAccount = opt(b.alipayAccount, 100, 'The Alipay account');
  if (alipayAccount && !(/^\+?[0-9 \-]{7,20}$/.test(alipayAccount) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(alipayAccount))) throw new BankError('The Alipay account must be a phone number or an email address.');
  let alipayQrUrl = null;
  if (b.alipayQrUrl) {
    const signed = privateFiles.fromLink(b.alipayQrUrl);
    const u = signed || b.alipayQrUrl;
    if (typeof u !== 'string' || !(/^\/uploads\/[A-Za-z0-9._-]+$/.test(u) || /^https:\/\/[^\s]+$/.test(u)) || u.length > 500) throw new BankError('The Alipay payment code is not a picture uploaded here.');
    alipayQrUrl = u;
  }
  return { accountType, branchName: opt(b.branchName, 120, 'The branch name'), bankCode, alipayAccount: alipayAccount ? alipayAccount.replace(/\s+/g, '') : null, alipayName: opt(b.alipayName, 120, 'The Alipay real name'), alipayQrUrl };
}

function validate(body) {
  const b = body || {};
  const t = (v, max, label) => {
    if (typeof v !== 'string' || !v.trim()) throw new BankError('bankName, accountNumber, and accountHolderName are all required.');
    if (v.trim().length > max) throw new BankError(`${label} is too long (at most ${max} characters).`);
    return v.trim().replace(/\s+/g, ' ');
  };
  const bankName = t(b.bankName, 120, 'The bank name');
  const accountNumber = t(b.accountNumber, 40, 'The account number');
  const accountHolderName = t(b.accountHolderName, 120, 'The account holder name');
  if (!/^[0-9A-Za-z \-]{4,40}$/.test(accountNumber)) throw new BankError('The account number may only have letters, digits, spaces and -.');
  return { bankName, accountNumber, accountHolderName, ...readExtras(b) };      // patch-china-payouts
}
const same = (a, b) => a && b && a.bankName === b.bankName && a.accountNumber.replace(/[\s-]/g, '') === b.accountNumber.replace(/[\s-]/g, '') && a.accountHolderName === b.accountHolderName
  && EXTRA.every((k) => (k === 'alipayQrUrl' ? qrKey(a[k]) === qrKey(b[k]) : (a[k] || null) === (b[k] || null)));      // patch-china-payouts

// For the supplier (Finance > Payout account): the account in use, the waiting change (masked) and the last decision
async function getForSupplier(supplierId) {
  const { rows } = await db.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [supplierId]);
  if (!rows.length) return null;
  const { rows: rq } = await db.query(
    `SELECT * FROM supplier_change_requests WHERE supplier_id = $1 AND kind = 'bank' AND (status = 'pending' OR (status IN ('approved', 'rejected') AND decided_by IS NOT NULL AND decided_at > now() - interval '30 days'))
     ORDER BY (status = 'pending') DESC, COALESCE(decided_at, created_at) DESC LIMIT 1`, [supplierId]);
  const r = rq[0];
  return {
    ...toDto(rows[0]),
    pending: r && r.status === 'pending' ? { id: Number(r.id), bankName: r.requested.bankName, accountLast4: last4(r.requested.accountNumber), accountHolderName: r.requested.accountHolderName, alipay: r.requested.alipayAccount ? maskAlipay(r.requested.alipayAccount) : null, requestedAt: r.created_at } : null,
    lastDecision: r && r.status !== 'pending' ? { status: r.status, reason: r.reason, decidedAt: r.decided_at, bankName: r.requested.bankName, accountLast4: last4(r.requested.accountNumber) } : null,
  };
}

// patch-china-payouts: the columns of the payout account, in order, from a value
// patch-alipay-code-link: the payment code is saved as "private:<file>" (qrKey only compares two values; saving its bare name broke the link)
const qrStore = (u) => {
  if (!u) return null;
  if (/^private:/.test(u)) return u;
  const back = privateFiles.fromLink(u);
  if (back) return back;
  const k = privateFiles.key(u);
  return k && /^\/uploads\/p\//.test(String(privateFiles.viewUrl(k))) ? `private:${k}` : u;      // a file in the private folder
};
const cols = (v) => [v.bankName, v.accountNumber, v.accountHolderName, v.accountType || null, v.branchName || null, v.bankCode || null, v.alipayAccount || null, v.alipayName || null, v.alipayQrUrl ? qrStore(v.alipayQrUrl) : null];
const UPSERT = `INSERT INTO supplier_payout_methods (supplier_id, bank_name, account_number, account_holder_name, account_type, branch_name, bank_code, alipay_account, alipay_name, alipay_qr_url, updated_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
  ON CONFLICT (supplier_id) DO UPDATE SET bank_name = $2, account_number = $3, account_holder_name = $4, account_type = $5, branch_name = $6, bank_code = $7,
    alipay_account = $8, alipay_name = $9, alipay_qr_url = $10, updated_at = now()`;

async function requestChange(supplierId, userId, body) {
  let value = validate(body);
  // patch-china-payouts: a supplier paid in yuan gives its Alipay too (Leap pays by bank transfer or Alipay)
  const { rows: cur0 } = await db.query('SELECT currency_code FROM suppliers WHERE id = $1', [supplierId]);
  if (cur0[0] && cur0[0].currency_code === 'CNY') {
    if (!value.accountType) throw new BankError('Choose the account type: company or personal.');
    if (!value.alipayAccount || !value.alipayName || !value.alipayQrUrl) throw new BankError('Add your Alipay account, the real name on it and your Alipay payment code (收款码).');
  }
  if (value.alipayQrUrl) value = { ...value, alipayQrUrl: privateFiles.makePrivate(value.alipayQrUrl) };
  const { rows } = await db.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [supplierId]);
  const current = toDto(rows[0]);
  if (!current) {      // the first account: saved now (kept in the history too)
    await db.query(UPSERT, [supplierId, ...cols(value)]);      // patch-china-payouts
    await db.query(`INSERT INTO supplier_change_requests (supplier_id, kind, status, requested, previous, changed, requested_by, decided_at, reason) VALUES ($1, 'bank', 'approved', $2, NULL, '{bank}', $3, now(), 'First payout account')`,
      [supplierId, JSON.stringify(value), userId ? String(userId) : null]);
    return getForSupplier(supplierId);
  }
  if (same(current, value)) {      // back to the account in use: the waiting change is dropped
    await db.query("UPDATE supplier_change_requests SET status = 'cancelled', decided_at = now(), updated_at = now(), reason = 'Back to the account in use' WHERE supplier_id = $1 AND kind = 'bank' AND status = 'pending'", [supplierId]);
    return getForSupplier(supplierId);
  }
  const prev = { bankName: current.bankName, accountNumber: current.accountNumber, accountHolderName: current.accountHolderName, ...Object.fromEntries(EXTRA.map((k) => [k, k === 'alipayQrUrl' ? qrKey(current[k]) : current[k]])) };      // patch-china-payouts
  const { rows: up } = await db.query(
    `INSERT INTO supplier_change_requests (supplier_id, kind, requested, previous, changed, requested_by) VALUES ($1, 'bank', $2, $3, '{bank}', $4)
     ON CONFLICT (supplier_id, kind) WHERE status = 'pending' DO UPDATE SET requested = $2, previous = $3, requested_by = $4, updated_at = now(), created_at = now()
     RETURNING id`, [supplierId, JSON.stringify(value), JSON.stringify(prev), userId ? String(userId) : null]);
  // every new account asked for: the supplier is emailed (safety), the admins are told
  notify.tellSupplier(supplierId, 'bank_requested', { newBank: value.bankName, newAcct: masked(value.accountNumber), oldAcct: `${current.bankName} ${masked(current.accountNumber)}` });
  const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
  const name = s[0] ? s[0].name : 'A supplier';
  notify.emailAdmins(supplierId, `${name} asked to change its bank account`, `A new payout account (${value.bankName} ${masked(value.accountNumber)}) is waiting for your approval. Payouts keep going to the current account (${current.bankName} ${masked(current.accountNumber)}) until you decide.`);      // patch-admin-changes-waiting
  notify.tellAdmins(supplierId, `${name} asked to change its payout account`, `${name} asked to change its payout account to ${value.bankName} ${masked(value.accountNumber)}. Payouts keep going to ${current.bankName} ${masked(current.accountNumber)} until you approve it in Suppliers.`,
    `طلب ${name} تغيير حساب الدفع`, `طلب ${name} تغيير حساب الدفع إلى ${value.bankName} ${masked(value.accountNumber)}. تستمر المدفوعات إلى الحساب الحالي حتى توافق من صفحة الموردين.`);
  return { ...(await getForSupplier(supplierId)), requestId: Number(up[0].id) };
}

async function cancelForSupplier(supplierId) {
  await db.query("UPDATE supplier_change_requests SET status = 'cancelled', decided_at = now(), updated_at = now(), reason = 'Cancelled by the supplier' WHERE supplier_id = $1 AND kind = 'bank' AND status = 'pending'", [supplierId]);
  return getForSupplier(supplierId);
}

async function decide(requestId, approve, admin, reason = null) {
  const { rows } = await db.query("SELECT * FROM supplier_change_requests WHERE id = $1 AND kind = 'bank'", [requestId]);
  const r = rows[0];
  if (!r) throw new BankError('Request not found', 404);
  if (r.status !== 'pending') throw new BankError(`This request was already ${r.status}.`, 409);
  const why = typeof reason === 'string' ? reason.trim().slice(0, 1000) : '';
  if (!approve && !why) throw new BankError('Write why it is not accepted (the supplier reads it).');
  const client = await db.getPool().connect();
  let current = null;
  try {
    await client.query('BEGIN');
    const claim = await client.query(`UPDATE supplier_change_requests SET status = $2, decided_at = now(), decided_by = $3, decided_by_email = $4, reason = $5, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id`,
      [requestId, approve ? 'approved' : 'rejected', String(admin.id), admin.email || null, approve ? null : why]);
    if (!claim.rows.length) throw new BankError('This request was already decided.', 409);
    const { rows: cur } = await client.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [r.supplier_id]);
    current = toDto(cur[0]);
    if (approve) {
      // the account really replaced is the one kept as "previous"
      if (current) await client.query('UPDATE supplier_change_requests SET previous = $2 WHERE id = $1', [requestId, JSON.stringify({ bankName: current.bankName, accountNumber: current.accountNumber, accountHolderName: current.accountHolderName, ...Object.fromEntries(EXTRA.map((k) => [k, k === 'alipayQrUrl' ? qrKey(current[k]) : current[k]])) })]);
      await client.query(UPSERT, [r.supplier_id, ...cols(r.requested)]);      // patch-china-payouts: with the Chinese bank details and the Alipay
    }
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  const data = { newBank: r.requested.bankName, newAcct: masked(r.requested.accountNumber), oldAcct: current ? `${current.bankName} ${masked(current.accountNumber)}` : '', reason: why };
  notify.tellSupplier(r.supplier_id, approve ? 'bank_approved' : 'bank_rejected', data);
  return { supplierId: r.supplier_id, status: approve ? 'approved' : 'rejected', bankName: r.requested.bankName, accountLast4: last4(r.requested.accountNumber) };
}

// For the admin (the supplier's page): the account in use, the waiting change (in full: the admin checks it with the supplier) and the history
function historyDto(r, full = false) {
  const acct = (x) => (x ? { bankName: x.bankName, accountHolderName: x.accountHolderName, accountLast4: last4(x.accountNumber), ...(full ? { accountNumber: x.accountNumber } : {}),
    ...(x.alipayAccount ? { alipay: full ? x.alipayAccount : maskAlipay(x.alipayAccount), alipayName: x.alipayName || null, ...(full && x.alipayQrUrl ? { alipayQrUrl: privateFiles.viewUrl(x.alipayQrUrl) } : {}) } : {}),
    ...(x.branchName ? { branchName: x.branchName } : {}), ...(x.accountType ? { accountType: x.accountType } : {}) } : null);      // patch-china-payouts
  return { id: Number(r.id), kind: 'bank', status: r.status, requested: acct(r.requested), previous: acct(r.previous), createdAt: r.created_at, updatedAt: r.updated_at,
    decidedAt: r.decided_at, decidedBy: r.decided_by_email || (r.decided_by ? null : (r.status === 'approved' ? 'automatic (first account)' : null)), reason: r.reason || null };
}
async function adminView(supplierId) {
  const { rows } = await db.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [supplierId]);
  const { rows: hist } = await db.query("SELECT * FROM supplier_change_requests WHERE supplier_id = $1 AND kind = 'bank' ORDER BY created_at DESC LIMIT 100", [supplierId]);
  const cur = rows[0];
  return {
    current: cur ? { bankName: cur.bank_name, accountHolderName: cur.account_holder_name, accountLast4: last4(cur.account_number), accountType: cur.account_type || null, branchName: cur.branch_name || null,
      alipay: cur.alipay_account ? maskAlipay(cur.alipay_account) : null, alipayName: cur.alipay_name || null, updatedAt: cur.updated_at } : null,      // patch-china-payouts
    requests: hist.map((r) => historyDto(r, r.status === 'pending')),
  };
}

module.exports = { BankError, validate, getForSupplier, requestChange, cancelForSupplier, decide, adminView, last4, masked, historyDto, maskAlipay, toDto };
