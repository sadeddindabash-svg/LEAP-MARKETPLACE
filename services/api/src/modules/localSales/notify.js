// patch-local-sales, step 5 "What you are told": new order parts of local suppliers (the countries with local sales ON).
//   every: one notification per new part, at most 15 minutes late
//   daily: one summary a day at 9:00 Riyadh time (only when there was something)
//   fail:  nothing here (photo checks waiting and failed payments already reach the admin straight away)
// Each part is told about once: last_told_id moves forward with a claim (UPDATE ... WHERE last_told_id = old), so running twice tells nothing twice.
const db = require('../../../db/pool');
const { allRules } = require('./rules');
const { createNotification } = require('../notifications/helpers');
const { isoCodeForName } = require('../shared/countries');      // patch-gulf-route

// patch-gulf-route: the buyer country of an order part (its delivery address), as a 2-letter code, or null
const partCountry = (p) => isoCodeForName(p.country_en || p.country || '') || null;

async function tellAdmins(msg, orderId) {
  const { rows } = await db.query("SELECT id FROM users WHERE role = 'admin'");
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', ...msg, linkType: orderId ? 'order' : null, linkId: orderId || null });
}

const riyadh = (d) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 };
};

async function checkLocalOrders(now = new Date()) {
  const done = { told: 0, summaries: 0 };
  const { rows: rules } = await db.query('SELECT iso_code, country_name, tell, last_told_id, last_summary_on FROM local_sale_rules WHERE enabled');
  const today = riyadh(now);
  for (const r of rules) {
    if (r.tell === 'fail') continue;
    if (r.tell === 'daily' && (today.hour < 9 || (r.last_summary_on && String(r.last_summary_on).slice(0, 10) === today.day))) continue;
    const { rows: allParts } = await db.query(
      `SELECT so.id, so.order_id, s.name AS supplier, oa.country, oa.country_en FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id
       LEFT JOIN order_addresses oa ON oa.order_id = so.order_id
       WHERE so.id > $1 AND so.direct_ship AND lower(trim(s.country)) = lower(trim($2)) ORDER BY so.id`, [r.last_told_id, r.country_name]);
    const newest = allParts.length ? allParts[allParts.length - 1].id : r.last_told_id;
    const claim = await db.query(
      `UPDATE local_sale_rules SET last_told_id = $2, last_summary_on = CASE WHEN tell = 'daily' THEN $3::date ELSE last_summary_on END
       WHERE iso_code = $1 AND last_told_id = $4 RETURNING iso_code`, [r.iso_code, newest, today.day, r.last_told_id]);
    // patch-gulf-route: parts going to another country (Saudi → Gulf) are told about by checkExportOrders below, with their own setting
    const parts = allParts.filter((p) => { const c = partCountry(p); return !c || c === r.iso_code; });
    if (claim.rows.length === 0 || parts.length === 0) continue;
    if (r.tell === 'every') {
      for (const p of parts) {
        await tellAdmins({ title: `New local order in ${r.country_name}`, body: `Order ${p.order_id}: ${p.supplier} ships straight to the buyer after the photo check.` }, p.order_id);
        done.told += 1;
      }
    } else {
      const orders = Array.from(new Set(parts.map((p) => p.order_id)));
      await tellAdmins({ title: `Local orders in ${r.country_name}: ${orders.length} since yesterday`, body: `New local orders: ${orders.slice(0, 15).join(', ')}${orders.length > 15 ? ` and ${orders.length - 15} more` : ''}.` }, null);
      done.summaries += 1;
    }
  }
  const exp = await checkExportOrders(now);      // patch-gulf-route
  done.told += exp.told; done.summaries += exp.summaries;
  return done;
}

// patch-gulf-route, Saudi → Gulf step 6 "What you are told": new order parts of the supplier country going to one of its Gulf countries.
async function checkExportOrders(now = new Date()) {
  const done = { told: 0, summaries: 0 };
  const { rows: routes } = await db.query(
    `SELECT s.from_iso, s.tell, s.last_told_id, s.last_summary_on, l.country_name AS from_name FROM export_route_settings s JOIN local_sale_rules l ON l.iso_code = s.from_iso WHERE l.enabled`);
  const today = riyadh(now);
  for (const r of routes) {
    if (r.tell === 'fail') continue;
    if (r.tell === 'daily' && (today.hour < 9 || (r.last_summary_on && String(r.last_summary_on).slice(0, 10) === today.day))) continue;
    const { rows: countries } = await db.query('SELECT to_iso, country_name FROM export_route_countries WHERE from_iso = $1', [r.from_iso]);
    const names = Object.fromEntries(countries.map((c) => [c.to_iso, c.country_name]));
    const { rows: allParts } = await db.query(
      `SELECT so.id, so.order_id, s.name AS supplier, oa.country, oa.country_en FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id
       LEFT JOIN order_addresses oa ON oa.order_id = so.order_id
       WHERE so.id > $1 AND so.direct_ship AND lower(trim(s.country)) = lower(trim($2)) ORDER BY so.id`, [r.last_told_id, r.from_name]);
    const newest = allParts.length ? allParts[allParts.length - 1].id : r.last_told_id;
    const claim = await db.query(
      `UPDATE export_route_settings SET last_told_id = $2, last_summary_on = CASE WHEN tell = 'daily' THEN $3::date ELSE last_summary_on END
       WHERE from_iso = $1 AND last_told_id = $4 RETURNING from_iso`, [r.from_iso, newest, today.day, r.last_told_id]);
    const parts = allParts.map((p) => ({ ...p, to: partCountry(p) })).filter((p) => p.to && names[p.to]);
    if (claim.rows.length === 0 || parts.length === 0) continue;
    if (r.tell === 'every') {
      for (const p of parts) {
        await tellAdmins({ title: `New order from ${r.from_name} to ${names[p.to]}`, body: `Order ${p.order_id}: ${p.supplier} ships to ${names[p.to]} by courier after the photo check.` }, p.order_id);
        done.told += 1;
      }
    } else {
      const orders = Array.from(new Set(parts.map((p) => p.order_id)));
      const per = {};
      for (const p of parts) per[names[p.to]] = (per[names[p.to]] || new Set()).add(p.order_id);
      const counts = Object.entries(per).map(([n, s]) => `${n} ${s.size}`).join(', ');
      await tellAdmins({ title: `Orders from ${r.from_name} to the Gulf: ${orders.length} since yesterday`, body: `${counts}. Orders: ${orders.slice(0, 15).join(', ')}${orders.length > 15 ? ` and ${orders.length - 15} more` : ''}.` });
      done.summaries += 1;
    }
  }
  return done;
}

function startScheduledLocalOrderCheck() {
  const tick = async () => { try { await checkLocalOrders(); } catch (err) { console.error('[local-sales] check failed (non-fatal, retried in 15 minutes):', err.message); } };
  setTimeout(tick, 60 * 1000);
  setInterval(tick, 15 * 60 * 1000);
}

module.exports = { checkLocalOrders, checkExportOrders, startScheduledLocalOrderCheck };
