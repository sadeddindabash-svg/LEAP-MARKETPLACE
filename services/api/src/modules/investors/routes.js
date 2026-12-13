// patch-investors: /investors
//   admin (Suppliers permission):  GET/PUT /investors/admin/:supplierId, POST /investors/admin/:supplierId/investors/:id, POST /investors/admin/:supplierId/publications/:id
//   supplier:                       GET /investors/supplier, POST /investors/supplier/invite, POST /investors/supplier/investors/:id,
//                                   POST /investors/supplier/publications (save a draft), POST /investors/supplier/publications/:id, GET /investors/supplier/stock-fill
//   the invitation (no sign-in):    GET /investors/invite/:token, POST /investors/invite/:token/accept
//   investor:                       GET /investors/me, GET /investors/me/publications?kind=, GET /investors/me/sales
const express = require('express');
const { requireAuth, requireRole, requirePageAccess } = require('../auth/middleware');
const svc = require('./service');

const router = express.Router();
const admin = [requireAuth, requireRole('admin'), requirePageAccess('suppliers')];
const supplier = [requireAuth, requireRole('supplier')];
const investor = [requireAuth, requireRole('investor')];

const wrap = (fn) => async (req, res, next) => {
  try { res.json(await fn(req)); } catch (err) {
    if (err instanceof svc.InvestorError) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    next(err);
  }
};
const sid = (req) => {
  const s = req.user && req.user.supplierId;
  if (!s) throw new svc.InvestorError('No supplier on this account.', 403);
  return s;
};

router.get('/admin/:supplierId', ...admin, wrap((req) => svc.adminView(req.params.supplierId)));
router.put('/admin/:supplierId', ...admin, wrap((req) => svc.adminSaveProgram(req.params.supplierId, req.body, req.user.sub)));
router.post('/admin/:supplierId/investors/:id', ...admin, wrap((req) => svc.adminChangeInvestor(req.params.supplierId, Number(req.params.id) || 0, req.body, req.user.sub)));
router.post('/admin/:supplierId/publications/:id', ...admin, wrap((req) => svc.adminDecide(req.params.supplierId, Number(req.params.id) || 0, req.body, req.user.sub)));

router.get('/supplier', ...supplier, wrap((req) => svc.supplierView(sid(req))));
router.post('/supplier/invite', ...supplier, wrap((req) => svc.invite(sid(req), req.body, req.user.sub)));
router.post('/supplier/investors/:id', ...supplier, wrap((req) => svc.supplierChangeInvestor(sid(req), Number(req.params.id) || 0, req.body, req.user.sub)));      // patch-investor-manage: edit, shares, pause, resume, stop, restore, remove
router.post('/supplier/publications', ...supplier, wrap((req) => svc.saveDraft(sid(req), req.body, req.user.sub)));
router.post('/supplier/publications/:id', ...supplier, wrap((req) => svc.supplierPublicationAction(sid(req), Number(req.params.id) || 0, (req.body || {}).action, req.user.sub)));
router.get('/supplier/stock-fill', ...supplier, wrap(async (req) => ({ rows: await svc.stockFill(sid(req)) })));
router.get('/supplier/preview', ...supplier, wrap((req) => svc.reportPreview(sid(req), req.query.kind === 'half_year' ? 'half_year' : 'monthly', String(req.query.periodEnd || ''))));      // patch-investor-sales-profit

router.get('/invite/:token', wrap((req) => svc.inviteInfo(req.params.token)));
router.post('/invite/:token/accept', wrap((req) => svc.accept(req.params.token, (req.body || {}).password)));

router.get('/me', ...investor, wrap((req) => svc.dashboard(req.user.sub)));
router.get('/me/publications', ...investor, wrap((req) => svc.investorPublications(req.user.sub, req.query.kind || null)));
router.get('/me/sales', ...investor, wrap((req) => svc.investorSales(req.user.sub)));
router.get('/me/stock', ...investor, wrap((req) => svc.investorStock(req.user.sub)));      // patch-investor-sales-profit: live from the products

module.exports = router;
