// patch-supplier-lock (migration 174): the supplier's payout account. The first one is saved straight away; after that a change is a REQUEST:
// payouts keep going to the current account until an admin approves it, the supplier is emailed at once (so a stranger who got into the
// account cannot quietly move the money), and every request is kept (the account history).
const db = require('../../../db/pool');
const notify = require('./notify');

class BankError extends Error { constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; } }
const last4 = (n) => String(n || '').replace(/[^0-9A-Za-z]/g, '').slice(-4);
const masked = (n) => (n ? `•••• ${last4(n)}` : '');
const toDto = (row) => (row ? { bankName: row.bank_name, accountNumber: row.account_number, accountHolderName: row.account_holder_name, updatedAt: row.updated_at } : null);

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
  return { bankName, accountNumber, accountHolderName };
}
const same = (a, b) => a && b && a.bankName === b.bankName && a.accountNumber.replace(/[\s-]/g, '') === b.accountNumber.replace(/[\s-]/g, '') && a.accountHolderName === b.accountHolderName;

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
    pending: r && r.status === 'pending' ? { id: Number(r.id), bankName: r.requested.bankName, accountLast4: last4(r.requested.accountNumber), accountHolderName: r.requested.accountHolderName, requestedAt: r.created_at } : null,
    lastDecision: r && r.status !== 'pending' ? { status: r.status, reason: r.reason, decidedAt: r.decided_at, bankName: r.requested.bankName, accountLast4: last4(r.requested.accountNumber) } : null,
  };
}

async function requestChange(supplierId, userId, body) {
  const value = validate(body);
  const { rows } = await db.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [supplierId]);
  const current = toDto(rows[0]);
  if (!current) {      // the first account: saved now (kept in the history too)
    await db.query(`INSERT INTO supplier_payout_methods (supplier_id, bank_name, account_number, account_holder_name, updated_at) VALUES ($1, $2, $3, $4, now())
      ON CONFLICT (supplier_id) DO UPDATE SET bank_name = $2, account_number = $3, account_holder_name = $4, updated_at = now()`, [supplierId, value.bankName, value.accountNumber, value.accountHolderName]);
    await db.query(`INSERT INTO supplier_change_requests (supplier_id, kind, status, requested, previous, changed, requested_by, decided_at, reason) VALUES ($1, 'bank', 'approved', $2, NULL, '{bank}', $3, now(), 'First payout account')`,
      [supplierId, JSON.stringify(value), userId ? String(userId) : null]);
    return getForSupplier(supplierId);
  }
  if (same(current, value)) {      // back to the account in use: the waiting change is dropped
    await db.query("UPDATE supplier_change_requests SET status = 'cancelled', decided_at = now(), updated_at = now(), reason = 'Back to the account in use' WHERE supplier_id = $1 AND kind = 'bank' AND status = 'pending'", [supplierId]);
    return getForSupplier(supplierId);
  }
  const prev = { bankName: current.bankName, accountNumber: current.accountNumber, accountHolderName: current.accountHolderName };
  const { rows: up } = await db.query(
    `INSERT INTO supplier_change_requests (supplier_id, kind, requested, previous, changed, requested_by) VALUES ($1, 'bank', $2, $3, '{bank}', $4)
     ON CONFLICT (supplier_id, kind) WHERE status = 'pending' DO UPDATE SET requested = $2, previous = $3, requested_by = $4, updated_at = now(), created_at = now()
     RETURNING id`, [supplierId, JSON.stringify(value), JSON.stringify(prev), userId ? String(userId) : null]);
  // every new account asked for: the supplier is emailed (safety), the admins are told
  notify.tellSupplier(supplierId, 'bank_requested', { newBank: value.bankName, newAcct: masked(value.accountNumber), oldAcct: `${current.bankName} ${masked(current.accountNumber)}` });
  const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
  const name = s[0] ? s[0].name : 'A supplier';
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
      if (current) await client.query('UPDATE supplier_change_requests SET previous = $2 WHERE id = $1', [requestId, JSON.stringify({ bankName: current.bankName, accountNumber: current.accountNumber, accountHolderName: current.accountHolderName })]);
      await client.query(`INSERT INTO supplier_payout_methods (supplier_id, bank_name, account_number, account_holder_name, updated_at) VALUES ($1, $2, $3, $4, now())
        ON CONFLICT (supplier_id) DO UPDATE SET bank_name = $2, account_number = $3, account_holder_name = $4, updated_at = now()`, [r.supplier_id, r.requested.bankName, r.requested.accountNumber, r.requested.accountHolderName]);
    }
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  const data = { newBank: r.requested.bankName, newAcct: masked(r.requested.accountNumber), oldAcct: current ? `${current.bankName} ${masked(current.accountNumber)}` : '', reason: why };
  notify.tellSupplier(r.supplier_id, approve ? 'bank_approved' : 'bank_rejected', data);
  return { supplierId: r.supplier_id, status: approve ? 'approved' : 'rejected', bankName: r.requested.bankName, accountLast4: last4(r.requested.accountNumber) };
}

// For the admin (the supplier's page): the account in use, the waiting change (in full: the admin checks it with the supplier) and the history
function historyDto(r, full = false) {
  const acct = (x) => (x ? { bankName: x.bankName, accountHolderName: x.accountHolderName, accountLast4: last4(x.accountNumber), ...(full ? { accountNumber: x.accountNumber } : {}) } : null);
  return { id: Number(r.id), kind: 'bank', status: r.status, requested: acct(r.requested), previous: acct(r.previous), createdAt: r.created_at, updatedAt: r.updated_at,
    decidedAt: r.decided_at, decidedBy: r.decided_by_email || (r.decided_by ? null : (r.status === 'approved' ? 'automatic (first account)' : null)), reason: r.reason || null };
}
async function adminView(supplierId) {
  const { rows } = await db.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [supplierId]);
  const { rows: hist } = await db.query("SELECT * FROM supplier_change_requests WHERE supplier_id = $1 AND kind = 'bank' ORDER BY created_at DESC LIMIT 100", [supplierId]);
  const cur = rows[0];
  return {
    current: cur ? { bankName: cur.bank_name, accountHolderName: cur.account_holder_name, accountLast4: last4(cur.account_number), updatedAt: cur.updated_at } : null,
    requests: hist.map((r) => historyDto(r, r.status === 'pending')),
  };
}

module.exports = { BankError, validate, getForSupplier, requestChange, cancelForSupplier, decide, adminView, last4, masked, historyDto };
