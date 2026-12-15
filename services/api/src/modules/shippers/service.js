// patch-shippers (migration 206; confirmed with the person via mockup): Admin > Payouts > 🚚 Shippers.
//   A shipper is registered for ONE country:
//     hub    an inspection hub: it pays the carriers itself; Leap pays it back what it entered for each parcel (the Shipping cost step),
//            once the cost is cleared or approved and the parcel is shipped to the buyer
//     local  a local delivery company: its drivers deliver with the courier page; Leap pays per parcel delivered with the buyer's code,
//            by a weight price list, and (if a fee is set) per failed delivery try
//   Statements are made by themselves at the end of each period (daily / weekly Sat-Fri / monthly, Riyadh time). A statement holds every
//   parcel not paid yet up to the end of its period (from the shipper's "pay from" day): a line removed by an admin goes to the next one.
//   Paying: one admin prepares, ANOTHER approves, then it is marked paid with the bank reference (and a receipt); the shipper is told.
//   A parcel (or failed try) is on one live line only (a unique index), so it is never paid twice.
const db = require('../../../db/pool');

class ShipperError extends Error { constructor(message, status = 400, code) { super(message); this.status = status; this.code = code; } }

const COUNTRIES = [
  ['China', 'CNY'], ['Saudi Arabia', 'SAR'], ['Jordan', 'JOD'], ['UAE', 'AED'], ['Kuwait', 'KWD'], ['Qatar', 'QAR'], ['Bahrain', 'BHD'],
  ['Oman', 'OMR'], ['Egypt', 'EGP'], ['Turkey', 'TRY'],
];
const SCHEDULES = ['daily', 'weekly', 'monthly'];
const TZ = 'Asia/Riyadh';
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const clean = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// ---- the weight price list: [[upToKg, price], ...] ascending; above the last band: + extra per started kg
function readBands(input) {
  if (!Array.isArray(input) || input.length === 0) throw new ShipperError('Add at least one weight band.', 400, 'bands');
  if (input.length > 12) throw new ShipperError('At most 12 weight bands.', 400, 'bands');
  const bands = input.map((b) => [Number(Array.isArray(b) ? b[0] : b && b.upToKg), Number(Array.isArray(b) ? b[1] : b && b.price)]);
  let last = 0;
  for (const [kg, price] of bands) {
    if (!(kg > last) || kg > 1000) throw new ShipperError('Each band must be heavier than the one before it (in kg).', 400, 'bands');
    if (!(price >= 0) || price > 100000) throw new ShipperError('Each band needs a price of 0 or more.', 400, 'bands');
    last = kg;
  }
  return bands.map(([kg, p]) => [r2(kg), r2(p)]);
}
function priceFor(kg, bands, extra) {
  const w = Number(kg) || 0;
  const band = bands.find(([upTo]) => w <= upTo + 1e-9);
  if (band) return r2(band[1]);
  const [lastKg, lastPrice] = bands[bands.length - 1];
  return r2(lastPrice + Math.ceil(w - lastKg - 1e-9) * Number(extra || 0));
}

const mask = (acc) => (acc ? `···· ${String(acc).replace(/\s+/g, '').slice(-4)}` : null);
function dto(s, { fullAccount = false } = {}) {
  return {
    id: s.id, kind: s.kind, name: s.name, country: s.country, currency: s.currency, schedule: s.schedule,
    hubId: s.hub_id || null, hubName: s.hub_name || null, driverCompany: s.driver_company || null, drivers: s.drivers === undefined ? undefined : Number(s.drivers || 0),
    contactName: s.contact_name || null, email: s.email || null, bankName: s.bank_name || null,
    account: fullAccount ? s.account || null : mask(s.account),
    weightBands: (typeof s.weight_bands === 'string' ? JSON.parse(s.weight_bands) : s.weight_bands || []).map(([kg, p]) => [Number(kg), Number(p)]),
    extraPerKg: Number(s.extra_per_kg || 0), failedTryFee: Number(s.failed_try_fee || 0),
    payFrom: s.pay_from ? String(s.pay_from instanceof Date ? s.pay_from.toISOString() : s.pay_from).slice(0, 10) : null,
    active: s.active, createdAt: s.created_at,
    owed: s.owed === undefined ? undefined : r2(s.owed || 0), openStatements: s.open_statements === undefined ? undefined : Number(s.open_statements || 0),
  };
}

