const express = require('express');
const { MAX_ANNOUNCEMENTS, validateAnnouncements, parseStored } = require('./announcements');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requireAnyPageAccess } = require('../auth/middleware');      // patch-security-fixes-2
const { logAdminAction } = require('../audit/helpers');

/**
 * Real, generic admin-configurable platform settings (migration 024).
 * The return window is the first real use of this — deliberately built
 * as a genuine key-value store rather than a one-off dedicated column,
 * so future simple admin-configurable values don't each need their own
 * migration and endpoint pair.
 */
const router = express.Router();

// The four pictures beside Parts / Brands / Models / Countries on the home page (see homePictures.js).
router.use('/home-pictures', require('./homePictures'));

// The editable texts of the home page: top bar message, headline and sub-headline, with font and size (see homeText.js).
router.use('/home-text', require('./homeText'));
router.use('/home-banner', require('./homeBanner'));      // the home page banner: slides, English and Arabic photos, seconds, links, and the headline-or-banner switch
router.use('/free-shipping', require('./freeShipping'));      // the free-shipping limit and the shipping fee below it (read by everyone, changed by an admin)

// The storefront footer: texts, social media icons and the six pages (see footer.js).
router.use('/footer', require('./footer'));

const MIN_RETURN_WINDOW_DAYS = 3;
const MAX_RETURN_WINDOW_DAYS = 7;

router.get('/return-window', requireAuth, requireRole('admin'), requireAnyPageAccess('settings', 'returns', 'orders'), async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT value FROM platform_settings WHERE key = 'return_window_days'");
    res.json({ returnWindowDays: Number(rows[0]?.value ?? 7) });
  } catch (err) {
    next(err);
  }
});

// CONFIRMED constraint: a real return window between 3 and 7 days,
// admin-configurable within that real range — not an arbitrary number,
// and not unlimited (both real, deliberate decisions).
router.patch('/return-window', requireAuth, requireRole('admin'), requireAnyPageAccess('settings', 'returns'), async (req, res, next) => {
  try {
    const { returnWindowDays } = req.body || {};
    const value = Number(returnWindowDays);
    if (!Number.isInteger(value) || value < MIN_RETURN_WINDOW_DAYS || value > MAX_RETURN_WINDOW_DAYS) {
      return res.status(400).json({ error: `returnWindowDays must be a whole number between ${MIN_RETURN_WINDOW_DAYS} and ${MAX_RETURN_WINDOW_DAYS}` });
    }
    await db.query(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES ('return_window_days', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
      [String(value)]
    );
    await logAdminAction(req, 'return_window_changed', 'platform_setting', 'return_window_days', { returnWindowDays: value });
    res.json({ returnWindowDays: value });
  } catch (err) {
    next(err);
  }
});

// patch-receipt-footer-api: the note printed at the bottom of every receipt PDF, in English and Arabic (keys receipt_footer_note_en / _ar,
// read by GET /order/:id/receipt). Empty = no note in that language. Admin only.
const RECEIPT_FOOTER_MAX = 500;
router.get('/receipt-footer', requireAuth, requireRole('admin'), requireAnyPageAccess('settings', 'orders'), async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT key, value FROM platform_settings WHERE key IN ('receipt_footer_note_en', 'receipt_footer_note_ar')");
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    res.json({ footerNoteEn: byKey.receipt_footer_note_en || '', footerNoteAr: byKey.receipt_footer_note_ar || '' });
  } catch (err) {
    next(err);
  }
});

router.patch('/receipt-footer', requireAuth, requireRole('admin'), requireAnyPageAccess('settings'), async (req, res, next) => {
  try {
    const { footerNoteEn, footerNoteAr } = req.body || {};
    const clean = {};
    for (const [name, v] of [['footerNoteEn', footerNoteEn], ['footerNoteAr', footerNoteAr]]) {
      if (v != null && typeof v !== 'string') return res.status(400).json({ error: `${name} must be text` });
      const t = String(v ?? '').trim();
      if (t.length > RECEIPT_FOOTER_MAX) return res.status(400).json({ error: `${name} can be at most ${RECEIPT_FOOTER_MAX} characters` });
      clean[name] = t;
    }
    for (const [key, value] of [['receipt_footer_note_en', clean.footerNoteEn], ['receipt_footer_note_ar', clean.footerNoteAr]]) {
      await db.query(
        `INSERT INTO platform_settings (key, value, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`,
        [key, value]
      );
    }
    await logAdminAction(req, 'receipt_footer_changed', 'platform_setting', 'receipt_footer', { en: clean.footerNoteEn.length, ar: clean.footerNoteAr.length });
    res.json(clean);
  } catch (err) {
    next(err);
  }
});

