// patch-investors (migration 198): investors for a supplier's warehouse.
// patch-investor-arabic (migration 199): the project's Arabic name, Arabic part names (typed, or taken from the supplier's products).
//   Admin: turn it on for a supplier (OFF by default), the terms (shares, share value, 5–30 shares each, investors' % of the net profit, term),
//          change an investor's shares or stop their access, publish or send back what the supplier sends, mark a half-year as paid.
//   Supplier (only while it is on): invite investors by email, cancel an invitation, write drafts (monthly report, stock count, purchases,
//          half-year close) and send them for approval.
//   Investor (only while it is on and their access is active): read the published numbers and the warehouse's sales (never customers' details,
//          never other investors). No money moves here.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../../../db/pool');

class InvestorError extends Error { constructor(message, status = 400, code) { super(message); this.status = status; this.code = code; } }
const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';
const KINDS = ['monthly', 'stock', 'purchases', 'half_year'];
const INVITE_DAYS = 14;
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const n2 = (x) => Math.round(Number(x) * 100) / 100;
const day = (d) => (d ? (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10)) : null);
const maskEmail = (e) => String(e || '').replace(/^(.)[^@]*@/, '$1•••@');

// ---------- program ----------
const toProgram = (r, supplierId) => (r ? {
  supplierId: r.supplier_id, enabled: Boolean(r.enabled), projectName: r.project_name, projectNameAr: r.project_name_ar || '', totalShares: Number(r.total_shares), shareValue: Number(r.share_value),
  currency: r.currency_code, minShares: Number(r.min_shares), maxShares: Number(r.max_shares), investorProfitPct: Number(r.investor_profit_pct),
  startsOn: day(r.starts_on), endsOn: day(r.ends_on), updatedAt: r.updated_at || null,
} : { supplierId, enabled: false, projectName: '', projectNameAr: '', totalShares: 200, shareValue: 1000, currency: 'SAR', minShares: 5, maxShares: 30, investorProfitPct: 50, startsOn: null, endsOn: null, updatedAt: null });

async function getProgram(supplierId, client = db) {
  const { rows } = await client.query('SELECT * FROM supplier_investor_programs WHERE supplier_id = $1', [supplierId]);
  return toProgram(rows[0], supplierId);
}
async function event(client, { supplierId, investorId = null, publicationId = null, actorId = null, kind, detail = '' }) {
  await client.query('INSERT INTO investor_events (supplier_id, investor_id, publication_id, actor_id, kind, detail) VALUES ($1, $2, $3, $4, $5, $6)',
    [supplierId, investorId, publicationId, actorId, kind, String(detail).slice(0, 1000)]);
}
async function sharesTaken(supplierId, client = db, exceptId = null) {
  const { rows } = await client.query("SELECT COALESCE(SUM(shares), 0)::int AS n FROM investors WHERE supplier_id = $1 AND status IN ('invited', 'active') AND id IS DISTINCT FROM $2", [supplierId, exceptId]);
  return rows[0].n;
}

const toInvestor = (r, { full = true } = {}) => ({
  id: r.id, name: r.name, email: full ? r.email : maskEmail(r.email), shares: Number(r.shares), status: r.status,
  invitedAt: r.invited_at, acceptedAt: r.accepted_at || null, stoppedAt: r.stopped_at || null, inviteExpired: r.status === 'invited' && r.invite_expires_at && new Date(r.invite_expires_at) < new Date(),
});
async function listInvestors(supplierId, opts) {
  const { rows } = await db.query("SELECT * FROM investors WHERE supplier_id = $1 AND status <> 'cancelled' ORDER BY status = 'stopped', invited_at", [supplierId]);
  return rows.map((r) => toInvestor(r, opts));
}

// ---------- publications ----------
function num(v, label, { min = 0, max = 1e10, int = false } = {}) {
  if (v === '' || v == null) return 0;
  const x = Number(v);
  if (!Number.isFinite(x) || x < min || x > max) throw new InvestorError(`${label}: a number from ${min} up.`);
  return int ? Math.round(x) : n2(x);
}
const text = (v, label, max = 160) => { const s = String(v == null ? '' : v).trim(); if (s.length > max) throw new InvestorError(`${label}: at most ${max} characters.`); return s; };

