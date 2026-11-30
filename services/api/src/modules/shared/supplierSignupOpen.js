const db = require('../../../db/pool');
const { currencyForCountry } = require('./supplierCurrency');
const { COUNTRIES } = require('../supplierCountries/list');

// patch-supplier-countries: the countries that can sign up as a supplier (supplier_signup_countries, migration 171), opened in stages
// by the admin. Everyone else can only join the waiting list (supplier_signup_waitlist). Suppliers already registered are not affected.
// (Replaces patch-supplier-emails' per-currency pause.)
const KNOWN = new Set(COUNTRIES.map((c) => c[1]));
const isKnownCountry = (name) => KNOWN.has(name);

async function openCountries(q = db) {
  const { rows } = await q.query('SELECT country FROM supplier_signup_countries ORDER BY country');
  return rows.map((r) => r.country);
}
async function isCountryOpen(country, q = db) {
  const { rows } = await q.query('SELECT 1 FROM supplier_signup_countries WHERE country = $1', [String(country || '')]);
  return rows.length > 0;
}
/** Makes exactly these countries open. Returns { opened: [...], closed: [...] } (the countries that changed). */
async function setOpenCountries(list, by, q = db) {
  const wanted = [...new Set((list || []).map(String))];
  const unknown = wanted.filter((c) => !isKnownCountry(c));
  if (unknown.length) { const e = new Error(`Unknown country: ${unknown.slice(0, 3).join(', ')}`); e.status = 400; throw e; }
  const before = new Set(await openCountries(q));
  const opened = wanted.filter((c) => !before.has(c));
  const closed = [...before].filter((c) => !wanted.includes(c));
  for (const c of opened) await q.query('INSERT INTO supplier_signup_countries (country, opened_by) VALUES ($1, $2) ON CONFLICT (country) DO NOTHING', [c, by || null]);
  if (closed.length) await q.query('DELETE FROM supplier_signup_countries WHERE country = ANY($1)', [closed]);
  return { opened, closed };
}

module.exports = { openCountries, isCountryOpen, setOpenCountries, isKnownCountry, currencyForCountry };
