// patch-supplier-holidays (migration 190): a supplier's holiday periods.
//   Supplier (Settings > Holidays): add one at least 3 days ahead, up to 30 days; cancel one that has not started; end the current one early.
//   Admin (Suppliers > Holidays): sees every current and upcoming holiday; can add, change or delete any (no 3-day rule, up to 90 days).
//   Buyers can still order: the delivery time includes the holiday days (catalog/routes.js attachSupplierSignals), and an order that reaches the
//   supplier during the holiday waits for them (the database trigger in migration 190 moves its answer time past the holiday).
//   3 days before a holiday starts, the supplier is reminded (bell + email, in their language) to finish the orders already sent to them.
// Days are China days (Asia/Shanghai).
const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');

const MIN_DAYS_AHEAD = 3;
const MAX_DAYS = 30;
const ADMIN_MAX_DAYS = 90;
const MAX_UPCOMING = 10;
const REMIND_DAYS = 3;
const TZ = 'Asia/Shanghai';

class HolidayError extends Error {
  constructor(message, code, status = 400) { super(message); this.code = code; this.status = status; }
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 24 * 3600 * 1000;
const validDay = (s) => typeof s === 'string' && ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

async function todayInChina(client = db) {
  const { rows } = await client.query(`SELECT to_char((now() AT TIME ZONE '${TZ}')::date, 'YYYY-MM-DD') AS d`);
  return rows[0].d;
}

const COLS = `h.id, h.supplier_id, to_char(h.first_day, 'YYYY-MM-DD') AS first_day, to_char(h.last_day, 'YYYY-MM-DD') AS last_day, h.note,
  h.created_at, h.created_by, h.updated_at, h.reminded_at,
  (h.first_day::timestamp AT TIME ZONE '${TZ}') <= now() AND ((h.last_day + 1)::timestamp AT TIME ZONE '${TZ}') > now() AS active,
  ((h.last_day + 1)::timestamp AT TIME ZONE '${TZ}') <= now() AS ended`;

function toDto(r, today) {
  const status = r.active ? 'active' : r.ended ? 'ended' : 'upcoming';
  return {
    id: String(r.id), supplierId: r.supplier_id, supplierName: r.supplier_name || undefined,
    firstDay: r.first_day, lastDay: r.last_day, days: daysBetween(r.first_day, r.last_day) + 1, note: r.note || '',
    status, daysLeft: status === 'active' ? daysBetween(today, r.last_day) + 1 : null, startsIn: status === 'upcoming' ? daysBetween(today, r.first_day) : null,
    reopensOn: addDays(r.last_day, 1), createdAt: r.created_at, byLeap: Boolean(r.created_by && r.created_by_role === 'admin'), remindedAt: r.reminded_at,
  };
}

// The fields of a holiday, checked. forAdmin: no 3-day rule, up to 90 days, and the last day may not be in the past.
function validate(body, today, { forAdmin = false } = {}) {
  const firstDay = String((body && body.firstDay) || '').trim();
  const lastDay = String((body && body.lastDay) || '').trim();
  const note = String((body && body.note) || '').trim();
  if (!validDay(firstDay) || !validDay(lastDay)) throw new HolidayError('Choose the first and the last day of the holiday.', 'dates_required');
  if (lastDay < firstDay) throw new HolidayError('The last day cannot be before the first day.', 'dates_order');
  const days = daysBetween(firstDay, lastDay) + 1;
  if (forAdmin) {
    if (lastDay < today) throw new HolidayError('This holiday has already ended.', 'in_past');
    if (days > ADMIN_MAX_DAYS) throw new HolidayError(`A holiday can be at most ${ADMIN_MAX_DAYS} days.`, 'too_long');
  } else {
    if (firstDay < addDays(today, MIN_DAYS_AHEAD)) throw new HolidayError(`A holiday must be set at least ${MIN_DAYS_AHEAD} days before it starts. The first possible day is ${addDays(today, MIN_DAYS_AHEAD)}.`, 'too_soon');
    if (days > MAX_DAYS) throw new HolidayError(`A holiday can be at most ${MAX_DAYS} days.`, 'too_long');
  }
  if (note.length > 200) throw new HolidayError('The note can be at most 200 characters.', 'note_too_long');
  return { firstDay, lastDay, note: note || null, days };
}

// No two holidays of one supplier may overlap or touch (two back to back would get round the 30-day limit).
async function checkClash(client, supplierId, firstDay, lastDay, exceptId = null) {
  const { rows } = await client.query(
    `SELECT to_char(first_day, 'YYYY-MM-DD') AS f, to_char(last_day, 'YYYY-MM-DD') AS l FROM supplier_holidays
     WHERE supplier_id = $1 AND cancelled_at IS NULL AND ($4::bigint IS NULL OR id <> $4)
       AND first_day <= ($3::date + 1) AND last_day >= ($2::date - 1) LIMIT 1`, [supplierId, firstDay, lastDay, exceptId]);
  if (rows.length) throw new HolidayError(`This holiday overlaps or touches another one (${rows[0].f} to ${rows[0].l}). Change that one instead.`, 'overlap');
}

async function listForSupplier(supplierId) {
  const today = await todayInChina();
  const { rows } = await db.query(
    `SELECT ${COLS}, u.role AS created_by_role FROM supplier_holidays h LEFT JOIN users u ON u.id = h.created_by
     WHERE h.supplier_id = $1 AND h.cancelled_at IS NULL AND h.last_day >= ($2::date - 60)
     ORDER BY h.first_day DESC LIMIT 30`, [supplierId, today]);
  return { today, firstPossibleDay: addDays(today, MIN_DAYS_AHEAD), maxDays: MAX_DAYS, minDaysAhead: MIN_DAYS_AHEAD, holidays: rows.map((r) => toDto(r, today)) };
}

async function create(supplierId, body, userId, { forAdmin = false } = {}) {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM suppliers WHERE id = $1 FOR UPDATE', [supplierId]);      // one holiday change per supplier at a time
    const today = await todayInChina(client);
    const v = validate(body, today, { forAdmin });
    if (!forAdmin) {
      const { rows: up } = await client.query('SELECT count(*)::int AS n FROM supplier_holidays WHERE supplier_id = $1 AND cancelled_at IS NULL AND last_day >= $2::date', [supplierId, today]);
      if (up[0].n >= MAX_UPCOMING) throw new HolidayError(`You can have at most ${MAX_UPCOMING} upcoming holidays.`, 'too_many');
    }
    await checkClash(client, supplierId, v.firstDay, v.lastDay);
    const { rows } = await client.query(
      `INSERT INTO supplier_holidays (supplier_id, first_day, last_day, note, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [supplierId, v.firstDay, v.lastDay, v.note, userId]);
    await client.query('COMMIT');
    return rows[0].id;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

async function findOwn(supplierId, id) {
  const { rows } = await db.query(`SELECT ${COLS} FROM supplier_holidays h WHERE h.id = $1 AND h.supplier_id = $2 AND h.cancelled_at IS NULL`, [id, supplierId]);
  if (!rows.length) throw new HolidayError('Holiday not found.', 'not_found', 404);
  return rows[0];
}

// The supplier cancels a holiday that has not started yet.
async function cancelOwn(supplierId, id, userId) {
  const h = await findOwn(supplierId, id);
  if (h.active || h.ended) throw new HolidayError('This holiday has already started. Use "End holiday now" instead.', 'started');
  await db.query('UPDATE supplier_holidays SET cancelled_at = now(), cancelled_by = $2 WHERE id = $1 AND cancelled_at IS NULL', [id, userId]);
}

// The supplier is back early: the current holiday ends now (orders already waiting keep their answer times; new orders count from now).
async function endOwnNow(supplierId, id, userId) {
  const h = await findOwn(supplierId, id);
  if (!h.active) throw new HolidayError('This holiday is not running now.', 'not_active');
  const today = await todayInChina();
  if (h.first_day === today) await db.query('UPDATE supplier_holidays SET cancelled_at = now(), cancelled_by = $2 WHERE id = $1', [id, userId]);
  else await db.query(`UPDATE supplier_holidays SET last_day = $2::date - 1, updated_at = now(), updated_by = $3 WHERE id = $1`, [id, today, userId]);
}

// ---- admin
async function listAll({ scope = 'current' } = {}) {
  const today = await todayInChina();
  const where = scope === 'past' ? `h.last_day < $1::date AND h.last_day >= ($1::date - 120)` : `h.last_day >= $1::date`;
  const { rows } = await db.query(
    `SELECT ${COLS}, s.name AS supplier_name, s.country AS supplier_country, u.role AS created_by_role,
       (SELECT count(*)::int FROM supplier_sub_orders so WHERE so.supplier_id = h.supplier_id AND so.status = 'pending' AND so.holiday_paused_until IS NOT NULL
          AND so.holiday_paused_until = ((h.last_day + 1)::timestamp AT TIME ZONE '${TZ}')) AS waiting_orders
     FROM supplier_holidays h JOIN suppliers s ON s.id = h.supplier_id LEFT JOIN users u ON u.id = h.created_by
     WHERE h.cancelled_at IS NULL AND ${where}
     ORDER BY ${scope === 'past' ? 'h.last_day DESC' : 'h.first_day ASC'} LIMIT 500`, [today]);
  return { today, holidays: rows.map((r) => ({ ...toDto(r, today), supplierName: r.supplier_name, supplierCountry: r.supplier_country, waitingOrders: r.waiting_orders })) };
}

async function adminUpdate(id, body, userId) {
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: cur } = await client.query('SELECT supplier_id FROM supplier_holidays WHERE id = $1 AND cancelled_at IS NULL FOR UPDATE', [id]);
    if (!cur.length) throw new HolidayError('Holiday not found.', 'not_found', 404);
    const today = await todayInChina(client);
    const v = validate(body, today, { forAdmin: true });
    await checkClash(client, cur[0].supplier_id, v.firstDay, v.lastDay, id);
    await client.query(`UPDATE supplier_holidays SET first_day = $2, last_day = $3, note = $4, updated_at = now(), updated_by = $5,
                          reminded_at = CASE WHEN first_day = $2::date THEN reminded_at ELSE NULL END WHERE id = $1`, [id, v.firstDay, v.lastDay, v.note, userId]);
    await client.query('COMMIT');
    return cur[0].supplier_id;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

async function adminDelete(id, userId) {
  const { rows } = await db.query('UPDATE supplier_holidays SET cancelled_at = now(), cancelled_by = $2 WHERE id = $1 AND cancelled_at IS NULL RETURNING supplier_id', [id, userId]);
  if (!rows.length) throw new HolidayError('Holiday not found.', 'not_found', 404);
  return rows[0].supplier_id;
}

// ---- the reminder 3 days before (bell + email in the supplier's language, English too)
const fmt = (iso, lang) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === 'zh' ? 'zh-CN' : lang === 'ar' ? 'ar' : lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const CTA = { zh: '查看待处理订单', en: 'See your open orders', tr: 'Açık siparişlerinizi görün', ar: 'اعرض طلباتك المفتوحة' };
const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';
const TEXTS = {
  zh: (d) => [`您的休假将于 ${d.first} 开始`, `您的休假时间为 ${d.first} 至 ${d.last}。请在休假开始前处理完所有已收到的订单。休假期间买家仍可下单，显示的送达时间会加上您的休假天数；这些订单的接单时限从 ${d.reopen} 开始计算。`],
  en: (d) => [`Your holiday starts on ${d.first}`, `Your holiday runs from ${d.first} to ${d.last}. Please finish every order you have already received before it starts. Buyers can still order during your holiday; the delivery time they see includes your holiday days, and the time to accept those orders starts on ${d.reopen}.`],
  tr: (d) => [`Tatiliniz ${d.first} tarihinde başlıyor`, `Tatiliniz ${d.first} ile ${d.last} arasında. Lütfen tatil başlamadan önce aldığınız tüm siparişleri tamamlayın. Alıcılar tatiliniz sırasında da sipariş verebilir; gördükleri teslimat süresine tatil günleriniz eklenir ve bu siparişleri kabul etme süresi ${d.reopen} tarihinde başlar.`],
  ar: (d) => [`تبدأ إجازتك في ${d.first}`, `إجازتك من ${d.first} إلى ${d.last}. يرجى إنهاء جميع الطلبات التي وصلتك قبل بدء الإجازة. يمكن للمشترين الطلب خلال إجازتك، وتُضاف أيام الإجازة إلى مدة التوصيل التي يرونها، ويبدأ وقت قبول هذه الطلبات في ${d.reopen}.`],
};

async function tellSupplier(supplier, h) {
  const { supplierEmailLang } = require('../email/supplierEmails');
  const { shell, section } = require('../email/templates');
  const { sendTransactionalEmail } = require('../email/client');
  const lang = supplierEmailLang(supplier);
  const langs = lang === 'en' || !TEXTS[lang] ? ['en'] : [lang, 'en'];
  const parts = langs.map((l) => { const [head, text] = TEXTS[l]({ first: fmt(h.first_day, l), last: fmt(h.last_day, l), reopen: fmt(addDays(h.last_day, 1), l) }); return { l, head, text }; });
  const divider = '<tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid #E4E6EA;"></div></td></tr>';
  const html = shell(parts.map((p, i) => (i === 0 ? section({ heading: p.head, bodyHtml: p.text, ctaUrl: PORTAL(), ctaLabel: CTA[p.l] || CTA.en, dir: p.l === 'ar' ? 'rtl' : 'ltr' })
    : `${divider}<tr><td dir="ltr" style="padding: 8px 32px 24px 32px; font-size: 12.5px; color: #6B7280; line-height: 1.6;"><b>${p.head}</b><br>${p.text}</td></tr>`)).join(''), { lang: langs[0] === 'ar' ? 'ar' : 'en' });
  const subject = parts.length > 1 ? `${parts[0].head} · ${parts[1].head}` : parts[0].head;
  const text = parts.map((p) => `${p.head}\n\n${p.text}`).join('\n\n----------\n\n');
  const { rows: users } = await db.query("SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplier.id]);
  for (const u of users) {
    try { await createNotification({ userId: u.id, type: 'supplier_message', title: parts[0].head, body: parts[0].text, linkType: 'settings', linkId: 'holidays' }); } catch (e) { console.error('[holidays] notification failed (non-fatal):', e.message); }
    try { await sendTransactionalEmail({ to: u.email, subject, html, text, fallbackLogLabel: 'holiday-reminder' }); } catch (e) { console.error('[holidays] email failed (non-fatal):', e.message); }
  }
}

// One pass: holidays starting within 3 days and not yet reminded. Each is claimed with an UPDATE ... WHERE first, so it is safe to run twice.
async function runHolidayReminders() {
  const { rows } = await db.query(
    `SELECT h.id, to_char(h.first_day, 'YYYY-MM-DD') AS first_day, to_char(h.last_day, 'YYYY-MM-DD') AS last_day, s.id AS supplier_id, s.name, s.country, s.portal_language
     FROM supplier_holidays h JOIN suppliers s ON s.id = h.supplier_id
     WHERE h.cancelled_at IS NULL AND h.reminded_at IS NULL
       AND (h.first_day::timestamp AT TIME ZONE '${TZ}') > now() AND (h.first_day::timestamp AT TIME ZONE '${TZ}') <= now() + make_interval(days => ${REMIND_DAYS})`);
  let sent = 0;
  for (const h of rows) {
    const claim = await db.query('UPDATE supplier_holidays SET reminded_at = now() WHERE id = $1 AND reminded_at IS NULL RETURNING id', [h.id]);
    if (!claim.rows.length) continue;
    try { await tellSupplier({ id: h.supplier_id, name: h.name, country: h.country, portal_language: h.portal_language }, h); sent++; } catch (e) { console.error('[holidays] reminder failed (non-fatal):', e.message); }
  }
  return { due: rows.length, sent };
}

function startScheduledHolidayCheck() {
  const tick = () => runHolidayReminders().catch((err) => console.error('[holidays] check failed (non-fatal, will retry):', err.message));
  setTimeout(tick, 3 * 60 * 1000);
  setInterval(tick, 3600 * 1000);      // every hour
}

module.exports = {
  HolidayError, validate, listForSupplier, create, cancelOwn, endOwnNow, listAll, adminUpdate, adminDelete, runHolidayReminders, startScheduledHolidayCheck,
  todayInChina, addDays, MIN_DAYS_AHEAD, MAX_DAYS, ADMIN_MAX_DAYS, TEXTS,
};
