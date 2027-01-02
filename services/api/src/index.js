const express = require('express');
const cors = require('cors');
const path = require('path');
const { env, assertRequiredEnvInProduction } = require('./config/env');
const { installAsyncErrorHandling } = require('./config/asyncErrors');
const { getPendingMigrations, pendingMigrationsBanner, describeDatabaseError, databaseUnreachableBanner } = require('./config/pendingMigrations');
const { isEmailConfigured } = require('./modules/email/client');

// An error inside an async route must return a 500, never stop the whole server (see config/asyncErrors.js).
installAsyncErrorHandling();
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const { apiRouter: deliveryProofApi, pageRouter: deliveryProofPage } = require('./modules/deliveryProof/routes');
const resetPageRoutes = require('./modules/auth/resetPageRoutes');
const catalogRoutes = require('./modules/catalog/routes');
const fitmentRoutes = require('./modules/fitment/routes');
const cartRoutes = require('./modules/cart/routes');
const orderRoutes = require('./modules/order/routes');
const userRoutes = require('./modules/user/routes');
const paymentRoutes = require('./modules/payment/routes');
const configRoutes = require('./modules/config/routes');
const authRoutes = require('./modules/auth/routes');
const supplierRoutes = require('./modules/supplier/routes');
const supportRoutes = require('./modules/support/routes');
const returnsRoutes = require('./modules/returns/routes');
const garageRoutes = require('./modules/garage/routes');
const paymentMethodsRoutes = require('./modules/paymentMethods/routes');
const { router: paymentProvidersRoutes } = require('./modules/paymentProviders/routes');
const overviewRoutes = require('./modules/overview/routes');
const uploadsRoutes = require('./modules/uploads/routes');
const hubRoutes = require('./modules/hub/routes');
const hubStaffRoutes = require('./modules/hub-staff/routes');
const faultCaseRoutes = require('./modules/faultCases/routes');
const supplierMessagesRoutes = require('./modules/supplier-messages/routes');
const addressesRoutes = require('./modules/addresses/routes');
const wishlistRoutes = require('./modules/wishlist/routes');
const loyaltyRoutes = require('./modules/loyalty/routes');
const recentlyViewedRoutes = require('./modules/recentlyViewed/routes');
const notificationsRoutes = require('./modules/notifications/routes');
const pushRoutes = require('./modules/push/routes');
const referralsRoutes = require('./modules/referrals/routes');
const promoCodesRoutes = require('./modules/promo-codes/routes');
const adminUsersRoutes = require('./modules/admin-users/routes');
const adminSearchRoutes = require('./modules/search/routes');
const auditRoutes = require('./modules/audit/routes');
const platformSettingsRoutes = require('./modules/platform-settings/routes');
const quoteRequestsRoutes = require('./modules/quote-requests/routes');
const deliveryRulesRoutes = require('./modules/deliveryRules/routes');
const payoutsRoutes = require('./modules/payouts/routes');
const reviewsRoutes = require('./modules/reviews/routes');
const webhooksRoutes = require('./modules/webhooks/routes');
const { startScheduledFxRateRefresh, startScheduledDisplayCurrencyRefresh } = require('./modules/pricing/fxRateRefresh');
const { startScheduledPriceDropCheck } = require('./modules/priceDropAlerts/check');
const priceDropAlertsRoutes = require('./modules/priceDropAlerts/routes');
const savedSearchesRoutes = require('./modules/savedSearches/routes');
const savedSearchesAdminRoutes = require('./modules/savedSearches/adminRoutes');
const { startScheduledSavedSearchCheck } = require('./modules/savedSearches/check');
const supplierDigestRoutes = require('./modules/supplierDigest/routes');
const { startScheduledSupplierDigest } = require('./modules/supplierDigest/send');
const { startScheduledAnniversaryCheck } = require('./modules/loyaltyMilestones/check');
const { startScheduledDelayCheck } = require('./modules/shipmentDelayCheck/check');
const orderResponse = require('./modules/orderResponse/routes');
const { startScheduledResponseCheck } = require('./modules/orderResponse/check');
const pricingRoutes = require('./modules/pricing/routes');

