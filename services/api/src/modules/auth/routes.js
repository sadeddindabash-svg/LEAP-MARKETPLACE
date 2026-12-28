const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { normalizeEmail } = require('./emailAddress');
const { publicBaseUrl } = require('../../config/publicUrl');
const { emailLanguageForAddress, emailSubject } = require('../email/language');
const db = require('../../../db/pool');
const { signToken, requireAuth, endSessions, signTwoFactorTicket, readTwoFactorTicket, countWrongTwoFactorCode } = require('./middleware');      // patch-security-fixes
// patch-security-fixes: a password reset code is kept only as its SHA-256 fingerprint, so a copy of the database cannot be used to reset passwords.
const resetCodeFingerprint = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');
const { recordReferral } = require('../promotions/helpers');
const { logSecurityEvent } = require('../security/log');      // patch-security-baseline
const { mfaRoles } = require('./middleware');
const twoStep = require('../twoStep/service');      // patch-two-step-help: backup codes, "Lost my phone"
const { isEmailConfigured, sendEmail, sendTransactionalEmail } = require('../email/client');
const { passwordResetEmail, welcomeEmail } = require('../email/templates');

/**
 * Auth module — BUY-001–003. Real password hashing (bcrypt, 10 salt
 * rounds) and JWT session tokens. Deliberately uses bcryptjs (pure
 * JavaScript) rather than native bcrypt — avoids requiring a C++ build
 * toolchain on every developer's machine (this project's dev team includes
 * non-technical stakeholders on Windows without build tools set up), at a
 * modest performance cost that's irrelevant at this scale.
 *
 * Guest checkout is unaffected — POST /order still works without any of
 * this, per the product decision in the Charter. This module is for
 * buyers who want an account (either signing up directly, or claiming a
 * guest order via /user/guest-claim, which should be upgraded to set a
 * real password through here in a future pass — currently guest-claim
 * still just creates a passwordless user row).
 */
const router = express.Router();

