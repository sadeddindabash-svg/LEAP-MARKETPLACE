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

// patch-moderation-classify: Leap's guess of the category and part from the product's name, from Admin > Categories (each part's Chinese
// and English name), the words Leap learned (from suppliers' files and from the admin's choices here) and Leap's built-in car-part words.
// patch-moderation-guess: an honest guess. "found" = the name says exactly that part (or an admin chose it before for the same words);
// "close" = part of the name matches nothing in the list (装饰罩, 镜片…): up to 3 parts of the list that share the most of the name, to check;
// "none" = nothing close. { state, category, categoryName, part, candidates: [{ category, categoryName, part, nameZh }], words }
const GENERIC = /(总成|总承|组件|原厂|原装|正品|适用|配件|全新|一个|一只|一对|单个|套装|左|右|前|后|上|下|侧|内|外)/g;
const longestCommon = (a, b) => {      // the longest run of characters both names share
  let best = 0;
  for (let i = 0; i < a.length; i += 1) for (let j = 0; j < b.length; j += 1) { let k = 0; while (a[i + k] && a[i + k] === b[j + k]) k += 1; if (k > best) best = k; }
  return best;
};
async function guessFor(name) {
  const { loadGuesser, coreWords } = require('../smartImport/categoryGuess');
  const g = (await loadGuesser(db)).guess(name || '');
  const core = coreWords(name || '');
  const han = core.replace(/[^\u4e00-\u9fff]/g, '');
  const { rows: parts } = await db.query('SELECT p.category_id, p.name_en, p.name_zh, c.name_en AS category_name FROM category_parts p JOIN product_categories c ON c.id = p.category_id');
  const ranked = han.length < 2 ? [] : parts
    .map((p) => { const zh = String(p.name_zh || '').replace(GENERIC, ''); const n = longestCommon(han, zh); return { p, n, fill: zh.length ? n / zh.length : 0 }; })
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n || b.fill - a.fill)
    .slice(0, 3)
    .map(({ p }) => ({ category: p.category_id, categoryName: p.category_name, part: p.name_en, nameZh: p.name_zh }));
  const named = (c, part) => { const p = parts.find((x) => x.category_id === c && x.name_en === part); return p ? { category: c, categoryName: p.category_name, part, nameZh: p.name_zh } : null; };
  if (g.state === 'found') {
    const hit = named(g.category, g.part);
    // what the name says beyond the words found (and beyond the part's own Chinese name): 雾灯装饰罩 -> 装饰罩 = another part, so only "close"
    let left = han.replace(g.key || '', '').replace(GENERIC, '');
    const own = String((hit && hit.nameZh) || '').replace(GENERIC, '');      // words of the part's own name are not "more"
    for (let k = Math.min(left.length, own.length); k >= 2; k -= 1) for (let i = 0; i + k <= own.length; i += 1) left = left.split(own.slice(i, i + k)).join('');
    if (g.source === 'learned' || left.length < 2) return { state: 'found', ...hit, candidates: [], words: core };
    const candidates = [hit, ...ranked].filter(Boolean).filter((c, i, a) => a.findIndex((x) => x.category === c.category && x.part === c.part) === i).slice(0, 3);
    return { state: 'close', category: null, categoryName: null, part: null, candidates, words: core };
  }
  const many = (g.candidates || []).map((c) => named(c.category, c.part)).filter(Boolean);
  const candidates = [...many, ...ranked].filter((c, i, a) => a.findIndex((x) => x.category === c.category && x.part === c.part) === i).slice(0, 3);
  return { state: candidates.length ? 'close' : 'none', category: null, categoryName: null, part: null, candidates, words: core };
}
/** the admin's choice for these words: the next product with the same name is "found" (an admin's choice wins over a supplier's) */
async function learn(name, category, part) {
  const words = require('../smartImport/categoryGuess').coreWords(name || '');
  if (!words || words.length < 2) return;
  await db.query(
    `INSERT INTO category_words (words, category_id, part_name, learned_by) VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (words) DO UPDATE SET category_id = EXCLUDED.category_id, part_name = EXCLUDED.part_name, supplier_id = NULL, learned_by = 'admin', updated_at = now()`,
    [words, category, part]);
}
router.get('/products/:id/moderation-suggest', ...admin, async (req, res, next) => {
  try {
    const { rows: [p] } = await db.query('SELECT name_zh, name, category, part FROM products WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
    if (!p) return res.status(404).json({ error: 'Product not found.' });
    if (p.category && p.part) return res.json({ state: 'set', category: p.category, part: p.part, candidates: [] });
    res.json(await guessFor(p.name_zh || p.name || ''));
  } catch (err) { next(err); }
});

async function classify(req, res, category, part) {      // patch-moderation-guess: used by "Add this part to Categories" too

    const { tryMatchCategoryAndPart } = require('../supplier/productValidation');
    const m = await tryMatchCategoryAndPart(category, part, db);
    if (!m.category || !m.part) return res.status(400).json({ error: 'That part does not belong to that category.' });
    const { rows: [was] } = await db.query('SELECT name_zh, name, position FROM products WHERE id = $1', [req.params.id]);
    let position = null;      // patch-moderation-classify: the side the name says (左 右 前 后), if none is saved and the part takes it
    if (was && !was.position) { try { position = (await require('../smartImport/categoryGuess').loadGuesser(db)).position(was.name_zh || was.name || '', m.category, m.part); } catch { position = null; } }
    const { rows } = await db.query("UPDATE products SET category = $2, part = $3, position = COALESCE(position, $4) WHERE id = $1 AND status = 'translating' AND deleted_at IS NULL RETURNING id", [req.params.id, m.category, m.part, position]);
    if (!rows.length) return res.status(404).json({ error: 'This product is not waiting for review.' });
    await logAdminAction(req, 'product_classified', 'product', req.params.id, { category: m.category, part: m.part });
    try { await learn(was && (was.name_zh || was.name), m.category, m.part); } catch (e) { console.error('[moderation] could not learn the words (non-fatal):', e.message); }      // patch-moderation-guess
    res.json({ ok: true, category: m.category, part: m.part, missing: await missingFor(req.params.id) });
}
router.patch('/products/:id/moderation-classify', ...admin, async (req, res, next) => {
  try {
    const { category, part } = req.body || {};
    if (!category || !part) return res.status(400).json({ error: 'Choose the category and the part.' });
    await classify(req, res, category, part);
  } catch (err) { next(err); }
});

// patch-moderation-guess: a part Admin > Categories does not have yet, added from the review window (the same rules as Categories: English and
// Arabic names, the weight and package size for shipping), with its Chinese name so the guess finds it from now on; the product gets it.
const POSITIONS = ['Universal', 'Left; Right', 'Front; Rear', 'Front-Left; Front-Right; Rear-Left; Rear-Right'];
const SHIP = [['weightKg', 99999], ['lengthCm', 999999], ['widthCm', 999999], ['heightCm', 999999]];
router.post('/products/:id/moderation-new-part', ...admin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const t = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const nameEn = t(b.nameEn, 80); const nameAr = t(b.nameAr, 80); const nameZh = t(b.nameZh, 40);
    if (!b.category || !nameEn || !nameAr || !nameZh) return res.status(400).json({ error: 'The category and the English, Arabic and Chinese names are needed.' });
    if (!POSITIONS.includes(b.positions)) return res.status(400).json({ error: 'Choose the sides this part comes in.' });
    const ship = {};
    for (const [f, max] of SHIP) { const n = Number(b[f]); if (!Number.isFinite(n) || n <= 0 || n > max) return res.status(400).json({ error: 'The weight and the package size are needed (numbers above zero).' }); ship[f] = n; }
    const { rows: [cat] } = await db.query('SELECT id FROM product_categories WHERE id = $1', [b.category]);
    if (!cat) return res.status(400).json({ error: 'Category not found.' });
    const { rows: dup } = await db.query('SELECT 1 FROM category_parts WHERE category_id = $1 AND lower(btrim(name_en)) = lower($2)', [b.category, nameEn]);
    if (dup.length) return res.status(409).json({ error: `This category already has a part called "${nameEn}": choose it from the list.` });
    const id = `part_${Date.now()}_${require('crypto').randomBytes(3).toString('hex')}`;
    const { rows: [{ n }] } = await db.query('SELECT COALESCE(max(sort_order), 0) + 1 AS n FROM category_parts WHERE category_id = $1', [b.category]);
    await db.query(
      `INSERT INTO category_parts (id, category_id, name_en, name_ar, name_zh, sort_order, allowed_positions, weight_kg, length_cm, width_cm, height_cm)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [id, b.category, nameEn, nameAr, nameZh, n, b.positions, ship.weightKg, ship.lengthCm, ship.widthCm, ship.heightCm]);
    await logAdminAction(req, 'part_created', 'part', id, { nameEn, categoryId: b.category, from: 'moderation' });
    await classify(req, res, b.category, nameEn);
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

// patch-moderation-add-photos: a product waiting for review with no photos (Photos missing) can get its photos from the admin, right in the
// review window, instead of only asking the supplier. The photos are uploaded first through POST /uploads/product-image?purpose=product (the
// same size rule and WebP copy as a supplier's photos; the LEAP mark is put on them when they are shown, as on every product photo).
// PUT /catalog/products/:id/moderation-photos { images: [url, ...] }: the first is the main photo. Only while the product waits for review
// and still misses its photos; the supplier gets a note and the admin log keeps who added them.
const PHOTO_FILE = /\/[a-f0-9]{32}\.(webp|png|jpe?g)$/;
function ownPhotoUrl(u) {
  if (typeof u !== 'string' || u.length > 500 || !PHOTO_FILE.test(u)) return false;
  if (/^\/uploads\/[a-f0-9]{32}\.(webp|png|jpe?g)$/.test(u)) return true;
  const base = (process.env.S3_PUBLIC_URL_BASE || '').replace(/\/$/, '');
  return Boolean(base) && u.startsWith(`${base}/`) && /^[a-f0-9]{32}\.(webp|png|jpe?g)$/.test(u.slice(base.length + 1));
}
router.put('/products/:id/moderation-photos', ...admin, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const images = Array.isArray((req.body || {}).images) ? req.body.images : null;
    if (!images || !images.length) return res.status(400).json({ error: 'Add at least one photo.' });
    if (!images.every(ownPhotoUrl)) return res.status(400).json({ error: 'A photo was not uploaded through Leap. Please add it again.' });
    if (new Set(images).size !== images.length) return res.status(400).json({ error: 'The same photo is in the list twice.' });
    const { rows: [rq] } = await client.query('SELECT * FROM product_requirements WHERE id = 1');
    const { photoLimits } = require('../supplier/productValidation');
    const { max } = photoLimits(rq || {});
    if (images.length > max) return res.status(400).json({ error: `At most ${max} photos.` });
    await client.query('BEGIN');
    const { rows: [p] } = await client.query(
      "SELECT id, supplier_id, name, name_zh, (SELECT COUNT(*) FROM product_images i WHERE i.product_id = products.id)::int AS photos FROM products WHERE id = $1 AND status = 'translating' AND deleted_at IS NULL FOR UPDATE",
      [req.params.id]);
    if (!p) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'This product is not waiting for review.' }); }
    const before = await missingFor(p.id, client);
    if (!before.includes('photos')) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This product already has its photos. Change them in the photo list.' }); }
    if (p.photos + images.length > max) { await client.query('ROLLBACK'); return res.status(400).json({ error: `At most ${max} photos: it already has ${p.photos}.` }); }
    const start = p.photos;      // photos it already has stay first
    for (let i = 0; i < images.length; i++) {
      await client.query('INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)', [p.id, images[i], start + i]);
    }
    await client.query('COMMIT');
    await logAdminAction(req, 'product_photos_added', 'product', p.id, { count: images.length, from: 'moderation' });
    tellSupplier(p.supplier_id, 'Leap 已为您的产品添加照片 · Leap added photos to your product',
      `${p.name_zh || p.name || ''}：Leap 已添加 ${images.length} 张照片。您可以在产品中更换。Leap added ${images.length} photo${images.length === 1 ? '' : 's'}; you can change them in Products.`);
    const { rows: imgs } = await db.query('SELECT url FROM product_images WHERE product_id = $1 ORDER BY sort_order, id', [p.id]);
    res.json({ ok: true, images: imgs.map((r) => r.url), missing: await missingFor(p.id) });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* none open */ }
    next(err);
  } finally { client.release(); }
});

// patch-side-twin: the other side of a part waiting in Moderation (design confirmed with the person via mockup).
//   GET  /catalog/products/:id/side-twin -> { kind: 'LR'|'FR', side, otherSide, twins: [{ id, nameZh, oemNumber, nameEn, nameAr, descriptionEn, descriptionAr, written, missing }] }
//        same supplier, waiting for review, the same Chinese name except the side (L/R, 左/右, or 前/后), the same category and part when both have one
//   POST /catalog/products/:id/copy-to-twin { twinId, nameEn, nameAr, descriptionEn, descriptionAr, overwrite }
//        the twin gets these texts with only the side words changed (Left ↔ Right, Driver-side ↔ Passenger-side, يسار ↔ يمين …); it is marked as
//        copied and still waits for review. A twin whose texts an admin already wrote is not overwritten unless overwrite is true.
const { sideOfZh, isTwin, swapSides, SIDE_WORD } = require('./sideSwap');
async function twinsOf(id, q = db) {
  const { rows: [p] } = await q.query("SELECT id, supplier_id, name_zh, category, part FROM products WHERE id = $1 AND status = 'translating' AND deleted_at IS NULL", [id]);
  if (!p) return null;
  const me = sideOfZh(p.name_zh);
  if (!me || !p.supplier_id) return { me: null, twins: [], live: [] };
  const { rows } = await q.query(
    `SELECT p.id, p.status, p.name_zh, p.oem_number, p.name, p.name_ar, p.description, p.description_ar, p.category, p.part, p.price, p.video_url, p.texts_copied_from,
            (SELECT COUNT(*) FROM product_images i WHERE i.product_id = p.id)::int AS photos,
            EXISTS (SELECT 1 FROM admin_audit_log a WHERE a.target_type = 'product' AND a.target_id = p.id AND a.action = 'product_text_saved') AS saved
       FROM products p WHERE p.supplier_id = $1 AND p.id <> $2 AND p.status IN ('translating', 'active') AND p.deleted_at IS NULL`, [p.supplier_id, p.id]);      // patch-side-live: + live ones
  const reqs = await requirementsOf(q);
  const same = rows.filter((r) => isTwin(p.name_zh, r.name_zh) && !(p.category && r.category && p.part && r.part && (p.category !== r.category || p.part !== r.part)));
  // patch-side-live: the other side already on the website: its names can fill this product (GET side-twin -> live)
  const live = same.filter((r) => r.status === 'active').slice(0, 3)
    .map((r) => ({ id: r.id, nameZh: r.name_zh, oemNumber: r.oem_number, nameEn: r.name || null, nameAr: r.name_ar || null, descriptionEn: r.description || null, descriptionAr: r.description_ar || null }));
  const twins = same.filter((r) => r.status === 'translating')
    .slice(0, 3)
    .map((r) => ({ id: r.id, nameZh: r.name_zh, oemNumber: r.oem_number, nameEn: r.name || null, nameAr: r.name_ar || null, descriptionEn: r.description || null, descriptionAr: r.description_ar || null,
      written: Boolean(r.saved) && !r.texts_copied_from, missing: missingOf(r, r.photos, reqs) }));
  return { me, twins, live };
}
router.get('/products/:id/side-twin', ...admin, async (req, res, next) => {
  try {
    const t = await twinsOf(req.params.id);
    if (!t) return res.status(404).json({ error: 'This product is not waiting for review.' });
    if (!t.me) return res.json({ kind: null, twins: [], live: [] });
    const other = { L: 'R', R: 'L', F: 'B', B: 'F' }[t.me.side];
    res.json({ kind: t.me.kind, side: SIDE_WORD[t.me.side], otherSide: SIDE_WORD[other], twins: t.twins, live: t.live });      // patch-side-live: + live
  } catch (err) { next(err); }
});
router.post('/products/:id/copy-to-twin', ...admin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const text = (v, max) => (typeof v === 'string' ? v.trim() : '').slice(0, max);
    const src = { name: text(b.nameEn, 200), name_ar: text(b.nameAr, 200), description: text(b.descriptionEn, 2000), description_ar: text(b.descriptionAr, 2000) };
    if (!src.name || !src.name_ar) return res.status(400).json({ error: 'Write the English and Arabic names first.' });
    const t = await twinsOf(req.params.id);
    if (!t) return res.status(404).json({ error: 'This product is not waiting for review.' });
    const twin = t.twins.find((x) => x.id === b.twinId);
    if (!twin) return res.status(404).json({ error: 'The other side is not waiting in Moderation any more.' });
    if (twin.written && b.overwrite !== true) return res.status(409).json({ error: 'An admin already wrote the names of the other side. Replace them?', code: 'twin_written' });
    const sw = (v) => (v ? swapSides(v, t.me.kind).text : null);
    const out = { name: sw(src.name), name_ar: sw(src.name_ar), description: sw(src.description), description_ar: sw(src.description_ar) };
    const { rows } = await db.query(
      `UPDATE products SET name = $2, name_ar = $3, description = COALESCE($4, description), description_ar = COALESCE($5, description_ar),
              texts_auto = false, texts_copied_from = $6, texts_copied_side = $7
        WHERE id = $1 AND status = 'translating' AND deleted_at IS NULL RETURNING name, name_ar, description, description_ar`,
      [twin.id, out.name, out.name_ar, out.description, out.description_ar, req.params.id, SIDE_WORD[t.me.side]]);
    if (!rows.length) return res.status(404).json({ error: 'The other side is not waiting in Moderation any more.' });
    await logAdminAction(req, 'product_text_copied', 'product', twin.id, { from: req.params.id, kind: t.me.kind });
    const r = rows[0];
    const version = require('crypto').createHash('sha1').update(JSON.stringify([r.name || '', r.name_ar || '', r.description || '', r.description_ar || ''])).digest('hex').slice(0, 16);
    res.json({ ok: true, twinId: twin.id, nameEn: r.name, nameAr: r.name_ar, descriptionEn: r.description, descriptionAr: r.description_ar, textVersion: version,
      textsCopied: { fromId: req.params.id, side: SIDE_WORD[t.me.side] }, missing: twin.missing });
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
