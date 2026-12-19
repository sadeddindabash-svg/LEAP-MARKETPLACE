const express = require('express');
const { normalizeEmail } = require('../auth/emailAddress');
const bcrypt = require('bcryptjs');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requireOwner } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');

/**
 * Real admin team & permissions management (migration 022). Owner-only
 * — see auth/middleware.js's requireOwner. CONFIRMED SCOPE: page-level
 * access control (can a given admin see a given page, yes/no), not
 * finer view-vs-edit control within a page — a real, deliberate future
 * step, not built here.
 *
 * The real, canonical list of page ids — must match
 * apps/admin-dashboard/src/App.jsx's NAV array exactly. 'settings' is a
 * real, togglable permission like any other page (e.g. so a scoped
 * admin could see Commission Rules) — but the Team & Permissions
 * management section WITHIN Settings is unconditionally owner-only
 * regardless of whether a given admin has 'settings' access, enforced
 * by requireOwner on these routes themselves, not by hiding a UI button.
 */
const VALID_PAGE_IDS = [
  'overview', 'orders', 'suppliers', 'moderation', 'returns', 'vehicleData',
  'categories', 'supplierMessages', 'promoCodes', 'hubs', 'pricing', 'flagged',
  'payouts', 'tickets', 'settings', 'reviews',
  // patch-admin-launch-ready: the other pages of the side menu. Before, ticking them in Settings -> Team failed to save, so only the owner could use them.
  'allProducts', 'products', 'deliveryRules', 'markets', 'paymentMethods', 'paymentProviders', 'profits', 'shippingCosts', 'refunds',
  'visitors',      // patch-visitors: Admin > Visitors
];

const router = express.Router();

// patch-team-access: the detailed levels (Settings -> Team): { "<page>": "view"|"edit", "<page>.<tab>": "hidden"|"view"|"edit" }
const LEVELS = ['hidden', 'view', 'edit'];
function cleanAccess(raw, pages) {
  const access = raw && typeof raw === 'object' ? raw : {};
  const role = typeof access.role === 'string' && access.role.trim() ? access.role.trim().slice(0, 60) : 'custom';
  const levels = {};
  const src = access.levels && typeof access.levels === 'object' ? access.levels : {};
  const keys = Object.keys(src);
  if (keys.length > 400) { const e = new Error('Too many permission entries.'); e.status = 400; throw e; }
  for (const key of keys) {
    const value = src[key];
    const m = /^([a-zA-Z]+)(?:\.([a-zA-Z0-9_-]{1,40}))?$/.exec(key);
    if (!m || !VALID_PAGE_IDS.includes(m[1]) || !LEVELS.includes(value)) { const e = new Error(`Unknown permission: ${key}`); e.status = 400; throw e; }
    if (!m[2] && value === 'hidden') continue;      // a hidden page is simply not in allowedPages
    if (!pages.includes(m[1])) continue;            // levels of a page she cannot open are not kept
    levels[key] = value;
  }
  // patch-team-functions: { "<page>.<function>": true } (or null: not set in the matrix yet)
  let functions = null;
  if (access.functions && typeof access.functions === 'object') {
    functions = {};
    const fkeys = Object.keys(access.functions);
    if (fkeys.length > 600) { const e = new Error('Too many functions.'); e.status = 400; throw e; }
    for (const key of fkeys) {
      const fm = /^([a-zA-Z]+)\.([a-zA-Z0-9_-]{1,40})$/.exec(key);
      if (!fm || !VALID_PAGE_IDS.includes(fm[1])) { const e = new Error(`Unknown function: ${key}`); e.status = 400; throw e; }
      if (access.functions[key] === true && pages.includes(fm[1])) functions[key] = true;
    }
  }
  return { role, levels, functions };
}
async function saveAccess(client, userId, access) {
  await client.query(
    `INSERT INTO admin_access (user_id, role, levels, functions, updated_at) VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, levels = EXCLUDED.levels, functions = EXCLUDED.functions, updated_at = now()`,
    [userId, access.role, JSON.stringify(access.levels), access.functions ? JSON.stringify(access.functions) : null]);      // patch-team-functions: + functions
}
async function accessOf(userId) {
  const { rows } = await db.query('SELECT role, levels, functions FROM admin_access WHERE user_id = $1', [userId]);      // patch-team-functions: + functions
  return { role: rows[0] ? rows[0].role : 'custom', levels: rows[0] ? rows[0].levels : {}, functions: rows[0] ? rows[0].functions : null };
}

