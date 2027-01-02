// patch-top-selling: the lists of the website and the app, and Admin > Settings > Top selling.
//   GET /top-selling/home?country=&period=&lang=          best sellers, top brands and top models of the buyer's country
//   GET /top-selling/brand/:brandId?country=&lang=        the brand's best sellers and its top models
//   GET /top-selling/car?modelId=&country=&lang=          the best sellers for the buyer's car (Garage)
//   GET /top-selling/product/:id?country=&lang=           the product's "Best seller · #3 in Headlights" badge and "also bought"
//   GET /admin/top-selling?country=                       settings and what a buyer of that country sees
//   PUT /admin/top-selling/settings                       save the settings
// The country is the one the page asks for (?country=), else the buyer's default address, else where the visitor is (as for prices).
const express = require('express');
const db = require('../../../db/pool');
const { optionalAuth, requireAuth, requireRole } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { resolveDestinationIsoCode } = require('../deliveryEstimate/engine');
const { nameForIsoCode } = require('../shared/countries');
const scores = require('./scores');
const { getSettings, saveSettings, TopSellingSettingsError } = require('./settings');

const router = express.Router();
const adminRouter = express.Router();

const idOk = (v) => (typeof v === 'string' && /^[\w.:\-]{1,120}$/.test(v) ? v : null);
const langOf = (req) => (req.query && req.query.lang === 'ar' ? 'ar' : 'en');

