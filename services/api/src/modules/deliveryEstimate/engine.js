const geoip = require('geoip-lite');
const db = require('../../../db/pool');
const { isoCodeForName, nameForIsoCode } = require('../shared/countries');
const os = require('os');
const { getDeliverySettings, calendarDaysFor } = require('./settings');      // Delivery Rules > How it works

/**
 * Real, rule-based delivery-day estimate engine, confirmed with the
 * person through several rounds of design discussion before building
 * -- replaces the previous manual, supplier-typed number entirely.
 *
 * Two real steps: (1) figure out the buyer's own likely destination
 * country, (2) match the product's own real weight/volume/warehouse
 * against the admin's own configured rules to get a real number of
 * days.
 */

// Real, deliberate fallback -- confirmed used only when neither a
// real logged-in buyer's own default address nor real IP-based
// geolocation can resolve anything (a genuinely private/local IP in
// development, a real lookup miss, etc). Jordan, since every real
// warehouse and test account already established this session is
// based there.
const FALLBACK_ISO_CODE = 'JO';
const FALLBACK_DELIVERY_DAYS = 7;

// Real, confirmed with the person: a not-logged-in buyer's country is
// detected silently via their own real IP address (geoip-lite, a
// real offline database bundled directly in this dependency -- no
// external API call, no permission prompt, no per-request latency),
// rather than real device GPS, which would require an intrusive real
// permission prompt just to show an estimate before the buyer has
// shown any real intent to buy.
// patch-price-country: the server's own addresses (the storefront building a page on this server calls the API from here): never a visitor's country
function isOwnServerAddress(ip) {
  if (!ip) return false;
  const clean = String(ip).replace(/^::ffff:/, '');
  if (clean === '127.0.0.1' || clean === '::1') return true;
  try { return Object.values(os.networkInterfaces()).flat().some((a) => a && a.address === clean); } catch { return false; }
}

async function resolveDestinationIsoCode(req) {
  // patch-price-country: a country asked for on a GET (?country=JO or ?country=Jordan): the storefront's pages (the visitor's country) and the
  // checkout (patch-checkout-country: the country of the delivery address the buyer picked). It changes the prices SHOWN, never what an order
  // costs (an order is placed with a POST and priced from its delivery address).
  const askedRaw = req.method === 'GET' && req.query && typeof req.query.country === 'string' ? req.query.country.trim() : '';
  if (askedRaw) {
    const asked = /^[A-Za-z]{2}$/.test(askedRaw) && nameForIsoCode(askedRaw.toUpperCase()) ? askedRaw.toUpperCase() : isoCodeForName(askedRaw);
    if (asked) return asked;
  }
  if (req.user?.sub) {
    try {
      const { rows } = await db.query(
        `SELECT country FROM buyer_addresses WHERE buyer_id = $1 AND is_default = true LIMIT 1`,
        [req.user.sub]
      );
      if (rows.length > 0) {
        const isoCode = isoCodeForName(rows[0].country);
        if (isoCode) return isoCode;
      }
    } catch (err) {
      console.error('[deliveryEstimate] Failed to look up a real buyer\'s own default address (non-fatal):', err.message);
    }
  }

  // a request from this server itself has no country of its own (it would be the server's: Finland): the fallback country instead
  if (isOwnServerAddress(req.ip)) return (await getDeliverySettings()).fallbackCountryIso || FALLBACK_ISO_CODE;

  try {
    const geo = geoip.lookup(req.ip);
    if (geo?.country) return geo.country;
  } catch (err) {
    console.error('[deliveryEstimate] Real IP geolocation lookup failed (non-fatal):', err.message);
  }

  return (await getDeliverySettings()).fallbackCountryIso || FALLBACK_ISO_CODE;      // set in Delivery Rules > How it works > step 1
}