// Shown on the login screen of every client (hub portal, hub app, ...) when an admin has
// disabled the account -- see migration 089 and the admin "Hub staff" screen.
const DISABLED_ACCOUNT_ERROR = { error: 'This account has been disabled. Contact your administrator.', code: 'account_disabled' };
const SALT_ROUNDS = 10;

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// POST /auth/signup  { email, password, name? }
router.post('/signup', async (req, res, next) => {
  try {
    const { email: submittedEmail, password, name, referralCode } = req.body || {};
    const email = normalizeEmail(submittedEmail); // matched without regard to capital letters (migration 100)
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'A valid email is required' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const existing = await db.query('SELECT id, name, password_hash, legacy_import_at FROM users WHERE lower(email) = $1', [email]);
    if (existing.rows.length > 0) {
      // patch-old-customers: a customer of the old website: the account is already here, waiting for its owner to set a password
      if (existing.rows[0].legacy_import_at && !existing.rows[0].password_hash) { await welcomeBackLink(existing.rows[0], email); return res.status(409).json(WELCOME_BACK); }
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const userId = `u_${crypto.randomBytes(12).toString('hex')}`;      // patch-security-fixes: random, not guessable
    await db.query(
      `INSERT INTO users (id, email, name, role, password_hash) VALUES ($1, $2, $3, 'buyer', $4)`,
      [userId, email, name || null, passwordHash]
    );

    // Real referral capture (migration 020) — an invalid/made-up code
    // or a self-referral attempt is a silent, honest no-op here, not a
    // signup error; see promotions/helpers.js's recordReferral for why.
    await recordReferral(referralCode, userId);

    // Real guest-to-account conversion (migration 029) — any real
    // guest order already placed under this exact email is now linked
    // to the real new account, so real order history isn't lost the
    // moment someone who checked out as a guest actually signs up.
    let linkedOrderCount = 0;
    try {
      const { rows: linkedRows } = await db.query(
        `UPDATE orders SET buyer_id = $1 WHERE lower(guest_email) = $2 AND buyer_id IS NULL RETURNING id`,
        [userId, email]
      );
      linkedOrderCount = linkedRows.length;
    } catch (err) {
      console.error('Guest order linking failed (non-fatal):', err.message);
    }

    const user = { id: userId, email, role: 'buyer' };
    res.status(201).json({ token: signToken(user), user: { id: userId, email, name: name || null, role: 'buyer' }, linkedOrderCount });

    // Real welcome email (new) -- deliberately fire-and-forget, sent
    // AFTER the response, matching the exact real lesson from this
    // same session's own real bug: a real best-effort email must never
    // be able to delay or block the real signup response itself.
    (async () => {
      try {
        const lang = await emailLanguageForAddress(email);
        const { html, text } = welcomeEmail({ recipientName: name || null, lang });
        await sendTransactionalEmail({ to: email, subject: emailSubject('welcome', lang), html, text, fallbackLogLabel: 'welcome' });
      } catch (err) {
        console.error('Welcome email failed (non-fatal):', err.message);
      }
    })();
  } catch (err) {
    next(err);
  }
});

// POST /auth/login  { email, password }
router.post('/login', async (req, res, next) => {
  try {
    const { email: submittedEmail, password } = req.body || {};
    const email = normalizeEmail(submittedEmail);
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const { rows } = await db.query('SELECT id, email, name, role, password_hash, supplier_id, hub_id, is_owner, two_factor_enabled, disabled_at, must_change_password, email_verified_at, legacy_import_at FROM users WHERE lower(email) = $1', [email]);
    // Deliberately identical error for "no such user" and "wrong password"
    // — do not reveal which one it was, that leaks whether an email is registered.
    const genericError = { error: 'Invalid email or password' };

    if (rows.length === 0) { logSecurityEvent(req, 'login_failed', { email, detail: { reason: 'no_account' } }); return res.status(401).json(genericError); }
    const user = rows[0];
    if (!user.password_hash && user.legacy_import_at && !user.disabled_at) { await welcomeBackLink(user, email); return res.status(401).json(WELCOME_BACK); }      // patch-old-customers
    if (!user.password_hash) {
      // A guest-checkout-created user with no password set yet.
      return res.status(401).json({ error: 'This account has no password set yet. Use the account-setup link sent after your order, or sign up.' });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) { logSecurityEvent(req, 'login_failed', { userId: user.id, email, detail: { reason: 'wrong_password' } }); return res.status(401).json(genericError); }

    // A disabled account (migration 089) is refused only AFTER the password has
    // been verified, so this message never reveals whether an email exists to
    // someone who doesn't know the password.
    if (user.disabled_at) return res.status(403).json(DISABLED_ACCOUNT_ERROR);
    // patch-supplier-signup: a supplier that signed up by itself signs in once its email is confirmed (after the password, like above)
    // patch-investors: an investor signs in only while investors are on for their warehouse and their access is active (after the password, like above)
    if (user.role === 'investor') {      // patch-investor-manage: says whether access is paused or ended
      const problem = await require('../investors/service').investorSignInProblem(user.id);
      if (problem) return res.status(403).json(problem);
    }
    if (user.role === 'supplier' && !user.email_verified_at) return res.status(403).json({ error: 'Please confirm your email first: enter the code we sent you.', code: 'email_not_verified', email: user.email });

    // Real two-factor check (migration 051) -- when enabled, the real
    // password check above is only the FIRST real factor. Withholds
    // the real JWT here and returns a real signal telling the client
    // to proceed to POST /auth/login/2fa with a real, current
    // authenticator code as the second real factor, rather than
    // completing the real session on a password alone.
    if (user.two_factor_enabled && user.role !== 'supplier') {      // patch-supplier-no-two-step: suppliers sign in with email and password only
      return res.json({ requiresTwoFactor: true, userId: user.id, twoFactorToken: signTwoFactorTicket(user.id) });      // patch-security-fixes: the ticket proves the password was right
    }

    const accessInfo = await getAdminAccessInfo(user.id, user.role, user.is_owner);
    logSecurityEvent(req, 'login_success', { userId: user.id, email, repeatable: true });
    res.json({
      token: signToken(user),
      user: { id: user.id, email: user.email, name: user.name, role: user.role, supplierId: user.supplier_id, hubId: user.hub_id, mustChangePassword: Boolean(user.must_change_password), ...accessInfo,
        twoFactorSetupRequired: mfaRoles().includes(user.role) },      // patch-security-baseline: the portal opens the two-step setup first
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Real second real factor of login (migration 051) -- completes a
 * real login that POST /auth/login already flagged as
 * requiresTwoFactor. Deliberately re-verifies the real userId is
 * genuinely a real account with 2FA enabled (not just trusting the
 * real value the client sends back) — a real client-supplied userId
 * alone, with no matching real password re-check here, must never be
 * enough on its own to obtain a real session; this endpoint only
 * exists as the completion of a real login that already proved the
 * real password moments earlier.
 */
router.post('/login/2fa', async (req, res, next) => {
  try {
    const { userId, code, twoFactorToken, backupCode } = req.body || {};      // patch-two-step-help: or one of the backup codes
    if (!code && !backupCode) {
      return res.status(400).json({ error: 'userId and code are required' });
    }
    // patch-security-fixes: the code is only accepted with the ticket POST /auth/login gave after the right password (5 minutes, 5 wrong codes).
    const ticket = readTwoFactorTicket(twoFactorToken);
    if (!ticket || (userId && userId !== ticket.userId)) {
      logSecurityEvent(req, '2fa_ticket_invalid', { userId: userId || null });
      return res.status(401).json({ error: 'Your sign-in step expired. Please enter your email and password again.', code: 'two_factor_ticket_invalid' });
    }
    const { rows } = await db.query(
      'SELECT id, email, name, role, supplier_id, hub_id, is_owner, two_factor_enabled, two_factor_secret, disabled_at, must_change_password FROM users WHERE id = $1',
      [ticket.userId]
    );
    if (rows.length === 0 || !rows[0].two_factor_enabled || !rows[0].two_factor_secret) {
      return res.status(401).json({ error: 'Invalid login attempt' });
    }
    const user = rows[0];
    const { verify } = require('otplib');
    // patch-two-step-help: a backup code (8 letters/digits, each works once) instead of the app's 6 digits
    const usingBackup = Boolean(backupCode) || twoStep.looksLikeBackupCode(code);
    const result = usingBackup ? { valid: await twoStep.useBackupCode(user.id, backupCode || code) } : await verify({ secret: user.two_factor_secret, token: String(code).trim() });
    if (!result.valid) {
      logSecurityEvent(req, usingBackup ? '2fa_backup_failed' : '2fa_failed', { userId: ticket.userId, repeatable: true });
      if (countWrongTwoFactorCode(ticket.ticketId) <= 0) {
        return res.status(401).json({ error: 'Too many wrong codes. Please enter your email and password again.', code: 'two_factor_ticket_invalid' });
      }
      return res.status(401).json({ error: 'Incorrect authenticator code. Please try again.' });
    }
    if (user.disabled_at) return res.status(403).json(DISABLED_ACCOUNT_ERROR);
    const accessInfo = await getAdminAccessInfo(user.id, user.role, user.is_owner);
    logSecurityEvent(req, 'login_success', { userId: user.id, email: user.email, detail: { twoFactor: true, backupCode: usingBackup || undefined }, repeatable: true });
    res.json({
      token: signToken(user),
      user: { id: user.id, email: user.email, name: user.name, role: user.role, supplierId: user.supplier_id, hubId: user.hub_id, mustChangePassword: Boolean(user.must_change_password), ...accessInfo },
      ...(usingBackup ? { backupCodesLeft: await twoStep.backupCodesLeft(user.id) } : {}),      // patch-two-step-help
    });
  } catch (err) {
    next(err);
  }
});

// GET /auth/me — returns the currently authenticated user (proves the
// token round-trips correctly end to end).
// Real, per-page admin access (migration 022) -- shared by both
// GET /auth/me and POST /auth/login so a fresh login and a page
// refresh always see the exact same real, current permissions, never
// one being stale relative to the other.
async function getAdminAccessInfo(userId, role, isOwnerFlag) {
  if (role !== 'admin') return { isOwner: null, allowedPages: null };
  if (isOwnerFlag) return { isOwner: true, allowedPages: 'all', access: null };
  const { rows } = await db.query('SELECT page_id FROM admin_page_permissions WHERE user_id = $1', [userId]);
  const { rows: acc } = await db.query('SELECT role, levels, functions FROM admin_access WHERE user_id = $1', [userId]);      // patch-team-access; patch-team-functions: + functions
  return { isOwner: false, allowedPages: rows.map((r) => r.page_id), access: { role: acc[0] ? acc[0].role : 'custom', levels: acc[0] ? acc[0].levels : {}, functions: acc[0] ? acc[0].functions : null } };
}

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT id, email, name, role, supplier_id, hub_id, is_owner, created_at, two_factor_enabled, avatar_url, must_change_password FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const { supplier_id, hub_id, is_owner, two_factor_enabled, avatar_url, must_change_password, ...rest } = rows[0];
    const accessInfo = await getAdminAccessInfo(rows[0].id, rows[0].role, is_owner);
    res.json({ ...rest, supplierId: supplier_id, hubId: hub_id, twoFactorEnabled: two_factor_enabled, avatarUrl: avatar_url, mustChangePassword: Boolean(must_change_password), ...accessInfo,
      twoFactorSetupRequired: !two_factor_enabled && mfaRoles().includes(rest.role) });      // patch-security-baseline
  } catch (err) {
    next(err);
  }
});

// PATCH /auth/me/password { currentPassword, newPassword } -- a logged-in person chooses their own password (migration 099). Needed first of all by
// someone who was given a TEMPORARY one (a new hub staff account, or one an admin reset), but open to everybody. The current password must be
// right, the new one at least 8 characters and different, and it clears the "must change" flag.
router.patch('/me/password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || currentPassword === '') return res.status(400).json({ error: 'currentPassword is required' });
    if (typeof newPassword !== 'string' || newPassword.length < 8) return res.status(400).json({ error: 'newPassword must be at least 8 characters' });
    if (req.user.role === 'supplier' && newPassword.length < 12) return res.status(400).json({ error: 'The password needs at least 12 characters.', code: 'password_too_short' });      // patch-supplier-no-two-step: the password is a supplier's only key now
    if (newPassword.length > 200) return res.status(400).json({ error: 'newPassword is too long' });
    if (newPassword === currentPassword) return res.status(400).json({ error: 'Choose a new password that is different from the current one' });
    const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) return res.status(401).json({ error: 'The current password is not right' });
    await db.query('UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2', [await bcrypt.hash(newPassword, 10), req.user.sub]);
    // patch-security-fixes: every other sign-in of this account ends (someone who had it is out); this device gets a fresh one in `token`
    await endSessions(req.user.sub);
    logSecurityEvent(req, 'password_changed', { userId: req.user.sub, repeatable: true });
    const { rows: fresh } = await db.query('SELECT id, email, role, supplier_id, hub_id FROM users WHERE id = $1', [req.user.sub]);
    res.json({ ok: true, token: signToken(fresh[0]) });
  } catch (err) {
    next(err);
  }
});