/** Checks and tidies a draft's numbers, by kind. Derived numbers (net, landed cost, per share) are worked out here. */
function cleanData(kind, d, program) {
  const x = d || {};
  if (kind === 'monthly') {
    const v = { sales: num(x.sales, 'Sales'), cogs: num(x.cogs, 'Cost of parts sold'), rent: num(x.rent, 'Rent'), salaries: num(x.salaries, 'Salaries'),
      operations: num(x.operations, 'Operations'), equipment: num(x.equipment, 'Equipment wear'), other: num(x.other, 'Other costs'), note: text(x.note, 'Note', 1000) };
    v.gross = n2(v.sales - v.cogs);
    v.costs = n2(v.rent + v.salaries + v.operations + v.equipment + v.other);
    v.net = n2(v.gross - v.costs);
    return v;
  }
  if (kind === 'stock' || kind === 'purchases') {
    const rows = Array.isArray(x.rows) ? x.rows : [];
    if (rows.length === 0) throw new InvestorError('Add at least one line.');
    if (rows.length > 500) throw new InvestorError('At most 500 lines.');
    const out = rows.map((r, i) => {
      const part = text(r.part, `Line ${i + 1}: part`);
      if (!part) throw new InvestorError(`Line ${i + 1}: the part's name is missing.`);
      const partAr = text(r.partAr, `Line ${i + 1}: part (Arabic)`);      // patch-investor-arabic: shown to investors in Arabic
      if (kind === 'stock') {
        return { part, partAr, available: num(r.available, `Line ${i + 1}: available`, { int: true }), reserved: num(r.reserved, `Line ${i + 1}: reserved`, { int: true }),
          sold: num(r.sold, `Line ${i + 1}: sold`, { int: true }), returned: num(r.returned, `Line ${i + 1}: returned`, { int: true }),
          damaged: num(r.damaged, `Line ${i + 1}: damaged`, { int: true }), value: num(r.value, `Line ${i + 1}: value`), ageDays: num(r.ageDays, `Line ${i + 1}: age`, { int: true, max: 10000 }) };
      }
      const qty = num(r.qty, `Line ${i + 1}: quantity`, { int: true, min: 1 });
      const invoice = num(r.invoice, `Line ${i + 1}: invoice`); const freight = num(r.freight, `Line ${i + 1}: freight and clearing`);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) ? r.date : null;
      if (!date) throw new InvestorError(`Line ${i + 1}: the date is missing.`);
      return { date, part, partAr, qty, invoice, freight, landedEach: n2((invoice + freight) / qty) };
    });
    return { rows: out, note: text(x.note, 'Note', 1000), total: n2(out.reduce((s, r) => s + (kind === 'stock' ? r.value : r.invoice + r.freight), 0)) };
  }
  // half_year
  const v = { cogs: num(x.cogs, 'Cost of parts sold'), gross: num(x.gross, 'Gross profit'), costs: num(x.costs, 'Warehouse costs'), note: text(x.note, 'Note', 1000) };
  v.net = n2(v.gross - v.costs);
  v.investorsPart = n2(Math.max(0, v.net) * program.investorProfitPct / 100);
  v.perShare = n2(v.investorsPart / program.totalShares);
  return v;
}
const toPublication = (r) => ({ id: r.id, kind: r.kind, periodLabel: r.period_label, periodEnd: day(r.period_end), data: r.data, status: r.status, paidOn: day(r.paid_on),
  createdAt: r.created_at, updatedAt: r.updated_at || null, submittedAt: r.submitted_at || null, decidedAt: r.decided_at || null, adminNote: r.admin_note || null });

async function tellAdmins(title, body, supplierId) {
  try {
    const { createNotification } = require('../notifications/helpers');
    const { rows } = await db.query("SELECT id FROM users WHERE role = 'admin'");
    for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', title, body, linkType: 'supplier', linkId: supplierId });
  } catch (err) { console.warn('[investors] admin notice (non-fatal):', err.message); }
}
async function tellInvestors(supplierId, title, body) {
  try {
    const { createNotification } = require('../notifications/helpers');
    const { rows } = await db.query("SELECT user_id FROM investors WHERE supplier_id = $1 AND status = 'active' AND user_id IS NOT NULL", [supplierId]);
    for (const u of rows) await createNotification({ userId: u.user_id, type: 'supplier_message', title, body, linkType: null, linkId: null });
  } catch (err) { console.warn('[investors] investor notice (non-fatal):', err.message); }
}

// ---------- admin ----------
async function adminView(supplierId) {
  const { rows: s } = await db.query('SELECT id, name FROM suppliers WHERE id = $1', [supplierId]);
  if (!s.length) throw new InvestorError('Unknown supplier.', 404);
  const program = await getProgram(supplierId);
  const { rows: pubs } = await db.query("SELECT * FROM investor_publications WHERE supplier_id = $1 AND status <> 'draft' ORDER BY (status = 'submitted') DESC, period_end DESC, id DESC LIMIT 60", [supplierId]);
  const { rows: ev } = await db.query('SELECT e.*, u.name AS actor_name FROM investor_events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.supplier_id = $1 ORDER BY e.id DESC LIMIT 30', [supplierId]);
  return { supplierName: s[0].name, program, sharesTaken: await sharesTaken(supplierId), investors: await listInvestors(supplierId),
    publications: pubs.map(toPublication), events: ev.map((e) => ({ at: e.created_at, kind: e.kind, detail: e.detail, by: e.actor_name || null })) };
}

