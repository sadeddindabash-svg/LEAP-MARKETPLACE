// patch-supplier-gaps-2 (migration 176): the first supplier bonus. On a model Leap marked "hiring" WITH the bonus, the first supplier whose part
// goes live for it (when no other supplier sells a live part for that model) wins: its parts for that model come first in the storefront's
// lists for N days (search, the car's parts). One winner per model. The supplier and Leap's admins are told.
const db = require('../../../db/pool');

/** After a product goes live (catalog moderation): awards the bonus for each of its models that has one and no winner yet. Fire and forget. */
async function onProductLive(productId) {
  try {
    const { rows } = await db.query(
      `SELECT DISTINCT g.model_id, p.supplier_id, h.bonus_days, m.name AS model, b.name AS brand
       FROM products p JOIN product_fitment_entries e ON e.product_id = p.id JOIN vehicle_generations g ON g.id = e.generation_id
       JOIN supplier_hiring h ON h.model_id = g.model_id AND h.bonus_enabled
       JOIN vehicle_models m ON m.id = g.model_id JOIN vehicle_brands b ON b.id = m.brand_id
       WHERE p.id = $1 AND p.status = 'active' AND p.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM supplier_first_bonus fb WHERE fb.model_id = g.model_id)
         AND NOT EXISTS (SELECT 1 FROM products p2 JOIN product_fitment_entries e2 ON e2.product_id = p2.id JOIN vehicle_generations g2 ON g2.id = e2.generation_id
                         WHERE g2.model_id = g.model_id AND p2.supplier_id <> p.supplier_id AND p2.status = 'active' AND p2.deleted_at IS NULL)`, [productId]);
    for (const r of rows) {
      const { rows: won } = await db.query(
        `INSERT INTO supplier_first_bonus (model_id, supplier_id, product_id, ends_at) VALUES ($1, $2, $3, now() + make_interval(days => $4)) ON CONFLICT (model_id) DO NOTHING RETURNING ends_at`,
        [r.model_id, r.supplier_id, productId, Number(r.bonus_days) || 90]);
      if (!won.length) continue;
      const car = `${r.brand} ${r.model}`;
      const alerts = require('./alerts');
      const { rows: s } = await db.query('SELECT * FROM suppliers WHERE id = $1', [r.supplier_id]);
      const lang = s[0] ? alerts.langOf(s[0]) : 'en';
      const until = new Date(won[0].ends_at).toISOString().slice(0, 10);
      await alerts.bell(r.supplier_id,
        alerts.say(lang, `⭐ 您获得了 ${car} 的首位供应商奖励`, `⭐ You won the first supplier bonus for ${car}`, `⭐ ${car} için ilk tedarikçi ödülünü kazandınız`, `⭐ ربحت مكافأة أول مورد لـ ${car}`),
        alerts.say(lang, `在 ${until} 之前，您的 ${car} 配件会优先展示给买家。`, `Until ${until}, your ${car} parts are shown first to buyers.`, `${until} tarihine kadar ${car} parçalarınız alıcılara önce gösterilir.`, `حتى ${until} تُعرض قطعك لـ ${car} أولاً للمشترين.`));
      try {
        const { createNotification } = require('../notifications/helpers');
        const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
        const name = s[0] ? s[0].name : 'A supplier';
        for (const u of admins) await createNotification({ userId: u.id, type: 'supplier_message', title: `${name} won the first supplier bonus: ${car}`, body: `Its first part for the ${car} went live. Its parts for that model are shown first until ${until}.`,
          titleAr: `${name} ربح مكافأة أول مورد: ${car}`, bodyAr: `أصبحت أول قطعة له لـ ${car} متاحة. تُعرض قطعه لهذا الموديل أولاً حتى ${until}.`, linkType: 'supplier', linkId: r.supplier_id });
      } catch (err) { console.error('[gaps] could not tell the admins about the bonus (non-fatal):', err.message); }
    }
  } catch (err) { console.error('[gaps] first supplier bonus check failed (non-fatal):', err.message); }
}

/** The storefront list with the bonus winners' parts for their model first (the rest keep their order). Lists of 0 or 1 come back as they are. */
async function featureFirst(dtos) {
  if (!Array.isArray(dtos) || dtos.length < 2) return dtos;
  try {
    const { rows } = await db.query(
      `SELECT DISTINCT p.id FROM products p JOIN product_fitment_entries e ON e.product_id = p.id JOIN vehicle_generations g ON g.id = e.generation_id
       JOIN supplier_first_bonus fb ON fb.model_id = g.model_id AND fb.supplier_id = p.supplier_id AND fb.ends_at > now()
       WHERE p.id = ANY($1::text[])`, [dtos.map((d) => d.id)]);
    if (!rows.length) return dtos;
    const featured = new Set(rows.map((r) => r.id));
    return [...dtos.filter((d) => featured.has(d.id)), ...dtos.filter((d) => !featured.has(d.id))];
  } catch (err) { console.error('[gaps] featured order failed (non-fatal):', err.message); return dtos; }
}

module.exports = { onProductLive, featureFirst };
