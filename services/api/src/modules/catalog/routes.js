const express = require('express');
const { isEngineCurrency } = require('../shared/supplierCurrency');      // patch-supplier-currency: CNY, SAR and TRY prices go through the pricing engine
const { createListCache } = require('./listCache');
const crypto = require('crypto');
const db = require('../../../db/pool');
const { loadBuyerFit } = require('../orderVehicles/productCars');
const { replaceProductFitment, readVersionsByEntry } = require('../orderVehicles/fitmentVersions');      // patch-admin-fitment-versions: + readVersionsByEntry
const { withFallbackSections, withFallbackParts } = require('../catalogPhotos/fallback');
const { loadSiteStats } = require('../siteStats/stats');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { calculateBuyerPriceUsd, MissingShippingDataError } = require('../pricing/engine');
const { withEffectiveShipping } = require('../shared/partShipping');
const { findActiveDiscount, countdownEndsAt } = require('../pricing/discountRules');      // a rule's discount, only between its start and end (migration 133)
const { resolveDestinationIsoCode, estimateDelivery } = require('../deliveryEstimate/engine');
const { getDeliverySettings: getDivisorSettings } = require('../deliveryEstimate/settings');      // patch-admin-product-weight
const { ALLOWED_POSITIONS, MIN_PRODUCT_PHOTOS, validateNameLength, validateDescriptionLength, validateProductAttributes, supplierNameMinimums } = require('../shared/productValidation');
const { validateRejection, saveRejection, clearRejection, notifySupplierOfRejection } = require('./rejection');      // reject with a reason (migration 118)
const { logAdminAction } = require('../audit/helpers');
const { moveItem } = require('../../lib/reorder');

/**
 * Catalog module — products, categories, translations.
 * Corresponds to SRS BUY-020–025 (buyer-facing browsing/search) and
 * SUP-010–015 (supplier-side product management).
 *
 * Backed by a real PostgreSQL database (see db/migrations/001_init.sql) —
 * data now survives a server restart, unlike the earlier in-memory version.
 */
const router = express.Router();

// The four real totals of the storefront's home page (parts, brands, models, countries): counted by the server, public, and kept for a minute.
router.get('/stats', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    res.json(await loadSiteStats(db));
  } catch (err) {
    next(err);
  }
});

// Lists that CONTINUE a buyer's scrolling (?more=1) share one computation for a minute (CATALOG_LIST_CACHE_MS to change it, 0 to switch it off).
const continuationCache = createListCache({ ttlMs: process.env.CATALOG_LIST_CACHE_MS !== undefined ? Number(process.env.CATALOG_LIST_CACHE_MS) : 60 * 1000, max: 100 });
// patch-system-load-safe: the ORDER of a list (which products, in which order, at which price) is kept for a short time and shared by every buyer
// asking the same thing; only the products of the page asked for get their photos, car, translation and supplier. At most 200,000
// products are held in all (about 200 bytes each), so memory stays small whatever the catalogue size. A first page uses an order at
// most 20 seconds old (CATALOG_FIRST_PAGE_CACHE_MS); scrolling on (?more=1) up to 60 seconds, as before.
const listOrderCache = createListCache({
  ttlMs: process.env.CATALOG_LIST_CACHE_MS !== undefined ? Number(process.env.CATALOG_LIST_CACHE_MS) : 60 * 1000,
  max: 300, maxWeight: Number(process.env.CATALOG_LIST_CACHE_PRODUCTS) || 200000, weigh: (v) => (Array.isArray(v) ? v.length : 0),
});
const FIRST_PAGE_MAX_AGE_MS = process.env.CATALOG_FIRST_PAGE_CACHE_MS !== undefined ? Number(process.env.CATALOG_FIRST_PAGE_CACHE_MS) : 20 * 1000;
const { withQueryMemo } = require('../shared/queryMemo');
const { prefetchActiveDiscounts } = require('../pricing/discountRules');
// at most this many products are finished at the same time (a request without a page builds them in groups, never all at once)
async function mapInGroups(list, size, fn) {
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i += size) {
    const part = await Promise.all(list.slice(i, i + size).map((x, k) => fn(x, i + k)));
    for (let k = 0; k < part.length; k++) out[i + k] = part[k];
  }
  return out;
}

// Resolves which language's name/description a buyer sees, masking away
// the underlying name_ar/description_ar columns behind a single clean
// name/description field in the OUTPUT — the mobile app doesn't need to
// know which column was used, just "give me the product in my chosen
// language." Falls back to the English fields if Arabic is somehow
// missing (shouldn't happen for a live listing, since both are now
// mandatory to approve — see migration 012 — but defensive regardless).
// Deliberately never includes name_zh/description_zh here at all — a
// buyer should never see the untranslated Chinese original, full stop.
// Real, confirmed fix for a reported bug: a product could go live
// with genuine, untranslated Chinese text still sitting in its own
// real "English"/"Arabic" name, because the real moderation endpoints
// only ever checked that nameEn/nameAr were non-empty -- never that
// they were actually written in the right real language, rather than
// the original Chinese submission simply carried over unedited. A
// real CJK Unicode range check can't verify a translation is GOOD,
// but it can catch this exact real mistake before it ever reaches a
// buyer.
const { withCar } = require('../shared/carName');      // buyer names: name + car brand + model
const { fitTitleFor } = require('../shared/fitTitle');      // the title in parts: name · car · version · part number (patch-name-car-part)
const CJK_REGEX = /[\u4e00-\u9fff]/;
function containsChineseCharacters(text) {
  return typeof text === 'string' && CJK_REGEX.test(text);
}

function resolveLanguage(row, lang) {
  if (lang === 'ar' && row.name_ar) {
    return { name: row.name_ar, description: row.description_ar || row.description };
  }
  return { name: row.name, description: row.description };
}

// Buyer-facing DTO. Deliberately does NOT include supplier identity
// (name, id, anything) — buyers should never see who the supplier is;
// that's platform-internal information. Also deliberately does NOT
// include name_zh/description_zh (see resolveLanguage above) — only the
// resolved, approved translation for the requested language.
//
// `price` here is a PLACEHOLDER, overwritten by attachBuyerPrice below
// — never the raw `row.price` (which is the supplier's RMB cost, not
// what a buyer should ever see directly). Computing it requires a real
// async call to the pricing engine, so it's split into a separate step
// rather than done inline here.
function toBuyerProductDto(row, lang) {
  const { name, description } = resolveLanguage(row, lang);
  return {
    id: row.id,
    name,
    description,
    category: row.category,
    part: row.part,
    position: row.position,
    oemNumber: row.oem_number,
    fitUnconfirmed: Boolean(row.fit_unconfirmed),      // patch-exact-fit: the seller gave no years for the car: no "Confirmed fit" badge anywhere
    currencyCode: 'USD', // confirmed: buyer-facing price is always USD for now
    rating: row.rating != null ? Number(row.rating) : null,
    reviewCount: row.review_count,
    stockQuantity: row.stock_quantity,
    estimatedDeliveryDays: null, // placeholder, overwritten by attachDeliveryEstimate below -- see its own comment
    weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
    lengthCm: row.length_cm === null ? null : Number(row.length_cm),
    widthCm: row.width_cm === null ? null : Number(row.width_cm),
    heightCm: row.height_cm === null ? null : Number(row.height_cm),
    status: row.status,
  };
}

// Computes the REAL, LIVE buyer-facing USD price from the supplier's RMB
// cost (row.price) and the product's real shipping dimensions — see
// services/api/src/modules/pricing/engine.js for the full calculation.
// This is why product prices reflect a fee/FX-rate change immediately
// (confirmed as the wanted behavior), rather than a price computed once
// and stored.
//
// TRANSITION HANDLING, real and deliberate: products submitted BEFORE
// this feature existed (this project's own seed data, e.g. p1/p4/p9)
// are priced directly in USD, not RMB — running that USD amount through
// an RMB->USD equation would silently produce nonsense (treating $34.90
// as if it were ¥34.90). Those legacy rows pass through with their
// existing price/currency unchanged; only real RMB-priced products (the
// only kind submitted going forward — see the supplier module's
// currencyCode lock) go through the real equation.
// Confirmed with the person through several rounds of design: the
// admin-controlled discount-rules engine (migration 074) replacing
// the earlier, removed per-product original_price approach entirely.
// findMatchingDiscountRule now lives in the shared pricing/discountRules
// module (imported below), since the cart endpoint needs this exact
// same real matching logic too.

// A product whose shipping fee cannot be worked out (no weight and size of its own, and its part has none either) cannot be sold. It used to take the whole product
// list down for EVERYONE: the list prices all its products together, so one such product made the whole response an error. Now it is left out of every buyer-facing
// list and its own page says "not found", and the server log names it, so it can be fixed (set its part's weight and size, or give the product its own).
function warnUnpriceable(row, err) {
  if (err && err.code === 'not_sold_here') return;      // patch-local-sales: a local supplier's product for a buyer in another country: expected, not a problem
  console.error(`[catalog] product ${row.id} (${row.category} / ${row.part}) is hidden from buyers: ${err.message}. Set the weight and size of its part, or give the product its own.`);
}
// Builds a buyer-facing DTO for each row, skipping the rows that cannot be priced (any other error still fails loudly).
async function buildBuyerList(rows, build) {
  const dtos = await Promise.all(rows.map(async (row) => {
    try {
      return await build(row);
    } catch (err) {
      if (err instanceof MissingShippingDataError) { warnUnpriceable(row, err); return null; }
      throw err;
    }
  }));
  return dtos.filter(Boolean);
}


async function attachBuyerPrice(dto, row) {
  // The weight and size shipping is worked out from: the product's own complete set, else its part's (migration 104). The buyer sees the same ones.
  const shipped = await withEffectiveShipping(row);
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  dto = { ...dto, weightKg: num(shipped.weight_kg), lengthCm: num(shipped.length_cm), widthCm: num(shipped.width_cm), heightCm: num(shipped.height_cm), sizeApprox: shipped.shipping_source === 'part' };      // a size taken from the part (not entered by the supplier for this product) is shown as approximate
  // Real, previously-internal-only price snapshot (#59) -- exposes
  // the same real last_known_buyer_price_usd already recorded by the
  // scheduled price-drop check (migration 038), letting the mobile
  // app show a genuine "price dropped" comparison using real,
  // already-existing data, not a fabricated price history.
  const lastKnownPrice = row.last_known_buyer_price_usd === null ? null : Number(row.last_known_buyer_price_usd);
  const active = await findActiveDiscount(row.id);
  const discountPercentage = active ? active.percentage : null;
  // discountEndsAt: when the discount ends, sent only when the product page should show the countdown (the rule's "show countdown" choice).
  const discountEndsAt = discountPercentage !== null ? countdownEndsAt(active) : null;

  if (!isEngineCurrency(row.currency_code)) {
    const basePrice = Number(row.price);
    const finalPrice = discountPercentage !== null ? basePrice * (1 - discountPercentage / 100) : basePrice;
    return {
      ...dto,
      price: finalPrice,
      currencyCode: row.currency_code,
      lastKnownPrice,
      originalPrice: discountPercentage !== null ? basePrice : null,
      discountEndsAt,
    };
  }
  const result = await calculateBuyerPriceUsd({
    supplierCostCny: Number(row.price), supplierCurrency: row.currency_code,
    weightKg: shipped.weight_kg === null ? null : Number(shipped.weight_kg),
    lengthCm: shipped.length_cm === null ? null : Number(shipped.length_cm),
    widthCm: shipped.width_cm === null ? null : Number(shipped.width_cm),
    heightCm: shipped.height_cm === null ? null : Number(shipped.height_cm),
    supplierId: row.supplier_id,      // the warehouse country for the delivery rule; the buyer's country comes from the request (patch-delivery-prices)
  });
  // Confirmed simplest, most predictable interpretation: the real
  // discount applies to the final, all-in real buyer price (already
  // including real shipping cost), not just the raw real supplier
  // cost before shipping is added -- "20% off the listed price" means
  // 20% off whatever the buyer would have actually paid, period.
  const basePriceUsd = result.buyerPriceUsd;
  const finalPriceUsd = discountPercentage !== null ? basePriceUsd * (1 - discountPercentage / 100) : basePriceUsd;
  return {
    ...dto,
    price: finalPriceUsd,
    lastKnownPrice,
    originalPrice: discountPercentage !== null ? basePriceUsd : null,
    discountEndsAt,
  };
}

async function attachBuyerImages(dto, productId) {
  const { rows: images } = await db.query('SELECT url FROM product_images WHERE product_id = $1 ORDER BY sort_order', [productId]);
  return { ...dto, images: images.map((i) => i.url) };
}

/**
 * Real, anonymous supplier signals (#73, #74) -- exposes only the
 * real `verification_status` (as a plain boolean, #73) and real
 * `country` (as `shipsFromCountry`, #74), never the supplier's own
 * real name or any other identifying detail. Preserves this
 * platform's own deliberate supplier-anonymization design confirmed
 * directly elsewhere in this file (every real buyer-facing product
 * query already never selects `suppliers.name` at all) -- this is
 * genuinely new logistics/trust information, not a real identity
 * leak.
 */
async function attachSupplierSignals(dto, supplierId) {
  if (!supplierId) return { ...dto, isVerifiedSeller: false, shipsFromCountry: null, shipsFromCountryAr: null, supplierHolidayUntil: null, supplierHolidayDays: 0 };
  // patch-supplier-holidays: a holiday running now, or starting within 3 days (China days): its remaining days are added to the delivery time (attachDeliveryEstimate)
  const { rows } = await db.query(
    `SELECT s.verification_status, s.country, s.country_ar, hol.until, hol.extra_days
     FROM suppliers s
     LEFT JOIN LATERAL (
       SELECT to_char(h.last_day, 'YYYY-MM-DD') AS until,
              CEIL(EXTRACT(EPOCH FROM (((h.last_day + 1)::timestamp AT TIME ZONE 'Asia/Shanghai') - GREATEST(now(), h.first_day::timestamp AT TIME ZONE 'Asia/Shanghai'))) / 86400)::int AS extra_days
       FROM supplier_holidays h
       WHERE h.supplier_id = s.id AND h.cancelled_at IS NULL
         AND ((h.last_day + 1)::timestamp AT TIME ZONE 'Asia/Shanghai') > now()
         AND (h.first_day::timestamp AT TIME ZONE 'Asia/Shanghai') <= now() + interval '3 days'
       ORDER BY h.first_day LIMIT 1) hol ON true
     WHERE s.id = $1`, [supplierId]);
  if (rows.length === 0) return { ...dto, isVerifiedSeller: false, shipsFromCountry: null, shipsFromCountryAr: null, supplierHolidayUntil: null, supplierHolidayDays: 0 };
  return { ...dto, isVerifiedSeller: rows[0].verification_status === 'verified', shipsFromCountry: rows[0].country, shipsFromCountryAr: rows[0].country_ar,
    supplierHolidayUntil: rows[0].until || null, supplierHolidayDays: Math.max(0, Number(rows[0].extra_days) || 0) };
}

// Real, confirmed replacement for the previous manual, supplier-typed
// delivery estimate -- confirmed with the person through several
// rounds of design discussion before building. Reuses
// dto.shipsFromCountry (already set by attachSupplierSignals right
// before this is always called) rather than a duplicate real
// supplier lookup. destinationIsoCode is resolved ONCE per real
// request (not per product) by the caller, via
// resolveDestinationIsoCode(req) -- see this module's own call sites.
async function attachDeliveryEstimate(dto, destinationIsoCode) {
  // patch-local-sales: a local sale (Financial > Pricing > Local sales) shows that country's delivery time, and localSale for the "Local" badge
  const localRule = await require('../localSales/rules').enabledRuleFor(dto.shipsFromCountry);
  if (localRule && (!destinationIsoCode || String(destinationIsoCode).toUpperCase() === localRule.isoCode)) {
    return { ...dto, estimatedDeliveryDays: localRule.daysMax + (Number(dto.supplierHolidayDays) || 0), estimatedDeliveryRange: null, localSale: true, localDaysMin: localRule.daysMin, localDaysMax: localRule.daysMax };
  }
  // patch-gulf-route: a Saudi supplier's product for a buyer in a Gulf country that is ON (Financial > Pricing > Saudi → Gulf): that country's days
  if (localRule && destinationIsoCode) {
    const exp = await require('../localSales/exportRoutes').enabledExportFor(localRule.isoCode, destinationIsoCode);
    if (exp) {
      return { ...dto, estimatedDeliveryDays: exp.country.daysMax + (Number(dto.supplierHolidayDays) || 0), estimatedDeliveryRange: null, exportSale: true, exportFromIso: localRule.isoCode, localDaysMin: exp.country.daysMin, localDaysMax: exp.country.daysMax };
    }
  }
  const est = await estimateDelivery({
    weightKg: dto.weightKg,
    lengthCm: dto.lengthCm,
    widthCm: dto.widthCm,
    heightCm: dto.heightCm,
    warehouseCountry: dto.shipsFromCountry,
    destinationIsoCode,
  });
  // estimatedDeliveryDays: calendar days (null = no date shown); estimatedDeliveryRange: ± days when the date is shown as a range
  // patch-supplier-holidays: the supplier's holiday days are added (the order waits for them to come back)
  const holidayDays = Number(dto.supplierHolidayDays) || 0;
  // patch-fast-delivery: a heavy part (Delivery Rules > Faster delivery) offers "⚡ Faster delivery": the extra in dollars and its days
  let fastDelivery = null;
  if (est.days != null) {
    try {
      const f = await require('../deliveryEstimate/fast').fastOffer({ weightKg: dto.weightKg, lengthCm: dto.lengthCm, widthCm: dto.widthCm, heightCm: dto.heightCm, warehouseCountry: dto.shipsFromCountry, destinationIsoCode });
      if (f) fastDelivery = { extraUsd: f.extraUsd, days: f.days + holidayDays, range: f.range };
    } catch (err) { console.warn('[fast-delivery] offer (non-fatal):', err.message); }
  }
  return { ...dto, estimatedDeliveryDays: est.days == null ? est.days : est.days + holidayDays, estimatedDeliveryRange: est.range, fastDelivery };
}