function toAdminUserDto(row, allowedPages, access = null) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    isOwner: row.is_owner,
    allowedPages: row.is_owner ? 'all' : allowedPages,
    access: row.is_owner ? null : (access || { role: 'custom', levels: {}, functions: null }),      // patch-team-access; patch-team-functions: + functions
    createdAt: row.created_at,
  };
}

// patch-team-access: roles the owner saved ("Save as a role…")
router.get('/roles', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT id, name, pages, levels FROM admin_roles ORDER BY lower(name)');
    res.json(rows);
  } catch (err) { next(err); }
});
router.post('/roles', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  try {
    const name = String((req.body && req.body.name) || '').trim().slice(0, 60);
    if (!name) return res.status(400).json({ error: 'Give the role a name.' });
    const pages = Array.isArray(req.body.pages) ? req.body.pages.filter((p) => VALID_PAGE_IDS.includes(p)) : [];
    const { levels, functions } = cleanAccess({ levels: req.body.levels, functions: req.body.functions }, pages);      // patch-team-functions: + functions
    const { rows } = await db.query(
      `INSERT INTO admin_roles (name, pages, levels) VALUES ($1, $2, $3)
       ON CONFLICT ((lower(name))) DO UPDATE SET pages = EXCLUDED.pages, levels = EXCLUDED.levels RETURNING id, name, pages, levels`,
      [name, JSON.stringify(pages), JSON.stringify({ ...levels, __functions: functions || {} })]);
    await logAdminAction(req, 'admin_role_saved', 'admin_role', String(rows[0].id), { name, pages, levels });
    res.status(201).json(rows[0]);
  } catch (err) { if (err.status === 400) return res.status(400).json({ error: err.message }); next(err); }
});
router.delete('/roles/:id', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM admin_roles WHERE id = $1 RETURNING name', [Number(req.params.id) || 0]);
    if (!rows.length) return res.status(404).json({ error: 'Role not found' });
    await logAdminAction(req, 'admin_role_deleted', 'admin_role', String(req.params.id), { name: rows[0].name });
    res.status(204).end();
  } catch (err) { next(err); }
});

