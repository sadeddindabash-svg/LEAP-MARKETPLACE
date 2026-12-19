const jwt = require('jsonwebtoken');
const { env } = require('../../config/env');
const db = require('../../../db/pool');

/**
 * Auth middleware — BUY-001–003 (account management/authentication).
 *
 * Note: env.jwtSecret has a hardcoded insecure fallback ('dev-only-...')
 * for local development convenience, but assertRequiredEnvInProduction()
 * in config/env.js already refuses to boot in production without a real
 * JWT_SECRET set — see that file for the guard.
 */

const TOKEN_EXPIRY = '7d';

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, supplierId: user.supplier_id || user.supplierId || null, hubId: user.hub_id || user.hubId || null },
    env.jwtSecret,
    { expiresIn: TOKEN_EXPIRY }
  );
}

// patch-security-fixes: a sign-in is checked against the account on EVERY request (one quick lookup by id), for every role:
//  - the account was removed, deleted or disabled -> refused at once (before: its sign-in kept working for up to 7 days);
//  - its sessions were ended (password changed or reset: users.tokens_valid_after, migration 156) -> a token signed before that is refused;
//  - its role changed -> refused (sign in again);
//  - a two-step sign-in ticket (purpose '2fa') is never accepted as a sign-in.
// Hub staff keep their hub read from the database, as before.
const SESSION_ENDED = { error: 'Your session has ended. Please sign in again.', code: 'session_ended' };

/** null when the decoded token is still a valid sign-in, else the reason (an error body). Also refreshes hubId for hub staff. */
// patch-security-baseline: two-step sign-in is REQUIRED for these roles (REQUIRE_MFA_ROLES in .env, comma separated, e.g.
// admin,supplier,hub_staff; "off" or empty = nobody; always off while the automatic tests run). Empty until the portals can set it up
// (patch-portals-mfa turns it on by default), so nobody is locked out before that. Such an account without it can only reach its own account and the
// two-step setup (MFA_SETUP_PATHS); everything else answers 403 { code: 'mfa_setup_required' } and the portal shows the setup screen.
const MFA_DEFAULT_ROLES = 'admin,hub_staff';      // patch-portals-mfa: the portals can set it up now      // patch-supplier-no-two-step: not suppliers
function mfaRoles() {
  if (process.env.NODE_ENV === 'test' || process.env.NODE_TEST_CONTEXT) return [];
  const v = (process.env.REQUIRE_MFA_ROLES || MFA_DEFAULT_ROLES).trim();
  // patch-supplier-no-two-step: suppliers never need two-step sign-in, even when REQUIRE_MFA_ROLES in .env still names them
  return v === 'off' || v === '' ? [] : v.split(',').map((s) => s.trim()).filter((r) => r && r !== 'supplier');
}
const MFA_SETUP_PATHS = /^\/auth\/(me(\/password|\/name|\/avatar)?|2fa\/(setup|confirm))\/?(\?|$)/;
const MFA_SETUP_REQUIRED = { error: 'Two-step sign-in is required for this account. Please turn it on to continue.', code: 'mfa_setup_required' };

async function sessionProblem(user, path = null) {
  if (!user || typeof user !== 'object' || !user.sub || user.purpose) return SESSION_ENDED;
  const { rows } = await db.query(
    `SELECT role, hub_id, disabled_at, deleted_at, two_factor_enabled, FLOOR(EXTRACT(EPOCH FROM tokens_valid_after))::bigint AS valid_after FROM users WHERE id = $1`,
    [user.sub]
  );
  if (rows.length === 0 || rows[0].deleted_at) return SESSION_ENDED;
  if (rows[0].disabled_at) return { error: 'This account has been disabled. Contact your administrator.', code: 'account_disabled' };
  if (rows[0].role !== user.role) return SESSION_ENDED;
  if (rows[0].valid_after !== null && rows[0].valid_after !== undefined && Number(user.iat || 0) < Number(rows[0].valid_after)) return SESSION_ENDED;
  if (user.role === 'hub_staff') user.hubId = rows[0].hub_id;
  if (path !== null && !rows[0].two_factor_enabled && mfaRoles().includes(rows[0].role) && !MFA_SETUP_PATHS.test(path)) return { ...MFA_SETUP_REQUIRED, status: 403 };
  return null;
}

/** Ends every sign-in of an account made before now (password changed or reset). A new token signed afterwards works. */
async function endSessions(userId, client = db) {
  await client.query(`UPDATE users SET tokens_valid_after = date_trunc('second', now()) WHERE id = $1`, [userId]);
}

