// patch-product-photos: Admin > Settings > Product photos (one row, product_photo_rules).
const db = require('../../../db/pool');

const DEFAULTS = { background: '#DDE1E6', fillPct: 84, shadow: true, nightOnly: true, enlargeCheck: 2.5, tinyPx: 200, remindDays: 7, tell: 'weekly' };
class RulesError extends Error {}

function fromRow(r) {
  if (!r) return { ...DEFAULTS, updatedAt: null };
  return { background: r.background, fillPct: r.fill_pct, shadow: r.shadow, nightOnly: r.night_only, enlargeCheck: Number(r.enlarge_check), tinyPx: r.tiny_px,
    remindDays: r.remind_days, tell: r.tell, backlogMark: r.backlog_mark == null ? null : Number(r.backlog_mark), lastSummaryAt: r.last_summary_at, updatedAt: r.updated_at };
}
async function getRules(q = db) {
  const { rows } = await q.query('SELECT * FROM product_photo_rules WHERE id = 1');
  return fromRow(rows[0]);
}
function check(b) {
  const out = {};
  const num = (k, lo, hi, step = 1) => { const v = Number(b[k]); if (!Number.isFinite(v) || v < lo || v > hi || Math.round(v / step) * step !== Math.round(v * 1e6) / 1e6) throw new RulesError(`${k} must be from ${lo} to ${hi}`); out[k] = v; };
  if (!/^#[0-9A-Fa-f]{6}$/.test(String(b.background || ''))) throw new RulesError('background must be a colour like #DDE1E6');
  out.background = String(b.background).toUpperCase();
  num('fillPct', 70, 92); num('enlargeCheck', 1.5, 4, 0.5); num('tinyPx', 100, 400); num('remindDays', 1, 30);
  for (const k of ['shadow', 'nightOnly']) { if (typeof b[k] !== 'boolean') throw new RulesError(`${k} must be true or false`); out[k] = b[k]; }
  if (!['every', 'weekly', 'fail'].includes(b.tell)) throw new RulesError('tell must be every, weekly or fail');
  out.tell = b.tell;
  return out;
}
async function saveRules(body, adminId) {
  const r = check(body || {});
  const { rows } = await db.query(
    `INSERT INTO product_photo_rules (id, background, fill_pct, shadow, night_only, enlarge_check, tiny_px, remind_days, tell, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, now(), $9)
     ON CONFLICT (id) DO UPDATE SET background = $1, fill_pct = $2, shadow = $3, night_only = $4, enlarge_check = $5, tiny_px = $6, remind_days = $7, tell = $8, updated_at = now(), updated_by = $9
     RETURNING *`,
    [r.background, r.fillPct, r.shadow, r.nightOnly, r.enlargeCheck, r.tinyPx, r.remindDays, r.tell, adminId ? String(adminId) : null]);
  return fromRow(rows[0]);
}
module.exports = { getRules, saveRules, RulesError, DEFAULTS };
