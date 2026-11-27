/**
 * patch-security-baseline: the security log. Sign-ins (and failed ones), two-step codes, password changes and resets, two-step sign-in
 * switched on or off, refused pages, ended sessions and too many tries are written to security_events (migration 158) and printed as one
 * JSON line ("[security] {...}") so a log service can collect them. Never stores a password, a code or a token.
 * The owner reads it at GET /admin/security-events (newest first; ?kind=&userId=&email=&limit=).
 * Writing never blocks or breaks the request; the same event from the same address is written at most once a minute when it repeats
 * quickly (a script hammering the sign-in cannot fill the database). Kept 365 days.
 */
const express = require('express');
const db = require('../../../db/pool');

const recent = new Map();      // kind|ip|user -> last time, for the once-a-minute limit
const REPEAT_MS = 60 * 1000;
const KEEP_DAYS = 365;
const off = () => process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT) || process.env.SECURITY_LOG === 'off';

function logSecurityEvent(req, kind, { userId = null, email = null, detail = null, repeatable = false } = {}) {
  try {
    const ip = req && req.ip ? String(req.ip).slice(0, 64) : null;
    const ua = req && req.headers ? String(req.headers['user-agent'] || '').slice(0, 300) || null : null;
    const k = `${kind}|${ip}|${userId || email || ''}`;
    const now = Date.now();
    if (!repeatable) {
      const last = recent.get(k);
      if (last && now - last < REPEAT_MS) return;
      recent.set(k, now);
    }
    const entry = { at: new Date(now).toISOString(), kind, userId, email: email ? String(email).toLowerCase().slice(0, 200) : null, ip, path: req ? (req.originalUrl || req.url || '').split('?')[0].slice(0, 200) : null, detail };
    console.log(`[security] ${JSON.stringify(entry)}`);
    if (off()) return;
    db.query('INSERT INTO security_events (kind, user_id, email, ip, user_agent, path, detail) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [kind, userId, entry.email, ip, ua, entry.path, detail ? JSON.stringify(detail) : null]).catch((err) => console.error('[security] could not write the event:', err.message));
  } catch (err) {
    console.error('[security] log failed (non-fatal):', err.message);
  }
}

setInterval(() => { const now = Date.now(); for (const [k, t] of recent) if (now - t > REPEAT_MS) recent.delete(k); }, 5 * 60 * 1000).unref();

function startCleanup() {
  const run = () => db.query(`DELETE FROM security_events WHERE at < now() - interval '${KEEP_DAYS} days'`).catch(() => {});
  run();
  setInterval(run, 24 * 3600 * 1000).unref();
}

// GET /admin/security-events -- owner only
const router = express.Router();
const { requireAuth, requireRole, requireOwner } = require('../auth/middleware');
router.get('/', requireAuth, requireRole('admin'), requireOwner, async (req, res, next) => {
  try {
    const where = []; const params = [];
    const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (typeof req.query.kind === 'string' && req.query.kind) add('kind = ?', req.query.kind.slice(0, 60));
    if (typeof req.query.userId === 'string' && req.query.userId) add('user_id = ?', req.query.userId.slice(0, 80));
    if (typeof req.query.email === 'string' && req.query.email) add('email = ?', req.query.email.toLowerCase().slice(0, 200));
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 1000);
    const { rows } = await db.query(
      `SELECT id, at, kind, user_id, email, ip, user_agent, path, detail FROM security_events ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY at DESC, id DESC LIMIT ${limit}`, params);
    res.json(rows.map((r) => ({ id: Number(r.id), at: r.at, kind: r.kind, userId: r.user_id, email: r.email, ip: r.ip, userAgent: r.user_agent, path: r.path, detail: r.detail })));
  } catch (err) {
    next(err);
  }
});

module.exports = { logSecurityEvent, router, startCleanup };