/** Rejects the request with 401 if no valid token is present. */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header. Expected: Bearer <token>' });
  }
  try {
    req.user = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    return res.status(401).json({ error: `Invalid or expired token: ${err.message}` });
  }
  sessionProblem(req.user, req.originalUrl || req.url || '')
    .then((problem) => {
      if (!problem) return next();
      const { status = 401, ...body } = problem;
      if (body.code !== 'mfa_setup_required') require('../security/log').logSecurityEvent(req, 'session_rejected', { userId: req.user && req.user.sub, detail: { code: body.code || null } });
      return res.status(status).json(body);
    })
    .catch(next);
}

/**
 * Live account check for hub staff, on every request (hub staff only -- buyers,
 * suppliers and admins are untouched). Same principle as requirePageAccess
 * below: a real database check, not a JWT claim trusted for up to 7 days.
 *
 *  - A DISABLED (or removed) account is refused immediately with 401 and
 *    code 'account_disabled' -- the hub portal/app already treat any 401 as
 *    "log out", so the person lands back on the login screen at once.
 *  - The hub is read from the database, not the token, so an admin moving
 *    someone to another hub takes effect on their very next request instead
 *    of leaving them on the old hub's shipments until the token expires.
 */
function checkHubStaffAccount(req, res, next) {
  db.query('SELECT disabled_at, hub_id FROM users WHERE id = $1', [req.user.sub])
    .then(({ rows }) => {
      if (rows.length === 0 || rows[0].disabled_at) {
        return res.status(401).json({ error: 'This account has been disabled. Contact your administrator.', code: 'account_disabled' });
      }
      req.user.hubId = rows[0].hub_id;
      next();
    })
    .catch(next);
}

/** Optional auth — attaches req.user if a valid token is present, but doesn't reject if absent. Useful for routes that behave differently for guests vs. logged-in users without requiring login. */
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  // Real query-param token fallback (#150) -- needed for a real
  // external download link (e.g. a real device's own OS/browser
  // opening a receipt PDF via url_launcher) that can't attach a real
  // Authorization header. Only used when no real header is present.
  // patch-launch-guards: a sign-in in the web address (?token=) is accepted ONLY for downloading a receipt (the app opens it in the phone's browser,
  // which cannot send a header). Anywhere else a link with a sign-in in it (copied, logged, shared) gives no access.
  const receiptDownload = req.method === 'GET' && /\/order\/[^/]+\/receipt\/?$/.test(String(req.originalUrl || req.url || '').split('?')[0]);
  const effectiveToken = scheme === 'Bearer' && token ? token : (receiptDownload ? req.query.token : undefined);
  if (effectiveToken) {
    try {
      req.user = jwt.verify(effectiveToken, env.jwtSecret);
    } catch {
      // Invalid token on an optional-auth route: proceed as anonymous
      // rather than rejecting, but don't silently pretend it was valid.
      req.user = null;
    }
  }
  // patch-security-fixes: the same check as requireAuth (an ended, removed or disabled sign-in counts as no sign-in)
  if (!req.user) return next();
  sessionProblem(req.user)
    .then((problem) => { if (problem) req.user = null; next(); })
    .catch(next);
}
// patch-security-fixes: the two-step sign-in ticket. After the RIGHT password (POST /auth/login), an account with two-step sign-in gets this
// 5-minute ticket instead of a sign-in; POST /auth/login/2fa only accepts the authenticator code together with it, so the code alone is never enough.
// A ticket allows 5 wrong codes, then the password has to be entered again.
const TWO_FACTOR_TICKET_MINUTES = 5;
const TWO_FACTOR_MAX_WRONG = 5;
const wrongTwoFactorCodes = new Map();      // ticket id -> wrong codes so far (cleared when it expires)
function signTwoFactorTicket(userId) {
  const jti = require('crypto').randomBytes(16).toString('hex');
  return jwt.sign({ sub: userId, purpose: '2fa' }, env.jwtSecret, { expiresIn: `${TWO_FACTOR_TICKET_MINUTES}m`, jwtid: jti });
}
/** The ticket's account id, or null (missing, expired, not a ticket, or used up by wrong codes). */
function readTwoFactorTicket(ticket) {
  if (typeof ticket !== 'string' || !ticket) return null;
  try {
    const t = jwt.verify(ticket, env.jwtSecret);
    if (t.purpose !== '2fa' || !t.sub || !t.jti) return null;
    if ((wrongTwoFactorCodes.get(t.jti) || 0) >= TWO_FACTOR_MAX_WRONG) return null;
    return { userId: t.sub, ticketId: t.jti };
  } catch {
    return null;
  }
}
function countWrongTwoFactorCode(ticketId) {
  wrongTwoFactorCodes.set(ticketId, (wrongTwoFactorCodes.get(ticketId) || 0) + 1);
  setTimeout(() => wrongTwoFactorCodes.delete(ticketId), (TWO_FACTOR_TICKET_MINUTES + 1) * 60 * 1000).unref();
  return TWO_FACTOR_MAX_WRONG - wrongTwoFactorCodes.get(ticketId);
}

