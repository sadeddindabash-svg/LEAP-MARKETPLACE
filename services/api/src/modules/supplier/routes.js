const express = require('express');
const { resolveVersionChoice, insertFitmentEntry } = require('../orderVehicles/fitmentVersions');
const { describeControls, refuseChange } = require('./orderRules');
const db = require('../../../db/pool');
const { loadProductCars } = require('../orderVehicles/productCars');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { createNotification } = require('../notifications/helpers');
const { logAdminAction } = require('../audit/helpers');
const { validateFitment, tryMatchCategoryAndPart, tryMatchPosition, tryMatchDimensions, validateCompleteFields, photoLimits, photoCountError } = require('./productValidation');      // patch-photos-up-to-4
const { matchName, loadCatalog, positionFromPartName } = require('./bulkMatch');
const { withEffectiveShipping, withEffectiveShippingRows, getPartShipping } = require('../shared/partShipping');      // patch-supplier-mass-ready: + withEffectiveShippingRows
const crypto = require('crypto');      // patch-supplier-mass-ready: product ids that can't clash
const { getSupplierAnalytics } = require('../supplierAnalytics/queries');
const { getSupplierFinance } = require('../supplierFinance/queries');
const { validateReturnAddress, getReturnAddress, saveReturnAddress } = require('../supplierReturnAddress/helpers');
const messages = require('../notifications/messages');
const { notifyRestock } = require('../restockAlerts/notify');
const verification = require('../supplierVerification/helpers');      // patch-supplier-verification (migration 152)
const bankChanges = require('../supplierChanges/bank');      // patch-supplier-lock (migration 174): a payout account change waits for an admin
const { sendTransactionalEmail } = require('../email/client');      // patch-supplier-signup

/**
 * Supplier module — SUP-001–003 (onboarding/verification) from the
 * supplier's own side; this is the ADMIN-facing view (ADM-001: review,
 * approve, reject supplier accounts).
 *
 * Admin-only: both routes require an authenticated admin. There is no
 * supplier-facing login/session yet (see the Supplier Portal prototype) —
 * this module only covers the platform-admin half of supplier management.
 */
const router = express.Router();

function toSupplierDto(row) {
  return {
    id: row.id,
    name: row.name,
    country: row.country,
    countryAr: row.country_ar,
    contactEmail: row.contact_email,
    verificationStatus: row.verification_status,
    // patch-supplier-signup (migration 160): the application
    contactName: row.contact_name || null,
    contactPhone: row.contact_phone || null,
    signupSource: row.signup_source || null,
    reviewMessage: row.review_message || null,
    reviewedAt: row.reviewed_at || null,
    listingCount: Number(row.listing_count) || 0,
    createdAt: row.created_at,
    // patch-supplier-freeze (migration 165): frozen, and (on the list) the numbers the cards sort by
    frozenAt: row.frozen_at || null,
    frozenReason: row.frozen_reason || null,
    logoUrl: row.logo_url || null,      // patch-supplier-search-logo (migration 166)
    currencyCode: row.currency_code || 'CNY',      // patch-supplier-currency (migration 167): prices, amounts and payouts in it
    portalLanguage: row.portal_language || null,
    canDeleteProducts: Boolean(row.can_delete_products),      // patch-supplier-delete-products (migration 210): set by an admin
    ...(row.order_count === undefined ? {} : {
      orderCount: Number(row.order_count) || 0, lastOrderAt: row.last_order_at || null, sales90Cny: Number(row.sales_90_cny) || 0,
      rating: row.rating == null ? null : Math.round(Number(row.rating) * 10) / 10, ratingCount: Number(row.rating_count) || 0,
    }),
    // the admin's verification card: has the supplier entered where to be paid (only on the list, which asks for it)
    ...(row.has_payout_method === undefined ? {} : { hasPayoutMethod: Boolean(row.has_payout_method) }),
    // migration 122: when this supplier is paid
    paymentTerm: row.payment_term || null,
    paymentTermDays: row.payment_term_days || null,
    paymentTermText: row.payment_term ? require('../payouts/terms').termText(row.payment_term, row.payment_term_days) : null,
  };
}

function toPayoutMethodDto(row) {
  return {
    bankName: row.bank_name,
    accountNumber: row.account_number,
    accountHolderName: row.account_holder_name,
    updatedAt: row.updated_at,
  };
}

// GET /supplier — admin only. Listing count is derived via a live join
// against products rather than stored, so it's never stale.
router.get('/', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT s.*, COUNT(p.id) AS listing_count,
        EXISTS (SELECT 1 FROM supplier_payout_methods m WHERE m.supplier_id = s.id) AS has_payout_method,
        -- patch-supplier-freeze: for sorting the cards (orders, last order, sales in the last 90 days, rating)
        (SELECT COUNT(DISTINCT so.order_id) FROM supplier_sub_orders so WHERE so.supplier_id = s.id AND so.status <> 'cancelled' AND so.refused_at IS NULL) AS order_count,
        (SELECT MAX(o.placed_at) FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.supplier_id = s.id) AS last_order_at,
        (SELECT COALESCE(SUM(oli.quantity * COALESCE(oli.supplier_unit_price_cny, 0)), 0) FROM order_line_items oli JOIN supplier_sub_orders so ON so.id = oli.sub_order_id JOIN orders o ON o.id = so.order_id
          WHERE so.supplier_id = s.id AND so.status <> 'cancelled' AND so.refused_at IS NULL AND o.placed_at > now() - interval '90 days') AS sales_90_cny,
        (SELECT AVG(r.rating) FROM product_reviews r JOIN products rp ON rp.id = r.product_id WHERE rp.supplier_id = s.id AND r.status = 'approved') AS rating,
        (SELECT COUNT(*) FROM product_reviews r JOIN products rp ON rp.id = r.product_id WHERE rp.supplier_id = s.id AND r.status = 'approved') AS rating_count
      FROM suppliers s
      LEFT JOIN products p ON p.supplier_id = s.id
      GROUP BY s.id
      ORDER BY s.created_at DESC
    `);
    const summaries = await verification.summaries();      // patch-supplier-verification
    res.json(rows.map((r) => ({ ...toSupplierDto(r), verification: summaries.get(r.id) || null })));
  } catch (err) {
    next(err);
  }
});

// GET /supplier/:id (admin) -- real gap closed, but see this route's
// ACTUAL registration further down this file (right after GET /me) for
// why it can't live here: this exact spot, before GET /me, would let
// a bare :id route incorrectly intercept every real GET /supplier/me
// request too (both are single-segment paths under this mount point;
// Express matches by registration order, not specificity) -- a real,
// severe bug that would have broken every supplier's own profile
// fetch. Caught before ever running this, not after.

// PATCH /supplier/:id/verify  { status: 'verified' | 'more_info' | 'rejected', message? }
// patch-supplier-signup: 'more_info' asks the supplier for more before deciding (the message says what, and is required); 'rejected' may
// say why. The supplier is told in the portal and by email (Chinese and English). Rejecting takes the supplier's products off sale.
const VERDICT = {
  verified: {
    zh: ['您的供应商账户已通过审核', '恭喜！Leap 已批准您的公司。每个商品审核通过后即会向买家展示。'],
    en: ['Your supplier account is approved', 'Congratulations! Leap approved your company. Each of your products goes on sale once it is reviewed.'],
  },
  more_info: {
    zh: ['Leap 需要更多资料', '为完成审核，Leap 需要您补充以下资料（请登录供应商门户补充）：'],
    en: ['Leap needs more information', 'To finish reviewing your application, Leap needs the following (add it in the supplier portal):'],
  },
  rejected: {
    zh: ['您的供应商申请未通过', '很抱歉，Leap 暂时无法批准您的供应商申请。'],
    en: ['Your supplier application was not approved', 'Sorry, Leap cannot approve your supplier application at this time.'],
  },
};
// patch-supplier-freeze: the supplier's notice when Leap freezes or unfreezes it (Leap's reason follows)
VERDICT.frozen = {
  zh: ['您的供应商账户已被冻结', '冻结期间，您的商品不会向买家展示，也不会收到新订单。您仍可登录，完成已接的订单、处理退货并查看结算。如有疑问，请在消息中心联系 Leap。'],
  en: ['Your supplier account is frozen', 'While frozen, your products are not shown to buyers and you get no new orders. You can still sign in, finish orders you already have, answer returns and see payouts. Write to Leap in Messages if you have a question.'],
};
VERDICT.unfrozen = {
  zh: ['您的供应商账户已解除冻结', '您的商品已重新向买家展示，可以接收新订单。'],
  en: ['Your supplier account is active again', 'Your products are shown to buyers again and you can receive new orders.'],
};
const CHINESE_SPEAKING = ['China', 'Hong Kong', 'Taiwan', 'Macau'];
const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** patch-supplier-note-translated: Leap's note in the supplier's own language (Chinese, Turkish or Arabic), machine-translated.
 *  English suppliers, no note, or translation not set up / failing: null (the note goes as written). */
async function localNote(supplier, message) {
  if (!message) return null;
  const { supplierEmailLang } = require('../email/supplierEmails');
  const lang = supplierEmailLang(supplier);
  if (!lang || lang === 'en') return null;
  try {
    const { translateMany, isConfigured } = require('../shared/machineTranslate');
    if (!isConfigured()) return null;
    const [text] = await translateMany([message], null, lang);
    return text && text.trim() && text.trim() !== message.trim() ? { lang, text: text.trim() } : null;
  } catch (err) {
    console.warn('[supplier note] translation failed (the original is sent):', err.message);
    return null;
  }
}
const NOTE_ORIGINAL = { zh: 'Leap 原文（英文）', tr: "Leap'in orijinal metni", ar: 'نص Leap الأصلي' };

/** Tells the supplier's users (bell and email). Never throws: a failed notice must not undo the decision.
 *  patch-supplier-emails: in the supplier's own language (Chinese, English, Turkish or Arabic), with a short English copy under it. */
async function tellSupplierOfDecision(supplier, status, message) {
  try {
    const { decisionEmail, supplierEmailLang } = require('../email/supplierEmails');
    // patch-supplier-note-translated: the note in the supplier's language first, Leap's original under it
    const local = await localNote(supplier, message);
    if (local && ['more_info', 'rejected'].includes(status)) {
      await db.query('UPDATE suppliers SET review_message_local = $2, review_message_lang = $3 WHERE id = $1 AND review_message = $4', [supplier.id, local.text, local.lang, message]);
    }
    const shown = local ? `${local.text}\n\n${NOTE_ORIGINAL[local.lang] || 'Original'}: ${message}` : message;
    const mail = decisionEmail({ lang: supplierEmailLang(supplier), status, message: shown });
    const { rows: users } = await db.query("SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplier.id]);
    const body = [mail.body, message ? `Leap: ${local ? local.text : message}` : null].filter(Boolean).join(' | ');
    for (const u of users) {
      try { await createNotification({ userId: u.id, type: 'supplier_verification', title: mail.subject, body }); } catch (err) { console.error('[supplier verification] notification failed (non-fatal):', err.message); }
      await sendTransactionalEmail({ to: u.email, subject: mail.subject, html: mail.html, text: mail.text, fallbackLogLabel: 'supplier-verification' });
    }
  } catch (err) {
    console.error('[supplier verification] could not tell the supplier (non-fatal):', err.message);
  }
}

// POST /supplier/:id/note-preview { message } -- patch-supplier-note-translated: what the supplier will read, before Leap sends it
router.post('/:id/note-preview', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    const { rows } = await db.query('SELECT id, country, portal_language FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const { supplierEmailLang } = require('../email/supplierEmails');
    const lang = supplierEmailLang(rows[0]);
    const local = message ? await localNote(rows[0], message) : null;
    res.json({ lang, text: local ? local.text : null, translated: Boolean(local) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/verify', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { status } = req.body || {};
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    if (!['verified', 'more_info', 'rejected'].includes(status)) {
      return res.status(400).json({ error: "status must be 'verified', 'more_info' or 'rejected'" });
    }
    if (status === 'more_info' && !message) return res.status(400).json({ error: 'Write what the supplier needs to send.' });
    const { rows } = await db.query(
      `UPDATE suppliers SET verification_status = $1, review_message = $3, review_message_local = NULL, review_message_lang = NULL, reviewed_at = now() WHERE id = $2 RETURNING *`,      // patch-supplier-note-translated: the translation follows
      [status, req.params.id, status === 'verified' ? null : (message || null)]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    let productsHidden = 0;
    if (status === 'rejected') {
      // not approved: nothing of this supplier stays on sale or waits for review
      const hidden = await db.query(`UPDATE products SET status = 'inactive' WHERE supplier_id = $1 AND status IN ('active', 'translating') RETURNING id`, [req.params.id]);
      productsHidden = hidden.rowCount;
    }
    await logAdminAction(req, 'supplier_verification', 'supplier', req.params.id, { status, supplierName: rows[0].name, ...(message ? { message } : {}), ...(productsHidden ? { productsHidden } : {}) });
    // Note: listingCount is intentionally omitted here (not re-joined) —
    // the client already has it from the list view and this response is
    // just confirming the status change, not a full record refresh.
    const { id, name, country, contact_email, verification_status, created_at, review_message, reviewed_at } = rows[0];
    res.json({ id, name, country, contactEmail: contact_email, verificationStatus: verification_status, createdAt: created_at, reviewMessage: review_message, reviewedAt: reviewed_at, productsHidden });
    tellSupplierOfDecision(rows[0], status, message);      // after answering: the email must not hold the admin up
  } catch (err) {
    next(err);
  }
});

// ---- patch-supplier-freeze (migration 165): freeze / unfreeze / delete a supplier (Admin > Suppliers, the card's ⋯ menu and the supplier's page)
// Freeze: the supplier's live products are hidden (and remembered), and no new order can include them (order/routes.js); the supplier can still
// sign in, finish orders already sent to it, answer returns and see payouts. Unfreeze puts back exactly the products the freeze hid (only for a
// verified supplier). Both tell the supplier (bell and email, Chinese and English) and go to the audit log.
// PATCH /supplier/:id/currency { currencyCode } -- patch-supplier-currency: the admin changes a supplier's currency. Their product prices are
// converted at today's rates (no margin), so a part keeps the same value. Refused while an order of theirs is not paid out yet (its
// amounts are in the old currency).
// patch-supplier-delete-products: PATCH /supplier/:id/product-delete { allowed } -- may this supplier delete its own products (Bulk edit > Delete).
router.patch('/:id/product-delete', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const allowed = (req.body || {}).allowed;
    if (typeof allowed !== 'boolean') return res.status(400).json({ error: 'Expected { allowed: true or false }' });
    const { rows } = await db.query('UPDATE suppliers SET can_delete_products = $2 WHERE id = $1 RETURNING id, name, can_delete_products', [req.params.id, allowed]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    await logAdminAction(req, allowed ? 'supplier_product_delete_allowed' : 'supplier_product_delete_stopped', 'supplier', req.params.id, { supplierName: rows[0].name });
    res.json({ canDeleteProducts: rows[0].can_delete_products });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/currency', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { SUPPLIER_CURRENCIES, clearRateCache } = require('../shared/supplierCurrency');
    const to = String((req.body || {}).currencyCode || '').toUpperCase();
    if (!SUPPLIER_CURRENCIES.includes(to)) return res.status(400).json({ error: `currencyCode must be one of: ${SUPPLIER_CURRENCIES.join(', ')}` });
    const { rows: s } = await client.query('SELECT id, name, currency_code FROM suppliers WHERE id = $1', [req.params.id]);
    if (s.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const from = s[0].currency_code || 'CNY';
    if (from === to) return res.json({ currencyCode: to, productsConverted: 0 });
    const { rows: open } = await client.query(
      `SELECT COUNT(*)::int AS n FROM supplier_sub_orders so
       WHERE so.supplier_id = $1 AND so.status <> 'cancelled' AND NOT EXISTS (SELECT 1 FROM payout_sub_orders ps WHERE ps.sub_order_id = so.id)`, [req.params.id]);
    if (open[0].n > 0) return res.status(409).json({ error: `This supplier has ${open[0].n} order(s) not paid out yet, in ${from}. Pay them out first, then change the currency.`, code: 'open_orders' });
    const { rows: fx } = await client.query("SELECT currency_pair, rate FROM fx_rates WHERE currency_pair IN ('CNY_USD', 'SAR_USD', 'TRY_USD')");
    const usd = Object.fromEntries(fx.map((r) => [r.currency_pair.slice(0, 3), Number(r.rate)]));
    if (!(usd[from] > 0) || !(usd[to] > 0)) return res.status(400).json({ error: `Set the ${!(usd[from] > 0) ? from : to} exchange rate first (Pricing → Exchange rates).`, code: 'no_rate' });
    const factor = usd[from] / usd[to];
    await client.query('BEGIN');
    await client.query('UPDATE suppliers SET currency_code = $2 WHERE id = $1', [req.params.id, to]);
    const { rows: changed } = await client.query(
      `UPDATE products SET price = ROUND(price * $3::numeric, 2), currency_code = $2 WHERE supplier_id = $1 AND currency_code = $4 RETURNING id`,
      [req.params.id, to, factor, from]);
    await client.query('COMMIT');
    clearRateCache();
    await logAdminAction(req, 'supplier_currency_changed', 'supplier', req.params.id, { supplierName: s[0].name, from, to, rate: factor, productsConverted: changed.length });
    res.json({ currencyCode: to, productsConverted: changed.length, rate: factor });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.post('/:id/freeze', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : '';
  if (!reason) return res.status(400).json({ error: 'Write why the supplier is frozen (the supplier reads it).' });
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('UPDATE suppliers SET frozen_at = now(), frozen_reason = $2, frozen_by = $3 WHERE id = $1 AND frozen_at IS NULL RETURNING *', [req.params.id, reason, req.user.sub]);
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      const { rows: s } = await db.query('SELECT frozen_at FROM suppliers WHERE id = $1', [req.params.id]);
      return s.length ? res.status(409).json({ error: 'This supplier is already frozen.', code: 'already_frozen' }) : res.status(404).json({ error: 'Supplier not found' });
    }
    const hidden = await client.query(`UPDATE products SET status = 'inactive', hidden_by_freeze = true WHERE supplier_id = $1 AND status = 'active' AND deleted_at IS NULL RETURNING id`, [req.params.id]);
    await client.query('COMMIT');
    await logAdminAction(req, 'supplier_frozen', 'supplier', req.params.id, { supplierName: rows[0].name, reason, productsHidden: hidden.rowCount });
    res.json({ id: rows[0].id, frozenAt: rows[0].frozen_at, frozenReason: rows[0].frozen_reason, productsHidden: hidden.rowCount });
    tellSupplierOfDecision(rows[0], 'frozen', reason);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally { client.release(); }
});

router.post('/:id/unfreeze', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('UPDATE suppliers SET frozen_at = NULL, frozen_reason = NULL, frozen_by = NULL WHERE id = $1 AND frozen_at IS NOT NULL RETURNING *', [req.params.id]);
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      const { rows: s } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
      return s.length ? res.status(409).json({ error: 'This supplier is not frozen.', code: 'not_frozen' }) : res.status(404).json({ error: 'Supplier not found' });
    }
    let shown = 0;
    if (rows[0].verification_status === 'verified') {
      const back = await client.query(`UPDATE products SET status = 'active', hidden_by_freeze = false WHERE supplier_id = $1 AND hidden_by_freeze AND status = 'inactive' AND deleted_at IS NULL RETURNING id`, [req.params.id]);
      shown = back.rowCount;
    }
    await client.query('UPDATE products SET hidden_by_freeze = false WHERE supplier_id = $1 AND hidden_by_freeze', [req.params.id]);
    await client.query('COMMIT');
    await logAdminAction(req, 'supplier_unfrozen', 'supplier', req.params.id, { supplierName: rows[0].name, productsShown: shown });
    res.json({ id: rows[0].id, frozenAt: null, frozenReason: null, productsShown: shown });
    tellSupplierOfDecision(rows[0], 'unfrozen', '');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally { client.release(); }
});

// Delete: only a supplier with NO orders (a test account, a rejected applicant...). Its products, logins, messages and its own settings go for
// good. Anything else that still points at it (payouts, quotations...) stops the delete, and the answer says what; Freeze is offered instead.
const SUPPLIER_OWN_TABLE = (t) => /^supplier_/.test(t) && t !== 'supplier_sub_orders';
async function supplierDeletePlan(q, supplierId) {
  const { rows: [s] } = await q.query('SELECT id, name FROM suppliers WHERE id = $1', [supplierId]);
  if (!s) return null;
  const n = async (sql) => Number((await q.query(sql, [supplierId])).rows[0].n);
  const orderCount = await n('SELECT COUNT(DISTINCT order_id) AS n FROM supplier_sub_orders WHERE supplier_id = $1');
  const productCount = await n('SELECT COUNT(*) AS n FROM products WHERE supplier_id = $1');
  const loginCount = await n("SELECT COUNT(*) AS n FROM users WHERE supplier_id = $1");
  const { rows: fks } = await q.query(
    `SELECT c.conrelid::regclass::text AS tbl, a.attname AS col, c.confdeltype AS del
     FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f' AND c.confrelid = 'suppliers'::regclass AND array_length(c.conkey, 1) = 1`);
  const blockers = []; const own = [];
  for (const { tbl, col, del } of fks) {
    const bare = tbl.replace(/^public\./, '').replace(/"/g, '');
    if (del === 'c' || ['users', 'products', 'supplier_sub_orders'].includes(bare)) continue;
    if (!/^[A-Za-z0-9_]+$/.test(bare) || !/^[A-Za-z0-9_]+$/.test(col)) continue;
    const count = Number((await q.query(`SELECT COUNT(*) AS n FROM "${bare}" WHERE "${col}" = $1`, [supplierId])).rows[0].n);
    if (count === 0) continue;
    if (SUPPLIER_OWN_TABLE(bare)) own.push({ table: bare, column: col, count }); else blockers.push({ table: bare, count });
  }
  return { supplier: s, orderCount, productCount, loginCount, blockers, own, canDelete: orderCount === 0 && blockers.length === 0 };
}

router.get('/:id/delete-check', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const plan = await supplierDeletePlan(db, req.params.id);
    if (!plan) return res.status(404).json({ error: 'Supplier not found' });
    res.json({ name: plan.supplier.name, orderCount: plan.orderCount, productCount: plan.productCount, loginCount: plan.loginCount, blockers: plan.blockers.map((b) => `${b.table.replace(/_/g, ' ')} (${b.count})`), canDelete: plan.canDelete });
  } catch (err) { next(err); }
});

