// patch-moderation-everything: what Moderation needs now that every product a supplier adds comes to it, complete or not.
//   - missingOf(): what a product still misses before it can be approved (the minimum: price, category, part, photos, video when required).
//   - PATCH /catalog/products/:id/moderation-classify { category, part }: the admin fills in the category and part on the card.
//   - POST  /catalog/products/:id/ask-supplier { asks: [photos|price|video|category|other], note }: the product goes back to the supplier
//     (status 'draft') with what Leap asked for; when the supplier sends it, it comes back to Moderation marked "Supplier answered".
//   - GET   /catalog/asked: the products Leap asked about; POST /catalog/products/:id/remind: tell the supplier again.
//   - GET   /catalog/change-requests, POST /catalog/change-requests/:id/approve | reject { reason }: a supplier's change of price or
//     category/part on a live product (supplier/changeRequests.js), which buyers see only once an admin approves it.
const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');

const ASKS = ['photos', 'price', 'video', 'category', 'other'];
const ASK_TEXT = {
  photos: ['照片', 'photos'], price: ['价格', 'the price'], video: ['视频', 'the video'], category: ['分类和部件类型', 'the category and part'], other: ['其他信息', 'more information'],
};

async function requirementsOf(q = db) {
  const { rows } = await q.query('SELECT * FROM product_requirements WHERE id = 1');
  const r = rows[0] || {};
  return { minPhotos: r.photos_required === false ? 0 : Math.max(0, Number(r.min_photos) || 0), videoRequired: Boolean(r.video_required) };
}
/** What a product still misses before it can be approved. row: price, category, part, video_url. */
function missingOf(row, photoCount, req) {
  const out = [];
  if (!(Number(row.price) > 0)) out.push('price');
  if (!row.category) out.push('category');
  if (!row.part) out.push('part');
  if (Number(photoCount) < req.minPhotos) out.push('photos');
  if (req.videoRequired && !row.video_url) out.push('video');
  return out;
}
async function missingFor(productId, q = db) {
  const { rows: [p] } = await q.query(
    'SELECT p.price, p.category, p.part, p.video_url, (SELECT COUNT(*) FROM product_images i WHERE i.product_id = p.id)::int AS photos FROM products p WHERE p.id = $1',
    [productId]);
  if (!p) return null;
  return missingOf(p, p.photos, await requirementsOf(q));
}
const MISSING_TEXT = { price: 'a price', category: 'a category', part: 'a part', photos: 'the photos', video: 'a video' };
const missingSentence = (m) => `It still needs ${m.map((x) => MISSING_TEXT[x] || x).join(', ')} before it can be approved.`;

async function supplierUsers(supplierId, q = db) {
  const { rows } = await q.query("SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier'", [supplierId]);
  return rows.map((r) => r.id);
}
async function tellSupplier(supplierId, title, body) {
  try {
    const { createNotification } = require('../notifications/helpers');
    for (const id of await supplierUsers(supplierId)) await createNotification({ userId: id, type: 'supplier_message', title, body, linkType: null, linkId: null });
  } catch (e) { console.error('[moderation] could not tell the supplier:', e.message); }
}

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('moderation')];

