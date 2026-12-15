// patch-quote-split-rules: Orders > Quotations > Rules "How a split quotation works" (confirmed with the person via mockup).
//   1 a payer confirms a share: the buyer is told each time (or only when the order is placed)
//   2 a share still waiting: the buyer is asked to chase it N days after the first confirmation, and again N days before it expires
//     (the other payer's email is not known until they confirm, so the reminder goes to the buyer, with the link)
//   3 time is up: some confirmed, some not: no order; the buyer, the payer(s) who confirmed (email) and Leap are told nothing is owed
//     nothing confirmed: the buyer is told it expired
//   4 renewal: a confirmed share is kept if its amount is the same / within N% / never
//   5 what Leap is told: every time / one summary a day at an hour (Riyadh) / only failures; failures always straight away
// Every step is claimed with an UPDATE ... WHERE <not done yet> before acting, so running twice sends nothing twice.
// Notices are best-effort: a failed one never undoes anything; it is written to the history as failed and told to Leap.
const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');

class RulesError extends Error { constructor(message) { super(message); this.status = 400; } }

const DEFAULTS = { tellBuyerEachShare: true, remindOn: true, remindAfterDays: 2, remindBeforeDays: 1, expiredTellBuyer: true, expiredTellPayer: true,
  expiredTellAdmin: true, expiredNoneTellBuyer: true, carryMode: 'same', carryPercent: 5, reportMode: 'daily', reportHour: 9 };

async function getRules(q = db) {
  const { rows } = await q.query('SELECT * FROM quotation_rules WHERE id = 1').catch(() => ({ rows: [] }));
  const r = rows[0];
  if (!r) return { ...DEFAULTS, updatedAt: null, updatedBy: null };
  return {
    tellBuyerEachShare: r.tell_buyer_each_share, remindOn: r.remind_on, remindAfterDays: r.remind_after_days, remindBeforeDays: r.remind_before_days,
    expiredTellBuyer: r.expired_tell_buyer, expiredTellPayer: r.expired_tell_payer, expiredTellAdmin: r.expired_tell_admin, expiredNoneTellBuyer: r.expired_none_tell_buyer,
    carryMode: r.carry_mode, carryPercent: r.carry_percent, reportMode: r.report_mode, reportHour: r.report_hour,
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null, updatedBy: r.updated_by || null,
  };
}

function validate(input) {
  const cur = { ...DEFAULTS, ...(input || {}) };
  const bool = (k) => { if (typeof cur[k] !== 'boolean') throw new RulesError(`${k} must be on or off.`); return cur[k]; };
  const int = (k, min, max, label) => { const n = Number(cur[k]); if (!Number.isInteger(n) || n < min || n > max) throw new RulesError(`${label}: a whole number from ${min} to ${max}.`); return n; };
  const pick = (k, list, label) => { if (!list.includes(cur[k])) throw new RulesError(`${label}: choose one of the options.`); return cur[k]; };
  return {
    tellBuyerEachShare: bool('tellBuyerEachShare'), remindOn: bool('remindOn'),
    remindAfterDays: int('remindAfterDays', 1, 6, 'First reminder'), remindBeforeDays: int('remindBeforeDays', 0, 3, 'Last call'),
    expiredTellBuyer: bool('expiredTellBuyer'), expiredTellPayer: bool('expiredTellPayer'), expiredTellAdmin: bool('expiredTellAdmin'), expiredNoneTellBuyer: bool('expiredNoneTellBuyer'),
    carryMode: pick('carryMode', ['same', 'pct', 'never'], 'Keep confirmed shares'), carryPercent: int('carryPercent', 1, 20, 'Keep confirmed shares'),
    reportMode: pick('reportMode', ['every', 'daily', 'fail'], 'Tell me'), reportHour: int('reportHour', 0, 23, 'Summary hour'),
  };
}

