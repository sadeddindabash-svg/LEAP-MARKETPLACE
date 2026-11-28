const crypto = require('crypto');
const { getProviderCredentials } = require('../../paymentProviders/routes');

/**
 * Amazon Payment Services (APS, formerly PayFort): HOSTED CHECKOUT (patch-card-payments).
 *
 * The buyer's browser posts a signed form to Amazon's own payment page; the card is typed THERE, never on our pages or servers (no PCI
 * scope for Leap). Amazon then sends the result back twice: through the buyer's browser to /payment/aps/return, and server-to-server
 * to /payment/aps/notify ("notification URL" in the APS dashboard). Both are checked the same way (paymentResult below).
 *
 * Based on Amazon's current documentation (paymentservices.amazon.com/docs, checked Nov 2026):
 *   - hosted page: https://sbcheckout.payfort.com/FortAPI/paymentPage (sandbox) / https://checkout.payfort.com/FortAPI/paymentPage (live)
 *   - server API:  https://sbpaymentservices.payfort.com/FortAPI/paymentApi / https://paymentservices.payfort.com/FortAPI/paymentApi
 *   - signature: every parameter sent (except `signature`), sorted by name, concatenated as name=value, wrapped with the SHA request
 *     phrase at both ends, hashed with the account's SHA type (SHA-256 recommended); the response uses the SHA RESPONSE phrase
 *   - amount: in the currency's smallest unit, no decimal point (USD x 100; three-decimal currencies such as JOD x 1000)
 *   - purchase success: response_code 14000, status 14
 * NOT YET RUN AGAINST AMAZON: this server had no APS sandbox account when it was written. The first sandbox payment is the real test.
 */

const ENDPOINTS = {
  sandbox: { page: 'https://sbcheckout.payfort.com/FortAPI/paymentPage', api: 'https://sbpaymentservices.payfort.com/FortAPI/paymentApi' },
  production: { page: 'https://checkout.payfort.com/FortAPI/paymentPage', api: 'https://paymentservices.payfort.com/FortAPI/paymentApi' },
};
const THREE_DECIMALS = new Set(['JOD', 'KWD', 'BHD', 'OMR']);
const HASHES = { 'SHA-256': 'sha256', 'SHA256': 'sha256', 'SHA-512': 'sha512', 'SHA512': 'sha512' };

/** The saved settings (Admin > Payment providers), with defaults: sandbox, SHA-256, USD. */
async function settings() {
  const c = (await getProviderCredentials('amazon_payment_services')) || {};
  const environment = String(c.environment || '').trim().toLowerCase() === 'production' ? 'production' : 'sandbox';
  const shaType = String(c.shaType || 'SHA-256').trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(String(c.currency || '').trim().toUpperCase()) ? String(c.currency).trim().toUpperCase() : 'USD';
  return {
    merchantIdentifier: String(c.merchantIdentifier || '').trim(), accessCode: String(c.accessCode || '').trim(),
    shaRequestPhrase: c.shaRequestPhrase || '', shaResponsePhrase: c.shaResponsePhrase || '',
    environment, shaType, currency, endpoints: ENDPOINTS[environment],
  };
}

function isReady(s) { return Boolean(s.merchantIdentifier && s.accessCode && s.shaRequestPhrase && s.shaResponsePhrase && HASHES[s.shaType]); }
async function isConfigured() { return isReady(await settings()); }

/** The signature APS expects (lowercase hex). Empty values are left out, as APS does; `signature` itself never counts. */
function buildSignature(params, phrase, shaType = 'SHA-256') {
  if (!phrase) throw new Error('A SHA phrase is required to build a signature');
  const algo = HASHES[String(shaType).toUpperCase()];
  if (!algo) throw new Error(`Unsupported SHA type "${shaType}": use SHA-256 or SHA-512 (Admin > Payment providers)`);
  const text = Object.keys(params).filter((k) => k !== 'signature' && params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort().map((k) => `${k}=${params[k]}`).join('');
  return crypto.createHash(algo).update(`${phrase}${text}${phrase}`, 'utf8').digest('hex');
}

/** True when the signature of an answer from Amazon is right (compared in constant time). */
function verifySignature(params, phrase, shaType) {
  const got = String((params && params.signature) || '').toLowerCase();
  if (!got) return false;
  const want = buildSignature(params, phrase, shaType);
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/** An amount in the smallest unit, as APS wants it. Three-decimal currencies end in 0 (APS: avoids VISA declines). */
function toMinorUnits(amount, currency) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) throw new Error('The amount to pay must be above zero.');
  return THREE_DECIMALS.has(currency) ? Math.round(n * 100) * 10 : Math.round(n * 100);
}
function fromMinorUnits(minor, currency) { return Number(minor) / (THREE_DECIMALS.has(currency) ? 1000 : 100); }

