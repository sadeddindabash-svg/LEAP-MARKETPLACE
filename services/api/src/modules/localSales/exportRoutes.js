// patch-gulf-courier (migration 197): the supplier's VAT is always kept in the price (the supplier is paid exactly the price they typed), and the
// customs clearing fee is a shipping line (LEAP pays it to its courier with the shipping).
// patch-gulf-route (migration 196): Financial > Pricing > Saudi → Gulf. A supplier country with Local sales ON (Saudi Arabia) can also sell to
// the buyers of a few nearby countries (Kuwait, UAE, Bahrain, Qatar, Oman), each turned on by itself. Read (cached a minute), saved, and the price.
const db = require('../../../db/pool');

const TELL = ['every', 'daily', 'fail'];
const ROUND = [0, 0.5, 1];
class ExportRouteError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

const toCountry = (r) => ({
  toIso: r.to_iso, countryName: r.country_name, currency: r.currency_code, enabled: Boolean(r.enabled),
  firstKg: Number(r.first_kg), extraKg: Number(r.extra_kg), freeFrom: Number(r.free_from), daysMin: Number(r.days_min), daysMax: Number(r.days_max),
  vatPct: Number(r.vat_pct), dutyPct: Number(r.duty_pct), clearFee: Number(r.clear_fee),
});

let cache = null;
async function load() {
  if (cache && Date.now() - cache.at < 60 * 1000) return cache.routes;
  const { rows: settings } = await db.query(
    `SELECT s.*, u.name AS updated_by_name, l.enabled AS from_enabled, l.country_name AS from_name, l.currency_code AS from_currency, l.vat_pct AS from_vat_pct
     FROM export_route_settings s JOIN local_sale_rules l ON l.iso_code = s.from_iso LEFT JOIN users u ON u.id = s.updated_by`);
  const { rows: countries } = await db.query('SELECT * FROM export_route_countries ORDER BY sort, to_iso');
  const routes = settings.map((s) => ({
    fromIso: s.from_iso, fromName: s.from_name, fromEnabled: Boolean(s.from_enabled), currency: s.from_currency, fromVatPct: Number(s.from_vat_pct),
    exportVatOff: false, commissionPct: Number(s.commission_pct), payFeePct: Number(s.pay_fee_pct), roundStep: Number(s.round_step), tell: s.tell,
    updatedAt: s.updated_at || null, updatedByName: s.updated_by_name || null,
    countries: countries.filter((c) => c.from_iso === s.from_iso).map(toCountry),
  }));
  cache = { at: Date.now(), routes };
  return routes;
}
function forget() { cache = null; }

async function getRoute(fromIso) {
  return (await load()).find((r) => r.fromIso === String(fromIso || '').toUpperCase()) || null;
}

/** The route from a supplier country to a buyer country, when both are ON: { route, country }, else null. */
async function enabledExportFor(fromIso, toIso) {
  if (!fromIso || !toIso) return null;
  const route = await getRoute(fromIso);
  if (!route || !route.fromEnabled) return null;
  const country = route.countries.find((c) => c.enabled && c.toIso === String(toIso).toUpperCase());
  return country ? { route, country } : null;
}

function num(v, name, min, max) {
  const x = Number(v);
  if (v === '' || v == null || !Number.isFinite(x) || x < min || x > max) throw new ExportRouteError(`${name} must be between ${min} and ${max}.`);
  return Math.round(x * 100) / 100;
}

/** Saves the route's numbers and every country's, after checking all of them. */
async function saveRoute(fromIso, body, adminId) {
  const route = await getRoute(fromIso);
  if (!route) throw new ExportRouteError('Unknown route.', 404);
  const b = body || {};
  const roundStep = Number(b.roundStep);
  if (!ROUND.includes(roundStep)) throw new ExportRouteError('Round the price: 0 (no rounding), 0.5 or 1.');
  if (!TELL.includes(b.tell)) throw new ExportRouteError('What you are told: every, daily or fail.');
  const s = { exportVatOff: false, commissionPct: num(b.commissionPct, 'LEAP commission', 0, 50), payFeePct: num(b.payFeePct, 'Card payment fee', 0, 10) };
  const given = Array.isArray(b.countries) ? b.countries : [];
  const rows = route.countries.map((c) => {
    const x = given.find((g) => g && String(g.toIso).toUpperCase() === c.toIso);
    if (!x) throw new ExportRouteError(`${c.countryName} is missing.`);
    const label = (t) => `${c.countryName}: ${t}`;
    const v = {
      toIso: c.toIso, enabled: x.enabled === true,
      firstKg: num(x.firstKg, label('first kg'), 0, 100000), extraKg: num(x.extraKg, label('each extra kg'), 0, 100000), freeFrom: num(x.freeFrom, label('free from'), 0, 10000000),
      daysMin: Math.round(num(x.daysMin, label('delivery days from'), 1, 30)), daysMax: Math.round(num(x.daysMax, label('delivery days to'), 1, 30)),
      vatPct: num(x.vatPct, label('VAT'), 0, 30), dutyPct: num(x.dutyPct, label('customs duty'), 0, 30), clearFee: num(x.clearFee, label('clearing fee'), 0, 100000),
    };
    if (v.daysMin > v.daysMax) throw new ExportRouteError(label('the delivery days "from" must not be more than "to".'));
    return v;
  });
  await db.query(
    `UPDATE export_route_settings SET export_vat_off = $2, commission_pct = $3, pay_fee_pct = $4, round_step = $5, tell = $6, updated_at = now(), updated_by = $7 WHERE from_iso = $1`,
    [route.fromIso, s.exportVatOff, s.commissionPct, s.payFeePct, roundStep, b.tell, adminId || null]);
  for (const v of rows) {
    await db.query(
      `UPDATE export_route_countries SET enabled = $3, first_kg = $4, extra_kg = $5, free_from = $6, days_min = $7, days_max = $8, vat_pct = $9, duty_pct = $10, clear_fee = $11
       WHERE from_iso = $1 AND to_iso = $2`,
      [route.fromIso, v.toIso, v.enabled, v.firstKg, v.extraKg, v.freeFrom, v.daysMin, v.daysMax, v.vatPct, v.dutyPct, v.clearFee]);
  }
  forget();
  return getRoute(route.fromIso);
}

