const db = require('../../../db/pool');

/**
 * The real pricing engine: supplier RMB cost -> buyer USD price.
 *
 * CONFIRMED DESIGN, not guessed: every fee is RMB-denominated and applied
 * in `sort_order` sequence against a RUNNING TOTAL — standard
 * international-trade "landed cost" buildup (cost -> + fee -> + next fee
 * against the NEW running total -> ...), not simple percentages of the
 * original cost stacked independently. A single RMB->USD conversion
 * happens once, at the very end, to avoid intermediate currency-mixing
 * bugs.
 *
 * This is called LIVE by the catalog module on every browse/view (a fee
 * or FX-rate change is reflected immediately, confirmed as the wanted
 * behavior) and by the cart module when displaying cart contents. The
 * order module also calls it live, but at the moment of order placement
 * — the resulting number gets written into the real
 * order_line_items.unit_price snapshot column (migration 001), which is
 * deliberately NOT recalculated after that point. See migration 014's
 * header comment for why locking at order placement is the correct
 * choice, not an oversight.
 */

const SHIPPING_VOLUMETRIC_DIVISOR = 5000; // industry-standard air-freight divisor (cm^3 per kg)

// Shipping from Delivery Rules (patch-delivery-prices): the buyer's country (given, else the current request's buyer, else the fallback country) and the
// supplier's warehouse country (given, else looked up from the supplier, cached for 5 minutes).
const supplierCountries = new Map();
async function warehouseCountryOf(supplierId) {
  if (!supplierId) return null;
  const hit = supplierCountries.get(supplierId);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.country;
  const { rows } = await db.query('SELECT country FROM suppliers WHERE id = $1', [supplierId]);
  const country = rows[0] ? rows[0].country : null;
  supplierCountries.set(supplierId, { country, at: Date.now() });
  return country;
}
async function destinationFor(given) {
  if (given) return String(given).toUpperCase();
  const { currentDestinationIsoCode } = require('../shared/requestContext');
  const fromRequest = await currentDestinationIsoCode();
  if (fromRequest) return fromRequest;
  const { getDeliverySettings } = require('../deliveryEstimate/settings');
  return (await getDeliverySettings()).fallbackCountryIso || 'JO';
}

/**
 * The real, honest FX rate lookup. There is NO live-rate API configured
 * in this environment — same category of external dependency as the
 * payment gateways (Stripe/APS/PayPal), which also have no real
 * credentials here. `fetchLiveRate` is a clearly-marked stub for exactly
 * where a real provider (e.g. exchangerate-api.com, Open Exchange Rates)
 * would be wired in later.
 *
 * What actually powers the calculation TODAY, and is fully real and
 * functional right now: a manually-set admin rate in `fx_rates`, updated
 * via PATCH /pricing/fx-rate. This isn't a placeholder that does
 * nothing — it's a real, working exchange rate the system genuinely
 * uses, just not sourced from a live API yet.
 */
async function fetchLiveRate(pair) {
  // STUB: replace with a real provider call once an API key exists.
  // Deliberately throws rather than silently returning a made-up number
  // — see getFxRate's fallback below for what actually happens today.
  throw new Error(`Live FX rate provider not configured for ${pair}`);
}

async function getFxRate(pair) {
  try {
    const liveRate = await fetchLiveRate(pair);
    return { rate: liveRate, source: 'live' };
  } catch (err) {
    const { rows } = await db.query('SELECT rate, source, updated_at FROM fx_rates WHERE currency_pair = $1', [pair]);
    if (rows.length === 0) {
      throw new Error(`No FX rate configured for ${pair} — set one via PATCH /pricing/fx-rate first`);
    }
    return { rate: Number(rows[0].rate), source: rows[0].source, updatedAt: rows[0].updated_at };
  }
}

/**
 * Real industry-standard volumetric weight: chargeable weight is the
 * GREATER of actual weight and a dimensional-weight estimate, since a
 * large-but-light box still takes up real cargo space. Deliberately
 * simple (a single fixed divisor, one flat rate) — a placeholder for a
 * more sophisticated shipping equation to be designed later, not
 * pretending to be the final answer.
 */
