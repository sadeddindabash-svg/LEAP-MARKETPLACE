const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const service = require('./refundList');

// patch-refusal-requests: Financial > Refunds (mounted at /refunds). Every refund in one list, sent to the payment provider once a day.
const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('refunds')];
const fail = (res, next) => (err) => (err instanceof service.RefundError ? res.status(err.status).json({ error: err.message }) : next(err));

router.get('/', ...admin, (req, res, next) => {
  Promise.all([service.listRefunds(), service.getSettings()]).then(([refunds, settings]) => res.json({ refunds, settings })).catch(fail(res, next));
});
router.put('/settings', ...admin, require('../auth/middleware').requireFunction(['refunds', 'settings']) /* patch-team-functions */, async (req, res, next) => {
  try { const s = await service.saveSettings(req.body || {}, req.user.sub); await logAdminAction(req, 'refund_settings_saved', 'settings', 'refund_settings', s); res.json(s); } catch (err) { fail(res, next)(err); }
});
// GET /refunds/export.xlsx?keys=part:12,return:RC-3   the bank's refund file (no keys: everything "to send")
router.get('/export.xlsx', ...admin, async (req, res, next) => {
  try {
    const keys = String(req.query.keys || '').split(',').map((k) => k.trim()).filter(Boolean);
    const { buffer, count, skipped } = await service.exportWorkbook(keys);
    const day = new Date().toISOString().slice(0, 10);
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.set('Content-Disposition', `attachment; filename="leap-refunds-${day}.xlsx"`);
    res.set('X-Refund-Rows', String(count));
    res.set('X-Refund-Skipped', String(skipped));
    res.set('Access-Control-Expose-Headers', 'X-Refund-Rows, X-Refund-Skipped, Content-Disposition');
    res.set('Cache-Control', 'no-store');
    res.send(Buffer.from(buffer));
  } catch (err) { fail(res, next)(err); }
});
for (const [path, run, action] of [
  ['mark-sent', (b, u) => service.markSent(b.keys, u), 'refunds_sent'],
  ['mark-failed', (b, u) => service.markFailed(b.keys, b.reason, u), 'refunds_failed'],
  ['put-back', (b) => service.putBack(b.keys), 'refunds_put_back'],
  ['mark-refunded', (b, u) => service.markRefunded(b.keys, b.reference, u), 'refunds_refunded'],
]) {
  router.post(`/${path}`, ...admin, require('../auth/middleware').requireFunction(['refunds', 'send']) /* patch-team-functions */, async (req, res, next) => {
    try { const r = await run(req.body || {}, req.user.sub); await logAdminAction(req, action, 'refund', String((req.body?.keys || []).length), { keys: (req.body?.keys || []).slice(0, 50), result: r }); res.json(r); } catch (err) { fail(res, next)(err); }
  });
}

module.exports = router;