/** Restricts a route to specific roles. Use after requireAuth. */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${allowedRoles.join(' or ')}` });
    }
    next();
  };
}

/**
 * Real, live check: does this admin user have access to this page?
 * A real owner always does; everything else requires a real row in
 * admin_page_permissions. Shared by both middleware variants below.
 */
// patch-team-access: need = "view" (reading) or "edit" (changing). A page set to "view" in Settings -> Team can be read but not changed.
async function hasPageAccess(userId, pageId, need = 'view') {
  const { rows } = await db.query('SELECT is_owner FROM users WHERE id = $1', [userId]);
  if (rows.length > 0 && rows[0].is_owner) return true;
  // patch-admin-launch-ready: the menu calls some pages differently from the API they use: "All Products" (allProducts) uses products; "Countries &
  // Currencies" (markets) and "Payment Providers" (paymentProviders) use paymentMethods.
  const ALIASES = { products: ['products', 'allProducts'], paymentMethods: ['paymentMethods', 'markets', 'paymentProviders'] };
  const ids = ALIASES[pageId] || [pageId];
  const { rows: permRows } = await db.query(
    'SELECT page_id FROM admin_page_permissions WHERE user_id = $1 AND page_id = ANY($2::text[])',
    [userId, ids]
  );
  if (permRows.length === 0) return false;
  if (need !== 'edit') return true;
  // patch-team-access: changing needs at least one of these pages at "edit" (no entry = edit, as before)
  const { rows: acc } = await db.query('SELECT levels FROM admin_access WHERE user_id = $1', [userId]);
  const levels = (acc[0] && acc[0].levels) || {};
  return permRows.some((r) => levels[r.page_id] !== 'view');
}

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

// patch-team-functions: one function inside a page (Settings -> Team, the matrix). The owner always may; a member saved before the matrix (functions NULL) may
// use every function of her "edit" pages, as before; otherwise only the functions ticked for her.
async function hasFunction(userId, pageId, fn) {
  const { rows } = await db.query('SELECT is_owner FROM users WHERE id = $1', [userId]);
  if (rows.length > 0 && rows[0].is_owner) return true;
  if (!(await hasPageAccess(userId, pageId, 'edit'))) return false;
  const { rows: acc } = await db.query('SELECT functions FROM admin_access WHERE user_id = $1', [userId]);
  const functions = acc[0] ? acc[0].functions : null;
  if (!functions) return true;
  return functions[`${pageId}.${fn}`] === true;
}
// any of [page, function] pairs (a function that lives on two pages, e.g. choosing the hub: Orders or Hubs)
// patch-team-functions-2: one request that changes several kinds of things (e.g. an admin product edit): every field sent needs its own function
function requireFunctionsByField(pageId, fieldFunctions) {
  return async (req, res, next) => {
    try {
      if (!req.user || req.user.role !== 'admin') return next();
      const needed = [...new Set(Object.keys(req.body || {}).map((k) => fieldFunctions[k] || 'edit'))];
      for (const fn of needed) {
        if (!(await hasFunction(req.user.sub, pageId, fn))) {
          require('../security/log').logSecurityEvent(req, 'function_denied', { userId: req.user.sub, detail: { functions: [`${pageId}.${fn}`] } });
          return res.status(403).json({ error: 'You are not allowed to do this.', apiCode: 'function_forbidden', function: `${pageId}.${fn}` });
        }
      }
      next();
    } catch (err) { next(err); }
  };
}
function requireFunction(...pairs) {
  const list = Array.isArray(pairs[0]) ? pairs : [[pairs[0], pairs[1]]];
  return async (req, res, next) => {
    try {
      if (!req.user || req.user.role !== 'admin') return next();
      for (const [page, fn] of list) if (await hasFunction(req.user.sub, page, fn)) return next();
      require('../security/log').logSecurityEvent(req, 'function_denied', { userId: req.user.sub, detail: { functions: list.map((x) => x.join('.')) } });
      return res.status(403).json({ error: 'You are not allowed to do this.', apiCode: 'function_forbidden' });
    } catch (err) { next(err); }
  };
}

// patch-team-access: "Preview as a member" (Settings -> Team) sends X-Leap-Preview: 1. Nothing can be changed during a preview.
function previewGuard(req, res, next) {
  if (req.get('x-leap-preview') === '1' && !READ_METHODS.includes(req.method)) {
    return res.status(403).json({ error: 'This is a preview: nothing can be changed.', apiCode: 'preview_read_only' });
  }
  next();
}

/**
 * Restricts a route to admins who have real, specific access to a given
 * admin dashboard page (migration 022). Use AFTER requireRole('admin').
 *
 * Deliberately a real, LIVE database check every request, not a JWT
 * claim trusted for up to 7 days (the token's own expiry) -- an
 * owner revoking a permission should take effect immediately, not
 * whenever that admin's existing session happens to expire. A real
 * owner (users.is_owner = true) bypasses this check entirely and
 * always has full real access to every page.
 */
function requirePageAccess(pageId) {
  return async (req, res, next) => {
    try {
      const need = READ_METHODS.includes(req.method) ? 'view' : 'edit';      // patch-team-access
      const allowed = await hasPageAccess(req.user.sub, pageId, need);
      if (!allowed) {
        require('../security/log').logSecurityEvent(req, 'page_denied', { userId: req.user.sub, detail: { page: pageId, need } });      // patch-security-baseline
        if (need === 'edit' && await hasPageAccess(req.user.sub, pageId, 'view')) return res.status(403).json({ error: 'You can only view this page.', apiCode: 'view_only' });
        return res.status(403).json({ error: `You don't have access to this page.` });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Same real page-access check as requirePageAccess, but for endpoints
 * genuinely SHARED between buyers/guests and admins (e.g. GET /order,
 * which a buyer calls to see their own orders and an admin calls to
 * see every real order) -- a real buyer/guest is unaffected and passes
 * straight through; only a real admin caller is checked against their
 * real page permissions.
 */