// Real, confirmed matching logic: every criterion is a real wildcard
// (matches anything) when null on the rule itself, and the FIRST
// matching rule (by sort_order) wins -- confirmed via a rendered
// mockup showing drag-to-reorder rows, so a real, deliberate fallback
// rule (every criterion null) can always be placed last.
// The first rule that fits, with its place in the list: { days, index } or null when none fits.
// patch-simple-shipping: a rule's weight band is checked against the FEE weight (the greater of the real weight and L x W x H / divisor, the
// same weight the shipping is charged by); a rule has no size (cm) limits any more; it goes to a country group and/or chosen countries.
// patch-fast-delivery: feeKgOverride matches the rule for another weight (the faster rule of a heavy part); the result carries the rule's shipping method.
async function matchRule({ weightKg, lengthCm, widthCm, heightCm, warehouseCountry, destinationIsoCode, feeKgOverride }, divisorGiven) {
  const sized = weightKg != null && lengthCm != null && widthCm != null && heightCm != null;
  const divisor = Number(divisorGiven) || Number((await getDeliverySettings()).volumetricDivisor) || 5000;
  const feeKg = feeKgOverride != null ? Number(feeKgOverride) : weightKg == null ? null : sized ? Math.max(Number(weightKg), (Number(lengthCm) * Number(widthCm) * Number(heightCm)) / divisor) : Number(weightKg);

  try {
    const { rows } = await db.query(
      `SELECT COALESCE(cp.delivery_days, dr.delivery_days) AS delivery_days, (SELECT count(*)::int FROM delivery_rules x WHERE x.sort_order < dr.sort_order) AS idx,
              dr.id AS rule_id, dr.price_cny_per_kg, cp.price_cny_per_kg AS country_price_cny_per_kg, (cp.rule_id IS NOT NULL) AS has_country,
              dr.method_name, dr.method_name_zh
       FROM delivery_rules dr
       LEFT JOIN delivery_rule_country_prices cp ON cp.rule_id = dr.id AND cp.iso_code = $3
       WHERE (dr.min_weight_kg IS NULL OR ($1::numeric IS NOT NULL AND $1 >= dr.min_weight_kg))
         AND (dr.max_weight_kg IS NULL OR ($1::numeric IS NOT NULL AND $1 <= dr.max_weight_kg))
         AND (dr.warehouse_country IS NULL OR dr.warehouse_country = $2)
         AND (
           (dr.destination_group_id IS NULL AND cardinality(dr.destination_isos) = 0)
           OR $3 = ANY(dr.destination_isos)
           OR EXISTS (
             SELECT 1 FROM country_group_members cgm
             WHERE cgm.group_id = dr.destination_group_id AND cgm.iso_code = $3
           )
         )
       ORDER BY dr.sort_order ASC
       LIMIT 1`,
      [feeKg, warehouseCountry, destinationIsoCode]
    );
    // the buyer's country with its own price and days uses those (patch-delivery-prices)
    if (rows.length > 0) {
      const r = rows[0];
      const num = (v) => (v === null || v === undefined ? null : Number(v));
      return { days: r.delivery_days, index: r.idx, ruleId: r.rule_id, priceCnyPerKg: num(r.price_cny_per_kg), countryPriceCnyPerKg: num(r.country_price_cny_per_kg), countryRule: Boolean(r.has_country),
        methodName: r.method_name || null, methodNameZh: r.method_name_zh || null };      // patch-fast-delivery
    }
  } catch (err) {
    console.error('[deliveryEstimate] Real rule matching failed (non-fatal, falling back):', err.message);
  }

  return null;
}

// What the buyer is shown (Delivery Rules > How it works): the rule's days (or, when none fits, the fallback days, or nothing), plus preparing
// and inspection, counted on the calendar without the days that are not counted. { days, range, hidden, matched, ruleDays, ruleIndex }.
// `settings` may be passed to try unsaved settings (the admin's "Try it").
async function estimateDelivery(args, settings) {
  const s = settings || (await getDeliverySettings());
  const hit = await matchRule(args, s.volumetricDivisor);
  if (!hit && s.noRuleAction === 'hide') return { days: null, range: null, hidden: true, matched: false, ruleDays: null, ruleIndex: -1 };
  const ruleDays = hit ? hit.days : (s.fallbackDays || FALLBACK_DELIVERY_DAYS);
  return { days: calendarDaysFor(ruleDays, s), range: s.showMode === 'range' ? s.rangeDays : null, hidden: false, matched: Boolean(hit), ruleDays, ruleIndex: hit ? hit.index : -1 };
}

// The shipping inside a product's price (Delivery Rules > How it works, step 5; patch-delivery-prices): the rule that fits (the same one as for the date),
// its price for the buyer's country if it has one, else its default price; when no rule fits (or the rule has no price), the general price. Times the
// chargeable weight (the greater of the weight and L x W x H / divisor), at least the minimum per item. Prices are RMB per kg.
// { ok, amountCny, rateCnyPerKg, chargeableKg, matched, ruleIndex, countryPrice, minimumApplied } or { ok: false, reason: 'missing_size' | 'no_price' }
async function shippingQuote(args, settings) {
  const s = settings || (await getDeliverySettings());
  const { weightKg, lengthCm, widthCm, heightCm } = args;
  if (weightKg == null || lengthCm == null || widthCm == null || heightCm == null) return { ok: false, reason: 'missing_size' };
  const divisor = Number(s.volumetricDivisor) || 5000;
  const chargeableKg = Math.max(Number(weightKg), (Number(lengthCm) * Number(widthCm) * Number(heightCm)) / divisor);
  const hit = await matchRule(args, divisor);
  let rate = null;
  let countryPrice = false;
  if (hit) {
    if (hit.countryPriceCnyPerKg != null) { rate = hit.countryPriceCnyPerKg; countryPrice = true; } else rate = hit.priceCnyPerKg;
  }
  if (rate == null) rate = s.fallbackPriceCnyPerKg != null ? Number(s.fallbackPriceCnyPerKg) : null;
  if (rate == null) return { ok: false, reason: 'no_price', matched: Boolean(hit), ruleIndex: hit ? hit.index : -1 };
  const minimum = Number(s.minShippingCny) || 0;
  const raw = rate * chargeableKg;
  return { ok: true, amountCny: Math.max(minimum, raw), rateCnyPerKg: rate, chargeableKg, matched: Boolean(hit), ruleIndex: hit ? hit.index : -1, countryPrice, minimumApplied: raw < minimum };
}

// The calendar days the buyer is shown, or null when the date is hidden.
async function calculateDeliveryDays(args) {
  return (await estimateDelivery(args)).days;
}

module.exports = { resolveDestinationIsoCode, calculateDeliveryDays, estimateDelivery, matchRule, shippingQuote, FALLBACK_DELIVERY_DAYS };
