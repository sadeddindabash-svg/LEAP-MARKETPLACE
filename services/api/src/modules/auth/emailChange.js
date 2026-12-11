// patch-supplier-no-two-step: a supplier changes its own sign-in email (supplier portal: Settings > Account & sign-in > Change email).
//   POST /auth/me/email/code     { newEmail, currentPassword, lang? } -> a 6-digit code is emailed to the NEW address (valid 15 minutes)
//   POST /auth/me/email/resend   {}                                   -> a new code to the same new address (at most one a minute)
//   POST /auth/me/email/confirm  { code }                             -> the email changes; a fresh sign-in comes back in `token`;
//                                                                       the OLD address gets a notice ("if this wasn't you, contact us")
// The code proves the new address is right and really theirs, the password proves it is them. Only the code's hash is kept.
// The company's contact email changes with it when it was the same address (orders, payouts and notices go there).
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../../../db/pool');
const { normalizeEmail } = require('./emailAddress');
const { signToken, requireAuth, requireRole } = require('./middleware');
const { logSecurityEvent } = require('../security/log');
const { sendTransactionalEmail } = require('../email/client');
const { emailChangeCodeEmail, emailChangedNoticeEmail, supplierEmailLang, SUPPLIER_LANGS } = require('../email/supplierEmails');

const CODE_MINUTES = 15;
const MAX_TRIES = 5;
const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');
const isValidEmail = (email) => typeof email === 'string' && email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
/** "sa…@gzautoparts.cn": enough for the owner to recognise, not the whole address */
const masked = (email) => { const [name, host] = String(email).split('@'); return `${name.slice(0, 2)}…@${host || ''}`; };

const router = express.Router();
const supplierOnly = [requireAuth, requireRole('supplier')];

async function supplierLang(userId, wanted) {
  if (SUPPLIER_LANGS.includes(wanted)) return wanted;
  const { rows } = await db.query('SELECT s.portal_language, s.country FROM users u JOIN suppliers s ON s.id = u.supplier_id WHERE u.id = $1', [userId]);
  return supplierEmailLang(rows[0] || null);
}

async function sendCode(userId, newEmail, lang) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await db.query(
    `INSERT INTO email_change_codes (user_id, new_email, code_hash, expires_at, attempts, sent_at, lang) VALUES ($1, $2, $3, now() + make_interval(mins => $4), 0, now(), $5)
     ON CONFLICT (user_id) DO UPDATE SET new_email = EXCLUDED.new_email, code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now(), lang = EXCLUDED.lang`,
    [userId, newEmail, hashCode(code), CODE_MINUTES, lang]);
  const mail = emailChangeCodeEmail({ lang, code, minutes: CODE_MINUTES });
  await sendTransactionalEmail({ to: newEmail, subject: mail.subject, html: mail.html, text: mail.text, fallbackLogLabel: 'email-change-code' });
}

const taken = async (email, userId) => (await db.query('SELECT 1 FROM users WHERE lower(email) = $1 AND id <> $2', [email, userId])).rows.length > 0;

router.post('/me/email/code', ...supplierOnly, async (req, res, next) => {
  try {
    const { newEmail: submitted, currentPassword, lang: wanted } = req.body || {};
    const newEmail = normalizeEmail(submitted);
    if (!isValidEmail(newEmail)) return res.status(400).json({ error: 'Please enter a valid email.', code: 'email_invalid' });
    if (typeof currentPassword !== 'string' || !currentPassword) return res.status(400).json({ error: 'Please enter your current password.', code: 'password_missing' });
    const { rows } = await db.query('SELECT email, password_hash FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    if (!rows[0].password_hash || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
      logSecurityEvent(req, 'email_change_wrong_password', { userId: req.user.sub, repeatable: true });
      return res.status(401).json({ error: 'The current password is not right.', code: 'password_wrong' });
    }
    if (String(rows[0].email).toLowerCase() === newEmail) return res.status(400).json({ error: 'That is already your email.', code: 'email_same' });
    if (await taken(newEmail, req.user.sub)) return res.status(409).json({ error: 'That email is already used by another account.', code: 'email_taken' });
    const { rows: waiting } = await db.query('SELECT new_email, sent_at FROM email_change_codes WHERE user_id = $1', [req.user.sub]);
    if (waiting[0] && waiting[0].new_email === newEmail && Date.now() - new Date(waiting[0].sent_at).getTime() < 60 * 1000) {
      return res.status(429).json({ error: 'Please wait a minute before asking for a new code.', code: 'code_wait' });
    }
    await sendCode(req.user.sub, newEmail, await supplierLang(req.user.sub, wanted));
    logSecurityEvent(req, 'email_change_code_sent', { userId: req.user.sub, repeatable: true });
    res.json({ sentTo: newEmail, minutes: CODE_MINUTES });
  } catch (err) { next(err); }
});