async function saveRules(input, adminId) {
  const r = validate(input);
  await db.query(
    `INSERT INTO quotation_rules (id, tell_buyer_each_share, remind_on, remind_after_days, remind_before_days, expired_tell_buyer, expired_tell_payer, expired_tell_admin,
       expired_none_tell_buyer, carry_mode, carry_percent, report_mode, report_hour, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), $13)
     ON CONFLICT (id) DO UPDATE SET tell_buyer_each_share = $1, remind_on = $2, remind_after_days = $3, remind_before_days = $4, expired_tell_buyer = $5,
       expired_tell_payer = $6, expired_tell_admin = $7, expired_none_tell_buyer = $8, carry_mode = $9, carry_percent = $10, report_mode = $11, report_hour = $12,
       updated_at = now(), updated_by = $13`,
    [r.tellBuyerEachShare, r.remindOn, r.remindAfterDays, r.remindBeforeDays, r.expiredTellBuyer, r.expiredTellPayer, r.expiredTellAdmin, r.expiredNoneTellBuyer,
      r.carryMode, r.carryPercent, r.reportMode, r.reportHour, adminId || null]);
  return getRules();
}

async function record(quotationId, kind, detail, failed = false) {
  try { await db.query('INSERT INTO quotation_events (quotation_id, kind, detail, failed) VALUES ($1, $2, $3, $4)', [quotationId, kind, detail, failed]); }
  catch (err) { console.warn('[quotations] history (non-fatal):', err.message); }
}

async function tellAdmins(msg) {
  const { rows } = await db.query("SELECT id FROM users WHERE role = 'admin'");
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', ...msg, linkType: null, linkId: null });
}

const partyLabel = (q) => q.party_name || 'the other payer';
const payerLabel = (s, q) => (s.payer === 'party' ? partyLabel(q) : 'you');
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' });
const dayAr = (d) => new Date(d).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' });

const words = {
  chaseOther: (q, kind) => ({
    title: kind === 'last' ? `Last day: ${partyLabel(q)} has not confirmed quotation ${q.id}` : `${partyLabel(q)} has not confirmed quotation ${q.id} yet`,
    body: `${kind === 'last' ? `It expires on ${day(q.expires_at)}. ` : ''}Send ${partyLabel(q)} the link again so they confirm their share. The order is placed when every share is confirmed.`,
    titleAr: kind === 'last' ? `آخر يوم: لم تؤكد ${partyLabel(q)} عرض السعر ${q.id}` : `لم تؤكد ${partyLabel(q)} عرض السعر ${q.id} بعد`,
    bodyAr: `${kind === 'last' ? `ينتهي في ${dayAr(q.expires_at)}. ` : ''}أرسل الرابط إلى ${partyLabel(q)} مرة أخرى لتأكيد حصتها. يُنشأ الطلب عند تأكيد جميع الحصص.`,
  }),
  confirmMine: (q, kind) => ({
    title: kind === 'last' ? `Last day to confirm your share of quotation ${q.id}` : `Confirm your share of quotation ${q.id}`,
    body: `${partyLabel(q)} has confirmed. ${kind === 'last' ? `It expires on ${day(q.expires_at)}: ` : ''}confirm your share so the parts are ordered.`,
    titleAr: kind === 'last' ? `آخر يوم لتأكيد حصتك من عرض السعر ${q.id}` : `أكّد حصتك من عرض السعر ${q.id}`,
    bodyAr: `أكدت ${partyLabel(q)} حصتها. ${kind === 'last' ? `ينتهي في ${dayAr(q.expires_at)}: ` : ''}أكّد حصتك ليتم طلب القطع.`,
  }),
  expiredSome: (q) => ({
    title: `Quotation ${q.id} expired before every share was confirmed`,
    body: 'No order was placed and nothing is owed. You can get a new one with the same parts at today\'s prices.',
    titleAr: `انتهى عرض السعر ${q.id} قبل تأكيد جميع الحصص`, bodyAr: 'لم يُنشأ أي طلب ولا يوجد أي مبلغ مستحق. يمكنك الحصول على عرض جديد بنفس القطع بأسعار اليوم.',
  }),
  expiredNone: (q) => ({
    title: `Quotation ${q.id} expired`, body: 'Nobody confirmed a share, so no order was placed. You can get a new one at today\'s prices.',
    titleAr: `انتهى عرض السعر ${q.id}`, bodyAr: 'لم يؤكد أحد حصته، فلم يُنشأ أي طلب. يمكنك الحصول على عرض جديد بأسعار اليوم.',
  }),
};

