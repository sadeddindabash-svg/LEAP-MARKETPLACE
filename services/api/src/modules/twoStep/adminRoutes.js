// patch-two-step-help: Settings -> Sign-in help (Leap admins): the "Lost my phone" requests, finding an account, and resetting two-step sign-in.
// Only Leap admins. Nobody resets their own two-step sign-in (another admin must), so one stolen admin password can't remove the second step.
const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole, hasPageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { createNotification } = require('../notifications/helpers');
const { sendTransactionalEmail } = require('../email/client');
const svc = require('./service');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

// Sign-in help lives in Settings; a hub staff account can also be reset from Hubs, a supplier's from Suppliers.
const PAGE_FOR_ROLE = { hub_staff: 'hubs', supplier: 'suppliers', admin: 'settings' };
async function mayHandle(req, role) {
  if (await hasPageAccess(req.user.sub, 'settings')) return true;
  return PAGE_FOR_ROLE[role] ? hasPageAccess(req.user.sub, PAGE_FOR_ROLE[role]) : false;
}
const needsSettings = async (req, res, next) => {
  try { if (await hasPageAccess(req.user.sub, 'settings')) return next(); return res.status(403).json({ error: 'You do not have access to Settings.' }); } catch (err) { return next(err); }
};

function tellPerson(account, outcome) {
  // best effort, after the change is saved: a failed email never undoes it
  const reset = outcome === 'reset';
  const subject = reset ? 'Leap: two-step sign-in was reset / 两步验证已重置' : 'Leap: we could not confirm it was you / 无法确认您的身份';
  const zh = reset ? '您的两步验证已被 Leap 管理员重置。请用密码登录，然后用新手机扫描二维码重新设置，并保存新的备用验证码。' : '我们无法确认重置两步验证的请求来自您本人，因此没有重置。请直接联系 Leap。';
  const en = reset ? 'A Leap admin reset your two-step sign-in. Sign in with your password, scan the new QR code with your new phone, and save your new backup codes.' : 'We could not confirm the request to reset two-step sign-in came from you, so nothing was changed. Please contact Leap directly.';
  const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  sendTransactionalEmail({ to: account.email, subject, text: `${zh}\n\n${en}`, html: `<p>${esc(zh)}</p><p>${esc(en)}</p>`, fallbackLogLabel: 'two-step-help' }).catch(() => {});
  createNotification({ userId: account.id, type: 'supplier_message', title: reset ? 'Two-step sign-in was reset' : 'Two-step sign-in was not reset', body: en }).catch(() => {});
}

async function loadAccount(userId) {
  const { rows } = await db.query(`${svc.ACCOUNT_SELECT} WHERE u.id = $1`, [String(userId)]);
  return rows[0] ? svc.toAccount(rows[0]) : null;
}