function chargeableWeightKg({ weightKg, lengthCm, widthCm, heightCm }) {
  const volumetricKg = (lengthCm * widthCm * heightCm) / SHIPPING_VOLUMETRIC_DIVISOR;
  return Math.max(weightKg, volumetricKg);
}

/**
 * Computes the real buyer-facing USD price from a supplier's RMB cost
 * and the product's real shipping dimensions, applying every active fee
 * component in sequence. Returns a full breakdown (not just the final
 * number) — a money calculation should be auditable, not a black box.
 */
// patch-supplier-currency: supplierCurrency is the currency the supplier typed the price in (CNY, SAR or TRY; none: CNY). A SAR or TRY price
// is turned into RMB first (shared/supplierCurrency.js: the day's rates plus the safety margin); everything after that is as before.
async function calculateBuyerPriceUsd({ supplierCostCny, supplierCurrency, weightKg, lengthCm, widthCm, heightCm, destinationIsoCode, warehouseCountry, supplierId }) {
  if (supplierCostCny == null || supplierCostCny <= 0) {
    throw new Error('supplierCostCny must be a positive number');
  }
  await checkSellRule({ supplierId, warehouseCountry, destinationIsoCode });      // patch-sell-rules: where suppliers sell
  // patch-one-price-formula: every supplier, in every country, is priced the same way: its price in RMB, the fees in order, shipping from
  // Delivery Rules (by the supplier's country, the fee weight and the buyer's country). Local sales and Saudi -> Gulf are no longer used.

  // patch-simple-shipping: shipping is added after the fees. Two running totals: the part (supplier cost, flat fees, every % fee) and the
  // shipping (the Delivery Rules price x the fee weight); a % fee counts the shipping too only when its "also on shipping" is on (the payment
  // gateway fee by default). The buyer price is the part + the shipping. With every fee on shipping it is the same as before.
  const { rows: components } = await db.query(
    'SELECT id, name, type, value, on_shipping, by_country FROM pricing_fee_components WHERE is_active = true ORDER BY sort_order ASC'      // patch-fee-by-country: + by_country
  );
  // patch-fee-by-country: a fee with another value for this supplier's country (Fee components > "＋ Different for a supplier country") uses it
  let supplierIso = null;
  if (components.some((c) => c.by_country && Object.keys(c.by_country).length)) {
    const { isoCodeForName } = require('../shared/countries');
    supplierIso = isoCodeForName(warehouseCountry || (await warehouseCountryOf(supplierId))) || null;
  }
  for (const c of components) {
    const own = supplierIso && c.by_country ? c.by_country[supplierIso] : undefined;
    if (own !== undefined && own !== null && Number.isFinite(Number(own))) { c.defaultValue = Number(c.value); c.value = Number(own); c.forSupplierCountry = supplierIso; }
  }
  let runningTotalCny = Number(supplierCostCny);
  let shippingCny = 0;      // patch-simple-shipping: the shipping with the fees that count it
  const breakdown = [];
  if (supplierCurrency && supplierCurrency !== 'CNY') {
    const { toCny, MissingRateError } = require('../shared/supplierCurrency');
    try { runningTotalCny = await toCny(supplierCostCny, supplierCurrency); } catch (err) {
      if (err instanceof MissingRateError) throw new MissingShippingDataError(err.message);      // cannot be priced yet: skipped like a product without weight
      throw err;
    }
    breakdown.push({ step: `Supplier cost (${supplierCurrency} ${Number(supplierCostCny).toFixed(2)}, in RMB at the day's rate + margin)`, amountCny: runningTotalCny, runningTotalCny, supplierCurrency, supplierAmount: Number(supplierCostCny) });
  } else breakdown.push({ step: 'Supplier cost (RMB)', amountCny: runningTotalCny, runningTotalCny });

  for (const c of components) {
    let feeAmountCny;
    let shippingInfo = null;
    let parts = null;      // patch-simple-shipping: what the % fee took on the part and on the shipping
    if (c.type === 'percentage') {
      const partCny = runningTotalCny * (Number(c.value) / 100);
      const onShipCny = c.on_shipping ? shippingCny * (Number(c.value) / 100) : 0;
      feeAmountCny = partCny + onShipCny;
      parts = { partCny: Number(partCny.toFixed(4)), shippingCny: Number(onShipCny.toFixed(4)), onShipping: Boolean(c.on_shipping) };
      runningTotalCny += partCny; shippingCny += onShipCny;
      breakdown.push({ step: c.name, type: c.type, feeType: c.type, ...parts, ...(c.forSupplierCountry ? { forSupplierCountry: c.forSupplierCountry, value: c.value, defaultValue: c.defaultValue } : { value: Number(c.value) }), amountCny: Number(feeAmountCny.toFixed(4)), runningTotalCny: Number((runningTotalCny + shippingCny).toFixed(4)) });
      continue;
    } else if (c.type === 'flat') {
      feeAmountCny = Number(c.value);
    } else if (c.type === 'shipping_volumetric') {
      if (weightKg == null || lengthCm == null || widthCm == null || heightCm == null) {
        throw new MissingShippingDataError(`Cannot apply shipping fee "${c.name}" — product is missing weight/dimensions`);
      }
      const chargeable = chargeableWeightKg({ weightKg, lengthCm, widthCm, heightCm });
      feeAmountCny = Number(c.value) * chargeable;
    } else if (c.type === 'shipping_rules') {
      // the rule that fits this product, for the buyer's country (Delivery Rules > How it works, step 5)
      if (weightKg == null || lengthCm == null || widthCm == null || heightCm == null) {
        throw new MissingShippingDataError(`Cannot apply shipping fee "${c.name}" — product is missing weight/dimensions`);
      }
      const { shippingQuote } = require('../deliveryEstimate/engine');
      const dest = await destinationFor(destinationIsoCode);
      const from = warehouseCountry || (await warehouseCountryOf(supplierId));
      const q = await shippingQuote({ weightKg, lengthCm, widthCm, heightCm, warehouseCountry: from, destinationIsoCode: dest });
      if (!q.ok) throw new MissingShippingDataError(`Cannot apply shipping fee "${c.name}" — no delivery rule fits this product and no general shipping price is set`);
      feeAmountCny = q.amountCny;
      shippingInfo = { destinationIsoCode: dest, warehouseCountry: from, rateCnyPerKg: q.rateCnyPerKg, chargeableKg: Number(q.chargeableKg.toFixed(3)), matched: q.matched, ruleIndex: q.ruleIndex, countryPrice: q.countryPrice, minimumApplied: q.minimumApplied };
    } else {
      continue; // unknown type — skip rather than crash a live catalog request
    }
    const isShip = c.type === 'shipping_rules' || c.type === 'shipping_volumetric';      // patch-simple-shipping: shipping goes to its own total
    if (isShip) shippingCny += feeAmountCny; else runningTotalCny += feeAmountCny;
    // a shipping line keeps the type 'shipping_volumetric' in the breakdown: orders, free-shipping promo codes and parcel costs count shipping by it
    breakdown.push({ step: c.name, type: c.type === 'shipping_rules' ? 'shipping_volumetric' : c.type, feeType: c.type, ...(shippingInfo ? { shipping: shippingInfo } : {}), ...(c.forSupplierCountry ? { forSupplierCountry: c.forSupplierCountry, value: c.value, defaultValue: c.defaultValue } : {}),      // patch-fee-by-country
      amountCny: Number(feeAmountCny.toFixed(4)), runningTotalCny: Number((runningTotalCny + shippingCny).toFixed(4)) });
  }

  runningTotalCny += shippingCny;      // patch-simple-shipping: the part + the shipping
  const { rate: fxRate, source: fxSource } = await getFxRate('CNY_USD');
  const buyerPriceUsd = runningTotalCny * fxRate;

  return {
    buyerPriceUsd: Number(buyerPriceUsd.toFixed(2)),
    landedCostCny: Number(runningTotalCny.toFixed(4)),
    fxRate,
    fxSource,
    breakdown,
  };
}