router.delete('/:id', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM suppliers WHERE id = $1 FOR UPDATE', [req.params.id]);
    const plan = await supplierDeletePlan(client, req.params.id);
    if (!plan) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Supplier not found' }); }
    if (String(req.body?.confirmName || '').trim().toLowerCase() !== String(plan.supplier.name).trim().toLowerCase()) {
      await client.query('ROLLBACK'); return res.status(400).json({ error: 'Type the supplier name exactly to confirm. Nothing was deleted.', code: 'confirm_name' });
    }
    if (plan.orderCount > 0) { await client.query('ROLLBACK'); return res.status(409).json({ error: `This supplier has ${plan.orderCount} order${plan.orderCount === 1 ? '' : 's'}, so it cannot be deleted: freeze it instead.`, code: 'has_orders' }); }
    if (plan.blockers.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: `It is still used by: ${plan.blockers.map((b) => b.table.replace(/_/g, ' ')).join(', ')}. Freeze it instead.`, code: 'still_used' }); }
    const productIds = (await client.query('SELECT id FROM products WHERE supplier_id = $1', [req.params.id])).rows.map((r) => r.id);
    const pictures = productIds.length ? (await client.query('SELECT url FROM product_images WHERE product_id = ANY($1)', [productIds])).rows.map((r) => r.url) : [];
    if (productIds.length) {
      const gone = await require('../catalog/productDelete').attempt(client, productIds);
      if (gone === -1 || gone.length !== productIds.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Some of its products are still used (quote requests or quotations), so it cannot be deleted: freeze it instead.', code: 'products_used' });
      }
    }
    for (const t of plan.own) await client.query(`DELETE FROM "${t.table}" WHERE "${t.column}" = $1`, [req.params.id]);
    // its logins: removed, or (when something still points at a login) closed and set apart so the email can sign up again
    await client.query('SAVEPOINT supplier_users');
    try { await client.query('DELETE FROM users WHERE supplier_id = $1', [req.params.id]); await client.query('RELEASE SAVEPOINT supplier_users'); }
    catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT supplier_users');
      if (err.code !== '23503') throw err;
      // patch-supplier-delete-login: a supplier login must point at a supplier (supplier_role_has_supplier_id), so the kept login is closed as a deleted
      // account with no role of its own: switched off, marked deleted, sessions ended. Before, this step failed and the delete gave a server error.
      await client.query(`UPDATE users SET disabled_at = COALESCE(disabled_at, now()), deleted_at = COALESCE(deleted_at, now()), tokens_valid_after = date_trunc('second', now()),
         email = 'deleted-' || id || '@deleted.invalid', role = CASE WHEN role = 'supplier' THEN 'buyer' ELSE role END, supplier_id = NULL WHERE supplier_id = $1`, [req.params.id]);
    }
    await client.query('SAVEPOINT supplier_row');
    try { await client.query('DELETE FROM suppliers WHERE id = $1', [req.params.id]); }
    catch (err) {
      await client.query('ROLLBACK');
      if (err.code === '23503') return res.status(409).json({ error: `It is still used by ${String(err.table || 'another table').replace(/_/g, ' ')}, so it cannot be deleted: freeze it instead.`, code: 'still_used' });
      throw err;
    }
    await client.query('COMMIT');
    await logAdminAction(req, 'supplier_deleted', 'supplier', req.params.id, { supplierName: plan.supplier.name, products: productIds.length, logins: plan.loginCount });
    res.json({ deleted: true, id: req.params.id, products: productIds.length });
    try { await require('../uploads/unusedPictures').removeIfUnused(db, pictures); } catch (err) { console.error('[supplier delete] pictures (non-fatal):', err.message); }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally { client.release(); }
});

// PATCH /supplier/:id/country  { country: string }
// Real, confirmed with the person: this is a real buyer-facing trust/
// logistics signal (shipsFromCountry, catalog/routes.js's own
// attachSupplierSignals), directly shaping a real buyer's delivery
// expectations -- admin-only, matching the exact same established
// pattern as verification_status right above, not supplier self-edit.
router.patch('/:id/country', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { country, countryAr } = req.body || {};
    if (!country || typeof country !== 'string' || !country.trim()) {
      return res.status(400).json({ error: 'country is required' });
    }
    const { rows } = await db.query(
      `UPDATE suppliers SET country = $1, country_ar = $2 WHERE id = $3 RETURNING *`,
      [country.trim(), countryAr?.trim() || null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    await logAdminAction(req, 'supplier_country_updated', 'supplier', req.params.id, { country: country.trim(), countryAr: countryAr?.trim() || null, supplierName: rows[0].name });
    const { id: sid, name: sname, country: updatedCountry, country_ar: updatedCountryAr, contact_email: sEmail, verification_status: sVerif, created_at: sCreated } = rows[0];
    res.json({ id: sid, name: sname, country: updatedCountry, countryAr: updatedCountryAr, contactEmail: sEmail, verificationStatus: sVerif, createdAt: sCreated });
  } catch (err) {
    next(err);
  }
});

// GET /supplier/:id/analytics — admin-only, real analytics for any one
// real supplier the admin picks (confirmed scope: not a platform-wide
// aggregate). Same real getSupplierAnalytics() the supplier's own
// overview endpoint uses below, just for a supplier the admin chooses
// rather than forced to req.user.supplierId.
router.get('/:id/analytics', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT id FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const analytics = await getSupplierAnalytics(req.params.id);
    res.json(analytics);
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Supplier-facing endpoints (the actual Supplier Portal) — SUP-001–022.
// Everything below requires role='supplier' and scopes to req.user.supplierId
// (from the JWT — see auth/middleware.js signToken). A supplier can only
// ever see/modify their OWN products and order fulfillment, never another
// supplier's — enforced with a WHERE clause on every query below, not just
// a UI assumption.
// ============================================================

function toProductDto(row) {
  return {
    id: row.id,
    name: row.name,
    nameZh: row.name_zh,
    description: row.description,
    descriptionZh: row.description_zh,
    category: row.category,
    part: row.part,
    position: row.position,
    oemNumber: row.oem_number,
    price: Number(row.price),
    currencyCode: row.currency_code,
    stockQuantity: row.stock_quantity,
    lowStockThreshold: row.low_stock_threshold,
    weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
    lengthCm: row.length_cm === null ? null : Number(row.length_cm),
    widthCm: row.width_cm === null ? null : Number(row.width_cm),
    heightCm: row.height_cm === null ? null : Number(row.height_cm),
    videoUrl: row.video_url,
    status: row.status,
    createdAt: row.created_at,
    // rejected by Leap in Catalog moderation, and why (migration 118); cleared when it is approved or sent back for review
    rejected: Boolean(row.rejected_at),
    rejectionReasons: row.rejection_reasons || [],
    rejectionNote: row.rejection_note || null,
    rejectedAt: row.rejected_at || null,
  };
}

// Attaches images and fitment entries to an already-built product DTO —
// separate queries since they're separate tables (product_images,
// product_fitment_entries), not columns on `products` itself.
// patch-supplier-mass-ready: the same as attachImagesAndFitment, for a whole list in 3 queries (it was 3 queries per product: 9,000 for 3,000 products).
async function attachManyImagesAndFitment(dtos) {
  if (!dtos.length) return [];
  const ids = dtos.map((d) => d.id);
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  const [shipped, imagesRes, fitmentRes] = await Promise.all([
    withEffectiveShippingRows(dtos.map((d) => ({ category: d.category, part: d.part, weight_kg: d.weightKg, length_cm: d.lengthCm, width_cm: d.widthCm, height_cm: d.heightCm }))),
    db.query('SELECT product_id, url FROM product_images WHERE product_id = ANY($1) ORDER BY product_id, sort_order', [ids]),
    db.query(
      `SELECT pfe.product_id, pfe.year, vg.name AS generation_name, vm.name AS model_name, vb.name AS brand_name, ve.name AS engine_name, vt.name AS transmission_name
       FROM product_fitment_entries pfe
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       JOIN vehicle_brands vb ON vb.id = vm.brand_id
       LEFT JOIN vehicle_engines ve ON ve.id = pfe.engine_id
       LEFT JOIN vehicle_transmissions vt ON vt.id = pfe.transmission_id
       WHERE pfe.product_id = ANY($1)`,
      [ids]
    ),
  ]);
  const images = new Map(); const fitment = new Map();
  imagesRes.rows.forEach((r) => { if (!images.has(r.product_id)) images.set(r.product_id, []); images.get(r.product_id).push(r.url); });
  fitmentRes.rows.forEach((r) => {
    if (!fitment.has(r.product_id)) fitment.set(r.product_id, []);
    fitment.get(r.product_id).push({ brand: r.brand_name, model: r.model_name, generation: r.generation_name, year: r.year, engine: r.engine_name, transmission: r.transmission_name });
  });
  return dtos.map((d, i) => ({
    ...d, weightKg: num(shipped[i].weight_kg), lengthCm: num(shipped[i].length_cm), widthCm: num(shipped[i].width_cm), heightCm: num(shipped[i].height_cm),
    shippingSource: shipped[i].shipping_source, images: images.get(d.id) || [], fitment: fitment.get(d.id) || [],
    // patch-supplier-lists-light: approved, but buyers can't see it until Leap sets the weight and size of its part (it can't be priced)
    hiddenFromBuyers: d.status === 'active' && !shipped[i].shipping_source,
  }));
}

// patch-supplier-mass-ready: a short fingerprint of everything the Products list shows (the products, their photos and cars). The portal reloads the list every
// 5 seconds; when nothing changed it gets an empty answer (204) instead of every product again.
async function productsVersion(supplierId) {
  const { rows } = await db.query(
    `SELECT md5(
       coalesce((SELECT string_agg(md5(p::text), '' ORDER BY p.id) FROM products p WHERE p.supplier_id = $1 AND p.deleted_at IS NULL), '') || '|' ||
       coalesce((SELECT string_agg(pi.product_id || ':' || pi.url || ':' || pi.sort_order, ',' ORDER BY pi.product_id, pi.sort_order, pi.url)
                 FROM product_images pi JOIN products p ON p.id = pi.product_id WHERE p.supplier_id = $1 AND p.deleted_at IS NULL), '') || '|' ||
       coalesce((SELECT string_agg(md5(pfe::text), '' ORDER BY md5(pfe::text))
                 FROM product_fitment_entries pfe JOIN products p ON p.id = pfe.product_id WHERE p.supplier_id = $1 AND p.deleted_at IS NULL), '') || '|' ||
       coalesce((SELECT string_agg(cp.id || ':' || coalesce(cp.weight_kg::text, '') || coalesce(cp.length_cm::text, '') || coalesce(cp.width_cm::text, '') || coalesce(cp.height_cm::text, ''), ',' ORDER BY cp.id) FROM category_parts cp), '')      -- patch-supplier-lists-light: a part's new weight and size
       || '|' || coalesce((SELECT string_agg(c.id || ':' || c.status || ':' || c.updated_at, ',' ORDER BY c.id) FROM product_change_requests c WHERE c.supplier_id = $1), '')      -- patch-moderation-everything
     ) AS v`,
    [supplierId]
  );
  return rows[0].v;
}

async function attachImagesAndFitment(dto) {
  // The weight and size shown are the ones the shipping cost really uses: the product's own, else its part's (migration 104).
  const shipped = await withEffectiveShipping({ category: dto.category, part: dto.part, weight_kg: dto.weightKg, length_cm: dto.lengthCm, width_cm: dto.widthCm, height_cm: dto.heightCm });
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  dto = { ...dto, weightKg: num(shipped.weight_kg), lengthCm: num(shipped.length_cm), widthCm: num(shipped.width_cm), heightCm: num(shipped.height_cm), shippingSource: shipped.shipping_source };
  const [imagesRes, fitmentRes] = await Promise.all([
    db.query('SELECT url FROM product_images WHERE product_id = $1 ORDER BY sort_order', [dto.id]),
    db.query(
      `SELECT pfe.year, pfe.engine_id, pfe.transmission_id, vg.id AS generation_id, vg.name AS generation_name,
              vm.name AS model_name, vb.name AS brand_name, ve.name AS engine_name, vt.name AS transmission_name
       FROM product_fitment_entries pfe
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       JOIN vehicle_brands vb ON vb.id = vm.brand_id
       LEFT JOIN vehicle_engines ve ON ve.id = pfe.engine_id
       LEFT JOIN vehicle_transmissions vt ON vt.id = pfe.transmission_id
       WHERE pfe.product_id = $1`,
      [dto.id]
    ),
  ]);
  return {
    ...dto,
    images: imagesRes.rows.map((r) => r.url),
    fitment: fitmentRes.rows.map((r) => ({
      brand: r.brand_name,
      model: r.model_name,
      generation: r.generation_name,
      year: r.year,
      engine: r.engine_name,
      transmission: r.transmission_name,
    })),
  };
}

// GET /supplier/me — own supplier profile.
router.get('/me', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM suppliers WHERE id = $1', [req.user.supplierId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const docs = (await verification.summaries(req.user.supplierId)).get(req.user.supplierId);      // patch-license-expiry: where the business license stands (the banner)
    res.json({ ...toSupplierDto({ ...rows[0], listing_count: 0 }), license: docs ? docs.license : null });
  } catch (err) {
    next(err);
  }
});

// PATCH /supplier/me/language { language } -- patch-supplier-currency: the portal language the supplier chose (Leap's messages are translated into it)
router.patch('/me/language', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const language = String((req.body || {}).language || '');
    if (!['zh', 'en', 'tr', 'ar'].includes(language)) return res.status(400).json({ error: 'language must be one of: zh, en, tr, ar' });
    await db.query('UPDATE suppliers SET portal_language = $2 WHERE id = $1', [req.user.supplierId, language]);
    res.json({ language });
  } catch (err) {
    next(err);
  }
});