/** Product cards as the catalog sends them (price in the buyer's country, photos, delivery), in the order of ids; a product that can't be shown is left out. */
async function productCards(req, ids) {
  if (!ids.length) return [];
  const catalog = require('../catalog/routes');
  const { rows } = await db.query(`SELECT p.* FROM products p WHERE p.id = ANY($1) AND p.status = 'active' AND p.deleted_at IS NULL`, [ids]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const lang = req.query && req.query.lang;
  const destination = await resolveDestinationIsoCode(req);
  const list = await catalog.buildBuyerList(ids.map((id) => byId.get(id)).filter(Boolean), async (r) => {
    let dto = catalog.toBuyerProductDto(r, lang);
    dto = await catalog.attachBuyerImages(dto, r.id);
    dto = await catalog.attachBuyerPrice(dto, r);
    dto = await catalog.attachSupplierSignals(dto, r.supplier_id);
    dto = await catalog.attachDeliveryEstimate(dto, destination);
    dto = await catalog.attachPrimaryFitment(dto, r.id, lang);
    return dto;
  });
  return list;
}

const soldOf = (v, units) => (v.mode === 'best' && units >= v.settings.showNumberAbove ? units : null);

async function partsOut(req, v, entries, max) {
  const top = entries.slice(0, max);
  const cards = await productCards(req, top.map(([pid]) => pid));
  const byId = new Map(cards.map((c) => [c.id, c]));
  return top.map(([pid, e]) => (byId.get(pid) ? { ...byId.get(pid), topRank: 0, topSold: soldOf(v, e.units) } : null)).filter(Boolean).map((c, i) => ({ ...c, topRank: i + 1 }));
}

async function brandsOut(v, entries, max, lang) {
  const top = entries.slice(0, max);
  if (!top.length) return [];
  const { rows } = await db.query('SELECT id, name, name_zh, name_ar, photo_url FROM vehicle_brands WHERE id = ANY($1)', [top.map(([k]) => k)]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return top.filter(([k]) => byId.has(k)).map(([k, e], i) => {
    const b = byId.get(k);
    const before = v.brandPrev.get(k);
    return { rank: i + 1, id: b.id, name: lang === 'ar' && b.name_ar ? b.name_ar : b.name, nameEn: b.name, nameZh: b.name_zh || null, photoUrl: b.photo_url || null,
      sold: soldOf(v, e.units), up: before && before > i + 1 ? before - (i + 1) : 0 };
  });
}

async function modelsOut(v, entries, max, lang) {
  const top = entries.slice(0, max);
  if (!top.length) return [];
  const { rows } = await db.query(
    `SELECT vm.id, vm.name, vm.name_ar, vm.brand_id, vb.name AS brand_name, vb.name_ar AS brand_name_ar,
            COALESCE(vm.photo_url,
              (SELECT g.photo_url FROM vehicle_generations g WHERE g.model_id = vm.id AND g.photo_url IS NOT NULL ORDER BY g.year_start DESC NULLS LAST LIMIT 1),
              (SELECT vv.photo_url FROM vehicle_versions vv JOIN vehicle_generations g ON g.id = vv.generation_id WHERE g.model_id = vm.id AND vv.photo_url IS NOT NULL ORDER BY g.year_start DESC NULLS LAST, vv.sort_order LIMIT 1)) AS photo_url
       FROM vehicle_models vm JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE vm.id = ANY($1)`, [top.map(([k]) => k)]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return top.filter(([k]) => byId.has(k)).map(([k, e], i) => {
    const m = byId.get(k);
    return { rank: i + 1, id: m.id, name: lang === 'ar' && m.name_ar ? m.name_ar : m.name, nameEn: m.name, brandId: m.brand_id,
      brandName: lang === 'ar' && m.brand_name_ar ? m.brand_name_ar : m.brand_name, photoUrl: m.photo_url || null, sold: soldOf(v, e.units) };
  });
}

const head = (v) => ({ on: true, country: v.country, countryName: v.country ? nameForIsoCode(v.country) || v.country : null,
  scope: v.scope, scopeName: v.scope === scores.ALL ? null : nameForIsoCode(v.scope) || v.scope, mode: v.mode, period: v.period });

async function viewFor(req) {
  const country = await resolveDestinationIsoCode(req);
  return scores.view({ country, period: req.query && req.query.period });
}
/** A list narrowed to one brand or car: the buyer's country when it has at least 3, else all countries. */
async function narrowed(req, v, pick) {
  let list = v.parts.filter(pick);
  if (list.length < 3 && v.scope !== scores.ALL) {
    const all = await scores.view({ country: v.country, period: req.query && req.query.period, allCountries: true });
    const wider = all.parts.filter(pick);
    if (wider.length > list.length) return { v: all, list: wider };
  }
  return { v, list };
}

router.get('/home', optionalAuth, async (req, res, next) => {
  try {
    const v = await viewFor(req);
    if (!v.settings.showHome || !v.shown) return res.json({ on: false });
    const lang = langOf(req);
    res.json({ ...head(v), parts: await partsOut(req, v, v.parts, 12), brands: await brandsOut(v, v.brands, 10, lang), models: await modelsOut(v, v.models, 10, lang) });      // patch-top-selling-layout: ten models (was 8)
  } catch (err) { next(err); }
});

router.get('/brand/:brandId', optionalAuth, async (req, res, next) => {
  try {
    const brandId = idOk(req.params.brandId);
    if (!brandId) return res.status(400).json({ error: 'Unknown brand' });
    const v = await viewFor(req);
    if (!v.settings.showBrand || !v.shown) return res.json({ on: false });
    const lang = langOf(req);
    const { rows } = await db.query('SELECT id FROM vehicle_models WHERE brand_id = $1', [brandId]);
    const mine = new Set(rows.map((r) => r.id));
    const n = await narrowed(req, v, ([, e]) => e.brands && e.brands.has(brandId));
    const { rows: [b] } = await db.query('SELECT name, name_ar FROM vehicle_brands WHERE id = $1', [brandId]);      // patch-top-selling-web: + the brand's name
    res.json({ ...head(n.v), brandName: b ? (lang === 'ar' && b.name_ar ? b.name_ar : b.name) : null, parts: await partsOut(req, n.v, n.list, 10), models: await modelsOut(n.v, n.v.models.filter(([k]) => mine.has(k)), 6, lang) });
  } catch (err) { next(err); }
});

router.get('/car', optionalAuth, async (req, res, next) => {
  try {
    const modelId = idOk(req.query.modelId);
    if (!modelId) return res.status(400).json({ error: 'Choose a car' });
    const v = await viewFor(req);
    if (!v.settings.showCar || !v.shown) return res.json({ on: false });
    const n = await narrowed(req, v, ([, e]) => e.models && e.models.has(modelId));
    const lang = langOf(req);
    const { rows: [m] } = await db.query('SELECT vm.name, vm.name_ar, vb.name AS brand, vb.name_ar AS brand_ar FROM vehicle_models vm JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE vm.id = $1', [modelId]);      // patch-top-selling-web: + the car's name
    const carName = m ? `${lang === 'ar' && m.brand_ar ? m.brand_ar : m.brand} ${lang === 'ar' && m.name_ar ? m.name_ar : m.name}` : null;
    res.json({ ...head(n.v), modelId, carName, parts: await partsOut(req, n.v, n.list, 12) });
  } catch (err) { next(err); }
});

router.get('/product/:id', optionalAuth, async (req, res, next) => {
  try {
    const id = idOk(req.params.id);
    if (!id) return res.status(400).json({ error: 'Unknown product' });
    const v = await viewFor(req);
    if (!v.settings.showProduct || !v.shown) return res.json({ on: false });
    const { rows: [p] } = await db.query('SELECT id, oem_number, part FROM products WHERE id = $1', [id]);
    if (!p) return res.status(404).json({ error: 'Product not found' });
    const group = scores.oeGroup(p);
    const same = v.parts.filter(([, e]) => e.part && e.part === scores.partKey(p.part) && e.score > 0);
    const at = same.findIndex(([, e]) => e.group === group);
    const badge = at >= 0 && at < 10 && p.part ? { rank: at + 1, part: p.part, best: v.mode === 'best' } : null;
    const { rows: fit } = await db.query(
      `SELECT DISTINCT g.model_id FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id WHERE fe.product_id = $1`, [id]);
    const models = new Set(fit.map((r) => r.model_id));
    const n = await narrowed(req, v, ([pid, e]) => pid !== id && e.group !== group && e.models && [...e.models].some((m) => models.has(m)));
    const also = n.list;
    let modelName = null;
    if (models.size) {
      const { rows: [m] } = await db.query('SELECT name, name_ar FROM vehicle_models WHERE id = $1', [[...models][0]]);
      if (m) modelName = langOf(req) === 'ar' && m.name_ar ? m.name_ar : m.name;
    }
    res.json({ ...head(v), badge, modelName: models.size === 1 ? modelName : null, also: await partsOut(req, n.v, also, 8) });
  } catch (err) { next(err); }
});

// ---- Admin > Settings > Top selling
const admin = [requireAuth, requireRole('admin')];

adminRouter.get('/', ...admin, async (req, res, next) => {
  try {
    const country = typeof req.query.country === 'string' && /^[A-Za-z]{2}$/.test(req.query.country) ? req.query.country.toUpperCase() : null;
    const v = await scores.view({ country });
    const { out } = await scores.tables(v.period, v.settings.counts);
    const countries = [...out.entries()].filter(([c]) => c !== scores.ALL)
      .map(([c, t]) => ({ iso: c, name: nameForIsoCode(c) || c, units: t.units, score: Math.round(t.score) }))
      .sort((a, b) => b.units - a.units || b.score - a.score).slice(0, 60);
    const all = out.get(scores.ALL) || { units: 0, score: 0 };
    const label = async (kind, entries) => {
      if (kind === 'part') {
        const ids = entries.slice(0, 20).map(([k]) => k);
        const { rows } = ids.length ? await db.query('SELECT id, name, name_zh, oem_number FROM products WHERE id = ANY($1)', [ids]) : { rows: [] };
        const byId = new Map(rows.map((r) => [r.id, r]));
        return entries.slice(0, 20).map(([k, e], i) => ({ rank: i + 1, id: k, label: byId.get(k) ? `${byId.get(k).name || byId.get(k).name_zh} · ${byId.get(k).oem_number || ''}` : k, units: e.units, score: Math.round(e.score), pinned: Boolean(e.pinned) }));
      }
      const table = kind === 'brand' ? 'vehicle_brands' : 'vehicle_models';
      const ids = entries.slice(0, 20).map(([k]) => k);
      const { rows } = ids.length ? await db.query(`SELECT id, name FROM ${table} WHERE id = ANY($1)`, [ids]) : { rows: [] };
      const byId = new Map(rows.map((r) => [r.id, r.name]));
      return entries.slice(0, 20).map(([k, e], i) => ({ rank: i + 1, id: k, label: byId.get(k) || k, units: e.units, score: Math.round(e.score), pinned: Boolean(e.pinned) }));
    };
    res.json({
      settings: v.settings, countries, all: { units: all.units, score: Math.round(all.score) },
      preview: { ...head(v), shown: v.shown, parts: await label('part', v.parts), brands: await label('brand', v.brands), models: await label('model', v.models) },
    });
  } catch (err) { next(err); }
});

adminRouter.put('/settings', ...admin, async (req, res, next) => {
  try {
    const saved = await saveSettings(req.body, req.user && req.user.sub);
    scores.forget();
    await logAdminAction(req, 'top_selling_settings_saved', 'top_selling_settings', '1', { counts: saved.counts, period: saved.period, minSales: saved.minSales });
    res.json({ settings: saved });
  } catch (err) {
    if (err instanceof TopSellingSettingsError) return res.status(400).json({ error: err.message });
    next(err);
  }
});

module.exports = { router, adminRouter, productCards, getSettings };
