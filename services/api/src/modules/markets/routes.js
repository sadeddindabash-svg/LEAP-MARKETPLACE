const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { LAUNCH_MARKETS } = require('../../config/markets');
const { COUNTRIES } = require('../shared/countries');
const { getDeliverySettings } = require('../deliveryEstimate/settings');
const settings = require('./settings');

// patch-countries-currencies: Admin > Countries & currencies.
//   GET   /admin/markets                     every country (open or blocked, its currency, whether it has a delivery price) and every currency
//   PATCH /admin/markets/countries/:iso      { isOpen }
//   PATCH /admin/markets/currencies/:code    { isShown }   (at most 10 shown; USD always)
const router = express.Router();
const guard = [requireAuth, requireRole('admin'), requirePageAccess('paymentMethods')];

const CURRENCY_NAMES = (() => {
  try { return new Intl.DisplayNames(['en'], { type: 'currency' }); } catch (err) { return null; }
})();
const currencyName = (code) => { try { return (CURRENCY_NAMES && CURRENCY_NAMES.of(code)) || code; } catch (err) { return code; } };

// Which countries have a delivery price: a priced rule for every country, a priced rule of a group it is in, its own price on a rule; else the general shipping price.
async function deliveryCoverage() {
  const priced = new Set();
  let everywhere = false;
  try {
    const { rows } = await db.query('SELECT 1 FROM delivery_rules WHERE destination_group_id IS NULL AND price_cny_per_kg IS NOT NULL LIMIT 1');
    everywhere = rows.length > 0;
    const { rows: g } = await db.query(`SELECT DISTINCT upper(cgm.iso_code) AS iso FROM delivery_rules dr JOIN country_group_members cgm ON cgm.group_id = dr.destination_group_id WHERE dr.price_cny_per_kg IS NOT NULL`);
    for (const r of g) priced.add(r.iso);
  } catch (err) { /* before the delivery prices: nothing is priced by a rule */ }
  try {
    const { rows } = await db.query('SELECT DISTINCT upper(iso_code) AS iso FROM delivery_rule_country_prices WHERE price_cny_per_kg IS NOT NULL');
    for (const r of rows) priced.add(r.iso);
  } catch (err) { /* no country prices yet */ }
  let general = false;
  try { general = (await getDeliverySettings()).fallbackPriceCnyPerKg != null; } catch (err) { /* none */ }
  return (iso) => (everywhere || priced.has(iso) ? 'rule' : general ? 'general' : 'none');
}

router.get('/', ...guard, async (req, res, next) => {
  try {
    const closed = await settings.closedCountryCodes();
    const shownRaw = await settings.shownCurrencyCodes();
    const { rows: rateRows } = await db.query("SELECT currency_pair, rate, updated_at FROM fx_rates WHERE currency_pair LIKE 'USD\\_%' ESCAPE '\\'");
    const rates = {};
    for (const r of rateRows) rates[r.currency_pair.slice(4)] = { rate: Number(r.rate), updatedAt: r.updated_at };
    const shown = shownRaw || new Set(['USD', ...Object.keys(rates)]);
    const coverage = await deliveryCoverage();
    const arabic = new Map(COUNTRIES.map((c) => [c.isoCode, c.nameAr]));
    const countries = LAUNCH_MARKETS.map((m) => ({
      isoCode: m.countryCode, name: m.countryName, nameAr: arabic.get(m.countryCode) || null, currencyCode: m.currencyCode,
      isOpen: !closed.has(m.countryCode),
      shownCurrency: shown.has(m.currencyCode) ? m.currencyCode : 'USD',
      delivery: coverage(m.countryCode),
    }));
    const codes = [...new Set(['USD', ...LAUNCH_MARKETS.map((m) => m.currencyCode)])];
    const currencies = codes.map((code) => ({
      code, name: currencyName(code), isShown: code === 'USD' || shown.has(code),
      rate: code === 'USD' ? 1 : (rates[code] ? rates[code].rate : null), rateUpdatedAt: rates[code] ? rates[code].updatedAt : null,
      countries: LAUNCH_MARKETS.filter((m) => m.currencyCode === code).length,
    }));
    res.json({ countries, currencies, maxShownCurrencies: settings.MAX_SHOWN_CURRENCIES });
  } catch (err) {
    next(err);
  }
});

router.patch('/countries/:iso', ...guard, async (req, res, next) => {
  try {
    const iso = String(req.params.iso || '').toUpperCase();
    if (!LAUNCH_MARKETS.some((m) => m.countryCode === iso)) return res.status(404).json({ error: 'No such country.' });
    if (typeof (req.body || {}).isOpen !== 'boolean') return res.status(400).json({ error: 'isOpen must be true or false.' });
    const isOpen = req.body.isOpen;
    await db.query(
      `INSERT INTO market_country_settings (iso_code, is_open, updated_at, updated_by) VALUES ($1, $2, now(), $3)
       ON CONFLICT (iso_code) DO UPDATE SET is_open = $2, updated_at = now(), updated_by = $3`,
      [iso, isOpen, req.user.sub]
    );
    settings.forget();
    await logAdminAction(req, isOpen ? 'market_country_opened' : 'market_country_blocked', 'country', iso, {});
    res.json({ isoCode: iso, isOpen });
  } catch (err) {
    next(err);
  }
});

router.patch('/currencies/:code', ...guard, async (req, res, next) => {
  try {
    const code = String(req.params.code || '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || !LAUNCH_MARKETS.some((m) => m.currencyCode === code)) return res.status(404).json({ error: 'No such currency.' });
    if (code === 'USD') return res.status(400).json({ error: 'US dollars are always shown.' });
    if (typeof (req.body || {}).isShown !== 'boolean') return res.status(400).json({ error: 'isShown must be true or false.' });
    const isShown = req.body.isShown;
    if (isShown) {
      const { rows } = await db.query("SELECT count(*)::int AS n FROM display_currencies WHERE is_shown = true AND code <> 'USD' AND code <> $1", [code]);
      if (rows[0].n + 1 >= settings.MAX_SHOWN_CURRENCIES) {
        return res.status(400).json({ error: `At most ${settings.MAX_SHOWN_CURRENCIES} currencies can be shown (US dollars included). Switch one off first.`, code: 'too_many_currencies' });
      }
    }
    await db.query(
      `INSERT INTO display_currencies (code, is_shown, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (code) DO UPDATE SET is_shown = $2, updated_at = now()`,
      [code, isShown]
    );
    settings.forget();
    await logAdminAction(req, isShown ? 'display_currency_shown' : 'display_currency_hidden', 'currency', code, {});
    let rate = null;
    if (isShown) {
      // a currency switched on gets its rate now (the daily refresh keeps it fresh); buyers see it once it has one
      try { await require('../pricing/fxRateRefresh').refreshFromSecondarySource(); } catch (err) { /* the daily refresh tries again */ }
      const { rows } = await db.query('SELECT rate FROM fx_rates WHERE currency_pair = $1', [`USD_${code}`]);
      rate = rows[0] ? Number(rows[0].rate) : null;
    }
    res.json({ code, isShown, rate });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