// GET /supplier/me/application -- patch-supplier-signup: where the supplier's application stands (the banner in the portal until approved)
router.get('/me/application', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT s.verification_status, s.review_message, s.review_message_local, s.reviewed_at, s.signup_source, s.agreement_version, u.email,
         EXISTS (SELECT 1 FROM supplier_payout_methods m WHERE m.supplier_id = s.id) AS has_payout_method,
         (SELECT COUNT(*)::int FROM products p WHERE p.supplier_id = s.id) AS product_count
       FROM suppliers s JOIN users u ON u.id = $2 WHERE s.id = $1`, [req.user.supplierId, req.user.sub]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const r = rows[0];
    const docs = (await verification.summaries(req.user.supplierId)).get(req.user.supplierId) || null;
    res.json({
      status: r.verification_status, reviewMessage: r.review_message, reviewMessageLocal: r.review_message_local || null, reviewedAt: r.reviewed_at,      // patch-supplier-note-translated signupSource: r.signup_source, agreementVersion: r.agreement_version,
      email: r.email, hasPayoutMethod: r.has_payout_method, productCount: r.product_count,
      documents: docs ? { sent: docs.sent, required: docs.required, missing: docs.missing } : null,
    });
  } catch (err) {
    next(err);
  }
});

// GET /supplier/:id (admin) -- real gap closed: there was no way to
// view a single specific supplier's real profile + real product
// listings at all before this; the global search's supplier results
// could only ever navigate to the whole Suppliers list page, never a
// specific one. Deliberately scoped to profile + real products for
// this pass -- orders/payouts-by-supplier would be a real, separate,
// larger addition (aggregating across other modules' own tables),
// not a quick addition alongside this.
//
// REGISTERED HERE, DELIBERATELY, NOT RIGHT AFTER THE LIST ENDPOINT
// ABOVE: a bare :id route is a wildcard that matches ANY single path
// segment -- placed before GET /me (also a single segment), it would
// silently intercept every real supplier's own GET /supplier/me
// request too, rejecting it with the wrong role check. Confirmed and
// fixed before ever testing this, not after. Every OTHER :id-based
// route in this file (verify, analytics, payout-method) is safe
// regardless of position, since they all have additional path
// segments that a bare /me alone doesn't share.
router.get('/:id', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT s.*, COUNT(p.id) AS listing_count
      FROM suppliers s
      LEFT JOIN products p ON p.supplier_id = s.id
      WHERE s.id = $1
      GROUP BY s.id
    `, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });

    const { rows: productRows } = await db.query(
      `SELECT id, name, category, price, currency_code, stock_quantity, status, created_at
       FROM products WHERE supplier_id = $1 ORDER BY created_at DESC`,
      [req.params.id]
    );

    res.json({
      ...toSupplierDto(rows[0]),
      products: productRows.map((p) => ({
        id: p.id, name: p.name, category: p.category, price: Number(p.price), currencyCode: p.currency_code,
        stockQuantity: p.stock_quantity, status: p.status, createdAt: p.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// patch-supplier-page: GET /supplier/:id/dossier -- what the redesigned supplier page shows beyond GET /supplier/:id (numbers, orders, money,
// activity). Admin with Suppliers access. Two segments, so it never catches /me routes.
router.get('/:id/dossier', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Supplier not found' });
    res.json(await require('../supplierDossier/queries').getSupplierDossier(req.params.id));
  } catch (err) {
    next(err);
  }
});

// GET /supplier/me/finance -- the supplier's own real money picture: what is ready to be paid,
// what is still inside the return window, what has been paid, the commission rates that apply to
// what they sell, and their payout history. Scoped to the logged-in supplier (no id in the URL),
// so one supplier can never read another's figures. See supplierFinance/queries.js.
router.get('/me/finance', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    res.json(await getSupplierFinance(req.user.supplierId));
  } catch (err) {
    next(err);
  }
});

// GET/PUT /supplier/me/payout-method — real supplier payout method
// (migration 034). CONFIRMED SCOPE: simple, universal fields only.
// One real row per supplier -- a PUT always replaces whatever was
// there before, rather than keeping a history.
router.get('/me/payout-method', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    res.json(await bankChanges.getForSupplier(req.user.supplierId));      // patch-supplier-lock: with the waiting change and the last decision
  } catch (err) {
    next(err);
  }
});

router.put('/me/payout-method', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    // patch-supplier-lock (migration 174): the first account is saved now; a change waits for an admin (payouts keep going to the current account)
    res.json(await bankChanges.requestChange(req.user.supplierId, req.user.sub, req.body));
  } catch (err) {
    if (err instanceof bankChanges.BankError) return res.status(err.statusCode).json({ error: err.message });
    next(err);
  }
});

// GET/PUT /supplier/me/return-address (migration 092): where the inspection hub sends a faulty unit back to. The
// supplier maintains their own; saving replaces it. Declared before '/:id/return-address' so "me" is never read as an id.
// patch-supplier-verification (migration 152): the supplier's verification documents -- license, premises photos, location, contact, business
// details -- and Leap's checklist and notes on them. The /me routes are registered BEFORE the /:id ones on purpose (/:id would catch "me").
router.get('/me/verification', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    res.json(await verification.getForSupplier(req.user.supplierId));
  } catch (err) {
    next(err);
  }
});

router.put('/me/verification', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const value = verification.validate(req.body);
    const saved = await verification.saveForSupplier(req.user.supplierId, value, req.user.sub);      // patch-supplier-lock: once approved, a change to the documents waits for an admin
    // patch-supplier-signup: Leap had asked for more: the application is back in Leap's queue
    await db.query(`UPDATE suppliers SET verification_status = 'pending' WHERE id = $1 AND verification_status = 'more_info'`, [req.user.supplierId]);
    res.json(saved);
  } catch (err) {
    if (err instanceof verification.VerificationError) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.get('/:id/verification', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json(await verification.getForAdmin(req.params.id));
  } catch (err) {
    next(err);
  }
});

// PUT /supplier/:id/verification/checks  { item, checked }  -- one item of Leap's checklist ticked or unticked
router.put('/:id/verification/checks', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const { item, checked } = req.body || {};
    const result = await verification.setCheck(req.params.id, item, Boolean(checked), req.user.sub);
    await logAdminAction(req, checked ? 'supplier_verification_checked' : 'supplier_verification_unchecked', 'supplier', req.params.id, { item });
    res.json(result);
  } catch (err) {
    if (err instanceof verification.VerificationError) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// PUT /supplier/:id/verification/notes  { notes }  -- Leap's private notes (the supplier never sees them)
router.put('/:id/verification/notes', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json(await verification.saveNotes(req.params.id, (req.body || {}).notes, req.user.sub));
  } catch (err) {
    if (err instanceof verification.VerificationError) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.get('/me/return-address', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    res.json(await getReturnAddress(req.user.supplierId));
  } catch (err) {
    next(err);
  }
});

router.put('/me/return-address', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { error, value } = validateReturnAddress(req.body);
    if (error) return res.status(400).json({ error });
    res.json(await saveReturnAddress(req.user.supplierId, value, req.user.sub));
  } catch (err) {
    next(err);
  }
});

// GET/PUT /supplier/:id/return-address -- an admin can read and correct any supplier's return address (a supplier who
// hasn't filled theirs in, or got it wrong, would otherwise leave the hub with nowhere to send a faulty unit).
router.get('/:id/return-address', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json(await getReturnAddress(req.params.id));
  } catch (err) {
    next(err);
  }
});

router.put('/:id/return-address', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT 1 FROM suppliers WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    const { error, value } = validateReturnAddress(req.body);
    if (error) return res.status(400).json({ error });
    const saved = await saveReturnAddress(req.params.id, value, req.user.sub);
    // the address itself is not copied into the audit log: it records WHO changed WHOSE address
    await logAdminAction(req, 'supplier_return_address_updated', 'supplier', req.params.id, {});
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

// GET /supplier/:id/payout-method — real admin view, needed when
// recording a payout so an admin can see (or confirm the real absence
// of) where the money is actually supposed to go.
router.get('/:id/payout-method', requireAuth, requireRole('admin'), requirePageAccess('payouts'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM supplier_payout_methods WHERE supplier_id = $1', [req.params.id]);
    if (rows.length === 0) return res.json(null);
    // patch-supplier-lock: a change waiting for approval is shown (payouts still go to the account above until it is approved)
    const { rows: wait } = await db.query("SELECT requested, created_at FROM supplier_change_requests WHERE supplier_id = $1 AND kind = 'bank' AND status = 'pending'", [req.params.id]);
    res.json({ ...toPayoutMethodDto(rows[0]), pending: wait[0] ? { bankName: wait[0].requested.bankName, accountLast4: bankChanges.last4(wait[0].requested.accountNumber), requestedAt: wait[0].created_at } : null });
  } catch (err) {
    next(err);
  }
});

// GET /supplier/me/products — only this supplier's own products.
router.get('/me/products', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    // patch-supplier-mass-ready: nothing changed since the version the portal has -> 204, no body
    const version = await productsVersion(req.user.supplierId);
    res.set('X-Products-Version', version);
    if (req.query.v && req.query.v === version) return res.status(204).end();
    const { rows } = await db.query('SELECT * FROM products WHERE supplier_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC', [req.user.supplierId]);      // deleted by the admin: gone from the supplier's list
    const dtos = await attachManyImagesAndFitment(rows.map(toProductDto));      // patch-supplier-mass-ready: 3 queries, not 3 per product
    const pending = await require('./changeRequests').pendingFor(db, rows.map((r) => r.id));      // patch-moderation-everything: a change waiting for Leap
    res.json(dtos.map((d) => (pending.has(d.id) ? { ...d, pendingChange: pending.get(d.id) } : d)));
  } catch (err) {
    next(err);
  }
});

// POST /supplier/me/products — manual add (SUP-010). New listings start
// as 'translating' (awaiting admin review, see catalog moderation-queue),
// NOT 'active' — a supplier cannot make their own product live to buyers
// without going through moderation first.
//
// Category and Part are now REAL, admin-managed reference data
// (migration 015, product_categories / category_parts) — a supplier
// picks a real Part from a real list scoped to the Category they
// selected, per the confirmed requirement, rather than typing free
// text. Validated against the database below, not a hardcoded array.
// A fixed, real list rather than free text — "Position" in the SRS
// cascade (Brand -> ... -> Category -> Part -> Position -> OEM Number)
// means where on the vehicle the part sits, not a free-form description.
const { ALLOWED_POSITIONS, MIN_PRODUCT_PHOTOS, validateSupplierNameLength, validateSupplierName, supplierNameMinimums, validateProductAttributes, nameLanguageOf } = require('../shared/productValidation');      // patch-supplier-phone-fixes: nameLanguageOf