// CONFIRMED SCOPE (migration 025): whether a review requires a real
// verified purchase is admin-decided, not hardcoded either way.
router.get('/require-verified-purchase-for-reviews', requireAuth, requireRole('admin'), requireAnyPageAccess('settings', 'reviews'), async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT value FROM platform_settings WHERE key = 'require_verified_purchase_for_reviews'");
    res.json({ requireVerifiedPurchase: rows[0]?.value === 'true' });
  } catch (err) {
    next(err);
  }
});

router.patch('/require-verified-purchase-for-reviews', requireAuth, requireRole('admin'), requireAnyPageAccess('settings', 'reviews'), async (req, res, next) => {
  try {
    const { requireVerifiedPurchase } = req.body || {};
    if (typeof requireVerifiedPurchase !== 'boolean') {
      return res.status(400).json({ error: 'requireVerifiedPurchase must be true or false' });
    }
    await db.query(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES ('require_verified_purchase_for_reviews', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
      [String(requireVerifiedPurchase)]
    );
    await logAdminAction(req, 'require_verified_purchase_toggled', 'platform_setting', 'require_verified_purchase_for_reviews', { requireVerifiedPurchase });
    res.json({ requireVerifiedPurchase });
  } catch (err) {
    next(err);
  }
});

// The moving announcement line at the top of the website's HOME page (see announcements.js). One JSON value in the same generic platform_settings store as the settings
// above. READING is public (the website shows it to every visitor, like min-app-version); only an admin can CHANGE it, and every change is written to the audit log.
router.get('/announcements', async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT value FROM platform_settings WHERE key = 'storefront_announcements'");
    res.json({ announcements: rows.length ? parseStored(rows[0].value) : [], max: MAX_ANNOUNCEMENTS });
  } catch (err) {
    next(err);
  }
});

router.patch('/announcements', requireAuth, requireRole('admin'), requireAnyPageAccess('settings'), async (req, res, next) => {
  try {
    const checked = validateAnnouncements((req.body || {}).announcements);
    if (!checked.ok) return res.status(400).json({ error: checked.error });
    await db.query(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES ('storefront_announcements', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
      [JSON.stringify(checked.value)]
    );
    await logAdminAction(req, 'announcements_changed', 'platform_setting', 'storefront_announcements', { count: checked.value.length, announcements: checked.value });
    res.json({ announcements: checked.value, max: MAX_ANNOUNCEMENTS });
  } catch (err) {
    next(err);
  }
});

// patch-email-test-route: POST /platform-settings/test-email (Settings > Email test). The admin page already called it, but it was never built
// ("No route for POST /platform-settings/test-email"). It sends one email, in the same design as every other email, to the signed-in admin's
// own address and answers { recipientEmail }. A failure says what went wrong (the mail server's own words, never a password); once every
// 30 seconds per admin, so it cannot be used to flood a mailbox.
const lastTestEmailAt = new Map();
router.post('/test-email', requireAuth, requireRole('admin'), requireAnyPageAccess('settings'), async (req, res, next) => {
  try {
    const { isEmailConfigured, sendEmail } = require('../email/client');
    const { shell, section, escapeHtml } = require('../email/templates');
    if (!isEmailConfigured()) {
      return res.status(503).json({ error: 'Email is not set up on the server: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM_EMAIL must all be in the API settings.' });
    }
    const userId = req.user?.sub;
    const { rows } = await db.query('SELECT email, name FROM users WHERE id = $1', [userId]);
    const to = rows[0]?.email;
    if (!to) return res.status(400).json({ error: 'Your admin account has no email address.' });
    const last = lastTestEmailAt.get(String(userId)) || 0;
    if (Date.now() - last < 30 * 1000) return res.status(429).json({ error: 'A test email was just sent. Wait 30 seconds, then try again.' });
    lastTestEmailAt.set(String(userId), Date.now());
    const when = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const html = shell(section({
      heading: 'Test email: sending works',
      bodyHtml: `Hi${rows[0].name ? ` ${escapeHtml(rows[0].name)}` : ''},<br><br>This test email was sent from Leap's admin (Settings &rarr; Email test) at ${when} UTC.<br><br>`
        + `If you can read it, the server can send email: buyers and suppliers receive their emails the same way.`,
    }));
    const text = `Test email: sending works\n\nThis test email was sent from Leap's admin (Settings > Email test) at ${when} UTC. If you can read it, the server can send email.`;
    try {
      await sendEmail({ to, subject: 'Leap test email', html, text });
    } catch (err) {
      lastTestEmailAt.delete(String(userId));
      const reason = String(err && (err.response || err.message) || 'unknown error').replace(/\s+/g, ' ').slice(0, 200);
      console.error('[test-email] sending failed:', err && err.code, reason);
      return res.status(502).json({ error: `The mail server did not accept the email${err && err.code ? ` (${err.code})` : ''}: ${reason}` });
    }
    await logAdminAction(req, 'test_email_sent', 'platform_setting', 'email', {});
    res.json({ recipientEmail: to });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