async function adminSaveProgram(supplierId, body, adminId) {
  const b = body || {};
  const { rows: s } = await db.query('SELECT id FROM suppliers WHERE id = $1', [supplierId]);
  if (!s.length) throw new InvestorError('Unknown supplier.', 404);
  const p = {
    enabled: b.enabled === true, projectName: text(b.projectName, 'Project', 160), projectNameAr: text(b.projectNameAr, 'Project (Arabic)', 160),      // patch-investor-arabic
    totalShares: num(b.totalShares, 'Shares', { int: true, min: 1, max: 100000 }), shareValue: num(b.shareValue, 'Share value', { min: 0.01 }),
    currency: /^[A-Z]{3}$/.test(String(b.currency || '')) ? b.currency : null,
    minShares: num(b.minShares, 'Least shares each', { int: true, min: 1 }), maxShares: num(b.maxShares, 'Most shares each', { int: true, min: 1 }),
    investorProfitPct: num(b.investorProfitPct, "Investors' part of the net profit", { max: 100 }),
    startsOn: /^\d{4}-\d{2}-\d{2}$/.test(String(b.startsOn || '')) ? b.startsOn : null, endsOn: /^\d{4}-\d{2}-\d{2}$/.test(String(b.endsOn || '')) ? b.endsOn : null,
  };
  if (!p.currency) throw new InvestorError('Currency: three letters, like SAR.');
  if (p.maxShares < p.minShares) throw new InvestorError('Most shares each must not be less than the least.');
  if (p.maxShares > p.totalShares) throw new InvestorError('Most shares each must not be more than all the shares.');
  if (p.enabled && (!p.projectName || !p.startsOn || !p.endsOn)) throw new InvestorError('To turn it on, give the project a name and the term (start and end).');
  if (p.startsOn && p.endsOn && p.endsOn <= p.startsOn) throw new InvestorError('The term must end after it starts.');
  const taken = await sharesTaken(supplierId);
  if (taken > p.totalShares) throw new InvestorError(`${taken} shares are already taken: all the shares cannot be fewer.`);
  const before = await getProgram(supplierId);
  await db.query(
    `INSERT INTO supplier_investor_programs (supplier_id, enabled, project_name, total_shares, share_value, currency_code, min_shares, max_shares, investor_profit_pct, starts_on, ends_on, updated_at, updated_by, project_name_ar)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), $12, $13)
     ON CONFLICT (supplier_id) DO UPDATE SET enabled = EXCLUDED.enabled, project_name = EXCLUDED.project_name, project_name_ar = EXCLUDED.project_name_ar, total_shares = EXCLUDED.total_shares, share_value = EXCLUDED.share_value,
       currency_code = EXCLUDED.currency_code, min_shares = EXCLUDED.min_shares, max_shares = EXCLUDED.max_shares, investor_profit_pct = EXCLUDED.investor_profit_pct,
       starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [supplierId, p.enabled, p.projectName, p.totalShares, p.shareValue, p.currency, p.minShares, p.maxShares, p.investorProfitPct, p.startsOn, p.endsOn, adminId || null, p.projectNameAr]);
  const changes = Object.keys(p).filter((k) => String(p[k]) !== String(before[k])).map((k) => `${k}: ${before[k]} → ${p[k]}`);
  if (changes.length) await event(db, { supplierId, actorId: adminId, kind: 'program', detail: changes.join('; ') });
  return adminView(supplierId);
}

async function adminChangeInvestor(supplierId, investorId, body, adminId) {
  const b = body || {};
  const { rows } = await db.query('SELECT * FROM investors WHERE id = $1 AND supplier_id = $2', [investorId, supplierId]);
  const inv = rows[0];
  if (!inv) throw new InvestorError('Unknown investor.', 404);
  if (b.action === 'stop') {
    if (!['invited', 'active'].includes(inv.status)) throw new InvestorError('Already stopped.', 409);
    await db.query("UPDATE investors SET status = 'stopped', stopped_at = now(), invite_token_hash = NULL WHERE id = $1", [inv.id]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'stopped', detail: `${inv.name}: access stopped by LEAP` });
  } else if (b.action === 'restore') {
    if (inv.status !== 'stopped' || !inv.user_id) throw new InvestorError('Only a stopped investor who had signed in can be given access again.', 409);
    const program = await getProgram(supplierId);
    if ((await sharesTaken(supplierId)) + inv.shares > program.totalShares) throw new InvestorError('Not enough shares left.', 409);
    await db.query("UPDATE investors SET status = 'active', stopped_at = NULL WHERE id = $1", [inv.id]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'restored', detail: `${inv.name}: access given again` });
  } else if (b.action === 'shares') {
    const program = await getProgram(supplierId);
    const shares = num(b.shares, 'Shares', { int: true, min: program.minShares, max: program.maxShares });
    if ((await sharesTaken(supplierId, db, inv.id)) + shares > program.totalShares) throw new InvestorError('Not enough shares left.', 409);
    await db.query('UPDATE investors SET shares = $2 WHERE id = $1', [inv.id, shares]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'shares', detail: `${inv.name}: ${inv.shares} → ${shares} shares (written agreement)` });
  } else throw new InvestorError('Unknown action.');
  return adminView(supplierId);
}

async function adminDecide(supplierId, pubId, body, adminId) {
  const b = body || {};
  const { rows } = await db.query('SELECT * FROM investor_publications WHERE id = $1 AND supplier_id = $2', [pubId, supplierId]);
  const p = rows[0];
  if (!p) throw new InvestorError('Unknown report.', 404);
  const note = text(b.note, 'Note', 1000);
  if (b.decision === 'publish' || b.decision === 'reject') {
    if (p.status !== 'submitted') throw new InvestorError('Only a report sent for approval can be published or sent back.', 409);
    if (b.decision === 'reject' && !note) throw new InvestorError('Say what to fix, for the supplier.');
    const status = b.decision === 'publish' ? 'published' : 'rejected';
    await db.query('UPDATE investor_publications SET status = $2, decided_by = $3, decided_at = now(), admin_note = $4 WHERE id = $1', [p.id, status, adminId || null, note || null]);
    await event(db, { supplierId, publicationId: p.id, actorId: adminId, kind: status, detail: `${p.kind} ${p.period_label}${note ? `: ${note}` : ''}` });
    if (status === 'published') await tellInvestors(supplierId, `New for investors: ${p.period_label}`, 'A new report is published in your investor account.');
  } else if (b.decision === 'paid') {
    if (p.kind !== 'half_year' || p.status !== 'published') throw new InvestorError('Only a published half-year close can be marked paid.', 409);
    const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(String(b.paidOn || '')) ? b.paidOn : null;
    if (!paidOn) throw new InvestorError('Give the day it was paid.');
    await db.query('UPDATE investor_publications SET paid_on = $2 WHERE id = $1', [p.id, paidOn]);
    await event(db, { supplierId, publicationId: p.id, actorId: adminId, kind: 'paid', detail: `${p.period_label}: distribution paid on ${paidOn}` });
    await tellInvestors(supplierId, `Distribution paid: ${p.period_label}`, 'Your share of the profit for this half-year is marked as paid.');
  } else throw new InvestorError('Unknown decision.');
  return adminView(supplierId);
}

// ---------- supplier ----------
async function requireOn(supplierId, client = db) {
  const program = await getProgram(supplierId, client);
  if (!program.enabled) throw new InvestorError('Investors are not turned on for your account.', 403, 'investors_off');
  return program;
}
async function supplierView(supplierId) {
  const program = await getProgram(supplierId);
  if (!program.enabled) return { enabled: false };
  const { rows: pubs } = await db.query('SELECT * FROM investor_publications WHERE supplier_id = $1 ORDER BY period_end DESC, id DESC LIMIT 100', [supplierId]);
  return { enabled: true, program, sharesTaken: await sharesTaken(supplierId), investors: await listInvestors(supplierId), publications: pubs.map(toPublication) };
}

async function sendInvite(inv, program, supplierName, token) {
  const url = `${PORTAL()}/?investor=${encodeURIComponent(token)}`;
  try {
    const { shell, section, escapeHtml: esc } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const ar = `تمت دعوتك لمتابعة مشروع «${program.projectNameAr || program.projectName}» كمستثمر (${inv.shares} حصة). اضغط الزر لإنشاء كلمة المرور ثم ادخل إلى حسابك للاطلاع على بيانات المستودع. الرابط صالح ${INVITE_DAYS} يوماً.`;
    const en = `${supplierName} invites you to follow “${program.projectName}” as an investor (${inv.shares} shares). Press the button to choose your password, then sign in to see the warehouse's numbers. The link works for ${INVITE_DAYS} days.`;
    const html = shell(section({ heading: 'دعوة مستثمر · Investor invitation', bodyHtml: `<p dir="rtl" style="margin:0 0 10px;">${esc(ar)}</p><p style="margin:0 0 10px;">${esc(en)}</p><p style="font-size:12px;color:#6B7280;margin:0;">${esc(url)}</p>`, ctaUrl: url, ctaLabel: 'إنشاء الحساب · Create your account' }));
    await sendTransactionalEmail({ to: inv.email, subject: `دعوة مستثمر · Investor invitation: ${program.projectName}`, html, text: `${ar}\n\n${en}\n\n${url}`, fallbackLogLabel: 'investor-invite' });
  } catch (err) { console.error('[investors] invitation email failed:', err.message); throw new InvestorError('The invitation was saved but the email could not be sent. Press "Send again" later.', 502, 'email_failed'); }
}