// PATCH /auth/me/avatar { avatarUrl } -- real profile photo. The real
// upload itself reuses the existing real POST /uploads/product-image
// (its own header comment already states it's generic -- used by
// buyers for real review photos too, not just supplier product
// photos), which returns a real URL this endpoint then stores. Kept
// as two real, separate steps (upload, then save) rather than one
// combined multipart PATCH, matching the exact same real pattern
// already established for product images and return-case photos.
// patch-edit-name: PATCH /auth/me/name { name } -- the person changes the name shown on their account, receipts and messages.
// Trimmed, inner spaces made single, 2 to 60 characters; no '@', no web address and no < > (so it cannot pass for an email or a link).
router.patch('/me/name', requireAuth, async (req, res, next) => {
  try {
    const raw = (req.body || {}).name;
    if (typeof raw !== 'string') return res.status(400).json({ error: 'Enter your name.', code: 'name_required' });
    const name = raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
    if (name.length < 2) return res.status(400).json({ error: 'Your name must be at least 2 characters.', code: 'name_too_short' });
    if (name.length > 60) return res.status(400).json({ error: 'Your name can be at most 60 characters.', code: 'name_too_long' });
    if (/[@<>]|https?:|www\./i.test(name)) return res.status(400).json({ error: 'Use letters only for your name, not an email or a link.', code: 'name_invalid' });
    await db.query('UPDATE users SET name = $1 WHERE id = $2', [name, req.user.sub]);
    res.json({ name });
  } catch (err) {
    next(err);
  }
});