router.post('/me/products', requireAuth, requireRole('supplier'), async (req, res, next) => {
  const {
    nameZh, descriptionZh, category, part, position, oemNumber,
    price, currencyCode, stockQuantity,
    fitment, images, videoUrl, weightKg, lengthCm, widthCm, heightCm,
    fulfillsRequestItemId, attributes,
  } = req.body || {};

  // Real, confirmed integration point for the "request a part we
  // don't carry" system (migration 067): only the one real, shared
  // "Leap Supplier" account can submit a product that fulfils a real
  // buyer's request item -- confirmed directly with the person that
  // this real product must go through the exact same real submission
  // requirements as any other supplier's, with zero shortcuts, so
  // this is validated here rather than via a separate, simplified
  // endpoint.
  let requestItem = null;
  if (fulfillsRequestItemId) {
    if (req.user.supplierId !== 'supplier_leap') {
      return res.status(403).json({ error: 'Only the Leap Supplier account can fulfil a part request' });
    }
    const { rows: itemRows } = await db.query(
      `SELECT qri.*, qr.status AS request_status FROM quote_request_items qri
       JOIN quote_requests qr ON qr.id = qri.request_id
       WHERE qri.id = $1`,
      [fulfillsRequestItemId]
    );
    if (itemRows.length === 0) return res.status(404).json({ error: 'Unknown fulfillsRequestItemId' });
    requestItem = itemRows[0];
    if (requestItem.request_status !== 'submitted') return res.status(409).json({ error: 'This request is no longer open for new listings' });
    if (requestItem.status !== 'pending') return res.status(409).json({ error: 'This item already has a listing or was marked unavailable' });
  }

  // ---- Validation (fail loudly and specifically, not with one generic message) ----
  // When the product's PART (the sub-category) has a weight and package size set by the admin (migration 104), the supplier enters none of them: they are not required,
  // and any sent anyway are ignored (the product then uses its part's, the same for every product with that part).
  const partShipping = await getPartShipping(category, part);
  const shippingFromPart = Boolean(partShipping);
  const missing = [];
  if (!nameZh) missing.push('nameZh');
  if (!category) missing.push('category');
  if (!part) missing.push('part');
  if (!oemNumber) missing.push('oemNumber');
  if (!price) missing.push('price');
  if (!currencyCode) missing.push('currencyCode');
  if (!fitment) missing.push('fitment');
  // Weight and size are set by Leap (the admin) and never asked of the supplier: not required here (any sent must still be positive numbers).
  if (missing.length > 0) {
    return res.status(400).json({ error: `Missing required field(s): ${missing.join(', ')}` });
  }
  // patch-stock-video-progress: a new product has 1 to 100 in stock
  if (!Number.isInteger(Number(stockQuantity)) || Number(stockQuantity) < 1 || Number(stockQuantity) > 100) {
    return res.status(400).json({ error: 'stockQuantity must be a whole number from 1 to 100' });
  }
  // the name's minimum depends on its language (English / Chinese / Arabic), as the admin set it (migration 117)
  const { rows: nameRuleRows } = await db.query('SELECT * FROM product_requirements WHERE id = 1');
  const nameLengthError = validateSupplierName(nameZh, 'nameZh', supplierNameMinimums(nameRuleRows[0]));
  if (nameLengthError) {
    return res.status(400).json({ error: nameLengthError });
  }
  if (!shippingFromPart) {
    if (weightKg !== undefined && weightKg !== null && weightKg <= 0) {
      return res.status(400).json({ error: 'weightKg must be a positive number' });
    }
    for (const [field, value] of [['lengthCm', lengthCm], ['widthCm', widthCm], ['heightCm', heightCm]]) {
      if (value !== undefined && value !== null && value <= 0) {
        return res.status(400).json({ error: `${field} must be a positive number` });
      }
    }
  }
  const categoryCheck = await db.query('SELECT id FROM product_categories WHERE id = $1', [category]);
  if (categoryCheck.rows.length === 0) {
    const { rows: allCategories } = await db.query('SELECT id FROM product_categories ORDER BY sort_order ASC');
    return res.status(400).json({ error: `category must be one of: ${allCategories.map((c) => c.id).join(', ')}` });
  }
  // Real, scoped validation: the part must be a real one that belongs
  // to THIS category specifically (matching by name, since
  // products.part stays plain text — see this file's header comment
  // and migration 015's for why) — a part from a different category
  // isn't accepted even if its name happens to be right.
  const partCheck = await db.query('SELECT id FROM category_parts WHERE category_id = $1 AND name_en = $2', [category, part]);
  if (partCheck.rows.length === 0) {
    const { rows: allParts } = await db.query('SELECT name_en FROM category_parts WHERE category_id = $1 ORDER BY sort_order ASC', [category]);
    return res.status(400).json({ error: `part must be one of: ${allParts.map((p) => p.name_en).join(', ')}` });
  }
  if (position !== undefined && position !== null && !ALLOWED_POSITIONS.includes(position)) {
    return res.status(400).json({ error: `position must be one of: ${ALLOWED_POSITIONS.join(', ')}` });
  }
  // CONFIRMED: suppliers price in RMB. The buyer-facing USD price is
  // computed live from this cost by the pricing engine (see
  // services/api/src/modules/pricing/engine.js) — never entered
  // directly. Locking this here rather than just documenting it,
  // because a stray non-RMB submission would silently corrupt the
  // pricing equation (treating, say, a USD amount as if it were RMB).
  // patch-supplier-currency: a supplier prices in THEIR currency (CNY, SAR or TRY, set by Leap); the price is stored in it, whatever the form sent
  const { currencyOfSupplier } = require('../shared/supplierCurrency');
  const supplierCurrency = await currencyOfSupplier(req.user.supplierId);
  if (currencyCode !== 'CNY' && currencyCode !== supplierCurrency) {
    return res.status(400).json({ error: `currencyCode must be '${supplierCurrency}' — your prices are in ${supplierCurrency}; the buyer-facing USD price is computed automatically` });
  }
  const { rows: reqRows } = await db.query('SELECT * FROM product_requirements WHERE id = 1');
  const requirements = reqRows[0] || { min_photos: 4, photos_required: true, video_required: true };
  const photoCount = Array.isArray(images) ? images.length : 0;
  const photoError = photoCountError(photoCount, requirements);      // patch-photos-up-to-4: at least the setting, up to 4
  if (photoError) return res.status(400).json({ error: `${photoError}. Upload via POST /uploads/product-image first.` });
  if (requirements.video_required && !videoUrl) {
    return res.status(400).json({ error: 'A product video is required. Upload via POST /uploads/product-video first.' });
  }
  const { generationId, year, engineId, transmissionId } = fitment;
  if (!generationId || !year) {
    return res.status(400).json({ error: 'fitment.generationId and fitment.year are required' });
  }

  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');

    // ---- Fitment validation against the real reference cascade ----
    const genCheck = await client.query('SELECT * FROM vehicle_generations WHERE id = $1', [generationId]);
    if (genCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Unknown fitment.generationId' });
    }
    const generation = genCheck.rows[0];
    const maxYear = generation.year_end || new Date().getFullYear() + 1;
    if (year < generation.year_start || year > maxYear) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `fitment.year ${year} is outside this generation's range (${generation.year_start}–${generation.year_end || 'present'})` });
    }
    if (engineId) {
      const engCheck = await client.query('SELECT id FROM vehicle_engines WHERE id = $1 AND generation_id = $2', [engineId, generationId]);
      if (engCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'fitment.engineId does not belong to the given generation' });
      }
    }
    if (transmissionId) {
      const transCheck = await client.query('SELECT id FROM vehicle_transmissions WHERE id = $1 AND generation_id = $2', [transmissionId, generationId]);
      if (transCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'fitment.transmissionId does not belong to the given generation' });
      }
    }

    // Optional: only some versions of this car (none = every version, as before).
    const versionChoice = await resolveVersionChoice(client, generationId, fitment.versionIds);
    if (versionChoice.error) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: versionChoice.error });
    }
    // One product per supplier + OE number + car + name: the same OE number for exactly this car (brand, model, year and versions) with the
    // same item name already exists (patch-bulk-same-oe-names: another name, such as left / right, is another product).
    if ((await findSameCarProducts(client, req.user.supplierId, [oemNumber], generationId, year, versionChoice.ids, { byName: true })).has(oeNameKey(oemNumber, nameZh))) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'You already have a product with this OE number and this name for this car (brand, model, year and versions). Change its price or stock in Products instead.', code: 'duplicate_oe_for_car' });
    }

    // ---- Create the product. `name` starts equal to the Chinese
    // original (shown as-is until an admin approves a real translation
    // — see PATCH /catalog/products/:id/moderate in the catalog module),
    // not left NULL, since `name` is NOT NULL and real marketplaces
    // commonly show the untranslated original in the interim rather than
    // a blank placeholder. ----
    const id = `p_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;      // patch-supplier-mass-ready: two suppliers in the same millisecond no longer clash
    // Position: the supplier's own if sent, else what the part's name says ("Front Brake Disc" -> Front), as Bulk upload does. Attributes are no longer used.
    const derivedPosition = position || positionFromPartName(part) || null;
    await client.query(
      `INSERT INTO products
         (id, supplier_id, name, name_zh, description, description_zh, category, part, position, oem_number,
          price, currency_code, stock_quantity, status,
          weight_kg, length_cm, width_cm, height_cm, video_url)
       VALUES ($1, $2, $3, $3, NULL, $4, $5, $6, $7, $8, $9, $10, $11, 'translating', $12, $13, $14, $15, $16)`,
      [id, req.user.supplierId, nameZh, descriptionZh || null, category, part, derivedPosition, oemNumber,
        price, supplierCurrency, stockQuantity === undefined || stockQuantity === null || stockQuantity === '' ? 100 : Number(stockQuantity) || 0,      // patch-stock-defaults: none given = 100
        // a product whose part has a weight and size stores none of its own: it always uses the part's (migration 104)
        shippingFromPart ? null : weightKg, shippingFromPart ? null : lengthCm, shippingFromPart ? null : widthCm, shippingFromPart ? null : heightCm, videoUrl || null]
    );

    await insertFitmentEntry(client, id, { generationId, year, engineId, transmissionId }, versionChoice.ids);


    for (let i = 0; i < images.length; i++) {
      await client.query('INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)', [id, images[i], i]);
    }

    if (requestItem) {
      await client.query(`UPDATE quote_request_items SET status = 'priced', product_id = $1 WHERE id = $2`, [id, requestItem.id]);
    }

    await client.query('COMMIT');
    const { rows } = await db.query('SELECT * FROM products WHERE id = $1', [id]);
    res.status(201).json(await attachImagesAndFitment(toProductDto(rows[0])));
    require('../productFlow/service').processSoon([id]);      // patch-products-go-live: texts and checks right away
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ============================================================
// Real bulk product import (migration 023). CONFIRMED SCOPE, refined
// over several rounds before building: most suppliers keep a real
// spreadsheet for ONE vehicle, with simple columns (OE Number, Item
// Name, Price) — not the full structured single-item submission above.
// The vehicle is picked ONCE for the whole batch; Category/Part/
// Position/dimensions are OPTIONAL per row, used directly when they
// validate and simply left for later otherwise; photos are NEVER in
// the sheet — every item still needs its real 3 required photos added
// afterward before it can be submitted for the same real moderation
// review every product goes through.
// ============================================================

// Raised from an initial 200 after a real supplier's real single-vehicle
// catalog turned out to genuinely exceed that -- 1000 comfortably covers
// large real catalogs while still guarding against a wildly oversized
// accidental upload.
const MAX_BULK_IMPORT_ITEMS = 1000;

// One product per supplier + OE number + car (brand, model, year and versions); see sameCar.js.
const { oeKey, nameKey, oeNameKey, findSameCarProducts } = require('./sameCar');      // patch-bulk-same-oe-names: + names
const { resolveRowCar, hasCar } = require('./rowCars');      // patch-supplier-bulk-cars

/**
 * patch-exact-fit: the cars of a file row with no years, narrowed to what the supplier confirmed on the review screen:
 *   fit = { generationIds: [...], years?: { genId: [years] }, versions?: { genId: [versionIds] } }
 * Only generations of the row's own model(s) and versions of those generations count. Returns [{ generationId, year, versionIds }] or null (nothing usable confirmed).
 */
async function exactFitEntries(client, rowCar, fit) {
  if (!fit || !Array.isArray(fit.generationIds) || !fit.generationIds.length) return null;
  const rowGens = [...new Set(rowCar.entries.map((e) => String(e.generationId)))];
  if (!rowGens.length) return null;
  const { rows: gens } = await client.query(
    `SELECT id, year_start, year_end FROM vehicle_generations
     WHERE model_id IN (SELECT model_id FROM vehicle_generations WHERE id = ANY($1)) AND id = ANY($2)`,
    [rowGens, fit.generationIds.map(String).slice(0, 50)]);
  if (!gens.length) return null;
  const wantVersions = fit.versions && typeof fit.versions === 'object' ? fit.versions : {};
  const ids = [...new Set(Object.values(wantVersions).flat().map(String))].slice(0, 200);
  const { rows: vers } = ids.length ? await client.query('SELECT id, generation_id FROM vehicle_versions WHERE id = ANY($1)', [ids]) : { rows: [] };
  const lastYear = new Date().getFullYear() + 1;
  const out = [];
  for (const g of gens) {
    const own = [];
    for (let y = g.year_start; y <= Math.min(g.year_end ?? new Date().getFullYear(), lastYear); y += 1) own.push(y);
    const given = fit.years && Array.isArray(fit.years[g.id]) ? fit.years[g.id].map(Number).filter((y) => own.includes(y)) : [];
    const years = given.length ? given : own;
    const v = (wantVersions[g.id] || []).map(String).filter((x) => vers.some((r) => String(r.id) === x && String(r.generation_id) === String(g.id)));
    for (const y of years) out.push({ generationId: g.id, year: y, versionIds: v.length ? v : null });
  }
  return out.length ? out : null;
}

// POST /me/products/bulk-import/match { names: [itemName, ...] } -- before importing, each row's Category and Part class found from its
// item name (see bulkMatch.js), and the whole catalog for the portal's dropdowns. Reads only; saves nothing.
router.post('/me/products/bulk-import/match', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { names, oemNumbers, fitment } = req.body || {};
    if (!Array.isArray(names) || names.length > MAX_BULK_IMPORT_ITEMS) {
      return res.status(400).json({ error: `names must be an array of at most ${MAX_BULK_IMPORT_ITEMS} item names` });
    }
    const { catalog, flat } = await loadCatalog(db);
    // The OE numbers of the file this supplier already has for exactly this car (brand, model, year and versions): those rows will update
    // that product's price instead of adding a product. The same OE number for another car is a new product.
    let existingOemNumbers = [];
    let existingOeNames = [];      // patch-bulk-same-oe-names: "OE|name" — only a row with the same OE AND the same name updates a price
    if (Array.isArray(oemNumbers) && fitment && fitment.generationId && fitment.year) {
      const choice = await resolveVersionChoice(db, fitment.generationId, fitment.versionIds);
      if (!choice.error) {
        const byName = await findSameCarProducts(db, req.user.supplierId, oemNumbers, fitment.generationId, fitment.year, choice.ids, { byName: true });
        existingOeNames = [...byName.keys()];
        existingOemNumbers = [...new Set(existingOeNames.map((k) => k.split('|')[0]))];
      }
    }
    res.json({ catalog, results: names.map((name) => matchName(name, flat)), existingOemNumbers, existingOeNames });
  } catch (err) {
    next(err);
  }
});

// POST /me/products/bulk-import — real, best-effort per item (same
// pattern as the admin dashboard's bulk moderation): one item missing
// its real required OE Number/Item Name/Price shouldn't cost the rest
// of a supplier's real batch.
// patch-pick-lists: GET /me/products/template-lists -> the lists of the bulk template's dropdowns: every brand with its models (English and Chinese),
// the years of Leap's car list, the categories with their parts, the positions. Read at every template download, so they are always current.
router.get('/me/products/template-lists', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const [{ rows: brands }, { rows: models }, { rows: [yr] }, { catalog }] = await Promise.all([
      db.query('SELECT id, name, name_zh FROM vehicle_brands ORDER BY sort_order NULLS LAST, name'),
      db.query('SELECT id, brand_id, name, name_zh FROM vehicle_models ORDER BY sort_order NULLS LAST, name'),
      db.query('SELECT MIN(year_start) AS lo, MAX(COALESCE(year_end, year_start)) AS hi FROM vehicle_generations'),
      loadCatalog(db),
    ]);
    const byBrand = new Map();
    models.forEach((m) => { if (!byBrand.has(m.brand_id)) byBrand.set(m.brand_id, []); byBrand.get(m.brand_id).push({ name: m.name, nameZh: m.name_zh || null }); });
    const next = new Date().getFullYear() + 1;
    res.json({
      brands: brands.map((b) => ({ name: b.name, nameZh: b.name_zh || null, models: byBrand.get(b.id) || [] })).filter((b) => b.models.length),
      categories: catalog.map((c) => ({ nameEn: c.nameEn, nameZh: c.nameZh, parts: c.parts.map((p) => ({ nameEn: p.nameEn, nameZh: p.nameZh })) })).filter((c) => c.parts.length),
      years: { from: Math.max(1950, Number(yr && yr.lo) || 1990), to: Math.min(next, Number(yr && yr.hi) || next) },
      positions: ALLOWED_POSITIONS,
    });
  } catch (err) {
    next(err);
  }
});

// patch-supplier-bulk-cars: POST /me/products/bulk-import/cars { cars: [{ brand, model, years }] } -> [{ label, cars, missingYears, error }], in the same order.
// The portal shows it before importing, so a misspelt brand or model is fixed in the file first.
router.post('/me/products/bulk-import/cars', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { cars } = req.body || {};
    if (!Array.isArray(cars) || cars.length > MAX_BULK_IMPORT_ITEMS) return res.status(400).json({ error: `cars must be an array of at most ${MAX_BULK_IMPORT_ITEMS}` });
    const cache = new Map(); const out = [];
    for (const c of cars) {
      if (!hasCar(c)) { out.push(null); continue; }
      const r = await resolveRowCar(db, c, cache);
      out.push({ label: r.label, cars: r.entries.length, missingYears: r.missingYears, error: r.error, allYears: Boolean(r.allYears) });      // patch-bulk-no-years
    }
    res.json(out);
  } catch (err) {
    next(err);
  }
});

// patch-smart-import: "Add from a file": one supplier file (Excel .xlsx or .xls, CSV, PDF) read into products for the review screen. Saves no
// product (the portal saves with bulk-import, fromFile). Two files read at the same time across all suppliers.
// patch-big-import-files: files up to 200 MB (catalogues full of big photos). The upload goes to a temporary file on disk (not memory);
// a file over 40 MB is read alone (about 1 GB of memory for a 144 MB file, tested), and the temporary file is always deleted.
// patch-import-file-pieces: a big file comes in pieces of 20 MB (Cloudflare refuses one upload over 100 MB, the web server over 60 MB):
// /import-file/part keeps each piece on disk, /import-file/finish joins them and reads the file. The temporary files are on the disk
// (the server's /tmp is in memory), in IMPORT_TMP_DIR or ~/.leap-import; pieces left over for 2 hours are deleted.
const SMART_MAX_MB = 200;
const SMART_BIG_MB = 40;
const SMART_PART_MB = 25;
const SMART_MAX_PARTS = 20;
const smartTmp = process.env.IMPORT_TMP_DIR || require('path').join(require('os').homedir(), '.leap-import');
const smartStorage = require('multer').diskStorage({
  destination: (req, file, cb) => require('fs').mkdir(smartTmp, { recursive: true }, (err) => cb(err, smartTmp)),
  filename: (req, file, cb) => cb(null, `up-${Date.now()}-${require('crypto').randomBytes(6).toString('hex')}`),
});
const smartUpload = require('multer')({ storage: smartStorage, limits: { fileSize: SMART_MAX_MB * 1024 * 1024, files: 1 }, defParamCharset: 'utf8' });
const smartPartUpload = require('multer')({ storage: smartStorage, limits: { fileSize: SMART_PART_MB * 1024 * 1024, files: 1 }, defParamCharset: 'utf8' });
const smartTooBig = `This file is larger than ${SMART_MAX_MB} MB: split it, or compress its pictures in Excel (Picture Format → Compress Pictures).`;
let smartReading = 0;
let smartBigReading = false;
const smartBusy = (size) => smartReading >= 2 || (size > SMART_BIG_MB * 1024 * 1024 && (smartBigReading || smartReading >= 1));
/** Reads one whole file (its bytes from loadData()) and answers with the products; at most two files at once, a big one alone. */
async function smartRead(req, res, next, size, name, loadData) {
  const big = size > SMART_BIG_MB * 1024 * 1024;
  smartReading += 1;
  if (big) smartBigReading = true;
  try {
    const data = await loadData();
    const forText = String((req.body && req.body.forCar) || '').replace(/\s+/g, ' ').trim().slice(0, 120);      // patch-opp-add-choice: the car chosen in Opportunities (rows without a car get it)
    const forCar = forText ? { text: forText, years: String((req.body && req.body.forCarYears) || '').trim().slice(0, 40) } : null;
    res.json(await require('../smartImport/service').readSupplierFile(db, req.user.supplierId, { name: String(name || 'file').slice(0, 200), data, forCar }));
  } catch (err) {
    next(err);
  } finally {
    smartReading -= 1;
    if (big) smartBigReading = false;
  }
}
const smartRm = (p) => require('fs').promises.rm(p, { recursive: true, force: true }).catch(() => {});
/** Pieces and uploads left over (a closed browser): deleted after 2 hours. */
async function smartSweep() {
  const fs = require('fs').promises; const path = require('path');
  const names = await fs.readdir(smartTmp).catch(() => []);
  for (const n of names) {
    const p = path.join(smartTmp, n);
    const st = await fs.stat(p).catch(() => null);
    if (st && Date.now() - st.mtimeMs > 2 * 3600 * 1000) await smartRm(p);
  }
}
const smartPartsDir = (supplierId, id) => require('path').join(smartTmp, `parts-${String(supplierId).replace(/[^\w-]/g, '')}-${id}`);
const smartId = (v) => (/^[a-f0-9]{16,40}$/.test(String(v || '')) ? String(v) : null);

router.post('/me/products/import-file', requireAuth, requireRole('supplier'), (req, res, next) => smartUpload.single('file')(req, res, async (upErr) => {
  const tmpPath = req.file && req.file.path;
  const dropTmp = () => (tmpPath ? smartRm(tmpPath) : null);
  if (upErr) { dropTmp(); return res.status(400).json({ error: upErr.code === 'LIMIT_FILE_SIZE' ? smartTooBig : upErr.message, code: upErr.code === 'LIMIT_FILE_SIZE' ? 'too_big' : undefined }); }
  if (!req.file) return res.status(400).json({ error: 'Choose a file' });
  if (smartBusy(req.file.size)) { dropTmp(); return res.status(503).json({ error: 'Leap is reading other files right now. Please try again in a minute.', code: 'busy' }); }
  try {
    await smartRead(req, res, next, req.file.size, req.file.originalname, () => require('fs').promises.readFile(tmpPath));
  } finally {
    dropTmp();
  }
}));
// patch-import-file-pieces: one piece of a big file (fields uploadId, index, total, then the file)
router.post('/me/products/import-file/part', requireAuth, requireRole('supplier'), (req, res, next) => smartPartUpload.single('file')(req, res, async (upErr) => {
  const tmpPath = req.file && req.file.path;
  const dropTmp = () => (tmpPath ? smartRm(tmpPath) : null);
  try {
    if (upErr) { dropTmp(); return res.status(400).json({ error: upErr.code === 'LIMIT_FILE_SIZE' ? `A piece is larger than ${SMART_PART_MB} MB.` : upErr.message }); }
    if (!req.file) return res.status(400).json({ error: 'Choose a file' });
    const id = smartId(req.body && req.body.uploadId);
    const index = Number(req.body && req.body.index);
    const total = Number(req.body && req.body.total);
    if (!id || !Number.isInteger(total) || total < 1 || total > SMART_MAX_PARTS || !Number.isInteger(index) || index < 0 || index >= total) { dropTmp(); return res.status(400).json({ error: 'This piece of the file is not valid.' }); }
    smartSweep().catch(() => {});
    const fs = require('fs').promises; const path = require('path');
    const dir = smartPartsDir(req.user.supplierId, id);
    await fs.mkdir(dir, { recursive: true });
    let have = 0;
    for (const n of await fs.readdir(dir)) if (n !== String(index)) have += (await fs.stat(path.join(dir, n))).size;
    if (have + req.file.size > SMART_MAX_MB * 1024 * 1024) { dropTmp(); await smartRm(dir); return res.status(400).json({ error: smartTooBig, code: 'too_big' }); }
    await fs.rename(tmpPath, path.join(dir, String(index)));
    res.json({ ok: true });
  } catch (err) {
    dropTmp();
    next(err);
  }
}));
// patch-import-file-pieces: all pieces are in: join them and read the file ({ uploadId, total, name }). Busy: the pieces are kept, try again.
router.post('/me/products/import-file/finish', requireAuth, requireRole('supplier'), async (req, res, next) => {
  const fs = require('fs').promises; const path = require('path');
  const id = smartId(req.body && req.body.uploadId);
  const total = Number(req.body && req.body.total);
  if (!id || !Number.isInteger(total) || total < 1 || total > SMART_MAX_PARTS) return res.status(400).json({ error: 'This upload is not valid.' });
  const dir = smartPartsDir(req.user.supplierId, id);
  let size = 0;
  for (let i = 0; i < total; i += 1) {
    const st = await fs.stat(path.join(dir, String(i))).catch(() => null);
    if (!st) { await smartRm(dir); return res.status(400).json({ error: 'A piece of the file did not arrive. Please choose the file again.' }); }
    size += st.size;
  }
  if (smartBusy(size)) return res.status(503).json({ error: 'Leap is reading other files right now. Please try again in a minute.', code: 'busy' });
  try {
    await smartRead(req, res, next, size, req.body.name, async () => {
      const parts = [];
      for (let i = 0; i < total; i += 1) parts.push(await fs.readFile(path.join(dir, String(i))));
      return Buffer.concat(parts, size);
    });
  } finally {
    await smartRm(dir);
  }
});
// patch-smart-import: the cars of a supplier's file that Leap's car list doesn't have yet: the admins are told (the products are not saved)
router.post('/me/products/import-file/missing-cars', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const cars = (Array.isArray(req.body && req.body.cars) ? req.body.cars : []).map((c) => ({ text: String((c && c.text) || '').replace(/\s+/g, ' ').trim().slice(0, 120), count: Math.max(0, Math.min(100000, Number(c && c.count) || 0)) })).filter((c) => c.text).slice(0, 50);
    if (!cars.length) return res.status(400).json({ error: 'No car to send' });
    const { rows: [sup] } = await db.query('SELECT name FROM suppliers WHERE id = $1', [req.user.supplierId]);
    const list = cars.map((c) => `${c.text} (${c.count})`).join(' · ');
    const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
    for (const u of admins) {
      await createNotification({ userId: u.id, type: 'supplier_message', title: `Cars to add: ${(sup && sup.name) || 'a supplier'}`, body: `These cars are not in Leap's car list, so their products could not be added: ${list}`,
        titleAr: 'سيارات مطلوب إضافتها', bodyAr: `هذه السيارات غير موجودة في قائمة سيارات Leap، لذلك لم تُضف منتجاتها: ${list}`, linkType: 'supplier', linkId: req.user.supplierId }).catch(() => {});
    }
    res.json({ sent: cars.length });
  } catch (err) {
    next(err);
  }
});