// patch-local-sales (Financial > Pricing > Local sales): the supplier's country has Local sales ON. Its products are sold only to buyers in that
// country: another country gets NotSoldHereError (the product is hidden from them, like a product that cannot be priced). With no buyer at all
// (a background check), it is priced for a buyer in the supplier's own country, the only buyers who can order it.
// patch-sell-rules: Delivery Rules > Where suppliers sell. A buyer country not chosen for the supplier's country: not sold there (the same
// error as Local sales: lists leave the product out, its page says "Not delivered to ...", the basket shows it greyed). No buyer country
// (a background check) or no rule for that supplier country: as before.
async function checkSellRule({ supplierId, warehouseCountry, destinationIsoCode }) {
  let dest = destinationIsoCode ? String(destinationIsoCode).toUpperCase() : null;
  if (!dest) {
    const { currentDestinationIsoCode } = require('../shared/requestContext');
    dest = await currentDestinationIsoCode().catch(() => null);
  }
  if (!dest) return;
  const from = warehouseCountry || (await warehouseCountryOf(supplierId));
  const to = await require('../deliveryRules/sellRules').sellsTo(from);
  if (!to || to.includes(dest)) return;
  throw Object.assign(new NotSoldHereError(`Not sold to ${dest} (Where suppliers sell: ${from})`), { country: dest, soldTo: to });
}

