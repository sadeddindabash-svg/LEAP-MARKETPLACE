// patch-local-sales (migration 195): the Local sales numbers per country, read (cached a minute) and saved (Financial > Pricing > Local sales).
const db = require('../../../db/pool');

const TELL = ['every', 'daily', 'fail'];
const ROUND = [0, 0.5, 1];
class LocalRuleError extends Error { constructor(message) { super(message); this.status = 400; } }

const toRule = (r) => ({
  isoCode: r.iso_code, countryName: r.country_name, currency: r.currency_code, enabled: Boolean(r.enabled),
  vatPct: Number(r.vat_pct), commissionPct: Number(r.commission_pct), payFeePct: Number(r.pay_fee_pct), vatOnLeap: Boolean(r.vat_on_leap),
  roundStep: Number(r.round_step), bands: (Array.isArray(r.bands) ? r.bands : []).map((b) => ({ maxKg: Number(b.maxKg), price: Number(b.price) })),
  perKg: Number(r.per_kg), freeFrom: Number(r.free_from), daysMin: Number(r.days_min), daysMax: Number(r.days_max), tell: r.tell,
  updatedAt: r.updated_at || null, updatedBy: r.updated_by || null,
});

let cache = null;
async function allRules() {
  if (cache && Date.now() - cache.at < 60 * 1000) return cache.rules;
  const { rows } = await db.query(`SELECT r.*, u.name AS updated_by_name FROM local_sale_rules r LEFT JOIN users u ON u.id = r.updated_by ORDER BY r.country_name`);
  const rules = rows.map((r) => ({ ...toRule(r), updatedByName: r.updated_by_name || null }));
  cache = { at: Date.now(), rules };
  return rules;
}
function forget() { cache = null; }

/** The ON rule of a supplier country (its English name as in suppliers.country, or a 2-letter code), or null. */
async function enabledRuleFor(country) {
  if (!country) return null;
  const c = String(country).trim().toLowerCase();
  return (await allRules()).find((r) => r.enabled && (r.countryName.toLowerCase() === c || r.isoCode.toLowerCase() === c)) || null;
}

function checkNumber(v, name, min, max) {
  const x = Number(v);
  if (!Number.isFinite(x) || x < min || x > max) throw new LocalRuleError(`${name} must be between ${min} and ${max}.`);
  return Math.round(x * 100) / 100;
}

/** Saves one country's numbers after checking every one of them. */
async function saveRule(isoCode, body, adminId) {
  const iso = String(isoCode || '').toUpperCase();
  const { rows } = await db.query('SELECT iso_code FROM local_sale_rules WHERE iso_code = $1', [iso]);
  if (rows.length === 0) throw Object.assign(new LocalRuleError('Unknown country.'), { status: 404 });
  const b = body || {};
  const roundStep = Number(b.roundStep);
  if (!ROUND.includes(roundStep)) throw new LocalRuleError('Round the price: 0 (no rounding), 0.5 or 1.');
  if (!TELL.includes(b.tell)) throw new LocalRuleError('What you are told: every, daily or fail.');
  if (!Array.isArray(b.bands) || b.bands.length < 1 || b.bands.length > 8) throw new LocalRuleError('Give 1 to 8 weight bands.');
  let last = 0;
  const bands = b.bands.map((x, i) => {
    const maxKg = checkNumber(x && x.maxKg, `Band ${i + 1} weight`, 0.1, 1000);
    if (maxKg <= last) throw new LocalRuleError('Each band must go up to a bigger weight than the one before.');
    last = maxKg;
    return { maxKg, price: checkNumber(x && x.price, `Band ${i + 1} price`, 0, 100000) };
  });
  const daysMin = Math.round(checkNumber(b.daysMin, 'Delivery time from', 0, 30));
  const daysMax = Math.round(checkNumber(b.daysMax, 'Delivery time to', 1, 30));
  if (daysMin > daysMax) throw new LocalRuleError('The delivery time "from" must not be more than "to".');
  const v = {
    enabled: b.enabled === true, vatPct: checkNumber(b.vatPct, 'VAT', 0, 30), commissionPct: checkNumber(b.commissionPct, 'LEAP commission', 0, 50),
    payFeePct: checkNumber(b.payFeePct, 'Card payment fee', 0, 10), vatOnLeap: b.vatOnLeap === true, perKg: checkNumber(b.perKg, 'Price for each extra kg', 0, 100000),
    freeFrom: checkNumber(b.freeFrom, 'Free delivery from', 0, 10000000),
  };
  await db.query(
    `UPDATE local_sale_rules SET enabled = $2, vat_pct = $3, commission_pct = $4, pay_fee_pct = $5, vat_on_leap = $6, round_step = $7, bands = $8::jsonb,
       per_kg = $9, free_from = $10, days_min = $11, days_max = $12, tell = $13, updated_at = now(), updated_by = $14 WHERE iso_code = $1`,
    [iso, v.enabled, v.vatPct, v.commissionPct, v.payFeePct, v.vatOnLeap, roundStep, JSON.stringify(bands), v.perKg, v.freeFrom, daysMin, daysMax, b.tell, adminId || null]);
  forget();
  return (await allRules()).find((r) => r.isoCode === iso);
}

module.exports = { allRules, enabledRuleFor, saveRule, forget, LocalRuleError };