// GET /two-step/requests -> { waiting: [...], done: [...] (the last 30) }
router.get('/requests', needsSettings, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT r.id, r.user_id, r.reason, r.contact, r.ip, r.user_agent, r.status, r.handled_at, r.handled_note, r.created_at, hb.name AS handled_by_name, hb.email AS handled_by_email
       FROM two_factor_help_requests r LEFT JOIN users hb ON hb.id = r.handled_by
       WHERE r.status = 'waiting' OR r.id IN (SELECT id FROM two_factor_help_requests WHERE status <> 'waiting' ORDER BY handled_at DESC NULLS LAST LIMIT 30)
       ORDER BY r.created_at DESC`
    );
    const ids = [...new Set(rows.map((r) => r.user_id))];
    const { rows: accts } = ids.length ? await db.query(`${svc.ACCOUNT_SELECT} WHERE u.id = ANY($1::text[])`, [ids]) : { rows: [] };
    const byId = new Map(accts.map((a) => [a.id, svc.toAccount(a)]));
    const out = rows.map((r) => {
      const account = byId.get(r.user_id) || null;
      return {
        id: r.id, reason: r.reason, contact: r.contact, ip: r.ip, device: r.user_agent, status: r.status, createdAt: r.created_at,
        handledAt: r.handled_at, handledNote: r.handled_note, handledBy: r.handled_by_name || r.handled_by_email || null,
        account, contactDiffers: account ? svc.contactDiffers(r.contact, account.phoneOnFile) : false,
      };
    });
    res.json({ waiting: out.filter((r) => r.status === 'waiting'), done: out.filter((r) => r.status !== 'waiting') });
  } catch (err) { next(err); }
});

// GET /two-step/accounts?q=  -> business accounts by name or email (up to 10), with two-step on/off
router.get('/accounts', needsSettings, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
    if (q.length < 2) return res.json([]);
    const { rows } = await db.query(
      `${svc.ACCOUNT_SELECT} WHERE u.role = ANY($1::text[]) AND u.deleted_at IS NULL
         AND (lower(u.email) LIKE $2 OR lower(coalesce(u.name, '')) LIKE $2 OR lower(coalesce(s.name, '')) LIKE $2 OR lower(coalesce(h.name, '')) LIKE $2)
       ORDER BY u.email LIMIT 10`,
      [svc.BUSINESS_ROLES, `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`]
    );
    res.json(rows.map(svc.toAccount));
  } catch (err) { next(err); }
});

// POST /two-step/reset/:userId { note, confirmed: true }  -> turns two-step sign-in off for that person (and closes their waiting request)
router.post('/reset/:userId', async (req, res, next) => {
  try {
    const { note, confirmed } = req.body || {};
    const why = String(note || '').trim();
    if (why.length < 3) return res.status(400).json({ error: 'Write why (at least a few words): it is saved in the audit log.' });
    if (confirmed !== true) return res.status(400).json({ error: 'Tick that you checked it is really them (by phone or in person).' });
    const account = await loadAccount(req.params.userId);
    if (!account || !svc.BUSINESS_ROLES.includes(account.role)) return res.status(404).json({ error: 'Account not found.' });
    if (String(account.id) === String(req.user.sub)) return res.status(403).json({ error: 'You cannot reset your own two-step sign-in: ask another admin.' });
    if (!(await mayHandle(req, account.role))) return res.status(403).json({ error: 'You do not have access to this account.' });

    const client = await db.getPool().connect();
    try {
      await client.query('BEGIN');
      await svc.resetTwoStep(account.id, client);
      await client.query(
        "UPDATE two_factor_help_requests SET status = 'reset', handled_by = $2, handled_at = now(), handled_note = $3 WHERE user_id = $1 AND status = 'waiting'",
        [account.id, req.user.sub, why.slice(0, 500)]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    await logAdminAction(req, 'two_step_reset', account.role, account.id, { email: account.email, note: why.slice(0, 500) });
    tellPerson(account, 'reset');
    res.json({ account: await loadAccount(account.id) });
  } catch (err) { next(err); }
});

// POST /two-step/requests/:id/refuse { note }  -> not reset (it could not be confirmed it was them)
router.post('/requests/:id/refuse', needsSettings, async (req, res, next) => {
  try {
    const why = String((req.body && req.body.note) || '').trim();
    if (why.length < 3) return res.status(400).json({ error: 'Write why (at least a few words): it is saved in the audit log.' });
    const { rows } = await db.query(
      "UPDATE two_factor_help_requests SET status = 'refused', handled_by = $2, handled_at = now(), handled_note = $3 WHERE id = $1 AND status = 'waiting' RETURNING user_id",
      [Number(req.params.id), req.user.sub, why.slice(0, 500)]
    );
    if (!rows[0]) return res.status(404).json({ error: 'This request is not waiting any more.' });
    const account = await loadAccount(rows[0].user_id);
    await logAdminAction(req, 'two_step_reset_refused', account ? account.role : 'user', rows[0].user_id, { email: account ? account.email : null, note: why.slice(0, 500) });
    if (account) tellPerson(account, 'refused');
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