function requirePageAccessIfAdmin(pageId) {
  return async (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') return next();
    try {
      const need = READ_METHODS.includes(req.method) ? 'view' : 'edit';      // patch-team-access
      const allowed = await hasPageAccess(req.user.sub, pageId, need);
      if (!allowed) return res.status(403).json({ error: need === 'edit' ? 'You can only view this page.' : `You don't have access to this page.` });
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Restricts a route to the real owner admin (migration 022) — used for
 * managing other admins' accounts and permissions. Also a real, live
 * database check, not a JWT claim, for the same "should take effect
 * immediately" reasoning as requirePageAccess above.
 */
async function requireOwner(req, res, next) {
  try {
    const { rows } = await db.query('SELECT is_owner FROM users WHERE id = $1', [req.user.sub]);
    if (rows.length === 0 || !rows[0].is_owner) {
      return res.status(403).json({ error: 'Only the owner account can manage admin permissions.' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

// patch-security-fixes-2: an admin route that belongs to more than one admin page: allowed when the admin has ANY of them (the owner always).
function requireAnyPageAccess(...pageIds) {
  return async (req, res, next) => {
    try {
      const need = READ_METHODS.includes(req.method) ? 'view' : 'edit';      // patch-team-access
      for (const pageId of pageIds) if (await hasPageAccess(req.user.sub, pageId, need)) return next();
      require('../security/log').logSecurityEvent(req, 'page_denied', { userId: req.user.sub, detail: { pages: pageIds, need } });      // patch-security-baseline
      if (need === 'edit') for (const pageId of pageIds) if (await hasPageAccess(req.user.sub, pageId, 'view')) return res.status(403).json({ error: 'You can only view this page.', apiCode: 'view_only' });
      return res.status(403).json({ error: `You don't have access to this page.` });
    } catch (err) {
      next(err);
    }
  };
}
/** requireRole('admin') plus the page check, as ONE middleware (for files where every admin route belongs to the same page(s)). */
function adminRoleWithPages(roleCheck, pageIds) {
  const pageCheck = requireAnyPageAccess(...pageIds);
  return (...roles) => {
    const role = roleCheck(...roles);
    if (!(roles.length === 1 && roles[0] === 'admin')) return role;
    return (req, res, next) => role(req, res, (err) => (err ? next(err) : pageCheck(req, res, next)));
  };
}

module.exports = { requireFunctionsByField /* patch-team-functions-2 */, requireFunction, hasFunction /* patch-team-functions */, previewGuard /* patch-team-access */, mfaRoles, signToken, requireAuth, optionalAuth, requireRole, requirePageAccess, requirePageAccessIfAdmin, requireOwner, hasPageAccess, endSessions, signTwoFactorTicket, readTwoFactorTicket, countWrongTwoFactorCode, requireAnyPageAccess, adminRoleWithPages };
