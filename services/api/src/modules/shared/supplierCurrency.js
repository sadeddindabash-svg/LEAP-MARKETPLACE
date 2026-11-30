// patch-supplier-currency (migration 167): a supplier's own currency. A supplier types prices in it (CNY, SAR or TRY), sees their amounts in it
// and is paid in it. The pricing engine works in RMB, so a SAR or TRY price is turned into RMB first, at the day's rates (fx_rates
// SAR_USD / TRY_USD and CNY_USD) plus the admin's safety margin (platform setting fx_margin_percent): the buyer price covers a rate move
// before the supplier is paid. The supplier is always paid exactly the price they typed.
const db = require('../../../db/pool');

const SUPPLIER_CURRENCIES = ['CNY', 'SAR', 'TRY'];
const CURRENCY_NAMES = { CNY: 'Chinese yuan', SAR: 'Saudi riyal', TRY: 'Turkish lira' };
const isEngineCurrency = (code) => SUPPLIER_CURRENCIES.includes(code);

// The currency for a new supplier from this country (the database does the same when a supplier is created).
function currencyForCountry(country) {
  const c = String(country || '').trim().toLowerCase();
  if (c === 'saudi arabia') return 'SAR';
  if (c === 'turkey' || c === 'türkiye' || c === 'turkiye') return 'TRY';
  return 'CNY';
}

let cache = null;
async function rates() {
  if (cache && Date.now() - cache.at < 60 * 1000) return cache.value;
  const { rows } = await db.query("SELECT currency_pair, rate, updated_at FROM fx_rates WHERE currency_pair IN ('CNY_USD', 'SAR_USD', 'TRY_USD')");
  const { rows: m } = await db.query("SELECT value FROM platform_settings WHERE key = 'fx_margin_percent'");
  const usd = {}; const updated = {};
  for (const r of rows) { usd[r.currency_pair.slice(0, 3)] = Number(r.rate); updated[r.currency_pair.slice(0, 3)] = r.updated_at; }
  const margin = Math.max(0, Math.min(20, Number(m[0]?.value ?? 0) || 0));
  cache = { at: Date.now(), value: { usd, updated, margin } };
  return cache.value;
}
function clearRateCache() { cache = null; }

class MissingRateError extends Error {
  constructor(currency) { super(`No exchange rate for ${currency} yet — set ${currency}_USD in Admin → Pricing → Exchange rates`); this.name = 'MissingRateError'; this.code = 'no_rate'; }
}

// An amount in the supplier's currency, in RMB for the pricing engine (CNY: as it is).
async function toCny(amount, currency) {
  const n = Number(amount);
  if (!currency || currency === 'CNY') return n;
  const { usd, margin } = await rates();
  if (!(usd[currency] > 0)) throw new MissingRateError(currency);
  if (!(usd.CNY > 0)) throw new MissingRateError('CNY');
  return Number((n * (usd[currency] / usd.CNY) * (1 + margin / 100)).toFixed(4));
}

async function currencyOfSupplier(supplierId, q = db) {
  const { rows } = await q.query('SELECT currency_code FROM suppliers WHERE id = $1', [supplierId]);
  return rows[0]?.currency_code || 'CNY';
}

module.exports = { SUPPLIER_CURRENCIES, CURRENCY_NAMES, isEngineCurrency, currencyForCountry, toCny, rates, clearRateCache, currencyOfSupplier, MissingRateError };
