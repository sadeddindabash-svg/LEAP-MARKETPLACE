// patch-investors (migration 198): investors for a supplier's warehouse.
// patch-investor-arabic (migration 199): the project's Arabic name, Arabic part names (typed, or taken from the supplier's products).
// patch-investor-sales-profit (migration 201): no product costs. Monthly: sales come from LEAP orders (delivered in the month, at the warehouse's own
//   prices, minus returns it bears); estimated profit = sales × the % LEAP sets (30% by default); actual profit = estimated profit − the costs the
//   warehouse types. The half-year close adds up the published months. Stock is read live from the products. No stock count or purchases reports.
// patch-investor-manage (migration 200): the supplier edits an investor, asks LEAP to change shares (LEAP approves), pauses access (shares kept),
//   stops access (shares freed), gives access again, or removes a test or a mistake (sign-in closed, record kept). Each investor's history.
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
const REPORT_KINDS = ['monthly', 'half_year'];      // patch-investor-sales-profit: the only reports written and shown now
const INVITE_DAYS = 14;
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const n2 = (x) => Math.round(Number(x) * 100) / 100;
const day = (d) => (d ? (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10)) : null);
const maskEmail = (e) => String(e || '').replace(/^(.)[^@]*@/, '$1•••@');

// ---------- program ----------
const toProgram = (r, supplierId) => (r ? {
  supplierId: r.supplier_id, enabled: Boolean(r.enabled), projectName: r.project_name, projectNameAr: r.project_name_ar || '', totalShares: Number(r.total_shares), shareValue: Number(r.share_value),
  currency: r.currency_code, minShares: Number(r.min_shares), maxShares: Number(r.max_shares), investorProfitPct: Number(r.investor_profit_pct),
  profitOnSalesPct: r.profit_on_sales_pct == null ? 30 : Number(r.profit_on_sales_pct),
  startsOn: day(r.starts_on), endsOn: day(r.ends_on), updatedAt: r.updated_at || null,
} : { supplierId, enabled: false, projectName: '', projectNameAr: '', totalShares: 200, shareValue: 1000, currency: 'SAR', minShares: 5, maxShares: 30, investorProfitPct: 50, profitOnSalesPct: 30, startsOn: null, endsOn: null, updatedAt: null });

async function getProgram(supplierId, client = db) {
  const { rows } = await client.query('SELECT * FROM supplier_investor_programs WHERE supplier_id = $1', [supplierId]);
  return toProgram(rows[0], supplierId);
}
async function event(client, { supplierId, investorId = null, publicationId = null, actorId = null, kind, detail = '' }) {
  await client.query('INSERT INTO investor_events (supplier_id, investor_id, publication_id, actor_id, kind, detail) VALUES ($1, $2, $3, $4, $5, $6)',
    [supplierId, investorId, publicationId, actorId, kind, String(detail).slice(0, 1000)]);
}
async function sharesTaken(supplierId, client = db, exceptId = null) {
  const { rows } = await client.query("SELECT COALESCE(SUM(shares), 0)::int AS n FROM investors WHERE supplier_id = $1 AND status IN ('invited', 'active', 'paused') AND id IS DISTINCT FROM $2", [supplierId, exceptId]);
  return rows[0].n;
}

