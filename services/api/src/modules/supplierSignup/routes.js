const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../../db/pool');
const { normalizeEmail } = require('../auth/emailAddress');
const { sendTransactionalEmail } = require('../email/client');
const { logSecurityEvent } = require('../security/log');
const { signupCodeEmail } = require('../email/supplierEmails');      // patch-supplier-emails: the code email in the supplier's language
const { openCountries, isCountryOpen, setOpenCountries, isKnownCountry } = require('../shared/supplierSignupOpen');      // patch-supplier-countries
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { currencyForCountry } = require('../shared/supplierCurrency');
const LANGS = ['zh', 'en', 'tr', 'ar'];
const langOf = (v) => (LANGS.includes(v) ? v : 'en');

/**
 * Supplier self sign-up (patch-supplier-signup, migration 160). Mounted at /supplier-signup.
 *   POST /         { companyName, country, contactName, email, phone?, password, agree, lang? } -> account made, a 6-digit code emailed
 *   POST /verify   { email, code }  -> email confirmed; the supplier then signs in as usual (and sets up two-step sign-in)
 *   POST /resend   { email }        -> a new code (at most one a minute)
 *   GET  /open                      -> { countries: [...] } the countries that can sign up now (patch-supplier-countries)
 *   POST /         { waitlist: true, companyName, country, email, lang } -> someone from a country not open yet joins the waiting list
 *   Admin (Suppliers > Sign-up countries): GET /admin/countries, PUT /admin/countries { countries: [...] } (newly opened countries'
 *   waiting lists are emailed), GET /admin/waitlist?country=, DELETE /admin/waitlist/:id
 * A new supplier is 'pending': it can fill in its details and prepare products, but no product can go live before Leap approves it
 * (catalog moderation refuses it, see catalog/routes.js). Sign-ups are limited per address (middleware/rateLimit.js).
 * Until the email is confirmed the account cannot sign in; signing up again with the same unconfirmed email replaces it.
 */
const router = express.Router();
const AGREEMENT_VERSION = '2027-01';      // patch-agreement-2027-01: fake parts, prices and stock, holidays, changes (2026-12: prices include local shipping fees)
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
  if (!isKnownCountry(item.country)) throw new SignupError('Please choose the country.', 'country_required');
  const currency = currencyForCountry(item.country);
  if (await isCountryOpen(item.country)) throw new SignupError('Sign-ups from this country are open: please create your account.', 'signups_open');
  await db.query(
    `INSERT INTO supplier_signup_waitlist (company_name, email, country, currency_code, lang) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (lower(email), country) DO UPDATE SET company_name = EXCLUDED.company_name, currency_code = EXCLUDED.currency_code, lang = EXCLUDED.lang, notified_at = NULL`,
    [item.companyName, item.email, item.country, currency, item.lang]);
  return item;
}

router.get('/open', async (req, res, next) => {
  try { res.set('Cache-Control', 'no-store'); return res.json({ countries: await openCountries() }); } catch (err) { return next(err); }
});

// ---- admin: Suppliers > Sign-up countries (patch-supplier-countries)
const adminOnly = [requireAuth, requireRole('admin'), requirePageAccess('suppliers')];
router.get('/admin/countries', ...adminOnly, async (req, res, next) => {
  try {
    const { COUNTRIES, REGIONS } = require('../supplierCountries/list');
    const open = new Set(await openCountries());
    const { rows: w } = await db.query('SELECT country, COUNT(*)::int AS n FROM supplier_signup_waitlist WHERE notified_at IS NULL GROUP BY country');
    const waiting = Object.fromEntries(w.map((r) => [r.country, r.n]));
    const { rows: s } = await db.query('SELECT country, COUNT(*)::int AS n FROM suppliers WHERE country IS NOT NULL GROUP BY country');
    const suppliers = Object.fromEntries(s.map((r) => [r.country, r.n]));
    res.json({
      regions: REGIONS,
      countries: COUNTRIES.map(([code, name, region]) => ({ code, name, region, open: open.has(name), currency: currencyForCountry(name), waiting: waiting[name] || 0, suppliers: suppliers[name] || 0 })),
    });
  } catch (err) { next(err); }
});
router.put('/admin/countries', ...adminOnly, async (req, res, next) => {
  try {
    const list = (req.body || {}).countries;
    if (!Array.isArray(list) || list.length > 400) return res.status(400).json({ error: 'countries must be a list' });
    const by = (req.user && (req.user.email || req.user.sub)) || null;
    const { opened, closed } = await setOpenCountries(list, by);
    let toTell = [];
    if (opened.length) {
      const { rows } = await db.query('UPDATE supplier_signup_waitlist SET notified_at = now() WHERE country = ANY($1) AND notified_at IS NULL RETURNING email, lang', [opened]);
      toTell = rows;
    }
    if (opened.length || closed.length) await logAdminAction(req, 'supplier_signup_countries', 'platform_setting', 'supplier_signup_countries', { opened, closed, emailed: toTell.length });
    res.json({ opened, closed, emailed: toTell.length, countries: await openCountries() });
    if (toTell.length) {      // after answering: one failed email does not stop the others
      const { signupsOpenEmail } = require('../email/supplierEmails');
      for (const p of toTell) {
        try { const mail = signupsOpenEmail({ lang: p.lang }); await sendTransactionalEmail({ to: p.email, subject: mail.subject, html: mail.html, text: mail.text, fallbackLogLabel: 'supplier-waitlist-open' }); }
        catch (err) { console.error('[supplier waitlist] email failed (non-fatal):', err.message); }
      }
    }
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});
router.get('/admin/waitlist', ...adminOnly, async (req, res, next) => {
  try {
    const country = String(req.query.country || '');
    const { rows } = await db.query(
      `SELECT id, company_name, email, country, currency_code, lang, created_at, notified_at FROM supplier_signup_waitlist
       WHERE ($1 = '' OR country = $1) ORDER BY notified_at IS NOT NULL, created_at DESC LIMIT 500`, [country]);
    res.json({ items: rows.map((r) => ({ id: Number(r.id), companyName: r.company_name, email: r.email, country: r.country, currencyCode: r.currency_code, lang: r.lang, createdAt: r.created_at, notifiedAt: r.notified_at })) });
  } catch (err) { next(err); }
});
router.delete('/admin/waitlist/:id', ...adminOnly, async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM supplier_signup_waitlist WHERE id = $1 RETURNING id', [Number(req.params.id) || 0]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    await logAdminAction(req, 'supplier_waitlist_removed', 'supplier_signup_waitlist', String(req.params.id), {});
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    if (req.body && req.body.waitlist === true) {      // patch-supplier-emails: the waiting list (same address limit as a sign-up)
      const item = await joinWaitlist(req.body);
      logSecurityEvent(req, 'supplier_waitlist', { email: item.email, repeatable: true });
      return res.status(201).json({ ok: true, waitlisted: true });
    }
    const form = readForm(req.body);
    if (!(await isCountryOpen(form.country))) throw new SignupError('Leap is not accepting suppliers from this country yet.', 'signups_paused', 403);      // patch-supplier-countries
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
