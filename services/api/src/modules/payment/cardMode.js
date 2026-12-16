const db = require('../../../db/pool');

/**
 * patch-card-payment-test: who may pay by card (Amazon Payment Services) at checkout, on the website and in the app.
 *   off   nobody (as before)
 *   test  only the buyer accounts listed here (signed in; guests never), to test with Amazon's test cards while real buyers see nothing
 *   live  every buyer, and only while PAYMENTS_ONLINE=on on the server as well (LEAP switches that; this setting alone never goes live)
 * The payment methods list hides the card method from everyone else, and an order asking for it is placed the ordinary way instead.
 */
const MODES = ['off', 'test', 'live'];
class CardModeError extends Error { constructor(message, status = 400, code = 'invalid') { super(message); this.status = status; this.code = code; } }
const serverOnline = () => process.env.PAYMENTS_ONLINE === 'on';
const cleanEmail = (e) => String(e || '').trim().toLowerCase();

async function getMode(client = db) {
  const { rows: [r] } = await client.query('SELECT mode, test_emails, updated_at FROM card_payment_settings WHERE id = 1').catch(() => ({ rows: [] }));
  return { mode: r && MODES.includes(r.mode) ? r.mode : 'off', testEmails: r ? r.test_emails || [] : [], updatedAt: r ? r.updated_at : null, serverOnline: serverOnline() };
}

/** True when this buyer (a users.id, or null for a guest) may see and use card payment now. */
async function allowedFor(userId, client = db) {
  const m = await getMode(client);
  if (m.mode === 'live') return serverOnline();
  if (m.mode !== 'test' || !userId || m.testEmails.length === 0) return false;
  const { rows: [u] } = await client.query("SELECT email FROM users WHERE id = $1 AND role = 'buyer'", [userId]);
  return Boolean(u && m.testEmails.includes(cleanEmail(u.email)));
}

async function saveMode(body, adminId) {
  const b = body || {};
  if (!MODES.includes(b.mode)) throw new CardModeError('Choose off, test or live.');
  const list = Array.isArray(b.testEmails) ? b.testEmails : [];
  const emails = [...new Set(list.map(cleanEmail).filter(Boolean))];
  if (emails.length > 50) throw new CardModeError('At most 50 test buyers.');
  const bad = emails.find((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200);
  if (bad) throw new CardModeError(`Not a valid email: ${bad}`);
  if (b.mode === 'test' && emails.length === 0) throw new CardModeError('Add at least one test buyer.');
  await db.query(
    `INSERT INTO card_payment_settings (id, mode, test_emails, updated_at, updated_by) VALUES (1, $1, $2, now(), $3)
     ON CONFLICT (id) DO UPDATE SET mode = $1, test_emails = $2, updated_at = now(), updated_by = $3`, [b.mode, emails, adminId || null]);
  return view();
}

/** For the admin: the setting, which test emails have a buyer account, and the last card payments. */
async function view() {
  const m = await getMode();
  const { rows: users } = await db.query("SELECT lower(email) AS email FROM users WHERE role = 'buyer' AND lower(email) = ANY($1::text[])", [m.testEmails]);
  const known = new Set(users.map((u) => u.email));
  const { rows: last } = await db.query(
    `SELECT order_id, amount, currency_code, status, response_message, card_mask, created_at, updated_at FROM payment_transactions
     WHERE provider = 'amazon_payment_services' ORDER BY id DESC LIMIT 5`).catch(() => ({ rows: [] }));
  return { ...m, testBuyers: m.testEmails.map((e) => ({ email: e, hasAccount: known.has(e) })), minutes: require('./cardOrders').MINUTES(),
    last: last.map((t) => ({ orderId: t.order_id, amount: Number(t.amount), currency: t.currency_code, status: t.status, message: t.response_message || null, card: t.card_mask || null, at: t.updated_at || t.created_at })) };
}

module.exports = { MODES, CardModeError, getMode, allowedFor, saveMode, view };
