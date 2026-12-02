// patch-supplier-gaps (migration 175): "Leap is hiring". For each car model (Vehicle data):
//   parts       live products that fit it (product_fitment_entries -> vehicle_generations -> model), and how many suppliers sell them
//   categories  live parts per category, for the 6 biggest categories of the catalogue (the "core" ones)
//   demand      buyers who saved that car in their garage, searches naming the model (30 days), quote requests for it (90 days)
//   kind        none (no live part) · few (under FEW_PARTS) · cat (2 or more core categories with nothing) · ok
//   hiring      Leap's own mark (priority, categories, note): shown to suppliers even when the numbers say "ok"
// A supplier sees the models of its Main brands only, never another supplier's name or exact numbers of suppliers.
const db = require('../../../db/pool');

const FEW_PARTS = 5;
const CORE_N = 6;
const PRIORITY_RANK = { urgent: 3, high: 2, normal: 1 };

class GapsError extends Error { constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; } }

async function coreCategories() {
  const { rows } = await db.query(
    `SELECT c.id, c.name_en, c.name_ar, c.name_zh, c.name_tr, c.photo_url, COUNT(p.id)::int AS n
     FROM products p JOIN product_categories c ON c.id = p.category
     WHERE p.status = 'active' AND p.deleted_at IS NULL GROUP BY c.id ORDER BY n DESC, c.sort_order LIMIT ${CORE_N}`);
  if (rows.length) return rows;
  const { rows: any } = await db.query(`SELECT id, name_en, name_ar, name_zh, name_tr, photo_url, 0 AS n FROM product_categories ORDER BY sort_order, id LIMIT ${CORE_N}`);
  return any;
}