// Real Brand/Model/Year for the product page, resolved from the
// structured fitment cascade (migration 010). A product can technically
// have multiple fitment entries (fits several vehicle configurations);
// this shows the FIRST one as the primary display, matching a simple
// flat "Brand: / Model: / Year:" product-page layout. If multi-fitment
// products become common enough that buyers need to see the full list,
// that's a real follow-up, not something to overbuild here on a guess.
async function attachPrimaryFitment(dto, productId, lang, prefer) {
  const { rows } = await db.query(
    `SELECT vb.name AS brand, vb.name_ar AS brand_ar, vb.photo_url AS brand_logo_url, vm.name AS model, vm.name_ar AS model_ar, pfe.year
     FROM product_fitment_entries pfe
     JOIN vehicle_generations vg ON vg.id = pfe.generation_id
     JOIN vehicle_models vm ON vm.id = vg.model_id
     JOIN vehicle_brands vb ON vb.id = vm.brand_id
     WHERE pfe.product_id = $1
     ORDER BY pfe.id ASC LIMIT 1`,
    [productId]
  );
  const primary = rows[0] || null;
  const brandName = lang === 'ar' && primary?.brand_ar ? primary.brand_ar : primary?.brand || null;
  const modelName = lang === 'ar' && primary?.model_ar ? primary.model_ar : primary?.model || null;
  // the buyer's name: the name that was added + the car's brand + model (confirmed with the person via mockup)
  // the title in parts for the cards and the product page (patch-name-car-part); `name` stays the plain one-line name (search, sharing, older apps)
  const fitTitle = await fitTitleFor(db, productId, lang, { name: dto.name, partNumber: dto.oemNumber ?? null, prefer });
  return { ...dto, fitTitle, name: withCar(dto.name, brandName, modelName), brand: brandName, brandLogoUrl: primary?.brand_logo_url || null, model: modelName, year: primary?.year || null };
}

/**
 * Real fix for a real, confirmed gap: products.part is stored as
 * plain English text (migration 015 -- validated against
 * category_parts.name_en at submission, but deliberately never made
 * a foreign key, "to avoid a large blast-radius change"). This means
 * it was never resolved back to Arabic at read time even though
 * category_parts.name_ar already exists and already has its own real
 * admin-editable field -- confirmed directly with the person as
 * exactly why Technical Specifications' own real Part Name row showed
 * English even in Arabic mode. Falls back to the original real
 * English text if no matching category_parts row exists for this
 * product's own category, or if that row has no real Arabic name set
 * yet (this will still happen for any of the 160 real existing parts
 * missing one until an admin fills them in -- a real data-completeness
 * gap, not a real code bug, once this fix is in place).
 */
async function attachPartTranslation(dto, row, lang) {
  if (lang !== 'ar' || !row.part) return dto;
  const { rows } = await db.query('SELECT name_ar FROM category_parts WHERE category_id = $1 AND name_en = $2 LIMIT 1', [row.category, row.part]);
  if (rows.length > 0 && rows[0].name_ar) {
    return { ...dto, part: rows[0].name_ar };
  }
  return dto;
}

/**
 * The photo of a product's PART CLASS (category_parts.photo_url, set by an admin; not every class has one), matched the way the part name is translated: by the product's category and its English part name.
 * null when there is none, or when it cannot be read (the product page then simply has no part photo).
 */
async function loadPartPhoto(row) {
  if (!row || !row.part) return null;
  try {
    const { rows } = await db.query('SELECT photo_url FROM category_parts WHERE category_id = $1 AND name_en = $2 LIMIT 1', [row.category, row.part]);
    return rows.length > 0 && rows[0].photo_url ? rows[0].photo_url : null;
  } catch (err) {
    console.error(`[product-part-photo] could not read the part photo of product ${row.id}: ${err.message}`);
    return null;
  }
}

// GET /catalog/products?category=brake&part=Front+Brake+Disc&vehicleId=v1&search=bmw+brake&sort=newest&lang=en|ar
// Real, shared search-matching logic -- extracted so both the real
// GET /products endpoint below and the real saved-searches scheduled
// check (services/api/src/modules/savedSearches/check.js) run the
// EXACT same real matching rules, rather than two versions that could
// quietly drift apart over time. Returns real product IDs only
// (lightweight -- sufficient for saved-search diffing, which never
// needs full DTOs); GET /products still does its own DTO-building
// with these IDs' underlying rows.
function buildProductMatchQuery({ category, part, vehicleId, search, generationId, year, versionId, brandId, modelId }) {
  const conditions = [];
  const params = [];
  let sql = `SELECT p.* FROM products p`;
  if (vehicleId) {
    sql += ` JOIN product_fitment pf ON pf.product_id = p.id AND pf.vehicle_id = $${params.length + 1}`;
    params.push(vehicleId);
  }
  conditions.push(`p.status = 'active'`);
  if (category) {
    conditions.push(`p.category = $${params.length + 1}`);
    params.push(category);
  }
  if (part) {
    // patch-category-visibility: "Fog lamp bulb " is the same part as "Fog Lamp Bulb" (the admin's count already matched this way)
    conditions.push(`lower(btrim(p.part)) = lower(btrim($${params.length + 1}))`);
    params.push(part);
  }
  // Real Brand -> Model -> Generation(Year) filter (new) -- matches
  // against product_fitment_entries, the structured cascade a supplier
  // actually submits real fitment claims against (migration 010).
  // Deliberately NOT reusing the vehicleId/product_fitment join above --
  // that flat table is never written to anywhere in this codebase
  // (confirmed directly, not assumed): every real product's fitment
  // lives only in product_fitment_entries. EXISTS, not a JOIN, since one
  // product can have multiple fitment entries and a JOIN here would
  // duplicate result rows (same reasoning as the search clause below).
  // `year` is optional and only meaningful alongside generationId -- a
  // generation spans a real year range, and a supplier's fitment entry
  // records the specific year(s) they confirmed, not just the
  // generation as a whole.
  if (generationId) {
    const genIdx = params.length + 1;
    params.push(generationId);
    // The buyer's VERSION: a part narrowed to some versions of the car only counts when the buyer's version is one of them (a part that is not narrowed fits every version).
    // A version that does not belong to this generation (a stale one) is ignored.
    let versionSql = '';
    if (versionId) {
      const versionIdx = params.length + 1;
      params.push(versionId);
      versionSql = ` AND (NOT EXISTS (SELECT 1 FROM product_fitment_entry_versions pfev WHERE pfev.entry_id = pfe2.id)
        OR EXISTS (SELECT 1 FROM product_fitment_entry_versions pfev WHERE pfev.entry_id = pfe2.id AND pfev.version_id = $${versionIdx})
        OR NOT EXISTS (SELECT 1 FROM vehicle_versions vv WHERE vv.id = $${versionIdx} AND vv.generation_id = $${genIdx}))`;
    }
    if (year) {
      const yearIdx = params.length + 1;
      params.push(Number(year));
      conditions.push(
        `EXISTS (SELECT 1 FROM product_fitment_entries pfe2 WHERE pfe2.product_id = p.id AND pfe2.generation_id = $${genIdx} AND pfe2.year = $${yearIdx}${versionSql})`
      );
    } else {
      conditions.push(
        `EXISTS (SELECT 1 FROM product_fitment_entries pfe2 WHERE pfe2.product_id = p.id AND pfe2.generation_id = $${genIdx}${versionSql})`
      );
    }
  }
  // A car chosen step by step on the website (brand, then model, then year): the parts that fit ANY year of that brand, or of that model, or of that model in that year.
  // Only when no generation is given (a generation is the most precise and is handled above).
  if (!generationId && (modelId || brandId)) {
    const idIdx = params.length + 1;
    params.push(modelId || brandId);
    const owner = modelId ? `vg3.model_id = $${idIdx}` : `vm3.brand_id = $${idIdx}`;
    const brandJoin = modelId ? '' : ' JOIN vehicle_models vm3 ON vm3.id = vg3.model_id';
    let yearSql = '';
    if (modelId && year) {
      params.push(Number(year));
      yearSql = ` AND pfe3.year = $${params.length}`;
    }
    conditions.push(
      `EXISTS (SELECT 1 FROM product_fitment_entries pfe3 JOIN vehicle_generations vg3 ON vg3.id = pfe3.generation_id${brandJoin} WHERE pfe3.product_id = p.id AND ${owner}${yearSql})`
    );
  }
  if (search && search.trim()) {
    const words = search.trim().split(/\s+/).slice(0, 8);
    for (const word of words) {
      const idx = params.length + 1;
      // REAL BUG FOUND AND FIXED HERE, via direct testing: a real
      // shared numeric substring between two otherwise-unrelated real
      // products (e.g. two coincidentally similar-looking SKU-style
      // suffixes) inflates trigram similarity well past the real
      // threshold, even though the actual real words are completely
      // different -- confirmed directly (0.696 similarity from a
      // shared 13-digit suffix alone). A real typo is a letters
      // phenomenon; a real numeric/SKU-style term already gets real,
      // correct exact matching via the ILIKE checks below and
      // genuinely doesn't need fuzzy tolerance layered on top.
      const isLettersOnly = /^[a-zA-Z]+$/.test(word);
      const fuzzyClause = isLettersOnly ? `OR word_similarity($${idx + 1}, p.name) > 0.3\n          ` : '';
      conditions.push(
        `(p.name ILIKE $${idx} OR p.name_ar ILIKE $${idx} OR p.part ILIKE $${idx} OR p.oem_number ILIKE $${idx} OR p.category ILIKE $${idx}
          ${fuzzyClause}OR EXISTS (
            SELECT 1 FROM product_fitment_entries pfe
            JOIN vehicle_generations vg ON vg.id = pfe.generation_id
            JOIN vehicle_models vm ON vm.id = vg.model_id
            JOIN vehicle_brands vb ON vb.id = vm.brand_id
            WHERE pfe.product_id = p.id AND (vb.name ILIKE $${idx} OR vm.name ILIKE $${idx})
          ))`
      );
      if (isLettersOnly) {
        params.push(`%${word}%`, word);
      } else {
        params.push(`%${word}%`);
      }
    }
  }
  if (conditions.length > 0) sql += ` WHERE ${conditions.join(' AND ')}`;
  return { sql, params };
}

// "Newest products" (the home page of the website and of the app): the newest product of EACH car brand first, then the 2nd newest of
// each brand, then the 3rd, and so on; a brand with nothing left is skipped. Inside a round, the brand whose newest product is the most
// recent comes first. A product's brand is the brand of its first car; a product with no car (it fits any car) is in a group of its own.
// `dtos` is already newest first, so each brand's list and the brands' order come out right by keeping first-seen order.
async function interleaveNewestByBrand(dtos) {
  if (dtos.length < 2) return dtos;
  const { rows } = await db.query(
    `SELECT DISTINCT ON (pfe.product_id) pfe.product_id, vm.brand_id
     FROM product_fitment_entries pfe
     JOIN vehicle_generations vg ON vg.id = pfe.generation_id
     JOIN vehicle_models vm ON vm.id = vg.model_id
     WHERE pfe.product_id = ANY($1)
     ORDER BY pfe.product_id, pfe.id`,
    [dtos.map((d) => d.id)]
  );
  const brandOf = new Map(rows.map((r) => [r.product_id, r.brand_id]));
  const groups = new Map();
  for (const d of dtos) {
    const brand = brandOf.has(d.id) ? brandOf.get(d.id) : '(any car)';
    if (!groups.has(brand)) groups.set(brand, []);
    groups.get(brand).push(d);
  }
  const lists = [...groups.values()];
  const out = [];
  for (let round = 0; out.length < dtos.length; round++) for (const list of lists) if (list[round]) out.push(list[round]);
  return out;
}