router.patch('/me/avatar', requireAuth, async (req, res, next) => {
  try {
    const { avatarUrl } = req.body || {};
    if (avatarUrl !== null && typeof avatarUrl !== 'string') {
      return res.status(400).json({ error: 'avatarUrl must be a real URL string, or null to remove it' });
    }
    await db.query('UPDATE users SET avatar_url = $1 WHERE id = $2', [avatarUrl, req.user.sub]);
    res.json({ avatarUrl });
  } catch (err) {
    next(err);
  }
});

// POST /auth/me/delete { password } (#147) -- real account deletion,
// requiring the real current password as confirmation (same real
// pattern as the 2FA-disable endpoint above), so a stolen real
// session token alone can't delete a real account. Anonymizes rather
// than hard-deletes: a real hard delete would cascade-destroy real
// order/payout/support history that's often legally required to
// keep (see migration 056's own header comment). The real, scrubbed
// email is unique and unguessable, freeing the original real email
// for reuse by someone signing up fresh later, and naturally blocks
// any future real login attempt with the original email (the row no
// longer matches it at all).
// patch-account-delete-steps: what has to be finished first (step 1 of deleting an account in the app), and whether a code is needed.
router.get('/me/delete-check', requireAuth, async (req, res, next) => {
  try {
    const { deletionBlockers } = require('./deletionCheck');
    const { rows } = await db.query('SELECT two_factor_enabled FROM users WHERE id = $1', [req.user.sub]);
    res.json({ blockers: await deletionBlockers(req.user.sub), twoFactorEnabled: Boolean(rows[0]?.two_factor_enabled) });
  } catch (err) {
    next(err);
  }
});

