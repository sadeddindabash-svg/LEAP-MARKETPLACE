// patch-two-step-help: backup codes, "Lost my phone" requests and the admin reset of two-step sign-in (mockup "Two-step sign-in for China").
const crypto = require('crypto');
const db = require('../../../db/pool');

const BACKUP_COUNT = 8;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';      // no 0/O, 1/I: easy to copy by hand (32 letters: no bias with a byte % 32)
const BUSINESS_ROLES = ['admin', 'supplier', 'hub_staff'];
const REASONS = ['lost', 'new_phone', 'app_deleted'];

const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCode = (c) => crypto.createHash('sha256').update(`leap-2fa-backup:${normalizeCode(c)}`).digest('hex');
function newCode() {
  const b = crypto.randomBytes(8);
  let s = '';
  for (let i = 0; i < 8; i += 1) s += ALPHABET[b[i] % ALPHABET.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
/** A backup code typed at sign-in: 8 letters/digits (the app code is 6 digits). */
const looksLikeBackupCode = (c) => normalizeCode(c).length === 8;

/** 8 new codes for this person; the old ones stop working. Only their hashes are kept: the codes are shown once. */
async function makeBackupCodes(userId, client = db) {
  const codes = Array.from({ length: BACKUP_COUNT }, newCode);
  await client.query('DELETE FROM two_factor_backup_codes WHERE user_id = $1', [userId]);
  for (const c of codes) await client.query('INSERT INTO two_factor_backup_codes (user_id, code_hash) VALUES ($1, $2)', [userId, hashCode(c)]);
  return codes;
}
/** True when the code was one of this person's unused codes (it is used up now: one claim, safe if sent twice). */
async function useBackupCode(userId, code, client = db) {
  if (!looksLikeBackupCode(code)) return false;
  const { rows } = await client.query(
    'UPDATE two_factor_backup_codes SET used_at = now() WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING id',
    [userId, hashCode(code)]
  );
  return rows.length > 0;
}
async function backupCodesLeft(userId, client = db) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM two_factor_backup_codes WHERE user_id = $1 AND used_at IS NULL', [userId]);
  return rows[0] ? Number(rows[0].n) : 0;
}

/** Two-step sign-in off, the backup codes gone, every sign-in ended. The person sets it up again at the next sign-in (required for business accounts). */
async function resetTwoStep(userId, client = db) {
  await client.query('UPDATE users SET two_factor_secret = NULL, two_factor_pending_secret = NULL, two_factor_enabled = false WHERE id = $1', [userId]);
  await client.query('DELETE FROM two_factor_backup_codes WHERE user_id = $1', [userId]);
  await require('../auth/middleware').endSessions(userId, client);
}

/** "Lost my phone": one waiting request per person (asking again updates it). */
async function askForReset(userId, { reason, contact, ip, userAgent }, client = db) {
  const r = REASONS.includes(reason) ? reason : 'lost';
  const c = contact ? String(contact).trim().slice(0, 120) : null;
  const { rows: open } = await client.query("SELECT id FROM two_factor_help_requests WHERE user_id = $1 AND status = 'waiting'", [userId]);
  if (open[0]) {
    await client.query('UPDATE two_factor_help_requests SET reason = $2, contact = $3, ip = $4, user_agent = $5, created_at = now() WHERE id = $1',
      [open[0].id, r, c, ip || null, userAgent || null]);
    return { id: open[0].id, again: true };
  }
  const { rows } = await client.query(
    'INSERT INTO two_factor_help_requests (user_id, reason, contact, ip, user_agent) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [userId, r, c, ip || null, userAgent || null]
  );
  return { id: rows[0].id, again: false };
}

const digitsOf = (v) => String(v || '').replace(/\D/g, '');
/** The contact given is a phone number that is not the one on the account: the admin should not call it. */
function contactDiffers(contact, phoneOnFile) {
  const a = digitsOf(contact); const b = digitsOf(phoneOnFile);
  if (a.length < 7 || !b) return false;
  return !(a.endsWith(b.slice(-8)) || b.endsWith(a.slice(-8)));
}

/** The person, as the admin sees them: name, email, role, company or hub, the phone already on the account, two-step on/off, codes left. */
const ACCOUNT_SELECT = `
  SELECT u.id, u.name, u.email, u.role, u.two_factor_enabled, u.disabled_at,
         s.name AS supplier_name, s.contact_phone AS supplier_phone, h.name AS hub_name,
         (SELECT COUNT(*)::int FROM two_factor_backup_codes b WHERE b.user_id = u.id AND b.used_at IS NULL) AS backup_left
  FROM users u
  LEFT JOIN suppliers s ON s.id = u.supplier_id
  LEFT JOIN hubs h ON h.id = u.hub_id`;
function toAccount(r) {
  return {
    id: r.id, name: r.name || null, email: r.email, role: r.role, twoFactorEnabled: Boolean(r.two_factor_enabled), isDisabled: Boolean(r.disabled_at),
    company: r.supplier_name || r.hub_name || (r.role === 'admin' ? 'Leap admin' : null), phoneOnFile: r.supplier_phone || null, backupLeft: Number(r.backup_left || 0),
  };
}

module.exports = {
  BACKUP_COUNT, BUSINESS_ROLES, REASONS, normalizeCode, looksLikeBackupCode, makeBackupCodes, useBackupCode, backupCodesLeft, resetTwoStep, askForReset,
  contactDiffers, ACCOUNT_SELECT, toAccount,
};