function payerEmail(q, s) {
  const ar = q.lang === 'ar';
  const subject = ar ? `انتهى عرض السعر ${q.id}: لا يوجد مبلغ مستحق` : `Quotation ${q.id} expired: nothing is owed`;
  const text = ar
    ? `مرحبًا ${s.payer_name || ''}،\n\nأكدتم حصتكم من عرض السعر ${q.id} من ليب لقطع الغيار، لكن العرض انتهى قبل أن تؤكد جميع الأطراف حصصها، فلم يُنشأ أي طلب.\nلا يوجد أي مبلغ مستحق عليكم لهذا العرض. إذا دفعتم شيئًا، تواصلوا مع ليب لاسترداده.\n\nليب لقطع الغيار`
    : `Hello ${s.payer_name || ''},\n\nYou confirmed your share of quotation ${q.id} from Leap Auto Parts, but it expired before every payer confirmed, so no order was placed.\nNothing is owed for this quotation. If you paid anything, contact Leap to get it back.\n\nLeap Auto Parts`;
  return { to: s.payer_email, subject, text, html: `<p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>` };
}

async function sendEmailStrict(msg) {
  const client = require('../email/client');
  if (!client.isEmailConfigured()) throw new Error('email is not set up on the server');
  await client.sendEmail(msg);
}

// The quotations a check looks at: open (not ordered/cancelled) and not ordered through the basket.
const NOT_IN_BASKET_ORDER = `NOT EXISTS (SELECT 1 FROM order_line_items oli WHERE oli.quotation_id = q.id)`;

async function sharesOf(id) { return (await db.query('SELECT * FROM quotation_shares WHERE quotation_id = $1 ORDER BY id', [id])).rows; }

async function remind(q, kind) {
  const shares = await sharesOf(q.id);
  const waiting = shares.filter((s) => !s.confirmed_at);
  if (!waiting.length || !shares.some((s) => s.confirmed_at)) return 0;
  const mine = waiting.some((s) => s.payer === 'buyer');
  const msg = mine && !waiting.some((s) => s.payer === 'party') ? words.confirmMine(q, kind) : words.chaseOther(q, kind);
  try {
    await createNotification({ userId: q.buyer_id, type: 'order_status', ...msg, linkType: null, linkId: null });
    await record(q.id, kind === 'last' ? 'reminder_last' : 'reminder_first', `${kind === 'last' ? 'Last call' : 'Reminder'} to the buyer: ${waiting.map((s) => payerLabel(s, q)).join(', ')} not confirmed yet`);
  } catch (err) {
    await record(q.id, kind === 'last' ? 'reminder_last' : 'reminder_first', `Reminder to the buyer could not be sent: ${err.message}`, true);
    await tellAdmins({ title: `A quotation reminder failed: ${q.id}`, body: `The buyer could not be reminded (${err.message}).` }).catch(() => {});
  }
  return 1;
}