router.get('/', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT id, email, name, is_owner, created_at FROM users WHERE role = 'admin' AND deleted_at IS NULL ORDER BY created_at ASC");      // patch-admin-launch-ready-2
    const dtos = await Promise.all(rows.map(async (r) => {
      if (r.is_owner) return toAdminUserDto(r, []);
      const { rows: permRows } = await db.query('SELECT page_id FROM admin_page_permissions WHERE user_id = $1', [r.id]);
      return toAdminUserDto(r, permRows.map((p) => p.page_id), await accessOf(r.id));      // patch-team-access
    }));
    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { email: submittedEmail, password, name, allowedPages, access: rawAccess } = req.body || {};      // patch-team-access: + access
    const email = normalizeEmail(submittedEmail);
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    const pages = Array.isArray(allowedPages) ? allowedPages : [];
    const invalidPages = pages.filter((p) => !VALID_PAGE_IDS.includes(p));
    if (invalidPages.length > 0) {
      return res.status(400).json({ error: `Unknown page id(s): ${invalidPages.join(', ')}` });
    }

    let access;
    try { access = cleanAccess(rawAccess, pages); } catch (e) { return res.status(400).json({ error: e.message }); }      // patch-team-access
    const existing = await client.query('SELECT id FROM users WHERE lower(email) = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = `u_${require('crypto').randomBytes(12).toString('hex')}`;      // patch-security-fixes: random, not guessable
    await client.query(
      `INSERT INTO users (id, email, name, role, password_hash, is_owner) VALUES ($1, $2, $3, 'admin', $4, false)`,
      [userId, email, name || null, passwordHash]
    );
    for (const pageId of pages) {
      await client.query('INSERT INTO admin_page_permissions (user_id, page_id) VALUES ($1, $2)', [userId, pageId]);
    }
    await saveAccess(client, userId, access);      // patch-team-access
    await client.query('COMMIT');
    await logAdminAction(req, 'admin_account_created', 'admin_user', userId, { email, allowedPages: pages, role: access.role, levels: access.levels });

    const { rows } = await db.query('SELECT id, email, name, is_owner, created_at FROM users WHERE id = $1', [userId]);
    res.status(201).json(toAdminUserDto(rows[0], pages, access));
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// PATCH /admin-users/:id/permissions — a real, full replace of which
// pages this admin can access (simpler and less error-prone than
// incremental add/remove calls that could drift from the real intended
// state if one of several calls failed partway through).
router.patch('/:id/permissions', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { allowedPages, access: rawAccess } = req.body || {};      // patch-team-access: + access
    const pages = Array.isArray(allowedPages) ? allowedPages : [];
    const invalidPages = pages.filter((p) => !VALID_PAGE_IDS.includes(p));
    if (invalidPages.length > 0) {
      return res.status(400).json({ error: `Unknown page id(s): ${invalidPages.join(', ')}` });
    }
    let access;
    try { access = cleanAccess(rawAccess, pages); } catch (e) { return res.status(400).json({ error: e.message }); }

    const userCheck = await client.query("SELECT id, is_owner FROM users WHERE id = $1 AND role = 'admin'", [req.params.id]);
    if (userCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Admin user not found' });
    }
    if (userCheck.rows[0].is_owner) {
      return res.status(400).json({ error: 'The owner account always has full access — its permissions cannot be edited.' });
    }

    await client.query('BEGIN');
    await client.query('DELETE FROM admin_page_permissions WHERE user_id = $1', [req.params.id]);
    for (const pageId of pages) {
      await client.query('INSERT INTO admin_page_permissions (user_id, page_id) VALUES ($1, $2)', [req.params.id, pageId]);
    }
    const before = await accessOf(req.params.id);
    await saveAccess(client, req.params.id, access);      // patch-team-access
    await client.query('COMMIT');
    await logAdminAction(req, 'admin_permissions_changed', 'admin_user', req.params.id, { allowedPages: pages, role: access.role, levels: access.levels, before });

    const { rows } = await db.query('SELECT id, email, name, is_owner, created_at FROM users WHERE id = $1', [req.params.id]);
    res.json(toAdminUserDto(rows[0], pages, access));
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  try {
    if (req.params.id === req.user.sub) {
      return res.status(400).json({ error: 'You cannot remove your own account.' });
    }
    const userCheck = await db.query("SELECT id, email, is_owner FROM users WHERE id = $1 AND role = 'admin' AND deleted_at IS NULL", [req.params.id]);
    if (userCheck.rows.length === 0) return res.status(404).json({ error: 'Admin user not found' });
    if (userCheck.rows[0].is_owner) {
      return res.status(400).json({ error: 'The owner account cannot be removed.' });
    }
    // patch-admin-launch-ready-2: deleting the row failed (a server error) for anyone who had done any work: payouts, promo codes, flags, returns and supplier
    // messages point to them. The account is switched off instead: it cannot sign in (every session ends at once), its email is freed so the
    // person can be invited again, its page permissions are removed, and its name stays on what it did.
    await db.query(
      `UPDATE users SET email = $2, password_hash = NULL, two_factor_secret = NULL, two_factor_pending_secret = NULL, two_factor_enabled = false,
         disabled_at = now(), deleted_at = now(), tokens_valid_after = date_trunc('second', now()) WHERE id = $1 RETURNING id`,
      [req.params.id, `removed-${req.params.id}@leap.invalid`]);
    await db.query('DELETE FROM admin_page_permissions WHERE user_id = $1 RETURNING user_id', [req.params.id]);
    await db.query('DELETE FROM admin_access WHERE user_id = $1', [req.params.id]);      // patch-team-access
    await logAdminAction(req, 'admin_account_removed', 'admin_user', req.params.id, { email: userCheck.rows[0].email });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