assertRequiredEnvInProduction();

// patch-system-load-safe: the database connections. Before: a dropped idle connection (database restart, network blip) crashed the whole API, a busy
// moment made requests wait for a free connection forever, and one stuck query could hold a connection for ever.
//   - a connection error is written to the log; the pool replaces the connection by itself
//   - a request waits at most 10 s for a free connection (DB_CONNECT_TIMEOUT_MS), then gets an error instead of hanging
//   - one query may run at most 60 s (DB_STATEMENT_TIMEOUT_MS)
//   - up to 20 connections (DB_POOL_MAX; PostgreSQL allows 100 by default)
if (require.main === module) {
  try {
    const pool = require('../db/pool').getPool();
    pool.options.max = Math.max(5, parseInt(process.env.DB_POOL_MAX, 10) || 20);
    pool.options.connectionTimeoutMillis = Math.max(1000, parseInt(process.env.DB_CONNECT_TIMEOUT_MS, 10) || 10000);
    const statementTimeout = Math.max(5000, parseInt(process.env.DB_STATEMENT_TIMEOUT_MS, 10) || 60000);
    pool.options.statement_timeout = statementTimeout;      // patch-log-fixes: sent when each connection opens (a query on 'connect' made pg warn)
    pool.on('error', (err) => { console.error('[database] a connection failed (the API keeps running):', err && err.message); });
  } catch (err) {
    console.error('[database] could not set up the connection pool:', err && err.message);
  }
  // a promise nobody waited for failed: written to the log instead of stopping the API (Node stops by default)
  process.on('unhandledRejection', (reason) => { console.error('[api] unhandled failure (the API keeps running):', reason && reason.stack ? reason.stack : reason); });
}

const app = express();
// Real, confirmed necessary for the delivery-estimate feature's own
// real IP-based geolocation: without this, req.ip would reflect a
// real reverse proxy/load balancer's own IP in production, not the
// real client's.
// Security (patch-security-hardening): only behind a real proxy / load balancer may the API trust X-Forwarded-For, or anyone could fake
// their IP. TRUST_PROXY in .env: empty = off (your PC), a number = that many proxies in front (e.g. 1), "true" = any.
const trustProxy = (process.env.TRUST_PROXY || '').trim();
app.set('trust proxy', trustProxy === '' || trustProxy === 'false' ? false : /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy);
app.disable('x-powered-by');
app.use(require('./middleware/cloudflareIp').realVisitorIp);      // patch-cloudflare-real-ip: behind Cloudflare, req.ip is the visitor (before every limit and log)
// Disabled alongside the real Cache-Control fix below -- Express
// generates a weak ETag by default on every response, which invites
// conditional-GET caching behavior this dynamic API doesn't want.
app.set('etag', false);
// REAL BUG FOUND AND FIXED HERE, before it ever shipped: by default,
// the cors package does NOT expose ANY custom response header to
// browser JavaScript, even though it's genuinely sent over the wire --
// a well-known CORS gotcha. X-Total-Count (added for real pagination on
// GET /catalog/products) would have silently been invisible to
// `response.headers.get('X-Total-Count')` in a real browser, while
// working fine in curl or a Node-based test (neither enforces this
// browser-only restriction) -- exactly the kind of gap that's easy to
// miss without specifically checking for it.
// Security: only your own websites may call the API from a browser. CORS_ORIGINS in .env, comma separated (e.g.
// https://leapautoparts.com,https://admin.leapautoparts.com). Empty = any website (fine on your PC). The apps are not browsers: not affected.
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
// patch-cors-preflight-cache: browsers remember the "this portal may call the API" answer for 2 hours (Chrome's longest) instead of asking before every call:
// each call from China (suppliers, hub) was two trips to the server, now one. Who may call the API is unchanged.
app.use(cors({ maxAge: 7200, exposedHeaders: ['X-Total-Count', 'Retry-After', 'X-Products-Version', 'X-Orders-Version' /* patch-supplier-lists-light */, 'X-Shipments-Version' /* patch-hub-light-photos */], origin: corsOrigins.length ? (origin, cb) => cb(null, !origin || corsOrigins.includes(origin)) : true }));
// The `verify` callback captures the exact real raw bytes of every
// request body into req.rawBody, alongside express.json()'s normal
// parsed req.body -- needed for real webhook signature verification
// (see modules/webhooks/routes.js), since re-serializing the ALREADY
// parsed JSON back to a string is not guaranteed to byte-for-byte
// match what the real sender originally signed (key ordering,
// whitespace, etc. can differ) -- a common, real bug in webhook
// implementations that this avoids from the start.
// patch-supplier-mass-ready: a bulk upload of 1,000 rows (photo and video links) is about 0.5 MB, over express's 100 KB default: only this route may send up to 3 MB
app.use('/supplier/me/products/bulk-import', express.json({ limit: '3mb' }));
app.use('/supplier/me/products/price-stock', express.json({ limit: '3mb' }));      // patch-supplier-bulk-cars: up to 5,000 rows
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use(require('./middleware/inputGuard').inputGuard);
app.use(require('./modules/auth/middleware').previewGuard);      // patch-team-access: "Preview as a member" can never change anything      // patch-security-baseline: refuses __proto__ keys and absurd shapes
app.use(require('./modules/shared/requestContext').middleware);      // prices include the shipping to the buyer's own country (patch-delivery-prices)