router.get('/products', async (req, res, next) => {
  try {
    const { category, part, vehicleId, search, sort, lang, generationId, year, versionId, brandId, modelId, minPrice, maxPrice, maxDeliveryDays, page, limit, more } = req.query;
    // patch-best-match: the buyer's own car ("Shopping for"): it does not filter the list, it brings that car's parts up in "Best match"
    const idOk = (v) => (typeof v === 'string' && /^[\w.:\-]{1,120}$/.test(v) ? v : null);
    const myCar = { generationId: idOk(req.query.myGenerationId), modelId: idOk(req.query.myModelId), year: /^\d{4}$/.test(String(req.query.myYear || '')) ? Number(req.query.myYear) : null };
    // ?more=1 means "this CONTINUES a list the buyer is already scrolling through" (the website's lazy loading): it does not count as a new search, and it may use the
    // short-lived cache of the computed list (see listCache.js). Every other request is exactly as before: computed fresh, and logged.
    const isContinuation = more === '1';
    const { sql: baseSql, params } = buildProductMatchQuery({ category, part, vehicleId, search, generationId, year, versionId, brandId, modelId });
    let sql = baseSql;

    // Real search query logging (new) -- the foundation for real, genuinely computed trending searches (see the new GET /trending-searches below), not fabricated
    // example terms. Only real, non-trivial text searches count (>= 3 chars, matching the same real minimum length the mobile app's own search-as-you-type
    // debounce already uses). Fire-and-forget: a real logging failure must never affect the real search results being returned right now.
    // patch-supplier-gaps-2: logged further down, once the list is known (with how many results it found, and the car model it names)

    // A STABLE order, always. This endpoint used to have no ORDER BY unless sort=newest, so "whatever order Postgres returned" was incidental and could differ between
    // two requests: harmless for one page, wrong for a buyer who scrolls (page 2 might repeat or skip what page 1 showed). Oldest first is what the unordered list
    // looked like in practice; the id breaks ties so two products created in the same instant never swap places. The price sorts (below) are stable over this order.
    // Deliberately NOT handling sort=price_asc/price_desc here in SQL -- see below for why.
    sql += sort === 'newest' ? ' ORDER BY p.created_at DESC, p.id' : ' ORDER BY p.created_at, p.id';

    const destinationIsoCode = await resolveDestinationIsoCode(req);

    // patch-system-load-safe: two steps. 1) For EVERY matching product, only what decides whether and where it shows: its price (a product that
    // cannot be priced is left out, as before) and, when the buyer filters by delivery days, its supplier and delivery estimate. Read
    // queries that are the same for every product are sent once (queryMemo) and the discounts of the whole list come in one query.
    // 2) Below, only the products of the page asked for get the rest. Same products, same order, same prices as before.
    const needDeliveryFirst = maxDeliveryDays !== undefined;
    const computeList = () => withQueryMemo(async () => {
      const { rows } = await db.query(sql, params);
      await prefetchActiveDiscounts(rows.map((r) => r.id));
      let dtos = await buildBuyerList(rows, async (r) => {
        let dto = toBuyerProductDto(r, lang);
        dto = await attachBuyerPrice(dto, r);
        if (needDeliveryFirst) {
          dto = await attachSupplierSignals(dto, r.supplier_id);
          dto = await attachDeliveryEstimate(dto, destinationIsoCode);
        }
        return { id: r.id, dto, row: { id: r.id, supplier_id: r.supplier_id, category: r.category, part: r.part } };
      });

      // Real price range filter + price sort -- deliberately applied HERE, in application code, after attachBuyerPrice runs, not as SQL WHERE/ORDER BY clauses.
      // Buyer-facing price is NOT a raw column: a CNY-priced product's real buyer price is computed via the pricing engine's currency conversion + fee calculation
      // (see attachBuyerPrice above), so `p.price` in the database is often the supplier's own CNY cost, not what a buyer actually sees or should be filtered/sorted by.
      if (minPrice !== undefined) {
        const min = Number(minPrice);
        dtos = dtos.filter((d) => d.dto.price >= min);
      }
      if (maxPrice !== undefined) {
        const max = Number(maxPrice);
        dtos = dtos.filter((d) => d.dto.price <= max);
      }
      // Real ships-within-X-days filter (#10) -- estimatedDeliveryDays is a real, calculated value (see attachDeliveryEstimate above), not a raw stored column.
      if (maxDeliveryDays !== undefined) {
        const maxDays = Number(maxDeliveryDays);
        dtos = dtos.filter((d) => d.dto.estimatedDeliveryDays <= maxDays);
      }
      if (sort === 'price_asc') dtos.sort((a, b) => a.dto.price - b.dto.price);
      else if (sort === 'price_desc') dtos.sort((a, b) => b.dto.price - a.dto.price);
      // the home page's "Newest products" (no search, category or car chosen): one product per brand at a time
      if (sort === 'newest' && !category && !part && !search && !vehicleId && !generationId) dtos = await interleaveNewestByBrand(dtos);
      // patch-supplier-gaps-2: the first supplier bonus: the winner's parts for its model come first (the default order only)
      // patch-best-match: "Best match" (no sort chosen) sorts by points (Products > Sorting); the first supplier bonus is part of it
      if (!sort) dtos = await require('./sortRules').rankBestMatch(dtos, { search, car: myCar });
      return dtos;
    });

    // The answer depends on everything that shaped it, INCLUDING the destination (delivery estimates differ by country): all of it is in the key.
    const listKey = JSON.stringify({ category, part, vehicleId, search, sort, lang, generationId, year, versionId, brandId, modelId, minPrice, maxPrice, maxDeliveryDays, destinationIsoCode, myCar });      // patch-best-match: + the buyer's car
    let entries = await listOrderCache.get(listKey, computeList, isContinuation ? undefined : FIRST_PAGE_MAX_AGE_MS);
    // step 2: the rest, only for the products shown
    const finish = (list) => withQueryMemo(() => mapInGroups(list, 48, async ({ dto: first, row: r }) => {
      let dto = await attachBuyerImages(first, r.id);
      dto = await attachPrimaryFitment(dto, r.id, lang, { generationId, year });      // a list for one car: the title shows that car
      dto = await attachPartTranslation(dto, r, lang);
      if (!needDeliveryFirst) {
        dto = await attachSupplierSignals(dto, r.supplier_id);
        dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      }
      return dto;
    }));

    // Real pagination, deliberately opt-in and fully backward compatible: every existing caller (mobile, the website's own non-paginated calls, admin dashboard)
    // still gets back a bare array exactly as before when it doesn't ask for a page; only a caller that passes page/limit gets a correctly-sliced page. Applied as a
    // FINAL slice (after the price filter/sort) because buyer price isn't a raw column, so paginating in SQL would paginate BEFORE that filtering. The real total count
    // (after filtering, before slicing) is exposed via a response header rather than changing the response body's shape. The slice makes a NEW array: a cached list is
    // never changed.
    const totalCount = entries.length;      // patch-system-load-safe
    res.set('X-Total-Count', String(totalCount));
    // Real search query logging -- the foundation for trending searches and autocomplete. Only real, non-trivial text searches count (>= 3 chars). Fire-and-forget:
    // a logging failure never affects the results. patch-supplier-gaps-2: with the number of results and the car model it names; nothing found = the suppliers of
    // that brand get an alert (supplierGaps/alerts.js).
    if (!isContinuation && typeof search === 'string' && search.trim().length >= 3) {
      require('../supplierGaps/alerts').logSearch({ query: search.trim(), resultCount: totalCount, modelId: modelId || null, generationId: generationId || null });
    }
    // patch-page-cap: a visitor gets one page of at most 48 products (asking for none = the first 48), so the whole catalogue never leaves in one
    // answer. Leap's own servers (the website's server builds the sitemap and the Google feed) keep the old answer: everything, or pages up to 100.
    const ownServer = require('../../middleware/rateLimit').isOwnAddress(req.ip);
    if (page !== undefined || limit !== undefined || !ownServer) {
      const limitNum = Math.min(Math.max(Number(limit) || (ownServer ? 24 : 48), 1), ownServer ? 100 : 48);
      const pageNum = Math.max(Number(page) || 1, 1);
      const start = (pageNum - 1) * limitNum;
      entries = entries.slice(start, start + limitNum);
    }
    const dtos = await finish(entries);      // patch-system-load-safe: photos, car, translation, supplier and delivery for these products only

    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

// patch-product-side-boxes: the two navy boxes in the side spaces of a product page (wide screens only).
// GET /products/by-ids?ids=a,b,c -- "Recently viewed": up to 12 live products, in the order asked (the list is kept in the buyer's browser).
router.get('/products/by-ids', async (req, res, next) => {
  try {
    const ids = [...new Set(String(req.query.ids || '').split(',').map((x) => x.trim()).filter((x) => /^[\w.:\-]{1,120}$/.test(x)))].slice(0, 12);
    if (!ids.length) return res.json([]);
    const { lang } = req.query;
    const { rows } = await db.query(`SELECT p.* FROM products p WHERE p.id = ANY($1::text[]) AND p.status = 'active'`, [ids]);
    const destinationIsoCode = await resolveDestinationIsoCode(req);
    const dtos = await buildBuyerList(rows, async (row) => {
      let dto = toBuyerProductDto(row, lang);
      dto = await attachBuyerImages(dto, row.id);
      dto = await attachPrimaryFitment(dto, row.id, lang);
      dto = await attachPartTranslation(dto, row, lang);
      dto = await attachBuyerPrice(dto, row);
      dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      return dto;
    });
    const at = new Map(ids.map((id, i) => [id, i]));
    res.json(dtos.sort((x, y) => at.get(x.id) - at.get(y.id)));
  } catch (err) { next(err); }
});

/** Left <-> Right in a position or a name ("Front-Left" -> "Front-Right"); null when there is no side. */
function otherSide(text) {
  if (!text || !/\b(left|right)\b/i.test(text)) return null;
  return text.replace(/\b(left|right)\b/gi, (w) => { const o = /^left$/i.test(w) ? 'right' : 'left'; return w[0] === w[0].toUpperCase() ? o[0].toUpperCase() + o.slice(1) : o; });
}

// GET /products/:id/for-car?myGenerationId=&myYear=&exclude=a,b -- "Other parts for this car": the buyer's car when this part fits it, else
// this part's own car. In stock, live, sold to the buyer's country, never this part or the parts in the basket (exclude). The other side of the
// same part first, then parts from the same section, then the rest of the car's parts in the Best match order; 6 at most.
router.get('/products/:id/for-car', async (req, res, next) => {
  try {
    const { lang } = req.query;
    const idOk = (v) => (typeof v === 'string' && /^[\w.:\-]{1,120}$/.test(v) ? v : null);
    const { rows: cur } = await db.query('SELECT id, name, category, part, position FROM products WHERE id = $1', [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: 'Product not found' });
    const { rows: gens } = await db.query(
      `SELECT generation_id, array_agg(DISTINCT year) AS years, count(*) AS n FROM product_fitment_entries WHERE product_id = $1 GROUP BY generation_id ORDER BY n DESC, generation_id`,
      [req.params.id]);
    if (!gens.length) return res.json({ car: null, generationId: null, mine: false, items: [] });
    const myGen = idOk(req.query.myGenerationId), myYear = /^\d{4}$/.test(String(req.query.myYear || '')) ? Number(req.query.myYear) : null;
    const mineRow = myGen ? gens.find((g) => g.generation_id === myGen && (!myYear || g.years.map(Number).includes(myYear))) : null;
    const gen = mineRow ? myGen : gens[0].generation_id, year = mineRow ? myYear : null;
    const exclude = String(req.query.exclude || '').split(',').map((x) => x.trim()).filter((x) => idOk(x)).slice(0, 50);
    const c = cur[0];
    const { rows } = await db.query(
      `SELECT p.*, CASE
          WHEN ($4::text IS NOT NULL AND p.part IS NOT DISTINCT FROM $3 AND p.category IS NOT DISTINCT FROM $2 AND lower(coalesce(p.position, '')) = lower($4))
            OR ($5::text IS NOT NULL AND lower(p.name) = lower($5)) THEN 3
          WHEN $2::text IS NOT NULL AND p.category = $2 THEN 2 ELSE 1 END AS side_rail_rank
         FROM products p
        WHERE p.status = 'active' AND p.stock_quantity > 0 AND p.id <> $1 AND NOT (p.id = ANY($8::text[]))
          AND EXISTS (SELECT 1 FROM product_fitment_entries e WHERE e.product_id = p.id AND e.generation_id = $6 AND ($7::int IS NULL OR e.year = $7))
        ORDER BY side_rail_rank DESC, p.rating DESC NULLS LAST, p.id
        LIMIT 36`,
      [c.id, c.category, c.part, otherSide(c.position), otherSide(c.name), gen, year, exclude]);
    const destinationIsoCode = await resolveDestinationIsoCode(req);
    const dtos = await buildBuyerList(rows, async (row) => {
      let dto = toBuyerProductDto(row, lang);
      dto = await attachBuyerImages(dto, row.id);
      dto = await attachPrimaryFitment(dto, row.id, lang);
      dto = await attachPartTranslation(dto, row, lang);
      dto = await attachBuyerPrice(dto, row);
      dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      return { ...dto, sideRailRank: row.side_rail_rank };
    });
    // within each step the Best match order (Products > Sorting); the steps stay in their order
    const { rankBestMatch } = require('./sortRules');
    const car = { generationId: gen, year };
    let items = [];
    for (const step of [3, 2, 1]) items = items.concat(await rankBestMatch(dtos.filter((d) => d.sideRailRank === step), { car }));
    items = items.slice(0, 6).map(({ sideRailRank, ...d }) => d);
    const { rows: names } = await db.query(
      `SELECT vb.name AS brand, vb.name_ar AS brand_ar, vm.name AS model, vm.name_ar AS model_ar FROM vehicle_generations vg JOIN vehicle_models vm ON vm.id = vg.model_id
         JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE vg.id = $1`, [gen]);
    const n = names[0];
    const ar = lang === 'ar';
    const carName = n ? `${ar && n.brand_ar ? n.brand_ar : n.brand} ${ar && n.model_ar ? n.model_ar : n.model}` : null;
    res.json({ car: carName, generationId: gen, mine: Boolean(mineRow), items });
  } catch (err) { next(err); }
});

router.get('/products/:id', async (req, res, next) => {
  try {
    const { lang } = req.query;
    const { rows } = await db.query(`SELECT p.* FROM products p WHERE p.id = $1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    // deleted by the admin (migration 119): old orders and saved links still lead here, so say so plainly
    if (rows[0].deleted_at) return res.status(410).json({ error: 'This product is no longer available', code: 'product_deleted' });
    if (rows[0].status === 'draft') return res.status(404).json({ error: 'Product not found' });      // patch-security-baseline: an unpublished draft stays private

    const fitmentResult = await db.query('SELECT vehicle_id FROM product_fitment WHERE product_id = $1', [req.params.id]);
    let dto = toBuyerProductDto(rows[0], lang);
    dto = await attachBuyerImages(dto, req.params.id);
    dto = await attachPrimaryFitment(dto, req.params.id, lang);
    dto = await attachPartTranslation(dto, rows[0], lang);
    try {
      dto = await attachBuyerPrice(dto, rows[0]);
    } catch (err) {
      // cannot be priced, so cannot be sold: the same answer as a product that does not exist (and the log names it)
      if (err instanceof MissingShippingDataError && err.code === 'not_sold_here') {      // patch-sell-rules: the page says where it is sold
        const { nameForIsoCode } = require('../shared/countries');
        return res.status(404).json({ error: 'Not delivered to your country', code: 'not_sold_here', name: rows[0].name, nameAr: rows[0].name_ar || null,
          country: err.country || null, countryName: err.country ? nameForIsoCode(err.country) : null, soldTo: (err.soldTo || []).map((iso) => ({ isoCode: iso, name: nameForIsoCode(iso) || iso })) });
      }
      if (err instanceof MissingShippingDataError) { warnUnpriceable(rows[0], err); return res.status(404).json({ error: 'Product not found' }); }
      throw err;
    }
    dto = await attachSupplierSignals(dto, rows[0].supplier_id);
    dto = await attachDeliveryEstimate(dto, await resolveDestinationIsoCode(req));
    res.json({
      ...dto,
      // patch-exact-fit: a part whose seller gave no years sends no "fits" list (so no app shows the green "Confirmed fit"), and says so
      fitsVehicleIds: rows[0].fit_unconfirmed ? [] : fitmentResult.rows.map((r) => r.vehicle_id),
      videoUrl: rows[0].video_url || null,      // patch-storefront-video: the supplier's video (the storefront shows it after the photos)
      videoMuted: rows[0].video_muted !== false,      // patch-buyer-video-muted: the storefront plays the video with no sound
      partPhotoUrl: await loadPartPhoto(rows[0]),      // the part class's photo (shown beside the part chip)
      ...(await loadBuyerFit(db, req.params.id)),      // the cars it fits (names, how many, and a key of each) for the "fits your car?" message
    });
  } catch (err) {
    next(err);
  }
});

// GET /products/:id/alternatives (#9) -- real, genuinely equivalent
// in-stock parts when this exact product is out of stock or simply
// worth comparing. Matches on the real `part` field when this real
// product has one (e.g. "Brake Pad Set" matches other real brake pad
// sets, not just anything in the same broad category) -- falls back
// to `category` only when `part` isn't set for this real product.
// Always requires real stock_quantity > 0 -- suggesting another
// equally out-of-stock item would be a real, pointless dead end.
router.get('/products/:id/alternatives', async (req, res, next) => {
  try {
    const { lang } = req.query;
    const { rows: currentRows } = await db.query('SELECT category FROM products WHERE id = $1', [req.params.id]);
    if (currentRows.length === 0) return res.status(404).json({ error: 'Product not found' });
    const current = currentRows[0];

    // Confirmed with the person: merged what used to be two separate
    // real sections (this one, matched on part/category; "same-model"
    // below, matched on vehicle model via fitment) into one. Now
    // requires BOTH the same real vehicle model AND the same real
    // category -- a real, deliberate narrowing, not a broadening.
    // Confirmed explicitly: no supplier exclusion here (any supplier).
    const { rows: fitmentRows } = await db.query(
      `SELECT vm.id AS model_id FROM product_fitment_entries pfe
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       WHERE pfe.product_id = $1 ORDER BY pfe.id ASC LIMIT 1`,
      [req.params.id]
    );
    if (fitmentRows.length === 0) return res.json([]); // no real fitment on this product at all -- genuinely nothing to show
    const modelId = fitmentRows[0].model_id;

    const { rows } = await db.query(
      `SELECT DISTINCT p.* FROM products p
       JOIN product_fitment_entries pfe ON pfe.product_id = p.id
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       WHERE vm.id = $1 AND p.category = $2 AND p.id != $3 AND p.stock_quantity > 0 AND p.status = 'active'
       ORDER BY p.rating DESC NULLS LAST LIMIT 6`,
      [modelId, current.category, req.params.id]
    );

    const destinationIsoCode = await resolveDestinationIsoCode(req);
    const dtos = await buildBuyerList(rows, async (row) => {
      let dto = toBuyerProductDto(row, lang);
      dto = await attachBuyerImages(dto, row.id);
      dto = await attachPrimaryFitment(dto, row.id, lang);
      dto = await attachPartTranslation(dto, row, lang);
      dto = await attachBuyerPrice(dto, row);
      dto = await attachSupplierSignals(dto, row.supplier_id);
      dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      return dto;
    });
    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

// GET /products/:id/oem-alternatives (#78) -- real, exact-match
// listings for the identical real OEM part number from different
// real suppliers, letting a buyer compare real prices for the exact
// same part. Deliberately anonymous -- never names which supplier is
// which, matching this platform's own deliberate anonymization
// design (see attachSupplierSignals' own header comment).
router.get('/products/:id/oem-alternatives', async (req, res, next) => {
  try {
    const { lang } = req.query;
    const { rows: currentRows } = await db.query('SELECT oem_number FROM products WHERE id = $1', [req.params.id]);
    if (currentRows.length === 0) return res.status(404).json({ error: 'Product not found' });
    const oemNumber = currentRows[0].oem_number;
    if (!oemNumber) return res.json([]); // no real OEM number on this product -- genuinely nothing to compare

    const { rows } = await db.query(
      `SELECT * FROM products WHERE oem_number = $1 AND id != $2 AND status = 'active' ORDER BY stock_quantity DESC NULLS LAST LIMIT 10`,
      [oemNumber, req.params.id]
    );
    const destinationIsoCode = await resolveDestinationIsoCode(req);
    const dtos = await buildBuyerList(rows, async (row) => {
      let dto = toBuyerProductDto(row, lang);
      dto = await attachBuyerImages(dto, row.id);
      dto = await attachPrimaryFitment(dto, row.id, lang);
      dto = await attachPartTranslation(dto, row, lang);
      dto = await attachBuyerPrice(dto, row);
      dto = await attachSupplierSignals(dto, row.supplier_id);
      dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      return dto;
    });
    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

// GET /products/:id/same-brand -- broadened to the whole real vehicle
// brand. Deliberately excludes every real product already surfaced by
// the merged /alternatives endpoint above (confirmed directly with
// the person), so the exact same real product never appears in both
// real rows on the product page. Since /alternatives now requires
// BOTH matching model AND matching category, this exclusion checks
// both too -- otherwise a same-model-but-different-category product
// would wrongly vanish from the page entirely, shown in neither row.
router.get('/products/:id/same-brand', async (req, res, next) => {
  try {
    const { lang, page, limit } = req.query;
    const limitNum = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const pageNum = Math.max(Number(page) || 1, 1);
    const offset = (pageNum - 1) * limitNum;

    const { rows: currentRows } = await db.query('SELECT category FROM products WHERE id = $1', [req.params.id]);
    if (currentRows.length === 0) return res.status(404).json({ error: 'Product not found' });
    const currentCategory = currentRows[0].category;

    const { rows: fitmentRows } = await db.query(
      `SELECT vb.id AS brand_id, vm.id AS model_id FROM product_fitment_entries pfe
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       JOIN vehicle_brands vb ON vb.id = vm.brand_id
       WHERE pfe.product_id = $1 ORDER BY pfe.id ASC LIMIT 1`,
      [req.params.id]
    );
    if (fitmentRows.length === 0) return res.json([]);
    const { brand_id: brandId, model_id: modelId } = fitmentRows[0];

    const { rows } = await db.query(
      `SELECT DISTINCT p.* FROM products p
       JOIN product_fitment_entries pfe ON pfe.product_id = p.id
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       WHERE vm.brand_id = $1 AND p.id != $2 AND p.stock_quantity > 0 AND p.status = 'active'
         AND p.id NOT IN (
           SELECT pfe2.product_id FROM product_fitment_entries pfe2
           JOIN vehicle_generations vg2 ON vg2.id = pfe2.generation_id
           WHERE vg2.model_id = $3
         )
       ORDER BY p.rating DESC NULLS LAST, p.id ASC LIMIT $4 OFFSET $5`,
      [brandId, req.params.id, modelId, limitNum, offset]
    );
    const destinationIsoCode = await resolveDestinationIsoCode(req);
    const dtos = await buildBuyerList(rows, async (row) => {
      let dto = toBuyerProductDto(row, lang);
      dto = await attachBuyerImages(dto, row.id);
      dto = await attachPrimaryFitment(dto, row.id, lang);
      dto = await attachPartTranslation(dto, row, lang);
      dto = await attachBuyerPrice(dto, row);
      dto = await attachSupplierSignals(dto, row.supplier_id);
      dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      return dto;
    });
    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

// GET /products/:id/same-model -- the other parts that fit the SAME vehicle model as this part (in any section): the "More parts for <model>" row of the product page.
// The same-brand row below it leaves these out, so no part is shown in both rows.
router.get('/products/:id/same-model', async (req, res, next) => {
  try {
    const { lang, page, limit } = req.query;
    const limitNum = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const pageNum = Math.max(Number(page) || 1, 1);
    const offset = (pageNum - 1) * limitNum;
    const { rows: currentRows } = await db.query('SELECT id FROM products WHERE id = $1', [req.params.id]);
    if (currentRows.length === 0) return res.status(404).json({ error: 'Product not found' });
    const { rows: fitmentRows } = await db.query(
      `SELECT vg.model_id FROM product_fitment_entries pfe JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       WHERE pfe.product_id = $1 ORDER BY pfe.id ASC LIMIT 1`, [req.params.id]);
    if (fitmentRows.length === 0) return res.json([]);
    const { rows } = await db.query(
      `SELECT DISTINCT p.* FROM products p
       JOIN product_fitment_entries pfe ON pfe.product_id = p.id
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       WHERE vg.model_id = $1 AND p.id != $2 AND p.stock_quantity > 0 AND p.status = 'active'
       ORDER BY p.rating DESC NULLS LAST, p.id ASC LIMIT $3 OFFSET $4`,
      [fitmentRows[0].model_id, req.params.id, limitNum, offset]
    );
    const destinationIsoCode = await resolveDestinationIsoCode(req);
    const dtos = await buildBuyerList(rows, async (row) => {
      let dto = toBuyerProductDto(row, lang);
      dto = await attachBuyerImages(dto, row.id);
      dto = await attachPrimaryFitment(dto, row.id, lang);
      dto = await attachPartTranslation(dto, row, lang);
      dto = await attachBuyerPrice(dto, row);
      dto = await attachSupplierSignals(dto, row.supplier_id);
      dto = await attachDeliveryEstimate(dto, destinationIsoCode);
      return dto;
    });
    res.json(dtos);
  } catch (err) {
    next(err);
  }
});

// GET /products/:id/reviews — real, public: only real APPROVED reviews
// (migration 025) are ever shown to a buyer, plus a real average rating
// computed directly from those same approved reviews — never from
// pending or rejected ones.
router.get('/products/:id/reviews', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT r.*, u.name AS buyer_name FROM product_reviews r
       JOIN users u ON u.id = r.buyer_id
       WHERE r.product_id = $1 AND r.status = 'approved'
       ORDER BY r.updated_at DESC`,
      [req.params.id]
    );
    // Real review photos (migration 031) -- batched in one real query
    // rather than one per review.
    const { rows: photoRows } = rows.length > 0
      ? await db.query('SELECT review_id, url FROM review_photos WHERE review_id = ANY($1::int[]) ORDER BY review_id, sort_order ASC', [rows.map((r) => r.id)])
      : { rows: [] };
    const photosByReview = {};
    for (const p of photoRows) {
      (photosByReview[p.review_id] ||= []).push(p.url);
    }
    const averageRating = rows.length > 0 ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : null;
    res.json({
      averageRating,
      reviewCount: rows.length,
      reviews: rows.map((r) => ({ id: r.id, buyerName: r.buyer_name, rating: r.rating, comment: r.comment, createdAt: r.created_at, photos: photosByReview[r.id] || [], isVerifiedPurchase: r.is_verified_purchase })),
    });
  } catch (err) {
    next(err);
  }
});

// ---------------- Catalog moderation (ADM-002, admin-only) ----------------
// patch-moderation-everything: filling in category/part, asking the supplier, and the suppliers' changes to live products
router.use(require('./moderationMore').router);
router.use(require('./sortRules').router);      // patch-best-match: Products > Sorting (GET/PUT /sort-rules, POST /sort-rules/preview)
// Kept in this file rather than a separate module since it operates
// entirely on the products table this module already owns.

// patch-moderation-text-sync: the product's English and Arabic names and descriptions are ONE copy, shared by Moderation and the admin product page.
// textVersion = a fingerprint of the four: a save from Moderation made over an older copy is refused (409) instead of overwriting it.
const textVersionOf = (r) => require('crypto').createHash('sha1').update(JSON.stringify([r.name || '', r.name_ar || '', r.description || '', r.description_ar || ''])).digest('hex').slice(0, 16);
async function textChanged(client, id, textVersion) {
  if (!textVersion) return false;
  const { rows } = await client.query('SELECT name, name_ar, description, description_ar FROM products WHERE id = $1', [id]);
  return rows.length > 0 && textVersionOf(rows[0]) !== String(textVersion);
}

// GET /catalog/moderation-queue — products with status='translating',
// i.e. awaiting review before going live to buyers. Flags are computed
// live from real data rather than stored/fabricated:
//   - "Missing fitment data": zero rows in product_fitment_entries (the
//     structured Brand->Model->Generation cascade, migration 010) for
//     this product
//   - "New supplier": the supplier account is less than 30 days old
// Includes the supplier's original Chinese submission (name_zh,
// description_zh) and photos, so an admin reviewer can see exactly what
// was submitted and enter a real English translation as part of approval
// — see PATCH .../moderate below.
// patch-moderation-search: the search of Moderation (GET /moderation-queue?q=)
const likeEsc = (t) => t.replace(/[\\%_]/g, (c) => `\\${c}`);
const normPartNo = (t) => String(t || '').toLowerCase().replace(/[\s\-_./]/g, '');
function modSearchOf(raw) {
  const q = typeof raw === 'string' ? raw.trim().slice(0, 100) : '';
  if (!q) return null;
  const n = normPartNo(q);
  return { q, n, params: [`%${likeEsc(q)}%`, n ? `%${likeEsc(n)}%` : null] };
}
const MOD_SEARCH_SQL = `AND (p.name ILIKE $1 OR p.name_ar ILIKE $1 OR p.name_zh ILIKE $1 OR s.name ILIKE $1
  OR ($2::text IS NOT NULL AND regexp_replace(lower(COALESCE(p.oem_number, '')), '[\\s\\-_./]', '', 'g') LIKE $2)
  OR EXISTS (SELECT 1 FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id JOIN vehicle_models vm ON vm.id = g.model_id
             JOIN vehicle_brands vb ON vb.id = vm.brand_id
             WHERE fe.product_id = p.id AND (vb.name || ' ' || vm.name ILIKE $1 OR vm.name ILIKE $1 OR vm.name_ar ILIKE $1 OR vm.name_zh ILIKE $1 OR vb.name_ar ILIKE $1 OR vb.name_zh ILIKE $1)))`;
async function carsOf(ids) {
  const { rows } = await db.query(
    `SELECT DISTINCT fe.product_id, vb.name || ' ' || vm.name AS car, vm.name_ar, vm.name_zh, vb.name_ar AS brand_ar, vb.name_zh AS brand_zh
       FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id JOIN vehicle_models vm ON vm.id = g.model_id
       JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE fe.product_id = ANY($1)`, [ids]);
  const m = new Map();
  rows.forEach((r) => { if (!m.has(r.product_id)) m.set(r.product_id, []); m.get(r.product_id).push(...[r.car, r.name_ar, r.name_zh, r.brand_ar, r.brand_zh].filter(Boolean)); });
  return m;
}
function matchedIn(r, s, cars) {
  const has = (v) => typeof v === 'string' && v.toLowerCase().includes(s.q.toLowerCase());
  if (s.n && normPartNo(r.oem_number).includes(s.n)) return 'Part no.';
  if (has(r.name_zh)) return 'Chinese name';
  if (has(r.name)) return 'English name';
  if (has(r.name_ar)) return 'Arabic name';
  if (cars.some(has)) return 'Car';
  if (has(r.supplier_name)) return 'Supplier';
  return null;
}
// patch-moderation-filters: the counts beside every filter of Moderation (for the same search and filters as the list)
//   GET /catalog/moderation-queue/facets?q=&f={"status":["ready"],"missing":["photos"],"priceMin":10,...}
//   -> { matched, inList, filters: [{ id, title, kind, options: [{ value, label, count }] } | { id: 'price', kind: 'range', min, max }] }
const MF = require('./moderationFilters');
const intOf = (v, d, lo, hi) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
router.get('/moderation-queue/facets', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {
  try {
    const search = modSearchOf(req.query && req.query.q);
    const f = MF.parseFilter(req.query && req.query.f);
    const reqs = await require('./moderationMore').requirementsOf();
    const light = await MF.loadLight(search ? { searchSql: MOD_SEARCH_SQL, params: search.params } : {});
    const opts = { minPhotos: reqs.minPhotos };
    res.json({ matched: MF.pick(light, f, 'old', opts).length, inList: light.length, filters: MF.facets(light, f, opts) });
  } catch (err) { next(err); }
});
router.get('/moderation-queue', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {
  try {
    // patch-moderation-search: ?q= searches every waiting product (not only the first 100): the part number (dashes, spaces, dots and
    // slashes do not matter), the English, Arabic and Chinese names, the supplier, and the car (brand and model). Each result says where it matched.
    const search = modSearchOf(req.query && req.query.q);
    // patch-moderation-filters: ?f= filters, ?sort= orders, ?offset= & ?limit= (1 to 500, 100 by default) page through the WHOLE waiting list;
    // X-Total-Count is how many match. Without them it is the same list as before (spot checks first, then the oldest).
    const mf = MF.parseFilter(req.query && req.query.f);
    const offset = intOf(req.query && req.query.offset, 0, 0, 1e6);
    const limit = intOf(req.query && req.query.limit, 100, 1, 500);
    const light = await MF.loadLight(search ? { searchSql: MOD_SEARCH_SQL, params: search.params } : {});
    const picked = MF.pick(light, mf, req.query && req.query.sort, { minPhotos: (await require('./moderationMore').requirementsOf()).minPhotos });
    const pageIds = picked.slice(offset, offset + limit).map((r) => r.id);
    const { rows: got } = await db.query(`
      SELECT
        p.id, p.name, p.name_zh, p.description_zh, p.category, p.part, p.position, p.oem_number, p.created_at, p.video_url, p.video_muted,
        p.name_ar, p.description, p.description_ar,      -- patch-moderation-text-sync: what is saved now
        p.texts_auto, p.auto_problems, p.spot_check_due, p.went_live_by, p.status,      -- patch-products-go-live
        p.supplier_id, p.texts_copied_from, p.texts_copied_side,      -- patch-side-twin
        p.price, p.currency_code, p.asked_for, p.supplier_answered_at,      -- patch-moderation-everything
        s.name AS supplier_name, pc.name_en AS category_name,      -- patch-moderation-filters: + the category's name and the car makes
        ARRAY(SELECT DISTINCT vb.name FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id JOIN vehicle_models vm ON vm.id = g.model_id
                JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE fe.product_id = p.id ORDER BY vb.name) AS makes,
        s.created_at AS supplier_created_at,
        (SELECT COUNT(*) FROM product_fitment_entries pfe WHERE pfe.product_id = p.id) AS fitment_count
      FROM products p
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      LEFT JOIN product_categories pc ON pc.id = p.category
      WHERE p.id = ANY($1::text[])      -- patch-moderation-filters: the page picked above (filtered and sorted over the whole list)
    `, [pageIds]);
    const at = new Map(pageIds.map((id, i) => [id, i]));
    const rows = got.sort((a, b) => at.get(a.id) - at.get(b.id));
    const waitingCount = { n: picked.length };
    const cars = search && rows.length ? await carsOf(rows.map((r) => r.id)) : new Map();      // patch-moderation-search
    res.set('X-Total-Count', String(waitingCount.n));
    // patch-products-go-live: the photos of all of them in one query (it was one query per product)
    const { rows: allImages } = rows.length ? await db.query('SELECT product_id, url FROM product_images WHERE product_id = ANY($1) ORDER BY product_id, sort_order', [rows.map((r) => r.id)]) : { rows: [] };
    const imagesOf = new Map();
    allImages.forEach((im) => { if (!imagesOf.has(im.product_id)) imagesOf.set(im.product_id, []); imagesOf.get(im.product_id).push({ url: im.url }); });
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const more = require('./moderationMore'); const reqs = await more.requirementsOf();      // patch-moderation-everything
    const withImages = await Promise.all(rows.map(async (r) => {
      const images = imagesOf.get(r.id) || [];      // patch-products-go-live
      const flags = [];
      if (Number(r.fitment_count) === 0) flags.push('Missing fitment data');
      if (r.supplier_created_at && new Date(r.supplier_created_at) > thirtyDaysAgo) flags.push('New supplier');
      return {
        id: r.id,
        name: r.name,
        nameZh: r.name_zh,
        descriptionZh: r.description_zh,
        nameEn: r.name || null, nameAr: r.name_ar || null, descriptionEn: r.description || null, descriptionAr: r.description_ar || null,      // patch-moderation-text-sync
        textVersion: textVersionOf(r),
        category: r.category, categoryName: r.category_name || null, makes: r.makes || [],      // patch-moderation-filters: + categoryName, makes
        part: r.part,
        position: r.position,
        oemNumber: r.oem_number,
        images: images.map((i) => i.url),
        videoUrl: r.video_url,
        videoMuted: r.video_muted !== false,      // patch-buyer-video-muted
        supplierName: r.supplier_name,
        submittedAt: r.created_at,
        flags,
        textsCopied: r.texts_copied_from ? { fromId: r.texts_copied_from, side: r.texts_copied_side || null } : null, supplierId: r.supplier_id,      // patch-side-twin
        textsAuto: Boolean(r.texts_auto), autoProblems: r.auto_problems || [], spotCheck: Boolean(r.spot_check_due), wentLiveBy: r.went_live_by || null,      // patch-products-go-live
        // patch-moderation-everything: what it still misses before it can be approved; the supplier sent what Leap asked for
        price: r.price == null ? null : Number(r.price), currencyCode: r.currency_code || null,
        missing: r.status === 'translating' ? more.missingOf(r, images.length, reqs) : [],
        supplierAnswered: r.supplier_answered_at ? { at: r.supplier_answered_at, askedFor: r.asked_for || [] } : null,
        matchedIn: search ? matchedIn(r, search, cars.get(r.id) || []) : null,      // patch-moderation-search
      };
    }));
    res.json(withImages);
  } catch (err) {
    next(err);
  }
});

// patch-moderation-text-sync: PATCH /catalog/products/:id/moderation-text { nameEn?, nameAr?, descriptionEn?, descriptionAr?, textVersion }
// Moderation's "Save, approve later": keeps the translation done so far (the product page shows it at once); the product stays waiting for review.
router.patch('/products/:id/moderation-text', requireAuth, requireRole('admin'), requirePageAccess('moderation'), require('../auth/middleware').requireFunction(['moderation', 'text']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { nameEn, nameAr, descriptionEn, descriptionAr, textVersion } = req.body || {};
    const val = (v, max) => { if (v === undefined) return undefined; if (v !== null && typeof v !== 'string') return false; const t = String(v || '').trim(); return t.length > max ? false : t; };
    const f = { name: val(nameEn, 200), name_ar: val(nameAr, 200), description: val(descriptionEn, 2000), description_ar: val(descriptionAr, 2000) };
    if (Object.values(f).some((v) => v === false)) return res.status(400).json({ error: 'A name or description is too long or not text' });
    if (await textChanged(db, req.params.id, textVersion)) return res.status(409).json({ error: 'These names or descriptions were changed on the product page a moment ago: reload them first.', code: 'text_changed' });
    const sets = []; const params = [];
    for (const [col, v] of Object.entries(f)) {
      if (v === undefined) continue;
      if (col === 'name' && v === '') continue;      // the product always keeps a name
      params.push(v === '' ? null : v); sets.push(`${col} = $${params.length}`);
    }
    if (!sets.length) return res.status(400).json({ error: 'Nothing to save' });
    params.push(req.params.id);
    const { rows } = await db.query(`UPDATE products SET ${sets.join(', ')} WHERE id = $${params.length} AND deleted_at IS NULL RETURNING name, name_ar, description, description_ar`, params);
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });
    await db.query('UPDATE products SET texts_auto = false, texts_copied_from = NULL, texts_copied_side = NULL WHERE id = $1', [req.params.id]);      // patch-products-go-live: a person saved it      // patch-side-twin: no longer a copy
    await logAdminAction(req, 'product_text_saved', 'product', req.params.id, { from: 'moderation' });
    res.json({ nameEn: rows[0].name, nameAr: rows[0].name_ar, descriptionEn: rows[0].description, descriptionAr: rows[0].description_ar, textVersion: textVersionOf(rows[0]) });
  } catch (err) {
    next(err);
  }
});