async function localRouteFor({ supplierId, warehouseCountry, destinationIsoCode }) {
  const { enabledRuleFor } = require('../localSales/rules');
  const from = warehouseCountry || (await warehouseCountryOf(supplierId));
  const rule = await enabledRuleFor(from);
  if (!rule) return null;
  let dest = destinationIsoCode ? String(destinationIsoCode).toUpperCase() : null;
  if (!dest) {
    const { currentDestinationIsoCode } = require('../shared/requestContext');
    dest = await currentDestinationIsoCode();
  }
  if (dest && dest !== rule.isoCode) {
    // patch-gulf-route: a buyer in a country this supplier country sells to (Financial > Pricing > Saudi → Gulf) gets the export price
    const exp = await require('../localSales/exportRoutes').enabledExportFor(rule.isoCode, dest);
    if (exp) return { ...rule, exportTo: exp };
    throw Object.assign(new NotSoldHereError(`Sold only to buyers in ${rule.countryName} (Local sales)`), { country: dest, soldTo: [rule.isoCode] });      // patch-sell-rules: where it is sold
  }
  return rule;
}

// US dollars to `currency` (the store's rate, fx_rates USD_<currency>): prices inside LEAP stay in dollars.
async function usdTo(currency) {
  const { rows } = await db.query('SELECT rate FROM fx_rates WHERE currency_pair = $1', [`USD_${currency}`]);
  const rate = rows[0] ? Number(rows[0].rate) : 0;
  if (!(rate > 0)) throw new MissingShippingDataError(`No exchange rate for ${currency} yet: set it in Countries & Currencies`);
  return rate;
}

async function priceLocally(rule, { supplierCostCny, supplierCurrency, weightKg, lengthCm, widthCm, heightCm }) {
  if (weightKg == null || lengthCm == null || widthCm == null || heightCm == null) {
    throw new MissingShippingDataError('Cannot work out the local delivery: the product is missing weight/dimensions');
  }
  const { localPrice } = require('../localSales/price');
  const { getDeliverySettings } = require('../deliveryEstimate/settings');
  const usdToLocal = await usdTo(rule.currency);
  // the supplier's price in the country's money: as typed when it is the same money, else at the day's rates plus the safety margin
  const typed = Number(supplierCostCny);
  const cur = supplierCurrency || 'CNY';
  let supplierAmount = typed;
  if (cur !== rule.currency) {
    const { rates, MissingRateError } = require('../shared/supplierCurrency');
    const { usd, margin } = await rates();
    if (!(usd[cur] > 0)) throw new MissingShippingDataError(new MissingRateError(cur).message);
    supplierAmount = typed * usd[cur] * usdToLocal * (1 + margin / 100);
  }
  const divisor = Number((await getDeliverySettings()).volumetricDivisor) || SHIPPING_VOLUMETRIC_DIVISOR;
  const chargeableKg = Math.max(Number(weightKg), (Number(lengthCm) * Number(widthCm) * Number(heightCm)) / divisor);
  const p = localPrice(rule, { supplierAmount, chargeableKg });
  // the same shape as the China breakdown (amounts in the country's money): orders and free-shipping codes find the delivery by type 'shipping_volumetric'
  let running = 0;
  const breakdown = p.lines.map((l) => {
    running += l.amount;
    return { step: l.step, type: l.kind === 'shipping' ? 'shipping_volumetric' : l.kind === 'supplier' ? 'supplier' : l.kind, amountCny: l.amount, runningTotalCny: Number(running.toFixed(4)), currency: rule.currency };
  });
  return {
    buyerPriceUsd: Number((p.total / usdToLocal).toFixed(4)),
    landedCostCny: p.total,
    fxRate: 1 / usdToLocal,      // the amounts above times this are US dollars
    fxSource: 'local',
    breakdown,
    local: { isoCode: rule.isoCode, currency: rule.currency, total: p.total, supplierAmount: p.supplierAmount, delivery: p.delivery, daysMin: rule.daysMin, daysMax: rule.daysMax },
  };
}

