/**
 * Limits on repeated tries (no extra package): a script cannot guess passwords, codes, emails or promo codes thousands of times.
 * Counted per IP address (and per route) in the API's memory, so a restart clears them; with several API servers each counts its own.
 * Answer when over the limit: 429 { error, code: 'rate_limited' } with Retry-After (seconds).
 * Off when RATE_LIMITS=off in .env, and while the tests run (node --test / NODE_ENV=test).
 */
const MIN = 60 * 1000;
// [method, path pattern, tries, window, name]
const RULES = [
  ['POST', /^\/auth\/login(\/2fa)?\/?$/, 10, 15 * MIN, 'sign-in'],
  ['POST', /^\/auth\/signup\/?$/, 10, 60 * MIN, 'sign-up'],
  ['POST', /^\/auth\/(forgot-password|reset-password)\/?$/, 5, 15 * MIN, 'password reset'],
  ['POST', /^\/auth\/2fa\/(confirm|disable)\/?$/, 10, 15 * MIN, 'two-step code'],
  ['POST', /^\/user\/guest-claim\/?$/, 10, 60 * MIN, 'guest claim'],
  ['POST', /^\/quotations\/public\/[^/]+\/shares\/[^/]+\/?$/, 20, 60 * MIN, 'quotation share'],
  ['POST', /^\/proof\/[^/]+(\/attempt)?\/?$/, 20, 15 * MIN, 'delivery code'],
  ['POST', /^\/order\/?$/, 30, 60 * MIN, 'orders'],
  ['PATCH', /^\/cart\/[^/]+\/promo-code\/?$/, 20, 15 * MIN, 'promo code'],
  ['POST', /^\/(support|bug-reports)(\/.*)?$/, 20, 60 * MIN, 'messages'],
  ['POST', /^\/payment\/(?!aps\/(notify|return)\/?$)/, 20, 15 * MIN, 'payment'],      // the card company's answers (aps/notify, aps/return) are never limited
  ['POST', /^\/supplier-signup\/?$/, 5, 60 * MIN, 'supplier sign-up'],      // patch-supplier-signup
  ['POST', /^\/supplier-signup\/(verify|resend)\/?$/, 20, 15 * MIN, 'email code'],
];
// a guest looking up an order with its email (GET /order/:id?guestEmail=...)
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
const ALL_PER_MINUTE = () => Math.max(60, parseInt(process.env.RATE_LIMIT_PER_MINUTE, 10) || 600);
// patch-rate-limit-server: the storefront builds its pages ON the server, so all those requests reach the API from the server's own address,
// for every buyer at once. They are not counted in the overall limit (each buyer's own browser and phone still are, and the sign-in, order,
// code ... limits below still apply to everyone). "Own address" = this machine's network addresses (read once a minute) + RATE_LIMIT_EXEMPT_IPS.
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
  if (!p.startsWith('/uploads') && p !== '/health' && !isOwnAddress(req.ip)) {
    const waitAll = tooMany(`all|${req.ip}`, ALL_PER_MINUTE(), MIN, Date.now());
    if (waitAll) return tooManyAnswer(req, res, waitAll, 'all requests');
  }
  let rule = RULES.find(([m, re]) => req.method === m && re.test(p));
  let tries, windowMs, name;
  if (rule) [, , tries, windowMs, name] = rule;
  else if (req.method === 'GET' && /^\/order\/[^/]+\/?$/.test(p) && req.query && req.query.guestEmail) ({ tries, window: windowMs, name } = GUEST_LOOKUP);
  else return next();
  const wait = tooMany(`${name}|${req.ip}`, tries, windowMs, Date.now());
  if (!wait) return next();
  return tooManyAnswer(req, res, wait, name);
}

// old counts are dropped every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of hits) { const keep = list.filter((t) => now - t < 60 * MIN); if (keep.length) hits.set(k, keep); else hits.delete(k); }
}, 10 * MIN).unref();

module.exports = { publicLimits, RULES, isOwnAddress };