router.post('/me/email/resend', ...supplierOnly, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT new_email, sent_at, lang FROM email_change_codes WHERE user_id = $1', [req.user.sub]);
    if (!rows[0]) return res.status(400).json({ error: 'Start again: enter the new email.', code: 'no_change_waiting' });
    if (Date.now() - new Date(rows[0].sent_at).getTime() < 60 * 1000) return res.status(429).json({ error: 'Please wait a minute before asking for a new code.', code: 'code_wait' });
    await sendCode(req.user.sub, rows[0].new_email, await supplierLang(req.user.sub, rows[0].lang));
    res.json({ sentTo: rows[0].new_email, minutes: CODE_MINUTES });
  } catch (err) { next(err); }
});

router.post('/me/email/confirm', ...supplierOnly, async (req, res, next) => {
  try {
    const code = String((req.body && req.body.code) || '').replace(/\D/g, '');
    const { rows } = await db.query('SELECT new_email, code_hash, expires_at, attempts, lang FROM email_change_codes WHERE user_id = $1', [req.user.sub]);
    const w = rows[0];
    if (!w) return res.status(400).json({ error: 'Start again: enter the new email.', code: 'no_change_waiting' });
    if (new Date(w.expires_at) < new Date()) return res.status(400).json({ error: 'This code has expired. Ask for a new one.', code: 'code_expired' });
    if (w.attempts >= MAX_TRIES) return res.status(429).json({ error: 'Too many wrong codes. Ask for a new one.', code: 'code_too_many' });
    if (code.length !== 6 || !crypto.timingSafeEqual(Buffer.from(w.code_hash), Buffer.from(hashCode(code)))) {
      await db.query('UPDATE email_change_codes SET attempts = attempts + 1 WHERE user_id = $1', [req.user.sub]);
      return res.status(400).json({ error: 'This code is not right.', code: 'code_wrong', triesLeft: Math.max(0, MAX_TRIES - w.attempts - 1) });
    }
    if (await taken(w.new_email, req.user.sub)) return res.status(409).json({ error: 'That email is already used by another account.', code: 'email_taken' });
    const { rows: before } = await db.query('SELECT email FROM users WHERE id = $1', [req.user.sub]);
    const oldEmail = before[0] ? before[0].email : null;
    await db.query('UPDATE users SET email = $1, email_verified_at = now() WHERE id = $2', [w.new_email, req.user.sub]);
    await db.query(`UPDATE suppliers SET contact_email = $1 WHERE id = (SELECT supplier_id FROM users WHERE id = $2)
                      AND (contact_email IS NULL OR lower(contact_email) = lower($3))`, [w.new_email, req.user.sub, oldEmail || '']);
    await db.query('DELETE FROM email_change_codes WHERE user_id = $1', [req.user.sub]);
    logSecurityEvent(req, 'email_changed', { userId: req.user.sub, repeatable: true });
    if (oldEmail) {
      try {
        const mail = emailChangedNoticeEmail({ lang: w.lang, newEmail: masked(w.new_email) });
        await sendTransactionalEmail({ to: oldEmail, subject: mail.subject, html: mail.html, text: mail.text, fallbackLogLabel: 'email-changed-notice' });
      } catch (err) { console.error('[email-change] the notice to the old address failed (the change is kept):', err.message); }
    }
    const { rows: fresh } = await db.query('SELECT id, email, name, role, supplier_id, hub_id FROM users WHERE id = $1', [req.user.sub]);
    res.json({ email: w.new_email, token: signToken(fresh[0]) });
  } catch (err) { next(err); }
});

module.exports = router;
