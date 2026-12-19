// patch-product-photos: mounted at /product-photos
//   Admin (Products page access):  GET /admin/overview · GET|PUT /admin/rules · GET /admin/check · POST /admin/check/:id { action: approve | keep | ask }
//   Supplier:                      GET /supplier (its photos that are too small) · POST /supplier/:id/replace (multipart "photo")
const express = require('express');
const multer = require('multer');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { getRules, saveRules, RulesError } = require('./rules');
const { modelsStatus, onnxAvailable } = require('./models');
const { savePhoto, tellSupplier } = require('./queue');

let sharp; try { sharp = require('sharp'); } catch { sharp = null; }
const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('products')];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

router.get('/admin/overview', ...admin, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT status, COUNT(*)::int AS n FROM product_photo_jobs GROUP BY status');
    const counts = Object.fromEntries(rows.map((r) => [r.status, r.n]));
    const { rows: [s] } = await db.query("SELECT ROUND(AVG(seconds)::numeric, 1) AS avg FROM (SELECT seconds FROM product_photo_jobs WHERE seconds > 0 ORDER BY updated_at DESC LIMIT 200) x");
    const { rows: [left] } = await db.query('SELECT COUNT(*)::int AS n FROM product_images pi WHERE NOT EXISTS (SELECT 1 FROM product_photo_jobs j WHERE j.image_id = pi.id)');
    res.json({ counts, notScanned: left.n, avgSeconds: s.avg == null ? null : Number(s.avg), models: { ...modelsStatus(), runtime: onnxAvailable() } });
  } catch (err) { next(err); }
});

router.get('/admin/rules', ...admin, async (req, res, next) => {
  try { res.json(await getRules()); } catch (err) { next(err); }
});
router.put('/admin/rules', ...admin, require('../auth/middleware').requireFunction(['allProducts', 'requirements']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const before = await getRules();
    const saved = await saveRules(req.body, req.user && req.user.sub);
    await logAdminAction(req, 'product_photo_rules_updated', 'settings', 'product_photos', { before, after: saved });
    res.json(saved);
  } catch (err) {
    if (err instanceof RulesError) return res.status(400).json({ error: err.message });
    next(err);
  }
});