// patch-main-categories: the supplier's Main categories (Settings > Verification documents > Business details) -> Leap's categories (by id or name, in any language).
// When it has some, its gaps are measured in ITS categories (not the catalogue's 6 biggest).
async function supplierCategories(supplierId) {
  const { rows } = await db.query('SELECT main_categories FROM supplier_verification WHERE supplier_id = $1', [supplierId]);
  const names = String((rows[0] && rows[0].main_categories) || '').split(/[,，、;；]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!names.length) return [];
  const { rows: cats } = await db.query('SELECT id, name_en, name_ar, name_zh, name_tr, photo_url FROM product_categories ORDER BY sort_order, id');
  const out = [];
  for (const n of names) {
    const c = cats.find((x) => [x.id, x.name_en, x.name_ar, x.name_zh, x.name_tr].some((y) => y && String(y).trim().toLowerCase() === n));
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

// Every model of the given brands (null = all), with its numbers. supplierId: also "mine" (its own live parts) and whether it already told Leap.
async function modelRows(brandIds = null, supplierId = null) {
  const { rows } = await db.query(
    `WITH mp AS (
       SELECT DISTINCT g.model_id, p.id AS product_id, p.category, p.supplier_id
       FROM product_fitment_entries e JOIN vehicle_generations g ON g.id = e.generation_id JOIN products p ON p.id = e.product_id
       WHERE p.status = 'active' AND p.deleted_at IS NULL),
     gen AS (SELECT model_id, MIN(year_start) AS y0, MAX(year_end) AS y1, BOOL_OR(year_end IS NULL) AS open_end FROM vehicle_generations GROUP BY model_id)
     SELECT m.id, m.name, m.name_ar, m.name_zh, m.brand_id, m.sort_order, b.name AS brand_name, b.name_ar AS brand_name_ar, b.name_zh AS brand_name_zh, b.photo_url AS brand_photo, b.sort_order AS brand_sort,
       gen.y0, gen.y1, gen.open_end,
       COALESCE(NULLIF(m.photo_url, ''), (SELECT g3.photo_url FROM vehicle_generations g3 WHERE g3.model_id = m.id AND COALESCE(g3.photo_url, '') <> ''
          ORDER BY g3.year_start DESC NULLS LAST, g3.sort_order DESC LIMIT 1),
        (SELECT v3.photo_url FROM vehicle_versions v3 JOIN vehicle_generations g4 ON g4.id = v3.generation_id WHERE g4.model_id = m.id AND COALESCE(v3.photo_url, '') <> ''
          ORDER BY g4.year_start DESC NULLS LAST, g4.sort_order DESC, v3.sort_order, v3.created_at LIMIT 1)) AS model_photo,      -- patch-gap-version-photos: the model's photo, else its newest generation's, else a version's (newest year first)
       (SELECT COUNT(DISTINCT product_id) FROM mp WHERE mp.model_id = m.id)::int AS parts,
       (SELECT COUNT(DISTINCT supplier_id) FROM mp WHERE mp.model_id = m.id)::int AS suppliers,
       (SELECT COUNT(DISTINCT product_id) FROM mp WHERE mp.model_id = m.id AND mp.supplier_id = $2)::int AS mine,
       (SELECT COALESCE(json_object_agg(category, n), '{}'::json) FROM (SELECT category, COUNT(DISTINCT product_id) AS n FROM mp WHERE mp.model_id = m.id AND category IS NOT NULL GROUP BY category) x) AS cats,
       (SELECT COUNT(DISTINCT usv.buyer_id) FROM user_saved_vehicles usv JOIN vehicles v ON v.id = usv.vehicle_id
          WHERE lower(trim(v.make)) = lower(trim(b.name)) AND lower(trim(v.model)) = lower(trim(m.name)))::int AS garage,
       (CASE WHEN length(trim(m.name)) < 3 THEN 0 ELSE
          (SELECT COUNT(*) FROM search_log s WHERE s.created_at > now() - interval '30 days' AND position(lower(trim(m.name)) in lower(s.query)) > 0) END)::int AS searches,
       (SELECT COUNT(*) FROM quote_requests q JOIN vehicle_generations g ON g.id = q.generation_id
          WHERE g.model_id = m.id AND q.created_at > now() - interval '90 days' AND q.status <> 'draft')::int AS quotes,
       h.priority AS h_priority, h.categories AS h_categories, h.note AS h_note, h.bonus_enabled AS h_bonus, h.bonus_days AS h_bonus_days, h.bonus_commission_off AS h_bonus_off, h.updated_at AS h_updated_at,
       (SELECT l.created_at FROM supplier_supply_leads l WHERE l.supplier_id = $2 AND l.model_id = m.id ORDER BY l.created_at DESC LIMIT 1) AS lead_at,
       fb.supplier_id AS bonus_winner, fb.ends_at AS bonus_ends_at, (SELECT name FROM suppliers ws WHERE ws.id = fb.supplier_id) AS bonus_winner_name,      -- patch-supplier-gaps-2
       (SELECT COUNT(*) FROM search_log s2 WHERE s2.model_id = m.id AND s2.result_count = 0 AND s2.created_at > now() - interval '30 days')::int AS empty_searches
     FROM vehicle_models m JOIN vehicle_brands b ON b.id = m.brand_id
     LEFT JOIN gen ON gen.model_id = m.id
     LEFT JOIN supplier_hiring h ON h.model_id = m.id
     LEFT JOIN supplier_first_bonus fb ON fb.model_id = m.id
     WHERE $1::text[] IS NULL OR m.brand_id = ANY($1::text[])
     ORDER BY b.sort_order, b.name, m.sort_order, m.name`, [brandIds, supplierId]);
  return rows;
}

function shape(r, core, own = false) {
  const cats = r.cats || {};
  const coreCounts = core.map((c) => ({ id: c.id, n: Number(cats[c.id]) || 0 }));
  const missing = coreCounts.filter((c) => c.n === 0).map((c) => c.id);
  // patch-main-categories: own = the supplier's Main categories: "few" counts the parts in them, and one of them with nothing is a gap
  const myParts = own ? coreCounts.reduce((s, c) => s + c.n, 0) : null;
  const kind = r.parts === 0 ? 'none' : (own ? myParts : r.parts) < FEW_PARTS ? 'few' : missing.length >= (own ? 1 : 2) ? 'cat' : 'ok';
  const years = r.y0 ? `${r.y0}${r.open_end ? '+' : r.y1 && r.y1 !== r.y0 ? `–${r.y1}` : ''}` : '';
  const demand = { garage: r.garage || 0, searches: r.searches || 0, quotes: r.quotes || 0, emptySearches: r.empty_searches || 0 };      // patch-supplier-gaps-2: + searches that found nothing
  return {
    id: r.id, name: r.name, nameAr: r.name_ar || null, nameZh: r.name_zh || null, years,
    photoUrl: r.model_photo || null,      // patch-gap-car-photos
    brand: { id: r.brand_id, name: r.brand_name, nameAr: r.brand_name_ar || null, nameZh: r.brand_name_zh || null, photoUrl: r.brand_photo || null },
    parts: r.parts, myParts, suppliers: r.suppliers, mine: r.mine || 0, kind,      // patch-main-categories: myParts = parts in the supplier's categories (null: not measured that way)
    categories: coreCounts, missing,
    demand, demandScore: demand.garage + demand.searches * 2 + demand.quotes * 5,
    // patch-supplier-gaps-2: the bonus is offered while nobody has won it; won = { supplierId, supplierName, endsAt }
    hiring: r.h_priority ? { priority: r.h_priority, categories: r.h_categories || [], note: r.h_note || null, bonus: r.h_bonus && !r.bonus_winner ? { days: r.h_bonus_days } : null, bonusEnabled: Boolean(r.h_bonus), bonusDays: r.h_bonus_days, updatedAt: r.h_updated_at } : null,
    bonusWon: r.bonus_winner ? { supplierId: r.bonus_winner, supplierName: r.bonus_winner_name || null, endsAt: r.bonus_ends_at, active: new Date(r.bonus_ends_at) > new Date() } : null,
    leadSentAt: r.lead_at || null,
  };
}
const byInterest = (a, b) => (b.hiring ? PRIORITY_RANK[b.hiring.priority] : 0) - (a.hiring ? PRIORITY_RANK[a.hiring.priority] : 0) || b.demandScore - a.demandScore || a.name.localeCompare(b.name);
const catDto = (c) => ({ id: c.id, nameEn: c.name_en, nameAr: c.name_ar || null, nameZh: c.name_zh || null, nameTr: c.name_tr || null, photoUrl: c.photo_url || null });      // patch-main-categories: + photoUrl

// The supplier's Main brands (Settings > Verification documents > Business details) -> Vehicle data brands (by name, in any language)
async function supplierBrands(supplierId) {
  const { rows } = await db.query('SELECT main_brands FROM supplier_verification WHERE supplier_id = $1', [supplierId]);
  const names = String((rows[0] && rows[0].main_brands) || '').split(/[,，、;；]/).map((s) => s.trim()).filter(Boolean);
  if (!names.length) return { names: [], brandIds: [], unmatched: [] };
  const { rows: brands } = await db.query('SELECT id, name, name_ar, name_zh FROM vehicle_brands');
  const brandIds = []; const unmatched = [];
  for (const n of names) {
    const l = n.toLowerCase();
    const b = brands.find((x) => [x.name, x.name_ar, x.name_zh].some((y) => y && y.trim().toLowerCase() === l));
    if (b) { if (!brandIds.includes(b.id)) brandIds.push(b.id); } else unmatched.push(n);
  }
  return { names, brandIds, unmatched };
}

// For the supplier: the gaps (and Leap's hiring marks) in its Main brands, most wanted first
async function forSupplier(supplierId) {
  const mb = await supplierBrands(supplierId);
  const myCats = await supplierCategories(supplierId);      // patch-main-categories
  const own = myCats.length > 0;
  const core = own ? myCats : await coreCategories();
  // patch-supplier-gaps-2: the weekly email setting, and the bonuses this supplier won (any model, also outside its gaps now)
  const { rows: srow } = await db.query('SELECT gap_emails_off FROM suppliers WHERE id = $1', [supplierId]);
  const weeklyEmail = !(srow[0] && srow[0].gap_emails_off);
  const { rows: wonRows } = await db.query(`SELECT fb.model_id, fb.ends_at, m.name, b.name AS brand FROM supplier_first_bonus fb JOIN vehicle_models m ON m.id = fb.model_id JOIN vehicle_brands b ON b.id = m.brand_id
    WHERE fb.supplier_id = $1 AND fb.ends_at > now() ORDER BY fb.ends_at`, [supplierId]);
  const bonusesWon = wonRows.map((w) => ({ modelId: w.model_id, label: `${w.brand} ${w.name}`, endsAt: w.ends_at }));
  if (!mb.brandIds.length) return { mainBrands: mb.names, unmatched: mb.unmatched, brands: [], categories: core.map(catDto), ownCategories: own, weeklyEmail, bonusesWon, totals: { models: 0, none: 0, few: 0, cat: 0, hiring: 0, buyers: 0 } };
  const models = (await modelRows(mb.brandIds, supplierId)).map((r) => shape(r, core, own)).filter((m) => m.kind !== 'ok' || m.hiring);
  // what a supplier sees: no other supplier's numbers (only whether there are none / few)
  const pub = models.sort(byInterest).map(({ suppliers, demandScore, ...m }) => ({ ...m, bonusWon: m.bonusWon && m.bonusWon.supplierId === supplierId ? { endsAt: m.bonusWon.endsAt, active: m.bonusWon.active } : null }));      // sorted while the demand score is still there; patch-supplier-gaps-2: only its own bonus
  const brands = [];
  for (const m of pub) {
    let b = brands.find((x) => x.id === m.brand.id);
    if (!b) { b = { ...m.brand, models: [] }; brands.push(b); }
    b.models.push(m);
  }
  brands.sort((a, b) => mb.brandIds.indexOf(a.id) - mb.brandIds.indexOf(b.id));
  return {
    mainBrands: mb.names, unmatched: mb.unmatched, categories: core.map(catDto), ownCategories: own, brands, weeklyEmail, bonusesWon,      // patch-main-categories: ownCategories = categories are the supplier's own
    totals: { models: pub.length, none: pub.filter((m) => m.kind === 'none').length, few: pub.filter((m) => m.kind === 'few').length, cat: pub.filter((m) => m.kind === 'cat').length,
      hiring: pub.filter((m) => m.hiring).length, buyers: pub.reduce((s, m) => s + m.demand.garage, 0) },
  };
}

// For Leap: every model (or one brand), with all the numbers
async function coverage(brandId = null) {
  const core = await coreCategories();
  const models = (await modelRows(brandId ? [brandId] : null)).map((r) => shape(r, core));
  const { rows: brands } = await db.query('SELECT id, name FROM vehicle_brands ORDER BY sort_order, name');
  return { categories: core.map(catDto), brands, models: models.sort(byInterest), fewParts: FEW_PARTS };
}

async function setHiring(modelId, body, adminId) {
  const { rows: m } = await db.query('SELECT m.id, m.name, b.name AS brand FROM vehicle_models m JOIN vehicle_brands b ON b.id = m.brand_id WHERE m.id = $1', [modelId]);
  if (!m.length) throw new GapsError('Model not found', 404);
  const b = body || {};
  if (!b.hiring) { await db.query('DELETE FROM supplier_hiring WHERE model_id = $1', [modelId]); return { modelId, hiring: null, label: `${m[0].brand} ${m[0].name}` }; }
  const priority = ['urgent', 'high', 'normal'].includes(b.priority) ? b.priority : 'normal';
  const categories = Array.isArray(b.categories) ? [...new Set(b.categories.filter((c) => typeof c === 'string' && c.length <= 80))].slice(0, 30) : [];
  if (categories.length) {
    const { rows } = await db.query('SELECT id FROM product_categories WHERE id = ANY($1::text[])', [categories]);
    if (rows.length !== categories.length) throw new GapsError('A category is not known');
  }
  const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 300) : null;
  // patch-supplier-gaps-2: the first supplier bonus (featured for N days)
  const bonusEnabled = b.bonusEnabled === true;
  const bonusDays = b.bonusDays === undefined || b.bonusDays === null || b.bonusDays === '' ? 90 : Number(b.bonusDays);
  if (!Number.isInteger(bonusDays) || bonusDays < 1 || bonusDays > 365) throw new GapsError('The bonus lasts 1 to 365 days');
  const { rows: before } = await db.query('SELECT bonus_enabled FROM supplier_hiring WHERE model_id = $1', [modelId]);
  await db.query(
    `INSERT INTO supplier_hiring (model_id, priority, categories, note, created_by, bonus_enabled, bonus_days) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (model_id) DO UPDATE SET priority = $2, categories = $3, note = $4, bonus_enabled = $6, bonus_days = $7, updated_at = now()`, [modelId, priority, categories, note, adminId ? String(adminId) : null, bonusEnabled, bonusDays]);
  return { modelId, hiring: { priority, categories, note, bonusEnabled, bonusDays }, label: `${m[0].brand} ${m[0].name}`, isNew: before.length === 0, bonusTurnedOn: bonusEnabled && !(before[0] && before[0].bonus_enabled) };
}

// "I can supply this": one open lead per supplier and model (sending again updates the message). Leap's admins are told.
async function addLead(supplierId, body) {
  const modelId = body && typeof body.modelId === 'string' ? body.modelId : '';
  const message = body && typeof body.message === 'string' && body.message.trim() ? body.message.trim().slice(0, 500) : null;
  const { rows: m } = await db.query('SELECT m.id, m.name, b.name AS brand FROM vehicle_models m JOIN vehicle_brands b ON b.id = m.brand_id WHERE m.id = $1', [modelId]);
  if (!m.length) throw new GapsError('Model not found', 404);
  const { rows } = await db.query(
    `INSERT INTO supplier_supply_leads (supplier_id, model_id, message) VALUES ($1, $2, $3)
     ON CONFLICT (supplier_id, model_id) WHERE handled_at IS NULL DO UPDATE SET message = COALESCE($3, supplier_supply_leads.message), updated_at = now()
     RETURNING id, created_at, (xmax = 0) AS inserted`, [supplierId, modelId, message]);
  if (rows[0] && rows[0].inserted) {
    try {
      const { createNotification } = require('../notifications/helpers');
      const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
      const name = s[0] ? s[0].name : 'A supplier';
      const label = `${m[0].brand} ${m[0].name}`;
      const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
      for (const u of admins) await createNotification({ userId: u.id, type: 'supplier_message', title: `${name} can supply ${label}`, body: message ? `“${message}”` : `${name} says it can supply parts for the ${label}. See Suppliers › Coverage gaps.`,
        titleAr: `${name} يستطيع توفير قطع ${label}`, bodyAr: message ? `«${message}»` : `يقول ${name} إنه يستطيع توفير قطع ${label}.`, linkType: 'supplier', linkId: supplierId });
    } catch (err) { console.error('[gaps] could not tell the admins (non-fatal):', err.message); }
  }
  return { id: Number(rows[0].id), sentAt: rows[0].created_at };
}

async function listLeads() {
  const { rows } = await db.query(
    `SELECT l.id, l.supplier_id, s.name AS supplier_name, l.model_id, m.name AS model_name, b.name AS brand_name, l.message, l.created_at, l.updated_at, l.handled_at, l.handled_note, u.email AS handled_by_email,
       (SELECT COUNT(DISTINCT p.id) FROM products p JOIN product_fitment_entries e ON e.product_id = p.id JOIN vehicle_generations g ON g.id = e.generation_id
          WHERE g.model_id = l.model_id AND p.supplier_id = l.supplier_id AND p.status = 'active' AND p.deleted_at IS NULL)::int AS listed_since
     FROM supplier_supply_leads l JOIN suppliers s ON s.id = l.supplier_id JOIN vehicle_models m ON m.id = l.model_id JOIN vehicle_brands b ON b.id = m.brand_id
     LEFT JOIN users u ON u.id::text = l.handled_by
     ORDER BY (l.handled_at IS NULL) DESC, l.updated_at DESC LIMIT 200`);
  return rows.map((r) => ({ id: Number(r.id), supplierId: r.supplier_id, supplierName: r.supplier_name, modelId: r.model_id, model: `${r.brand_name} ${r.model_name}`, message: r.message,
    createdAt: r.created_at, updatedAt: r.updated_at, handledAt: r.handled_at, handledBy: r.handled_by_email || null, handledNote: r.handled_note || null, listedParts: r.listed_since }));
}

async function handleLead(id, adminId, note) {
  const { rows } = await db.query('UPDATE supplier_supply_leads SET handled_at = now(), handled_by = $2, handled_note = $3 WHERE id = $1 AND handled_at IS NULL RETURNING id, supplier_id',
    [id, adminId ? String(adminId) : null, typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : null]);
  if (!rows.length) throw new GapsError('This lead is not open', 409);
  return { id: Number(rows[0].id), supplierId: rows[0].supplier_id };
}

module.exports = { GapsError, forSupplier, coverage, setHiring, addLead, listLeads, handleLead, supplierBrands, FEW_PARTS };