async function validate(q, input, existing) {
  const cur = existing || {};
  const kind = existing ? existing.kind : input.kind;
  if (!['hub', 'local'].includes(kind)) throw new ShipperError('Choose the kind: an inspection hub or a local delivery company.', 400, 'kind');
  const name = clean(input.name ?? cur.name);
  if (!name) throw new ShipperError('Enter the name.', 400, 'name');
  const country = clean(input.country ?? cur.country);
  const c = COUNTRIES.find(([n]) => n === country);
  if (!c) throw new ShipperError('Choose the country.', 400, 'country');
  const schedule = input.schedule ?? cur.schedule ?? 'weekly';
  if (!SCHEDULES.includes(schedule)) throw new ShipperError('Choose how often it is paid: daily, weekly or monthly.', 400, 'schedule');
  const email = clean(input.email ?? cur.email ?? '', 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ShipperError('Enter a valid email for the statements.', 400, 'email');
  const bankName = clean(input.bankName ?? cur.bank_name ?? '');
  const account = clean(input.account ?? cur.account ?? '', 80);
  if (!bankName || !account) throw new ShipperError('Enter the bank (or Alipay) and the account / IBAN.', 400, 'bank');
  const out = { kind, name, country, currency: c[1], schedule, email: email || null, bankName, account, contactName: clean(input.contactName ?? cur.contact_name ?? '') || null };
  if (kind === 'hub') {
    const hubId = clean(input.hubId ?? cur.hub_id ?? '', 60);
    const { rows } = await q.query('SELECT id FROM hubs WHERE id = $1', [hubId]);
    if (!rows.length) throw new ShipperError('Choose the hub it pays the carriers for.', 400, 'hub');
    Object.assign(out, { hubId, driverCompany: null, bands: [], extra: 0, fail: 0 });
  } else {
    const driverCompany = clean(input.driverCompany ?? cur.driver_company ?? '');
    if (!driverCompany) throw new ShipperError('Enter the company name its drivers use on the courier page (Hubs › Delivery drivers).', 400, 'company');
    const bands = readBands(input.weightBands ?? (cur.weight_bands ? (typeof cur.weight_bands === 'string' ? JSON.parse(cur.weight_bands) : cur.weight_bands) : null));
    const extra = Number(input.extraPerKg ?? cur.extra_per_kg ?? 0);
    const fail = Number(input.failedTryFee ?? cur.failed_try_fee ?? 0);
    if (!(extra >= 0) || extra > 10000) throw new ShipperError('The price per extra kg must be 0 or more.', 400, 'extra');
    if (!(fail >= 0) || fail > 10000) throw new ShipperError('The failed-try fee must be 0 or more.', 400, 'fail');
    Object.assign(out, { hubId: null, driverCompany, bands, extra: r2(extra), fail: r2(fail) });
  }
  if (input.payFrom !== undefined && input.payFrom !== null && input.payFrom !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.payFrom))) throw new ShipperError('"Pay from" must be a date (YYYY-MM-DD).', 400, 'pay_from');
    out.payFrom = String(input.payFrom);
  }
  return out;
}

const LIST_SQL = `
  SELECT s.*, h.name AS hub_name,
         (SELECT COUNT(*) FROM delivery_drivers d WHERE s.kind = 'local' AND lower(trim(d.company)) = lower(trim(s.driver_company)) AND d.disabled_at IS NULL) AS drivers,
         (SELECT COALESCE(SUM(st.total), 0) FROM shipper_statements st WHERE st.shipper_id = s.id AND st.status <> 'paid') AS owed,
         (SELECT COUNT(*) FROM shipper_statements st WHERE st.shipper_id = s.id AND st.status <> 'paid') AS open_statements
  FROM shippers s LEFT JOIN hubs h ON h.id = s.hub_id`;

