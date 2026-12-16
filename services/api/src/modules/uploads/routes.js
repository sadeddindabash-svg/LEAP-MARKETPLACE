const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const { imageSize } = require('image-size');
const { getVideoDurationInSeconds } = require('get-video-duration');
const { shrinkVideo, hasFfmpeg } = require('./shrinkVideo');      // patch-video-compress
// Photos are made smaller when they arrive (patch-photo-shrink): the longest side at most 1600 px, WebP, turned the right way up, and
// the hidden details removed (camera, date, GPS location). About ten times less storage, and pages load much faster on phones.
// Needs the "sharp" package (npm install sharp in services/api); without it photos are kept as uploaded, as before.
let sharp = null;
try { sharp = require('sharp'); } catch (e) { console.warn('[uploads] sharp is not installed: photos are kept as uploaded (run: npm install sharp in services/api)'); }
const SHRINK_LONGEST_SIDE_PX = 1600;
const SHRINK_WEBP_QUALITY = 82;
const { requireAuth, requireRole } = require('../auth/middleware');
const { isCloudStorageConfigured, uploadToCloud } = require('../storage/client');
const db = require('../../../db/pool');

/**
 * Product image upload — SUP-011-ish ("mandatory 3 high-quality photos").
 *
 * REAL CLOUD STORAGE, confirmed generic (works with AWS S3, Cloudflare
 * R2, or DigitalOcean Spaces — all speak the same S3 API, see
 * services/api/src/modules/storage/client.js for the full real
 * implementation and the real discussion behind building this
 * generically rather than committing to one provider). When real cloud
 * credentials are configured, uploads go there and the real returned
 * URL is a real cloud URL. When they aren't, this HONESTLY falls back
 * to the original local-disk behavior — local disk already worked
 * before this pass, so an unconfigured cloud setup doesn't break real
 * uploads, it just means they're not yet durable/scalable the way real
 * cloud storage would make them.
 *
 * "High-quality" is enforced as a real, checkable rule (minimum pixel
 * dimensions), not just accepted on faith — see MIN_DIMENSION_PX below.
 */
const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '../../../uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MIN_DIMENSION_PX = 800; // shortest side must be at least this many pixels
const MIN_PRODUCT_PHOTO_PX = 100; // patch-supplier-photos-100: a supplier's product photo (single product, bulk rows, Excel photos)
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(), // buffer in memory first so we can validate dimensions before writing to disk
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error(`Unsupported file type: ${file.mimetype}. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`));
    }
    cb(null, true);
  },
});

// POST /uploads/product-image  (multipart/form-data, field name "image")
// Also used by hub staff for shipment-inspection evidence photos, by
// buyers for real review photos (migration 031), and by admins for
// real vehicle-brand and product-category photos (migration 046) --
// not just supplier product photos. The actual work here (validate
// dimensions/type, save, return a URL) is identical regardless of
// which real-world thing the photo is evidence of.
router.post('/product-image', requireAuth, requireRole('supplier', 'hub_staff', 'buyer', 'admin'), (req, res, next) => {
  upload.single('image')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No image file provided (expected field name "image")' });

    let dimensions;
    try {
      dimensions = imageSize(req.file.buffer);
    } catch (e) {
      return res.status(400).json({ error: 'Could not read image dimensions — file may be corrupt or not a real image' });
    }

    const shortestSide = Math.min(dimensions.width, dimensions.height);
    // patch-supplier-photos-100 (patch-bulk-no-years): a supplier's product photo (purpose=product) needs only 100 px on its shortest side; every other photo keeps its rule
    const minPx = req.query && req.query.purpose === 'product' && req.user && ['supplier', 'admin'].includes(req.user.role) ? MIN_PRODUCT_PHOTO_PX
      : req.query && ['logo', 'avatar'].includes(req.query.purpose) ? 200 : MIN_DIMENSION_PX;      // patch-flags-simple: + a profile photo      // patch-supplier-search-logo: a supplier's logo needs 200 px
    if (shortestSide < minPx) {
      return res.status(400).json({
        error: `Image resolution too low (${dimensions.width}x${dimensions.height}). Shortest side must be at least ${minPx}px.`,
      });
    }

    // the photo as it will be kept: shrunk to WebP when sharp is there, else as uploaded
    let body = req.file.buffer, mimetype = req.file.mimetype, width = dimensions.width, height = dimensions.height;
    if (sharp) {
      try {
        const { data, info } = await sharp(req.file.buffer, { failOn: 'error' })
          .rotate()                                                                   // the right way up (from the phone's orientation flag)
          .resize({ width: SHRINK_LONGEST_SIDE_PX, height: SHRINK_LONGEST_SIDE_PX, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: SHRINK_WEBP_QUALITY })                                     // keeps transparency (logos, brand photos)
          .toBuffer({ resolveWithObject: true });                                     // no metadata copied: camera, date and GPS are gone
        body = data; mimetype = 'image/webp'; width = info.width; height = info.height;
      } catch (shrinkErr) {
        return res.status(400).json({ error: 'Could not read this image: the file may be damaged. Please try another photo.' });
      }
    }
    const ext = mimetype === 'image/png' ? '.png' : mimetype === 'image/webp' ? '.webp' : '.jpg';
    const filename = `${crypto.randomBytes(16).toString('hex')}${ext}`;

    if (isCloudStorageConfigured()) {
      try {
        const url = await uploadToCloud(body, filename, mimetype);
        return res.status(201).json({ url, width, height, storage: 'cloud' });
      } catch (cloudErr) {
        // Real cloud upload failure (bad credentials, bucket doesn't
        // exist, network issue) -- honestly fall back to local disk
        // rather than losing the upload entirely.
        console.error('Cloud storage upload failed, falling back to local disk:', cloudErr.message);
      }
    }

    fs.writeFileSync(path.join(UPLOAD_DIR, filename), body);
    res.status(201).json({ url: `/uploads/${filename}`, width, height, storage: 'local' });
  });
});

