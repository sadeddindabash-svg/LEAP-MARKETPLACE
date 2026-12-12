// patch-local-sales, step 5 "What you are told": new order parts of local suppliers (the countries with local sales ON).
//   every: one notification per new part, at most 15 minutes late
//   daily: one summary a day at 9:00 Riyadh time (only when there was something)
//   fail:  nothing here (photo checks waiting and failed payments already reach the admin straight away)
// Each part is told about once: last_told_id moves forward with a claim (UPDATE ... WHERE last_told_id = old), so running twice tells nothing twice.
const db = require('../../../db/pool');
const { allRules } = require('./rules');
const { createNotification } = require('../notifications/helpers');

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
    const { rows: parts } = await db.query(
      `SELECT so.id, so.order_id, s.name AS supplier FROM supplier_sub_orders so JOIN suppliers s ON s.id = so.supplier_id
       WHERE so.id > $1 AND so.direct_ship AND lower(trim(s.country)) = lower(trim($2)) ORDER BY so.id`, [r.last_told_id, r.country_name]);
    const newest = parts.length ? parts[parts.length - 1].id : r.last_told_id;
    const claim = await db.query(
      `UPDATE local_sale_rules SET last_told_id = $2, last_summary_on = CASE WHEN tell = 'daily' THEN $3::date ELSE last_summary_on END
       WHERE iso_code = $1 AND last_told_id = $4 RETURNING iso_code`, [r.iso_code, newest, today.day, r.last_told_id]);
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
  return done;
}

function startScheduledLocalOrderCheck() {
  const tick = async () => { try { await checkLocalOrders(); } catch (err) { console.error('[local-sales] check failed (non-fatal, retried in 15 minutes):', err.message); } };
  setTimeout(tick, 60 * 1000);
  setInterval(tick, 15 * 60 * 1000);
}

module.exports = { checkLocalOrders, startScheduledLocalOrderCheck };
