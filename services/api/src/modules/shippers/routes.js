// patch-shippers: Admin > Payouts > 🚚 Shippers (page permission "payouts"), and the hub's own statements.
//   GET    /shippers                                   the shippers (account masked), what is owed to each
//   GET    /shippers/options                           countries, hubs, the delivery companies on the courier page
//   POST   /shippers                                   register { kind, name, country, schedule, hubId | driverCompany, weightBands, extraPerKg, failedTryFee, ... }
//   PATCH  /shippers/:id                               edit;  POST /shippers/:id/active { active }
//   GET    /shippers/statements?status=open|paid       statements;  GET /shippers/statements/:id (the full account once approved)
//   POST   /shippers/statements/:id/lines/:lineId/remove { reason }   PATCH /shippers/statements/:id/lines/:lineId { weightKg }
//   POST   /shippers/statements/:id/prepare | approve (ANOTHER admin) | cancel | paid { reference, receiptUrl }
//   GET    /shippers/statements/:id/file.xlsx | file.pdf
//   POST   /shippers/statements/make                   make the statements of the periods that ended (also every hour by itself)
//   GET    /shippers/hub/me                            hub staff: their hub's statements (Settings > Payments)
const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const service = require('./service');
const statements = require('./statements');

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('payouts')];
const answer = (res, next) => (err) => {
  if (err instanceof service.ShipperError) return res.status(err.status).json({ error: err.message, code: err.code });
  next(err);
};
const audit = async (req, action, id, details) => { try { await logAdminAction(req, action, 'shipper', String(id), details); } catch (err) { console.warn('[shippers] audit (non-fatal):', err.message); } };

router.get('/hub/me', requireAuth, requireRole('hub_staff'), (req, res, next) => {
  statements.forHub(req.user.hubId).then((x) => res.json(x)).catch(answer(res, next));
});

router.get('/options', ...admin, (req, res, next) => { service.options().then((x) => res.json(x)).catch(answer(res, next)); });
router.get('/statements', ...admin, (req, res, next) => { statements.listStatements({ status: req.query.status }).then((x) => res.json(x)).catch(answer(res, next)); });
router.post('/statements/make', ...admin, async (req, res, next) => {
  try { const made = await statements.makeStatements(); await audit(req, 'shipper_statements_made', 'all', { made: made.length }); res.json({ made }); } catch (err) { answer(res, next)(err); }
});
router.get('/statements/:id', ...admin, (req, res, next) => { statements.getStatement(req.params.id).then((x) => res.json(x)).catch(answer(res, next)); });
router.get('/statements/:id/file.:ext', ...admin, async (req, res, next) => {
  try {
    const st = await statements.getStatement(req.params.id);
    if (req.params.ext === 'xlsx') {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="statement-${st.id}.xlsx"`);
      return res.send(await statements.excelOf(st));
    }
    if (req.params.ext === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="statement-${st.id}.pdf"`);
      return res.send(await statements.pdfOf(st));
    }
    res.status(404).json({ error: 'Not found' });
  } catch (err) { answer(res, next)(err); }
});
router.post('/statements/:id/lines/:lineId/remove', ...admin, async (req, res, next) => {
  try { const st = await statements.removeLine(req.params.id, req.params.lineId, req.body && req.body.reason, req.user.sub); await audit(req, 'shipper_line_removed', req.params.id, { lineId: req.params.lineId, reason: req.body && req.body.reason }); res.json(st); } catch (err) { answer(res, next)(err); }
});
router.patch('/statements/:id/lines/:lineId', ...admin, async (req, res, next) => {
  try { const st = await statements.correctWeight(req.params.id, req.params.lineId, req.body && req.body.weightKg); await audit(req, 'shipper_line_weight', req.params.id, { lineId: req.params.lineId, weightKg: req.body && req.body.weightKg }); res.json(st); } catch (err) { answer(res, next)(err); }
});
for (const action of ['prepare', 'approve', 'cancel', 'paid']) {
  router.post(`/statements/:id/${action}`, ...admin, async (req, res, next) => {
    try {
      const id = req.params.id;
      const st = action === 'prepare' ? await statements.prepare(id, req.user.sub) : action === 'approve' ? await statements.approve(id, req.user.sub)
        : action === 'cancel' ? await statements.cancel(id) : await statements.markPaid(id, req.user.sub, req.body || {});
      await audit(req, `shipper_payment_${action}`, id, { total: st.total, currency: st.currency, reference: st.reference || undefined });
      res.json(st);
    } catch (err) { answer(res, next)(err); }
  });
}

router.get('/', ...admin, (req, res, next) => { service.list().then((x) => res.json(x)).catch(answer(res, next)); });
router.post('/', ...admin, async (req, res, next) => {
  try { const s = await service.create(req.body || {}, req.user.sub); await audit(req, 'shipper_registered', s.id, { kind: s.kind, name: s.name, country: s.country }); res.status(201).json(s); } catch (err) { answer(res, next)(err); }
});
router.patch('/:id', ...admin, async (req, res, next) => {
  try { const s = await service.update(req.params.id, req.body || {}, req.user.sub); await audit(req, 'shipper_edited', s.id, { name: s.name }); res.json(s); } catch (err) { answer(res, next)(err); }
});
router.post('/:id/active', ...admin, async (req, res, next) => {
  try { const s = await service.setActive(req.params.id, req.body && req.body.active === true, req.user.sub); await audit(req, s.active ? 'shipper_activated' : 'shipper_paused', s.id, {}); res.json(s); } catch (err) { answer(res, next)(err); }
});

module.exports = router;