async function handleExpiry(q, rules) {
  const shares = await sharesOf(q.id);
  const confirmed = shares.filter((s) => s.confirmed_at);
  if (confirmed.length === 0) {
    if (rules.expiredNoneTellBuyer) {
      try { await createNotification({ userId: q.buyer_id, type: 'order_status', ...words.expiredNone(q), linkType: null, linkId: null }); await record(q.id, 'expired', 'Expired with no share confirmed: the buyer was told'); }
      catch (err) { await record(q.id, 'expired', `Expired; the buyer could not be told: ${err.message}`, true); }
    } else await record(q.id, 'expired', 'Expired with no share confirmed');
    return;
  }
  const told = [];
  if (rules.expiredTellBuyer) {
    try { await createNotification({ userId: q.buyer_id, type: 'order_status', ...words.expiredSome(q), linkType: null, linkId: null }); told.push('the buyer'); }
    catch (err) { await record(q.id, 'expired_notice', `The buyer could not be told: ${err.message}`, true); }
  }
  if (rules.expiredTellPayer) {
    for (const s of confirmed.filter((x) => x.payer === 'party' && x.payer_email)) {
      try { await sendEmailStrict(payerEmail(q, s)); told.push(`${s.payer_name || partyLabel(q)} (email)`); }
      catch (err) {
        await record(q.id, 'expired_notice', `The email to ${s.payer_name || partyLabel(q)} could not be sent: ${err.message}`, true);
        await tellAdmins({ title: `A quotation email failed: ${q.id}`, body: `${s.payer_name || partyLabel(q)} confirmed a share but could not be told it expired (${err.message}). Contact them.` }).catch(() => {});
      }
    }
  }
  if (rules.expiredTellAdmin) {
    try {
      await tellAdmins({ title: `Quotation ${q.id} expired with a confirmed share`, body: `${confirmed.map((s) => `${s.payer === 'party' ? partyLabel(q) : 'The buyer'} ${Number(s.percent)}%`).join(', ')} confirmed; ${shares.filter((s) => !s.confirmed_at).map((s) => `${s.payer === 'party' ? partyLabel(q) : 'the buyer'} ${Number(s.percent)}%`).join(', ')} did not. No order; nothing is owed.` });
      told.push('Leap');
    } catch (err) { await record(q.id, 'expired_notice', `Leap could not be told: ${err.message}`, true); }
  }
  await record(q.id, 'expired', `Expired with ${confirmed.length} of ${shares.length} shares confirmed: no order${told.length ? `; told ${told.join(', ')}` : ''}`);
}

const riyadh = (d) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 };
};

async function report(rules, now) {
  // failures already went straight away (above); here: the rest, every time or once a day
  if (rules.reportMode === 'fail') { await db.query('UPDATE quotation_events SET reported_at = now() WHERE reported_at IS NULL'); return 0; }
  if (rules.reportMode === 'daily') {
    const t = riyadh(now);
    if (t.hour < rules.reportHour) return 0;
    const claim = await db.query('UPDATE quotation_rules SET last_report_on = $1::date WHERE id = 1 AND (last_report_on IS NULL OR last_report_on < $1::date) RETURNING id', [t.day]);
    if (!claim.rows.length) return 0;
  }
  const { rows } = await db.query("UPDATE quotation_events SET reported_at = now() WHERE reported_at IS NULL AND NOT failed AND kind IN ('reminder_first', 'reminder_last', 'expired') RETURNING quotation_id, kind, detail");
  await db.query('UPDATE quotation_events SET reported_at = now() WHERE reported_at IS NULL');
  if (!rows.length) return 0;
  if (rules.reportMode === 'every') {
    for (const e of rows) await tellAdmins({ title: `Quotation ${e.quotation_id}`, body: e.detail });
    return rows.length;
  }
  const n = (k) => rows.filter((e) => e.kind === k).length;
  await tellAdmins({ title: `Quotations since yesterday: ${rows.length} automatic step${rows.length === 1 ? '' : 's'}`,
    body: `Reminders ${n('reminder_first')}, last calls ${n('reminder_last')}, expired ${n('expired')}. See Orders > Quotations.` });
  return 1;
}