// REAL BUG FOUND AND FIXED HERE, reported by an actual person testing
// on a real device: a genuinely saved vehicle (My Garage) didn't
// appear in the app until a full page refresh, even though the real
// save itself succeeded immediately (confirmed against the real
// running backend). Root cause: this API had no Cache-Control
// directive at all on any response, combined with Express's own
// default ETag behavior (enabled unless explicitly disabled) -- on a
// web target specifically, a browser can serve a stale cached GET
// response for an identical URL without a fresh network round-trip at
// all, especially right after a POST to a different endpoint that
// changed the underlying data. This is a real, general problem for
// this whole API (every endpoint returns data that can change at any
// time), not something specific to the garage endpoint alone -- fixed
// globally rather than patching one route.
app.use((req, res, next) => {
  // patch-photo-cache: photos and videos under /uploads (never /uploads/p, the private signed files) keep the year-long "immutable" cache their file server
  // sets below: this "no-store" came first and the file server never replaces a Cache-Control already set, so every photo was downloaded again on
  // every view, by every browser and app, and Cloudflare could not keep them either.
  const publicUpload = (req.method === 'GET' || req.method === 'HEAD') && req.path.startsWith('/uploads/') && !req.path.startsWith('/uploads/p/');
  if (!publicUpload) res.set('Cache-Control', 'no-store');
  // Security headers on every answer: no guessing of the content type, never shown inside another site's frame, a short referrer,
  // and HTTPS only once the API is served over HTTPS.
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
// Limits on repeated tries: sign-in, sign-up, password reset, codes, guest claim and lookup, promo codes, quotation shares, orders.
// patch-ai-crawlers (protection step 4): the API's own robots.txt (the photos are served from this address). Crawlers that collect pages to train
// AI models may read nothing here; every other crawler (Google, Bing, Google Images) as before. Same list as the website's app/robots.ts.
const AI_CRAWLERS = ['GPTBot', 'CCBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'Bytespider', 'PerplexityBot', 'meta-externalagent'];
app.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.type('text/plain').send(`${AI_CRAWLERS.map((b) => `User-agent: ${b}`).join('\n')}\nDisallow: /\n\nUser-agent: *\nAllow: /\n`);
});
app.use(require('./middleware/rateLimit').publicLimits);

// Serves uploaded product images — see modules/uploads/routes.js header
// comment for why this is local disk (real, working) rather than real
// object storage (the production-ready choice, not yet wired up).
//
// REAL GAP FOUND AND FIXED HERE: this had no cache headers at all
// before -- express.static's own default (no maxAge set) sends no real
// Cache-Control directive, so every app loading these images (mobile,
// admin dashboard, supplier/hub portals, web storefront) relied on a
// conditional GET (304) on every repeat view rather than skipping the
// network round-trip entirely. Safe to cache aggressively and
// immutably: every uploaded filename is a fresh crypto.randomBytes(16)
// hex string generated per upload (see uploads/routes.js) -- a given
// URL's content can never change, only a brand-new URL is ever created
// for a new photo. This is on TOP of, not instead of, the mobile app's
// own on-device CachedNetworkImage cache -- that one avoids the
// request even reaching the network at all; this one makes any
// request that does reach the network as cheap as possible.
app.use('/uploads', require('./modules/uploads/mark').marked);      // patch-photo-mark: the Leap mark on product photos (Admin > Photos > Rules); clean for staff and Google's feed
app.use('/uploads', require('./modules/uploads/thumbs').thumbs);      // patch-photo-thumbs: ?w=120|240|480 sends a small WebP copy for lists (made once, kept on disk)
app.use('/uploads', require('./modules/uploads/thumbs').capped);      // patch-photo-public-cap: everything else: at most 1,200 px for buyers (protection step 3)
app.use('/photo-mark', require('./modules/uploads/mark').router);      // patch-photo-mark: the settings, the preview, the admin's pass, and the feed's clean links
app.use('/uploads/p', require('./modules/shared/privateFiles').router);      // patch-security-fixes-2: private files, by signed link only
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
  maxAge: '365d',
  immutable: true,
  // patch-video-download-now: ?download=1 (and &name=...) sends the file as a download, so the browser starts saving it at once with its own progress bar
  setHeaders: (res, filePath) => {
    const q = (res.req && res.req.query) || {};
    if (q.download !== '1') return;
    const ext = path.extname(filePath).toLowerCase().replace(/[^.a-z0-9]/g, '');
    const base = String(q.name || 'file').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'file';
    res.setHeader('Content-Disposition', `attachment; filename="${base}${base.toLowerCase().endsWith(ext) ? '' : ext}"`);
  },
}));