// PATCH /catalog/products/:id/moderate  { action: 'approve' | 'reject', nameEn?, descriptionEn?, nameAr?, descriptionAr? }
// Approving REQUIRES BOTH nameEn and nameAr — the whole point of this
// queue is that a supplier's Chinese submission needs real
// Leap-team-reviewed translations before it goes live to buyers (per
// the confirmed business requirement covering the full GCC + Jordan
// launch markets), not just a status flip. Rejecting doesn't need a
// translation, since the listing never goes live either way.
router.patch('/products/:id/moderate', requireAuth, requireRole('admin'), requirePageAccess('moderation'), require('../auth/middleware').requireFunction(['moderation', 'approve']) /* patch-team-functions-2 */, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { action, nameEn, descriptionEn, nameAr, descriptionAr, rejectionReasons, rejectionNote, videoMuted, textVersion } = req.body || {};      // patch-buyer-video-muted: + videoMuted      // attributes: no longer used
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: "action must be 'approve' or 'reject'" });
    }
    // A reject says why: the reasons the admin ticked (and an optional note), shown to the supplier (migration 118).
    const rejection = action === 'reject' ? validateRejection(rejectionReasons, rejectionNote) : null;
    if (rejection?.error) return res.status(400).json({ error: rejection.error });
    // patch-supplier-signup: a product goes on sale only once Leap has approved its supplier
    if (action === 'approve') {
      const { rows: [owner] } = await db.query('SELECT s.name, s.verification_status, s.frozen_at FROM products p JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = $1', [req.params.id]);
      if (owner && owner.verification_status !== 'verified') return res.status(409).json({ error: `Approve the supplier ${owner.name} first (Suppliers page): its products go on sale once the supplier is approved.`, code: 'supplier_not_verified' });
      if (owner && owner.frozen_at) return res.status(409).json({ error: `${owner.name} is frozen: unfreeze the supplier first (Suppliers page).`, code: 'supplier_frozen' });      // patch-supplier-freeze
      // patch-moderation-everything: only a product that meets the minimum (price, category, part, photos, video when required) goes live
      const notYet = await require('./moderationMore').missingFor(req.params.id);
      if (notYet && notYet.length) return res.status(409).json({ error: require('./moderationMore').missingSentence(notYet), code: 'missing', missing: notYet });
    }
    // Both required, not just English — the confirmed 40-country launch
    // list includes the entire GCC plus Jordan, real markets where
    // Arabic isn't optional. Reported together so an admin doesn't have
    // to submit twice to discover the second thing they forgot.
    const missing = [];
    if (action === 'approve' && !nameEn) missing.push('nameEn');
    if (action === 'approve' && !nameAr) missing.push('nameAr');
    if (action === 'approve' && !descriptionEn) missing.push('descriptionEn');
    if (action === 'approve' && !descriptionAr) missing.push('descriptionAr');
    if (missing.length > 0) {
      return res.status(400).json({ error: `${missing.join(' and ')} required to approve — enter the reviewed translation(s) first` });
    }
    // Real, confirmed fix -- catches the exact reported bug: the
    // original Chinese submission still sitting untranslated in
    // nameEn/nameAr, rather than a genuine English/Arabic
    // translation.
    if (action === 'approve') {
      const stillChinese = [];
      if (containsChineseCharacters(nameEn)) stillChinese.push('nameEn');
      if (containsChineseCharacters(descriptionEn)) stillChinese.push('descriptionEn');
      if (containsChineseCharacters(nameAr)) stillChinese.push('nameAr');
      if (containsChineseCharacters(descriptionAr)) stillChinese.push('descriptionAr');
      if (stillChinese.length > 0) {
        return res.status(400).json({ error: `${stillChinese.join(', ')} still contains Chinese characters — translate before approving` });
      }
      const nameMins = supplierNameMinimums((await db.query('SELECT * FROM product_requirements WHERE id = 1')).rows[0]);      // the name minimums set in All Products (English, Arabic)
      const nameLengthErrors = [];
      const enError = validateNameLength(nameEn, 'nameEn', nameMins.en);
      if (enError) nameLengthErrors.push(enError);
      const arError = validateNameLength(nameAr, 'nameAr', nameMins.ar);
      if (arError) nameLengthErrors.push(arError);
      const descEnError = validateDescriptionLength(descriptionEn, 'descriptionEn');
      if (descEnError) nameLengthErrors.push(descEnError);
      const descArError = validateDescriptionLength(descriptionAr, 'descriptionAr');
      if (descArError) nameLengthErrors.push(descArError);
      if (nameLengthErrors.length > 0) {
        return res.status(400).json({ error: nameLengthErrors.join('; ') });
      }
    }
    const newStatus = action === 'approve' ? 'active' : 'inactive';
    const derivedPosition = undefined;      // moderation keeps the product's position (attributes are no longer used)
    if (action === 'approve' && await textChanged(db, req.params.id, textVersion)) {      // patch-moderation-text-sync
      return res.status(409).json({ error: 'These names or descriptions were changed on the product page a moment ago: reload them first.', code: 'text_changed' });
    }

    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE products SET
         status = $1,
         name = COALESCE($2, name), description = COALESCE($3, description),
         name_ar = COALESCE($4, name_ar), description_ar = COALESCE($5, description_ar),
         position = COALESCE($6, position)
       WHERE id = $7 RETURNING id, name, name_ar, status`,
      [
        newStatus,
        action === 'approve' ? nameEn : null, action === 'approve' ? (descriptionEn || null) : null,
        action === 'approve' ? nameAr : null, action === 'approve' ? (descriptionAr || null) : null,
        derivedPosition ?? null,
        req.params.id,
      ]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Product not found' });
    }
    if (action === 'reject') await saveRejection(client, req.params.id, rejection.reasons, rejection.note);
    else await clearRejection(client, req.params.id);
    if (typeof videoMuted === 'boolean') await client.query('UPDATE products SET video_muted = $1 WHERE id = $2', [videoMuted, req.params.id]);      // patch-buyer-video-muted
    await require('../productFlow/service').afterModeration(client, req.params.id, action);      // patch-products-go-live: history, spot check
    await client.query('COMMIT');
    await logAdminAction(req, action === 'approve' ? 'product_approved' : 'product_rejected', 'product', req.params.id, { name: rows[0].name, ...(rejection ? { reasons: rejection.reasons } : {}) });
    if (action === 'reject') await notifySupplierOfRejection(req.params.id, rejection.reasons, rejection.note);
    if (action === 'approve') require('../supplierGaps/bonus').onProductLive(req.params.id);      // patch-supplier-gaps-2: the first supplier bonus (not awaited)
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// POST /catalog/products/bulk-moderate — real bulk approve/reject.
// CONFIRMED DESIGN: bulk reject is simple (no per-item review needed,
// matching the single-item reject flow's existing "no reason required"
// behavior). Bulk APPROVE deliberately does NOT skip the real
// translation-review gate above — each item in the batch still needs
// its own real reviewed nameEn/nameAr, just submitted together in one
// request instead of one page navigation at a time. Best-effort, not
// all-or-nothing: one bad item in a batch of 20 shouldn't cost the
// other 19 their real approvals -- each item is processed independently
// and the real per-item result is reported back.
const MAX_BULK_ITEMS = 100;
router.post('/products/bulk-moderate', requireAuth, requireRole('admin'), requirePageAccess('moderation'), require('../auth/middleware').requireFunction(['moderation', 'bulk']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items must be a non-empty array' });
    }
    if (items.length > MAX_BULK_ITEMS) {
      return res.status(400).json({ error: `Cannot process more than ${MAX_BULK_ITEMS} items in a single bulk request` });
    }

    const results = [];
    for (const item of items) {
      const { productId, action, nameEn, descriptionEn, nameAr, descriptionAr, rejectionReasons, rejectionNote } = item || {};
      if (!productId || !['approve', 'reject'].includes(action)) {
        results.push({ productId: productId || null, success: false, error: "productId and a valid action ('approve' or 'reject') are required" });
        continue;
      }
      // A reject says why (migration 118): the same reasons and note go to each product's supplier.
      const rejection = action === 'reject' ? validateRejection(rejectionReasons, rejectionNote) : null;
      if (rejection?.error) {
        results.push({ productId, success: false, error: rejection.error });
        continue;
      }
      if (action === 'approve' && (!nameEn || !nameAr)) {
        results.push({ productId, success: false, error: 'nameEn and nameAr required to approve' });
        continue;
      }
      if (action === 'approve' && (!descriptionEn || !descriptionAr)) {
        results.push({ productId, success: false, error: 'descriptionEn and descriptionAr required to approve' });
        continue;
      }
      // Real, confirmed fix -- same check as the single-item endpoint
      // above: catches the original Chinese submission still sitting
      // untranslated in nameEn/nameAr, rather than a genuine
      // English/Arabic translation.
      if (action === 'approve') {
        const notYet = await require('./moderationMore').missingFor(productId);      // patch-moderation-everything
        if (notYet && notYet.length) { results.push({ productId, success: false, error: require('./moderationMore').missingSentence(notYet), code: 'missing', missing: notYet }); continue; }
        const stillChinese = [];
        if (containsChineseCharacters(nameEn)) stillChinese.push('nameEn');
        if (containsChineseCharacters(descriptionEn)) stillChinese.push('descriptionEn');
        if (containsChineseCharacters(nameAr)) stillChinese.push('nameAr');
        if (containsChineseCharacters(descriptionAr)) stillChinese.push('descriptionAr');
        if (stillChinese.length > 0) {
          results.push({ productId, success: false, error: `${stillChinese.join(', ')} still contains Chinese characters — translate before approving` });
          continue;
        }
        const nameMins = supplierNameMinimums((await db.query('SELECT * FROM product_requirements WHERE id = 1')).rows[0]);      // the name minimums set in All Products (English, Arabic)
        const nameLengthErrors = [];
        const enError = validateNameLength(nameEn, 'nameEn', nameMins.en);
        if (enError) nameLengthErrors.push(enError);
        const arError = validateNameLength(nameAr, 'nameAr', nameMins.ar);
        if (arError) nameLengthErrors.push(arError);
        const descEnError = validateDescriptionLength(descriptionEn, 'descriptionEn');
        if (descEnError) nameLengthErrors.push(descEnError);
        const descArError = validateDescriptionLength(descriptionAr, 'descriptionAr');
        if (descArError) nameLengthErrors.push(descArError);
        if (nameLengthErrors.length > 0) {
          results.push({ productId, success: false, error: nameLengthErrors.join('; ') });
          continue;
        }
      }
      try {
        if (action === 'approve') {      // patch-supplier-signup: on sale only once Leap has approved the supplier
          const { rows: [owner] } = await db.query('SELECT s.name, s.verification_status, s.frozen_at FROM products p JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = $1', [productId]);
          if (owner && owner.verification_status !== 'verified') { results.push({ productId, success: false, error: `Approve the supplier ${owner.name} first (Suppliers page)` }); continue; }
          if (owner && owner.frozen_at) { results.push({ productId, success: false, error: `${owner.name} is frozen: unfreeze the supplier first (Suppliers page)` }); continue; }      // patch-supplier-freeze
        }
        const newStatus = action === 'approve' ? 'active' : 'inactive';
        const { rows } = await db.query(
          `UPDATE products SET
             status = $1,
             name = COALESCE($2, name), description = COALESCE($3, description),
             name_ar = COALESCE($4, name_ar), description_ar = COALESCE($5, description_ar)
           WHERE id = $6 RETURNING id`,
          [
            newStatus,
            action === 'approve' ? nameEn : null, action === 'approve' ? (descriptionEn || null) : null,
            action === 'approve' ? nameAr : null, action === 'approve' ? (descriptionAr || null) : null,
            productId,
          ]
        );
        if (rows.length === 0) {
          results.push({ productId, success: false, error: 'Product not found' });
        } else {
          if (action === 'reject') await saveRejection(db, productId, rejection.reasons, rejection.note);
          else await clearRejection(db, productId);
          await require('../productFlow/service').afterModeration(db, productId, action);      // patch-products-go-live
          results.push({ productId, success: true });
          if (action === 'approve') require('../supplierGaps/bonus').onProductLive(productId);      // patch-supplier-gaps-2
          if (action === 'reject') await notifySupplierOfRejection(productId, rejection.reasons, rejection.note);
        }
      } catch (err) {
        results.push({ productId, success: false, error: 'Internal error processing this item' });
      }
    }

    // Real, single summary entry for the whole batch (new) -- not one
    // per item, which could mean up to MAX_BULK_ITEMS (100) rows for a
    // single real admin action; a summary is what's actually useful to
    // review later, matching the audit module's own "practical subset"
    // scoping philosophy.
    const approvedCount = results.filter((r) => r.success && items.find((i) => i.productId === r.productId)?.action === 'approve').length;
    const rejectedCount = results.filter((r) => r.success && items.find((i) => i.productId === r.productId)?.action === 'reject').length;
    await logAdminAction(req, 'product_bulk_moderated', 'product', null, { approvedCount, rejectedCount, totalItems: items.length });

    res.json({ results });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Real admin product management (all live products) -- confirmed
// with the person through direct design discussion before building:
// a new, separate "All Products" admin page, edit everything except
// price (and its tightly-coupled currency_code, since editing one
// without the other would misrepresent the real price -- that stays
// exclusively the supplier's own to set). Stock quantity confirmed
// included, unlike price.
//
// Genuinely fills a real gap, not just a convenience: confirmed by
// reading the real supplier's own edit endpoint (PATCH /supplier/me/
// products/:id) that a real supplier can only ever touch price/
// stock/lowStockThreshold on their own already-live product --
// nothing else. There was previously no way for anyone to correct a
// real mistake in category, images, fitment, or dimensions once a
// real product went live, short of rejecting it back into
// moderation.
// ============================================================

// GET /catalog/admin/products?search=...&page=...
router.get('/admin/products', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const supplierId = (req.query.supplierId || '').trim();
    const brand = (req.query.brand || '').trim();
    const year = req.query.year ? parseInt(req.query.year, 10) : null;
    const weightMin = req.query.weightMin !== undefined ? parseFloat(req.query.weightMin) : null;
    const weightMax = req.query.weightMax !== undefined ? parseFloat(req.query.weightMax) : null;
    const volumeMin = req.query.volumeMin !== undefined ? parseFloat(req.query.volumeMin) : null;
    const volumeMax = req.query.volumeMax !== undefined ? parseFloat(req.query.volumeMax) : null;
    const groupBy = ['supplier', 'brand', 'year', 'weight', 'volume'].includes(req.query.groupBy) ? req.query.groupBy : null;
    const sortBy = groupBy || (['name', 'supplier', 'brand', 'year', 'weight', 'volume'].includes(req.query.sortBy) ? req.query.sortBy : 'name');
    const sortDir = req.query.sortDir === 'desc' ? 'DESC' : 'ASC';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    // Real, confirmed necessary: a real group split across pages would
    // defeat the whole point of grouping, so a much larger real page
    // size is used whenever groupBy is active.
    const pageSize = groupBy ? 500 : 30;
    const offset = (page - 1) * pageSize;

    // The weight and size of a product: its own complete set, else its part's (migration 104). One SQL definition for display, filters and sorting.
    const ownComplete = '(p.weight_kg IS NOT NULL AND p.length_cm IS NOT NULL AND p.width_cm IS NOT NULL AND p.height_cm IS NOT NULL)';
    const eff = (column) => `(CASE WHEN ${ownComplete} THEN p.${column} ELSE cs.${column} END)`;
    const effVolume = `(${eff('length_cm')} * ${eff('width_cm')} * ${eff('height_cm')})`;

    const baseFrom = `
      FROM products p
      LEFT JOIN category_parts cs ON cs.category_id = p.category AND lower(btrim(cs.name_en)) = lower(btrim(p.part))
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      LEFT JOIN LATERAL (
        SELECT vb.name AS brand_name, pfe.year AS fitment_year
        FROM product_fitment_entries pfe
        JOIN vehicle_generations vg ON vg.id = pfe.generation_id
        JOIN vehicle_models vm ON vm.id = vg.model_id
        JOIN vehicle_brands vb ON vb.id = vm.brand_id
        WHERE pfe.product_id = p.id
        ORDER BY pfe.id ASC
        LIMIT 1
      ) pf ON true
    `;

    const params = [];
    // ?status=hidden: the HIDDEN products (the admin hid or rejected them); ?status=all: every product that is not deleted and not a supplier's draft
    // (live, hidden, waiting for review); otherwise the live ones
    let where = req.query.status === 'hidden' ? `WHERE p.status = 'inactive' AND p.deleted_at IS NULL`
      : req.query.status === 'all' ? `WHERE p.status IN ('active', 'inactive', 'translating') AND p.deleted_at IS NULL`
      : `WHERE p.status = 'active'`;      // ?status=hidden lists the HIDDEN products (the ones the admin hid or rejected), so they can be found again
    if (search) {
      params.push(`%${search}%`);
      where += ` AND (p.name ILIKE $${params.length} OR p.oem_number ILIKE $${params.length} OR s.name ILIKE $${params.length})`;
    }
    if (supplierId) {
      params.push(supplierId);
      where += ` AND p.supplier_id = $${params.length}`;
    }
    if (brand) {
      params.push(brand);
      where += ` AND pf.brand_name = $${params.length}`;
    }
    if (year) {
      params.push(year);
      where += ` AND pf.fitment_year = $${params.length}`;
    }
    if (weightMin != null) { params.push(weightMin); where += ` AND ${eff('weight_kg')} >= $${params.length}`; }
    if (weightMax != null) { params.push(weightMax); where += ` AND ${eff('weight_kg')} <= $${params.length}`; }
    if (volumeMin != null) { params.push(volumeMin); where += ` AND ${effVolume} >= $${params.length}`; }
    if (volumeMax != null) { params.push(volumeMax); where += ` AND ${effVolume} <= $${params.length}`; }

    const orderColumn = {
      name: 'p.name', supplier: 's.name', brand: 'pf.brand_name', year: 'pf.fitment_year',
      weight: eff('weight_kg'), volume: effVolume,
    }[sortBy];

    const { rows: countRows } = await db.query(`SELECT COUNT(*) AS total ${baseFrom} ${where}`, params);
    params.push(pageSize, offset);
    const { rows } = await db.query(
      `SELECT p.id, p.name, p.status, p.category, p.part, p.oem_number, p.price, p.currency_code, p.stock_quantity, p.supplier_id,
              ${eff('weight_kg')} AS weight_kg, ${eff('length_cm')} AS length_cm, ${eff('width_cm')} AS width_cm, ${eff('height_cm')} AS height_cm,
              s.name AS supplier_name, pf.brand_name, pf.fitment_year,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) AS first_image,
              (COALESCE(p.video_url, '') <> '') AS has_video      -- patch-admin-product-video
       ${baseFrom}
       ${where}
       ORDER BY ${orderColumn} ${sortDir} NULLS LAST, p.name ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    // patch-product-cards: what a buyer pays for each product of the page now (before a discount), for the default delivery country --
    // worked out by the same pricing code as the storefront. When it cannot be worked out, the reason (the card shows it).
    const { getDeliverySettings } = require('../deliveryEstimate/settings');
    const buyerCountry = String((await getDeliverySettings()).fallbackCountryIso || 'JO').toUpperCase();
    const buyerPrices = await Promise.all(rows.map(async (r) => {
      const cost = Number(r.price);
      if (!(cost > 0)) return { buyerPrice: null, buyerCurrency: null, buyerPriceProblem: 'no_price' };
      if (!isEngineCurrency(r.currency_code)) return { buyerPrice: cost, buyerCurrency: r.currency_code, buyerPriceProblem: null };
      const num = (v) => (v === null || v === undefined ? null : Number(v));
      try {
        const result = await calculateBuyerPriceUsd({
          supplierCostCny: cost, supplierCurrency: r.currency_code, weightKg: num(r.weight_kg), lengthCm: num(r.length_cm), widthCm: num(r.width_cm), heightCm: num(r.height_cm),
          destinationIsoCode: buyerCountry, supplierId: r.supplier_id,
        });
        return { buyerPrice: Number(Number(result.buyerPriceUsd).toFixed(2)), buyerCurrency: 'USD', buyerPriceProblem: null };
      } catch (err) {
        if (err instanceof MissingShippingDataError) {
          const noSize = [r.weight_kg, r.length_cm, r.width_cm, r.height_cm].some((v) => v === null || v === undefined);
          return { buyerPrice: null, buyerCurrency: null, buyerPriceProblem: noSize ? 'no_size' : 'no_rule' };
        }
        console.warn(`[admin products] buyer price of ${r.id} not worked out: ${err.message}`);
        return { buyerPrice: null, buyerCurrency: null, buyerPriceProblem: 'error' };
      }
    }));
    res.json({
      buyerCountry,
      products: rows.map((r, n) => ({
        ...buyerPrices[n],
        id: r.id, name: r.name, status: r.status, category: r.category, part: r.part, oemNumber: r.oem_number,
        price: Number(r.price), currencyCode: r.currency_code, stockQuantity: r.stock_quantity, supplierName: r.supplier_name,
        weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
        volumeCm3: (r.length_cm != null && r.width_cm != null && r.height_cm != null) ? Number(r.length_cm) * Number(r.width_cm) * Number(r.height_cm) : null,
        brand: r.brand_name, year: r.fitment_year,
        firstImage: r.first_image,
        hasVideo: Boolean(r.has_video),      // patch-admin-product-video
      })),
      total: Number(countRows[0].total),
      page,
      pageSize,
      groupBy,
    });
  } catch (err) {
    next(err);
  }
});