const r4 = (n) => Math.round(n * 10000) / 10000;

/**
 * The price of an export sale. Amounts in the supplier country's money (SAR) except the rounding, which is done in the buyer's money.
 *   supplierAmount: the supplier's price in SAR (as typed, with VAT); chargeableKg: the bigger of the weight and the size weight;
 *   usdFrom / usdTo: 1 US dollar in SAR / in the buyer's money (the store's rates).
 * Returns { totalFrom, totalTo, lines: [{ step, kind, amount }], net, shipping }: lines in SAR, the last one the rounding (in SAR).
 */
function exportPrice(route, country, { supplierAmount, chargeableKg, usdFrom, usdTo }) {
  const net = route.exportVatOff ? supplierAmount / (1 + route.fromVatPct / 100) : supplierAmount;
  const commission = net * route.commissionPct / 100;
  const free = country.freeFrom > 0 && net >= country.freeFrom - 1e-9;
  const kg = Math.max(0, Number(chargeableKg) || 0);
  const shipping = free ? 0 : country.firstKg + Math.max(0, Math.ceil(kg - 1 - 1e-9)) * country.extraKg;
  const duty = net * country.dutyPct / 100;
  const vat = (net + commission + shipping + duty) * country.vatPct / 100;
  const clear = country.clearFee;
  const sub = net + commission + shipping + duty + vat + clear;
  const payFee = sub * route.payFeePct / 100;
  const totalFromRaw = sub + payFee;
  const toRaw = (totalFromRaw / usdFrom) * usdTo;
  const totalTo = route.roundStep > 0 ? Math.ceil(toRaw / route.roundStep - 1e-9) * route.roundStep : toRaw;
  const roundingFrom = ((totalTo - toRaw) / usdTo) * usdFrom;
  const cur = route.currency;
  const lines = [
    { step: route.exportVatOff ? `Supplier price (${cur}, ${route.fromVatPct}% VAT taken off for export)` : `Supplier price (${cur}, with VAT)`, kind: 'supplier', amount: r4(net) },
    { step: `LEAP commission ${route.commissionPct}%`, kind: 'percentage', amount: r4(commission) },
    { step: free ? `Shipping to ${country.countryName} (free)` : `Shipping to ${country.countryName} (${Number(kg.toFixed(3))} kg)`, kind: 'shipping', amount: r4(shipping) },
  ];
  if (country.dutyPct > 0) lines.push({ step: `Customs duty ${country.dutyPct}%`, kind: 'percentage', amount: r4(duty) });
  if (country.vatPct > 0) lines.push({ step: `VAT in ${country.countryName} ${country.vatPct}%`, kind: 'percentage', amount: r4(vat) });
  if (clear > 0) lines.push({ step: 'Customs clearing fee', kind: 'shipping', amount: r4(clear) });      // patch-gulf-courier: paid to the courier, like the shipping
  lines.push({ step: `Card payment fee ${route.payFeePct}%`, kind: 'percentage', amount: r4(payFee) });
  if (roundingFrom > 1e-9) lines.push({ step: `Rounded up to ${route.roundStep} ${country.currency}`, kind: 'flat', amount: r4(roundingFrom) });
  return { totalFrom: r4(totalFromRaw + roundingFrom), totalTo: r4(totalTo), lines, net: r4(net), shipping: r4(shipping), free };
}

module.exports = { load, getRoute, enabledExportFor, saveRoute, exportPrice, forget, ExportRouteError };
