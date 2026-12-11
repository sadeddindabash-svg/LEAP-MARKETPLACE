// patch-visitors: POST /visitors/track. The store website and the app send what a visitor did, a few things at a time, ONLY after the visitor
// accepted the notice ("We count visits..."). Nothing here can stop a page or a purchase: a bad item is skipped, never an error for the buyer.
// Stored (migration 193): the random visitor id of the device, the signed-in buyer (buyers only), what they did, the country and city of their
// internet address (looked up here with geoip-lite, which works offline: no Google, nothing sent anywhere), the device and where the visit came from.
// The internet address itself is never stored.
const geoip = require('geoip-lite');

const KINDS = new Set(['page', 'search', 'product', 'cart', 'share', 'share_open', 'checkout', 'order']);
const PLATFORMS = new Set(['web', 'android', 'ios']);
const SOURCES = new Set(['google', 'bing', 'facebook', 'instagram', 'tiktok', 'snapchat', 'x', 'youtube', 'whatsapp', 'telegram', 'share', 'email', 'ads', 'other', 'direct']);
const CHANNELS = new Set(['sheet', 'copy', 'whatsapp', 'telegram', 'facebook', 'x', 'email', 'sms', 'other']);
const MAX_EVENTS = 25;
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|telegrambot|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|node-fetch|axios/i;

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : null);
const visitorIdOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v);

/** "Android app", "iPhone app", or the phone/computer and browser from the browser's description of itself (user agent). */
function deviceOf(platform, ua) {
  if (platform === 'android') return 'Android app';
  if (platform === 'ios') return 'iPhone app';
  const s = String(ua || '');
  const os = /iPad/.test(s) ? 'iPad' : /iPhone|iPod/.test(s) ? 'iPhone' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows'
    : /Mac OS X|Macintosh/.test(s) ? 'Mac' : /CrOS/.test(s) ? 'Chromebook' : /Linux/.test(s) ? 'Linux' : 'Other';
  const browser = /MicroMessenger/i.test(s) ? 'WeChat' : /SamsungBrowser/.test(s) ? 'Samsung Internet' : /Edg\//.test(s) ? 'Edge'
    : /OPR\/|Opera/.test(s) ? 'Opera' : /Firefox\/|FxiOS/.test(s) ? 'Firefox' : /CriOS|Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Browser';
  return `${os}, ${browser}`;
}

/** The four kinds on the Overview: Android app, iPhone app, Phone browser, Computer. */
function deviceGroup(device) {
  const d = String(device || '');
  if (d === 'Android app' || d === 'iPhone app') return d;
  return /^(iPhone|iPad|Android)\b/.test(d) ? 'Phone browser' : 'Computer';
}

function placeOf(ip) {
  try {
    const plain = String(ip || '').replace(/^::ffff:/, '');
    const g = plain ? geoip.lookup(plain) : null;
    if (!g) return { country: null, city: null };
    return { country: g.country ? String(g.country).toUpperCase().slice(0, 2) : null, city: g.city ? String(g.city).slice(0, 80) : null };
  } catch (_) { return { country: null, city: null }; }
}

/** Checks one item; null when it can't be used. `now` and the item's own time: a time up to 10 minutes old is kept (sent a little late), else now. */
function cleanEvent(e, now) {
  if (!e || typeof e !== 'object' || !KINDS.has(e.kind)) return null;
  let at = now;
  const t = typeof e.at === 'string' || typeof e.at === 'number' ? new Date(e.at) : null;
  if (t && !Number.isNaN(t.getTime()) && t <= now && now - t < 10 * 60 * 1000) at = t;
  const quantity = Number.isInteger(e.quantity) && e.quantity > 0 && e.quantity < 10000 ? e.quantity : null;
  const out = {
    kind: e.kind, path: text(e.path, 300), title: text(e.title, 200), query: text(e.query, 120),
    productId: text(e.productId == null ? null : String(e.productId), 80), orderId: text(e.orderId == null ? null : String(e.orderId), 80),
    channel: CHANNELS.has(e.channel) ? e.channel : null, quantity, at,
  };
  if ((out.kind === 'product' || out.kind === 'cart' || out.kind === 'share' || out.kind === 'share_open') && !out.productId) return null;
  if (out.kind === 'search' && !out.query) return null;
  if (out.kind === 'page' && !out.path) return null;
  return out;
}

/** Saves what one request sent. Answers how many items were kept. */
async function saveVisit(db, { body, user, ip, userAgent }) {
  if (!body || typeof body !== 'object' || !visitorIdOk(body.visitorId) || !Array.isArray(body.events)) return 0;
  const platform = PLATFORMS.has(body.platform) ? body.platform : 'web';
  if (platform === 'web' && BOTS.test(String(userAgent || ''))) return 0;
  const now = new Date();
  const events = body.events.slice(0, MAX_EVENTS).map((e) => cleanEvent(e, now)).filter(Boolean);
  if (events.length === 0) return 0;
  const userId = user && user.role === 'buyer' && user.sub ? String(user.sub) : null;      // admins, suppliers and hub staff are never counted as buyers
  const { country, city } = placeOf(ip);
  const device = deviceOf(platform, userAgent);
  const source = SOURCES.has(body.source) ? body.source : null;
  const cols = ['visitor_id', 'user_id', 'kind', 'path', 'title', 'query', 'product_id', 'order_id', 'channel', 'quantity', 'country', 'city', 'platform', 'device', 'source', 'created_at'];
  const params = [];
  const rows = events.map((e) => {
    const vals = [body.visitorId, userId, e.kind, e.path, e.title, e.query, e.productId, e.orderId, e.channel, e.quantity, country, city, platform, device, source, e.at.toISOString()];
    const marks = vals.map((v) => { params.push(v); return `$${params.length}`; });
    return `(${marks.join(', ')})`;
  });
  await db.query(`INSERT INTO visitor_events (${cols.join(', ')}) VALUES ${rows.join(', ')}`, params);
  return events.length;
}

module.exports = { saveVisit, cleanEvent, deviceOf, deviceGroup, placeOf, KINDS, SOURCES };