router.post('/me/delete', requireAuth, async (req, res, next) => {
  try {
    const { password, code, reason, note } = req.body || {};
    if (!password) return res.status(400).json({ error: 'password is required to confirm deletion' });

    const { rows } = await db.query('SELECT password_hash, two_factor_enabled, two_factor_secret FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0 || !rows[0].password_hash) return res.status(401).json({ error: 'Incorrect password' });

    const passwordMatches = await bcrypt.compare(password, rows[0].password_hash);
    if (!passwordMatches) return res.status(401).json({ error: 'Incorrect password' });

    // patch-account-delete-steps: with two-step login on, the authenticator code too (step 3 asks for it)
    if (rows[0].two_factor_enabled && rows[0].two_factor_secret) {
      if (!code || !String(code).trim()) return res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app.', code: 'two_factor_code_required' });
      const { verify } = require('otplib');
      const result = await verify({ secret: rows[0].two_factor_secret, token: String(code).trim() });
      if (!result || !result.valid) return res.status(401).json({ error: 'Incorrect authenticator code. Please try again.', code: 'two_factor_code_wrong' });
    }

    // patch-account-delete-steps: nothing may still be on its way or waiting for a refund (checked here too, not only in the app)
    const { deletionBlockers, REASONS } = require('./deletionCheck');
    const blockers = await deletionBlockers(req.user.sub);
    if (blockers.length > 0) {
      return res.status(409).json({ error: 'Finish your open orders and refunds before deleting your account.', code: 'deletion_blocked', blockers });
    }

    const anonymizedEmail = `deleted-${req.user.sub}@leap.invalid`;
    await db.query(
      `UPDATE users SET email = $1, name = NULL, avatar_url = NULL, password_hash = NULL,
       two_factor_secret = NULL, two_factor_pending_secret = NULL, two_factor_enabled = false,
       deleted_at = now() WHERE id = $2`,
      [anonymizedEmail, req.user.sub]
    );
    // Real device-token cleanup -- a real deleted account should
    // never keep receiving real push notifications.
    await db.query('DELETE FROM device_tokens WHERE user_id = $1', [req.user.sub]);

    // patch-account-delete-steps: the optional reason (best effort: never stops the deletion)
    if (REASONS.includes(reason)) {
      const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null;
      await db.query('INSERT INTO account_deletion_feedback (user_id, reason, note) VALUES ($1, $2, $3)', [req.user.sub, reason, cleanNote]).catch(() => {});
    }

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

/**
 * Real 2FA setup, step 1 of 2 (migration 051) -- generates a real new
 * TOTP secret and stores it as PENDING only (see migration 051's own
 * header comment for why this is deliberately separate from the real
 * active secret). Returns a real QR code (as a data URL the mobile
 * app can render directly) plus the real raw secret as a fallback for
 * manual entry into an authenticator app that can't scan a QR code.
 * Regenerating overwrites any previous real pending attempt -- a
 * person restarting setup shouldn't be stuck with a stale QR code
 * from an earlier attempt.
 */
router.post('/2fa/setup', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === 'supplier') return res.status(403).json({ error: 'Suppliers sign in with their email and password; two-step sign-in is not used.', code: 'two_step_not_for_suppliers' });      // patch-supplier-no-two-step
    const { rows } = await db.query('SELECT email FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    const { generateSecret, generateURI } = require('otplib');
    const QRCode = require('qrcode');
    const secret = generateSecret();
    const uri = generateURI({ issuer: 'LEAP Auto Parts', label: rows[0].email, secret });
    const qrCodeDataUrl = await QRCode.toDataURL(uri);

    await db.query('UPDATE users SET two_factor_pending_secret = $1 WHERE id = $2', [secret, req.user.sub]);
    res.json({ secret, qrCodeDataUrl });
  } catch (err) {
    next(err);
  }
});

/**
 * Real 2FA setup, step 2 of 2 (migration 051) -- proves the real
 * pending secret from step 1 was genuinely scanned/entered correctly
 * by requiring one real, current, valid code before promoting it to
 * the real active secret and actually turning 2FA on.
 */
router.post('/2fa/confirm', requireAuth, async (req, res, next) => {
  try {
    const { code } = req.body || {};
    if (!code) return res.status(400).json({ error: 'code is required' });

    const { rows } = await db.query('SELECT two_factor_pending_secret FROM users WHERE id = $1', [req.user.sub]);
    const pendingSecret = rows[0]?.two_factor_pending_secret;
    if (!pendingSecret) {
      return res.status(400).json({ error: 'No real 2FA setup is currently in progress. Start setup again.' });
    }

    const { verify } = require('otplib');
    const result = await verify({ secret: pendingSecret, token: String(code).trim() });
    if (!result.valid) {
      return res.status(400).json({ error: 'Incorrect code. Please check your authenticator app and try again.' });
    }

    await db.query(
      'UPDATE users SET two_factor_secret = $1, two_factor_pending_secret = NULL, two_factor_enabled = true WHERE id = $2',
      [pendingSecret, req.user.sub]
    );
    logSecurityEvent(req, '2fa_enabled', { userId: req.user.sub, repeatable: true });      // patch-security-baseline
    // patch-two-step-help: 8 one-time backup codes, shown once (a new phone set up later gets new ones too)
    const backupCodes = await twoStep.makeBackupCodes(req.user.sub);
    res.json({ twoFactorEnabled: true, backupCodes });
  } catch (err) {
    next(err);
  }
});

// patch-two-step-help: GET /auth/2fa/backup-codes -> { twoFactorEnabled, left }
router.get('/2fa/backup-codes', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT two_factor_enabled FROM users WHERE id = $1', [req.user.sub]);
    res.json({ twoFactorEnabled: Boolean(rows[0] && rows[0].two_factor_enabled), left: await twoStep.backupCodesLeft(req.user.sub) });
  } catch (err) {
    next(err);
  }
});

// patch-two-step-help: POST /auth/2fa/backup-codes { code } -> { backupCodes }: 8 new codes (the old ones stop working); needs the app's current code
router.post('/2fa/backup-codes', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT two_factor_enabled, two_factor_secret FROM users WHERE id = $1', [req.user.sub]);
    if (!rows[0] || !rows[0].two_factor_enabled || !rows[0].two_factor_secret) return res.status(400).json({ error: 'Two-step sign-in is not on.' });
    const { verify } = require('otplib');
    const result = await verify({ secret: rows[0].two_factor_secret, token: String((req.body && req.body.code) || '').trim() });
    if (!result.valid) return res.status(400).json({ error: 'Incorrect code. Please check your authenticator app and try again.' });
    const backupCodes = await twoStep.makeBackupCodes(req.user.sub);
    logSecurityEvent(req, '2fa_backup_codes_new', { userId: req.user.sub, repeatable: true });
    res.json({ backupCodes });
  } catch (err) {
    next(err);
  }
});