/** one card per photo (a photo used by several products is decided once) */
router.get('/admin/check', ...admin, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT DISTINCT ON (j.original_url) j.id, j.original_url, j.improved_url, j.framed_url, j.notes, j.enlarged, j.width, j.height, j.product_id, p.name AS product_name, p.oem_number,
              s.name AS supplier_name, (SELECT COUNT(*)::int FROM product_photo_jobs k WHERE k.original_url = j.original_url AND k.status = 'check') AS uses, j.updated_at
       FROM product_photo_jobs j JOIN products p ON p.id = j.product_id LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE j.status = 'check' AND p.deleted_at IS NULL ORDER BY j.original_url, j.id LIMIT 300`);
    rows.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    res.json({ items: rows.map((r) => ({ id: Number(r.id), originalUrl: r.original_url, improvedUrl: r.improved_url, framedUrl: r.framed_url, notes: r.notes || [], enlarged: r.enlarged == null ? null : Number(r.enlarged),
      width: r.width, height: r.height, productId: r.product_id, productName: r.product_name, oe: r.oem_number, supplierName: r.supplier_name, uses: r.uses })) });
  } catch (err) { next(err); }
});

router.post('/admin/check/:id', ...admin, require('../auth/middleware').requireFunction(['allProducts', 'photoCheck']) /* patch-team-functions-2 */, async (req, res, next) => {
  const action = (req.body || {}).action;
  if (!['approve', 'keep', 'ask'].includes(action)) return res.status(400).json({ error: 'action must be approve, keep or ask' });
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: [job] } = await client.query("SELECT * FROM product_photo_jobs WHERE id = $1 AND status = 'check' FOR UPDATE", [req.params.id]);
    if (!job) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'This photo was already decided, or it is gone' }); }
    const status = action === 'approve' ? 'done' : action === 'keep' ? 'kept' : 'asked';
    const { rows: jobs } = await client.query(
      `UPDATE product_photo_jobs SET status = $2, decided_by = $3, decided_at = now(), updated_at = now() WHERE original_url = $1 AND status = 'check' RETURNING image_id, supplier_id`,
      [job.original_url, status, req.user && req.user.sub ? String(req.user.sub) : null]);
    const newUrl = action === 'approve' ? job.improved_url : action === 'keep' ? job.framed_url : null;
    if (newUrl) await client.query('UPDATE product_images SET url = $1 WHERE id = ANY($2) AND url = $3', [newUrl, jobs.map((j) => j.image_id), job.original_url]);
    await client.query('COMMIT');
    await logAdminAction(req, `product_photo_${action}`, 'product', job.product_id, { photos: jobs.length });
    if (action === 'ask') {
      for (const sid of [...new Set(jobs.map((j) => j.supplier_id).filter(Boolean))]) {
        const { rows: [c] } = await db.query("SELECT COUNT(*)::int AS n FROM product_photo_jobs WHERE supplier_id = $1 AND status IN ('tiny', 'asked')", [sid]);
        await tellSupplier(sid, c.n).catch(() => {});
      }
    }
    res.json({ ok: true, status, photos: jobs.length });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally { client.release(); }
});

// ---------- supplier ----------
const supplier = [requireAuth, requireRole('supplier')];
router.get('/supplier', ...supplier, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT j.id, j.original_url, j.width, j.height, j.status, j.notes, p.id AS product_id, p.name, p.oem_number FROM product_photo_jobs j JOIN products p ON p.id = j.product_id
       WHERE j.supplier_id = $1 AND j.status IN ('tiny', 'asked') AND p.deleted_at IS NULL ORDER BY j.updated_at DESC LIMIT 500`, [req.user.supplierId]);
    const { rows: [done] } = await db.query("SELECT COUNT(*)::int AS n FROM product_photo_jobs WHERE supplier_id = $1 AND status IN ('done', 'kept')", [req.user.supplierId]);
    const rules = await getRules();
    res.json({ improved: done.n, minPx: Math.max(rules.tinyPx, 100), goodPx: 800,
      items: rows.map((r) => ({ id: Number(r.id), url: r.original_url, width: r.width, height: r.height, reason: r.status === 'asked' ? 'asked' : (r.notes || []).includes('no part found') ? 'nopart' : 'small',
        productId: r.product_id, name: r.name, oe: r.oem_number })) });
  } catch (err) { next(err); }
});

router.post('/supplier/:id/replace', ...supplier, upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose a photo' });
    if (!sharp) return res.status(503).json({ error: 'Photos cannot be read on this server' });
    const { rows: [job] } = await db.query("SELECT * FROM product_photo_jobs WHERE id = $1 AND supplier_id = $2 AND status IN ('tiny', 'asked')", [req.params.id, req.user.supplierId]);
    if (!job) return res.status(404).json({ error: 'This photo is not waiting for a new one' });
    let meta;
    try { meta = await sharp(req.file.buffer, { failOn: 'error' }).rotate().metadata(); } catch { return res.status(400).json({ error: 'This file is not a photo Leap can read (use JPG, PNG or WebP)' }); }
    const rules = await getRules();
    const w = meta.autoOrient ? meta.autoOrient.width : meta.width; const h = meta.autoOrient ? meta.autoOrient.height : meta.height;
    const min = Math.max(rules.tinyPx, 100);
    if (!w || !h || Math.min(w, h) < min) return res.status(400).json({ error: `This photo is ${w} × ${h}. It must be at least ${min} × ${min}; 800 × 800 or more is best.`, code: 'too_small', width: w, height: h });
    const body = await sharp(req.file.buffer).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
    const url = await savePhoto(body);
    const { rowCount } = await db.query('UPDATE product_images SET url = $1 WHERE id = $2', [url, job.image_id]);
    if (rowCount === 0) return res.status(404).json({ error: 'This product photo was removed' });
    await db.query(
      `UPDATE product_photo_jobs SET original_url = $2, improved_url = NULL, framed_url = NULL, status = 'waiting', notes = '[]'::jsonb, removed_text = 0, enlarged = NULL,
              width = NULL, height = NULL, attempts = 0, error = NULL, urgent = true, decided_by = NULL, decided_at = NULL, updated_at = now() WHERE id = $1`, [job.id, url]);
    res.json({ ok: true, url, width: w, height: h });
  } catch (err) { next(err); }
});

module.exports = router;