const toInvestor = (r, { full = true } = {}) => ({
  id: r.id, name: r.name, email: full ? r.email : maskEmail(r.email), shares: Number(r.shares), status: r.status,
  invitedAt: r.invited_at, acceptedAt: r.accepted_at || null, stoppedAt: r.stopped_at || null, inviteExpired: r.status === 'invited' && r.invite_expires_at && new Date(r.invite_expires_at) < new Date(),
  pausedAt: r.paused_at || null, signedIn: Boolean(r.user_id), lastSeenAt: r.last_seen_at || null,      // patch-investors-page
  sharesRequest: r.shares_request ? { shares: Number(r.shares_request), reason: r.shares_request_reason || '', at: r.shares_request_at || null } : null,
});
async function listInvestors(supplierId, opts) {
  const { rows } = await db.query("SELECT * FROM investors WHERE supplier_id = $1 AND status NOT IN ('cancelled', 'removed') ORDER BY status = 'stopped', invited_at", [supplierId]);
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
function cleanData(kind, d, program, extra = {}) {
  const x = d || {};
  if (kind === 'monthly') {      // patch-investor-sales-profit: sales are worked out by LEAP (auto), never typed
    const auto = extra.sales || { amount: 0 };
    const v = { sales: n2(auto.amount), salesDetail: auto, profitPct: program.profitOnSalesPct, rent: num(x.rent, 'Rent'), salaries: num(x.salaries, 'Salaries'),
      operations: num(x.operations, 'Operations'), equipment: num(x.equipment, 'Equipment wear'), other: num(x.other, 'Other costs'), note: text(x.note, 'Note', 1000) };
    v.estimated = n2(v.sales * v.profitPct / 100);
    v.costs = n2(v.rent + v.salaries + v.operations + v.equipment + v.other);
    v.net = n2(v.estimated - v.costs);
    v.investorProfitPct = program.investorProfitPct;
    v.investorsPart = n2(Math.max(0, v.net) * program.investorProfitPct / 100);
    v.perShare = n2(v.investorsPart / program.totalShares);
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
  // half_year (patch-investor-sales-profit): the published months of the half, added up by LEAP
  const h = extra.half || { months: [], sales: 0, estimated: 0, costs: 0 };
  const v = { months: h.months, sales: n2(h.sales), estimated: n2(h.estimated), costs: n2(h.costs), note: text(x.note, 'Note', 1000) };
  v.net = n2(v.estimated - v.costs);
  v.investorProfitPct = program.investorProfitPct;
  v.investorsPart = n2(Math.max(0, v.net) * program.investorProfitPct / 100);
  v.perShare = n2(v.investorsPart / program.totalShares);
  return v;
}
// patch-investor-sales-profit: the month's sales from LEAP orders, at the warehouse's own prices (no VAT, no LEAP fee), in the program's currency.
// An order part counts in the month it was delivered (Saudi time); a return the warehouse bears (approved, as in payouts) comes off in the month it was decided.
const monthOf = (periodEnd) => { const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(periodEnd || '')); if (!m) throw new InvestorError('Give the last day of the period.'); return `${m[1]}-${m[2]}-01`; };
async function monthSales(supplierId, periodEnd, program) {
  const first = monthOf(periodEnd);
  const range = "($2::date)::timestamp AT TIME ZONE 'Asia/Riyadh'";
  const next = "(($2::date + interval '1 month')::date)::timestamp AT TIME ZONE 'Asia/Riyadh'";
  const { rows: [d] } = await db.query(
    `SELECT COUNT(DISTINCT so.id)::int AS orders, COALESCE(SUM(li.supplier_unit_price_cny * li.quantity), 0) AS amount
     FROM supplier_sub_orders so JOIN order_line_items li ON li.sub_order_id = so.id
     WHERE so.supplier_id = $1 AND so.delivered_at >= ${range} AND so.delivered_at < ${next} AND so.status <> 'cancelled' AND so.refused_at IS NULL
       AND COALESCE(li.supplier_currency, 'CNY') = $3`, [supplierId, first, program.currency]);
  const { rows: [o] } = await db.query(
    `SELECT COUNT(DISTINCT so.id)::int AS n FROM supplier_sub_orders so JOIN order_line_items li ON li.sub_order_id = so.id
     WHERE so.supplier_id = $1 AND so.delivered_at >= ${range} AND so.delivered_at < ${next} AND so.status <> 'cancelled' AND so.refused_at IS NULL
       AND COALESCE(li.supplier_currency, 'CNY') <> $3`, [supplierId, first, program.currency]);
  const { rows: [r] } = await db.query(
    `SELECT COUNT(DISTINCT so.id)::int AS n, COALESCE(SUM(li.supplier_unit_price_cny * li.quantity), 0) AS amount
     FROM supplier_sub_orders so JOIN order_line_items li ON li.sub_order_id = so.id
     WHERE so.supplier_id = $1 AND so.delivered_at IS NOT NULL AND COALESCE(li.supplier_currency, 'CNY') = $3
       AND (SELECT min(rc.decided_at) FROM return_cases rc WHERE rc.sub_order_id = so.id AND rc.status IN ('approved', 'completed') AND COALESCE(rc.cost_bearer, 'supplier') = 'supplier')
           >= ${range}
       AND (SELECT min(rc.decided_at) FROM return_cases rc WHERE rc.sub_order_id = so.id AND rc.status IN ('approved', 'completed') AND COALESCE(rc.cost_bearer, 'supplier') = 'supplier')
           < ${next}`, [supplierId, first, program.currency]);
  const delivered = n2(d.amount); const returns = n2(r.amount);
  return { month: first.slice(0, 7), orders: d.orders, delivered, returnsCount: r.n, returns, amount: n2(delivered - returns), otherCurrencyOrders: o.n, countedAt: new Date().toISOString() };
}
/** The published monthly reports of the half that ends with periodEnd's half (January–June or July–December). */
async function halfFromMonths(supplierId, periodEnd) {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(periodEnd || ''));
  if (!m) throw new InvestorError('Give the last day of the period.');
  const from = Number(m[2]) <= 6 ? `${m[1]}-01-01` : `${m[1]}-07-01`;
  const to = Number(m[2]) <= 6 ? `${m[1]}-06-30` : `${m[1]}-12-31`;
  const { rows } = await db.query(
    "SELECT period_end, period_label, data FROM investor_publications WHERE supplier_id = $1 AND kind = 'monthly' AND status = 'published' AND period_end BETWEEN $2 AND $3 ORDER BY period_end", [supplierId, from, to]);
  const val = (d, k, old) => Number(d[k] != null ? d[k] : (old ? d[old] : 0)) || 0;
  const months = rows.map((r) => ({ periodEnd: day(r.period_end), periodLabel: r.period_label, sales: n2(val(r.data, 'sales')), estimated: n2(val(r.data, 'estimated', 'gross')), costs: n2(val(r.data, 'costs')), net: n2(val(r.data, 'net')) }));
  return { from, to, months, sales: months.reduce((a, x) => a + x.sales, 0), estimated: months.reduce((a, x) => a + x.estimated, 0), costs: months.reduce((a, x) => a + x.costs, 0) };
}
async function reportPreview(supplierId, kind, periodEnd) {
  const program = await requireOn(supplierId);
  if (kind === 'half_year') return cleanData('half_year', {}, program, { half: await halfFromMonths(supplierId, periodEnd) });
  return cleanData('monthly', {}, program, { sales: await monthSales(supplierId, periodEnd, program) });
}
const autoLabel = (kind, periodEnd) => { const d = new Date(`${periodEnd}T12:00:00Z`); if (kind === 'half_year') return `${d.getUTCMonth() < 6 ? 'First' : 'Second'} half ${d.getUTCFullYear()}`; return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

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
    profitOnSalesPct: b.profitOnSalesPct == null || b.profitOnSalesPct === '' ? 30 : num(b.profitOnSalesPct, 'Profit on sales', { min: 0.01, max: 90 }),      // patch-investor-sales-profit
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
    `INSERT INTO supplier_investor_programs (supplier_id, enabled, project_name, total_shares, share_value, currency_code, min_shares, max_shares, investor_profit_pct, starts_on, ends_on, updated_at, updated_by, project_name_ar, profit_on_sales_pct)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), $12, $13, $14)
     ON CONFLICT (supplier_id) DO UPDATE SET enabled = EXCLUDED.enabled, project_name = EXCLUDED.project_name, project_name_ar = EXCLUDED.project_name_ar, total_shares = EXCLUDED.total_shares, share_value = EXCLUDED.share_value,
       currency_code = EXCLUDED.currency_code, min_shares = EXCLUDED.min_shares, max_shares = EXCLUDED.max_shares, investor_profit_pct = EXCLUDED.investor_profit_pct,
       starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on, updated_at = now(), updated_by = EXCLUDED.updated_by, profit_on_sales_pct = EXCLUDED.profit_on_sales_pct`,
    [supplierId, p.enabled, p.projectName, p.totalShares, p.shareValue, p.currency, p.minShares, p.maxShares, p.investorProfitPct, p.startsOn, p.endsOn, adminId || null, p.projectNameAr, p.profitOnSalesPct]);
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
    if (!['invited', 'active', 'paused'].includes(inv.status)) throw new InvestorError('Already stopped.', 409);
    await db.query("UPDATE investors SET status = 'stopped', stopped_at = now(), paused_at = NULL, invite_token_hash = NULL, shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1", [inv.id]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'stopped', detail: `${inv.name}: access stopped by LEAP` });
  } else if (b.action === 'restore') {
    if (inv.status !== 'stopped' || !inv.user_id) throw new InvestorError('Only a stopped investor who had signed in can be given access again.', 409);
    const program = await getProgram(supplierId);
    if ((await sharesTaken(supplierId)) + inv.shares > program.totalShares) throw new InvestorError('Not enough shares left.', 409);
    await db.query("UPDATE investors SET status = 'active', stopped_at = NULL WHERE id = $1", [inv.id]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'restored', detail: `${inv.name}: access given again` });
  } else if (b.action === 'resume') {      // patch-investor-manage
    if (inv.status !== 'paused') throw new InvestorError('Only a paused investor can be resumed.', 409);
    await db.query("UPDATE investors SET status = 'active', paused_at = NULL WHERE id = $1", [inv.id]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'resumed', detail: `${inv.name}: access resumed by LEAP` });
    await emailInvestor(inv, await getProgram(supplierId), 'resumed');
  } else if (b.action === 'shares') {
    const program = await getProgram(supplierId);      // patch-investor-manage: also clears a waiting request
    const shares = num(b.shares, 'Shares', { int: true, min: program.minShares, max: program.maxShares });
    if ((await sharesTaken(supplierId, db, inv.id)) + shares > program.totalShares) throw new InvestorError('Not enough shares left.', 409);
    await db.query('UPDATE investors SET shares = $2, shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1', [inv.id, shares]);
    await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'shares', detail: `${inv.name}: ${inv.shares} → ${shares} shares (written agreement)` });
    if (['active', 'paused'].includes(inv.status)) await emailInvestor(inv, program, 'shares', '', `${inv.shares} → ${shares}`);
  } else if (b.action === 'approve_shares' || b.action === 'reject_shares') {      // patch-investor-manage: the supplier's request
    if (!inv.shares_request) throw new InvestorError('There is no share change waiting.', 409);
    const asked = Number(inv.shares_request);
    const note = text(b.note || '', 'Note', 500);
    if (b.action === 'approve_shares') {
      if (!['invited', 'active', 'paused'].includes(inv.status)) throw new InvestorError('This investor is no longer current.', 409);
      const program = await getProgram(supplierId);
      if ((await sharesTaken(supplierId, db, inv.id)) + asked > program.totalShares) throw new InvestorError('Not enough shares left.', 409);
      await db.query('UPDATE investors SET shares = $2, shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1', [inv.id, asked]);
      await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'shares', detail: `${inv.name}: ${inv.shares} → ${asked} shares approved by LEAP${note ? `: ${note}` : ''}` });
      if (['active', 'paused'].includes(inv.status)) await emailInvestor(inv, program, 'shares', inv.shares_request_reason || '', `${inv.shares} → ${asked}`);
      await tellSupplier(supplierId, 'Share change approved', `${inv.name}: ${inv.shares} → ${asked} shares.`);
    } else {
      await db.query('UPDATE investors SET shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1', [inv.id]);
      await event(db, { supplierId, investorId: inv.id, actorId: adminId, kind: 'shares_rejected', detail: `${inv.name}: ${inv.shares} → ${asked} shares not approved${note ? `: ${note}` : ''}` });
      await tellSupplier(supplierId, 'Share change not approved', `${inv.name}: ${inv.shares} → ${asked} shares.${note ? ` LEAP: ${note}` : ''}`);
    }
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
  const { rows: pubs } = await db.query("SELECT * FROM investor_publications WHERE supplier_id = $1 AND kind IN ('monthly', 'half_year') ORDER BY period_end DESC, id DESC LIMIT 100", [supplierId]);
  const investors = await listInvestors(supplierId);
  // patch-investor-manage: each investor's history and the recent changes (LEAP's staff are shown as "LEAP")
  const { rows: ev } = await db.query(
    `SELECT e.investor_id, e.kind, e.detail, e.created_at, u.role AS actor_role, u.name AS actor_name FROM investor_events e LEFT JOIN users u ON u.id = e.actor_id
     WHERE e.supplier_id = $1 AND e.investor_id IS NOT NULL ORDER BY e.id DESC LIMIT 300`, [supplierId]);
  const by = (e) => (!e.actor_role ? null : ['admin', 'support', 'finance'].includes(e.actor_role) ? 'LEAP' : e.actor_role === 'investor' ? 'investor' : e.actor_name || null);
  const item = (e) => ({ at: e.created_at, kind: e.kind, detail: e.detail, by: by(e) });
  for (const x of investors) x.history = ev.filter((e) => e.investor_id === x.id).reverse().map(item);
  return { enabled: true, program, sharesTaken: await sharesTaken(supplierId), investors, recent: ev.slice(0, 10).map(item), publications: pubs.map(toPublication), monthNow: await monthNow(supplierId, program) };
}
// patch-investors-page: this month's sales so far (Saudi time), counted from LEAP orders like the monthly report; never stops the page from opening
async function monthNow(supplierId, program) {
  try {
    const { rows: [t] } = await db.query("SELECT to_char(now() AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') AS d");
    const s = await monthSales(supplierId, t.d, program);
    return { today: t.d, month: s.month, orders: s.orders, sales: s.amount, estimated: n2(s.amount * program.profitOnSalesPct / 100), otherCurrencyOrders: s.otherCurrencyOrders };
  } catch (err) { console.warn('[investors] month so far (non-fatal):', err.message); return null; }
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
  const { rows: open } = await db.query("SELECT 1 FROM investors WHERE supplier_id = $1 AND lower(email) = $2 AND status IN ('invited', 'active', 'paused')", [supplierId, email]);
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

// patch-investor-manage: a short email to the investor (Arabic and English) when their access or shares change. Best-effort: never undoes the change.
const NOTICE = {
  paused: ['أوقف المستودع وصولك إلى حساب المستثمر مؤقتاً. حصصك محفوظة.', 'The warehouse has paused your access to your investor account for now. Your shares are kept.', 'وصولك متوقف مؤقتاً · Your access is paused'],
  resumed: ['أعاد المستودع وصولك إلى حساب المستثمر. يمكنك تسجيل الدخول الآن.', 'The warehouse has given your investor account back. You can sign in again.', 'عاد وصولك · Your access is back'],
  stopped: ['انتهى وصولك إلى حساب المستثمر في هذا المشروع.', 'Your access to the investor account for this project has ended.', 'انتهى وصولك · Your access has ended'],
  restored: ['أعاد المستودع وصولك إلى حساب المستثمر. يمكنك تسجيل الدخول الآن.', 'The warehouse has given your investor account back. You can sign in again.', 'عاد وصولك · Your access is back'],
  shares: ['تم تعديل عدد حصصك.', 'The number of your shares has changed.', 'تعديل الحصص · Your shares changed'],
};
async function emailInvestor(inv, program, kind, note = '', extra = '') {
  const [ar, en, subject] = NOTICE[kind];
  try {
    const { shell, section, escapeHtml: esc } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const proj = `«${program.projectNameAr || program.projectName}»`;
    const arT = `${ar} ${proj}${extra ? ` ${extra}` : ''}${note ? `\nرسالة المستودع: ${note}` : ''}`;
    const enT = `${en} (${program.projectName})${extra ? ` ${extra}` : ''}${note ? `\nMessage from the warehouse: ${note}` : ''}`;
    const html = shell(section({ heading: subject, bodyHtml: `<p dir="rtl" style="margin:0 0 10px;white-space:pre-line;">${esc(arT)}</p><p style="margin:0;white-space:pre-line;">${esc(enT)}</p>`, ctaUrl: ['stopped'].includes(kind) ? undefined : PORTAL(), ctaLabel: ['stopped'].includes(kind) ? undefined : 'حسابي · My account' }));
    await sendTransactionalEmail({ to: inv.email, subject: `${subject}: ${program.projectName}`, html, text: `${arT}\n\n${enT}`, fallbackLogLabel: `investor-${kind}` });
  } catch (err) { console.warn('[investors] investor email (non-fatal):', err.message); }
}
async function tellSupplier(supplierId, title, body) {
  try {
    const { createNotification } = require('../notifications/helpers');
    const { rows } = await db.query("SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier'", [supplierId]);
    for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', title, body, linkType: null, linkId: null });
  } catch (err) { console.warn('[investors] supplier notice (non-fatal):', err.message); }
}
/** Closes an investor's sign-in for good (remove): the email is freed so the same person can be invited again later; the investor row keeps it. */
async function closeSignIn(inv) {
  if (!inv.user_id) return;
  await db.query("UPDATE users SET email = $2, password_hash = NULL WHERE id = $1", [inv.user_id, `removed.${inv.user_id}@removed.invalid`]);
}

const SUPPLIER_ACTIONS = ['resend', 'cancel', 'edit', 'shares', 'withdraw_shares', 'pause', 'resume', 'stop', 'restore', 'remove'];
async function supplierChangeInvestor(supplierId, investorId, body, actorId) {
  const b = typeof body === 'string' ? { action: body } : (body || {});
  const action = b.action;
  if (!SUPPLIER_ACTIONS.includes(action)) throw new InvestorError('Unknown action.');
  const program = await requireOn(supplierId);
  const { rows } = await db.query('SELECT * FROM investors WHERE id = $1 AND supplier_id = $2', [investorId, supplierId]);
  const inv = rows[0];
  if (!inv || ['cancelled', 'removed'].includes(inv.status)) throw new InvestorError('Unknown investor.', 404);
  const supplierName = async () => { const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]); return s[0] ? s[0].name : 'LEAP'; };
  const need = (statuses, msg) => { if (!statuses.includes(inv.status)) throw new InvestorError(msg, 409, 'wrong_status'); };
  const log = (kind, detail) => event(db, { supplierId, investorId: inv.id, actorId, kind, detail });
  const note = text(b.message || b.reason || '', 'Message', 500);

  if (action === 'cancel') {
    need(['invited'], 'Only an invitation not yet accepted can be cancelled.');
    await db.query("UPDATE investors SET status = 'cancelled', invite_token_hash = NULL WHERE id = $1", [inv.id]);
    await log('cancelled', `${inv.name}: invitation cancelled`);
  } else if (action === 'resend') {
    need(['invited'], 'Only an invitation not yet accepted can be sent again.');
    const token = crypto.randomBytes(24).toString('base64url');
    await db.query('UPDATE investors SET invite_token_hash = $2, invite_expires_at = now() + make_interval(days => $3) WHERE id = $1', [inv.id, hash(token), INVITE_DAYS]);
    await log('resent', `${inv.name}: invitation sent again`);
    await sendInvite(inv, program, await supplierName(), token);
  } else if (action === 'edit') {
    need(['invited', 'active', 'paused', 'stopped'], 'This investor cannot be changed.');
    const name = text(b.name, 'Name', 120);
    if (!name) throw new InvestorError('Write the investor\'s full name.');
    const email = b.email == null ? inv.email : String(b.email).trim().toLowerCase();
    const emailChanged = email !== String(inv.email).toLowerCase();
    if (emailChanged) {
      if (inv.status !== 'invited') throw new InvestorError('The email is the investor\'s sign-in, so it can\'t be changed after they sign in. Ask LEAP.', 409, 'email_locked');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new InvestorError('Write a valid email.');
      const { rows: used } = await db.query('SELECT 1 FROM users WHERE lower(email) = $1', [email]);
      if (used.length) throw new InvestorError('This email already has a LEAP account. Ask the investor for another email.', 409, 'email_in_use');
      const { rows: open } = await db.query("SELECT 1 FROM investors WHERE supplier_id = $1 AND lower(email) = $2 AND status IN ('invited', 'active', 'paused') AND id <> $3", [supplierId, email, inv.id]);
      if (open.length) throw new InvestorError('This person is already invited.', 409, 'already_invited');
    }
    if (name === inv.name && !emailChanged) return supplierView(supplierId);
    await db.query('UPDATE investors SET name = $2, email = $3 WHERE id = $1', [inv.id, name, email]);
    if (inv.user_id && name !== inv.name) await db.query('UPDATE users SET name = $2 WHERE id = $1', [inv.user_id, name]);
    await log('edited', [name !== inv.name ? `name: ${inv.name} → ${name}` : '', emailChanged ? `email: ${maskEmail(inv.email)} → ${maskEmail(email)}` : ''].filter(Boolean).join('; '));
    if (emailChanged) {
      const token = crypto.randomBytes(24).toString('base64url');
      await db.query('UPDATE investors SET invite_token_hash = $2, invite_expires_at = now() + make_interval(days => $3) WHERE id = $1', [inv.id, hash(token), INVITE_DAYS]);
      await sendInvite({ ...inv, name, email }, program, await supplierName(), token);
    }
  } else if (action === 'shares') {
    need(['invited', 'active', 'paused'], 'Shares can be changed only for a current investor.');
    const shares = num(b.shares, 'Shares', { int: true, min: program.minShares, max: program.maxShares });
    if (shares === Number(inv.shares)) throw new InvestorError('That is the number they have now.');
    if ((await sharesTaken(supplierId, db, inv.id)) + shares > program.totalShares) throw new InvestorError('Not enough shares left.', 409, 'not_enough_shares');
    if (note.length < 4) throw new InvestorError('Write why the shares change (LEAP and the investor read it).');
    await db.query('UPDATE investors SET shares_request = $2, shares_request_reason = $3, shares_request_at = now(), shares_request_by = $4 WHERE id = $1', [inv.id, shares, note, actorId || null]);
    await log('shares_requested', `${inv.name}: ${inv.shares} → ${shares} shares asked: ${note}`);
    await tellAdmins('Investor shares to approve', `${inv.name}: ${inv.shares} → ${shares} shares. ${note}`, supplierId);
  } else if (action === 'withdraw_shares') {
    if (!inv.shares_request) throw new InvestorError('There is no share change waiting.', 409);
    await db.query('UPDATE investors SET shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1', [inv.id]);
    await log('shares_withdrawn', `${inv.name}: share change withdrawn`);
  } else if (action === 'pause') {
    need(['active'], 'Only an investor who has signed in can be paused.');
    await db.query("UPDATE investors SET status = 'paused', paused_at = now() WHERE id = $1", [inv.id]);
    await log('paused', `${inv.name}: access paused${note ? `: ${note}` : ''}`);
    await emailInvestor(inv, program, 'paused', note);
  } else if (action === 'resume') {
    need(['paused'], 'Only a paused investor can be resumed.');
    await db.query("UPDATE investors SET status = 'active', paused_at = NULL WHERE id = $1", [inv.id]);
    await log('resumed', `${inv.name}: access resumed`);
    await emailInvestor(inv, program, 'resumed');
  } else if (action === 'stop') {
    need(['active', 'paused'], 'Only an investor who has signed in can be stopped (for an invitation, use Cancel).');
    if (note.length < 4) throw new InvestorError('Write the reason (LEAP and the investor read it).');
    await db.query("UPDATE investors SET status = 'stopped', stopped_at = now(), paused_at = NULL, shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1", [inv.id]);
    await log('stopped', `${inv.name}: access stopped: ${note}`);
    await emailInvestor(inv, program, 'stopped', note);
    await tellAdmins('Investor access stopped', `${inv.name} (${inv.shares} shares): ${note}`, supplierId);
  } else if (action === 'restore') {
    need(['stopped'], 'Only a stopped investor can be given access again.');
    if (!inv.user_id) throw new InvestorError('This investor never signed in: invite them again.', 409);
    if ((await sharesTaken(supplierId)) + Number(inv.shares) > program.totalShares) throw new InvestorError('Not enough shares left.', 409, 'not_enough_shares');
    await db.query("UPDATE investors SET status = 'active', stopped_at = NULL WHERE id = $1", [inv.id]);
    await log('restored', `${inv.name}: access given again`);
    await emailInvestor(inv, program, 'restored');
  } else if (action === 'remove') {
    if (inv.status !== 'invited' && String(b.confirm || '').trim() !== inv.name) throw new InvestorError('Type the investor\'s name exactly to remove them.', 400, 'confirm_name');
    await db.query("UPDATE investors SET status = 'removed', removed_at = now(), invite_token_hash = NULL, shares_request = NULL, shares_request_reason = NULL, shares_request_at = NULL, shares_request_by = NULL WHERE id = $1", [inv.id]);
    await closeSignIn(inv);
    await log('removed', `${inv.name}: removed (was ${inv.status}, ${inv.shares} shares)`);
    if (inv.status !== 'invited') await tellAdmins('Investor removed', `${inv.name} (${inv.shares} shares) was removed by the supplier.`, supplierId);
  }
  return supplierView(supplierId);
}
const supplierChangeInvite = (supplierId, investorId, action, actorId) => supplierChangeInvestor(supplierId, investorId, { action }, actorId);