// patch-supplier-delete-products: Bulk edit > Delete, only for a supplier an admin allowed (suppliers.can_delete_products).
// The same rules as the admin's Delete (catalog/productDelete.js): a product a buyer is still waiting for stays; one with history
// (finished orders...) leaves the shop but stays in its old orders; one with none goes completely. Only this supplier's own products.
async function ownDeleteIds(req, res) {
  const { rows: [sup] } = await db.query('SELECT name, can_delete_products FROM suppliers WHERE id = $1', [req.user.supplierId]);
  if (!sup || !sup.can_delete_products) { res.status(403).json({ error: 'Leap has not allowed deleting products for your shop. Ask Leap to allow it.', code: 'delete_not_allowed' }); return null; }
  const { MAX_IDS } = require('../catalog/productDelete');
  const raw = Array.isArray(req.body && req.body.ids) ? [...new Set(req.body.ids.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))] : null;
  if (!raw || raw.length === 0) { res.status(400).json({ error: 'No product was chosen' }); return null; }
  if (raw.length > MAX_IDS) { res.status(400).json({ error: `At most ${MAX_IDS} products at a time` }); return null; }
  const { rows } = await db.query('SELECT id FROM products WHERE id = ANY($1) AND supplier_id = $2 AND deleted_at IS NULL', [raw, req.user.supplierId]);
  const own = new Set(rows.map((r) => r.id));
  return { sup, ids: raw.filter((id) => own.has(id)), missing: raw.filter((id) => !own.has(id)) };
}

router.post('/me/products/delete-check', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const got = await ownDeleteIds(req, res); if (!got) return;
    const { planDelete } = require('../catalog/productDelete');
    const p = got.ids.length ? await planDelete(db, got.ids) : { deletable: [], held: [], missing: [] };
    res.json({ deletable: p.deletable.map((x) => ({ id: x.id, name: x.name, keepsHistory: x.keepsHistory })), held: p.held.map((x) => ({ id: x.id, name: x.name, orders: x.orders })), missing: [...got.missing, ...p.missing] });
  } catch (err) {
    next(err);
  }
});

router.post('/me/products/delete', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const got = await ownDeleteIds(req, res); if (!got) return;
    if ((req.body || {}).confirm !== true) return res.status(400).json({ error: 'Confirm the deletion. Nothing was deleted.' });
    const { deleteNow } = require('../catalog/productDelete');
    const out = got.ids.length ? await deleteNow(got.ids) : { deleted: [], kept: [], missing: [] };
    const kept = out.kept.map((x) => ({ id: x.id, name: x.name, orders: x.orders || [] }));
    if (out.deleted.length > 0) {
      const names = out.deleted.map((d) => d.name);
      await db.query('INSERT INTO supplier_product_deletions (supplier_id, user_id, deleted_count, kept_count, names) VALUES ($1, $2, $3, $4, $5)',
        [req.user.supplierId, req.user.sub ? String(req.user.sub) : null, out.deleted.length, kept.length, JSON.stringify(names.slice(0, 200))]).catch((err) => console.error('[supplier delete] could not record:', err.message));
      const shown = names.slice(0, 10).join(' · ') + (names.length > 10 ? ` and ${names.length - 10} more` : '');
      try {
        const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
        for (const u of admins) {
          await createNotification({ userId: u.id, type: 'supplier_message', title: `${got.sup.name || 'A supplier'} deleted ${names.length} product${names.length === 1 ? '' : 's'}`, body: shown,
            titleAr: `حذف المورد ${got.sup.name || ''} ${names.length} منتج`, bodyAr: shown, linkType: 'supplier', linkId: req.user.supplierId }).catch(() => {});
        }
      } catch (err) { console.error('[supplier delete] could not tell the admins:', err.message); }
    }
    res.json({ deleted: out.deleted, kept, missing: [...got.missing, ...(out.missing || [])] });
  } catch (err) {
    next(err);
  }
});

// patch-supplier-bulk-cars: PATCH /me/products/price-stock { items: [{ id, price, stockQuantity }] } -- the Price & stock file. Only this supplier's products;
// price > 0, stock 0 to 100 (as Bulk edit). Nothing else changes, so nothing goes back to review. Back in stock: buyers who saved it are told.
router.patch('/me/products/price-stock', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || !items.length || items.length > 5000) return res.status(400).json({ error: 'items must be an array of 1 to 5000 rows' });
    for (const it of items) {
      if (!it || typeof it.id !== 'string' || !(Number(it.price) > 0) || !Number.isInteger(Number(it.stockQuantity)) || Number(it.stockQuantity) < 0 || Number(it.stockQuantity) > 100) {
        return res.status(400).json({ error: 'Every row needs its id, a price above 0 and a stock from 0 to 100' });
      }
    }
    const ids = items.map((it) => it.id);
    const { rows: before } = await db.query('SELECT id, stock_quantity, price, status FROM products WHERE id = ANY($1::text[]) AND supplier_id = $2 AND deleted_at IS NULL', [ids, req.user.supplierId]);
    const mine = new Map(before.map((r) => [r.id, r]));
    const list = items.filter((it) => mine.has(it.id));
    // patch-moderation-everything: a live product's new price waits for Leap; its stock is updated at once
    let waiting = 0;
    for (const it of list) if (mine.get(it.id).status === 'active' && Number(it.price) !== Number(mine.get(it.id).price)) { await require('./changeRequests').requestChange(db, { productId: it.id, supplierId: req.user.supplierId, price: Number(it.price) }); waiting += 1; }
    const { rows } = list.length ? await db.query(
      `UPDATE products p SET price = CASE WHEN p.status = 'active' THEN p.price ELSE v.price END, stock_quantity = v.stock
       FROM (SELECT * FROM unnest($1::text[], $2::numeric[], $3::int[]) AS t(id, price, stock)) v
       WHERE p.id = v.id AND p.supplier_id = $4 RETURNING p.*`,
      [list.map((it) => it.id), list.map((it) => Number(it.price)), list.map((it) => Number(it.stockQuantity)), req.user.supplierId]
    ) : { rows: [] };
    for (const r of rows) if (mine.get(r.id) && mine.get(r.id).stock_quantity === 0 && r.stock_quantity > 0) notifyRestock(r).catch((err) => console.error('[back-in-stock] notify failed (non-fatal):', err.message));
    res.json({ updated: rows.length, ignored: items.length - list.length, pricesWaitingForLeap: waiting });      // patch-moderation-everything
  } catch (err) {
    next(err);
  }
});