async function invite(supplierId, body, actorId) {
  const b = body || {};
  const program = await requireOn(supplierId);
  const name = text(b.name, 'Name', 120);
  const email = String(b.email || '').trim().toLowerCase();
  if (!name) throw new InvestorError('Write the investor\'s full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new InvestorError('Write a valid email.');
  const shares = num(b.shares, 'Shares', { int: true, min: program.minShares, max: program.maxShares });
  const { rows: used } = await db.query('SELECT 1 FROM users WHERE lower(email) = $1', [email]);
  if (used.length) throw new InvestorError('This email already has a LEAP account. Ask the investor for another email.', 409, 'email_in_use');
  const { rows: open } = await db.query("SELECT 1 FROM investors WHERE supplier_id = $1 AND lower(email) = $2 AND status IN ('invited', 'active')", [supplierId, email]);
  if (open.length) throw new InvestorError('This person is already invited.', 409, 'already_invited');
  const left = program.totalShares - (await sharesTaken(supplierId));
  if (shares > left) throw new InvestorError(`Only ${left} shares are left.`, 409, 'not_enough_shares');
  const token = crypto.randomBytes(24).toString('base64url');
  const { rows } = await db.query(
    `INSERT INTO investors (supplier_id, name, email, shares, invite_token_hash, invite_expires_at, invited_by) VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6), $7) RETURNING *`,
    [supplierId, name, email, shares, hash(token), INVITE_DAYS, actorId || null]);
  await event(db, { supplierId, investorId: rows[0].id, actorId, kind: 'invited', detail: `${name} (${maskEmail(email)}), ${shares} shares` });
  const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
  await sendInvite(rows[0], program, s[0] ? s[0].name : 'LEAP', token);
  return supplierView(supplierId);
}

async function supplierChangeInvite(supplierId, investorId, action, actorId) {
  const program = await requireOn(supplierId);
  const { rows } = await db.query('SELECT * FROM investors WHERE id = $1 AND supplier_id = $2', [investorId, supplierId]);
  const inv = rows[0];
  if (!inv) throw new InvestorError('Unknown investor.', 404);
  if (inv.status !== 'invited') throw new InvestorError('Only an invitation not yet accepted can be changed here. For anything else, ask LEAP.', 409);
  if (action === 'cancel') {
    await db.query("UPDATE investors SET status = 'cancelled', invite_token_hash = NULL WHERE id = $1", [inv.id]);
    await event(db, { supplierId, investorId: inv.id, actorId, kind: 'cancelled', detail: `${inv.name}: invitation cancelled` });
  } else if (action === 'resend') {
    const token = crypto.randomBytes(24).toString('base64url');
    await db.query('UPDATE investors SET invite_token_hash = $2, invite_expires_at = now() + make_interval(days => $3) WHERE id = $1', [inv.id, hash(token), INVITE_DAYS]);
    await event(db, { supplierId, investorId: inv.id, actorId, kind: 'resent', detail: `${inv.name}: invitation sent again` });
    const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
    await sendInvite(inv, program, s[0] ? s[0].name : 'LEAP', token);
  } else throw new InvestorError('Unknown action.');
  return supplierView(supplierId);
}

async function saveDraft(supplierId, body, actorId) {
  const b = body || {};
  const program = await requireOn(supplierId);
  if (!KINDS.includes(b.kind)) throw new InvestorError('Unknown kind of report.');
  const periodLabel = text(b.periodLabel, 'Period', 80);
  if (!periodLabel) throw new InvestorError('Name the period (for example "December 2027").');
  const periodEnd = /^\d{4}-\d{2}-\d{2}$/.test(String(b.periodEnd || '')) ? b.periodEnd : null;
  if (!periodEnd) throw new InvestorError('Give the last day of the period.');
  const data = cleanData(b.kind, b.data, program);
  await fillArabicNames(supplierId, data);      // patch-investor-arabic
  await translateToArabic(data);
  if (b.id) {
    const { rows } = await db.query('SELECT * FROM investor_publications WHERE id = $1 AND supplier_id = $2', [b.id, supplierId]);
    if (!rows.length) throw new InvestorError('Unknown report.', 404);
    if (!['draft', 'rejected'].includes(rows[0].status)) throw new InvestorError('A report sent for approval or published cannot be changed.', 409);
    await db.query("UPDATE investor_publications SET kind = $2, period_label = $3, period_end = $4, data = $5, status = 'draft', updated_at = now() WHERE id = $1", [b.id, b.kind, periodLabel, periodEnd, JSON.stringify(data)]);
    return { id: Number(b.id), ...(await supplierView(supplierId)) };
  }
  const { rows } = await db.query('INSERT INTO investor_publications (supplier_id, kind, period_label, period_end, data, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [supplierId, b.kind, periodLabel, periodEnd, JSON.stringify(data), actorId || null]);
  return { id: rows[0].id, ...(await supplierView(supplierId)) };
}

async function supplierPublicationAction(supplierId, pubId, action, actorId) {
  await requireOn(supplierId);
  const { rows } = await db.query('SELECT * FROM investor_publications WHERE id = $1 AND supplier_id = $2', [pubId, supplierId]);
  const p = rows[0];
  if (!p) throw new InvestorError('Unknown report.', 404);
  if (!['draft', 'rejected'].includes(p.status)) throw new InvestorError('Only a draft can be sent or deleted.', 409);
  if (action === 'submit') {
    await db.query("UPDATE investor_publications SET status = 'submitted', submitted_at = now() WHERE id = $1", [p.id]);
    await event(db, { supplierId, publicationId: p.id, actorId, kind: 'submitted', detail: `${p.kind} ${p.period_label}` });
    const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
    await tellAdmins(`Investor report to approve: ${s[0] ? s[0].name : supplierId}`, `${p.period_label} was sent for approval. Open the supplier > Investors to publish it or send it back.`, supplierId);
  } else if (action === 'delete') {
    await db.query('DELETE FROM investor_publications WHERE id = $1', [p.id]);
  } else throw new InvestorError('Unknown action.');
  return supplierView(supplierId);
}

// patch-investor-arabic: a line without an Arabic name gets the Arabic name of the supplier's product with the same name, when there is one
async function fillArabicNames(supplierId, data) {
  const rows = (data && data.rows) || [];
  const missing = Array.from(new Set(rows.filter((r) => !r.partAr).map((r) => r.part.toLowerCase())));
  if (!missing.length) return;
  const { rows: found } = await db.query(
    "SELECT DISTINCT ON (lower(name)) lower(name) AS k, name_ar FROM products WHERE supplier_id = $1 AND deleted_at IS NULL AND COALESCE(name_ar, '') <> '' AND lower(name) = ANY($2) ORDER BY lower(name), id",
    [supplierId, missing]);
  const map = Object.fromEntries(found.map((f) => [f.k, f.name_ar]));
  for (const r of rows) if (!r.partAr && map[r.part.toLowerCase()]) r.partAr = map[r.part.toLowerCase()];
}

// patch-investor-arabic: what is still only in another language (a part name, the note) is translated to Arabic once, when the draft is saved,
// with LEAP's translation service (DeepL or Google). Best-effort: without it, or if it fails, the text stays as typed and the draft is saved.
const hasArabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));
async function translateToArabic(data) {
  try {
    const mt = require('../shared/machineTranslate');
    if (!mt.isConfigured()) return;
    const rows = (data && data.rows) || [];
    const need = rows.filter((r) => !r.partAr && !hasArabic(r.part));
    const texts = need.map((r) => r.part);
    const noteIdx = data.note && !hasArabic(data.note) ? texts.push(data.note) - 1 : -1;
    if (!texts.length) return;
    const out = await mt.translateMany(texts, null, 'ar');
    need.forEach((r, i) => { if (out[i] && hasArabic(out[i])) r.partAr = String(out[i]).slice(0, 160); });
    if (noteIdx >= 0 && out[noteIdx] && hasArabic(out[noteIdx])) data.noteAr = String(out[noteIdx]).slice(0, 1000);
  } catch (err) { console.warn('[investors] Arabic translation skipped:', err.message); }
}