app.use('/fonts', require('./modules/fonts/routes'));      // patch-fonts-self-hosted: the portals' and the website's fonts, kept on this server (Google is blocked in China)

app.get('/health', async (req, res) => {
  // pendingMigrations: [] when the database is up to date; the list of migration files that still need `node db/migrate.js` otherwise.
  // database.reachable: false (and HTTP 503, status 'database_unreachable') when the database cannot be reached at all: before, that was reported as
  // "every migration pending" with status 'ok', which sent people to the wrong fix. Normal answers keep status 'ok' so existing checks work.
  let pendingMigrations = null;
  let database = { reachable: true };
  try { pendingMigrations = await getPendingMigrations(); } catch (err) { database = { reachable: false, reason: describeDatabaseError(err) }; }
  // email.configured: whether SMTP is set up (false = emails are only printed in the backend window). No secrets are ever shown here.
  res.status(database.reachable ? 200 : 503).json({
    // Security: on the real server (NODE_ENV=production) only the status, nothing about the setup.
    status: database.reachable ? 'ok' : 'database_unreachable', timestamp: new Date().toISOString(),
    ...(env.nodeEnv === 'production' ? {} : { env: env.nodeEnv, database, pendingMigrations, email: { configured: isEmailConfigured() } }),
  });
});

// The courier link (migration 096): public on purpose, no login; the token in the address is the credential.
app.use('/proof', deliveryProofApi);
app.use('/p', deliveryProofPage);
app.use('/h', require('./modules/hubCode/page')); // the supplier label's QR, scanned by anyone but the hub: "not the delivery label"
app.use('/reset-password', resetPageRoutes); // the page the password reset email's button opens
app.get('/email-assets/leap-logo.png', require('./modules/email/logo').send);      // patch-email-theme: the logo at the top of every email

