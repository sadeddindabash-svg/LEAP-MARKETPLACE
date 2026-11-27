const express = require('express');
const { LAUNCH_MARKETS, COMPLIANCE_HOLD_COUNTRY_CODES, getMarketByCountryCode } = require('../../config/markets');

/**
 * Config module — exposes launch-market data so the mobile app, admin
 * dashboard, and supplier portal don't each hardcode their own copy.
 */
const router = express.Router();

// GET /config/markets -> the confirmed 40-country Phase 1 launch list
// patch-countries-currencies: only the countries LEAP sells to (Admin > Countries & currencies), each with displayCurrencyCode
// (its own currency when that one is shown, else USD), and the currencies buyers may see.
router.get('/markets', async (req, res, next) => {
  try {
    const settings = require('../markets/settings');
    const closed = await settings.closedCountryCodes();
    const shown = await settings.shownCurrencyCodes();
    res.json({
      markets: LAUNCH_MARKETS.filter((m) => !closed.has(m.countryCode)).map((m) => ({ ...m, displayCurrencyCode: !shown || shown.has(m.currencyCode) ? m.currencyCode : 'USD' })),
      closedCountryCodes: Array.from(closed),
      shownCurrencies: shown ? Array.from(shown) : null,
      complianceHoldCountryCodes: Array.from(COMPLIANCE_HOLD_COUNTRY_CODES),
    });
  } catch (err) {
    next(err);
  }
});

// GET /config/markets/:countryCode -> a single market's currency/locale
router.get('/markets/:countryCode', (req, res) => {
  const market = getMarketByCountryCode(req.params.countryCode.toUpperCase());
  if (!market) return res.status(404).json({ error: 'Market not found' });
  res.json({
    ...market,
    complianceHold: COMPLIANCE_HOLD_COUNTRY_CODES.has(market.countryCode),
  });
});

module.exports = router;
