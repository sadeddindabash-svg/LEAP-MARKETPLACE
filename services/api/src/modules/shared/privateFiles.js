/**
 * patch-security-fixes-2 (item 6 of the security review): files only certain people may see -- a supplier's business license and the
 * delivery proof photos (the buyer's door, who received the parcel). They used to sit in the public uploads folder, where anyone with the
 * link could open them for ever. Now:
 *  - they are kept in services/api/private-uploads (NOT served as a folder); the database keeps "private:<file name>";
 *  - whoever is allowed to see one (the admin, the supplier its own license, the buyer their own parcel's proof) gets a signed link
 *    /uploads/p/<file>?e=<expiry>&s=<signature>, valid LINK_HOURS; anyone else, or later, gets 404. The links are made by the API for
 *    the people it already lets see the data, so who may see a file does not change -- only that a copied link stops working.
 *  - files already in the public folder are moved on start (moveExisting), once; their old public links stop working.
 * Cloud storage (S3/R2): files there keep their cloud links as before (make that bucket private in its own settings).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { env } = require('../../config/env');

const PUBLIC_DIR = path.join(__dirname, '../../../uploads');
const PRIVATE_DIR = path.join(__dirname, '../../../private-uploads');
const LINK_HOURS = 12;
const NAME = /^[A-Za-z0-9._-]{1,200}$/;

const sign = (name, expires) => crypto.createHmac('sha256', `private-files:${env.jwtSecret}`).update(`${name}|${expires}`).digest('hex').slice(0, 32);
const ensureDir = () => { if (!fs.existsSync(PRIVATE_DIR)) fs.mkdirSync(PRIVATE_DIR, { recursive: true }); };

/** The file name behind a stored value or a link ("private:x", "/uploads/x", "/uploads/p/x?..."), or null. Used to compare two values. */
function key(value) {
  if (typeof value !== 'string') return null;
  let m = /^private:([A-Za-z0-9._-]+)$/.exec(value) || /^\/uploads\/p\/([A-Za-z0-9._-]+)(\?.*)?$/.exec(value) || /^\/uploads\/([A-Za-z0-9._-]+)$/.exec(value);
  return m ? m[1] : value;
}

/** A signed link the API hands out, back to "private:<name>" (only when the signature is right and not expired); else null. */
function fromLink(value) {
  if (typeof value !== 'string') return null;
  const m = /^\/uploads\/p\/([A-Za-z0-9._-]+)\?e=(\d+)&s=([0-9a-f]{32})$/.exec(value);
  if (!m) return null;
  return m[3] === sign(m[1], m[2]) ? `private:${m[1]}` : null;
}

/** Moves a just-uploaded public file ("/uploads/x") into the private folder: returns "private:x". Anything else is returned as it is. */
function makePrivate(value) {
  if (typeof value !== 'string') return value;
  const back = fromLink(value);
  if (back) return back;
  const m = /^\/uploads\/([A-Za-z0-9._-]+)$/.exec(value);
  if (!m) return value;
  const from = path.join(PUBLIC_DIR, m[1]);
  const to = path.join(PRIVATE_DIR, m[1]);
  ensureDir();
  if (fs.existsSync(to)) { if (fs.existsSync(from)) fs.unlinkSync(from); return `private:${m[1]}`; }      // patch-race-fixes: never leave a public copy
  if (!fs.existsSync(from)) return value;      // not on this server (e.g. a test value): left as it is
  try { fs.renameSync(from, to); } catch { fs.copyFileSync(from, to); fs.unlinkSync(from); }
  return `private:${m[1]}`;
}

/** Saves bytes straight into the private folder (delivery proof photos): returns "private:<name>". */
function savePrivate(name, bytes) {
  if (!NAME.test(name)) throw new Error('bad private file name');
  ensureDir();
  fs.writeFileSync(path.join(PRIVATE_DIR, name), bytes);
  return `private:${name}`;
}

/** What to send to someone allowed to see it: "private:x" -> a signed link for LINK_HOURS; anything else unchanged. */
function viewUrl(value) {
  if (typeof value !== 'string') return value;
  let m = /^private:([A-Za-z0-9._-]+)$/.exec(value);
  // patch-alipay-code-link: a bare file name (an Alipay payment code saved without "private:") is a private file too, when it is one
  // in the private folder: it gets a signed link like the others. Anything else stays as it is.
  if (!m && /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/.test(value) && /\.[A-Za-z0-9]{2,5}$/.test(value)) {
    try { if (fs.statSync(path.join(PRIVATE_DIR, value)).isFile()) m = [value, value]; } catch { /* not a private file */ }
  }
  if (!m) return value;
  // patch-hub-checkout-fixes: the same link for 6 hours. A new link every second made every portal, the website and the app download the photo again on
  // each refresh (the proof of delivery kept loading). It ends with the 6-hour block it was made in, plus LINK_HOURS: valid 12 to 18 hours.
  const BLOCK = 6 * 3600;
  const expires = String((Math.floor(Date.now() / 1000 / BLOCK) + 1) * BLOCK + LINK_HOURS * 3600);
  return `/uploads/p/${m[1]}?e=${expires}&s=${sign(m[1], expires)}`;
}

// GET /uploads/p/<name>?e=&s=  -- the file, only with a valid, unexpired signature (404 otherwise, so nothing tells whether it exists).
const router = express.Router();
router.get('/:name', (req, res) => {
  const { name } = req.params;
  const { e, s } = req.query || {};
  const notFound = () => res.status(404).json({ error: 'Not found' });
  if (!NAME.test(name) || !/^\d+$/.test(String(e || '')) || typeof s !== 'string') return notFound();
  if (Number(e) < Date.now() / 1000) return notFound();
  const expected = sign(name, String(e));
  if (s.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected))) return notFound();
  const file = path.join(PRIVATE_DIR, name);
  if (!fs.existsSync(file)) return notFound();
  res.set('Cache-Control', 'private, max-age=3600');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
  return res.sendFile(file);
});

/** On start: files of licenses and delivery proofs still in the public folder go to the private one (once; safe to repeat). */
async function moveExisting(db) {
  const jobs = [
    ['supplier_verification', 'supplier_id', 'license_photo_url'],
    ['delivery_proofs', 'id', 'photo_url'],
    ['delivery_attempts', 'id', 'photo_url'],
  ];
  let moved = 0;
  for (const [table, id, col] of jobs) {
    const { rows } = await db.query(`SELECT ${id} AS id, ${col} AS url FROM ${table} WHERE ${col} LIKE '/uploads/%'`);
    for (const r of rows) {
      const after = makePrivate(r.url);
      if (after !== r.url) { await db.query(`UPDATE ${table} SET ${col} = $1 WHERE ${id} = $2`, [after, r.id]); moved++; }
    }
  }
  if (moved) console.log(`[private files] moved ${moved} license / delivery proof photo(s) out of the public uploads folder`);
  return moved;
}

module.exports = { key, fromLink, makePrivate, savePrivate, viewUrl, router, moveExisting, PRIVATE_DIR };
