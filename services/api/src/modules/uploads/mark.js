// patch-photo-mark (protection Phase 2): the Leap mark on product photos. Admin > Photos > ⚙ Rules > "Leap mark on photos".
//
// The mark is added when a photo is SENT, never saved into it: the photos on the disk stay clean, and changing or turning off the mark changes
// every photo at once (the marked copies are kept on disk per setting, like the small copies, and sent with a one-day cache).
// Only PRODUCT photos get it (the files in product_images); category pictures, brand logos, backgrounds and review photos never do.
//   - the product page photo (up to 1,000 px), downloads and old links: marked.
//   - list photos (?w=480): marked when "on lists" is on; WhatsApp previews (?w=480&f=jpg): always marked.
//   - tiny photos (?w=120 / 240): never marked (the mark could not be read).
// patch-portal-clean-photos: the portals (admin, supplier, hub) show photos clean with a pass from GET /photo-mark/pass (a supplier: own products only).
// Clean (no mark): a signed-in admin or hub staff (Authorization), the admin's photo pages (a 24-hour pass ?k=, sent "private" so Cloudflare
// does not keep it), and Google's product feed: each photo link in the feed carries its own code (?g=), given only to a feed address with the key.
// Starts OFF: nothing changes until the admin chooses a mark and saves.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../../../db/pool');

let sharp = null;
try { sharp = require('sharp'); } catch { /* without sharp there is no mark */ }

const STYLES = ['off', 'corner', 'centre', 'tile'];
const SIZES = ['s', 'm', 'l'];
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const COLOURS = ['white', 'gold', 'edge'];      // patch-mark-colour: white, golden yellow, golden yellow with a dark edge (the middle and repeated marks)
class MarkError extends Error {}

// ---- settings (one row) ----
let cache = { at: 0, value: null };
function fromRow(r) {
  return {
    style: r && STYLES.includes(r.style) ? r.style : 'off', withUrl: Boolean(r && r.with_url), strength: r && Number.isInteger(r.strength) ? r.strength : 35,
    colour: r && COLOURS.includes(r.colour) ? r.colour : 'white',      // patch-mark-colour
    size: r && SIZES.includes(r.size) ? r.size : 'm', corner: r && CORNERS.includes(r.corner) ? r.corner : 'br', onLists: r ? r.on_lists !== false : true,
    version: r && Number.isInteger(r.version) ? r.version : 1, feedKey: r ? r.feed_key : null, secret: r ? r.secret : null,
    updatedAt: r ? r.updated_at : null, updatedBy: r ? r.updated_by : null,
  };
}
async function getMark({ fresh = false } = {}) {
  if (!fresh && cache.value && Date.now() - cache.at < 20 * 1000) return cache.value;
  let { rows } = await db.query('SELECT * FROM photo_mark WHERE id = 1');
  if (rows[0] && (!rows[0].secret || !rows[0].feed_key)) {      // the first time: this server makes its own secret and feed key
    ({ rows } = await db.query('UPDATE photo_mark SET secret = COALESCE(secret, $1), feed_key = COALESCE(feed_key, $2) WHERE id = 1 RETURNING *',
      [crypto.randomBytes(32).toString('hex'), crypto.randomBytes(18).toString('hex')]));
  }
  cache = { at: Date.now(), value: fromRow(rows[0]) };
  return cache.value;
}
function pick(v, list, name) { if (!list.includes(v)) throw new MarkError(`${name} must be one of: ${list.join(', ')}.`); return v; }
async function saveMark(b, adminId) {
  const now = await getMark({ fresh: true });
  const next = { ...now };
  if (b.style !== undefined) next.style = pick(b.style, STYLES, 'style');
  if (b.withUrl !== undefined) next.withUrl = Boolean(b.withUrl);
  if (b.strength !== undefined) { const n = Number(b.strength); if (!Number.isInteger(n) || n < 10 || n > 70) throw new MarkError('Strength must be a whole number from 10 to 70.'); next.strength = n; }
  if (b.size !== undefined) next.size = pick(b.size, SIZES, 'size');
  if (b.colour !== undefined) next.colour = pick(b.colour, COLOURS, 'colour');      // patch-mark-colour
  if (b.corner !== undefined) next.corner = pick(b.corner, CORNERS, 'corner');
  if (b.onLists !== undefined) next.onLists = Boolean(b.onLists);
  await db.query(
    `UPDATE photo_mark SET style = $1, with_url = $2, strength = $3, size = $4, corner = $5, on_lists = $6, colour = $8, version = version + 1, updated_at = now(), updated_by = $7 WHERE id = 1`,
    [next.style, next.withUrl, next.strength, next.size, next.corner, next.onLists, adminId || null, next.colour]);
  cache = { at: 0, value: null };
  return getMark({ fresh: true });
}
async function newFeedKey() {
  await db.query('UPDATE photo_mark SET feed_key = $1 WHERE id = 1', [crypto.randomBytes(18).toString('hex')]);
  cache = { at: 0, value: null };
  return getMark({ fresh: true });
}