router.post('/me/products/bulk-import', requireAuth, requireRole('supplier'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { fitment, nameLanguage, items } = req.body || {};
    // patch-smart-import: rows from "Add from a file": a row without a price is kept as a draft ("add the price"), and a row may carry both names
    const fromFile = req.body && req.body.fromFile === true;
    // patch-supplier-bulk-cars: a row may carry its own car (Brand, Model, Years); the car on the page is needed only for the rows without one
    const everyRowHasCar = Array.isArray(items) && items.length > 0 && items.every((it) => hasCar(it && it.car));
    if (!fitment && !everyRowHasCar) {
      return res.status(400).json({ error: 'fitment is required' });
    }
    // patch-supplier-phone-fixes: the portal no longer asks; an older page may still send it (zh or en), but each row's language comes from its name
    if (nameLanguage != null && !['zh', 'en'].includes(nameLanguage)) {
      return res.status(400).json({ error: "nameLanguage must be 'zh' or 'en'" });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items must be a non-empty array' });
    }
    if (items.length > MAX_BULK_IMPORT_ITEMS) {
      return res.status(400).json({ error: `Cannot import more than ${MAX_BULK_IMPORT_ITEMS} items in a single batch` });
    }

    // The real vehicle is shared by the whole batch — validated ONCE,
    // not per item.
    const fitmentResult = fitment ? await validateFitment(fitment, client) : { valid: true };      // patch-supplier-bulk-cars
    if (!fitmentResult.valid) {
      return res.status(400).json({ error: fitmentResult.error });
    }
    const { generationId, year, engineId, transmissionId } = fitment || {};
    // Optional: only some versions of this car, for every row of the batch (none = every version, as for one product).
    const versionChoice = fitment ? await resolveVersionChoice(client, generationId, fitment.versionIds) : { ids: null };
    if (versionChoice.error) {
      return res.status(400).json({ error: versionChoice.error });
    }
    const carCache = new Map();      // patch-supplier-bulk-cars: the same car text is looked up once
    const { rows: reqRows } = await client.query('SELECT * FROM product_requirements WHERE id = 1');
    const requirements = reqRows[0] || { min_photos: 4, photos_required: true, video_required: true };

    const results = [];
    const seenOe = new Map();          // OE key -> the first row of this file that has it
    await client.query('BEGIN');
    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {};
      const { oemNumber, itemName } = item;
      let { price } = item;
      const noPrice = price === undefined || price === null || price === '' || !(Number(price) > 0);
      if (!oemNumber || !itemName || (noPrice && !fromFile)) {
        results.push({ index: i, success: false, error: fromFile ? 'The OE number and the part name are required' : 'oemNumber, itemName, and a positive price are all required' });
        continue;
      }
      if (noPrice) price = 0;      // patch-smart-import: a draft until the supplier adds the price
      // patch-supplier-mass-ready: the row's stock, 1 to 100 as for one product (the portal sends the file's Stock column, else the number on the page); none: 100 (patch-stock-defaults)
      const stockGiven = item.stockQuantity !== undefined && item.stockQuantity !== null && item.stockQuantity !== '';
      const stock = stockGiven ? Number(item.stockQuantity) : 100;
      if (!Number.isInteger(stock) || stock < 1 || stock > 100) {
        results.push({ index: i, success: false, error: 'Stock must be a whole number from 1 to 100' });
        continue;
      }
      // A row with its three cells filled is imported even when its name is outside the name rule: the rule is reported as a warning.
      const nameWarning = validateSupplierName(itemName, 'itemName', supplierNameMinimums(requirements));
      // patch-supplier-bulk-cars: the row's own car (Brand, Model, Years), else the car on the page
      const rowCar = hasCar(item.car) ? await resolveRowCar(client, item.car, carCache) : null;
      if (rowCar && rowCar.error) {
        results.push({ index: i, success: false, error: rowCar.error });
        continue;
      }
      if (!rowCar && !fitment) {
        results.push({ index: i, success: false, error: 'No car: choose the car on the page, or fill Brand, Model and Years' });
        continue;
      }
      // The same OE number AND the same name again in this file (for the same car): only its first row counts; the others are skipped.
      // patch-bulk-same-oe-names: the same OE number with another name (left / right) is another product.
      const key = oeKey(oemNumber);
      const nk = nameKey(itemName);
      const seenKey = rowCar ? `${key}|${nk}|${rowCar.label}` : `${key}|${nk}`;
      if (seenOe.has(seenKey)) {
        results.push({ index: i, success: false, repeated: true, error: `Repeated in this file (same OE number and name as row ${seenOe.get(seenKey) + 1}): skipped` });
        continue;
      }
      seenOe.set(seenKey, i);
      // The same OE number for exactly this car (brand, model, year and versions): update that product's price (RMB) instead of adding a product;
      // nothing else changes. The same OE number for another car is a new product.
      const sameCar = rowCar
        ? (await client.query(
          `SELECT DISTINCT p.id, p.oem_number, p.name, p.name_zh, p.name_ar FROM products p JOIN product_fitment_entries pfe ON pfe.product_id = p.id
           WHERE p.supplier_id = $1 AND p.deleted_at IS NULL AND pfe.generation_id = ANY($2)`, [req.user.supplierId, rowCar.entries.map((e) => e.generationId)]
        )).rows.filter((r) => oeKey(r.oem_number) === key && [r.name, r.name_zh, r.name_ar].some((n) => n && nameKey(n) === nk)).map((r) => r.id)
        : (await findSameCarProducts(client, req.user.supplierId, [key], generationId, year, versionChoice.ids, { byName: true })).get(`${key}|${nk}`) || [];
      if (sameCar.length > 0 && noPrice) {      // patch-smart-import: already in the shop, and the file has no price: nothing to change
        results.push({ index: i, success: true, productId: sameCar[0], status: 'unchanged', updatedCount: 0, missing: [], nameWarning: null });
        continue;
      }
      if (sameCar.length > 0) {
        // patch-supplier-mass-ready: and the stock, when the row has one
        if (stockGiven) await client.query('UPDATE products SET price = $1, stock_quantity = $3 WHERE id = ANY($2)', [price, sameCar, stock]);
        else await client.query('UPDATE products SET price = $1 WHERE id = ANY($2)', [price, sameCar]);
        results.push({ index: i, success: true, productId: sameCar[0], status: 'updated', updatedCount: sameCar.length, missing: [], nameWarning: null });
        continue;
      }
      // The row's photos and video (uploaded by the portal first, as for one product): at most the number Settings asks for.
      const images = Array.isArray(item.images) ? item.images.filter((u) => typeof u === 'string' && u.trim()).map((u) => u.trim()) : [];
      if (images.length > photoLimits(requirements).max) {      // patch-photos-up-to-4
        results.push({ index: i, success: false, error: `At most ${photoLimits(requirements).max} product photos (got ${images.length})` });
        continue;
      }
      const videoUrl = typeof item.videoUrl === 'string' && item.videoUrl.trim() ? item.videoUrl.trim() : null;

      const { category, part } = await tryMatchCategoryAndPart(item.category, item.part, client);
      // Position: the row's own, else what the part's name says ("Front Brake Disc" -> Front); optional, as for one product.
      const position = tryMatchPosition(item.position) || positionFromPartName(part);
      // A row whose part has a weight and size set by the admin (migration 104) keeps none of its own; the part's are used.
      const rowPartShipping = category && part ? await getPartShipping(category, part, client) : null;
      const dims = rowPartShipping ? { weightKg: null, lengthCm: null, widthCm: null, heightCm: null } : tryMatchDimensions(item);

      // A row with everything one product needs goes straight to review ('translating'); any other row is a draft that keeps what it has.
      // weight and size: set by Leap, never required of the supplier
      const check = validateCompleteFields({ category, part, position: position || 'Universal', ...dims, images, videoUrl, shippingFromPart: true }, requirements);
      // patch-moderation-everything: EVERY row goes to admin Moderation; a row that misses something carries what it misses (Leap asks the supplier)
      const status = 'translating';
      const missing = [];
      if (noPrice) missing.push('price');
      if (!(check.valid && !noPrice)) {
        if (!category) missing.push('category');
        if (!part) missing.push('part');
        if (images.length < photoLimits(requirements).min) missing.push('photos');      // patch-photos-up-to-4
        if (requirements.video_required && !videoUrl) missing.push('video');
      }

      const id = `p_${Date.now()}_${i}_${crypto.randomBytes(3).toString('hex')}`;      // patch-supplier-mass-ready
      await client.query(
        `INSERT INTO products
           (id, supplier_id, name, name_zh, category, part, position, oem_number,
            price, currency_code, status, weight_kg, length_cm, width_cm, height_cm, video_url, stock_quantity)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, (SELECT currency_code FROM suppliers WHERE id = $2), $10, $11, $12, $13, $14, $15, $16)`,      // patch-supplier-mass-ready: + stock      // patch-supplier-currency: the supplier's own currency
        [
          id, req.user.supplierId,
          fromFile && item.nameEn ? String(item.nameEn).slice(0, 200) : itemName,      // patch-smart-import: the English name when the file has one
          fromFile && item.nameZh ? String(item.nameZh).slice(0, 200) : nameLanguageOf(String(itemName)) === 'zh' ? itemName : null,      // patch-supplier-phone-fixes
          category, part, position, oemNumber, price, status,
          dims.weightKg, dims.lengthCm, dims.widthCm, dims.heightCm, videoUrl, stock,
        ]
      );
      const exactFit = fromFile && rowCar && rowCar.allYears ? await exactFitEntries(client, rowCar, item.fit) : null;      // patch-exact-fit
      if (exactFit) {      // patch-exact-fit: the generation(s) / versions the supplier confirmed for a car the file gave no years for
        for (const e of exactFit) await insertFitmentEntry(client, id, { generationId: e.generationId, year: e.year }, e.versionIds);
      } else if (rowCar) {      // patch-supplier-bulk-cars: every year of every model in the row (all versions)
        for (const e of rowCar.entries) await insertFitmentEntry(client, id, { generationId: e.generationId, year: e.year }, null);
        // patch-exact-fit: a car from a file with no years and no generation picked: "all years: not given" (no green "Confirmed fit" for the buyer)
        // patch-model-only-fit: any row with no years (a file or the bulk template): listed for the model only (brand, model, part number)
        if (rowCar.allYears) await client.query('UPDATE products SET fit_unconfirmed = true WHERE id = $1', [id]);
      } else {
        await insertFitmentEntry(client, id, { generationId, year, engineId, transmissionId }, versionChoice.ids);
      }
      for (let k = 0; k < images.length; k++) {
        await client.query('INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)', [id, images[k], k]);
      }
      results.push({ index: i, success: true, productId: id, status, missing, nameWarning: nameWarning || null, car: rowCar ? rowCar.label : null, missingYears: rowCar ? rowCar.missingYears : [] });      // patch-supplier-bulk-cars: + car
    }
    await client.query('COMMIT');

    res.status(201).json({ results });
    require('../productFlow/service').processSoon(results.filter((r) => r.success && r.status === 'translating').map((r) => r.productId));      // patch-products-go-live
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// GET /me/products/export-fitment — for the Products export (sheet 2): one row per product and car (brand, model, generation), with
// the years and the versions chosen (none chosen: every version). Only this supplier's products.
router.get('/me/products/export-fitment', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT pfe.product_id, vb.name AS brand, vm.name AS model, vg.name AS generation,
              MIN(pfe.year) AS year_from, MAX(pfe.year) AS year_to,
              COALESCE(array_agg(DISTINCT vv.name ORDER BY vv.name) FILTER (WHERE vv.id IS NOT NULL), '{}') AS versions_en,
              COALESCE(array_agg(DISTINCT COALESCE(vv.name_zh, vv.name) ORDER BY COALESCE(vv.name_zh, vv.name)) FILTER (WHERE vv.id IS NOT NULL), '{}') AS versions_zh
       FROM product_fitment_entries pfe
       JOIN products p ON p.id = pfe.product_id AND p.supplier_id = $1
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       JOIN vehicle_brands vb ON vb.id = vm.brand_id
       LEFT JOIN product_fitment_entry_versions pfev ON pfev.entry_id = pfe.id
       LEFT JOIN vehicle_versions vv ON vv.id = pfev.version_id
       GROUP BY pfe.product_id, vb.name, vm.name, vg.name
       ORDER BY pfe.product_id, vb.name, vm.name, vg.name`,
      [req.user.supplierId]
    );
    res.json(rows.map((r) => ({
      productId: r.product_id, brand: r.brand, model: r.model, generation: r.generation,
      yearFrom: r.year_from, yearTo: r.year_to, versionsEn: r.versions_en, versionsZh: r.versions_zh,
    })));
  } catch (err) {
    next(err);
  }
});

// GET /me/products/drafts — this supplier's own real bulk-imported
// drafts still needing completion before they can be submitted for
// real moderation. Reports exactly what's still missing per item so
// the portal can show a real, specific "needs: photos, category" state
// rather than a generic "incomplete."
router.get('/me/products/drafts', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows: reqRows } = await db.query('SELECT * FROM product_requirements WHERE id = 1');
    const requirements = reqRows[0] || { min_photos: 4, photos_required: true, video_required: true };
    const { rows } = await db.query(
      `SELECT p.*, COALESCE(img.count, 0) AS photo_count
       FROM products p
       LEFT JOIN (SELECT product_id, COUNT(*) AS count FROM product_images GROUP BY product_id) img ON img.product_id = p.id
       WHERE p.supplier_id = $1 AND p.deleted_at IS NULL AND (p.status = 'draft' OR (p.status = 'inactive' AND p.rejected_at IS NOT NULL))      -- drafts, and the products Leap rejected
       ORDER BY COALESCE(p.rejected_at, p.created_at) DESC`,
      [req.user.supplierId]
    );
    const withAll = await attachManyImagesAndFitment(rows.map(toProductDto));      // patch-supplier-lists-light: 3 queries, not 3 per draft
    const dtos = await Promise.all(rows.map(async (row, idx) => {
      const dto = withAll[idx];
      const asked = row.asked_at ? { askedAt: row.asked_at, askedFor: row.asked_for || [], askNote: row.ask_note || null } : {};      // patch-moderation-everything: what Leap asked for
      if (row.rejected_at) return { ...dto, ...asked, missing: [] };      // rejected by Leap: it shows its reasons instead
      const missing = [];
      if (!(Number(row.price) > 0)) missing.push('price');      // patch-smart-import: a product read from a file without a price
      if (!row.category) missing.push('category');
      if (!row.part) missing.push('part');
      // position: not required any more
      if (Number(row.photo_count) < photoLimits(requirements).min) missing.push('photos');      // patch-photos-up-to-4
      if (requirements.video_required && !row.video_url) missing.push('video');
      return { ...dto, ...asked, missing };      // patch-moderation-everything
    }));
    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

// PATCH /me/products/:id/complete — the real finishing step: fills in
// whichever of category/part/position/dimensions weren't already set
// (or overrides them), requires the real 3 photos, and — only once
// every real requirement is met — moves the draft into 'translating',
// entering the exact same real moderation queue every product goes
// through. Real ownership enforced via the WHERE clause, and only a
// genuine draft can be completed (an already-submitted product can't
// be re-completed through this endpoint).
router.patch('/me/products/:id/complete', requireAuth, requireRole('supplier'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const draftCheck = await client.query(
      `SELECT * FROM products WHERE id = $1 AND supplier_id = $2 AND status = 'draft'`,
      [req.params.id, req.user.supplierId]
    );
    if (draftCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Draft product not found' });
    }
    const draft = draftCheck.rows[0];

    const category = req.body.category || draft.category;
    const part = req.body.part || draft.part;
    const position = req.body.position || draft.position;
    const weightKg = req.body.weightKg ?? (draft.weight_kg === null ? null : Number(draft.weight_kg));
    const lengthCm = req.body.lengthCm ?? (draft.length_cm === null ? null : Number(draft.length_cm));
    const widthCm = req.body.widthCm ?? (draft.width_cm === null ? null : Number(draft.width_cm));
    const heightCm = req.body.heightCm ?? (draft.height_cm === null ? null : Number(draft.height_cm));
    const images = req.body.images;
    const videoUrl = req.body.videoUrl ?? draft.video_url;
    // patch-smart-import: a draft read from a file may still need its price
    const newPrice = req.body.price !== undefined && req.body.price !== null && req.body.price !== '' ? Number(req.body.price) : null;
    if (newPrice !== null && !(newPrice > 0 && newPrice < 1e9)) return res.status(400).json({ error: 'The price must be more than 0' });
    const finalPrice = newPrice !== null ? newPrice : Number(draft.price);
    if (!(finalPrice > 0)) return res.status(400).json({ error: 'Add the price' });

    if (category && category !== draft.category) {
      const { category: matchedCategory } = await tryMatchCategoryAndPart(category, null, client);
      if (!matchedCategory) {
        return res.status(400).json({ error: 'Unknown category' });
      }
    }
    if (part && category) {
      const { part: matchedPart } = await tryMatchCategoryAndPart(category, part, client);
      if (!matchedPart) {
        return res.status(400).json({ error: 'part must be a real part belonging to the given category' });
      }
    }

    const { rows: reqRows } = await client.query('SELECT * FROM product_requirements WHERE id = 1');
    const requirements = reqRows[0] || { min_photos: 4, photos_required: true, video_required: true };
    // A part with a weight and size set by the admin supplies them: the supplier enters none, and the product stores none of its own (migration 104).
    const partShipping = await getPartShipping(category, part, client);
    const shippingFromPart = Boolean(partShipping);
    // weight and size: set by Leap, never required of the supplier
    const validation = validateCompleteFields({ category, part, position, weightKg, lengthCm, widthCm, heightCm, images, videoUrl, shippingFromPart: true }, requirements);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    await client.query('BEGIN');
    await client.query(
      `UPDATE products SET
         category = $1, part = $2, position = $3, weight_kg = $4, length_cm = $5, width_cm = $6, height_cm = $7,
         video_url = $8, status = 'translating', price = $10,
         supplier_answered_at = CASE WHEN asked_at IS NOT NULL THEN now() ELSE supplier_answered_at END, asked_at = NULL      -- patch-moderation-everything: back to Moderation, marked
       WHERE id = $9`,
      [category, part, position, shippingFromPart ? null : weightKg, shippingFromPart ? null : lengthCm, shippingFromPart ? null : widthCm, shippingFromPart ? null : heightCm, videoUrl || null, req.params.id, finalPrice]
    );
    await client.query('DELETE FROM product_images WHERE product_id = $1', [req.params.id]);
    for (let i = 0; i < images.length; i++) {
      await client.query('INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)', [req.params.id, images[i], i]);
    }
    await client.query('COMMIT');

    const { rows } = await db.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    res.json(await attachImagesAndFitment(toProductDto(rows[0])));
    require('../productFlow/service').processSoon([req.params.id]);      // patch-products-go-live
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// PATCH /supplier/me/products/:id — edit price/stock. Ownership enforced
// via the WHERE clause (supplier_id = $N), not just a lookup-then-check —
// an UPDATE that matches zero rows because it belongs to someone else
// looks identical to "not found", which is the correct thing to leak here.
// PATCH /supplier/me/products/bulk-price-update
// { productIds: string[], adjustmentType: 'percent'|'flat', adjustmentValue: number }
//
// REAL BUG-PRONE ORDERING, HANDLED CORRECTLY: this route is deliberately
// registered BEFORE the PATCH /me/products/:id route below -- Express
// matches routes in registration order, and :id is a wildcard that
// would otherwise swallow the literal string "bulk-price-update" as if
// it were a real product id, silently routing every bulk request to
// the wrong (single-product) handler instead.
//
// A real, single SQL UPDATE, not a fetch-then-recompute-in-JS loop --
// each matched product's OWN existing price feeds the expression
// directly, so a batch with different starting prices is adjusted
// correctly in one query, not stale data from before the request
// started. Clamped at a real minimum (0.01) so a large enough negative
// adjustment can't produce a zero or negative price.
// PATCH /me/products/:id/resubmit — a product Leap rejected in Catalog moderation (migration 118), fixed by the supplier and sent
// back for review. The name, category and part, OE number, price, photos and video can be changed; the reasons are cleared.
router.patch('/me/products/:id/resubmit', requireAuth, requireRole('supplier'), async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { rows: found } = await client.query(
      `SELECT * FROM products WHERE id = $1 AND supplier_id = $2 AND status = 'inactive' AND rejected_at IS NOT NULL`,
      [req.params.id, req.user.supplierId]
    );
    if (found.length === 0) return res.status(404).json({ error: 'Rejected product not found' });
    const p = found[0];
    const b = req.body || {};
    const nameZh = typeof b.nameZh === 'string' ? b.nameZh.trim() : (p.name_zh || '');
    const oemNumber = typeof b.oemNumber === 'string' ? b.oemNumber.trim() : (p.oem_number || '');
    const price = b.price !== undefined && b.price !== null && b.price !== '' ? Number(b.price) : Number(p.price);
    const images = b.images;
    const videoUrl = b.videoUrl ?? p.video_url;
    let category = p.category;
    let part = p.part;
    if (b.category !== undefined || b.part !== undefined) {
      const matched = await tryMatchCategoryAndPart(b.category, b.part, client);
      if (!matched.category || !matched.part) return res.status(400).json({ error: 'part must be a real part belonging to the given category' });
      category = matched.category;
      part = matched.part;
    }
    const missing = [];
    if (!nameZh) missing.push('nameZh');
    if (!oemNumber) missing.push('oemNumber');
    if (missing.length > 0) return res.status(400).json({ error: `Missing required field(s): ${missing.join(', ')}` });
    if (!Number.isFinite(price) || price <= 0) return res.status(400).json({ error: 'price must be a positive number' });
    const { rows: reqRows } = await client.query('SELECT * FROM product_requirements WHERE id = 1');
    const requirements = reqRows[0] || { min_photos: 4, photos_required: true, video_required: true };
    const nameError = validateSupplierName(nameZh, 'nameZh', supplierNameMinimums(requirements));
    if (nameError) return res.status(400).json({ error: nameError });
    // the same photo / video rules as completing a draft (weight, size and position are not asked)
    const validation = validateCompleteFields({ category, part, position: p.position, images, videoUrl, shippingFromPart: true }, requirements);
    if (!validation.valid) return res.status(400).json({ error: validation.error });

    await client.query('BEGIN');
    await client.query(
      `UPDATE products SET name_zh = $2, category = $3, part = $4, oem_number = $5, price = $6, video_url = $7, status = 'translating',
         rejection_reasons = NULL, rejection_note = NULL, rejected_at = NULL
       WHERE id = $1`,
      [req.params.id, nameZh, category, part, oemNumber, price, videoUrl || null]
    );
    await client.query('DELETE FROM product_images WHERE product_id = $1', [req.params.id]);
    for (let i = 0; i < images.length; i++) {
      await client.query('INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)', [req.params.id, images[i], i]);
    }
    await client.query('COMMIT');
    res.json({ id: req.params.id, status: 'translating' });
    require('../productFlow/service').processSoon([req.params.id]);      // patch-products-go-live
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.patch('/me/products/bulk-price-update', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { productIds, adjustmentType, adjustmentValue } = req.body || {};
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ error: 'productIds is required and must be non-empty' });
    }
    if (!['percent', 'flat'].includes(adjustmentType)) {
      return res.status(400).json({ error: "adjustmentType must be 'percent' or 'flat'" });
    }
    if (typeof adjustmentValue !== 'number' || Number.isNaN(adjustmentValue)) {
      return res.status(400).json({ error: 'adjustmentValue must be a real number' });
    }

    const priceExpr = adjustmentType === 'percent'
      ? `GREATEST(price * (1 + $1 / 100.0), 0.01)`
      : `GREATEST(price + $1, 0.01)`;

    // patch-moderation-everything: the live products' new prices wait for Leap; the others change at once
    const { rows: live } = await db.query(`SELECT id, ${priceExpr} AS new_price FROM products WHERE id = ANY($2::text[]) AND supplier_id = $3 AND status = 'active' AND deleted_at IS NULL`, [adjustmentValue, productIds, req.user.supplierId]);
    for (const r of live) await require('./changeRequests').requestChange(db, { productId: r.id, supplierId: req.user.supplierId, price: Number(r.new_price) });
    const { rows } = await db.query(
      `UPDATE products SET price = CASE WHEN status = 'active' THEN price ELSE ${priceExpr} END
       WHERE id = ANY($2::text[]) AND supplier_id = $3
       RETURNING *`,
      [adjustmentValue, productIds, req.user.supplierId]
    );
    const pending = await require('./changeRequests').pendingFor(db, rows.map((r) => r.id));
    const dtos = await Promise.all(rows.map((r) => attachImagesAndFitment(toProductDto(r))));
    res.json(dtos.map((d) => (pending.has(d.id) ? { ...d, pendingChange: pending.get(d.id) } : d)));
  } catch (err) {
    next(err);
  }
});

// PATCH /supplier/me/products/bulk-update { productIds, priceAdjustment?: { type: 'percent'|'flat', value }, stockQuantity?, lowStockThreshold? }
// Bulk edit of the supplier's own products: the price (a percentage or a flat RMB amount, never below 0.01), the stock (set to a number)
// and the low-stock threshold (set to a number). Anything left out is unchanged. Registered BEFORE /me/products/:id (Express matches in order).
router.patch('/me/products/bulk-update', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { productIds, priceAdjustment, stockQuantity, lowStockThreshold } = req.body || {};
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ error: 'productIds is required and must be non-empty' });
    }
    if (priceAdjustment === undefined && stockQuantity === undefined && lowStockThreshold === undefined) {
      return res.status(400).json({ error: 'Provide at least one of: priceAdjustment, stockQuantity, lowStockThreshold' });
    }
    // patch-bulk-edit-quick: + 'set' (every selected product gets this price, more than 0)
    if (priceAdjustment !== undefined && (!priceAdjustment || !['percent', 'flat', 'set'].includes(priceAdjustment.type) || typeof priceAdjustment.value !== 'number' || Number.isNaN(priceAdjustment.value) || (priceAdjustment.type === 'set' && !(priceAdjustment.value > 0)))) {
      return res.status(400).json({ error: "priceAdjustment must be { type: 'percent', 'flat' or 'set', value: a number } (a set price more than 0)" });
    }
    if (stockQuantity !== undefined && (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 100)) {      // patch-stock-video-progress: 0 to 100
      return res.status(400).json({ error: 'stockQuantity must be a whole number from 0 to 100' });
    }
    if (lowStockThreshold !== undefined && (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0)) {
      return res.status(400).json({ error: 'lowStockThreshold must be a whole number of 0 or more' });
    }
    // The price is changed only when asked: its value is then the 5th parameter.
    const params = [productIds, req.user.supplierId, stockQuantity ?? null, lowStockThreshold ?? null];
    let priceExpr = 'price';
    if (priceAdjustment !== undefined) {
      params.push(priceAdjustment.value);
      priceExpr = priceAdjustment.type === 'percent' ? 'GREATEST(price * (1 + $5::numeric / 100.0), 0.01)'
        : priceAdjustment.type === 'set' ? 'GREATEST($5::numeric, 0.01)'      // patch-bulk-edit-quick
        : 'GREATEST(price + $5::numeric, 0.01)';
    }
    const { rows: before } = await db.query('SELECT id, stock_quantity FROM products WHERE id = ANY($1::text[]) AND supplier_id = $2', [productIds, req.user.supplierId]);
    // patch-moderation-everything: the live products' new prices wait for Leap; the others change at once; stock never waits
    if (priceAdjustment !== undefined) {
      const { rows: live } = await db.query(`SELECT id, ${priceExpr.split('$5').join('$3')} AS new_price FROM products WHERE id = ANY($1::text[]) AND supplier_id = $2 AND status = 'active' AND deleted_at IS NULL`,
        [productIds, req.user.supplierId, priceAdjustment.value]);
      for (const r of live) await require('./changeRequests').requestChange(db, { productId: r.id, supplierId: req.user.supplierId, price: Number(r.new_price) });
    }
    const { rows } = await db.query(
      `UPDATE products SET
         price = CASE WHEN status = 'active' THEN price ELSE ${priceExpr} END,
         stock_quantity = COALESCE($3::int, stock_quantity),
         low_stock_threshold = COALESCE($4::int, low_stock_threshold)
       WHERE id = ANY($1::text[]) AND supplier_id = $2
       RETURNING *`,
      params
    );
    // Back in stock (0 -> more): the buyers who saved it are told, as for one product.
    const wasEmpty = new Set(before.filter((r) => r.stock_quantity === 0).map((r) => r.id));
    for (const r of rows) if (wasEmpty.has(r.id) && r.stock_quantity > 0) notifyRestock(r).catch((err) => console.error('[back-in-stock] Real notify failed (non-fatal):', err.message));
    const pending = await require('./changeRequests').pendingFor(db, rows.map((r) => r.id));      // patch-moderation-everything
    const dtos = await Promise.all(rows.map((r) => attachImagesAndFitment(toProductDto(r))));
    res.json(dtos.map((d) => (pending.has(d.id) ? { ...d, pendingChange: pending.get(d.id) } : d)));
  } catch (err) {
    next(err);
  }
});

router.patch('/me/products/:id', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { price, stockQuantity, lowStockThreshold, category, part } = req.body || {};
    if (price === undefined && stockQuantity === undefined && lowStockThreshold === undefined && category === undefined && part === undefined) {
      return res.status(400).json({ error: 'Provide at least one of: price, stockQuantity, lowStockThreshold, category and part' });
    }
    // patch-stock-video-progress: stock 0 to 100 (0 = out of stock); a stock above 100 saved before may be sent back unchanged
    if (stockQuantity !== undefined) {
      if (!Number.isInteger(stockQuantity) || stockQuantity < 0) return res.status(400).json({ error: 'stockQuantity must be a whole number from 0 to 100' });
      if (stockQuantity > 100) {
        const { rows: cur } = await db.query('SELECT stock_quantity FROM products WHERE id = $1 AND supplier_id = $2', [req.params.id, req.user.supplierId]);
        if (!cur.length || cur[0].stock_quantity !== stockQuantity) return res.status(400).json({ error: 'stockQuantity must be a whole number from 0 to 100' });
      }
    }
    if (lowStockThreshold !== undefined && (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0)) {
      return res.status(400).json({ error: 'lowStockThreshold must be a whole number of 0 or more' });
    }
    // The category and classification (part) can change together: the part must belong to the category. A product moved to a part that has
    // no weight and size set by Leap must have its own complete set, or its shipping (and so its buyer price) could not be worked out.
    let newCategory = null;
    let newPart = null;
    if (category !== undefined || part !== undefined) {
      if (!category || !part) return res.status(400).json({ error: 'category and part are changed together: send both' });
      const matched = await tryMatchCategoryAndPart(category, part, db);
      if (!matched.category || !matched.part) return res.status(400).json({ error: 'part must be a real part belonging to the given category' });
      const { rows: current } = await db.query('SELECT weight_kg, length_cm, width_cm, height_cm FROM products WHERE id = $1 AND supplier_id = $2', [req.params.id, req.user.supplierId]);
      if (current.length === 0) return res.status(404).json({ error: 'Product not found' });
      const ownSet = ['weight_kg', 'length_cm', 'width_cm', 'height_cm'].every((k) => current[0][k] !== null);
      if (!ownSet && !(await getPartShipping(matched.category, matched.part))) {
        return res.status(400).json({ error: 'This classification has no weight and size set by Leap, and this product has none of its own, so it cannot be moved there. Please contact Leap.', code: 'part_without_shipping' });
      }
      newCategory = matched.category;
      newPart = matched.part;
    }

    // Real back-in-stock detection (new, migration 045) -- captures
    // the real stock level BEFORE this update so a genuine 0 ->
    // positive transition can be detected after it. Only relevant
    // when stockQuantity is actually part of this request.
    let previousStock = null;
    if (stockQuantity !== undefined) {
      const { rows: beforeRows } = await db.query('SELECT stock_quantity FROM products WHERE id = $1 AND supplier_id = $2', [req.params.id, req.user.supplierId]);
      if (beforeRows.length > 0) previousStock = beforeRows[0].stock_quantity;
    }

    // patch-moderation-everything: on a LIVE product, a new price or category/part waits for Leap (buyers keep the current one); stock never waits
    const pendingChange = await require('./changeRequests').requestChange(db, { productId: req.params.id, supplierId: req.user.supplierId, price: price ?? null, category: newCategory, part: newPart });
    const { rows: [now] } = await db.query('SELECT status FROM products WHERE id = $1 AND supplier_id = $2', [req.params.id, req.user.supplierId]);
    const held = now && now.status === 'active';
    const { rows } = await db.query(
      `UPDATE products SET
         price = COALESCE($1, price),
         stock_quantity = COALESCE($2, stock_quantity),
         low_stock_threshold = COALESCE($3, low_stock_threshold),
         category = COALESCE($6, category),
         part = COALESCE($7, part)
       WHERE id = $4 AND supplier_id = $5
       RETURNING *`,
      [held ? null : (price ?? null), stockQuantity ?? null, lowStockThreshold ?? null, req.params.id, req.user.supplierId, held ? null : newCategory, held ? null : newPart]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Product not found' });

    // Real, best-effort -- a genuine 0 -> positive transition, and
    // only that (raising 3 to 10 was never actually unavailable to a
    // buyer). Never blocks or fails the real product update itself.
    if (previousStock === 0 && rows[0].stock_quantity > 0) {
      notifyRestock(rows[0]).catch((err) => console.error('[back-in-stock] Real notify failed (non-fatal):', err.message));
    }

    const dto = await attachImagesAndFitment(toProductDto(rows[0]));
    res.json(pendingChange ? { ...dto, pendingChange } : dto);      // patch-moderation-everything
  } catch (err) {
    next(err);
  }
});

// GET /supplier/me/search?q=  -- patch-supplier-search-logo: the top bar's search, over this supplier's OWN products, orders and returns
// (at most 6 / 6 / 4). A part name, an OEM number, an order or case number; 2 letters at least.
router.get('/me/search', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) return res.json({ products: [], orders: [], returns: [] });
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const supplierId = req.user.supplierId;
    const { rows: products } = await db.query(
      `SELECT p.id, p.name, p.name_zh, p.oem_number, p.stock_quantity, p.status,
              (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order LIMIT 1) AS photo
       FROM products p
       WHERE p.supplier_id = $1 AND p.deleted_at IS NULL
         AND (p.name ILIKE $2 OR p.name_zh ILIKE $2 OR p.oem_number ILIKE $2 OR p.id ILIKE $2)
       ORDER BY (p.status = 'active') DESC, p.name ASC LIMIT 6`, [supplierId, like]);
    const { rows: orders } = await db.query(
      `SELECT so.id, so.order_id, so.status, o.placed_at,
              (SELECT string_agg(p.name || ' ×' || oli.quantity, ', ' ORDER BY oli.id) FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = so.id) AS items,
              (SELECT string_agg(COALESCE(p.name_zh, p.name) || ' ×' || oli.quantity, ', ' ORDER BY oli.id) FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = so.id) AS items_zh
       FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id
       WHERE so.supplier_id = $1 AND NOT so.awaiting_hub
         AND (so.order_id ILIKE $2 OR so.tracking_number ILIKE $2 OR EXISTS (
               SELECT 1 FROM order_line_items oli JOIN products p ON p.id = oli.product_id
               WHERE oli.sub_order_id = so.id AND (p.name ILIKE $2 OR p.name_zh ILIKE $2 OR p.oem_number ILIKE $2)))
       ORDER BY o.placed_at DESC LIMIT 6`, [supplierId, like]);
    const { rows: returns } = await db.query(
      `SELECT rc.id, rc.order_id, rc.status, rc.reason, rc.created_at,
              (SELECT string_agg(p.name, ', ') FROM order_line_items oli JOIN products p ON p.id = oli.product_id WHERE oli.sub_order_id = so.id) AS items
       FROM return_cases rc JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
       WHERE so.supplier_id = $1
         AND (rc.id ILIKE $2 OR rc.order_id ILIKE $2 OR EXISTS (
               SELECT 1 FROM order_line_items oli JOIN products p ON p.id = oli.product_id
               WHERE oli.sub_order_id = so.id AND (p.name ILIKE $2 OR p.name_zh ILIKE $2 OR p.oem_number ILIKE $2)))
       ORDER BY rc.created_at DESC LIMIT 4`, [supplierId, like]);
    res.json({
      products: products.map((p) => ({ id: p.id, name: p.name, nameZh: p.name_zh || null, oemNumber: p.oem_number || null, stock: p.stock_quantity, status: p.status, photo: p.photo || null })),
      orders: orders.map((o) => ({ subOrderId: o.id, orderId: o.order_id, status: o.status, placedAt: o.placed_at, items: o.items || '', itemsZh: o.items_zh || '' })),
      returns: returns.map((r) => ({ id: r.id, orderId: r.order_id, status: r.status, reason: r.reason, items: r.items || '' })),
    });
  } catch (err) {
    next(err);
  }
});

// PUT /supplier/me/logo { url | null } -- patch-supplier-search-logo: the supplier's logo / photo (uploaded first with POST /uploads/product-image?purpose=logo)
router.put('/me/logo', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const url = req.body?.url;
    const clean = url === null ? null : (typeof url === 'string' && url.length <= 600 && (/^\/uploads\/[A-Za-z0-9._-]+$/.test(url) || /^https:\/\/[^\s"'<>]+$/.test(url)) ? url : undefined);
    if (clean === undefined) return res.status(400).json({ error: 'Upload the picture first, then save it.' });
    const { rows } = await db.query('UPDATE suppliers SET logo_url = $2 WHERE id = $1 RETURNING logo_url', [req.user.supplierId, clean]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json({ logoUrl: rows[0].logo_url });
  } catch (err) {
    next(err);
  }
});

// GET /supplier/me/orders — this supplier's sub-orders only (SUP-020),
// with the buyer never exposed beyond what's needed to ship (no direct
// buyer contact — all communication routes through the Platform).
router.get('/me/orders', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const { rows: subOrders } = await db.query(
      `SELECT so.id, so.order_id, so.status, so.tracking_number, so.hub_id, h.name AS hub_name, h.address AS hub_address, o.placed_at, hs.id AS hub_shipment_id, hs.status AS hub_shipment_status, so.respond_by, so.accepted_at, so.refused_at, so.refusal_reason, so.refusal_note, so.resend_count, so.direct_ship,
              so.refusal_request_status, so.refusal_request_prices, so.refusal_request_days, so.refusal_admin_note, so.refusal_decided_at, so.refusal_no_request,      -- patch-refusal-requests
              o.replacement_of, (SELECT fc.supplier_eta FROM fault_cases fc WHERE fc.replacement_order_id = so.order_id ORDER BY fc.id DESC LIMIT 1) AS replacement_ship_by      -- patch-replacement-accepted
       FROM supplier_sub_orders so
       JOIN orders o ON o.id = so.order_id
       LEFT JOIN hubs h ON h.id = so.hub_id
       LEFT JOIN hub_shipments hs ON hs.sub_order_id = so.id
       WHERE so.supplier_id = $1 AND NOT so.awaiting_hub      -- patch-hub-first: hidden until Leap assigns the hub
       ORDER BY o.placed_at DESC`,
      [req.user.supplierId]
    );

    // the answer time from admin > Orders > Rules, for the portal's countdown (24 hours when the rules are not there yet)
    let answerWindowHours = 24;
    try { answerWindowHours = (await require('../orderResponse/noAnswer').getRules()).waitHours || 24; } catch (err) { /* rules not installed: 24 h */ }
    // patch-supplier-lists-light: the lines of every order, and their cars, in 2 queries (it was 2 queries per order, one after another, every 5 seconds)
    const { rows: allLines } = subOrders.length ? await db.query(
      `SELECT oli.sub_order_id, oli.id AS line_id, oli.product_id, oli.quantity, oli.supplier_unit_price_cny, p.name, p.name_zh AS name_zh, p.oem_number      /* patch-opp-tidy: the item's part number */
       FROM order_line_items oli JOIN products p ON p.id = oli.product_id
       WHERE oli.sub_order_id = ANY($1)
       ORDER BY oli.id`,
      [subOrders.map((so) => so.id)]
    ) : { rows: [] };
    const linesOf = new Map();
    allLines.forEach((l) => { const k = String(l.sub_order_id); if (!linesOf.has(k)) linesOf.set(k, []); linesOf.get(k).push(l); });
    const productCars = await loadProductCars(db, allLines.map((i) => i.product_id));      // the part's photo and the car(s) it is listed for: never the buyer's car
    // patch-supplier-sees-delivery: straight to the buyer: delivered (when, who received it), the latest "couldn't deliver", and when it is paid.
    // Never the delivery photos, the buyer's code or the location.
    const deliveryOf = new Map();
    if (subOrders.some((so) => so.direct_ship)) {
      try {
        const { rows: dv } = await db.query(
          `SELECT hs.sub_order_id, hs.status, hs.delivered_at,
                  (SELECT dp.received_by FROM delivery_proofs dp WHERE dp.shipment_id = hs.id AND dp.marked_delivered ORDER BY dp.id LIMIT 1) AS received_by,
                  (SELECT da.created_at FROM delivery_attempts da WHERE da.shipment_id = hs.id ORDER BY da.created_at DESC, da.id DESC LIMIT 1) AS attempt_at,
                  (SELECT da.reason FROM delivery_attempts da WHERE da.shipment_id = hs.id ORDER BY da.created_at DESC, da.id DESC LIMIT 1) AS attempt_reason
           FROM hub_shipments hs JOIN supplier_sub_orders so ON so.id = hs.sub_order_id
           WHERE so.supplier_id = $1 AND so.direct_ship AND hs.hub_id IS NULL AND hs.status IN ('shipped_to_buyer', 'delivered')`, [req.user.supplierId]);
        const terms = require('../payouts/terms');
        const { rows: money } = dv.length ? await db.query(`${terms.ledgerCte('so.supplier_id = $1 AND so.direct_ship')} SELECT sub_order_id, state, due_at, payment_term, payout_id FROM ledger`, [req.user.supplierId]) : { rows: [] };
        const pay = new Map(money.map((m) => [String(m.sub_order_id), m]));
        for (const d of dv) {
          const delivered = d.status === 'delivered';
          if (!delivered && !d.attempt_at) continue;
          const m = pay.get(String(d.sub_order_id));
          deliveryOf.set(String(d.sub_order_id), {
            delivered, deliveredAt: delivered ? d.delivered_at : null, receivedBy: delivered ? d.received_by || null : null,
            attempt: !delivered && d.attempt_at ? { at: d.attempt_at, reason: d.attempt_reason } : null,
            payment: delivered && m ? { state: m.state, dueAt: m.due_at || null, term: m.payment_term || 'after_return_window', payoutId: m.payout_id || null } : null,
          });
        }
      } catch (err) { console.warn('[supplier] delivery info (non-fatal):', err.message); }
    }
    const result = [];
    for (const so of subOrders) {
      const items = linesOf.get(String(so.id)) || [];
      result.push({
        subOrderId: so.id,
        orderId: so.order_id,
        status: (deliveryOf.get(String(so.id)) || {}).delivered && so.status === 'shipped' ? 'delivered' : so.status,      // patch-supplier-sees-delivery
        delivery: deliveryOf.get(String(so.id)) || null,
        trackingNumber: so.tracking_number,
        hubId: so.hub_id,
        hubName: so.hub_name,
        hubAddress: so.hub_address,
        hubShipmentId: so.hub_shipment_id,
        hubShipmentStatus: so.hub_shipment_status || null,      // patch-hub-checkout-fixes: the hub label is hidden once the hub shipped it
        // patch-direct-inspection: shipped straight to the buyer after Leap approves the photos
        directShip: Boolean(so.direct_ship),
        inspection: so.direct_ship ? await require('../directInspection/service').getForSupplier(so.id) : null,
        // patch-gulf-courier: to a Gulf buyer: LEAP's courier collects it ({ toCountry, booked, courier, trackingNumber, pickupOn })
        gulf: so.direct_ship && !['delivered', 'cancelled'].includes(so.status) ? await require('../localSales/gulfCourier').supplierView(so.id).catch(() => null) : null,
        placedAt: so.placed_at,
        respondBy: so.respond_by,
        answerWindowHours,
        timesSent: (so.resend_count || 0) + 1,
        acceptedAt: so.accepted_at,
        refusedAt: so.refused_at,
        refusalReason: so.refusal_reason,
        refusalNote: so.refusal_note,
          // What this supplier may do right now (see ./orderRules.js): the portal shows only these, the server enforces them.
          ...describeControls({ status: so.status, hubShipmentStatus: so.hub_shipment_status, direct: Boolean(so.direct_ship), leapDeciding: so.status === 'pending' && ['waiting', 'staff'].includes(so.refusal_request_status) }),
          // patch-refusal-requests: the supplier's request to Leap and Leap's answer ('waiting' and 'staff' show the same to the supplier: waiting for Leap)
          refusalRequest: so.refusal_request_status ? { status: so.refusal_request_status === 'staff' ? 'waiting' : so.refusal_request_status, prices: so.refusal_request_prices || null, days: so.refusal_request_days, adminNote: so.refusal_admin_note, decidedAt: so.refusal_decided_at } : null,
          noRequest: Boolean(so.refusal_no_request),
          // patch-replacement-accepted: a free replacement for a faulty part: the order it replaces and the date the supplier promised to ship it
          replacementFor: so.replacement_of || null,
          replacementShipBy: so.replacement_ship_by ? new Date(so.replacement_ship_by).toLocaleDateString('en-CA') : null,
          items: items.map((i) => ({ productId: i.product_id, name: i.name, nameZh: i.name_zh || null, oemNumber: i.oem_number || null /* patch-opp-tidy */, quantity: i.quantity, unitPriceCny: i.supplier_unit_price_cny == null ? null : Number(i.supplier_unit_price_cny), vehicle: productCars.get(i.product_id) || null })),
      });
    }
    // patch-supplier-lists-light: the portal reloads every 5 seconds: the same list as last time -> 204, nothing sent
    const version = crypto.createHash('md5').update(JSON.stringify(result)).digest('hex');
    res.set('X-Orders-Version', version);
    if (req.query.v && req.query.v === version) return res.status(204).end();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// PATCH /supplier/me/orders/:subOrderId  { status?, trackingNumber? }
// (SUP-021/022: accept/prepare/ship + tracking). Ownership enforced the
// same way as the product PATCH above.
// PATCH /supplier/me/orders/:subOrderId  { status?, trackingNumber? }
// (SUP-021/022: accept/prepare/ship + tracking).
//
// IMPORTANT MEANING CHANGE (migration 011): 'shipped' here now means
// "shipped to the assigned HUB", NOT "shipped to the buyer" — every
// order now routes Supplier -> Hub -> Buyer, never supplier direct to
// buyer (see services/api/README.md's Inspection Hubs section). A
// supplier CANNOT mark a sub-order 'shipped' until an admin has
// assigned a hub to it (PATCH /hub/assign/:subOrderId) — enforced here,
// not just a UI nicety. The moment a sub-order transitions to 'shipped',
// its hub_shipments row is created automatically (status
// 'awaiting_receipt') — that's the bridge from the supplier's leg to
// the hub's leg of the journey.
router.patch('/me/orders/:subOrderId', requireAuth, requireRole('supplier'), async (req, res, next) => {
  const { status, trackingNumber } = req.body || {};
  // CONFIRMED (migration 027): a supplier's own real leg ends at
  // 'shipped' -- to the assigned hub, never to the buyer directly (see
  // migration 011's original two-leg design). 'delivered' was removed
  // from here entirely -- a supplier has no real visibility into
  // whether a buyer actually received anything; only the hub's own
  // final leg does (see hub/routes.js).
  // 'dispute' used to be allowed here: nothing ever reacted to it (disputes come from the hub), so it is gone.
  if (status !== undefined && !['pending', 'preparing', 'shipped'].includes(status)) {
    return res.status(400).json({ error: "status must be one of: pending, preparing, shipped" });
  }
  if (status === undefined && trackingNumber === undefined) {
    return res.status(400).json({ error: 'Provide at least one of: status, trackingNumber' });
  }

  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');

    // The rules (./orderRules.js): forward only, and nothing at all once the hub has received the parcel or the buyer cancelled it. The row is locked
    // first, so a click cannot slip in between the hub receiving the parcel and this check.
    const current = await client.query('SELECT status, hub_id, tracking_number, direct_ship, refusal_request_status FROM supplier_sub_orders WHERE id = $1 AND supplier_id = $2 FOR UPDATE', [req.params.subOrderId, req.user.supplierId]);      // patch-refusal-requests
    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Sub-order not found' });
    }
    const hubNow = await client.query('SELECT status FROM hub_shipments WHERE sub_order_id = $1 FOR UPDATE', [req.params.subOrderId]);
    const refusal = refuseChange({ status: current.rows[0].status, hubShipmentStatus: hubNow.rows[0]?.status || null, direct: Boolean(current.rows[0].direct_ship), leapDeciding: current.rows[0].status === 'pending' && ['waiting', 'staff'].includes(current.rows[0].refusal_request_status) }, { status, trackingNumber });
    if (refusal) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: refusal.message, code: refusal.code });
    }

    if (status === 'shipped') {
      // "Shipped" needs the courier's tracking number (typed now, or saved before). ALLOW_TEST_SHORTCUTS=true in services/api/.env (automated tests only) skips it.
      const tracking = String(trackingNumber ?? current.rows[0].tracking_number ?? '').replace(/\s/g, '');
      if (tracking.length < 4 && process.env.ALLOW_TEST_SHORTCUTS !== 'true') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: "Enter the courier's tracking number first (at least 4 letters or digits), then mark the parcel shipped.", code: 'tracking_number_required' });
      }
      // patch-gulf-courier: a Gulf part is handed to LEAP's courier: "shipped" only once LEAP has booked the pickup
      if (current.rows[0].direct_ship && current.rows[0].status !== 'shipped') {
        const gulfPart = await require('../localSales/gulfCourier').gulfPartOf(Number(req.params.subOrderId) || 0, client);
        if (gulfPart) {
          const { rows: booked } = await client.query('SELECT 1 FROM gulf_shipments WHERE sub_order_id = $1', [gulfPart.subOrderId]);
          if (!booked.length) {
            await client.query('ROLLBACK');
            return res.status(409).json({ error: "LEAP's courier collects this parcel. Keep it ready: you will see the pickup day here once LEAP books it.", code: 'gulf_courier_not_booked' });
          }
        }
      }
      const ownCheck = { rows: [{ hub_id: current.rows[0].hub_id }] };
      if (!ownCheck.rows[0].hub_id && !current.rows[0].direct_ship) {      // straight to the buyer: no hub (patch-direct-inspection)
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'This sub-order has no inspection hub assigned yet — an admin must assign one before it can be marked shipped.' });
      }
    }

    const { rows } = await client.query(
      `UPDATE supplier_sub_orders SET
         status = COALESCE($1, status),
         accepted_at = CASE WHEN $1::text IN ('preparing', 'shipped') AND accepted_at IS NULL THEN now() ELSE accepted_at END,
         tracking_number = COALESCE($2, tracking_number)
       WHERE id = $3 AND supplier_id = $4
       RETURNING *`,
      [status ?? null, trackingNumber ?? null, req.params.subOrderId, req.user.supplierId]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Sub-order not found' });
    }

    let hubShipmentId = null;
    // patch-direct-inspection: straight to the buyer, the shipment made when Leap approved the photos goes to "shipped to buyer"
    const direct = Boolean(current.rows[0].direct_ship);
    const shippedTracking = String(trackingNumber ?? current.rows[0].tracking_number ?? '').trim();
    if (status === 'shipped' && direct) {
      if (current.rows[0].status !== 'shipped') hubShipmentId = await require('../directInspection/service').markShippedDirect(client, { subOrderId: rows[0].id, trackingNumber: shippedTracking, userId: req.user.sub });
    } else if (status === 'shipped') {
      await client.query(
        `INSERT INTO hub_shipments (sub_order_id, hub_id) VALUES ($1, $2) ON CONFLICT (sub_order_id) DO NOTHING`,
        [rows[0].id, rows[0].hub_id]
      );
      const { rows: hsRows } = await client.query('SELECT id FROM hub_shipments WHERE sub_order_id = $1', [rows[0].id]);
      hubShipmentId = hsRows[0]?.id ?? null;
    }

    // Real trigger #1 (of the 4 confirmed for notifications — see
    // migration 019's header comment): a real sub-order status change
    // to 'shipped' notifies the real buyer that their order is now on
    // its way to the assigned hub. Part of the SAME transaction as the
    // real status update itself, not a separate best-effort step.
    // Only on the real change TO shipped: re-sending "shipped" to correct a tracking number must not notify the buyer a second time.
    if (status === 'shipped' && current.rows[0].status !== 'shipped') {
      const { rows: orderRows } = await client.query('SELECT buyer_id FROM orders WHERE id = $1', [rows[0].order_id]);
      await createNotification({
        userId: orderRows[0]?.buyer_id,
        type: 'order_status',
        // The SUPPLIER shipping is only the leg to our inspection hub -- the buyer's "shipped" notice (with the hub's own
        // tracking number) is sent when the HUB ships it to them (see hub/routes.js). Saying "shipped" here, and
        // emailing the supplier's domestic tracking number, was wrong on both counts.
        ...(direct ? messages.orderShipped(rows[0].order_id, shippedTracking) : messages.orderToInspectionHub(rows[0].order_id)),
        linkType: 'order',
        linkId: rows[0].order_id,
      }, client);
    }

    await client.query('COMMIT');

    // REAL BUG FOUND AND FIXED HERE (same real bug already found and
    // fixed on hub/routes.js's own confirm-delivery handler, found by
    // an actual person reporting a stuck "Pending" request): res.json
    // now happens FIRST -- a real, best-effort email send must never
    // be able to block the real, already-successful response if an
    // SMTP server is ever slow or unreachable.
    // after this change the parcel is either still with the supplier or (just shipped) waiting for the hub to receive it
    res.json({
      subOrderId: rows[0].id, orderId: rows[0].order_id, status: rows[0].status, trackingNumber: rows[0].tracking_number, hubShipmentId,
      ...describeControls({ status: rows[0].status, hubShipmentStatus: hubShipmentId ? (direct ? 'shipped_to_buyer' : 'awaiting_receipt') : (hubNow.rows[0]?.status || null), direct }),
      directShip: direct,
    });
    if (direct && hubShipmentId) require('../directInspection/service').sendShippedEmail(rows[0].order_id, shippedTracking);      // the buyer's "shipped" email, after the reply
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// GET /supplier/me/overview — real aggregate KPIs for this supplier's own
// dashboard landing page. Same honesty principle as the admin dashboard's
// GET /overview (see that module's header comment): NO fabricated ¥
// sales figure. The "settlement currency is RMB" business rule (see
// apps/supplier-portal/README.md) is about how a supplier gets PAID OUT
// once a payout system exists — it does not mean summing raw
// order_line_items amounts (which are in whatever currency the BUYER
// paid in, not RMB) and calling that a real RMB sales total. That would
// require both a payout/commission system and FX conversion, neither of
// which exist yet. Uses counts everywhere a currency amount would be
// fabricated. Also no fake star rating — there's no reviews/ratings
// system in this schema yet (see db/README.md's "not yet covered" list).
router.get('/me/overview', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const supplierId = req.user.supplierId;
    const [totalOrders, pendingOrders, totalListings, pendingReturns, ordersByDay, topProducts, recentOrders, analytics] = await Promise.all([
      db.query('SELECT COUNT(*) AS n FROM supplier_sub_orders WHERE supplier_id = $1 AND NOT awaiting_hub', [supplierId]),
      db.query(`SELECT COUNT(*) AS n FROM supplier_sub_orders WHERE supplier_id = $1 AND NOT awaiting_hub AND status IN ('pending', 'preparing')`, [supplierId]),
      db.query('SELECT COUNT(*) AS n FROM products WHERE supplier_id = $1', [supplierId]),
      db.query(
        `SELECT COUNT(*) AS n FROM return_cases rc JOIN supplier_sub_orders so ON so.id = rc.sub_order_id
         WHERE so.supplier_id = $1 AND rc.status IN ('awaiting', 'in_progress')`,
        [supplierId]
      ),
      db.query(
        // every one of the last 7 days (today and the 6 before), 0 where there were no orders (see the admin overview)
        `SELECT d AS day, COALESCE(c.n, 0) AS n
         FROM generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') AS d
         LEFT JOIN (
           SELECT date_trunc('day', o.placed_at) AS day, COUNT(*) AS n
           FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id
           WHERE so.supplier_id = $1 AND NOT so.awaiting_hub AND o.placed_at >= date_trunc('day', now()) - interval '6 days' GROUP BY 1
         ) c ON c.day = d
         ORDER BY d ASC`,
        [supplierId]
      ),
      db.query(
        `SELECT p.id, p.name, SUM(oli.quantity) AS units
         FROM order_line_items oli
         JOIN supplier_sub_orders so ON so.id = oli.sub_order_id
         JOIN products p ON p.id = oli.product_id
         WHERE so.supplier_id = $1 AND NOT so.awaiting_hub
         GROUP BY p.id, p.name ORDER BY units DESC LIMIT 4`,
        [supplierId]
      ),
      db.query(
        `SELECT so.id AS sub_order_id, so.order_id, so.status, o.placed_at
         FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id
         WHERE so.supplier_id = $1 AND NOT so.awaiting_hub
         ORDER BY o.placed_at DESC LIMIT 5`,
        [supplierId]
      ),
      // Real analytics (confirmed scope, picked from a list of 10 real
      // options): revenue+volume over time, top-selling products,
      // order status breakdown, low-stock products, payout summary --
      // added alongside the existing real overview fields above,
      // none of which are removed or changed, to avoid disrupting any
      // real existing consumer of this same endpoint.
      getSupplierAnalytics(supplierId),
    ]);

    res.json({
      totalOrders: Number(totalOrders.rows[0].n),
      pendingOrders: Number(pendingOrders.rows[0].n),
      totalListings: Number(totalListings.rows[0].n),
      pendingReturns: Number(pendingReturns.rows[0].n),
      ordersByDay: ordersByDay.rows.map((r) => ({ day: r.day, count: Number(r.n) })),
      topProducts: topProducts.rows.map((r) => ({ id: r.id, name: r.name, units: Number(r.units) })),
      recentOrders: recentOrders.rows.map((r) => ({ subOrderId: r.sub_order_id, orderId: r.order_id, status: r.status, placedAt: r.placed_at })),
      analytics,
    });
  } catch (err) {
    next(err);
  }
});

// patch-category-from-name: the categories a supplier chose in "Add from a file" are remembered for the words of the product's name
// ("日行灯饰条" -> Lighting / Daytime Running Light), for the next files of every supplier. Body: { words: [{ words, category, part }] } (at most 500).
const cleanWords = (w) => String(w || '').normalize('NFKC').toLowerCase().replace(/[\s\-_/\\.,:;'"，。、：；()（）[\]【】]+/g, '').slice(0, 40);
router.post('/me/category-words', requireAuth, requireRole('supplier'), async (req, res, next) => {
  try {
    const list = Array.isArray(req.body && req.body.words) ? req.body.words.slice(0, 500) : [];
    let saved = 0;
    for (const w of list) {
      const words = cleanWords(w && w.words);
      if (!w || words.length < 2 || typeof w.category !== 'string' || typeof w.part !== 'string') continue;
      const { rows: [part] } = await db.query('SELECT category_id, name_en FROM category_parts WHERE category_id = $1 AND name_en = $2', [w.category, w.part]);
      if (!part) continue;
      // an admin's choice is not overwritten by a supplier
      const { rowCount } = await db.query(
        `INSERT INTO category_words (words, category_id, part_name, supplier_id, learned_by) VALUES ($1, $2, $3, $4, 'supplier')
         ON CONFLICT (words) DO UPDATE SET category_id = EXCLUDED.category_id, part_name = EXCLUDED.part_name, supplier_id = EXCLUDED.supplier_id, updated_at = now()
         WHERE category_words.learned_by <> 'admin'`, [words, part.category_id, part.name_en, req.user.supplierId || null]);
      saved += rowCount;
    }
    res.json({ saved });
  } catch (err) { next(err); }
});

// patch-category-from-name: Admin › Products › Category words: the learned words (delete a wrong one) and the built-in words whose part Leap's list doesn't have
const wordsAdmin = [requireAuth, requireRole('admin'), requirePageAccess('products')];
router.get('/admin/category-words', ...wordsAdmin, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT w.id, w.words, w.category_id, w.part_name, w.learned_by, w.updated_at, s.name AS supplier_name, c.name_en AS category_name,
              (SELECT COUNT(*)::int FROM category_parts p WHERE p.category_id = w.category_id AND p.name_en = w.part_name) AS part_exists
       FROM category_words w LEFT JOIN suppliers s ON s.id = w.supplier_id LEFT JOIN product_categories c ON c.id = w.category_id
       ORDER BY w.updated_at DESC LIMIT 2000`);
    const { missing } = await require('../smartImport/categoryGuess').loadGuesser(db);
    const { rows: cats } = await db.query('SELECT id, name_en FROM product_categories ORDER BY sort_order, name_en');
    const { rows: parts } = await db.query('SELECT category_id, name_en FROM category_parts ORDER BY sort_order, name_en');
    res.json({
      catalog: cats.map((c) => ({ id: c.id, nameEn: c.name_en, parts: parts.filter((p) => p.category_id === c.id).map((p) => p.name_en) })),
      learned: rows.map((r) => ({ id: String(r.id), words: r.words, category: r.category_id, categoryName: r.category_name || r.category_id, part: r.part_name,
        by: r.learned_by === 'admin' ? 'Admin' : (r.supplier_name || 'A supplier'), updatedAt: r.updated_at, partExists: r.part_exists > 0 })),
      missingParts: missing,
    });
  } catch (err) { next(err); }
});
router.post('/admin/category-words', ...wordsAdmin, require('../auth/middleware').requireFunction(['allProducts', 'words']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const words = cleanWords(req.body && req.body.words);
    if (words.length < 2) return res.status(400).json({ error: 'Type at least 2 characters of the name' });
    const { rows: [part] } = await db.query('SELECT category_id, name_en FROM category_parts WHERE category_id = $1 AND name_en = $2', [req.body.category, req.body.part]);
    if (!part) return res.status(400).json({ error: 'Choose a category and a part from Leap\'s list' });
    await db.query(
      `INSERT INTO category_words (words, category_id, part_name, learned_by) VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (words) DO UPDATE SET category_id = EXCLUDED.category_id, part_name = EXCLUDED.part_name, supplier_id = NULL, learned_by = 'admin', updated_at = now()`,
      [words, part.category_id, part.name_en]);
    await logAdminAction(req, 'category_word_saved', 'category_word', words, { category: part.category_id, part: part.name_en });
    res.json({ ok: true });
  } catch (err) { next(err); }
});
router.delete('/admin/category-words/:id', ...wordsAdmin, require('../auth/middleware').requireFunction(['allProducts', 'words']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { rows: [gone] } = await db.query('DELETE FROM category_words WHERE id = $1 RETURNING words', [String(req.params.id).replace(/\D/g, '') || '0']);
    if (!gone) return res.status(404).json({ error: 'Not found' });
    await logAdminAction(req, 'category_word_deleted', 'category_word', gone.words, {});
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
