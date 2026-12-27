// patch-fast-delivery: "⚡ Faster delivery" for heavy parts (design C, confirmed with the person via mockup).
// A part whose shipping weight (the greater of the weight and L x W x H / divisor) is from_kg to to_kg can be shipped by the rule that fits
// as_kg (the 10-20 kg rule): that rule's price per kg x the part's weight, and its days, for the buyer's country. The buyer pays only the shipping
// difference (no platform fee on it). Offered only when that rule really exists, is another rule, has a price, and is faster.
// It also gives the shipping method (Delivery Rules: method name, English and Chinese) the hub sees for a part, standard or faster.
const db = require('../../../db/pool');
const { getDeliverySettings, calendarDaysFor } = require('./settings');
const { matchRule, shippingQuote, FALLBACK_DELIVERY_DAYS } = require('./engine');

class FastSettingsError extends Error { constructor(message) { super(message); this.status = 400; } }
const DEFAULTS = { enabled: false, fromKg: 20, toKg: 30, asKg: 15 };

let cache = null; let cacheAt = 0;
async function getFastSettings({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cacheAt < 60000) return cache;
  try {
    const { rows } = await db.query('SELECT * FROM delivery_fast_settings WHERE id = 1');
    const r = rows[0];
    cache = r ? { enabled: r.enabled === true, fromKg: Number(r.from_kg), toKg: Number(r.to_kg), asKg: Number(r.as_kg), updatedAt: r.updated_at } : { ...DEFAULTS };
  } catch (err) {
    if (!cache) cache = { ...DEFAULTS };      // before the migration has run: off
  }
  cacheAt = Date.now();
  return cache;
}

async function saveFastSettings(input, adminId) {
  const b = input || {};
  const kg = (v, name) => { const n = Number(v); if (!Number.isFinite(n) || n <= 0 || n > 1000) throw new FastSettingsError(`${name} must be a weight from 0.01 to 1000 kg`); return Math.round(n * 100) / 100; };
  const enabled = b.enabled === true;
  const fromKg = kg(b.fromKg, 'fromKg'); const toKg = kg(b.toKg, 'toKg'); const asKg = kg(b.asKg, 'asKg');
  if (toKg <= fromKg) throw new FastSettingsError('"to" must be more than "from"');
  if (asKg >= fromKg) throw new FastSettingsError('The faster rule must be for a lighter weight than the parts it is offered for');
  await db.query(
    `INSERT INTO delivery_fast_settings (id, enabled, from_kg, to_kg, as_kg, updated_at, updated_by) VALUES (1, $1, $2, $3, $4, now(), $5)
     ON CONFLICT (id) DO UPDATE SET enabled = $1, from_kg = $2, to_kg = $3, as_kg = $4, updated_at = now(), updated_by = $5`,
    [enabled, fromKg, toKg, asKg, adminId || null]);
  cache = null;
  return getFastSettings({ fresh: true });
}

const sized = (a) => a.weightKg != null && a.lengthCm != null && a.widthCm != null && a.heightCm != null;
const rateOf = (hit) => (hit ? (hit.countryPriceCnyPerKg != null ? hit.countryPriceCnyPerKg : hit.priceCnyPerKg) : null);

// where the part ships from and to (given, else the supplier's country and the current buyer's country)
async function route(args) {
  const pricing = require('../pricing/engine');
  return {
    warehouseCountry: args.warehouseCountry || (await pricing.warehouseCountryOf(args.supplierId)),
    destinationIsoCode: await pricing.destinationFor(args.destinationIsoCode),
  };
}

/**
 * The faster option of one part for the buyer's country, or null when it is not offered.
 * args: { weightKg, lengthCm, widthCm, heightCm, supplierId?, warehouseCountry?, destinationIsoCode? }
 * -> { extraUsd, extraCny, days, standardDays, range, ruleId, method, methodZh, standardMethod, standardMethodZh }
 */
async function fastOffer(args) {
  const f = await getFastSettings();
  if (!f.enabled || !sized(args)) return null;
  const s = await getDeliverySettings();
  const divisor = Number(s.volumetricDivisor) || 5000;
  const chargeableKg = Math.max(Number(args.weightKg), (Number(args.lengthCm) * Number(args.widthCm) * Number(args.heightCm)) / divisor);
  if (chargeableKg < f.fromKg - 1e-9 || chargeableKg > f.toKg + 1e-9) return null;
  const r = { ...args, ...(await route(args)) };
  const standard = await matchRule(r, divisor);
  const faster = await matchRule({ ...r, feeKgOverride: f.asKg }, divisor);
  if (!faster || (standard && faster.ruleId === standard.ruleId)) return null;
  const fastRate = rateOf(faster);
  if (fastRate == null) return null;
  const stdQuote = await shippingQuote(r, s);
  if (!stdQuote.ok) return null;
  const standardDays = standard ? standard.days : (s.fallbackDays || FALLBACK_DELIVERY_DAYS);
  if (!(faster.days < standardDays)) return null;      // not faster: not offered
  const minimum = Number(s.minShippingCny) || 0;
  const fastCny = Math.max(minimum, fastRate * chargeableKg);
  const extraCny = Math.max(0, fastCny - stdQuote.amountCny);
  const { rate: fx } = await require('../pricing/engine').getFxRate('CNY_USD');
  return {
    extraUsd: Number((extraCny * fx).toFixed(2)), extraCny: Number(extraCny.toFixed(2)),
    days: calendarDaysFor(faster.days, s), standardDays: calendarDaysFor(standardDays, s), range: s.showMode === 'range' ? s.rangeDays : null,
    ruleId: faster.ruleId, method: faster.methodName, methodZh: faster.methodNameZh,
    standardMethod: standard ? standard.methodName : null, standardMethodZh: standard ? standard.methodNameZh : null,
  };
}

// the standard rule and method of a part (what the hub uses when the buyer did not choose faster)
async function standardMethod(args) {
  try {
    const r = { ...args, ...(await route(args)) };
    const hit = await matchRule(r);
    return hit ? { ruleId: hit.ruleId, method: hit.methodName, methodZh: hit.methodNameZh } : { ruleId: null, method: null, methodZh: null };
  } catch (err) {
    return { ruleId: null, method: null, methodZh: null };
  }
}

module.exports = { getFastSettings, saveFastSettings, FastSettingsError, fastOffer, standardMethod };