async function saveDraft(supplierId, body, actorId) {
  const b = body || {};
  const program = await requireOn(supplierId);
  if (!REPORT_KINDS.includes(b.kind)) throw new InvestorError('Unknown kind of report.');      // patch-investor-sales-profit: monthly and half-year only
  const periodEnd = /^\d{4}-\d{2}-\d{2}$/.test(String(b.periodEnd || '')) ? b.periodEnd : null;
  if (!periodEnd) throw new InvestorError('Give the last day of the period.');
  const periodLabel = text(b.periodLabel, 'Period', 80) || autoLabel(b.kind, periodEnd);
  let data;
  if (b.kind === 'half_year') {
    const half = await halfFromMonths(supplierId, periodEnd);
    if (!half.months.length) throw new InvestorError('No published monthly report in this half yet: the half-year close adds them up.', 409, 'no_months');
    data = cleanData('half_year', b.data, program, { half });
  } else data = cleanData('monthly', b.data, program, { sales: await monthSales(supplierId, periodEnd, program) });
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
    // patch-investor-sales-profit: counted again when sent, so LEAP approves today's numbers
    const program = await getProgram(supplierId);
    const extra = p.kind === 'half_year' ? { half: await halfFromMonths(supplierId, day(p.period_end)) } : p.kind === 'monthly' ? { sales: await monthSales(supplierId, day(p.period_end), program) } : null;
    if (extra) {
      if (extra.half && !extra.half.months.length) throw new InvestorError('No published monthly report in this half yet.', 409, 'no_months');
      const fresh = cleanData(p.kind, p.data || {}, program, extra);
      await db.query('UPDATE investor_publications SET data = $2 WHERE id = $1', [p.id, JSON.stringify({ ...fresh, noteAr: (p.data || {}).noteAr })]);
    }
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
/** patch-investor-manage: why an investor can't sign in (null = they can), so the sign-in page can say "paused" or "ended". */
async function investorSignInProblem(userId) {
  const { rows } = await db.query(
    `SELECT i.status, p.enabled FROM users u JOIN investors i ON i.id = u.investor_id LEFT JOIN supplier_investor_programs p ON p.supplier_id = i.supplier_id WHERE u.id = $1`, [userId]);
  const r = rows[0];
  if (r && r.enabled && r.status === 'active') return null;
  if (r && r.enabled && r.status === 'paused') return { code: 'investor_paused', error: 'وصولك متوقف مؤقتاً من المستودع، وحصصك محفوظة. · Your access is paused by the warehouse; your shares are kept.' };
  if (r && r.enabled && ['stopped', 'removed'].includes(r.status)) return { code: 'investor_stopped', error: 'انتهى وصولك لهذا المشروع. · Your access to this project has ended.' };
  return { code: 'investor_access_off', error: 'Investor access is off for this account. Ask the warehouse or LEAP.' };
}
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
  if (program.enabled && inv.status === 'paused') throw new InvestorError('Your access is paused by the warehouse.', 403, 'investor_paused');      // patch-investor-manage
  if (program.enabled && ['stopped', 'removed'].includes(inv.status)) throw new InvestorError('Your access to this project has ended.', 403, 'investor_stopped');
  if (!program.enabled || inv.status !== 'active') throw new InvestorError('Investor access is off for this account.', 403, 'investor_access_off');
  return { inv, program };
}