async function list() {
  const { rows } = await db.query(`${LIST_SQL} ORDER BY s.country, s.name`);
  return rows.map((s) => dto(s));
}
async function one(id) {
  const { rows } = await db.query(`${LIST_SQL} WHERE s.id = $1`, [id]);
  if (!rows.length) throw new ShipperError('Shipper not found', 404);
  return rows[0];
}
async function options() {
  const { rows: hubs } = await db.query('SELECT h.id, h.name, (SELECT s.id FROM shippers s WHERE s.kind = \'hub\' AND s.hub_id = h.id) AS shipper_id FROM hubs h ORDER BY h.name');
  const { rows: companies } = await db.query("SELECT trim(company) AS company, COUNT(*) AS drivers FROM delivery_drivers WHERE company IS NOT NULL AND trim(company) <> '' AND disabled_at IS NULL GROUP BY trim(company) ORDER BY 1");
  return {
    countries: COUNTRIES.map(([name, currency]) => ({ name, currency })), schedules: SCHEDULES,
    hubs: hubs.map((h) => ({ id: h.id, name: h.name, taken: Boolean(h.shipper_id) })),
    driverCompanies: companies.map((c) => ({ name: c.company, drivers: Number(c.drivers) })),
  };
}

function uniqueProblem(err) {
  if (err && (err.code === '23505' || /duplicate key/.test(err.message || ''))) {
    if (/one_per_hub/.test(err.constraint || err.message)) return new ShipperError('That hub already has a shipper.', 409, 'hub_taken');
    if (/one_company_per_country/.test(err.constraint || err.message)) return new ShipperError('That delivery company is already registered for this country.', 409, 'company_taken');
  }
  return err;
}

async function create(input, adminId) {
  const v = await validate(db, input || {}, null);
  try {
    const { rows } = await db.query(
      `INSERT INTO shippers (kind, name, country, currency, schedule, hub_id, driver_company, contact_name, email, bank_name, account, weight_bands, extra_per_kg, failed_try_fee,
         pay_from, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, COALESCE($15::date, (now() AT TIME ZONE '${TZ}')::date), $16, $16) RETURNING id`,
      [v.kind, v.name, v.country, v.currency, v.schedule, v.hubId, v.driverCompany, v.contactName, v.email, v.bankName, v.account, JSON.stringify(v.bands), v.extra, v.fail, v.payFrom || null, adminId || null]);
    return dto(await one(rows[0].id));
  } catch (err) { throw uniqueProblem(err); }
}

async function update(id, input, adminId) {
  const { rows: cur } = await db.query('SELECT * FROM shippers WHERE id = $1', [id]);
  if (!cur.length) throw new ShipperError('Shipper not found', 404);
  const v = await validate(db, input || {}, cur[0]);
  try {
    await db.query(
      `UPDATE shippers SET name = $2, country = $3, currency = $4, schedule = $5, hub_id = $6, driver_company = $7, contact_name = $8, email = $9, bank_name = $10, account = $11,
         weight_bands = $12::jsonb, extra_per_kg = $13, failed_try_fee = $14, pay_from = COALESCE($15::date, pay_from), updated_at = now(), updated_by = $16 WHERE id = $1`,
      [id, v.name, v.country, v.currency, v.schedule, v.hubId, v.driverCompany, v.contactName, v.email, v.bankName, v.account, JSON.stringify(v.bands), v.extra, v.fail, v.payFrom || null, adminId || null]);
  } catch (err) { throw uniqueProblem(err); }
  return dto(await one(id));
}

async function setActive(id, active, adminId) {
  const { rows } = await db.query('UPDATE shippers SET active = $2, updated_at = now(), updated_by = $3 WHERE id = $1 RETURNING id', [id, Boolean(active), adminId || null]);
  if (!rows.length) throw new ShipperError('Shipper not found', 404);
  return dto(await one(id));
}

module.exports = { ShipperError, COUNTRIES, SCHEDULES, TZ, r2, readBands, priceFor, dto, list, one, options, create, update, setActive };
