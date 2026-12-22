// patch-photo-thumbs: small copies of photos for lists.  GET /uploads/<photo>.png?w=240  sends a WebP copy whose longest side is 240 px.
// Only the sizes in SIZES are made (nobody can make the server create endless copies). Each copy is made once with sharp, kept on disk in
// THUMB_CACHE_DIR (default services/api/thumb-cache) and sent with the same year-long "immutable" cache as the photos (a photo's address never
// changes its content). Private files (/uploads/p/...) and downloads (?download=1) are never touched. If sharp is missing, the photo is not
// found, or a copy cannot be made, the request simply goes on to the original photo, so a photo never goes missing.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let sharp = null;
try { sharp = require('sharp'); } catch (e) { console.warn('[thumbs] sharp is not installed: lists get the full photos'); }

const SIZES = new Set([120, 240, 480]);
const UPLOAD_DIR = path.join(__dirname, '../../../uploads');
const CACHE_DIR = process.env.THUMB_CACHE_DIR || path.join(__dirname, '../../../thumb-cache');
const MAX_SOURCE = 40 * 1024 * 1024;      // a bigger file is sent as it is
const PHOTO = /^\/(?!p\/)[A-Za-z0-9._\/-]+\.(png|jpe?g|webp)$/i;
const MAKING = new Map();      // copy file -> promise, so one copy is made once even when many lists ask at the same moment