async function dashboard(userId) {
  const { inv, program } = await me(userId);
  db.query('UPDATE investors SET last_seen_at = now() WHERE id = $1', [inv.id]).catch((err) => console.warn('[investors] last seen (non-fatal):', err.message));      // patch-investors-page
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
    program: { projectName: program.projectName, projectNameAr: program.projectNameAr, totalShares: program.totalShares, shareValue: program.shareValue, currency: program.currency, investorProfitPct: program.investorProfitPct, profitOnSalesPct: program.profitOnSalesPct, startsOn: program.startsOn, endsOn: program.endsOn },
    me: { shares, capital: n2(shares * program.shareValue), pctOfCapital: n2((shares / program.totalShares) * 100), pctOfProfit: Number(((shares / program.totalShares) * program.investorProfitPct).toFixed(3)) },
    halves: halves.map((h) => ({ periodLabel: h.period_label, periodEnd: day(h.period_end), ...h.data, yours: n2(Number(h.data.perShare || 0) * shares), status: h.paid_on ? 'paid' : 'approved', paidOn: day(h.paid_on) })),
    estimate: months.length ? { months: months.length, net: estNet, investorsPart: estPart, perShare: n2(estPart / program.totalShares), yours: n2((estPart / program.totalShares) * shares) } : null,
    lastUpdate: last[0].at || null,
  };
}