/** Stock count: the supplier's products as a starting point (name, stock, value at the supplier's price). */
async function stockFill(supplierId) {
  await requireOn(supplierId);
  const { rows } = await db.query(
    `SELECT name, name_ar, COALESCE(stock_quantity, 0)::int AS stock, COALESCE(price, 0) AS price, created_at FROM products
     WHERE supplier_id = $1 AND deleted_at IS NULL ORDER BY name LIMIT 500`, [supplierId]);
  return rows.map((r) => ({ part: r.name, partAr: r.name_ar || '', available: r.stock, reserved: 0, sold: 0, returned: 0, damaged: 0, value: n2(r.stock * Number(r.price)), ageDays: Math.max(0, Math.round((Date.now() - new Date(r.created_at).getTime()) / 86400000)) }));
}

// ---------- invitation ----------
async function inviteInfo(token) {
  const { rows } = await db.query(
    `SELECT i.*, s.name AS supplier_name, p.project_name, p.project_name_ar, p.enabled FROM investors i JOIN suppliers s ON s.id = i.supplier_id
     LEFT JOIN supplier_investor_programs p ON p.supplier_id = i.supplier_id WHERE i.invite_token_hash = $1`, [hash(token)]);
  const r = rows[0];
  if (!r || r.status !== 'invited' || !r.enabled) throw new InvestorError('This invitation is no longer valid. Ask for a new one.', 404, 'invite_invalid');
  if (new Date(r.invite_expires_at) < new Date()) throw new InvestorError('This invitation has expired. Ask for a new one.', 410, 'invite_expired');
  return { name: r.name, email: maskEmail(r.email), shares: Number(r.shares), supplierName: r.supplier_name, projectName: r.project_name, projectNameAr: r.project_name_ar || '' };
}