// patch-two-step-help: POST /auth/login/2fa/help { twoFactorToken, reason, contact } -- "Lost my phone". Only with the ticket POST /auth/login gives after
// the RIGHT password, so nobody can ask for someone else. Leap admins see it in Settings -> Sign-in help, call back on the number already on
// the account, and reset two-step sign-in (or refuse).
router.post('/login/2fa/help', async (req, res, next) => {
  try {
    const { twoFactorToken, reason, contact } = req.body || {};
    const ticket = readTwoFactorTicket(twoFactorToken);
    if (!ticket) return res.status(401).json({ error: 'Your sign-in step expired. Please enter your email and password again.', code: 'two_factor_ticket_invalid' });
    const { rows } = await db.query('SELECT id, email, name, role FROM users WHERE id = $1 AND two_factor_enabled = true', [ticket.userId]);
    if (!rows[0]) return res.status(400).json({ error: 'Two-step sign-in is not on for this account.' });
    const ip = req.ip ? String(req.ip).slice(0, 64) : null;
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300) || null;
    const saved = await twoStep.askForReset(rows[0].id, { reason, contact, ip, userAgent });
    logSecurityEvent(req, '2fa_help_requested', { userId: rows[0].id, email: rows[0].email, detail: { reason }, repeatable: true });
    res.json({ ok: true, again: saved.again });
    // after the answer: tell the Leap admins (best effort), once per request (patch-supplier-mass-ready: asking again does not notify again)
    if (!saved.again) (async () => {
      const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL AND deleted_at IS NULL AND id <> $1", [rows[0].id]);
      const who = rows[0].name || rows[0].email;
      for (const a of admins) {
        await require('../notifications/helpers').createNotification({ userId: a.id, type: 'supplier_message', title: 'Sign-in help: reset two-step sign-in?',
          body: `${who} (${rows[0].role.replace('_', ' ')}) can't get a sign-in code. Open Settings -> Sign-in help, call them back on the number on their account, then reset or refuse.` });
      }
    })().catch((err) => console.error('[two-step-help] notify admins failed:', err.message));
  } catch (err) {
    next(err);
  }
});

/**
 * Real 2FA disable (migration 051) -- requires the real current
 * password, not just a real active session, since a real logged-in
 * session alone (e.g. a real unattended, still-unlocked device) is a
 * meaningfully lower bar than proving the real password again for a
 * real security-reducing action.
 */
