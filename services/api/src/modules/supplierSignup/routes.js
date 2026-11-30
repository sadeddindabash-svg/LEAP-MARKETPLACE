const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../../db/pool');
const { normalizeEmail } = require('../auth/emailAddress');
const { sendTransactionalEmail } = require('../email/client');
const { logSecurityEvent } = require('../security/log');
const { signupCodeEmail } = require('../email/supplierEmails');      // patch-supplier-emails: the code email in the supplier's language
const { pausedCurrencies, isCountryPaused, COUNTRY_CURRENCY } = require('../shared/supplierSignupOpen');
const { currencyForCountry } = require('../shared/supplierCurrency');
const LANGS = ['zh', 'en', 'tr', 'ar'];
const langOf = (v) => (LANGS.includes(v) ? v : 'en');

/**
 * Supplier self sign-up (patch-supplier-signup, migration 160). Mounted at /supplier-signup.
 *   POST /         { companyName, country, contactName, email, phone?, password, agree, lang? } -> account made, a 6-digit code emailed
 *   POST /verify   { email, code }  -> email confirmed; the supplier then signs in as usual (and sets up two-step sign-in)
 *   POST /resend   { email }        -> a new code (at most one a minute)
 *   GET  /open                      -> { paused: ['TRY'], countryCurrency } which countries cannot sign up yet (patch-supplier-emails)
 *   POST /         { waitlist: true, companyName, country, email, lang } -> a paused country's supplier joins the waiting list
 * A new supplier is 'pending': it can fill in its details and prepare products, but no product can go live before Leap approves it
 * (catalog moderation refuses it, see catalog/routes.js). Sign-ups are limited per address (middleware/rateLimit.js).
 * Until the email is confirmed the account cannot sign in; signing up again with the same unconfirmed email replaces it.
 */
const router = express.Router();
const AGREEMENT_VERSION = '2026-12';      // patch-agreement-shipping: prices include local shipping fees
const CODE_MINUTES = 30;
const MAX_TRIES = 5;

class SignupError extends Error { constructor(message, code, status = 400) { super(message); this.code = code; this.status = status; } }
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');

function readForm(body) {
  const b = body || {};
  const form = {
    companyName: clean(b.companyName, 120), country: clean(b.country, 60), contactName: clean(b.contactName, 80),
    email: normalizeEmail(b.email), phone: clean(b.phone, 40), password: typeof b.password === 'string' ? b.password : '', agree: b.agree === true,
    lang: langOf(b.lang),      // patch-supplier-emails: zh / en / tr / ar
  };
  if (form.companyName.length < 2) throw new SignupError('Please enter the company name.', 'company_name_required');
  if (!form.country) throw new SignupError('Please choose the country.', 'country_required');
  if (form.contactName.length < 2) throw new SignupError('Please enter a contact name.', 'contact_name_required');
  if (!form.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) throw new SignupError('Please enter a valid email address.', 'email_invalid');
  if (form.password.length < 12 || form.password.length > 200) throw new SignupError('The password needs at least 12 characters.', 'password_too_short');
  if (!form.agree) throw new SignupError('Please accept the Supplier Agreement.', 'agreement_required');
  return form;
}

async function sendCode(user, email, lang) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await db.query(
    `INSERT INTO email_codes (user_id, code_hash, expires_at, attempts, sent_at, lang) VALUES ($1, $2, now() + make_interval(mins => $3), 0, now(), $4)
     ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now(), lang = EXCLUDED.lang`,
    [user, hashCode(code), CODE_MINUTES, lang]);
  const mail = signupCodeEmail({ lang: langOf(lang), code, minutes: CODE_MINUTES });
  await sendTransactionalEmail({ to: email, subject: mail.subject, html: mail.html, text: mail.text, fallbackLogLabel: 'supplier-signup-code' });
}

// patch-supplier-emails: a supplier from a country whose currency is paused leaves their email; the same answer whatever happens next.
async function joinWaitlist(body) {
  const b = body || {};
  const item = { companyName: clean(b.companyName, 120), country: clean(b.country, 60), email: normalizeEmail(b.email), lang: langOf(b.lang) };
  if (item.companyName.length < 2) throw new SignupError('Please enter the company name.', 'company_name_required');
  if (!item.country) throw new SignupError('Please choose the country.', 'country_required');
  if (!item.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item.email)) throw new SignupError('Please enter a valid email address.', 'email_invalid');
  const currency = currencyForCountry(item.country);
  if (!(await pausedCurrencies()).includes(currency)) throw new SignupError('Sign-ups from this country are open: please create your account.', 'signups_open');
  await db.query(
    `INSERT INTO supplier_signup_waitlist (company_name, email, country, currency_code, lang) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (lower(email), currency_code) DO UPDATE SET company_name = EXCLUDED.company_name, country = EXCLUDED.country, lang = EXCLUDED.lang, notified_at = NULL`,
    [item.companyName, item.email, item.country, currency, item.lang]);
  return item;
}

