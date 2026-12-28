// patch-old-customers: turns the old LEAP website's contact export (Odoo "Contact (res.partner)" .xlsx) into customers for the new LEAP
// (design confirmed with the person via mockup). Only people with all four: email, phone, name and an address. No orders, no garage,
// no passwords. Pure: no database, so it is tested on its own (oldCustomers.test.js).
const { COUNTRIES, isoCodeForName } = require('../shared/countries');

const MAX_ADDRESSES = 3;      // the address book holds 3 (addresses/routes.js)
const EMAIL = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;
const TYPO = /@(gmail|hotmail|yahoo|outlook|icloud)\.(con|cmo|co|om|cm)$/i;
const BOT = /@storebotmail\.joonix\.net$/i;      // Google's test shopper (Merchant Center), not a customer
// the old site's country names that the new list writes differently
const RENAME = { 'russian federation': 'Russia', "côte d'ivoire": 'Ivory Coast', "cote d'ivoire": 'Ivory Coast', 'saint lucia': 'St. Lucia' };
// country calling codes, by ISO code
const DIAL = {
  SA: '966', AE: '971', KW: '965', QA: '974', BH: '973', OM: '968', JO: '962', EG: '20', IQ: '964', LB: '961', SY: '963', YE: '967', PS: '970',
  MA: '212', DZ: '213', TN: '216', LY: '218', SD: '249', SS: '211', US: '1', CA: '1', BM: '1', KY: '1', JM: '1', DO: '1', LC: '1', MX: '52',
  GB: '44', IE: '353', FR: '33', DE: '49', IT: '39', ES: '34', PT: '351', NL: '31', BE: '32', CH: '41', AT: '43', SE: '46', NO: '47', DK: '45',
  FI: '358', PL: '48', CZ: '420', SK: '421', SI: '386', HR: '385', HU: '36', RO: '40', BG: '359', GR: '30', MT: '356', EE: '372', LV: '371',
  LT: '370', AL: '355', MK: '389', XK: '383', MD: '373', UA: '380', BY: '375', RU: '7', KZ: '7', UZ: '998', TJ: '992', AZ: '994', TR: '90',
  IL: '972', IR: '98', PK: '92', IN: '91', BD: '880', NP: '977', CN: '86', KH: '855', MY: '60', SG: '65', ID: '62', PH: '63', AU: '61',
  NZ: '64', FJ: '679', PF: '689', ZA: '27', NG: '234', GH: '233', KE: '254', ET: '251', AO: '244', BJ: '229', CI: '225', ZM: '260', MU: '230',
  SC: '248', BR: '55', CL: '56', CO: '57', PE: '51', EC: '593', BO: '591', CR: '506', PA: '507', SV: '503',
};
const ARABIC = new Set(['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'EG', 'IQ', 'LB', 'SY', 'YE', 'PS', 'MA', 'DZ', 'TN', 'LY', 'SD']);

const text = (v) => {
  if (v == null || v === false) return '';
  if (typeof v === 'object' && v.text != null) return String(v.text).trim();      // an exceljs rich text or link cell
  if (typeof v === 'object' && Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('').trim();
  return String(v).trim();
};
const latinDigits = (s) => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x6F0));

function countryOf(raw) {
  const t = text(raw);
  if (!t) return { name: '', iso: null };
  const name = RENAME[t.toLowerCase()] || t;
  const hit = COUNTRIES.find((c) => c.name.toLowerCase() === name.toLowerCase());
  return hit ? { name: hit.name, iso: hit.isoCode } : { name, iso: name.toLowerCase() === 'kosovo' ? 'XK' : (isoCodeForName && isoCodeForName(name)) || null };
}
// "+966 55 123 4567" / "0551234567" / "00962 79…" / "٠٥٥…" -> "+966551234567"; null when it can not be a phone number
function phoneOf(raw, iso) {
  const t = latinDigits(text(raw));
  if (!t) return { phone: null, added: false };
  const plus = /^\s*\+/.test(t);
  let d = t.replace(/\D/g, '');
  if (!d) return { phone: null, added: false };
  if (plus) return d.length >= 8 && d.length <= 15 ? { phone: `+${d}`, added: false } : { phone: null, added: false };
  if (d.startsWith('00')) { d = d.slice(2); return d.length >= 8 && d.length <= 15 ? { phone: `+${d}`, added: false } : { phone: null, added: false }; }
  const cc = iso && DIAL[iso];
  if (cc && d.startsWith(cc) && d.length >= cc.length + 7) return d.length <= 15 ? { phone: `+${d}`, added: false } : { phone: null, added: false };
  if (cc) {
    const local = d.replace(/^0+/, '');
    const full = cc + local;
    return local.length >= 6 && full.length <= 15 ? { phone: `+${full}`, added: true } : { phone: null, added: false };
  }
  return d.length >= 11 && d.length <= 15 ? { phone: `+${d}`, added: false } : { phone: null, added: false };
}
// "Saleh Trading, Noura Saleh" (Odoo: company, person) -> the person's name, the company kept as a note
function nameOf(raw) {
  const t = text(raw).replace(/\s+/g, ' ');
  const i = t.lastIndexOf(', ');
  if (i > 0 && i < t.length - 2) return { name: t.slice(i + 2).trim(), company: t.slice(0, i).trim() };
  return { name: t, company: null };
}

const HEADERS = { name: ['complete name', 'name', 'display name'], email: ['email'], phone: ['phone', 'mobile'], street: ['street'], city: ['city'], state: ['state'], country: ['country'] };
/** rows: arrays of cell values, the first one the headings. -> { customers, leftOut, summary } */
function cleanContacts(rows) {
  if (!rows.length) throw Object.assign(new Error('The file is empty.'), { status: 400 });
  const head = rows[0].map((h) => text(h).toLowerCase());
  const col = {};
  for (const [k, names] of Object.entries(HEADERS)) col[k] = head.findIndex((h) => names.includes(h));
  const missingCols = ['name', 'email', 'phone', 'street', 'city', 'country'].filter((k) => col[k] < 0);
  if (missingCols.length) throw Object.assign(new Error(`The file needs these columns: Complete Name, Email, Phone, Street, City, Country (missing: ${missingCols.join(', ')}).`), { status: 400 });
  const leftOut = []; const reasons = { bot: 0, noName: 0, noEmail: 0, noPhone: 0, noAddress: 0, notValid: 0 };
  const byEmail = new Map(); let rowsUsed = 0; let phoneAdded = 0;
  rows.slice(1).forEach((r, i) => {
    const get = (k) => (col[k] >= 0 ? r[col[k]] : null);
    const email = text(get('email')).toLowerCase();
    const { name, company } = nameOf(get('name'));
    const street = text(get('street')); const city = text(get('city')); const state = text(get('state'));
    const country = countryOf(get('country'));
    const out = (why, key) => { reasons[key] += 1; leftOut.push({ row: i + 2, why, name, email, phone: text(get('phone')) }); };
    if (BOT.test(email)) return out('Google test shopper', 'bot');
    if (!name) return out('No name', 'noName');
    if (!email) return out('No email', 'noEmail');
    if (!text(get('phone'))) return out('No phone', 'noPhone');
    if (!street && !city) return out('No address', 'noAddress');
    const ph = phoneOf(get('phone'), country.iso);
    if (!EMAIL.test(email) || !ph.phone) return out(!ph.phone ? 'Phone not valid' : 'Email not valid', 'notValid');
    rowsUsed += 1; if (ph.added) phoneAdded += 1;
    const address = { street: street || city, city: city || state || street, state: state || null, country: country.name, phone: ph.phone };
    const key = `${address.street}|${address.city}|${address.country}`.toLowerCase();
    if (!byEmail.has(email)) byEmail.set(email, { email, name, company, phone: ph.phone, iso: country.iso, addresses: [], keys: new Set(), checkEmail: TYPO.test(email), rows: 0 });
    const c = byEmail.get(email);
    c.rows += 1;
    if (!c.keys.has(key)) { c.keys.add(key); c.addresses.push(address); }
  });
  const customers = [...byEmail.values()].map((c) => ({
    email: c.email, name: c.name, company: c.company, phone: c.phone, language: ARABIC.has(c.iso) ? 'ar' : 'en', checkEmail: c.checkEmail,
    addresses: c.addresses.slice(0, MAX_ADDRESSES), moreAddresses: Math.max(0, c.addresses.length - MAX_ADDRESSES), mergedRows: c.rows,
  }));
  const byCountry = {};
  customers.forEach((c) => { const k = (c.addresses[0] && c.addresses[0].country) || '(none)'; byCountry[k] = (byCountry[k] || 0) + 1; });
  return {
    customers, leftOut,
    summary: {
      rows: rows.length - 1, rowsWithAll4: rowsUsed, merged: rowsUsed - customers.length, customers: customers.length,
      withSeveralAddresses: customers.filter((c) => c.addresses.length > 1).length, phoneCodeAdded: phoneAdded,
      checkEmail: customers.filter((c) => c.checkEmail).length, withCompany: customers.filter((c) => c.company).length,
      addressesCut: customers.filter((c) => c.moreAddresses > 0).length, leftOut: reasons, byCountry,
    },
  };
}

module.exports = { cleanContacts, phoneOf, nameOf, countryOf, MAX_ADDRESSES };
