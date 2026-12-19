// patch-direct-inspection (migration 163): the photo check before a supplier outside China ships straight to the buyer. See ./service.js.
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const service = require('./service');

const router = express.Router();
const fail = (res, next, err) => (err instanceof service.DirectError ? res.status(err.status).json({ error: err.message, code: err.code || undefined }) : next(err));

// ---- the supplier
router.get('/me/:subOrderId', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT id FROM supplier_sub_orders WHERE id = $1 AND supplier_id = $2 AND direct_ship AND NOT awaiting_hub', [req.params.subOrderId, req.user.supplierId]);
    if (!rows.length) return res.status(404).json({ error: 'Sub-order not found' });
    res.json(await service.getForSupplier(rows[0].id));
  } catch (err) { fail(res, next, err); }
});
router.put('/me/:subOrderId/photos/:slot', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await service.savePhoto({ supplierId: req.user.supplierId, subOrderId: req.params.subOrderId, slot: req.params.slot, url: (req.body || {}).url ?? null })); } catch (err) { fail(res, next, err); }
});
router.post('/me/:subOrderId/submit', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try { res.json(await service.submit({ supplierId: req.user.supplierId, subOrderId: req.params.subOrderId, note: (req.body || {}).note })); } catch (err) { fail(res, next, err); }
});

// The delivery label (the buyer's address and the courier's QR), only once Leap has approved the photos: the same label a hub prints.
router.get('/me/:subOrderId/label', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT hs.id, so.order_id FROM supplier_sub_orders so JOIN hub_shipments hs ON hs.sub_order_id = so.id
       WHERE so.id = $1 AND so.supplier_id = $2 AND so.direct_ship AND hs.hub_id IS NULL AND so.status <> 'cancelled'`,
      [req.params.subOrderId, req.user.supplierId]);
    if (!rows.length) return res.status(409).json({ error: 'The delivery label is ready once Leap has approved your photos.', code: 'photos_not_approved' });
    const { getHubAddressRow } = require('../addressEnglish/helpers');
    const addr = await getHubAddressRow(rows[0].order_id);
    if (!addr) return res.status(404).json({ error: 'No delivery address on file for this order yet. Please contact Leap.' });
    const { rows: siblings } = await db.query(
      'SELECT hs2.id FROM hub_shipments hs2 JOIN supplier_sub_orders so2 ON so2.id = hs2.sub_order_id WHERE so2.order_id = $1 ORDER BY hs2.id ASC', [rows[0].order_id]);
    const index = siblings.findIndex((s) => String(s.id) === String(rows[0].id)) + 1;
    const regularFontPath = path.join(__dirname, '../../../assets/noto-sans-arabic-regular.ttf');
    const boldFontPath = path.join(__dirname, '../../../assets/noto-sans-arabic-bold.ttf');
    if (!fs.existsSync(regularFontPath) || !fs.existsSync(boldFontPath)) return res.status(500).json({ error: 'Server is missing a required asset file -- contact support' });
    let qr = null;
    try {
      const link = await require('../deliveryProof/helpers').ensureProofLink(rows[0].id);
      qr = require('qrcode').create(link.url, { errorCorrectionLevel: 'M' });
    } catch (err) { console.error('[direct] courier QR for the label (non-fatal):', err.message); }
    const PDFDocument = require('pdfkit');
    const { SIZE, drawAddressLabel } = require('../hub/addressLabelPdf');
    const labelLogoPath = path.join(__dirname, '../../../assets/leap-logo-label.png');
    const doc = new PDFDocument({ margin: 0, size: SIZE });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="LEAP-address-${rows[0].order_id}.pdf"`);
    doc.pipe(res);
    drawAddressLabel(doc, {
      orderId: rows[0].order_id, parcel: [index, siblings.length], name: addr.recipient_name, phone: addr.phone,
      addressLines: [addr.street_address, [addr.city, addr.state, addr.postal_code].filter(Boolean).join(', '), addr.country].filter(Boolean),
      addressCode: addr.country === 'Saudi Arabia' ? addr.national_address : null, qr, arabic: require('../hub/addressLabelPdf').arabicSideOf(addr),      // patch-labels-redesign: the Arabic side
      logoPath: fs.existsSync(labelLogoPath) ? labelLogoPath : null, fonts: { arabicRegular: regularFontPath, arabicBold: boldFontPath },
    }, require('bidi-js')());
    doc.end();
  } catch (err) { fail(res, next, err); }
});