router.get('/open', async (req, res, next) => {
  try { return res.json({ paused: await pausedCurrencies(), countryCurrency: COUNTRY_CURRENCY }); } catch (err) { return next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    if (req.body && req.body.waitlist === true) {      // patch-supplier-emails: the waiting list (same address limit as a sign-up)
      const item = await joinWaitlist(req.body);
      logSecurityEvent(req, 'supplier_waitlist', { email: item.email, repeatable: true });
      return res.status(201).json({ ok: true, waitlisted: true });
    }
    const form = readForm(req.body);
    if (await isCountryPaused(form.country)) throw new SignupError('Leap is not accepting suppliers from this country yet.', 'signups_paused', 403);
    const { rows: [existing] } = await db.query('SELECT id, role, supplier_id, email_verified_at FROM users WHERE lower(email) = $1', [form.email]);
    if (existing && (existing.role !== 'supplier' || existing.email_verified_at)) {
      // Never says which: an address already in use (any kind of account) gets the same answer as a confirmed supplier.
      throw new SignupError('This email is already registered. Sign in, or use "forgot password".', 'email_taken', 409);
    }
    const hash = await bcrypt.hash(form.password, 12);
    const client = await db.getPool().connect();
    let userId;
    try {
      await client.query('BEGIN');
      if (existing) {
        // the same email signed up before but never confirmed it: the new details replace the old ones
        userId = existing.id;
        await client.query(`UPDATE suppliers SET name = $2, country = $3, contact_name = $4, contact_phone = $5, contact_email = $6, agreement_accepted_at = now(), agreement_version = $7, portal_language = $8 WHERE id = $1`,
          [existing.supplier_id, form.companyName, form.country, form.contactName, form.phone || null, form.email, AGREEMENT_VERSION, form.lang]);
        await client.query('UPDATE users SET name = $2, password_hash = $3 WHERE id = $1', [userId, form.contactName, hash]);
      } else {
        const supplierId = `sup_${crypto.randomBytes(8).toString('hex')}`;
        userId = `u_${crypto.randomBytes(12).toString('hex')}`;
        await client.query(
          `INSERT INTO suppliers (id, name, country, contact_email, contact_name, contact_phone, verification_status, signup_source, agreement_accepted_at, agreement_version, portal_language)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending', 'self', now(), $7, $8)`,
          [supplierId, form.companyName, form.country, form.email, form.contactName, form.phone || null, AGREEMENT_VERSION, form.lang]);      // patch-supplier-emails: the language they signed up in
        await client.query(`INSERT INTO users (id, email, name, role, supplier_id, password_hash) VALUES ($1, $2, $3, 'supplier', $4, $5)`,
          [userId, form.email, form.contactName, supplierId, hash]);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      if (err.code === '23505') throw new SignupError('This email is already registered. Sign in, or use "forgot password".', 'email_taken', 409);
      throw err;
    } finally {
      client.release();
    }
    await sendCode(userId, form.email, form.lang);
    logSecurityEvent(req, 'supplier_signup', { userId, email: form.email, repeatable: true });
    return res.status(201).json({ ok: true, email: form.email, codeMinutes: CODE_MINUTES });
  } catch (err) {
    if (err instanceof SignupError) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

async function unconfirmedSupplier(email) {
  const { rows: [u] } = await db.query(
    `SELECT u.id, u.email, c.lang, u.email_verified_at, c.code_hash, c.expires_at, c.attempts, c.sent_at FROM users u LEFT JOIN email_codes c ON c.user_id = u.id
     WHERE lower(u.email) = $1 AND u.role = 'supplier'`, [normalizeEmail(email)]);
  return u || null;
}

router.post('/verify', async (req, res, next) => {
  try {
    const u = await unconfirmedSupplier(req.body?.email);
    const code = String(req.body?.code || '').replace(/\D/g, '');
    if (u && u.email_verified_at) return res.json({ ok: true, already: true });
    if (!u || !u.code_hash) return res.status(400).json({ error: 'This code is not right. Ask for a new one.', code: 'code_wrong' });
    if (new Date(u.expires_at) < new Date()) return res.status(400).json({ error: 'This code has expired. Ask for a new one.', code: 'code_expired' });
    if (u.attempts >= MAX_TRIES) return res.status(429).json({ error: 'Too many wrong codes. Ask for a new one.', code: 'code_too_many' });
    const want = Buffer.from(u.code_hash); const got = Buffer.from(hashCode(code));
    if (code.length !== 6 || !crypto.timingSafeEqual(want, got)) {
      await db.query('UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = $1', [u.id]);
      return res.status(400).json({ error: 'This code is not right.', code: 'code_wrong', triesLeft: Math.max(0, MAX_TRIES - u.attempts - 1) });
    }
    await db.query('UPDATE users SET email_verified_at = now() WHERE id = $1', [u.id]);
    await db.query('DELETE FROM email_codes WHERE user_id = $1', [u.id]);
    logSecurityEvent(req, 'supplier_email_confirmed', { userId: u.id, email: u.email, repeatable: true });
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

router.post('/resend', async (req, res, next) => {
  try {
    const u = await unconfirmedSupplier(req.body?.email);
    // The same answer whether or not the address exists (it never tells who has an account).
    if (u && !u.email_verified_at) {
      if (u.sent_at && Date.now() - new Date(u.sent_at).getTime() < 60 * 1000) return res.status(429).json({ error: 'Please wait a minute before asking for a new code.', code: 'code_wait' });
      await sendCode(u.id, u.email, langOf(u.lang));
    }
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

module.exports = { router, AGREEMENT_VERSION, esc };