// patch-leap-decides-share: ?f=jpg makes a JPEG copy instead of WebP: link previews (WhatsApp and others) do not all show WebP photos
async function makeCopy(src, out, w, jpg = false) {
  const tmp = `${out}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    const img = sharp(src, { failOn: 'error' }).rotate()
      .resize({ width: w, height: w, fit: 'inside', withoutEnlargement: true });
    await (jpg ? img.flatten({ background: '#ffffff' }).jpeg({ quality: 80, mozjpeg: true }) : img.webp({ quality: 78, effort: 4 }))
      .toFile(tmp);
    fs.renameSync(tmp, out);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* none */ }
    throw e;
  }
}

function thumbs(req, res, next) {
  if (!sharp || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
  const w = Number(req.query.w);
  if (!SIZES.has(w) || req.query.download !== undefined) return next();
  const jpg = req.query.f === 'jpg';
  let rel;
  try { rel = decodeURIComponent(req.path); } catch { return next(); }
  if (!PHOTO.test(rel) || rel.includes('..')) return next();
  const src = path.join(UPLOAD_DIR, rel);
  if (!src.startsWith(UPLOAD_DIR + path.sep)) return next();
  let st;
  try { st = fs.statSync(src); } catch { return next(); }
  if (!st.isFile() || st.size > MAX_SOURCE) return next();
  const name = crypto.createHash('sha1').update(`${rel}|${st.size}|${st.mtimeMs}`).digest('hex');
  const out = path.join(CACHE_DIR, String(w), name.slice(0, 2), `${name}.${jpg ? 'jpg' : 'webp'}`);
  const send = () => {
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(jpg ? 'image/jpeg' : 'image/webp');
    res.sendFile(out, { maxAge: 31536000000, immutable: true }, (err) => { if (err && !res.headersSent) next(); });
  };
  if (fs.existsSync(out)) return send();
  let job = MAKING.get(out);
  if (!job) {
    job = (async () => { fs.mkdirSync(path.dirname(out), { recursive: true }); await makeCopy(src, out, w, jpg); })();
    MAKING.set(out, job);
    job.then(() => MAKING.delete(out), () => MAKING.delete(out));
  }
  job.then(send, (e) => {
    console.warn('[thumbs] could not make a small copy, sending the photo:', rel, e.message);
    res.set('Cache-Control', 'public, max-age=3600');      // the original under this address only for an hour, so a later try can make the copy
    next();
  });
}

// patch-photo-public-cap (protection step 3): buyers never get the full stored photo. Any other request for a photo under /uploads (no ?w size above,
// ?download=1, a size not in SIZES, an old link) gets a copy whose longest side is at most PUBLIC_MAX px (1,000 by default, patch-photo-cap-1000:
// the size of Leap's finished photos, and above Google Shopping's 500 px minimum; PHOTO_PUBLIC_MAX_PX in .env, 480 to 1,600). A photo already
// that small is sent as it is (Leap's finished photos are 1,000 px). The copy is WebP (it keeps
// transparency), made once and kept on disk like the small copies. Admins and hub staff who send their sign-in get the full file.
// The photo pipeline, imports and every server job read the files from the disk, so they still use the full photos.
const PUBLIC_MAX = Math.min(1600, Math.max(480, parseInt(process.env.PHOTO_PUBLIC_MAX_PX, 10) || 1000));      // patch-photo-cap-1000
const SMALL = new Map();      // photo|size|time -> true when it is already within PUBLIC_MAX (no copy needed)
function staffAsking(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return false;
  try {
    const p = require('jsonwebtoken').verify(h.slice(7), require('../../config/env').env.jwtSecret);
    return Boolean(p && p.sub && p.purpose !== '2fa' && (p.role === 'admin' || p.role === 'hub_staff'));
  } catch { return false; }
}
function capped(req, res, next) {
  if (!sharp || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
  let rel;
  try { rel = decodeURIComponent(req.path); } catch { return next(); }
  if (!PHOTO.test(rel) || rel.includes('..')) return next();
  if (staffAsking(req)) return next();
  const src = path.join(UPLOAD_DIR, rel);
  if (!src.startsWith(UPLOAD_DIR + path.sep)) return next();
  let st;
  try { st = fs.statSync(src); } catch { return next(); }
  if (!st.isFile()) return next();
  const key = `${rel}|${st.size}|${st.mtimeMs}`;
  if (SMALL.has(key)) return next();
  const name = crypto.createHash('sha1').update(key).digest('hex');
  const out = path.join(CACHE_DIR, `max${PUBLIC_MAX}`, name.slice(0, 2), `${name}.webp`);
  const send = () => {
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type('image/webp');
    if (req.query.download !== undefined) res.attachment(`${path.basename(rel).replace(/\.[^.]+$/, '')}.webp`);
    res.sendFile(out, { maxAge: 31536000000, immutable: true }, (err) => { if (err && !res.headersSent) res.status(404).end(); });
  };
  if (fs.existsSync(out)) return send();
  let job = MAKING.get(out);
  if (!job) {
    job = (async () => {
      const meta = await sharp(src, { failOn: 'none' }).metadata();
      const w = meta.autoOrient ? meta.autoOrient.width : meta.width; const h = meta.autoOrient ? meta.autoOrient.height : meta.height;
      if (!(w > 0 && h > 0)) throw new Error('not a picture');
      if (Math.max(w, h) <= PUBLIC_MAX) return 'small';
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const tmp = `${out}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      try {
        await sharp(src, { failOn: 'error' }).rotate().resize({ width: PUBLIC_MAX, height: PUBLIC_MAX, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85, effort: 4 }).toFile(tmp);
        fs.renameSync(tmp, out);
      } catch (e) {
        try { fs.unlinkSync(tmp); } catch { /* none */ }
        throw e;
      }
      return 'copy';
    })();
    MAKING.set(out, job);
    job.then(() => MAKING.delete(out), () => MAKING.delete(out));
  }
  job.then((what) => {
    if (what === 'small') { if (SMALL.size > 50000) SMALL.clear(); SMALL.set(key, true); return next(); }
    return send();
  }, (e) => {
    // never the full photo to a buyer: if no copy can be made, the photo is not sent (the next try makes it)
    console.warn('[photos] could not make the public copy:', rel, e.message);
    res.set('Cache-Control', 'no-store');
    res.status(503).end();
  });
}

module.exports = { thumbs, capped, SIZES, PUBLIC_MAX, staffAsking };      // patch-photo-mark: staffAsking for the mark
