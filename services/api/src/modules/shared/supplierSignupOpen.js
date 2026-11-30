const db = require('../../../db/pool');
const { SUPPLIER_CURRENCIES, currencyForCountry } = require('./supplierCurrency');

// patch-supplier-emails: which suppliers' currencies are closed to NEW sign-ups (platform setting supplier_signup_paused, a JSON list such
// as ["TRY"]). A paused currency's countries cannot make an account; they can join the waiting list (supplier_signup_waitlist) and are
// emailed when the admin opens it. Suppliers already registered are not affected.
async function pausedCurrencies(q = db) {
  const { rows } = await q.query("SELECT value FROM platform_settings WHERE key = 'supplier_signup_paused'");
  if (!rows.length) return [];
  try { const list = JSON.parse(rows[0].value); return Array.isArray(list) ? list.filter((c) => SUPPLIER_CURRENCIES.includes(c)) : []; } catch { return []; }
}
async function setPaused(currency, paused, q = db) {
  const list = new Set(await pausedCurrencies(q));
  if (paused) list.add(currency); else list.delete(currency);
  const value = JSON.stringify([...list].sort());
  await q.query(
    `INSERT INTO platform_settings (key, value, updated_at) VALUES ('supplier_signup_paused', $1, now())
     ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`, [value]);
  return [...list];
}
async function isCountryPaused(country, q = db) {
  return (await pausedCurrencies(q)).includes(currencyForCountry(country));
}
// The countries whose currency is not CNY, so the sign-up page knows which ones a pause applies to (everything else is CNY).
const COUNTRY_CURRENCY = { 'Saudi Arabia': 'SAR', Turkey: 'TRY' };

module.exports = { pausedCurrencies, setPaused, isCountryPaused, COUNTRY_CURRENCY };