async function runChecks(now = new Date()) {
  const rules = await getRules();
  const at = new Date(now).toISOString();
  const done = { first: 0, last: 0, expired: 0, reported: 0 };
  if (rules.remindOn) {
    const { rows: first } = await db.query(
      `UPDATE quotations q SET reminded_first_at = $1
       WHERE q.status = 'open' AND q.order_id IS NULL AND q.reminded_first_at IS NULL AND q.expires_at > $1 AND ${NOT_IN_BASKET_ORDER}
         AND EXISTS (SELECT 1 FROM quotation_shares s WHERE s.quotation_id = q.id AND s.confirmed_at IS NULL)
         AND (SELECT MIN(s.confirmed_at) FROM quotation_shares s WHERE s.quotation_id = q.id) <= $1::timestamptz - make_interval(days => $2)
       RETURNING q.*`, [at, rules.remindAfterDays]);
    for (const q of first) done.first += await remind(q, 'first');
    if (rules.remindBeforeDays > 0) {
      const { rows: last } = await db.query(
        `UPDATE quotations q SET reminded_last_at = $1
         WHERE q.status = 'open' AND q.order_id IS NULL AND q.reminded_last_at IS NULL AND q.expires_at > $1 AND ${NOT_IN_BASKET_ORDER}
           AND q.expires_at <= $1::timestamptz + make_interval(days => $2)
           AND EXISTS (SELECT 1 FROM quotation_shares s WHERE s.quotation_id = q.id AND s.confirmed_at IS NULL)
           AND EXISTS (SELECT 1 FROM quotation_shares s WHERE s.quotation_id = q.id AND s.confirmed_at IS NOT NULL)
         RETURNING q.*`, [at, rules.remindBeforeDays]);
      for (const q of last) done.last += await remind(q, 'last');
    }
  }
  const { rows: expired } = await db.query(
    `UPDATE quotations q SET expiry_handled_at = $1
     WHERE q.status = 'open' AND q.order_id IS NULL AND q.expiry_handled_at IS NULL AND q.expires_at <= $1 AND ${NOT_IN_BASKET_ORDER}
     RETURNING q.*`, [at]);
  for (const q of expired) { await handleExpiry(q, rules); done.expired += 1; }
  try { done.reported = await report(rules, now); } catch (err) { console.warn('[quotations] report (non-fatal):', err.message); }
  return done;
}

/** Step 4: on renewal, keep each share that was confirmed on the old quotation if its amount is the same (or within N%), never all of them. */
async function carryShares(client, oldId, newId, rules) {
  if (rules.carryMode === 'never') return 0;
  const { rows: olds } = await client.query('SELECT * FROM quotation_shares WHERE quotation_id = $1 ORDER BY id', [oldId]);
  const { rows: news } = await client.query('SELECT * FROM quotation_shares WHERE quotation_id = $1 ORDER BY id', [newId]);
  const keep = [];
  news.forEach((n, i) => {
    const o = olds[i];
    if (!o || !o.confirmed_at || o.payer !== n.payer || Number(o.percent) !== Number(n.percent)) return;
    const a = Number(o.amount_usd), b = Number(n.amount_usd);
    const ok = rules.carryMode === 'same' ? Math.abs(a - b) < 0.005 : a > 0 && (Math.abs(b - a) / a) * 100 <= rules.carryPercent + 1e-9;
    if (ok) keep.push([n, o]);
  });
  if (keep.length === 0 || keep.length >= news.length) return 0;      // never every share: the last one confirmed places the order
  for (const [n, o] of keep) {
    await client.query(`UPDATE quotation_shares SET confirmed_at = $2, payer_name = $3, payer_email = $4, payer_phone = $5, payment_method = $6, carried_from_share_id = $7
      WHERE id = $1 AND confirmed_at IS NULL`, [n.id, o.confirmed_at, o.payer_name, o.payer_email, o.payer_phone, o.payment_method, o.id]);
  }
  return keep.length;
}

async function history(quotationId) {
  const { rows } = await db.query('SELECT kind, detail, failed, created_at FROM quotation_events WHERE quotation_id = $1 ORDER BY created_at, id', [quotationId]).catch(() => ({ rows: [] }));
  return rows.map((e) => ({ kind: e.kind, detail: e.detail, failed: e.failed, at: new Date(e.created_at).toISOString() }));
}

function startScheduledQuotationCheck() {
  const tick = async () => { try { await runChecks(); } catch (err) { console.error('[quotations] check failed (non-fatal, retried in 15 minutes):', err.message); } };
  setTimeout(tick, 90 * 1000);
  setInterval(tick, 15 * 60 * 1000);
}

module.exports = { DEFAULTS, RulesError, getRules, saveRules, validate, runChecks, carryShares, history, record, startScheduledQuotationCheck };