// patch-price-country: which country the prices are shown for (the signed-in buyer's default address, else where the visitor is, else the fallback).
// The storefront asks once a visit and keeps the answer in its leap_country cookie, so the pages it builds show the same prices as the cart.
app.get('/where-am-i', require('./modules/auth/middleware').optionalAuth, async (req, res, next) => {
  try {
    const { resolveDestinationIsoCode } = require('./modules/deliveryEstimate/engine');
    res.json({ country: await resolveDestinationIsoCode({ ...req, method: 'POST', query: {}, user: req.user, ip: req.ip }) });
  } catch (err) {
    next(err);
  }
});
app.use('/catalog', catalogRoutes);
app.use('/fitment', fitmentRoutes);
app.use('/cart', cartRoutes);
app.use('/loyalty-tier-photos', require('./modules/loyalty/tierPhotos')); // tier photos (migration 125)
app.use('/quotations', require('./modules/quotations/routes')); // Get a quotation (migration 124)
app.use('/order', orderRoutes);
app.use('/user', userRoutes);
app.use('/payment', paymentRoutes);
app.use('/config', configRoutes);
app.use('/auth', authRoutes);
app.use('/supplier-texts', require('./modules/supplierTexts/routes'));      // patch-supplier-texts: Leap's corrections to the supplier portal's Turkish / Arabic texts
app.use('/supplier-signup', require('./modules/supplierSignup/routes').router);      // patch-supplier-signup: suppliers sign up by themselves
app.use('/supplier/me/orders', orderResponse.supplierRouter);      // accept / refuse a new order
app.use('/supplier-responses', orderResponse.adminRouter);              // the admin's list of refused / unanswered orders
app.use('/order-cancellations', require('./modules/order/cancellation').adminRouter);
app.use('/refunds', require('./modules/payment/refundListRoutes'));      // patch-refusal-requests: Financial > Refunds, sent to the payment provider once a day      // Orders > Cancelled: every cancelled part and its refund
app.use('/china-payouts', require('./modules/chinaPayouts/routes'));
app.use('/shippers', require('./modules/shippers/routes'));      // patch-shippers (migration 206): Payouts > Shippers, and the hub's statements      // patch-china-payouts (migration 178): paying suppliers in China by bank or Alipay
app.use('/supplier-devices', require('./modules/supplierDevices/routes'));      // patch-supplier-devices (migration 177): phone, tablet or computer (Suppliers > Devices)
app.use('/supplier-holidays', require('./modules/supplierHolidays/routes'));      // patch-supplier-holidays (migration 190): Settings > Holidays, Suppliers > Holidays
app.use('/supplier-gaps', require('./modules/supplierGaps/routes'));      // patch-supplier-gaps (migration 175): Leap is hiring (gaps per model, hiring marks, leads)
app.use('/supplier-changes', require('./modules/supplierChanges/routes'));      // patch-supplier-lock (migration 174): documents and payout account changes wait for an admin; the 3-sheet export
app.use('/supplier', supplierRoutes);
app.use('/product-photos', require('./modules/productPhotos/routes'));
app.use('/catalog-version', require('./modules/catalogVersion/routes'));      // patch-live-catalog: the website asks for fresh products as soon as one changes      // patch-product-photos: grey backgrounds for every product photo (admin rules, photos to check, supplier's photos to improve)
app.use('/support', supportRoutes);
app.use('/bug-reports', require('./modules/bugReports/routes'));
app.use('/returns', returnsRoutes);
app.use('/garage', garageRoutes);
app.use('/payment-methods', paymentMethodsRoutes);
app.use('/payment-providers', paymentProvidersRoutes);
app.use('/overview', overviewRoutes);
app.use('/uploads', uploadsRoutes);
app.use('/hub', hubRoutes);
app.use('/hub-staff', hubStaffRoutes);
app.use('/two-step', require('./modules/twoStep/adminRoutes'));      // patch-two-step-help: Settings -> Sign-in help
app.use('/product-rules', require('./modules/productFlow/routes'));      // patch-products-go-live: Moderation -> Rules
// (migration 121: no delivery driver accounts any more; the buyer's code confirms a delivery)
app.use('/fault-cases', faultCaseRoutes);
app.use('/supplier-messages', supplierMessagesRoutes);
app.use('/addresses', addressesRoutes);
app.use('/wishlist', wishlistRoutes);
app.use('/loyalty', loyaltyRoutes);
app.use('/recently-viewed', recentlyViewedRoutes);
app.use('/top-selling', require('./modules/topSelling/routes').router);      // patch-top-selling: best sellers, top brands and top models per country
app.use('/admin/top-selling', require('./modules/topSelling/routes').adminRouter);      // patch-top-selling: Admin > Settings > Top selling
app.use('/notifications', notificationsRoutes);
app.use('/notifications', pushRoutes);
app.use('/referrals', referralsRoutes);
app.use('/promo-codes', promoCodesRoutes);
app.use('/admin-users', adminUsersRoutes);
app.use('/admin/search', adminSearchRoutes);
app.use('/admin/old-customers', require('./modules/oldCustomers/routes'));      // patch-old-customers: Settings > Old LEAP customers
app.use('/admin/audit-log', auditRoutes);
app.use('/admin/security-events', require('./modules/security/log').router);      // patch-security-baseline: the security log (owner)
app.use('/admin/price-drop-alerts', priceDropAlertsRoutes);
app.use('/saved-searches', savedSearchesRoutes);
app.use('/admin/saved-searches', savedSearchesAdminRoutes);
app.use('/admin/supplier-digest', supplierDigestRoutes);
app.use('/platform-settings', platformSettingsRoutes);
app.use('/quote-requests', quoteRequestsRoutes);
app.use('/delivery-rules', deliveryRulesRoutes);
app.use('/payouts', payoutsRoutes);
app.use('/direct-inspection', require('./modules/directInspection/routes'));      // patch-direct-inspection (migration 163)
app.use('/admin/markets', require('./modules/markets/routes'));      // patch-countries-currencies
app.use('/admin-counts', require('./modules/adminCounts/routes')); // the admin portal's side-menu numbers
app.use('/supplier-counts', require('./modules/supplierCounts/routes')); // the supplier portal side-menu numbers
app.use('/parcel-costs', require('./modules/parcelCosts/routes')); // parcel shipping costs (migration 127)
app.use('/profits', require('./modules/profits/routes')); // Financial -> Profits (admin)
app.use('/visitors', require('./modules/visitors/routes'));
app.use('/local-sales', require('./modules/localSales/routes'));      // patch-local-sales: Financial > Pricing > Local sales (migration 195)      // patch-visitors: visit counting (store + app) and Admin > Visitors (migration 193)
app.use('/investors', require('./modules/investors/routes'));      // patch-investors: investors for a supplier's warehouse (migration 198)
app.use('/reviews', reviewsRoutes);
app.use('/webhooks', webhooksRoutes);
app.use('/pricing', pricingRoutes);
app.use('/admin/discount-hold', require('./modules/discountHold/routes'));      // Pricing > Discount rules > Rules (migration 143)

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  // patch-system-load-safe: on a restart (PM2 sends SIGINT / SIGTERM) the requests in progress may finish (up to 8 s) instead of being cut off
  const server = app.listen(env.port, () => {
    console.log(`Leap API listening on http://localhost:${env.port} (${env.nodeEnv})`);
    console.log(isEmailConfigured()
      ? `Email: sending through ${process.env.SMTP_HOST}:${process.env.SMTP_PORT}`
      : 'Email: NOT configured, emails are printed in this window instead of being sent (see .env.example)');
    // Say so LOUDLY if the code has migrations the database has not had yet (the most common cause of "it stopped working after an update").
    getPendingMigrations().then((pending) => { if (pending.length > 0) console.error(pendingMigrationsBanner(pending)); }).catch((err) => { console.error(databaseUnreachableBanner(err)); });
  });
  // Real, once-a-day live FX rate refresh (migration 028) -- only when
  // the server actually runs, never when this file is required for
  // testing (see modules/pricing/fxRateRefresh.js for the full real
  // design, including the honest limitation that this couldn't be
  // tested against the real, live Frankfurter API from this sandbox).
  require('./modules/shared/privateFiles').moveExisting(require('../db/pool')).catch((err) => console.error('[private files] could not move the existing files:', err.message));      // patch-security-fixes-2
  require('./modules/security/log').startCleanup();      // patch-security-baseline: security log kept 365 days
  startScheduledFxRateRefresh();
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {      // patch-system-load-safe
      console.log(`[api] ${signal}: finishing the requests in progress`);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 8000).unref();
    });
  }
  // Real, every-day refresh of all real buyer-facing display
  // currencies (new) -- see modules/pricing/fxRateRefresh.js's
  // startScheduledDisplayCurrencyRefresh for the full real design.
  // Same real startup guard as above -- only when the server actually
  // runs, never during testing.
  startScheduledDisplayCurrencyRefresh();
  // Real, every-6-hours price-drop check across wishlisted products
  // (migration 038) -- same real startup guard as the FX rate refresh
  // above, only when the server actually runs, never during testing.
  startScheduledPriceDropCheck();
  // Real, every-6-hours saved-search check (migration 039) -- same
  // real startup guard as above, only when the server actually runs.
  startScheduledSavedSearchCheck();
  // Real, once-a-day check for due weekly supplier digests (migration
  // 040) -- same real startup guard as above.
  startScheduledSupplierDigest();
  // Real, once-a-day account-anniversary check (#58, migration 054)
  // -- same real startup guard as above.
  startScheduledAnniversaryCheck();
  // Real, once-a-day shipment-delay check (#57) -- same real startup
  // guard as above.
  startScheduledDelayCheck();
  // The reminders for a supplier who has not answered a new order (every 4 hours, then to the admin after 24 hours).
  startScheduledResponseCheck();
  require('./modules/shippers/statements').startScheduledShipperStatements();      // patch-shippers: the statements of the periods that ended (every hour)
  require('./modules/discountHold/check').startScheduledDiscountHoldCheck();
  require('./modules/supplierGaps/alerts').startScheduledGapDigest();      // patch-supplier-gaps-2: the weekly "new gaps in your brands" email (Mondays)
  require('./modules/supplierHolidays/helpers').startScheduledHolidayCheck();      // patch-supplier-holidays: the reminder 3 days before a holiday (every hour)
  require('./modules/supplierVerification/license').startScheduledLicenseCheck();      // patch-license-expiry: license reminders and the freeze 10 days after expiry (every 6 hours)
  require('./modules/shipTogether/service').startScheduledCheck();      // patch-ship-together: an order waiting 7 days for its last parcel (every hour)
  require('./modules/returns/reminders').startScheduledReturnReminders();      // a supplier who has not answered a return in 48 hours (every 30 minutes)      // discount ended / ends soon / hold ended (every 15 minutes)
  require('./modules/deliveryEstimate/summary').startDeliverySummaryCheck();      // Delivery Rules > How it works > step 6
  require('./modules/payment/cardOrders').startScheduledCardPaymentCheck();      // patch-card-payments: unpaid card orders (every minute)
  require('./modules/visitors/cleanup').startScheduledVisitCleanup();
  require('./modules/quotations/rules').startScheduledQuotationCheck();      // patch-quote-split-rules: reminders and expiry notices (every 15 minutes)
  require('./modules/localSales/notify').startScheduledLocalOrderCheck();      // patch-local-sales: new local orders told to the admin (every 15 minutes)      // patch-visitors: visitor details older than 13 months are deleted (every day)
  require('./modules/productPhotos/queue').startScheduledProductPhotos();      // patch-product-photos: one photo at a time in a low-priority process (every minute); reminders hourly
}

module.exports = app;