router.post('/2fa/disable', requireAuth, async (req, res, next) => {
  try {
    if (mfaRoles().includes(req.user.role)) return res.status(403).json({ error: 'Two-step sign-in is required for this account and cannot be turned off.', code: 'mfa_required' });      // patch-security-baseline
    const { password } = req.body || {};
    if (!password) return res.status(400).json({ error: 'password is required' });

    const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0 || !rows[0].password_hash) return res.status(401).json({ error: 'Incorrect password' });

    const passwordMatches = await bcrypt.compare(password, rows[0].password_hash);
    if (!passwordMatches) return res.status(401).json({ error: 'Incorrect password' });

    await db.query(
      'UPDATE users SET two_factor_secret = NULL, two_factor_pending_secret = NULL, two_factor_enabled = false WHERE id = $1',
      [req.user.sub]
    );
    await db.query('DELETE FROM two_factor_backup_codes WHERE user_id = $1', [req.user.sub]);      // patch-two-step-help
    logSecurityEvent(req, '2fa_disabled', { userId: req.user.sub, repeatable: true });      // patch-security-baseline
    res.json({ twoFactorEnabled: false });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Password reset (BUY-002-ish) — applies equally to admin/supplier
// logins, since they're all rows in the same `users` table.
//
// REAL EMAIL DELIVERY (new), generic via SMTP (confirmed choice: build
// generically rather than commit to one provider yet — see
// services/api/src/modules/email/client.js for the full real
// implementation and the real discussion behind building this
// generically). HONEST FALLBACK, same category as the payment gateways,
// translation, and cloud storage: no real SMTP credentials are
// configured in this environment, so this honestly falls back to the
// ORIGINAL console-logging behavior below — a real, working way to test
// the token-based reset flow, just not real delivery yet. The token
// generation, expiry, one-time-use enforcement, and password update
// below are all fully real regardless of which delivery path runs.
// ============================================================

const RESET_TOKEN_EXPIRY_MINUTES = 60;

// patch-old-customers: a customer brought from the old LEAP website signs in (or signs up) with the same email: the account is here with their name,
// phone and addresses but no password. They get the password-reset email (the link proves the email is theirs; it also marks the email confirmed);
// at most one a minute, as Forgot password. The answer says so, in the buyer's language (lib/serverMessages.ts, core/server_messages.dart).
const WELCOME_BACK = { error: 'Welcome back to LEAP. We moved to a new website: we emailed you a link to set a new password. Your details are waiting for you.', code: 'old_leap_welcome' };
async function welcomeBackLink(user, email) {
  try {
    const { rows: recent } = await db.query("SELECT 1 FROM password_reset_tokens WHERE user_id = $1 AND expires_at > now() + make_interval(mins => $2) LIMIT 1", [user.id, RESET_TOKEN_EXPIRY_MINUTES - 1]);
    if (recent.length) return;
    const token = crypto.randomBytes(32).toString('hex');
    await db.query('INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)', [resetCodeFingerprint(token), user.id, new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000)]);
    const resetUrl = `${publicBaseUrl()}/reset-password?token=${token}`;
    (async () => {
      try {
        if (!isEmailConfigured()) { console.log(`[old-customers] Set-password link for ${email}: ${resetUrl}`); return; }
        const lang = await emailLanguageForAddress(email);
        const { html, text } = passwordResetEmail({ recipientName: user.name, resetUrl, expiryMinutes: RESET_TOKEN_EXPIRY_MINUTES, code: token, lang });
        await sendEmail({ to: email, subject: emailSubject('passwordReset', lang), html, text });
      } catch (e) { console.error('[old-customers] set-password email failed (non-fatal):', e.message); }
    })();
  } catch (e) { console.error('[old-customers] could not make the set-password link (non-fatal):', e.message); }
}

// patch-supplier-forgot-password: a supplier asking from the supplier portal gets the portal's own page (supplier.leapautoparts.com/?reset=...)
// and the email in Chinese and English. Everyone else keeps the page above and the email in their own language.
const supplierPortalUrl = () => (process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com').replace(/\/+$/, '');
function supplierResetEmail(resetUrl, minutes) {
  // patch-email-theme: in the same design as every other email (Chinese first, then English)
  const { shell, section } = require('../email/templates');
  const subject = '重置您的 Leap 供应商密码 · Reset your Leap supplier password';
  const zh = section({ heading: '重置密码', bodyHtml: `点击下面的按钮设置新密码。链接 ${minutes} 分钟内有效，只能使用一次。<br><br><span style="color:#6B7280;font-size:13px">如果不是您本人操作，请忽略此邮件，您的密码不会改变。</span>`, ctaUrl: resetUrl, ctaLabel: '设置新密码' });
  const en = section({ heading: 'Reset your password', bodyHtml: `Click the button to choose a new password. The link works for ${minutes} minutes, once.<br><br><span style="color:#6B7280;font-size:13px">If you did not ask for this, ignore this email; your password stays the same.</span>`, ctaUrl: resetUrl, ctaLabel: 'Set a new password' });
  const html = shell(`${zh}<tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid #E4E6EA;"></div></td></tr>${en}`);
  const text = `重置密码 / Reset your password\n\n${resetUrl}\n\n链接 ${minutes} 分钟内有效，只能使用一次。The link works for ${minutes} minutes, once.\n`
    + '如果不是您本人操作，请忽略此邮件。If you did not ask for this, ignore this email.';
  return { subject, html, text };
}

// POST /auth/forgot-password  { email }
// Deliberately returns the SAME generic response whether or not the
// email is registered — same email-enumeration protection already used
// for login's "invalid email or password" message above. Never reveals
// which case happened.
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email: submittedEmail } = req.body || {};
    const email = normalizeEmail(submittedEmail);
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'A valid email is required' });
    }

    const { rows } = await db.query('SELECT id, name, role FROM users WHERE lower(email) = $1', [email]);
    // patch-supplier-forgot-password: at most one email a minute for an account (the answer below stays exactly the same)
    const sentLately = rows.length > 0
      && (await db.query("SELECT 1 FROM password_reset_tokens WHERE user_id = $1 AND expires_at > now() + make_interval(mins => $2) LIMIT 1", [rows[0].id, RESET_TOKEN_EXPIRY_MINUTES - 1])).rows.length > 0;
    if (rows.length > 0 && !sentLately) {
      const user = rows[0];
      const forSupplierPortal = (req.body || {}).portal === 'supplier' && (user.role === 'supplier' || user.role === 'investor');      // patch-investors
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000);
      await db.query(
        'INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
        [resetCodeFingerprint(token), user.id, expiresAt]      // patch-security-fixes: only the fingerprint; the code itself is only in the email
      );

      // The button opens the reset page this backend serves (works in any browser, English and Arabic); the CODE is the same secret, for the app's screen.
      const resetUrl = forSupplierPortal ? `${supplierPortalUrl()}/?reset=${token}` : `${publicBaseUrl()}/reset-password?token=${token}`;
      // The reply NEVER waits for the email. A slow or unreachable mail server used to keep the buyer waiting (and the app shows "no internet connection"
      // if it takes too long), and how long the reply took told a stranger whether an address was registered. The email is sent after the answer goes out.
      (async () => {
        let delivered = false;
        if (isEmailConfigured()) {
          try {
            if (forSupplierPortal) {
              const m = supplierResetEmail(resetUrl, RESET_TOKEN_EXPIRY_MINUTES);
              await sendEmail({ to: email, subject: m.subject, html: m.html, text: m.text });
            } else {
              const lang = await emailLanguageForAddress(email);
              const { html, text } = passwordResetEmail({ recipientName: user.name, resetUrl, expiryMinutes: RESET_TOKEN_EXPIRY_MINUTES, code: token, lang });
              await sendEmail({ to: email, subject: emailSubject('passwordReset', lang), html, text });
            }
            delivered = true;
          } catch (emailErr) {
            // Real SMTP failure (bad credentials, provider rejected it, network issue): honestly fall back to console-logging rather than losing the link.
            console.error('Password reset email delivery failed, falling back to console log:', emailErr.message);
          }
        }
        if (!delivered) {
          console.log(
            `[password-reset] Reset link for ${email}: ${resetUrl} ` +
            `(expires in ${RESET_TOKEN_EXPIRY_MINUTES} minutes)`
          );
        }
      })();
    }

    // Same message regardless of whether the account exists.
    logSecurityEvent(req, 'password_reset_requested', { userId: rows[0] ? rows[0].id : null, email });      // patch-security-baseline
    res.json({ message: 'If that email is registered, a reset link has been sent.' });
  } catch (err) {
    next(err);
  }
});