// GET /catalog/admin/products/:id -- full real detail for editing,
// including real fitment and real images, deliberately NOT the
// buyer-facing DTO (no real price conversion/delivery estimate --
// this is an internal editing view, not a storefront one).
router.get('/admin/products/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM products p WHERE p.id = $1 AND p.deleted_at IS NULL', [req.params.id]);      // a deleted product is gone from the admin too
    if (rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    const row = rows[0];
    // weightKg / lengthCm / widthCm / heightCm below are the product's OWN values (null when it uses its part's): the edit form saves them back, so showing
    // the part's here would silently copy them into the product. `effectiveShipping` says what the shipping cost really uses.
    const shipped = await withEffectiveShipping(row);
    const { rows: supRows } = row.supplier_id ? await db.query('SELECT name FROM suppliers WHERE id = $1', [row.supplier_id]) : { rows: [] };   // patch-admin-product-redesign
    const supplierName = supRows[0] ? supRows[0].name : null;

    const { rows: images } = await db.query('SELECT url FROM product_images WHERE product_id = $1 ORDER BY sort_order', [row.id]);
    const { rows: fitmentRows } = await db.query(
      `SELECT pfe.id AS entry_id, pfe.generation_id, pfe.year, pfe.engine_id, pfe.transmission_id,
              vb.name AS brand_name, vm.name AS model_name, vg.name AS generation_name
       FROM product_fitment_entries pfe
       JOIN vehicle_generations vg ON vg.id = pfe.generation_id
       JOIN vehicle_models vm ON vm.id = vg.model_id
       JOIN vehicle_brands vb ON vb.id = vm.brand_id
       WHERE pfe.product_id = $1`,
      [row.id]
    );

    const versionsByEntry = await readVersionsByEntry(db, fitmentRows.map((f) => f.entry_id));      // patch-admin-fitment-versions
    res.json({
      id: row.id,
      name: row.name,
      nameAr: row.name_ar,
      description: row.description,
      descriptionAr: row.description_ar,
      nameZh: row.name_zh || null, descriptionZh: row.description_zh || null,      // patch-admin-product-names: the supplier's original, read only
      fitUnconfirmed: Boolean(row.fit_unconfirmed),      // patch-exact-fit: the file gave no years: "all years: not given"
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
      effectiveShipping: {
        source: shipped.shipping_source,
        weightKg: shipped.weight_kg === null ? null : Number(shipped.weight_kg), lengthCm: shipped.length_cm === null ? null : Number(shipped.length_cm),
        widthCm: shipped.width_cm === null ? null : Number(shipped.width_cm), heightCm: shipped.height_cm === null ? null : Number(shipped.height_cm),
      },
      images: images.map((i) => i.url),
      videoUrl: row.video_url,
      videoMuted: row.video_muted !== false,      // patch-buyer-video-muted
      volumetricDivisor: await getDivisorSettings().then((s) => Number(s.volumetricDivisor) || 5000).catch(() => 5000),      // patch-admin-product-weight: L x W x H / this = the size weight
      status: row.status,                                                    // patch-admin-product-redesign: Live / Hidden / Waiting badge
      supplierName: supplierName,
      fitment: fitmentRows.map((f) => ({
        generationId: f.generation_id, year: f.year, engineId: f.engine_id, transmissionId: f.transmission_id,
        brandName: f.brand_name, modelName: f.model_name,
        label: `${f.brand_name} ${f.model_name} · ${f.year}`,                       // patch-admin-fitment-versions: brand, model, year (no generation)
        versionIds: (versionsByEntry.get(f.entry_id) || []).map((v) => v.id),
        versions: (versionsByEntry.get(f.entry_id) || []).map((v) => ({ id: v.id, name: v.name, engine: v.engine })),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /catalog/admin/products/:id -- everything except price/
// currencyCode, confirmed directly with the person. Every field
// independently optional (a real partial update, matching this
// codebase's own established COALESCE convention) -- images/fitment
// are real, full replacements when provided at all (arrays, not
// simple columns), left untouched when omitted from the request.
// patch-team-functions-2: what each field of an admin product edit needs (Settings -> Team): name / text / category / fit / size = edit; stock = stock; photos / video = photos
const PRODUCT_EDIT_FUNCTIONS = {
  nameEn: 'edit', nameAr: 'edit', descriptionEn: 'edit', descriptionAr: 'edit', category: 'edit', part: 'edit', position: 'edit', oemNumber: 'edit',
  weightKg: 'edit', lengthCm: 'edit', widthCm: 'edit', heightCm: 'edit', fitment: 'edit', attributes: 'edit',
  stockQuantity: 'stock', lowStockThreshold: 'stock', images: 'photos', videoUrl: 'photos', videoMuted: 'photos',
};
router.patch('/admin/products/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunctionsByField('allProducts', PRODUCT_EDIT_FUNCTIONS) /* patch-team-functions-2 */, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const {
      nameEn, nameAr, descriptionEn, descriptionAr, category, part, position, oemNumber,
      stockQuantity, lowStockThreshold, weightKg, lengthCm, widthCm, heightCm,
      images, videoUrl, fitment, attributes, videoMuted,
    } = req.body || {};
    // patch-admin-product-video: videoUrl "" or null = remove the video; otherwise one uploaded here
    if (videoUrl !== undefined && videoUrl !== null && videoUrl !== '' && (typeof videoUrl !== 'string' || videoUrl.length > 500 || !(/^\/uploads\/[A-Za-z0-9._-]+$/.test(videoUrl) || /^https:\/\/\S+$/.test(videoUrl)))) {
      return res.status(400).json({ error: 'videoUrl must be a video uploaded here' });
    }

    if (position !== undefined && position !== null && !ALLOWED_POSITIONS.includes(position)) {
      return res.status(400).json({ error: `position must be one of: ${ALLOWED_POSITIONS.join(', ')}` });
    }
    const nameMins = supplierNameMinimums((await db.query('SELECT * FROM product_requirements WHERE id = 1')).rows[0]);      // the name minimums set in All Products (English, Arabic)
    if (nameEn !== undefined) {
      const nameEnError = validateNameLength(nameEn, 'nameEn', nameMins.en);
      if (nameEnError) return res.status(400).json({ error: nameEnError });
    }
    if (nameAr !== undefined) {
      const nameArError = validateNameLength(nameAr, 'nameAr', nameMins.ar);
      if (nameArError) return res.status(400).json({ error: nameArError });
    }
    if (descriptionEn !== undefined) {
      const descriptionEnError = validateDescriptionLength(descriptionEn, 'descriptionEn');
      if (descriptionEnError) return res.status(400).json({ error: descriptionEnError });
    }
    if (descriptionAr !== undefined) {
      const descriptionArError = validateDescriptionLength(descriptionAr, 'descriptionAr');
      if (descriptionArError) return res.status(400).json({ error: descriptionArError });
    }
    // Real, confirmed fix found via self-audit: unlike the real
    // supplier submission endpoint (which validates these are
    // positive), this admin edit endpoint had no such check at all --
    // a real typo (e.g. a negative weight) would silently corrupt
    // this real product's own delivery-estimate calculations.
    for (const [field, value] of [['weightKg', weightKg], ['lengthCm', lengthCm], ['widthCm', widthCm], ['heightCm', heightCm]]) {
      if (value !== undefined && value !== null && value <= 0) {
        return res.status(400).json({ error: `${field} must be a positive number` });
      }
    }
    for (const [field, value] of [['stockQuantity', stockQuantity], ['lowStockThreshold', lowStockThreshold]]) {
      if (value !== undefined && value !== null && value < 0) {
        return res.status(400).json({ error: `${field} cannot be negative` });
      }
    }
    if (images !== undefined) {
      // patch-admin-photo-minimum: the same minimum suppliers follow (All Products > Requirements: "Photos required"), not a fixed 3
      const { rows: [rules] } = await db.query('SELECT min_photos, photos_required FROM product_requirements WHERE id = 1');
      const minPhotos = rules && rules.photos_required ? Math.max(1, Number(rules.min_photos) || 1) : 1;
      if (images.length < minPhotos) {
        return res.status(400).json({ error: `At least ${minPhotos} photo${minPhotos === 1 ? '' : 's'} required` });
      }
      // patch-admin-photo-limit: the same most a supplier may add (4, or the "Photos required" number when higher). A product that already has more (from
      // before this limit) can still be saved, but not given more.
      if (!Array.isArray(images) || images.some((u) => typeof u !== 'string' || !u.trim())) return res.status(400).json({ error: 'images must be a list of photo links' });
      const maxPhotos = Math.max(4, Number(rules && rules.min_photos) || 0);
      if (images.length > maxPhotos) {
        const { rows: [had] } = await db.query('SELECT COUNT(*)::int AS n FROM product_images WHERE product_id = $1', [req.params.id]);
        if (images.length > Math.max(maxPhotos, had ? had.n : 0)) return res.status(400).json({ error: `At most ${maxPhotos} photos per product` });
      }
    }
    if (fitment !== undefined && fitment.length === 0) {
      return res.status(400).json({ error: 'At least one vehicle fitment entry is required -- an empty list would make this product unsearchable' });
    }
    // Real, confirmed fix found via self-audit: unlike the real
    // supplier submission endpoint (which validates every one of
    // these), this admin edit endpoint's fitment replacement had zero
    // validation at all -- it would either silently save a real
    // mismatched year/engine/transmission, or throw a raw, unhandled
    // database error if a real generationId didn't exist. Loops over
    // every real entry, since this endpoint (unlike the supplier's
    // own single-entry submission) supports multiple fitment entries
    // per product.
    if (fitment !== undefined) {
      for (const f of fitment) {
        if (!f.generationId || !f.year) {
          return res.status(400).json({ error: 'Each fitment entry needs a generationId and a year' });
        }
        const genCheck = await client.query('SELECT * FROM vehicle_generations WHERE id = $1', [f.generationId]);
        if (genCheck.rows.length === 0) {
          return res.status(400).json({ error: `Unknown fitment generationId: ${f.generationId}` });
        }
        const generation = genCheck.rows[0];
        const maxYear = generation.year_end || new Date().getFullYear() + 1;
        if (f.year < generation.year_start || f.year > maxYear) {
          return res.status(400).json({ error: `Fitment year ${f.year} is outside this generation's range (${generation.year_start}–${generation.year_end || 'present'})` });
        }
        if (f.engineId) {
          const engCheck = await client.query('SELECT id FROM vehicle_engines WHERE id = $1 AND generation_id = $2', [f.engineId, f.generationId]);
          if (engCheck.rows.length === 0) {
            return res.status(400).json({ error: 'A fitment engineId does not belong to its given generation' });
          }
        }
        if (f.transmissionId) {
          const transCheck = await client.query('SELECT id FROM vehicle_transmissions WHERE id = $1 AND generation_id = $2', [f.transmissionId, f.generationId]);
          if (transCheck.rows.length === 0) {
            return res.status(400).json({ error: 'A fitment transmissionId does not belong to its given generation' });
          }
        }
      }
    }
    // Real, confirmed fix found via self-audit: category/part were
    // never validated at all here, unlike the real supplier
    // submission endpoint, which validates both. Only checks whatever
    // is actually being changed -- a partial update, matching this
    // endpoint's own established COALESCE convention.
    if (category !== undefined) {
      const categoryCheck = await client.query('SELECT id FROM product_categories WHERE id = $1', [category]);
      if (categoryCheck.rows.length === 0) {
        return res.status(400).json({ error: 'Unknown category' });
      }
    }
    if (part !== undefined) {
      // Real, correctly resolved: the EFFECTIVE category is whichever
      // one this real product will actually have after this update --
      // the newly-provided one if category is also being changed in
      // this same real request, otherwise the product's own existing
      // real category.
      let effectiveCategory = category;
      if (effectiveCategory === undefined) {
        const { rows: existingRows } = await client.query('SELECT category FROM products WHERE id = $1', [req.params.id]);
        if (existingRows.length === 0) return res.status(404).json({ error: 'Product not found' });
        effectiveCategory = existingRows[0].category;
      }
      const partCheck = await client.query('SELECT id FROM category_parts WHERE category_id = $1 AND name_en = $2', [effectiveCategory, part]);
      if (partCheck.rows.length === 0) {
        return res.status(400).json({ error: 'part must belong to the selected category' });
      }
    }

    const derivedPosition = position ?? null;      // attributes are no longer used

    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE products SET
         name = COALESCE($1, name), name_ar = COALESCE($2, name_ar),
         description = COALESCE($3, description), description_ar = COALESCE($4, description_ar),
         category = COALESCE($5, category), part = COALESCE($6, part), position = COALESCE($7, position),
         oem_number = COALESCE($8, oem_number),
         stock_quantity = COALESCE($9, stock_quantity), low_stock_threshold = COALESCE($10, low_stock_threshold),
         weight_kg = COALESCE($11, weight_kg), length_cm = COALESCE($12, length_cm),
         width_cm = COALESCE($13, width_cm), height_cm = COALESCE($14, height_cm),
         video_url = COALESCE($15, video_url)
       WHERE id = $16
       RETURNING id`,
      [
        nameEn ?? null, nameAr ?? null, descriptionEn ?? null, descriptionAr ?? null,
        category ?? null, part ?? null, derivedPosition, oemNumber ?? null,
        stockQuantity ?? null, lowStockThreshold ?? null,
        weightKg ?? null, lengthCm ?? null, widthCm ?? null, heightCm ?? null,
        videoUrl || null,
        req.params.id,
      ]
    );
    if (rows.length > 0 && (videoUrl === '' || videoUrl === null)) await client.query('UPDATE products SET video_url = NULL WHERE id = $1', [req.params.id]);
    // patch-size-clear-saves: all four sizes sent empty (null) = this product has no size of its own any more, it uses its part class's size.
    // The COALESCE above keeps the old value for an empty field (meant for a field that was not sent), so "Empty all four" never reached the database.
    const sentEmpty = (k) => Object.prototype.hasOwnProperty.call(req.body || {}, k) && req.body[k] === null;
    if (rows.length > 0 && ['weightKg', 'lengthCm', 'widthCm', 'heightCm'].every(sentEmpty)) {
      await client.query('UPDATE products SET weight_kg = NULL, length_cm = NULL, width_cm = NULL, height_cm = NULL WHERE id = $1', [req.params.id]);
    }
    if (rows.length > 0 && typeof videoMuted === 'boolean') await client.query('UPDATE products SET video_muted = $1 WHERE id = $2', [videoMuted, req.params.id]);      // patch-buyer-video-muted      // patch-admin-product-video
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Product not found' });
    }

    if (images !== undefined) {
      await client.query('DELETE FROM product_images WHERE product_id = $1', [req.params.id]);
      for (let i = 0; i < images.length; i++) {
        await client.query('INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)', [req.params.id, images[i], i]);
      }
    }
    if (fitment !== undefined) {
      // Re-saving the list must not lose a car's narrowing to some versions: it is kept for the same car, or replaced when the edit says (fitment[].versionIds).
      const replaced = await replaceProductFitment(client, req.params.id, fitment);
      if (replaced.error) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: replaced.error });
      }
    }
    // patch-exact-fit: the admin confirmed the years of a part whose file gave none ("Years are right"); an edited car list clears it by itself (replaceProductFitment)
    if (req.body && req.body.fitConfirmed === true) await client.query('UPDATE products SET fit_unconfirmed = false WHERE id = $1', [req.params.id]);

    await client.query('COMMIT');
    await logAdminAction(req, 'product_edited', 'product', req.params.id, {});
    res.json({ id: req.params.id });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ============================================================
// Real, admin-managed category + part reference lists (migration 015).
// Confirmed requirement: a supplier picks a real Part from a real list
// scoped to the Category they selected, rather than typing free text.
// Same structural idea as the Vehicle Data fitment cascade, two levels
// instead of four. Public GET endpoints are used by both the supplier
// portal (populating its Category/Part dropdowns) and the mobile app
// (the home screen's category grid, no longer hardcoded).
// ============================================================

// The weight and package size of a PART (the sub-category; migration 104): four numbers, each above zero, always together. Returns { error } or { values: { weightKg, lengthCm, widthCm, heightCm } }.
// (The ceilings are only what the database columns can hold, so a typo is a clear 400 and not a database error.)
const SHIPPING_FIELDS = [['weightKg', 'weight_kg', 99999], ['lengthCm', 'length_cm', 999999], ['widthCm', 'width_cm', 999999], ['heightCm', 'height_cm', 999999]];
function parseShipping(body) {
  const values = {};
  for (const [field, , max] of SHIPPING_FIELDS) {
    const raw = body[field];
    if (raw === undefined || raw === null || raw === '') return { error: `${field} is required` };
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return { error: `${field} must be a number above zero` };
    if (n > max) return { error: `${field} must be at most ${max}` };
    values[field] = n;
  }
  return { values };
}

function toCategoryDto(row) {
  return { id: row.id, nameEn: row.name_en, nameAr: row.name_ar, nameZh: row.name_zh || null, nameTr: row.name_tr || null, photoUrl: row.photo_url, sortOrder: row.sort_order, commissionPercent: Number(row.commission_percent) };
}

function toPartDto(row) {
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  return { id: row.id, categoryId: row.category_id, nameEn: row.name_en, nameAr: row.name_ar, nameZh: row.name_zh || null, nameTr: row.name_tr || null, sortOrder: row.sort_order, photoUrl: row.photo_url,
    // The admin-set weight and package size the shipping cost uses for every product with this part (null until set; migration 104). All four or none.
    weightKg: num(row.weight_kg), lengthCm: num(row.length_cm), widthCm: num(row.width_cm), heightCm: num(row.height_cm),
  };
}

/**
 * Real trending searches -- genuinely aggregated from real_log's own
 * real, logged queries over the last real 7 days, not fabricated
 * example terms. Requires a real minimum of 3 occurrences to appear
 * at all -- a real one-off, unusual query (a typo, a very specific
 * part number only one real person searched) shouldn't surface as if
 * it were a genuine platform-wide trend just because it's the only
 * thing in a quiet time window.
 *
 * Real, deliberate case-insensitive grouping (LOWER(query)) -- "brake
 * pads" and "Brake Pads" are the real same search intent, and should
 * count together, not split into two separate, smaller real counts
 * that each individually miss the real threshold.
 */
// GET /catalog/search-autocomplete?prefix=X (#28) -- real
// autocomplete suggestions as a buyer types, using real, previously-
// searched terms from search_log (the same real table
// trending-searches above already aggregates from). Never suggests a
// fabricated term nobody has actually searched for.
router.get('/search-autocomplete', async (req, res, next) => {
  try {
    const prefix = (req.query.prefix || '').trim();
    if (prefix.length < 2) return res.json([]); // too short to be a genuinely useful real suggestion
    const { rows } = await db.query(
      `SELECT LOWER(query) AS query, COUNT(*) AS count
       FROM search_log
       WHERE LOWER(query) LIKE LOWER($1) AND created_at > now() - interval '30 days'
       GROUP BY LOWER(query)
       ORDER BY count DESC
       LIMIT 6`,
      [`${prefix}%`]
    );
    res.json(rows.map((r) => r.query));
  } catch (err) {
    next(err);
  }
});

router.get('/trending-searches', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT LOWER(query) AS query, COUNT(*) AS count
       FROM search_log
       WHERE created_at > now() - interval '7 days'
       GROUP BY LOWER(query)
       HAVING COUNT(*) >= 3
       ORDER BY count DESC
       LIMIT 8`
    );
    res.json(rows.map((r) => r.query));
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM product_categories ORDER BY sort_order ASC');
    // patch-categories-redesign: + partCount and productCount (the admin's cards)
    const { rows: counts } = await db.query(`SELECT c.id, (SELECT COUNT(*)::int FROM category_parts p WHERE p.category_id = c.id) AS part_count,
      (SELECT COUNT(*)::int FROM products pr WHERE pr.category = c.id AND pr.deleted_at IS NULL) AS product_count FROM product_categories c`);
    const countOf = new Map(counts.map((r) => [r.id, r]));
    res.json((await withFallbackSections(rows)).map(toCategoryDto).map((c) => (countOf.has(c.id) ? { ...c, partCount: countOf.get(c.id).part_count, productCount: countOf.get(c.id).product_count } : c)));      // (unchanged unless the admin turned the photo fallback on)
  } catch (err) {
    next(err);
  }
});

// Real, confirmed with the person: a single, admin-configurable set
// of product-submission requirements (photo count, whether photos/
// video are mandatory at all, max real video duration) -- rather than
// hardcoded constants only a code change could adjust. GET is public,
// matching /categories's own real pattern directly above (non-
// sensitive config info both the real supplier portal and the real
// admin portal need to read); PATCH is admin-only, gated the same way
// as the rest of the "All Products" admin page, since that's
// confirmed where this settings container lives.
function toProductRequirementsDto(row) {
  return {
    minPhotos: row.min_photos,
    photosRequired: row.photos_required,
    maxPhotos: Math.max(4, Number(row.min_photos) || 0),      // patch-photos-up-to-4: a supplier can add up to this many
    videoRequired: row.video_required,
    maxVideoDurationSeconds: row.max_video_duration_seconds,
    // the minimum product name length by language (migration 117; all characters count)
    nameMinEn: row.name_min_en ?? 15,
    nameMinZh: row.name_min_zh ?? 5,
    nameMinAr: row.name_min_ar ?? 15,
  };
}

router.get('/product-requirements', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM product_requirements WHERE id = 1');
    res.json(toProductRequirementsDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/product-requirements', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'requirements']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { minPhotos, photosRequired, videoRequired, maxVideoDurationSeconds, nameMinEn, nameMinZh, nameMinAr } = req.body || {};
    for (const [field, value] of [['nameMinEn', nameMinEn], ['nameMinZh', nameMinZh], ['nameMinAr', nameMinAr]]) {
      if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > 100)) {
        return res.status(400).json({ error: `${field} must be a whole number from 1 to 100` });
      }
    }
    if (minPhotos !== undefined && (!Number.isInteger(minPhotos) || minPhotos < 1)) {
      return res.status(400).json({ error: 'minPhotos must be a whole number of at least 1' });
    }
    if (maxVideoDurationSeconds !== undefined && (!Number.isInteger(maxVideoDurationSeconds) || maxVideoDurationSeconds < 1)) {
      return res.status(400).json({ error: 'maxVideoDurationSeconds must be a whole number of at least 1' });
    }
    const { rows } = await db.query(
      `UPDATE product_requirements SET
         min_photos = COALESCE($1, min_photos),
         photos_required = COALESCE($2, photos_required),
         video_required = COALESCE($3, video_required),
         max_video_duration_seconds = COALESCE($4, max_video_duration_seconds),
         name_min_en = COALESCE($5, name_min_en),
         name_min_zh = COALESCE($6, name_min_zh),
         name_min_ar = COALESCE($7, name_min_ar),
         updated_at = now()
       WHERE id = 1
       RETURNING *`,
      [minPhotos ?? null, photosRequired ?? null, videoRequired ?? null, maxVideoDurationSeconds ?? null, nameMinEn ?? null, nameMinZh ?? null, nameMinAr ?? null]
    );
    res.json(toProductRequirementsDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

// Confirmed with the person through several full rounds of design
// (formula structure, wildcard rules, overlap semantics) before
// building: the admin-controlled bulk discount-rules engine
// (migration 074). A rule requires a real vehicle brand at minimum,
// optionally narrowed by a specific model within that brand,
// optionally narrowed further by a real year range.
function toDiscountRuleDto(row) {
  return {
    id: row.id,
    brandId: row.brand_id,
    brandName: row.brand_name,
    modelId: row.model_id,
    modelName: row.model_name,
    yearFrom: row.year_from,
    yearTo: row.year_to,
    discountPercentage: Number(row.discount_percentage),
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : null,
    endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
    countdown: row.countdown || 'last3',
    status: discountRuleStatus(row),
  };
}

// 'scheduled' before its start, 'ended' after its end, otherwise 'active'.
function discountRuleStatus(row, now = Date.now()) {
  if (row.starts_at && new Date(row.starts_at).getTime() > now) return 'scheduled';
  if (row.ends_at && new Date(row.ends_at).getTime() <= now) return 'ended';
  return 'active';
}

const DISCOUNT_RULE_SELECT = `
  SELECT dr.*, vb.name AS brand_name, vm.name AS model_name
  FROM discount_rules dr
  JOIN vehicle_brands vb ON vb.id = dr.brand_id
  LEFT JOIN vehicle_models vm ON vm.id = dr.model_id
`;

// Confirmed with the person, seeded from their own real spreadsheet
// (migration 078): every real attribute definition and its own real
// allowed values, grouped for easy dropdown population -- every
// portal reads this same real list rather than each hardcoding its
// own copy.
router.get('/attribute-definitions', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT ad.name, adv.value
       FROM attribute_definitions ad
       LEFT JOIN attribute_definition_values adv ON adv.attribute_name = ad.name
       ORDER BY ad.name ASC, adv.value ASC`
    );
    const grouped = {};
    for (const row of rows) {
      (grouped[row.name] ||= []).push(row.value);
    }
    res.json(Object.entries(grouped).map(([name, values]) => ({ name, values })));
  } catch (err) {
    next(err);
  }
});

router.get('/discount-rules', async (req, res, next) => {
  try {
    const { rows } = await db.query(`${DISCOUNT_RULE_SELECT} ORDER BY vb.name ASC, vm.name ASC NULLS FIRST`);
    res.json(rows.map(toDiscountRuleDto));
  } catch (err) {
    next(err);
  }
});

// Confirmed explicitly with the person, after walking through the
// real practical implications: genuinely strict, structural overlap
// blocking -- rejects if there's ANY theoretical real vehicle
// (brand/model/year combination) that could satisfy both this rule
// and an existing one, not just a check against real products that
// currently exist. Two rules structurally overlap only when all
// three real dimensions (brand, model, year range) are pairwise
// compatible -- since brand is always required and non-null here,
// a differing real brand alone already rules out any real overlap.
// Two rules for the same cars only clash when their time windows meet too (migration 133): a new Toyota offer can follow one that has ended.
async function findOverlappingRule(brandId, modelId, yearFrom, yearTo, excludeId, startsAt = null, endsAt = null) {
  const { rows } = await db.query(
    `SELECT id FROM discount_rules
     WHERE brand_id = $1
       AND (model_id IS NULL OR $2::text IS NULL OR model_id = $2)
       AND (year_from IS NULL OR $4::int IS NULL OR year_from <= $4)
       AND ($3::int IS NULL OR year_to IS NULL OR $3 <= year_to)
       AND ($5::int IS NULL OR id != $5)
       AND (starts_at IS NULL OR $7::timestamptz IS NULL OR starts_at < $7)
       AND ($6::timestamptz IS NULL OR ends_at IS NULL OR $6 < ends_at)`,
    [brandId, modelId ?? null, yearFrom ?? null, yearTo ?? null, excludeId ?? null, startsAt, endsAt]
  );
  return rows.length > 0 ? rows[0].id : null;
}

function validateDiscountRuleInput(body) {
  const { brandId, modelId, yearFrom, yearTo, discountPercentage, startsAt, endsAt, countdown } = body || {};
  const when = (v) => (v === undefined || v === null || v === '' ? null : new Date(v));
  const start = when(startsAt); const end = when(endsAt);
  if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) return { error: 'startsAt and endsAt must be dates' };
  if (start && end && start.getTime() >= end.getTime()) return { error: 'The end must be after the start' };
  const countdownChoice = countdown === undefined || countdown === null || countdown === '' ? 'last3' : countdown;
  if (!['last3', 'always', 'never'].includes(countdownChoice)) return { error: "countdown must be 'last3', 'always' or 'never'" };
  const window = { startsAt: start ? start.toISOString() : null, endsAt: end ? end.toISOString() : null, countdown: countdownChoice };
  if (!brandId) return { error: 'brandId is required -- every real rule needs at least a vehicle brand' };
  if (discountPercentage === undefined || discountPercentage === null || Number(discountPercentage) <= 0 || Number(discountPercentage) >= 100) {
    return { error: 'discountPercentage must be a number greater than 0 and less than 100' };
  }
  if (yearFrom !== undefined && yearFrom !== null && yearTo !== undefined && yearTo !== null && Number(yearFrom) > Number(yearTo)) {
    return { error: 'yearFrom must not be greater than yearTo' };
  }
  return { brandId, modelId: modelId ?? null, yearFrom: yearFrom ?? null, yearTo: yearTo ?? null, discountPercentage: Number(discountPercentage), ...window };
}

router.post('/admin/discount-rules', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const validated = validateDiscountRuleInput(req.body);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const { brandId, modelId, yearFrom, yearTo, discountPercentage, startsAt, endsAt, countdown } = validated;

    if (modelId) {
      const { rows: modelCheck } = await db.query('SELECT brand_id FROM vehicle_models WHERE id = $1', [modelId]);
      if (modelCheck.length === 0) return res.status(400).json({ error: 'modelId not found' });
      if (modelCheck[0].brand_id !== brandId) return res.status(400).json({ error: 'modelId does not belong to brandId' });
    }

    const overlapId = await findOverlappingRule(brandId, modelId, yearFrom, yearTo, null, startsAt, endsAt);
    if (overlapId) {
      return res.status(400).json({ error: `This rule overlaps with existing rule #${overlapId} -- a vehicle could match both at the same time. Adjust the brand, model, year range or dates so they don't conflict.` });
    }

    const { rows } = await db.query(
      `INSERT INTO discount_rules (brand_id, model_id, year_from, year_to, discount_percentage, starts_at, ends_at, countdown)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [brandId, modelId, yearFrom, yearTo, discountPercentage, startsAt, endsAt, countdown]
    );
    const { rows: full } = await db.query(`${DISCOUNT_RULE_SELECT} WHERE dr.id = $1`, [rows[0].id]);
    res.status(201).json(toDiscountRuleDto(full[0]));
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/discount-rules/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const validated = validateDiscountRuleInput(req.body);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const { brandId, modelId, yearFrom, yearTo, discountPercentage, startsAt, endsAt, countdown } = validated;

    if (modelId) {
      const { rows: modelCheck } = await db.query('SELECT brand_id FROM vehicle_models WHERE id = $1', [modelId]);
      if (modelCheck.length === 0) return res.status(400).json({ error: 'modelId not found' });
      if (modelCheck[0].brand_id !== brandId) return res.status(400).json({ error: 'modelId does not belong to brandId' });
    }

    const overlapId = await findOverlappingRule(brandId, modelId, yearFrom, yearTo, Number(req.params.id), startsAt, endsAt);
    if (overlapId) {
      return res.status(400).json({ error: `This rule overlaps with existing rule #${overlapId} -- a vehicle could match both. Adjust the brand, model, or year range so they don't conflict.` });
    }

    const { rows } = await db.query(
      `UPDATE discount_rules SET
         brand_id = $1, model_id = $2, year_from = $3, year_to = $4, discount_percentage = $5, starts_at = $7, ends_at = $8, countdown = $9, updated_at = now()
       WHERE id = $6 RETURNING id`,
      [brandId, modelId, yearFrom, yearTo, discountPercentage, req.params.id, startsAt, endsAt, countdown]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Discount rule not found' });
    const { rows: full } = await db.query(`${DISCOUNT_RULE_SELECT} WHERE dr.id = $1`, [rows[0].id]);
    res.json(toDiscountRuleDto(full[0]));
  } catch (err) {
    next(err);
  }
});

router.delete('/admin/discount-rules/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM discount_rules WHERE id = $1 RETURNING id', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Discount rule not found' });
    res.json({ id: rows[0].id, deleted: true });
  } catch (err) {
    next(err);
  }
});