// patch-gulf-route: the export price (Financial > Pricing > Saudi → Gulf): worked out in the supplier country's money (SAR), rounded up in the
// buyer's money (KWD, AED...), and given in US dollars like every price inside LEAP. The breakdown is in SAR (fxRate turns it into dollars).
async function priceForExport(rule, { supplierCostCny, supplierCurrency, weightKg, lengthCm, widthCm, heightCm }) {
  if (weightKg == null || lengthCm == null || widthCm == null || heightCm == null) {
    throw new MissingShippingDataError('Cannot work out the shipping: the product is missing weight/dimensions');
  }
  const { route, country } = rule.exportTo;
  const { exportPrice } = require('../localSales/exportRoutes');
  const { getDeliverySettings } = require('../deliveryEstimate/settings');
  const usdFrom = await usdTo(route.currency);
  const usdBuyer = await usdTo(country.currency);
  const typed = Number(supplierCostCny);
  const cur = supplierCurrency || 'CNY';
  let supplierAmount = typed;
  if (cur !== route.currency) {
    const { rates, MissingRateError } = require('../shared/supplierCurrency');
    const { usd, margin } = await rates();
    if (!(usd[cur] > 0)) throw new MissingShippingDataError(new MissingRateError(cur).message);
    supplierAmount = typed * usd[cur] * usdFrom * (1 + margin / 100);
  }
  const divisor = Number((await getDeliverySettings()).volumetricDivisor) || SHIPPING_VOLUMETRIC_DIVISOR;
  const chargeableKg = Math.max(Number(weightKg), (Number(lengthCm) * Number(widthCm) * Number(heightCm)) / divisor);
  const p = exportPrice(route, country, { supplierAmount, chargeableKg, usdFrom, usdTo: usdBuyer });
  let running = 0;
  const breakdown = p.lines.map((l) => {
    running += l.amount;
    return { step: l.step, type: l.kind === 'shipping' ? 'shipping_volumetric' : l.kind === 'supplier' ? 'supplier' : l.kind, amountCny: l.amount, runningTotalCny: Number(running.toFixed(4)), currency: route.currency };
  });
  return {
    buyerPriceUsd: Number((p.totalTo / usdBuyer).toFixed(4)),
    landedCostCny: p.totalFrom,
    fxRate: 1 / usdFrom,      // the amounts above times this are US dollars
    fxSource: 'export',
    breakdown,
    local: { isoCode: rule.isoCode, currency: route.currency, total: p.totalFrom, supplierAmount: p.net, delivery: p.shipping, daysMin: country.daysMin, daysMax: country.daysMax,
      exportTo: country.toIso, buyerCurrency: country.currency, buyerTotal: p.totalTo },
  };
}

// The product has no weight and size to work the shipping fee from (neither its own nor its part's). Its own class, so a caller can tell "this product cannot be
// priced" (skip it, say which one) from a real bug (fail loudly).
class MissingShippingDataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MissingShippingDataError';
    this.code = 'missing_shipping_data';
  }
}

// patch-local-sales: a local supplier's product asked for from another country. A MissingShippingDataError, so every list, page, cart and order
// already leaves it out the same way.
class NotSoldHereError extends MissingShippingDataError {
  constructor(message) { super(message); this.name = 'NotSoldHereError'; this.code = 'not_sold_here'; }
}

module.exports = { calculateBuyerPriceUsd, getFxRate, chargeableWeightKg, SHIPPING_VOLUMETRIC_DIVISOR, MissingShippingDataError, NotSoldHereError, warehouseCountryOf, destinationFor };      // patch-fast-delivery: + warehouseCountryOf, destinationFor
