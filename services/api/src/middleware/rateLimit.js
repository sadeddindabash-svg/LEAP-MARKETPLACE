/**
 * Limits on repeated tries (no extra package): a script cannot guess passwords, codes, emails or promo codes thousands of times.
 * Counted per IP address (and per route) in the API's memory, so a restart clears them; with several API servers each counts its own.
 * Answer when over the limit: 429 { error, code: 'rate_limited' } with Retry-After (seconds).
 * Off when RATE_LIMITS=off in .env, and while the tests run (node --test / NODE_ENV=test).
 */
const MIN = 60 * 1000;
// [method, path pattern, tries, window, name]
// patch-system-load-safe: limits count per ACCOUNT when the request is signed in, and per email for sign-in / password reset, with a looser cap per
// IP address. Many people share one address (a hub or supplier office, a mobile network in Saudi Arabia or China): before, one counter
// for all of them meant only about 5 staff could sign in from one office every 15 minutes, and busy offices hit "Too many tries".
// Each rule: [method, path, tries, window, name, key]. key: 'ip' (the address), 'account' (the signed-in account, else the address),
// 'email' (the address + the email typed, used with an extra per-address rule).
const RULES = [
  ['POST', /^\/auth\/login\/?$/, 10, 15 * MIN, 'sign-in', 'email'],
  ['POST', /^\/auth\/login\/?$/, 200, 15 * MIN, 'sign-in from one address', 'ip'],
  ['POST', /^\/auth\/login\/2fa(\/help)?\/?$/, 200, 15 * MIN, 'two-step sign-in from one address', 'ip'],      // each sign-in step allows 5 wrong codes itself
  ['POST', /^\/auth\/signup\/?$/, 30, 60 * MIN, 'sign-up', 'ip'],
  ['POST', /^\/auth\/forgot-password\/?$/, 5, 15 * MIN, 'password reset', 'email'],
  ['POST', /^\/auth\/forgot-password\/?$/, 60, 15 * MIN, 'password reset from one address', 'ip'],
  ['POST', /^\/auth\/reset-password\/?$/, 30, 15 * MIN, 'password reset', 'ip'],
  ['POST', /^\/auth\/2fa\/(confirm|disable)\/?$/, 10, 15 * MIN, 'two-step code', 'account'],
  ['POST', /^\/user\/guest-claim\/?$/, 10, 60 * MIN, 'guest claim', 'account'],
  ['POST', /^\/quotations\/public\/[^/]+\/shares\/[^/]+\/?$/, 20, 60 * MIN, 'quotation share', 'ip'],
  ['POST', /^\/proof\/[^/]+(\/attempt)?\/?$/, 20, 15 * MIN, 'delivery code', 'ip'],
  ['POST', /^\/order\/?$/, 30, 60 * MIN, 'orders', 'account'],
  ['POST', /^\/order\/?$/, 300, 60 * MIN, 'orders from one address', 'ip'],
  ['PATCH', /^\/cart\/[^/]+\/promo-code\/?$/, 20, 15 * MIN, 'promo code', 'account'],
  ['PATCH', /^\/cart\/[^/]+\/promo-code\/?$/, 200, 15 * MIN, 'promo code from one address', 'ip'],
  ['POST', /^\/(support|bug-reports)(\/.*)?$/, 20, 60 * MIN, 'messages', 'account'],
  ['POST', /^\/payment\/(?!aps\/(notify|return)\/?$)/, 20, 15 * MIN, 'payment', 'account'],      // the card company's answers (aps/notify, aps/return) are never limited
  ['POST', /^\/visitors\/track\/?$/, 3000, 60 * MIN, 'visit counting from one address', 'ip'],      // patch-visitors: a few things at a time; many buyers share one mobile network address
  ['POST', /^\/auth\/me\/email\/(code|resend)\/?$/, 10, 60 * MIN, 'email change code', 'account'],      // patch-supplier-no-two-step
  ['POST', /^\/auth\/me\/email\/confirm\/?$/, 20, 15 * MIN, 'email change', 'account'],
  ['POST', /^\/supplier-signup\/?$/, 5, 60 * MIN, 'supplier sign-up', 'email'],      // patch-supplier-signup
  ['POST', /^\/supplier-signup\/?$/, 60, 60 * MIN, 'supplier sign-up from one address', 'ip'],
  ['POST', /^\/supplier-signup\/(verify|resend)\/?$/, 20, 15 * MIN, 'email code', 'email'],
  ['POST', /^\/supplier-signup\/(verify|resend)\/?$/, 200, 15 * MIN, 'email code from one address', 'ip'],
  // patch-launch-guards: uploads, per account (any signed-in buyer could upload without end and fill the storage).
  // Buyers (review and return photos): 100 an hour. Suppliers, hub staff and admins (mass product uploads): 3,000 an hour. Videos: 300.
  // UPLOAD_PHOTOS_PER_HOUR_BUYER / UPLOAD_PHOTOS_PER_HOUR / UPLOAD_VIDEOS_PER_HOUR in .env change them.
  ['POST', /^\/uploads\/product-image\/?$/, (req) => (req._limitRole === 'buyer' || !req._limitRole ? Math.max(20, parseInt(process.env.UPLOAD_PHOTOS_PER_HOUR_BUYER, 10) || 100) : Math.max(100, parseInt(process.env.UPLOAD_PHOTOS_PER_HOUR, 10) || 3000)), 60 * MIN, 'photo uploads', 'account'],
  ['POST', /^\/uploads\/product-video\/?$/, Math.max(10, parseInt(process.env.UPLOAD_VIDEOS_PER_HOUR, 10) || 300), 60 * MIN, 'video uploads', 'account'],
];
// the signed-in account of a request (its token checked here; a bad or expired token counts as not signed in)
function accountOf(req) {
  if (req._limitAccount !== undefined) return req._limitAccount;
  let sub = null;
  const [scheme, token] = String(req.headers.authorization || '').split(' ');
  if (scheme === 'Bearer' && token) {
    try { const p = require('jsonwebtoken').verify(token, require('../config/env').env.jwtSecret); if (p && p.sub && p.purpose !== '2fa') { sub = String(p.sub); req._limitRole = p.role || null; } } catch (_) { sub = null; }
  }
  req._limitAccount = sub;
  return sub;
}
function emailOf(req) {
  const e = req.body && typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 200) : '';
  return e || null;
}
function keyFor(req, kind) {
  if (kind === 'account') { const a = accountOf(req); return a ? `u:${a}` : `ip:${req.ip}`; }
  if (kind === 'email') { const e = emailOf(req); return `ip:${req.ip}|e:${e || '-'}`; }
  return `ip:${req.ip}`;
}
const GUEST_LOOKUP = { tries: 30, window: 15 * MIN, name: 'order lookup' };