async function investorPublications(userId, kind) {
  const { inv } = await me(userId);
  if (kind && !REPORT_KINDS.includes(kind)) throw new InvestorError('Unknown kind.');      // patch-investor-sales-profit: no stock counts or purchases any more
  const { rows } = await db.query(
    "SELECT * FROM investor_publications WHERE supplier_id = $1 AND status = 'published' AND kind IN ('monthly', 'half_year') AND ($2::text IS NULL OR kind = $2) ORDER BY period_end DESC, id DESC LIMIT 60", [inv.supplier_id, kind || null]);
  return rows.map((r) => ({ id: r.id, kind: r.kind, periodLabel: r.period_label, periodEnd: day(r.period_end), data: r.data, publishedAt: r.decided_at, paidOn: day(r.paid_on) }));
}

/** patch-investor-sales-profit: the warehouse's stock now, from its products in the supplier portal (no costs). */
async function investorStock(userId) {
  const { inv, program } = await me(userId);
  const { rows } = await db.query(
    `SELECT p.id, p.name, p.name_ar, COALESCE(p.stock_quantity, 0)::int AS stock, COALESCE(p.price, 0) AS price, p.currency_code,
            COALESCE((SELECT SUM(li.quantity) FROM order_line_items li JOIN supplier_sub_orders so ON so.id = li.sub_order_id
                      WHERE li.product_id = p.id AND so.delivered_at IS NULL AND so.refused_at IS NULL AND so.status NOT IN ('shipped', 'delivered', 'cancelled')), 0)::int AS waiting
     FROM products p WHERE p.supplier_id = $1 AND p.deleted_at IS NULL AND COALESCE(p.status, '') <> 'rejected'
     ORDER BY COALESCE(p.stock_quantity, 0) DESC, p.name LIMIT 500`, [inv.supplier_id]);
  const items = rows.map((r) => ({ id: r.id, name: r.name, nameAr: r.name_ar || '', available: r.stock, waiting: r.waiting, value: n2(r.stock * Number(r.price)), currency: r.currency_code || program.currency }));
  const same = items.filter((x) => x.currency === program.currency);
  return { at: new Date().toISOString(), currency: program.currency, pieces: items.reduce((a, x) => a + x.available, 0), kinds: items.length,
    outOfStock: items.filter((x) => x.available <= 0).length, value: n2(same.reduce((a, x) => a + x.value, 0)), items };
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
  InvestorError, KINDS, REPORT_KINDS, monthSales, halfFromMonths, reportPreview, investorStock, getProgram, cleanData, adminView, adminSaveProgram, adminChangeInvestor, adminDecide,
  supplierView, invite, supplierChangeInvite, supplierChangeInvestor, saveDraft, supplierPublicationAction, stockFill,
  inviteInfo, accept, investorCanSignIn, investorSignInProblem, dashboard, investorPublications, investorSales,
};