async function accept(token, password) {
  const pw = String(password || '');
  if (pw.length < 12 || pw.length > 200) throw new InvestorError('The password needs at least 12 characters.', 400, 'password_too_short');
  const client = await db.getPool().connect();
  let user;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT i.*, (SELECT p.enabled FROM supplier_investor_programs p WHERE p.supplier_id = i.supplier_id) AS enabled FROM investors i WHERE i.invite_token_hash = $1 FOR UPDATE`, [hash(token)]);
    const inv = rows[0];
    if (!inv || inv.status !== 'invited' || !inv.enabled) throw new InvestorError('This invitation is no longer valid. Ask for a new one.', 404, 'invite_invalid');
    if (new Date(inv.invite_expires_at) < new Date()) throw new InvestorError('This invitation has expired. Ask for a new one.', 410, 'invite_expired');
    const { rows: used } = await client.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [inv.email]);
    if (used.length) throw new InvestorError('This email already has a LEAP account. Ask for an invitation to another email.', 409, 'email_in_use');
    const id = `inv_${crypto.randomBytes(8).toString('hex')}`;
    const passwordHash = await bcrypt.hash(pw, 10);
    const { rows: u } = await client.query(
      `INSERT INTO users (id, email, name, role, password_hash, investor_id, email_verified_at, language) VALUES ($1, $2, $3, 'investor', $4, $5, now(), 'ar')
       RETURNING id, email, name, role, supplier_id, hub_id`, [id, inv.email, inv.name, passwordHash, inv.id]);
    await client.query("UPDATE investors SET status = 'active', user_id = $2, accepted_at = now(), invite_token_hash = NULL WHERE id = $1", [inv.id, id]);
    await event(client, { supplierId: inv.supplier_id, investorId: inv.id, actorId: id, kind: 'accepted', detail: `${inv.name} created their account` });
    await client.query('COMMIT');
    user = u[0];
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  const { signToken } = require('../auth/middleware');
  return { token: signToken(user), user: { id: user.id, email: user.email, name: user.name, role: 'investor' } };
}

/** For sign-in: an investor signs in only while the program is on and their access is active. */
async function investorCanSignIn(userId) {
  const { rows } = await db.query(
    `SELECT 1 FROM users u JOIN investors i ON i.id = u.investor_id JOIN supplier_investor_programs p ON p.supplier_id = i.supplier_id
     WHERE u.id = $1 AND i.status = 'active' AND p.enabled`, [userId]);
  return rows.length > 0;
}

// ---------- investor ----------
async function me(userId) {
  const { rows } = await db.query(
    `SELECT i.*, s.name AS supplier_name FROM users u JOIN investors i ON i.id = u.investor_id JOIN suppliers s ON s.id = i.supplier_id WHERE u.id = $1 AND u.role = 'investor'`, [userId]);
  const inv = rows[0];
  if (!inv) throw new InvestorError('Not an investor account.', 403, 'not_investor');
  const program = await getProgram(inv.supplier_id);
  if (!program.enabled || inv.status !== 'active') throw new InvestorError('Investor access is off for this account.', 403, 'investor_access_off');
  return { inv, program };
}

async function dashboard(userId) {
  const { inv, program } = await me(userId);
  const shares = Number(inv.shares);
  const { rows: halves } = await db.query("SELECT * FROM investor_publications WHERE supplier_id = $1 AND kind = 'half_year' AND status = 'published' ORDER BY period_end", [inv.supplier_id]);
  const lastClose = halves.length ? day(halves[halves.length - 1].period_end) : null;
  // the half not closed yet: an estimate from the monthly reports published after the last close
  const { rows: months } = await db.query(
    "SELECT data FROM investor_publications WHERE supplier_id = $1 AND kind = 'monthly' AND status = 'published' AND ($2::date IS NULL OR period_end > $2::date)", [inv.supplier_id, lastClose]);
  const estNet = n2(months.reduce((s, m) => s + Number((m.data || {}).net || 0), 0));
  const estPart = n2(Math.max(0, estNet) * program.investorProfitPct / 100);
  const { rows: last } = await db.query("SELECT max(decided_at) AS at FROM investor_publications WHERE supplier_id = $1 AND status = 'published'", [inv.supplier_id]);
  return {
    name: inv.name, supplierName: inv.supplier_name,
    program: { projectName: program.projectName, projectNameAr: program.projectNameAr, totalShares: program.totalShares, shareValue: program.shareValue, currency: program.currency, investorProfitPct: program.investorProfitPct, startsOn: program.startsOn, endsOn: program.endsOn },
    me: { shares, capital: n2(shares * program.shareValue), pctOfCapital: n2((shares / program.totalShares) * 100), pctOfProfit: Number(((shares / program.totalShares) * program.investorProfitPct).toFixed(3)) },
    halves: halves.map((h) => ({ periodLabel: h.period_label, periodEnd: day(h.period_end), ...h.data, yours: n2(Number(h.data.perShare || 0) * shares), status: h.paid_on ? 'paid' : 'approved', paidOn: day(h.paid_on) })),
    estimate: months.length ? { months: months.length, net: estNet, investorsPart: estPart, perShare: n2(estPart / program.totalShares), yours: n2((estPart / program.totalShares) * shares) } : null,
    lastUpdate: last[0].at || null,
  };
}

async function investorPublications(userId, kind) {
  const { inv } = await me(userId);
  if (kind && !KINDS.includes(kind)) throw new InvestorError('Unknown kind.');
  const { rows } = await db.query(
    "SELECT * FROM investor_publications WHERE supplier_id = $1 AND status = 'published' AND ($2::text IS NULL OR kind = $2) ORDER BY period_end DESC, id DESC LIMIT 60", [inv.supplier_id, kind || null]);
  return rows.map((r) => ({ id: r.id, kind: r.kind, periodLabel: r.period_label, periodEnd: day(r.period_end), data: r.data, publishedAt: r.decided_at, paidOn: day(r.paid_on) }));
}

/** The warehouse's sales through LEAP (its order parts): never the buyer's name, contact or address. */
async function investorSales(userId) {
  const { inv } = await me(userId);
  const { rows } = await db.query(
    `SELECT so.id, so.order_id, so.status, o.placed_at AS created_at,
            (SELECT json_agg(json_build_object('name', p.name, 'nameAr', p.name_ar, 'qty', li.quantity) ORDER BY li.id) FROM order_line_items li JOIN products p ON p.id = li.product_id WHERE li.sub_order_id = so.id) AS items,
            (SELECT COALESCE(SUM(li.supplier_unit_price_cny * li.quantity), 0) FROM order_line_items li WHERE li.sub_order_id = so.id) AS amount,
            EXISTS (SELECT 1 FROM payout_sub_orders ps WHERE ps.sub_order_id = so.id) AS collected
     FROM supplier_sub_orders so JOIN orders o ON o.id = so.order_id WHERE so.supplier_id = $1 AND o.placed_at > now() - interval '180 days' ORDER BY o.placed_at DESC LIMIT 300`, [inv.supplier_id]);
  return rows.map((r) => ({ operation: r.order_id, date: r.created_at, items: r.items || [], amount: n2(r.amount), status: r.status === 'cancelled' ? 'cancelled' : r.collected ? 'collected' : 'waiting' }));
}

module.exports = {
  InvestorError, KINDS, getProgram, cleanData, adminView, adminSaveProgram, adminChangeInvestor, adminDecide,
  supplierView, invite, supplierChangeInvite, saveDraft, supplierPublicationAction, stockFill,
  inviteInfo, accept, investorCanSignIn, dashboard, investorPublications, investorSales,
};