// ---- codes ----
const sign = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('base64url');
/** The code a feed photo link carries (clean photo, this file only). */
const feedCode = (secret, rel) => sign(secret, `feed|${rel}`).slice(0, 22);
/** A pass for the admin's photo pages: clean photos for 24 hours. */
function makePass(secret, now = Date.now()) { const exp = Math.floor(now / 1000) + 24 * 3600; return `${exp}.${sign(secret, `pass|${exp}`).slice(0, 22)}`; }
function passOk(secret, k, now = Date.now()) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{22})$/.exec(String(k || ''));
  if (!m || Number(m[1]) * 1000 < now) return false;
  const want = sign(secret, `pass|${m[1]}`).slice(0, 22);
  return crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]));
}
// patch-portal-clean-photos: a supplier's pass (their portal): clean photos of their OWN products only, for 24 hours
function makeSupplierPass(secret, supplierId, now = Date.now()) {
  const exp = Math.floor(now / 1000) + 24 * 3600; const sid = Buffer.from(String(supplierId)).toString('base64url');
  return `${exp}.${sid}.${sign(secret, `spass|${exp}|${supplierId}`).slice(0, 22)}`;
}
function supplierPassOk(secret, k, now = Date.now()) {      // -> the supplier id, or null
  const m = /^(\d{10})\.([A-Za-z0-9_-]{1,80})\.([A-Za-z0-9_-]{22})$/.exec(String(k || ''));
  if (!m || Number(m[1]) * 1000 < now) return null;
  let sid; try { sid = Buffer.from(m[2], 'base64url').toString(); } catch { return null; }
  const want = sign(secret, `spass|${m[1]}|${sid}`).slice(0, 22);
  return crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[3])) ? sid : null;
}
function codeOk(secret, rel, g) {
  const want = feedCode(secret, rel); const got = String(g || '');
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

// ---- which files are product photos (refreshed every 2 minutes) ----
let productFiles = { at: 0, set: new Set(), owner: new Map(), loading: null };      // patch-portal-clean-photos: owner = the file's supplier
const relOf = (url) => { const m = /\/uploads(\/[^?#]+)/.exec(String(url || '')); return m ? m[1] : null; };
async function isProductPhoto(rel) {
  if (Date.now() - productFiles.at > 2 * 60 * 1000 && !productFiles.loading) {
    productFiles.loading = db.query('SELECT DISTINCT i.url, p.supplier_id FROM product_images i LEFT JOIN products p ON p.id = i.product_id').then(({ rows }) => {
      const owner = new Map();
      for (const r of rows) { const rel = relOf(r.url); if (rel && r.supplier_id && !owner.has(rel)) owner.set(rel, String(r.supplier_id)); }
      productFiles = { at: Date.now(), set: new Set(rows.map((r) => relOf(r.url)).filter(Boolean)), owner, loading: null };
    }).catch(() => { productFiles.loading = null; productFiles.at = Date.now() - 60 * 1000; });
  }
  if (!productFiles.at && productFiles.loading) await productFiles.loading;
  if (productFiles.set.has(rel)) return true;
  return askedNow(rel);      // patch-mark-new-photos: a photo added in the last 2 minutes is not in the list yet: ask the database
}
// patch-mark-new-photos: a photo just added to a product was sent WITHOUT the mark until the list above refreshed (up to 2 minutes), with the
// year-long cache, so Cloudflare kept that clean copy for buyers. Now a file not in the list is looked up at once (a "no" is remembered 20 s).
const notProduct = new Map();      // rel -> when the database said "not a product photo"
async function askedNow(rel) {
  const t = notProduct.get(rel);
  if (t && Date.now() - t < 20 * 1000) return false;
  try {
    const { rows } = await db.query(
      `SELECT p.supplier_id FROM product_images i LEFT JOIN products p ON p.id = i.product_id
       WHERE i.url = $1 OR right(i.url, length($1)) = $1 LIMIT 1`, [`/uploads${rel}`]);
    if (rows.length) {
      productFiles.set.add(rel);
      if (rows[0].supplier_id && !productFiles.owner.has(rel)) productFiles.owner.set(rel, String(rows[0].supplier_id));
      notProduct.delete(rel);
      return true;
    }
  } catch { return false; }
  if (notProduct.size > 5000) notProduct.clear();
  notProduct.set(rel, Date.now());
  return false;
}
/** patch-mark-new-photos: a photo file under a day old that is not a product photo YET (being added in a portal, not saved): sent with a
 *  2-minute cache instead of a year, so once it becomes a product photo the marked one reaches buyers (and Cloudflare) at once. */
function shortCacheIfNew(src, res) {
  try {
    if (Date.now() - fs.statSync(src).mtimeMs > 24 * 3600 * 1000) return;
    const wh = res.writeHead;
    res.writeHead = function writeHead(...a) { if (!/private/.test(String(res.getHeader('Cache-Control') || ''))) res.setHeader('Cache-Control', 'public, max-age=120'); return wh.apply(this, a); };
  } catch { /* no file: as before */ }
}

// ---- drawing the mark ----
const logos = () => require('./markLogos');
async function rawOf(input, width, height) {
  const { data, info } = await sharp(input).resize({ width, height, fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}
function faded({ data, info }, alpha, black = false) {
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) { if (black) { out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; } out[i + 3] = Math.round(out[i + 3] * alpha); }
  return { input: out, raw: { width: info.width, height: info.height, channels: 4 } };
}
async function blurred(layer, sigma) {
  const { data, info } = await sharp(layer.input, { raw: layer.raw }).blur(Math.max(0.3, sigma)).raw().toBuffer({ resolveWithObject: true });
  return { input: data, raw: { width: info.width, height: info.height, channels: 4 } };
}
const within = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
const OVERLAYS = new Map();      // settings + photo size -> the layers (most photos are 1000 x 1000 or 480 px)

/** The layers that draw the mark on a photo of W x H. small: a list photo (the corner logo is a bit bigger there). */
async function overlaysFor(m, W, H, small) {
  const key = `${m.version}|${m.style}|${m.withUrl}|${m.strength}|${m.size}|${m.corner}|${m.colour}|${W}x${H}|${small}`;
  if (OVERLAYS.has(key)) return OVERLAYS.get(key);
  const o = m.strength / 100; const side = Math.min(W, H); const all = logos(); const out = [];
  // patch-mark-colour: the lettering and the address in the chosen colour; the shadow under them is lighter for gold and none for the dark edge
  const L = { circle: all.circle, white: m.colour === 'gold' ? all.gold : m.colour === 'edge' ? all.goldEdge : all.white, url: m.colour === 'gold' ? all.urlGold : m.colour === 'edge' ? all.urlGoldEdge : all.url };
  const shade = m.colour === 'gold' ? 0.6 : m.colour === 'edge' ? 0 : 1;
  if (m.style === 'corner') {
    const d = within(side * { s: 0.13, m: 0.17, l: 0.22 }[m.size] * (small ? 1.2 : 1), 16, side);
    const margin = within(side * 0.035, 2, side); const a = Math.min(1, o + 0.3);
    const logo = await rawOf(L.circle, d, d);
    const left = m.corner[1] === 'l' ? margin : W - margin - d; const top = m.corner[0] === 't' ? margin : H - margin - d;
    out.push({ ...(await blurred(faded(logo, 0.35 * a, true), d * 0.03)), left: within(left + 1, 0, W - d), top: within(top + 2, 0, H - d) });
    out.push({ ...faded(logo, a), left, top });
    if (m.withUrl) {
      const uh = within(d * 0.2, 6, H); const meta = await sharp(L.url).metadata(); const uw = within(meta.width * uh / meta.height, 10, W);
      const url = await rawOf(L.url, uw, uh); const gap = within(d * 0.1, 2, W);
      const ux = m.corner[1] === 'l' ? left + d + gap : left - gap - uw; const uy = top + Math.round((d - uh) / 2);
      if (ux >= 0 && ux + uw <= W) {
        if (shade) out.push({ ...(await blurred(faded(url, 0.55 * a * shade, true), uh * 0.08)), left: ux, top: within(uy + 1, 0, H - uh) });
        out.push({ ...faded(url, a), left: ux, top: uy });
      }
    }
  } else if (m.style === 'centre') {
    const meta = await sharp(L.white).metadata();
    const lw = within(W * { s: 0.46, m: 0.62, l: 0.8 }[m.size], 20, W); const lh = within(meta.height * lw / meta.width, 10, H);
    const logo = await rawOf(L.white, lw, lh);
    const urlH = m.withUrl ? within(lh * 0.16, 6, H) : 0; const total = lh + (urlH ? Math.round(urlH * 1.6) : 0);
    const left = Math.round((W - lw) / 2); const top = Math.round((H - total) / 2);
    if (shade) out.push({ ...(await blurred(faded(logo, 0.6 * o * shade, true), lw * 0.006)), left: within(left + 1, 0, W - lw), top: within(top + 2, 0, H - lh) });
    out.push({ ...faded(logo, o), left, top });
    if (urlH) {
      const um = await sharp(L.url).metadata(); const uw = within(um.width * urlH / um.height, 10, W); const url = await rawOf(L.url, uw, urlH);
      const ux = Math.round((W - uw) / 2); const uy = top + lh + Math.round(urlH * 0.6);
      if (shade) out.push({ ...(await blurred(faded(url, 0.4 * o * shade, true), urlH * 0.06)), left: ux, top: within(uy + 1, 0, H - urlH) });
      out.push({ ...faded(url, o), left: ux, top: uy });
    }
  } else if (m.style === 'tile') {
    const meta = await sharp(L.white).metadata();
    const lw = within(W * { s: 0.2, m: 0.27, l: 0.35 }[m.size], 16, W); const lh = within(meta.height * lw / meta.width, 8, H);
    const logo = await rawOf(L.white, lw, lh);
    const rot = async (layer) => {
      const { data, info } = await sharp(layer.input, { raw: layer.raw }).rotate(-24, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
      return { input: data, raw: { width: info.width, height: info.height, channels: 4 }, w: info.width, h: info.height };
    };
    const shadeL = await rot(await blurred(faded(logo, 0.45 * o * 0.75 * (shade || 0.001), true), lw * 0.008)); const mark = await rot(faded(logo, o * 0.75));
    const cw = Math.round(mark.w * 1.35); const rh = Math.round(mark.h * 1.15);
    const cell = await sharp({ create: { width: cw, height: rh * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([
        { input: shadeL.input, raw: shadeL.raw, left: 1, top: 2 }, { input: mark.input, raw: mark.raw, left: 0, top: 0 },
        { input: shadeL.input, raw: shadeL.raw, left: Math.round(cw / 2) - Math.round(mark.w / 2) + 1, top: rh + 2, blend: 'over' },
        { input: mark.input, raw: mark.raw, left: Math.round(cw / 2) - Math.round(mark.w / 2), top: rh },
      ].filter((x) => x.left + x.raw.width <= cw && x.top + x.raw.height <= rh * 2 && x.left >= 0))
      .png().toBuffer();
    out.push({ input: cell, tile: true, left: 0, top: 0 });
  }
  if (OVERLAYS.size > 40) OVERLAYS.clear();
  OVERLAYS.set(key, out);
  return out;
}

/** A marked copy of the photo at src, at most `max` px on its longest side. Returns the encoded buffer. */
async function drawMarked(src, max, m, { small = false, jpg = false } = {}) {
  const { data, info } = await sharp(src, { failOn: 'error' }).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const layers = await overlaysFor(m, info.width, info.height, small);
  let img = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).composite(layers);
  img = jpg ? img.flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }) : img.webp({ quality: 85, effort: 4 });
  return img.toBuffer();
}

// ---- the middleware, before the small copies and the 1,000 px cap ----
const UPLOAD_DIR = path.join(__dirname, '../../../uploads');
const CACHE_DIR = process.env.THUMB_CACHE_DIR || path.join(__dirname, '../../../thumb-cache');
const PHOTO = /^\/(?!p\/)[A-Za-z0-9._\/-]+\.(png|jpe?g|webp)$/i;
const MAKING = new Map();
function privately(res) {      // a clean photo for staff: never kept by Cloudflare or shared caches
  const wh = res.writeHead;
  res.writeHead = function writeHead(...a) { res.setHeader('Cache-Control', 'private, max-age=3600'); return wh.apply(this, a); };
}
async function marked(req, res, next) {
  try {
    if (!sharp || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
    let rel;
    try { rel = decodeURIComponent(req.path); } catch { return next(); }
    if (!PHOTO.test(rel) || rel.includes('..')) return next();
    const m = await getMark();
    if (!m.secret) return next();
    if (req.query.g !== undefined) return codeOk(m.secret, rel, req.query.g) ? next() : res.status(404).end();      // Google's feed: clean
    if (req.query.k !== undefined && passOk(m.secret, req.query.k)) { privately(res); return next(); }      // the admin's photo pages: clean
    if (req.query.k !== undefined) {      // patch-portal-clean-photos: a supplier's own product photos, in their portal: clean
      const sid = supplierPassOk(m.secret, req.query.k);
      if (sid) { await isProductPhoto(rel); const owner = productFiles.owner.get(rel); if (!owner || owner === sid) { privately(res); return next(); } }
    }
    if (m.style === 'off') return next();
    const w = req.query.w !== undefined ? Number(req.query.w) : null;
    const jpg = req.query.f === 'jpg';
    if (w === 120 || w === 240) return next();      // tiny photos: never marked
    if (w === 480 && !m.onLists && !jpg) return next();
    if (require('./thumbs').staffAsking(req)) return next();
    if (!(await isProductPhoto(rel))) { if (rel.startsWith('/') && !rel.includes('..')) shortCacheIfNew(path.join(UPLOAD_DIR, rel), res); return next(); }      // patch-mark-new-photos
    const src = path.join(UPLOAD_DIR, rel);
    if (!src.startsWith(UPLOAD_DIR + path.sep)) return next();
    let st;
    try { st = fs.statSync(src); } catch { return next(); }
    if (!st.isFile()) return next();
    const max = w === 480 ? 480 : require('./thumbs').PUBLIC_MAX;
    const name = crypto.createHash('sha1').update(`${rel}|${st.size}|${st.mtimeMs}|${max}|${jpg}`).digest('hex');
    const out = path.join(CACHE_DIR, `mark${m.version}`, name.slice(0, 2), `${name}.${jpg ? 'jpg' : 'webp'}`);
    const send = () => {
      res.set('Cache-Control', 'public, max-age=86400');      // one day: a new mark reaches every buyer within a day (or at once after a Cloudflare purge)
      res.type(jpg ? 'image/jpeg' : 'image/webp');
      if (req.query.download !== undefined) res.attachment(`${path.basename(rel).replace(/\.[^.]+$/, '')}.${jpg ? 'jpg' : 'webp'}`);
      res.sendFile(out, (err) => { if (err && !res.headersSent) res.status(404).end(); });
    };
    if (fs.existsSync(out)) return send();
    let job = MAKING.get(out);
    if (!job) {
      job = (async () => {
        const buf = await drawMarked(src, max, m, { small: w === 480, jpg });
        fs.mkdirSync(path.dirname(out), { recursive: true });
        const tmp = `${out}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, buf); fs.renameSync(tmp, out);
      })();
      MAKING.set(out, job);
      job.then(() => MAKING.delete(out), () => MAKING.delete(out));
    }
    return job.then(send, (e) => {
      console.warn('[photo mark] could not draw the mark:', rel, e.message);
      res.set('Cache-Control', 'no-store');
      res.status(503).end();      // never the clean photo to a buyer while the mark is on
    });
  } catch (e) {
    console.warn('[photo mark]', e.message);
    return next();
  }
}

// ---- routes: /photo-mark ----
const router = express.Router();
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const admin = [requireAuth, requireRole('admin'), requirePageAccess('products')];
const shown = (m, req) => {
  const site = (process.env.STOREFRONT_URL || 'https://beta.leapautoparts.com').replace(/\/+$/, '');
  return { style: m.style, withUrl: m.withUrl, strength: m.strength, size: m.size, corner: m.corner, onLists: m.onLists, colour: m.colour, savedAt: m.updatedAt,
    feeds: { en: `${site}/feeds/google.xml?key=${m.feedKey}`, ar: `${site}/feeds/google-ar.xml?key=${m.feedKey}` } };
};
router.get('/admin', ...admin, async (req, res, next) => { try { res.json(shown(await getMark({ fresh: true }), req)); } catch (e) { next(e); } });
router.patch('/admin', ...admin, async (req, res, next) => {
  try {
    const m = await saveMark(req.body || {}, req.user.sub);
    try { await require('../audit/helpers').logAdminAction(req, 'photo_mark', 'settings', 'photo_mark', { style: m.style, withUrl: m.withUrl, strength: m.strength, size: m.size, corner: m.corner, onLists: m.onLists, colour: m.colour }); } catch { /* best-effort */ }
    res.json(shown(m, req));
  } catch (e) { if (e instanceof MarkError) return res.status(400).json({ error: e.message }); next(e); }
});
router.post('/admin/new-key', ...admin, async (req, res, next) => {
  try {
    const m = await newFeedKey();
    try { await require('../audit/helpers').logAdminAction(req, 'photo_mark_new_feed_key', 'settings', 'photo_mark', {}); } catch { /* best-effort */ }
    res.json(shown(m, req));
  } catch (e) { next(e); }
});
// a preview of settings not saved yet, on a product photo (?photo=/uploads/...; default: the newest product photo)
router.get('/admin/preview', ...admin, async (req, res, next) => {
  try {
    if (!sharp) return res.status(503).json({ error: 'Photos cannot be drawn on this server.' });
    const now = await getMark();
    const q = req.query;
    const m = { ...now, version: `p${Date.now() % 100000}`, style: STYLES.includes(q.style) ? q.style : now.style, withUrl: q.withUrl === '1', size: SIZES.includes(q.size) ? q.size : now.size,
      corner: CORNERS.includes(q.corner) ? q.corner : now.corner, strength: within(Number(q.strength) || now.strength, 10, 70), colour: COLOURS.includes(q.colour) ? q.colour : now.colour };
    let rel = relOf(q.photo);
    if (!rel) { const r = await db.query('SELECT url FROM product_images ORDER BY id DESC LIMIT 1'); rel = r.rows[0] ? relOf(r.rows[0].url) : null; }
    if (!rel || !PHOTO.test(rel) || rel.includes('..')) return res.status(404).json({ error: 'No product photo to show yet.' });
    const src = path.join(UPLOAD_DIR, rel);
    if (!src.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(src)) return res.status(404).json({ error: 'That photo is not on this server.' });
    const small = q.list === '1';
    const buf = m.style === 'off' || (small && q.onLists === '0')
      ? await sharp(src).rotate().resize({ width: small ? 480 : 1000, height: small ? 480 : 1000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer()
      : await drawMarked(src, small ? 480 : 1000, m, { small });
    res.set('Cache-Control', 'no-store').type('image/webp').send(buf);
  } catch (e) { next(e); }
});
// the pass for the admin's photo pages (clean photos for 24 hours)
router.get('/admin/pass', ...admin, async (req, res, next) => {
  try { const m = await getMark(); res.set('Cache-Control', 'no-store').json({ pass: m.secret ? makePass(m.secret) : null }); } catch (e) { next(e); }
});
// patch-portal-clean-photos: the pass for every portal (admin, hub staff: all photos; a supplier: their own products' photos)
router.get('/pass', requireAuth, requireRole('admin', 'hub_staff', 'supplier'), async (req, res, next) => {
  try {
    const m = await getMark();
    res.set('Cache-Control', 'no-store');
    if (!m.secret) return res.json({ pass: null });
    if (req.user.role === 'supplier') return res.json({ pass: req.user.supplierId ? makeSupplierPass(m.secret, req.user.supplierId) : null });
    res.json({ pass: makePass(m.secret) });
  } catch (e) { next(e); }
});
// the website's feed asks for the clean links of its photos; only with the right key
router.post('/feed-links', express.json({ limit: '5mb' }), async (req, res, next) => {
  try {
    const m = await getMark();
    const key = String((req.body && req.body.key) || '');
    if (!m.feedKey || key.length !== m.feedKey.length || !crypto.timingSafeEqual(Buffer.from(key), Buffer.from(m.feedKey))) return res.status(403).json({ error: 'Wrong key.' });
    const urls = Array.isArray(req.body.urls) ? req.body.urls.slice(0, 100000) : [];
    res.set('Cache-Control', 'no-store').json({
      links: urls.map((u) => {
        const s = String(u || ''); const rel = relOf(s);
        return rel && PHOTO.test(rel) ? `${s.split('#')[0]}${s.includes('?') ? '&' : '?'}g=${feedCode(m.secret, rel)}` : s;
      }),
    });
  } catch (e) { next(e); }
});

const _forTests = { reset() { cache = { at: 0, value: null }; productFiles = { at: 0, set: new Set(), owner: new Map(), loading: null }; notProduct.clear(); OVERLAYS.clear(); } };
module.exports = { marked, router, getMark, saveMark, newFeedKey, makePass, passOk, makeSupplierPass, supplierPassOk, feedCode, codeOk, drawMarked, MarkError, _forTests };