/** The form the buyer's browser posts to Amazon's page: { action, fields }. Pure: no network. */
function buildCheckoutForm({ merchantReference, amountMinor, currency, customerEmail, customerName, language, returnUrl, orderDescription }, s) {
  const fields = {
    command: 'PURCHASE', access_code: s.accessCode, merchant_identifier: s.merchantIdentifier, merchant_reference: merchantReference,
    amount: String(amountMinor), currency, language: language === 'ar' ? 'ar' : 'en', customer_email: customerEmail, return_url: returnUrl,
  };
  const name = String(customerName || '').replace(/[^A-Za-z .'-]/g, '').trim().slice(0, 40);      // APS: letters only
  if (name) fields.customer_name = name;
  if (orderDescription) fields.order_description = String(orderDescription).replace(/[^A-Za-z0-9 .,#_-]/g, '').slice(0, 150);
  fields.signature = buildSignature(fields, s.shaRequestPhrase, s.shaType);
  return { action: s.endpoints.page, fields };
}

/** What an answer from Amazon means: 'paid' | 'failed' | 'pending'. */
function outcome(params) {
  const code = String(params.response_code || '');
  const status = String(params.status || '');
  if (code === '14000' || status === '14') return 'paid';
  if (/^(19|20)/.test(status)) return 'pending';      // 3-D Secure / on hold: wait for the final answer
  return 'failed';
}

const timeoutFetch = async (url, options, ms = 15000) => {
  const controller = new AbortController(); const id = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); } finally { clearTimeout(id); }
};

/** A signed server-to-server call to APS's payment API; the answer's signature is checked. */
async function apiCall(params, s) {
  const body = { ...params, access_code: s.accessCode, merchant_identifier: s.merchantIdentifier, language: 'en' };
  body.signature = buildSignature(body, s.shaRequestPhrase, s.shaType);
  const response = await timeoutFetch(s.endpoints.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (data && data.signature && !verifySignature(data, s.shaResponsePhrase, s.shaType)) throw new Error('Amazon Payment Services answer has a wrong signature');
  return data;
}

/** Asks Amazon what happened to a payment (used before an unpaid order is cancelled). 'paid' | 'failed' | 'unknown'. */
async function checkStatus(merchantReference) {
  const s = await settings();
  if (!isReady(s)) return { state: 'unknown' };
  const data = await apiCall({ query_command: 'CHECK_STATUS', merchant_reference: merchantReference }, s);
  const tx = String(data.transaction_status || '');
  if (tx === '14' || String(data.transaction_code || '') === '14000') return { state: 'paid', data };
  if (String(data.response_code || '').startsWith('12') && tx && tx !== '14') return { state: 'failed', data };
  return { state: 'unknown', data };
}

/** Gives money back (REFUND command). APS: status 06 = refund accepted. */
async function refund({ merchantReference, amount, currency }) {
  const s = await settings();
  if (!isReady(s)) return { ok: false, error: 'Amazon Payment Services is not fully set up in Payment Providers.' };
  const data = await apiCall({ command: 'REFUND', merchant_reference: merchantReference, amount: String(toMinorUnits(amount, currency)), currency }, s);
  const ok = String(data.status) === '06' || String(data.response_code || '').startsWith('06');
  return { ok, reference: data.fort_id || null, error: ok ? null : `Amazon Payment Services: ${data.response_message || data.status || 'no answer'}` };
}

module.exports = { ENDPOINTS, settings, isReady, isConfigured, buildSignature, verifySignature, toMinorUnits, fromMinorUnits, buildCheckoutForm, outcome, checkStatus, refund };
