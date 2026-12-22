// patch-moderation-everything: a supplier's change of PRICE or CATEGORY/PART on a LIVE product waits for an admin (Moderation > Changes).
// Buyers keep seeing the current values until it is approved. One waiting request per product: saving again before Leap decides replaces it
// (a field the new save does not touch keeps the value asked before). Stock and the low-stock alert are never held. A product that is not live
// yet (waiting for review, or with the supplier) changes at once, as before: it is checked anyway before it goes live.
// The approve / reject routes are in catalog/moderationMore.js.

/** Records a change for a live product. q: a db client or the pool. Returns { price?, category?, part? } now waiting, or null. */
async function requestChange(q, { productId, supplierId, price, category, part }) {
  const { rows: [p] } = await q.query('SELECT price, category, part, status FROM products WHERE id = $1 AND supplier_id = $2 AND deleted_at IS NULL', [productId, supplierId]);
  if (!p || p.status !== 'active') return null;
  const priceChanges = price != null && Number(price) !== Number(p.price);
  const classChanges = category != null && part != null && (category !== p.category || part !== p.part);
  if (!priceChanges && !classChanges) {
    // back to what buyers already see: a waiting request for that field is no longer needed
    if (price != null) await q.query("UPDATE product_change_requests SET new_price = NULL, old_price = NULL, updated_at = now() WHERE product_id = $1 AND status = 'waiting'", [productId]);
    if (category != null) await q.query("UPDATE product_change_requests SET new_category = NULL, new_part = NULL, old_category = NULL, old_part = NULL, updated_at = now() WHERE product_id = $1 AND status = 'waiting'", [productId]);
    await q.query("DELETE FROM product_change_requests WHERE product_id = $1 AND status = 'waiting' AND new_price IS NULL AND new_category IS NULL", [productId]);
    return null;
  }
  await q.query(
    `INSERT INTO product_change_requests (product_id, supplier_id, old_price, new_price, old_category, new_category, old_part, new_part)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (product_id) WHERE status = 'waiting' DO UPDATE SET
       old_price = CASE WHEN EXCLUDED.new_price IS NULL THEN product_change_requests.old_price ELSE EXCLUDED.old_price END,
       new_price = COALESCE(EXCLUDED.new_price, product_change_requests.new_price),
       old_category = CASE WHEN EXCLUDED.new_category IS NULL THEN product_change_requests.old_category ELSE EXCLUDED.old_category END,
       new_category = COALESCE(EXCLUDED.new_category, product_change_requests.new_category),
       old_part = CASE WHEN EXCLUDED.new_part IS NULL THEN product_change_requests.old_part ELSE EXCLUDED.old_part END,
       new_part = COALESCE(EXCLUDED.new_part, product_change_requests.new_part),
       updated_at = now()`,
    [productId, supplierId, priceChanges ? p.price : null, priceChanges ? Number(price) : null,
      classChanges ? p.category : null, classChanges ? category : null, classChanges ? p.part : null, classChanges ? part : null]);
  return pendingOne(q, productId);
}

async function pendingOne(q, productId) {
  const m = await pendingFor(q, [productId]);
  return m.get(productId) || null;
}

/** The waiting change of each product: Map(productId -> { price?: {from,to}, category?, part?, sentAt }), plus the last rejected one (30 days). */
async function pendingFor(q, productIds) {
  const out = new Map();
  if (!productIds.length) return out;
  const { rows } = await q.query(
    `SELECT DISTINCT ON (product_id) * FROM product_change_requests
     WHERE product_id = ANY($1::text[]) AND (status = 'waiting' OR (status = 'rejected' AND decided_at > now() - interval '30 days'))
     ORDER BY product_id, (status = 'waiting') DESC, id DESC`, [productIds]);
  for (const r of rows) {
    out.set(r.product_id, {
      status: r.status,
      price: r.new_price == null ? null : { from: Number(r.old_price), to: Number(r.new_price) },
      classification: r.new_category == null ? null : { from: { category: r.old_category, part: r.old_part }, to: { category: r.new_category, part: r.new_part } },
      reason: r.status === 'rejected' ? r.reason : null,
      at: r.status === 'waiting' ? r.updated_at : r.decided_at,
    });
  }
  return out;
}

module.exports = { requestChange, pendingFor };
