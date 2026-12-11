// patch-visitors: visitor details are kept for 13 months (enough for Admin > Visitors' quarter and year figures), then deleted.
// Runs once at start and then every 24 hours; deleting twice is harmless.
const db = require('../../../db/pool');

const KEEP = "13 months";
async function deleteOldVisits() {
  await db.query(`DELETE FROM visitor_events WHERE created_at < now() - interval '${KEEP}'`);
}

function startScheduledVisitCleanup() {
  const tick = async () => {
    try { await deleteOldVisits(); } catch (err) { console.error('[visitors] cleanup failed (non-fatal, will retry tomorrow):', err.message); }
  };
  tick();
  setInterval(tick, 24 * 60 * 60 * 1000);
}

module.exports = { deleteOldVisits, startScheduledVisitCleanup };