// patch-delivery-qr: the courier's link (the QR printed on the delivery label) so the Shipping box can show it, only once Leap has approved the
// photos, for the supplier's own direct order. Only the link: never the buyer's code (the courier asks the buyer for it at the door).
router.get('/me/:subOrderId/delivery-qr', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT hs.id, so.order_id FROM supplier_sub_orders so JOIN hub_shipments hs ON hs.sub_order_id = so.id
       WHERE so.id = $1 AND so.supplier_id = $2 AND so.direct_ship AND hs.hub_id IS NULL AND so.status <> 'cancelled'`,
      [req.params.subOrderId, req.user.supplierId]);
    if (!rows.length) return res.status(409).json({ error: 'The delivery QR is ready once Leap has approved your photos.', code: 'photos_not_approved' });
    const link = await require('../deliveryProof/helpers').ensureProofLink(rows[0].id);
    const { rows: siblings } = await db.query(
      'SELECT hs2.id FROM hub_shipments hs2 JOIN supplier_sub_orders so2 ON so2.id = hs2.sub_order_id WHERE so2.order_id = $1 ORDER BY hs2.id ASC', [rows[0].order_id]);
    const index = siblings.findIndex((s) => String(s.id) === String(rows[0].id)) + 1;
    res.json({ url: link.url, expiresAt: link.expiresAt, orderId: rows[0].order_id, parcel: [index, siblings.length] });
  } catch (err) { fail(res, next, err); }
});

// ---- Leap (Admin > Orders > Photo check, and the part on the Order page)
router.get('/admin/queue', requireAuth, requireRole('admin'), requirePageAccess('orders'), async (req, res, next) => {
  try { res.json(await service.queue()); } catch (err) { fail(res, next, err); }
});
router.get('/admin/:subOrderId', requireAuth, requireRole('admin'), requirePageAccess('orders'), async (req, res, next) => {
  try { res.json(await service.adminView(req.params.subOrderId)); } catch (err) { fail(res, next, err); }
});
// patch-photo-reject-next: a part whose photos were rejected: take photos again / another supplier / cancel (before the /:decision route)
router.get('/admin/:subOrderId/alternatives', requireAuth, requireRole('admin'), requirePageAccess('orders'), async (req, res, next) => {
  try { res.json(await service.alternatives(req.params.subOrderId)); } catch (err) { fail(res, next, err); }
});
router.post('/admin/:subOrderId/reopen', requireAuth, requireRole('admin'), requirePageAccess('orders'), async (req, res, next) => {
  try {
    const { note, slots } = req.body || {};
    const out = await service.reopen({ adminId: req.user.sub, subOrderId: req.params.subOrderId, note, slots });
    try { await logAdminAction(req, 'direct_photos_reopened', 'sub_order', String(out.subOrderId), { orderId: out.orderId, note: note || null, slots: slots || [] }); } catch (err) { console.warn('[direct] audit (non-fatal):', err.message); }
    res.json(out);
  } catch (err) { fail(res, next, err); }
});
router.post('/admin/:subOrderId/move', requireAuth, requireRole('admin'), requirePageAccess('orders'), async (req, res, next) => {
  try {
    const { items, restock } = req.body || {};
    const out = await service.moveRejected({ adminId: req.user.sub, subOrderId: req.params.subOrderId, mapping: items, restock: restock === true });
    try { await logAdminAction(req, 'direct_photos_moved', 'sub_order', String(out.subOrderId), { orderId: out.orderId, movedTo: out.movedTo, restock: out.restocked }); } catch (err) { console.warn('[direct] audit (non-fatal):', err.message); }
    res.status(201).json(out);
  } catch (err) { fail(res, next, err); }
});
router.post('/admin/:subOrderId/cancel', requireAuth, requireRole('admin'), requirePageAccess('orders'), async (req, res, next) => {
  try {
    const { reason, restock } = req.body || {};
    const out = await service.cancelRejected({ adminId: req.user.sub, subOrderId: req.params.subOrderId, reason, restock: restock === true });
    try { await logAdminAction(req, 'direct_photos_cancelled', 'sub_order', String(out.subOrderId), { orderId: out.orderId, reason: reason || null, restock: out.restocked }); } catch (err) { console.warn('[direct] audit (non-fatal):', err.message); }
    res.json(out);
  } catch (err) { fail(res, next, err); }
});
router.post('/admin/:subOrderId/:decision', requireAuth, requireRole('admin'), requirePageAccess('orders'), require('../auth/middleware').requireFunction(['orders', 'inspection']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { note, slots } = req.body || {};
    const out = await service.decide({ adminId: req.user.sub, subOrderId: req.params.subOrderId, decision: req.params.decision, note, slots });
    try { await logAdminAction(req, `direct_photos_${req.params.decision}`, 'sub_order', String(out.subOrderId), { orderId: out.orderId, note: note || null, slots: slots || [] }); } catch (err) { console.warn('[direct] audit (non-fatal):', err.message); }
    res.json(out);
  } catch (err) { fail(res, next, err); }
});

module.exports = router;