// POST /auth/reset-password  { token, newPassword }
router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword) {
      return res.status(400).json({ error: 'token and newPassword are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'newPassword must be at least 8 characters' });
    }

    const { rows } = await db.query('SELECT * FROM password_reset_tokens WHERE token = $1', [resetCodeFingerprint(token)]);      // patch-security-fixes
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired reset link', code: 'reset_link_invalid' });
    }
    const resetToken = rows[0];
    if (resetToken.used_at) {
      return res.status(400).json({ error: 'This reset link has already been used', code: 'reset_link_used' });
    }
    if (new Date(resetToken.expires_at) < new Date()) {
      return res.status(400).json({ error: 'This reset link has expired', code: 'reset_link_expired' });
    }

    // patch-supplier-forgot-password: portal accounts (supplier, hub, admin) need 12+ characters, as when they choose one in the portal
    const { rows: [owner] } = await db.query('SELECT role FROM users WHERE id = $1', [resetToken.user_id]);
    if (owner && (mfaRoles().includes(owner.role) || owner.role === 'supplier' || owner.role === 'investor') && newPassword.length < 12) {      // patch-investors: 12 too      // patch-supplier-no-two-step: suppliers keep 12
      return res.status(400).json({ error: 'The password needs at least 12 characters.', code: 'password_too_short' });
    }
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    // the emailed link also proves the address (a supplier that signed up but never entered its email code can now sign in)
    await db.query('UPDATE users SET password_hash = $1, email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $2', [passwordHash, resetToken.user_id]);
    await db.query('UPDATE password_reset_tokens SET used_at = now() WHERE token = $1', [resetToken.token]);
    await endSessions(resetToken.user_id);
    logSecurityEvent(req, 'password_reset_done', { userId: resetToken.user_id, repeatable: true });      // patch-security-baseline      // patch-security-fixes: whoever was signed in to this account is signed out

    res.json({ message: 'Password has been reset. You can now log in with your new password.' });
  } catch (err) {
    next(err);
  }
});

// GET /auth/reset-password/info?token=... -- patch-reset-page-length: how long the new password must be for the account this link is for
// (12 for admin, supplier and hub accounts, 8 for buyers), so the reset page says the right number. Says nothing else about the account.
router.get('/reset-password/info', async (req, res, next) => {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    let minLength = 8;
    if (/^[a-f0-9]{64}$/.test(token)) {
      const { rows } = await db.query(
        'SELECT u.role FROM password_reset_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = $1 AND t.used_at IS NULL AND t.expires_at > now()',
        [resetCodeFingerprint(token)]
      );
      if (rows.length > 0 && (mfaRoles().includes(rows[0].role) || rows[0].role === 'supplier' || rows[0].role === 'investor')) minLength = 12;      // patch-investors      // patch-supplier-no-two-step
    }
    res.json({ minLength });
  } catch (err) {
    next(err);
  }
});

// PATCH /me/email { newEmail, currentPassword } — real, confirmed gap
// closed: no self-service way to change your account email existed
// at all before this, only display-only in every real client.
// Requires the real current password (same real security bar as
// changing a password itself) — a stolen, still-logged-in session
// alone shouldn't be enough to take over an account's own email.
// Issues a fresh real JWT, since email is a real token claim
// (signToken) -- the OLD token would keep showing the OLD email
// until it naturally expired otherwise.
router.patch('/me/email', requireAuth, async (req, res, next) => {
  try {
    const { newEmail: submittedNewEmail, currentPassword } = req.body || {};
    const newEmail = normalizeEmail(submittedNewEmail);
    if (!isValidEmail(newEmail)) {
      return res.status(400).json({ error: 'A valid newEmail is required' });
    }
    if (!currentPassword) {
      return res.status(400).json({ error: 'currentPassword is required' });
    }
    // patch-supplier-no-two-step: a supplier changes its email with a code sent to the new address (emailChange.js)
    if (req.user.role === 'supplier') return res.status(400).json({ error: 'Use Settings > Account & sign-in > Change email: we send a code to the new email.', code: 'use_email_code' });

    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = rows[0];

    const passwordMatches = await bcrypt.compare(currentPassword, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    if (newEmail.toLowerCase() === user.email.toLowerCase()) {
      return res.status(400).json({ error: 'That is already your current email' });
    }

    const { rows: existingRows } = await db.query('SELECT id FROM users WHERE lower(email) = $1 AND id != $2', [newEmail, req.user.sub]);
    if (existingRows.length > 0) {
      return res.status(409).json({ error: 'That email is already in use by another account' });
    }

    await db.query('UPDATE users SET email = $1 WHERE id = $2', [newEmail, req.user.sub]);

    const updatedUser = { id: user.id, email: newEmail, role: user.role, supplier_id: user.supplier_id, hub_id: user.hub_id };
    res.json({
      token: signToken(updatedUser),
      user: { id: user.id, email: newEmail, name: user.name, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

router.use(require('./emailChange'));      // patch-supplier-no-two-step: POST /auth/me/email/code | resend | confirm (suppliers)

module.exports = router;
