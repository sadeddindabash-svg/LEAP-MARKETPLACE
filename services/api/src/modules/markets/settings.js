// patch-countries-currencies: which countries LEAP sells to and which currencies buyers may see (Admin > Countries & currencies).
// Every country of config/markets.js is OPEN unless market_country_settings says it is closed; a currency is SHOWN only when
// display_currencies says so (USD always). Read often (every price list, every order), so kept for a few seconds.
const db = require('../../../db/pool');

const TTL_MS = 15000;
let cache = null;

async function load() {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  let closed = new Set();
  let shown = new Set(['USD']);
  try {
    const { rows } = await db.query('SELECT iso_code FROM market_country_settings WHERE is_open = false');
    closed = new Set(rows.map((r) => r.iso_code));
  } catch (err) {
    // before migration 155: the old rule (Venezuela on hold)
    closed = new Set(['VE']);
  }
  try {
    const { rows } = await db.query('SELECT code FROM display_currencies WHERE is_shown = true');
    for (const r of rows) shown.add(r.code);
  } catch (err) {
    shown = null;      // before migration 155: every currency that has a rate stays shown (as before)
  }
  cache = { at: Date.now(), closed, shown };
  return cache;
}

function forget() { cache = null; }

async function closedCountryCodes() { return (await load()).closed; }
async function isCountryClosed(isoCode) { return !!isoCode && (await load()).closed.has(String(isoCode).toUpperCase()); }
/** The currencies buyers may see (always with USD), or null when every currency with a rate is shown (before migration 155). */
async function shownCurrencyCodes() { return (await load()).shown; }

module.exports = { closedCountryCodes, isCountryClosed, shownCurrencyCodes, forget, MAX_SHOWN_CURRENCIES: 10 };