const hits = new Map();      // key -> [timestamps]
const off = () => process.env.RATE_LIMITS === 'off' || process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);

function tooMany(key, tries, windowMs, now) {
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= tries) { hits.set(key, list); return Math.ceil((windowMs - (now - list[0])) / 1000); }
  list.push(now);
  hits.set(key, list);
  return 0;
}

// patch-security-baseline: every address also has an overall limit on the API (pictures and /health are not counted): RATE_LIMIT_PER_MINUTE,
// 600 by default (10 a second on average; a busy shop page makes about 20-40). Phones behind one mobile network share an address, so it is generous.
const ALL_PER_MINUTE = () => Math.max(60, parseInt(process.env.RATE_LIMIT_PER_MINUTE, 10) || 600);      // per signed-in account
// patch-system-load-safe: requests that are not signed in share their address (a phone network, an office): a larger cap per address
const ALL_PER_MINUTE_IP = () => Math.max(ALL_PER_MINUTE(), parseInt(process.env.RATE_LIMIT_PER_MINUTE_IP, 10) || 3000);
const ownAddresses = { at: 0, set: new Set() };
const bare = (ip) => String(ip || '').replace(/^::ffff:/, '');
function isOwnAddress(ip) {
  const now = Date.now();
  if (now - ownAddresses.at > MIN) {
    const set = new Set(['127.0.0.1', '::1']);
    try { for (const list of Object.values(require('os').networkInterfaces())) for (const a of list || []) set.add(bare(a.address)); } catch (_) { /* keep loopback */ }
    for (const x of String(process.env.RATE_LIMIT_EXEMPT_IPS || '').split(',')) if (x.trim()) set.add(bare(x.trim()));
    ownAddresses.at = now; ownAddresses.set = set;
  }
  return ownAddresses.set.has(bare(ip));
}
function tooManyAnswer(req, res, wait, name) {
  require('../modules/security/log').logSecurityEvent(req, 'rate_limited', { detail: { limit: name } });
  res.set('Retry-After', String(wait));
  return res.status(429).json({ error: 'Too many tries. Please wait a few minutes and try again.', errorAr: 'محاولات كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.', code: 'rate_limited', retryAfterSeconds: wait });
}

function publicLimits(req, res, next) {
  if (off()) return next();
  const p = req.path;
  // patch-system-load-safe: uploads count too (they were left out of the general cap)
  if (!(p.startsWith('/uploads') && req.method === 'GET') && p !== '/health' && !isOwnAddress(req.ip)) {
    const account = accountOf(req);
    const waitAll = account ? tooMany(`all|u:${account}`, ALL_PER_MINUTE(), MIN, Date.now()) : tooMany(`all|ip:${req.ip}`, ALL_PER_MINUTE_IP(), MIN, Date.now());
    if (waitAll) return tooManyAnswer(req, res, waitAll, 'all requests');
  }
  const now = Date.now();
  let matched = false;
  for (const [m, re, tries, windowMs, name, kind] of RULES) {
    if (req.method !== m || !re.test(p)) continue;
    matched = true;
    const wait = tooMany(`${name}|${keyFor(req, kind)}`, typeof tries === 'function' ? tries(req) : tries, windowMs, now);      // tries may depend on the account (e.g. its role)
    if (wait) return tooManyAnswer(req, res, wait, name);
  }
  if (!matched && req.method === 'GET' && /^\/order\/[^/]+\/?$/.test(p) && req.query && req.query.guestEmail) {
    const wait = tooMany(`${GUEST_LOOKUP.name}|ip:${req.ip}`, GUEST_LOOKUP.tries, GUEST_LOOKUP.window, now);
    if (wait) return tooManyAnswer(req, res, wait, GUEST_LOOKUP.name);
  }
  return next();
}

setInterval(() => {
  const now = Date.now();
  for (const [k, list] of hits) { const keep = list.filter((t) => now - t < 60 * MIN); if (keep.length) hits.set(k, keep); else hits.delete(k); }
}, 10 * MIN).unref();

module.exports = { publicLimits, RULES, isOwnAddress };