// Real, admin-editable commission rate per category (migration 024) —
// makes the Settings page's "Commission rules" card genuinely
// functional and genuinely used in the real payouts calculation,
// replacing what was previously a hardcoded, fake display-only number.
router.patch('/categories/:id/commission', requireAuth, requireRole('admin'), requirePageAccess('payouts'), require('../auth/middleware').requireFunction(['payouts', 'commission']) /* patch-team-functions */, async (req, res, next) => {
  try {
    const { commissionPercent } = req.body || {};
    const value = Number(commissionPercent);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      return res.status(400).json({ error: 'commissionPercent must be a real number between 0 and 100' });
    }
    const { rows } = await db.query(
      'UPDATE product_categories SET commission_percent = $1 WHERE id = $2 RETURNING *',
      [value, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Category not found' });
    await logAdminAction(req, 'category_commission_changed', 'category', req.params.id, { commissionPercent: value });
    res.json(toCategoryDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.post('/categories', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { id, nameEn, nameAr, photoUrl, sortOrder } = req.body || {};
    if (!id || !nameEn) return res.status(400).json({ error: 'id and nameEn are required' });
    // nameAr and photoUrl are now BOTH required (new) -- an explicit
    // real requirement; nameAr was optional before this. DB columns
    // stay nullable so this doesn't retroactively break categories
    // created before this requirement existed.
    if (!nameAr || !nameAr.trim()) return res.status(400).json({ error: 'nameAr is required' });
    if (!photoUrl || !photoUrl.trim()) return res.status(400).json({ error: 'photoUrl is required' });
    await db.query(
      'INSERT INTO product_categories (id, name_en, name_ar, photo_url, sort_order) VALUES ($1, $2, $3, $4, $5)',
      [id, nameEn, nameAr.trim(), photoUrl.trim(), sortOrder ?? 0]
    );
    const { rows } = await db.query('SELECT * FROM product_categories WHERE id = $1', [id]);
    await logAdminAction(req, 'category_created', 'category', id, { nameEn });
    res.status(201).json(toCategoryDto(rows[0]));
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: `A category with id "${req.body?.id}" already exists` });
    next(err);
  }
});

// Real, new (previously only settable at creation) -- lets an admin
// replace a category's real photo at any time, without deleting and
// recreating the whole category just to swap one image.
// Real, new -- lets an admin edit an existing category's name fields
// at any time (id stays immutable; photo stays on its own separate
// endpoint above). Previously only the photo could be changed after
// creation.
router.patch('/categories/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { nameEn, nameAr } = req.body || {};
    if (!nameEn || !nameEn.trim()) return res.status(400).json({ error: 'nameEn is required' });
    if (!nameAr || !nameAr.trim()) return res.status(400).json({ error: 'nameAr is required' });
    const { rows } = await db.query('UPDATE product_categories SET name_en = $1, name_ar = $2 WHERE id = $3 RETURNING *', [nameEn.trim(), nameAr.trim(), req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Category not found' });
    await logAdminAction(req, 'category_updated', 'category', req.params.id, { nameEn: nameEn.trim() });
    res.json(toCategoryDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.patch('/categories/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { photoUrl } = req.body || {};
    if (!photoUrl || !photoUrl.trim()) return res.status(400).json({ error: 'photoUrl is required' });
    const { rows } = await db.query('UPDATE product_categories SET photo_url = $1 WHERE id = $2 RETURNING *', [photoUrl.trim(), req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Category not found' });
    await logAdminAction(req, 'category_photo_changed', 'category', req.params.id, {});
    res.json(toCategoryDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

// Real, new -- categories reorder globally (no scope, no real parent
// to scope by), same real pattern already proven for pricing fee
// components.
router.post('/categories/:id/move', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { direction } = req.body || {};
    const { current, neighbor } = await moveItem({ table: 'product_categories', id: req.params.id, direction, orderColumn: 'sort_order', notFoundMessage: 'Category not found' });
    await logAdminAction(req, 'category_reordered', 'category', current.id, { direction, swappedWith: neighbor.name_en });
    const { rows } = await db.query('SELECT * FROM product_categories ORDER BY sort_order ASC');
    res.json(rows.map(toCategoryDto));
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    next(err);
  }
});

// Deleting a category real-protects against orphaning real products —
// same "you cannot delete what's actually referenced" pattern as
// Vehicle Data and Hubs, not silently allowed and not a raw DB error.
router.delete('/categories/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { rows: productsUsingIt } = await db.query('SELECT id FROM products WHERE category = $1 AND deleted_at IS NULL LIMIT 1', [req.params.id]);      // a product marked deleted no longer uses it
    if (productsUsingIt.length > 0) {
      return res.status(409).json({ error: 'Cannot delete this category — real products still reference it', inUse: true });
    }
    // Real bug found via testing: category_parts.category_id has a FK
    // to product_categories with no CASCADE — deleting a category that
    // still has parts attached (even ones no product actually uses)
    // would otherwise throw a raw, uncaught DB constraint error (a
    // real 500, not a real 409) instead of a clear, specific message.
    // An admin should remove/reassign a category's parts first, which
    // keeps the operation intentional rather than silently orphaning
    // reference data.
    const { rows: partsUsingIt } = await db.query('SELECT id FROM category_parts WHERE category_id = $1 LIMIT 1', [req.params.id]);
    if (partsUsingIt.length > 0) {
      return res.status(409).json({ error: 'Cannot delete this category — it still has parts. Delete those first.', inUse: true });      // the screen offers to delete them together
    }
    const { rows: categoryRow } = await db.query('SELECT name_en FROM product_categories WHERE id = $1', [req.params.id]);
    const { rowCount } = await db.query('DELETE FROM product_categories WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Category not found' });
    await logAdminAction(req, 'category_deleted', 'category', req.params.id, { nameEn: categoryRow[0]?.name_en });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// patch-turkish-part-names: Categories > Turkish names. GET the list; PATCH { kind: 'category'|'part', id, nameTr? , checked? }; POST .../fill (Google Translate)
router.get('/admin/turkish-names', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {
  try { res.json(await require('../catalogTurkish/names').listNames()); } catch (err) { next(err); }
});
router.patch('/admin/turkish-names', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {
  const names = require('../catalogTurkish/names');
  try {
    const { kind, id, nameTr, checked } = req.body || {};
    const out = await names.setName(kind, String(id || ''), nameTr, checked);
    await logAdminAction(req, 'turkish_name_set', kind, String(id), { nameTr: out.nameTr, checked: !out.trAuto });
    res.json(out);
  } catch (err) {
    if (err instanceof names.NamesError) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});
router.post('/admin/turkish-names/fill', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {
  const names = require('../catalogTurkish/names');
  try {
    const out = await names.fillEmpty();
    await logAdminAction(req, 'turkish_names_filled', 'catalog', 'turkish-names', out);
    res.json(out);
  } catch (err) {
    if (err instanceof names.NamesError) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// patch-category-visibility: can a buyer see this product's price? (the same pricing as the buyer lists; no weight/size or no shipping rule -> no)
async function canPriceForBuyers(row) {
  try { await attachBuyerPrice(toBuyerProductDto(row, 'en'), row); return true; } catch (err) { if (err instanceof MissingShippingDataError) return false; throw err; }
}
// GET /catalog/categories/:id/visibility -> { parts: { [partId]: { total, onSale, review, draft, rejected, frozen, inactive, unpriced, spelling } }, noPart: [...] }
router.get('/categories/:id/visibility', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {
  try { res.json(await require('./visibility').categoryVisibility(req.params.id, canPriceForBuyers)); } catch (err) { next(err); }
});
// GET /catalog/visibility/unpriced -> { hidden, parts: [{ categoryId, category, part, count }] }: approved products buyers can't see (Overview)
router.get('/visibility/unpriced', requireAuth, requireRole('admin'), require('../auth/middleware').requireAnyPageAccess('overview', 'categories'), async (req, res, next) => {      // patch-admin-launch-ready
  try { res.json(await require('./visibility').unpricedSummary(canPriceForBuyers, { fresh: req.query.fresh === '1' })); } catch (err) { next(err); }
});
// POST /catalog/categories/:id/parts/:partId/fix-spelling -> { fixed }: this part's products written with other capitals or spaces get its exact name
router.post('/categories/:id/parts/:partId/fix-spelling', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const fixed = await require('./visibility').fixSpelling(req.params.id, req.params.partId);
    if (fixed === null) return res.status(404).json({ error: 'Part not found' });
    await logAdminAction(req, 'part_spelling_fixed', 'category_part', req.params.partId, { fixed });
    res.json({ fixed });
  } catch (err) { next(err); }
});

router.get('/categories/:id/parts', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM category_parts WHERE category_id = $1 ORDER BY sort_order ASC', [req.params.id]);
    // patch-categories-redesign: + productCount (the admin's cards)
    const { rows: counts } = await db.query(`SELECT p.id, (SELECT COUNT(*)::int FROM products pr WHERE pr.category = p.category_id AND lower(btrim(pr.part)) = lower(btrim(p.name_en)) AND pr.deleted_at IS NULL) AS product_count
      FROM category_parts p WHERE p.category_id = $1`, [req.params.id]);
    const countOf = new Map(counts.map((r) => [String(r.id), r.product_count]));
    res.json((await withFallbackParts(rows, req.params.id)).map(toPartDto).map((p) => (countOf.has(String(p.id)) ? { ...p, productCount: countOf.get(String(p.id)) } : p)));      // (unchanged unless the admin turned the photo fallback on)
  } catch (err) {
    next(err);
  }
});

router.post('/categories/:id/parts', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { nameEn, nameAr, sortOrder, photoUrl } = req.body || {};
    if (!nameEn) return res.status(400).json({ error: 'nameEn is required' });
    if (!nameAr || !nameAr.trim()) return res.status(400).json({ error: 'nameAr is required' });
    // The weight and package size are required: the shipping cost of every product with this part uses them (migration 104).
    const shipping = parseShipping(req.body || {});
    if (shipping.error) return res.status(400).json({ error: shipping.error });
    const categoryCheck = await db.query('SELECT id FROM product_categories WHERE id = $1', [req.params.id]);
    if (categoryCheck.rows.length === 0) return res.status(404).json({ error: 'Category not found' });
    // A category cannot have two parts with the same name (capitals and extra spaces ignored): migration 101.
    const duplicate = await db.query('SELECT 1 FROM category_parts WHERE category_id = $1 AND lower(btrim(name_en)) = lower(btrim($2))', [req.params.id, nameEn]);
    if (duplicate.rows.length > 0) return res.status(409).json({ error: `This category already has a part called "${nameEn.trim()}"` });
    const partId = `part_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`; // the random tail: two parts made in the same millisecond used to collide
    try {
      await db.query(
        'INSERT INTO category_parts (id, category_id, name_en, name_ar, sort_order, photo_url, weight_kg, length_cm, width_cm, height_cm) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
          [partId, req.params.id, nameEn.trim(), nameAr || null, sortOrder ?? 0, photoUrl?.trim() || null, shipping.values.weightKg, shipping.values.lengthCm, shipping.values.widthCm, shipping.values.heightCm]
      );
    } catch (insertErr) {
      if (insertErr.code === '23505') return res.status(409).json({ error: `This category already has a part called "${nameEn.trim()}"` }); // two admins at once
      throw insertErr;
    }
    const { rows } = await db.query('SELECT * FROM category_parts WHERE id = $1', [partId]);
    await logAdminAction(req, 'part_created', 'part', partId, { nameEn, categoryId: req.params.id });
    res.status(201).json(toPartDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

// Deleting a part real-protects against orphaning real products that
// were submitted with that exact part name — see the supplier module's
// header comment on why `products.part` stays plain text (validated
// against this list, not a foreign key) rather than being changed to
// reference category_parts.id directly.
router.delete('/parts/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { rows: partRows } = await db.query('SELECT * FROM category_parts WHERE id = $1', [req.params.id]);
    if (partRows.length === 0) return res.status(404).json({ error: 'Part not found' });
    // only the products of THIS category (another category may have a sub-category with the same name), and not the ones marked deleted
    const { rows: productsUsingIt } = await db.query('SELECT id FROM products WHERE category = $1 AND lower(btrim(part)) = lower(btrim($2)) AND deleted_at IS NULL LIMIT 1', [partRows[0].category_id, partRows[0].name_en]);
    if (productsUsingIt.length > 0) {
      return res.status(409).json({ error: 'Cannot delete this part — real products still reference it', inUse: true });      // the screen shows which, and offers to delete them together
    }
    await db.query('DELETE FROM category_parts WHERE id = $1', [req.params.id]);
    await logAdminAction(req, 'part_deleted', 'part', req.params.id, { nameEn: partRows[0].name_en });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// Real, new (previously never settable at all for parts, per the real
// gap confirmed before building this) -- lets an admin add or replace
// a part's real photo at any time.
// Real, new -- lets an admin edit an existing part's name fields at
// any time (photo stays on its own separate endpoint below). nameAr
// stays optional here, matching how a part is originally created.
// Edits a part: its names, and optionally its weight and package size (migration 104). The four values may be left out (names only), but if ANY is sent all four
// must be valid. A product refers to its part by NAME, so a rename carries the products of that part along in the same transaction: otherwise they would lose
// the part, and with it the weight and size their shipping cost is worked out from.
router.patch('/parts/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {
  const client = await db.getPool().connect();
  try {
    const { nameEn, nameAr } = req.body || {};
    if (!nameEn || !nameEn.trim()) return res.status(400).json({ error: 'nameEn is required' });
    if (!nameAr || !nameAr.trim()) return res.status(400).json({ error: 'nameAr is required' });
    const sentAny = SHIPPING_FIELDS.some(([field]) => req.body[field] !== undefined);
    let shipping = null;
    if (sentAny) {
      shipping = parseShipping(req.body);
      if (shipping.error) return res.status(400).json({ error: shipping.error });
    }
    const own = await client.query('SELECT category_id, name_en FROM category_parts WHERE id = $1', [req.params.id]);
    if (own.rows.length === 0) return res.status(404).json({ error: 'Part not found' });
    const taken = await client.query('SELECT 1 FROM category_parts WHERE category_id = $1 AND lower(btrim(name_en)) = lower(btrim($2)) AND id != $3', [own.rows[0].category_id, nameEn, req.params.id]);
    if (taken.rows.length > 0) return res.status(409).json({ error: `This category already has a part called "${nameEn.trim()}"` });

    await client.query('BEGIN');
    const { rows } = shipping
      ? await client.query('UPDATE category_parts SET name_en = $1, name_ar = $2, weight_kg = $4, length_cm = $5, width_cm = $6, height_cm = $7 WHERE id = $3 RETURNING *',
        [nameEn.trim(), nameAr.trim(), req.params.id, shipping.values.weightKg, shipping.values.lengthCm, shipping.values.widthCm, shipping.values.heightCm])
      : await client.query('UPDATE category_parts SET name_en = $1, name_ar = $2 WHERE id = $3 RETURNING *', [nameEn.trim(), nameAr.trim(), req.params.id]);
    const oldName = own.rows[0].name_en;
    if (oldName.trim() !== nameEn.trim()) {
      await client.query('UPDATE products SET part = $1 WHERE category = $2 AND lower(btrim(part)) = lower(btrim($3))', [nameEn.trim(), own.rows[0].category_id, oldName]);
    }
    await client.query('COMMIT');
    await logAdminAction(req, 'part_updated', 'part', req.params.id, { nameEn: nameEn.trim(), ...(shipping ? { weightKg: shipping.values.weightKg, lengthCm: shipping.values.lengthCm, widthCm: shipping.values.widthCm, heightCm: shipping.values.heightCm } : {}) });
    res.json(toPartDto(rows[0]));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.patch('/parts/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { photoUrl } = req.body || {};
    if (!photoUrl || !photoUrl.trim()) return res.status(400).json({ error: 'photoUrl is required' });
    const { rows } = await db.query('UPDATE category_parts SET photo_url = $1 WHERE id = $2 RETURNING *', [photoUrl.trim(), req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Part not found' });
    await logAdminAction(req, 'part_photo_changed', 'part', req.params.id, {});
    res.json(toPartDto(rows[0]));
  } catch (err) {
    next(err);
  }
});

// Real, new -- parts reorder only among their own real category's
// other parts, never mixed in with a different category's parts.
router.post('/parts/:id/move', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {
  try {
    const { direction } = req.body || {};
    const { rows: partRows } = await db.query('SELECT category_id FROM category_parts WHERE id = $1', [req.params.id]);
    if (partRows.length === 0) return res.status(404).json({ error: 'Part not found' });
    const { current, neighbor } = await moveItem({ table: 'category_parts', id: req.params.id, direction, orderColumn: 'sort_order', scopeColumn: 'category_id', scopeValue: partRows[0].category_id, notFoundMessage: 'Part not found' });
    await logAdminAction(req, 'part_reordered', 'part', current.id, { direction, swappedWith: neighbor.name_en });
    const { rows } = await db.query('SELECT * FROM category_parts WHERE category_id = $1 ORDER BY sort_order ASC', [partRows[0].category_id]);
    res.json(rows.map(toPartDto));
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    next(err);
  }
});

// bulk parts catalog import, editing of every catalog field, undo and health (modules/catalogImport)
router.use('/admin', require('../catalogImport/routes'));

// Admin > All products > Delete (see productDelete.js): POST /admin/products/delete-check and POST /admin/products/delete.
router.use('/admin/products', require('./productDelete'));

// Categories > Delete: what still uses a category, and removing it together with its products (see categoryRemove.js).
router.use('/admin/categories', require('./categoryRemove'));
router.use('/admin/parts', require('./categoryRemove').partsRouter);      // the same for a sub-category

module.exports = router;
// Real product DTO helpers, exported for reuse by other modules that
// need to render a real buyer-facing product (e.g. the wishlist module) —
// avoids re-implementing the same language resolution / live pricing /
// photo attachment logic in a second place, which would risk drift.
module.exports.toBuyerProductDto = toBuyerProductDto;
module.exports.attachBuyerPrice = attachBuyerPrice;
module.exports.attachBuyerImages = attachBuyerImages;
module.exports.attachSupplierSignals = attachSupplierSignals;
module.exports.attachDeliveryEstimate = attachDeliveryEstimate;
module.exports.attachPrimaryFitment = attachPrimaryFitment;
module.exports.buildProductMatchQuery = buildProductMatchQuery;
module.exports.buildBuyerList = buildBuyerList;      // wishlist, recently viewed: leave out a product that cannot be priced