// ---------------- Video upload ----------------
// Confirmed with the person: exactly one product video, max 8 seconds
// by default but admin-configurable (see product_requirements,
// migration 071) -- this endpoint is the real, authoritative check
// (a client-side check also happens in the browser first, for fast
// feedback before a slow upload even starts, but that check alone
// could be bypassed, so this server-side check is the one that
// actually can't be).

const MAX_VIDEO_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB -- generous for an 8s mobile clip
const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_VIDEO_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error(`Unsupported video type: ${file.mimetype}. Allowed: ${ALLOWED_VIDEO_MIME_TYPES.join(', ')}`));
    }
    cb(null, true);
  },
});

// POST /uploads/product-video  (multipart/form-data, field name "video")
router.post('/product-video', requireAuth, requireRole('supplier', 'admin'), (req, res, next) => {
  videoUpload.single('video')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No video file provided (expected field name "video")' });

    // getVideoDurationInSeconds needs a real local file path (or
    // stream/URL), not a raw in-memory buffer -- confirmed directly
    // from its own README before using it, not guessed. Written to a
    // real temp file, always cleaned up afterward regardless of
    // whether validation passes or fails.
    const ext = req.file.mimetype === 'video/webm' ? '.webm' : req.file.mimetype === 'video/quicktime' ? '.mov' : '.mp4';
    const tempPath = path.join(os.tmpdir(), `${crypto.randomBytes(16).toString('hex')}${ext}`);
    fs.writeFileSync(tempPath, req.file.buffer);

    let durationSeconds;
    try {
      const { rows } = await db.query('SELECT max_video_duration_seconds FROM product_requirements WHERE id = 1');
      const maxDuration = rows[0]?.max_video_duration_seconds ?? 8;

      durationSeconds = await getVideoDurationInSeconds(tempPath);
      if (durationSeconds > maxDuration) {
        return res.status(400).json({
          error: `Video is too long (${durationSeconds.toFixed(1)}s). Must be ${maxDuration} seconds or less.`,
        });
      }
    } catch (e) {
      return res.status(400).json({ error: 'Could not read video duration — file may be corrupt or not a real video' });
    } finally {
      fs.unlinkSync(tempPath);
    }

    // patch-video-compress: the video is made web-sized (720p, starts playing at once): a 37 MB phone clip becomes about 2 MB.
    // If that fails (or makes it bigger), it is kept as uploaded, as before.
    let outBuffer = req.file.buffer; let outExt = ext; let outMime = req.file.mimetype;
    if (hasFfmpeg()) {
      const id = crypto.randomBytes(12).toString('hex');
      const inP = path.join(os.tmpdir(), `${id}-in${ext}`); const outP = path.join(os.tmpdir(), `${id}-out.mp4`);
      try {
        fs.writeFileSync(inP, req.file.buffer);
        await shrinkVideo(inP, outP);
        const small = fs.readFileSync(outP);
        if (small.length > 0 && small.length < req.file.buffer.length) { outBuffer = small; outExt = '.mp4'; outMime = 'video/mp4'; }
      } catch (e) {
        console.warn('[uploads] video kept as uploaded (could not make it smaller):', e.message);
      } finally {
        for (const p of [inP, outP]) { try { fs.unlinkSync(p); } catch (x) { /* gone */ } }
      }
    }
    const filename = `${crypto.randomBytes(16).toString('hex')}${outExt}`;

    if (isCloudStorageConfigured()) {
      try {
        const url = await uploadToCloud(outBuffer, filename, outMime);
        return res.status(201).json({ url, durationSeconds, storage: 'cloud' });
      } catch (cloudErr) {
        console.error('Cloud storage upload failed, falling back to local disk:', cloudErr.message);
      }
    }

    fs.writeFileSync(path.join(UPLOAD_DIR, filename), outBuffer);      // patch-video-compress: the web-sized video
    res.status(201).json({ url: `/uploads/${filename}`, durationSeconds, storage: 'local' });
  });
});

module.exports = router;