// patch-moderation-classify: Leap's guess of the category and part from the product's name (the same guess as the supplier's file import),
// shown in the review window as "Use this". { state: found|many|none|set, category, categoryName, part, candidates: [{ category, categoryName, part }] }
router.get('/products/:id/moderation-suggest', ...admin, async (req, res, next) => {
  try {
    const { rows: [p] } = await db.query('SELECT name_zh, name, category, part FROM products WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
    if (!p) return res.status(404).json({ error: 'Product not found.' });
    if (p.category && p.part) return res.json({ state: 'set', category: p.category, part: p.part, candidates: [] });
    const g = (await require('../smartImport/categoryGuess').loadGuesser(db)).guess(p.name_zh || p.name || '');
    const ids = [...new Set([g.category, ...(g.candidates || []).map((c) => c.category)].filter(Boolean))];
    const { rows: cats } = ids.length ? await db.query('SELECT id, name_en FROM product_categories WHERE id = ANY($1::text[])', [ids]) : { rows: [] };
    const nameOf = (id) => (cats.find((c) => c.id === id) || {}).name_en || id;
    res.json({ state: g.state, category: g.category, categoryName: g.category ? nameOf(g.category) : null, part: g.part,
      candidates: (g.candidates || []).map((c) => ({ ...c, categoryName: nameOf(c.category) })) });
  } catch (err) { next(err); }
});

router.patch('/products/:id/moderation-classify', ...admin, async (req, res, next) => {
  try {
    const { category, part } = req.body || {};
    if (!category || !part) return res.status(400).json({ error: 'Choose the category and the part.' });
    const { tryMatchCategoryAndPart } = require('../supplier/productValidation');
    const m = await tryMatchCategoryAndPart(category, part, db);
    if (!m.category || !m.part) return res.status(400).json({ error: 'That part does not belong to that category.' });
    const { rows: [was] } = await db.query('SELECT name_zh, name, position FROM products WHERE id = $1', [req.params.id]);
    let position = null;      // patch-moderation-classify: the side the name says (左 右 前 后), if none is saved and the part takes it
    if (was && !was.position) { try { position = (await require('../smartImport/categoryGuess').loadGuesser(db)).position(was.name_zh || was.name || '', m.category, m.part); } catch { position = null; } }
    const { rows } = await db.query("UPDATE products SET category = $2, part = $3, position = COALESCE(position, $4) WHERE id = $1 AND status = 'translating' AND deleted_at IS NULL RETURNING id", [req.params.id, m.category, m.part, position]);
    if (!rows.length) return res.status(404).json({ error: 'This product is not waiting for review.' });
    await logAdminAction(req, 'product_classified', 'product', req.params.id, { category: m.category, part: m.part });
    res.json({ ok: true, category: m.category, part: m.part, missing: await missingFor(req.params.id) });
  } catch (err) { next(err); }
});

router.post('/products/:id/ask-supplier', ...admin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const asks = Array.isArray(b.asks) ? [...new Set(b.asks.filter((a) => ASKS.includes(a)))] : [];
    const note = typeof b.note === 'string' ? b.note.trim().slice(0, 500) : '';
    if (!asks.length) return res.status(400).json({ error: 'Choose what the supplier should send.' });
    if (asks.includes('other') && !note) return res.status(400).json({ error: 'Write what else the supplier should send.' });
    const { rows } = await db.query(
      `UPDATE products SET status = 'draft', asked_at = now(), asked_for = $2, ask_note = $3, supplier_answered_at = NULL
       WHERE id = $1 AND status = 'translating' AND deleted_at IS NULL RETURNING id, supplier_id, name_zh, name, oem_number`,
      [req.params.id, asks, note || null]);
    if (!rows.length) return res.status(404).json({ error: 'This product is not waiting for review.' });
    const p = rows[0];
    const zh = asks.map((a) => ASK_TEXT[a][0]).join('、'); const en = asks.map((a) => ASK_TEXT[a][1]).join(', ');
    await tellSupplier(p.supplier_id, `Leap 需要补充资料 · Leap needs more for a product`,
      `${p.name_zh || p.name || ''}${p.oem_number ? ` (OE ${p.oem_number})` : ''}：请补充${zh}。Please send ${en}.${note ? ` ${note}` : ''} 产品 › Leap 需要您补充 · Products › Leap asked you`);
    await logAdminAction(req, 'product_asked_supplier', 'product', req.params.id, { asks, note: note || null });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/products/:id/remind', ...admin, async (req, res, next) => {
  try {
    const { rows: [p] } = await db.query("SELECT id, supplier_id, name_zh, name, asked_for, ask_note FROM products WHERE id = $1 AND status = 'draft' AND asked_at IS NOT NULL", [req.params.id]);
    if (!p) return res.status(404).json({ error: 'Leap is not waiting for this supplier on this product.' });
    const asks = p.asked_for || [];
    await tellSupplier(p.supplier_id, '提醒：Leap 仍在等待您的资料 · Reminder from Leap',
      `${p.name_zh || p.name || ''}：请补充${asks.map((a) => (ASK_TEXT[a] || [a])[0]).join('、')}。Please send ${asks.map((a) => (ASK_TEXT[a] || [a, a])[1]).join(', ')}.${p.ask_note ? ` ${p.ask_note}` : ''}`);
    await db.query('UPDATE products SET asked_at = now() WHERE id = $1', [p.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.get('/asked', ...admin, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT p.id, p.name, p.name_zh, p.oem_number, p.price, p.currency_code, p.asked_at, p.asked_for, p.ask_note, s.name AS supplier_name,
              (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image
       FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.status = 'draft' AND p.asked_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY p.asked_at DESC LIMIT 200`);
    res.json({ items: rows.map((r) => ({ id: r.id, name: r.name, nameZh: r.name_zh, oemNumber: r.oem_number, price: r.price == null ? null : Number(r.price), currencyCode: r.currency_code,
      askedAt: r.asked_at, askedFor: r.asked_for || [], askNote: r.ask_note, supplierName: r.supplier_name, image: r.image })) });
  } catch (err) { next(err); }
});

// ---- a supplier's changes to a live product ----
router.get('/change-requests', ...admin, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT c.*, p.name, p.name_zh, p.oem_number, p.currency_code, p.status AS product_status, s.name AS supplier_name,
              (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image
       FROM product_change_requests c JOIN products p ON p.id = c.product_id LEFT JOIN suppliers s ON s.id = c.supplier_id
       WHERE c.status = 'waiting' AND p.deleted_at IS NULL ORDER BY c.updated_at ASC LIMIT 200`);
    res.json({ items: rows.map((r) => ({
      id: Number(r.id), productId: r.product_id, name: r.name, nameZh: r.name_zh, oemNumber: r.oem_number, currencyCode: r.currency_code, supplierName: r.supplier_name, image: r.image,
      price: r.new_price == null ? null : { from: Number(r.old_price), to: Number(r.new_price) },
      classification: r.new_category == null ? null : { from: { category: r.old_category, part: r.old_part }, to: { category: r.new_category, part: r.new_part } },
      sentAt: r.updated_at,
    })) });
  } catch (err) { next(err); }
});

router.post('/change-requests/:id/approve', ...admin, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: [c] } = await client.query("SELECT * FROM product_change_requests WHERE id = $1 AND status = 'waiting' FOR UPDATE", [req.params.id]);
    if (!c) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'This change is not waiting any more.' }); }
    if (c.new_category != null) {
      const { tryMatchCategoryAndPart } = require('../supplier/productValidation');
      const m = await tryMatchCategoryAndPart(c.new_category, c.new_part, client);
      if (!m.category || !m.part) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'That category and part no longer exist. Reject this change.' }); }
    }
    await client.query(
      `UPDATE products SET price = COALESCE($2, price), category = COALESCE($3, category), part = COALESCE($4, part) WHERE id = $1`,
      [c.product_id, c.new_price, c.new_category, c.new_part]);
    await client.query("UPDATE product_change_requests SET status = 'approved', decided_at = now(), decided_by = $2 WHERE id = $1", [c.id, req.user.sub]);
    await client.query('COMMIT');
    await logAdminAction(req, 'product_change_approved', 'product', c.product_id, { price: c.new_price == null ? null : [Number(c.old_price), Number(c.new_price)], category: c.new_category, part: c.new_part });
    const { rows: [p] } = await db.query('SELECT name_zh, name FROM products WHERE id = $1', [c.product_id]);
    await tellSupplier(c.supplier_id, 'Leap 已批准您的修改 · Leap approved your change', `${(p && (p.name_zh || p.name)) || ''}：您的修改已生效。Your change is live now.`);
    res.json({ ok: true });
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); next(err); } finally { client.release(); }
});

router.post('/change-requests/:id/reject', ...admin, async (req, res, next) => {
  try {
    const reason = typeof (req.body || {}).reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    if (!reason) return res.status(400).json({ error: 'Write why, for the supplier.' });
    const { rows: [c] } = await db.query(
      "UPDATE product_change_requests SET status = 'rejected', reason = $2, decided_at = now(), decided_by = $3 WHERE id = $1 AND status = 'waiting' RETURNING *",
      [req.params.id, reason, req.user.sub]);
    if (!c) return res.status(404).json({ error: 'This change is not waiting any more.' });
    await logAdminAction(req, 'product_change_rejected', 'product', c.product_id, { reason });
    const { rows: [p] } = await db.query('SELECT name_zh, name FROM products WHERE id = $1', [c.product_id]);
    await tellSupplier(c.supplier_id, 'Leap 未批准您的修改 · Leap did not approve your change', `${(p && (p.name_zh || p.name)) || ''}：${reason}`);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = { router, missingOf, missingFor, missingSentence, requirementsOf, ASKS };
