#!/usr/bin/env node
/* patch-team-functions-2: Settings -> Team (the matrix): functions one by one for group 2: All Products, Moderation, Categories, Vehicle Data
 *   - All Products: edit name/fit/category/size · stock · photos & video · check a photo again · send back to review · category words · discount rules ·
 *     delete ⚠ · product requirements and photo rules ⚠
 *   - Moderation: approve / reject · many at once · correct the text;  Categories and Vehicle Data: add · edit · photos · order · import · (VIN) · delete ⚠
 *   - the server checks each one; a product edit needs a function for each kind of field sent (so a photo editor can save photos only);
 *     the product page now sends only what changed; roles: Photo editor = photos only, Catalogue editor = everything except ⚠
 *   Needs patch-team-functions. Server + admin portal: push and deploy.
 *   node scripts/patch-team-functions-2.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-team-functions-2";
const FILES = [
{
"path": "services/api/src/modules/catalog/productDelete.js",
"edits": [
{
"old": "\nrouter.post('/delete-check', ...guard, async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/delete-check', ...guard, require('../auth/middleware').requireFunction(['allProducts', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/delete', ...guard, async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/delete', ...guard, require('../auth/middleware').requireFunction(['allProducts', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// POST /send-to-review { ids }: hidden (inactive) products go back to the moderation queue (status 'translating'), NOT straight to live: a product that was rejected for bad text must pass the review again. Live products are left alone.\nrouter.post('/send-to-review', ...guard, async (req, res, next) => {\n  try {",
"new": "// POST /send-to-review { ids }: hidden (inactive) products go back to the moderation queue (status 'translating'), NOT straight to live: a product that was rejected for bad text must pass the review again. Live products are left alone.\nrouter.post('/send-to-review', ...guard, require('../auth/middleware').requireFunction(['allProducts', 'hide']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/catalog/routes.js",
"edits": [
{
"old": "// Moderation's \"Save, approve later\": keeps the translation done so far (the product page shows it at once); the product stays waiting for review.\nrouter.patch('/products/:id/moderation-text', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {\n  try {",
"new": "// Moderation's \"Save, approve later\": keeps the translation done so far (the product page shows it at once); the product stays waiting for review.\nrouter.patch('/products/:id/moderation-text', requireAuth, requireRole('admin'), requirePageAccess('moderation'), require('../auth/middleware').requireFunction(['moderation', 'text']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// translation, since the listing never goes live either way.\nrouter.patch('/products/:id/moderate', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {\n  const client = await db.getPool().connect();",
"new": "// translation, since the listing never goes live either way.\nrouter.patch('/products/:id/moderate', requireAuth, requireRole('admin'), requirePageAccess('moderation'), require('../auth/middleware').requireFunction(['moderation', 'approve']) /* patch-team-functions-2 */, async (req, res, next) => {\n  const client = await db.getPool().connect();"
},
{
"old": "const MAX_BULK_ITEMS = 100;\nrouter.post('/products/bulk-moderate', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {\n  try {",
"new": "const MAX_BULK_ITEMS = 100;\nrouter.post('/products/bulk-moderate', requireAuth, requireRole('admin'), requirePageAccess('moderation'), require('../auth/middleware').requireFunction(['moderation', 'bulk']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// simple columns), left untouched when omitted from the request.\nrouter.patch('/admin/products/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {\n  const client = await db.getPool().connect();",
"new": "// simple columns), left untouched when omitted from the request.\n// patch-team-functions-2: what each field of an admin product edit needs (Settings -> Team): name / text / category / fit / size = edit; stock = stock; photos / video = photos\nconst PRODUCT_EDIT_FUNCTIONS = {\n  nameEn: 'edit', nameAr: 'edit', descriptionEn: 'edit', descriptionAr: 'edit', category: 'edit', part: 'edit', position: 'edit', oemNumber: 'edit',\n  weightKg: 'edit', lengthCm: 'edit', widthCm: 'edit', heightCm: 'edit', fitment: 'edit', attributes: 'edit',\n  stockQuantity: 'stock', lowStockThreshold: 'stock', images: 'photos', videoUrl: 'photos', videoMuted: 'photos',\n};\nrouter.patch('/admin/products/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunctionsByField('allProducts', PRODUCT_EDIT_FUNCTIONS) /* patch-team-functions-2 */, async (req, res, next) => {\n  const client = await db.getPool().connect();"
},
{
"old": "\nrouter.patch('/admin/product-requirements', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/admin/product-requirements', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'requirements']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/admin/discount-rules', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/admin/discount-rules', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.patch('/admin/discount-rules/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/admin/discount-rules/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.delete('/admin/discount-rules/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), async (req, res, next) => {\n  try {",
"new": "\nrouter.delete('/admin/discount-rules/:id', requireAuth, requireRole('admin'), requirePageAccess('products'), require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/categories', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/categories', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// creation.\nrouter.patch('/categories/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "// creation.\nrouter.patch('/categories/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.patch('/categories/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/categories/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// components.\nrouter.post('/categories/:id/move', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "// components.\nrouter.post('/categories/:id/move', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// Vehicle Data and Hubs, not silently allowed and not a raw DB error.\nrouter.delete('/categories/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "// Vehicle Data and Hubs, not silently allowed and not a raw DB error.\nrouter.delete('/categories/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "});\nrouter.patch('/admin/turkish-names', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  const names = require('../catalogTurkish/names');",
"new": "});\nrouter.patch('/admin/turkish-names', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  const names = require('../catalogTurkish/names');"
},
{
"old": "});\nrouter.post('/admin/turkish-names/fill', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  const names = require('../catalogTurkish/names');",
"new": "});\nrouter.post('/admin/turkish-names/fill', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  const names = require('../catalogTurkish/names');"
},
{
"old": "// POST /catalog/categories/:id/parts/:partId/fix-spelling -> { fixed }: this part's products written with other capitals or spaces get its exact name\nrouter.post('/categories/:id/parts/:partId/fix-spelling', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "// POST /catalog/categories/:id/parts/:partId/fix-spelling -> { fixed }: this part's products written with other capitals or spaces get its exact name\nrouter.post('/categories/:id/parts/:partId/fix-spelling', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/categories/:id/parts', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/categories/:id/parts', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// reference category_parts.id directly.\nrouter.delete('/parts/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "// reference category_parts.id directly.\nrouter.delete('/parts/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// the part, and with it the weight and size their shipping cost is worked out from.\nrouter.patch('/parts/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  const client = await db.getPool().connect();",
"new": "// the part, and with it the weight and size their shipping cost is worked out from.\nrouter.patch('/parts/:id', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  const client = await db.getPool().connect();"
},
{
"old": "\nrouter.patch('/parts/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/parts/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// other parts, never mixed in with a different category's parts.\nrouter.post('/parts/:id/move', requireAuth, requireRole('admin'), requirePageAccess('categories'), async (req, res, next) => {\n  try {",
"new": "// other parts, never mixed in with a different category's parts.\nrouter.post('/parts/:id/move', requireAuth, requireRole('admin'), requirePageAccess('categories'), require('../auth/middleware').requireFunction(['categories', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/auth/middleware.js",
"edits": [
{
"old": "// any of [page, function] pairs (a function that lives on two pages, e.g. choosing the hub: Orders or Hubs)\nfunction requireFunction(...pairs) {",
"new": "// any of [page, function] pairs (a function that lives on two pages, e.g. choosing the hub: Orders or Hubs)\n// patch-team-functions-2: one request that changes several kinds of things (e.g. an admin product edit): every field sent needs its own function\nfunction requireFunctionsByField(pageId, fieldFunctions) {\n  return async (req, res, next) => {\n    try {\n      if (!req.user || req.user.role !== 'admin') return next();\n      const needed = [...new Set(Object.keys(req.body || {}).map((k) => fieldFunctions[k] || 'edit'))];\n      for (const fn of needed) {\n        if (!(await hasFunction(req.user.sub, pageId, fn))) {\n          require('../security/log').logSecurityEvent(req, 'function_denied', { userId: req.user.sub, detail: { functions: [`${pageId}.${fn}`] } });\n          return res.status(403).json({ error: 'You are not allowed to do this.', apiCode: 'function_forbidden', function: `${pageId}.${fn}` });\n        }\n      }\n      next();\n    } catch (err) { next(err); }\n  };\n}\nfunction requireFunction(...pairs) {"
},
{
"old": "\nmodule.exports = { requireFunction, hasFunction /* patch-team-functions */, previewGuard /* patch-team-access */, mfaRoles, signToken, requireAuth, optionalAuth, requireRole, requirePageAccess, requirePageAccessIfAdmin, requireOwner, hasPageAccess, endSessions, signTwoFactorTicket, readTwoFactorTicket, countWrongTwoFactorCode, requireAnyPageAccess, adminRoleWithPages };\n",
"new": "\nmodule.exports = { requireFunctionsByField /* patch-team-functions-2 */, requireFunction, hasFunction /* patch-team-functions */, previewGuard /* patch-team-access */, mfaRoles, signToken, requireAuth, optionalAuth, requireRole, requirePageAccess, requirePageAccessIfAdmin, requireOwner, hasPageAccess, endSessions, signTwoFactorTicket, readTwoFactorTicket, countWrongTwoFactorCode, requireAnyPageAccess, adminRoleWithPages };\n"
}
]
},
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "});\nrouter.post('/admin/category-words', ...wordsAdmin, async (req, res, next) => {\n  try {",
"new": "});\nrouter.post('/admin/category-words', ...wordsAdmin, require('../auth/middleware').requireFunction(['allProducts', 'words']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "});\nrouter.delete('/admin/category-words/:id', ...wordsAdmin, async (req, res, next) => {\n  try {",
"new": "});\nrouter.delete('/admin/category-words/:id', ...wordsAdmin, require('../auth/middleware').requireFunction(['allProducts', 'words']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/discountHold/routes.js",
"edits": [
{
"old": "});\nrouter.put('/rules', ...admin, async (req, res, next) => {\n  try {",
"new": "});\nrouter.put('/rules', ...admin, require('../auth/middleware').requireFunction(['allProducts', 'discounts']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/fitment/routes.js",
"edits": [
{
"old": "// POST /fitment/brands  { name }\nrouter.post('/brands', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// POST /fitment/brands  { name }\nrouter.post('/brands', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// created.\nrouter.patch('/brands/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// created.\nrouter.patch('/brands/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.patch('/brands/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/brands/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// components and product categories.\nrouter.post('/brands/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// components and product categories.\nrouter.post('/brands/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// DELETE /fitment/brands/:id\nrouter.delete('/brands/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// DELETE /fitment/brands/:id\nrouter.delete('/brands/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// POST /fitment/brands/:brandId/models  { name }\nrouter.post('/brands/:brandId/models', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// POST /fitment/brands/:brandId/models  { name }\nrouter.post('/brands/:brandId/models', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// time (photo stays on its own separate endpoint below).\nrouter.patch('/models/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// time (photo stays on its own separate endpoint below).\nrouter.patch('/models/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.patch('/models/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/models/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// models, never mixed in with a different brand's models.\nrouter.post('/models/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// models, never mixed in with a different brand's models.\nrouter.post('/models/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// DELETE /fitment/models/:id\nrouter.delete('/models/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// DELETE /fitment/models/:id\nrouter.delete('/models/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "}\nrouter.post('/models/:modelId/generations', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "}\nrouter.post('/models/:modelId/generations', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// other generations.\nrouter.post('/generations/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// other generations.\nrouter.post('/generations/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// Lets an admin edit an existing generation's name and years at any time (its photo has its own endpoint just below).\nrouter.patch('/generations/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// Lets an admin edit an existing generation's name and years at any time (its photo has its own endpoint just below).\nrouter.patch('/generations/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// year's photo is replaced later.\nrouter.patch('/generations/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// year's photo is replaced later.\nrouter.patch('/generations/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// DELETE /fitment/generations/:id\nrouter.delete('/generations/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// DELETE /fitment/generations/:id\nrouter.delete('/generations/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// POST /fitment/generations/:generationId/engines  { name }\nrouter.post('/generations/:generationId/engines', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// POST /fitment/generations/:generationId/engines  { name }\nrouter.post('/generations/:generationId/engines', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// other engines.\nrouter.post('/engines/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// other engines.\nrouter.post('/engines/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// Real, new -- lets an admin edit an existing engine's name.\nrouter.patch('/engines/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// Real, new -- lets an admin edit an existing engine's name.\nrouter.patch('/engines/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// DELETE /fitment/engines/:id\nrouter.delete('/engines/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// DELETE /fitment/engines/:id\nrouter.delete('/engines/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// POST /fitment/generations/:generationId/transmissions  { name }\nrouter.post('/generations/:generationId/transmissions', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// POST /fitment/generations/:generationId/transmissions  { name }\nrouter.post('/generations/:generationId/transmissions', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// generation's other transmissions.\nrouter.post('/transmissions/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// generation's other transmissions.\nrouter.post('/transmissions/:id/move', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'order']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// parts, brands, models, generations, engines, and transmissions.\nrouter.patch('/transmissions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// parts, brands, models, generations, engines, and transmissions.\nrouter.patch('/transmissions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// DELETE /fitment/transmissions/:id\nrouter.delete('/transmissions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// DELETE /fitment/transmissions/:id\nrouter.delete('/transmissions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/vin-wmi-codes', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/vin-wmi-codes', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'vin']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.delete('/vin-wmi-codes/:wmiPrefix', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.delete('/vin-wmi-codes/:wmiPrefix', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'vin']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/vin-model-patterns', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/vin-model-patterns', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'vin']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.delete('/vin-model-patterns/:prefix', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.delete('/vin-model-patterns/:prefix', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'vin']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// confirming it, not introducing a genuine ambiguity.\nrouter.post('/vin-model-patterns/bulk-upload', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// confirming it, not introducing a genuine ambiguity.\nrouter.post('/vin-model-patterns/bulk-upload', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'vin']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "// to re-upload the original file.\nrouter.post('/vin-model-patterns/resolve-conflict', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "// to re-upload the original file.\nrouter.post('/vin-model-patterns/resolve-conflict', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'vin']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/generations/:generationId/versions', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/generations/:generationId/versions', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'add']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.patch('/versions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/versions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.patch('/versions/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/versions/:id/photo', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'photos']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.delete('/versions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), async (req, res, next) => {\n  try {",
"new": "\nrouter.delete('/versions/:id', requireAuth, requireRole('admin'), requirePageAccess('vehicleData'), require('../auth/middleware').requireFunction(['vehicleData', 'delete']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/catalogPhotos/routes.js",
"edits": [
{
"old": "// POST /photos/import  (multipart: images[] named by code, batchId, replace)  ->  { results: [...] }\nrouter.post('/import', ...guard, (req, res, next) => {\n  upload.array('images', MAX_PER_REQUEST)(req, res, async (err) => {",
"new": "// POST /photos/import  (multipart: images[] named by code, batchId, replace)  ->  { results: [...] }\nrouter.post('/import', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, (req, res, next) => {\n  upload.array('images', MAX_PER_REQUEST)(req, res, async (err) => {"
},
{
"old": "router.get('/batches', ...guard, async (req, res, next) => { try { res.json({ batches: await listBatches() }); } catch (err) { next(err); } });\nrouter.post('/batches/:id/undo', ...guard, async (req, res, next) => {\n  try {",
"new": "router.get('/batches', ...guard, async (req, res, next) => { try { res.json({ batches: await listBatches() }); } catch (err) { next(err); } });\nrouter.post('/batches/:id/undo', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "router.get('/settings', ...guard, async (req, res, next) => { try { res.json({ fallback: await fallback.isOn() }); } catch (err) { next(err); } });\nrouter.put('/settings', ...guard, async (req, res, next) => {\n  try {",
"new": "router.get('/settings', ...guard, async (req, res, next) => { try { res.json({ fallback: await fallback.isOn() }); } catch (err) { next(err); } });\nrouter.put('/settings', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/vehicleImport/routes.js",
"edits": [
{
"old": "\nrouter.post('/preview', ...guard, async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/preview', ...guard, require('../auth/middleware').requireFunction(['vehicleData', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/commit', ...guard, async (req, res, next) => {\n  const savedUrls = [];",
"new": "\nrouter.post('/commit', ...guard, require('../auth/middleware').requireFunction(['vehicleData', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  const savedUrls = [];"
},
{
"old": "});\nrouter.post('/unused-pictures/remove', ...guard, async (req, res, next) => {\n  try {",
"new": "});\nrouter.post('/unused-pictures/remove', ...guard, require('../auth/middleware').requireFunction(['vehicleData', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/catalogImport/routes.js",
"edits": [
{
"old": "\nrouter.post('/import/preview', ...guard, async (req, res, next) => {\n  try {",
"new": "\nrouter.post('/import/preview', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/import/commit', ...guard, async (req, res, next) => {\n  let client;",
"new": "\nrouter.post('/import/commit', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  let client;"
},
{
"old": "// Undo: removes the parts and categories that import CREATED, but only those nothing uses (no product points at them). Whatever a product uses stays, and the answer says so.\nrouter.post('/import/batches/:id/undo', ...guard, async (req, res, next) => {\n  let client;",
"new": "// Undo: removes the parts and categories that import CREATED, but only those nothing uses (no product points at them). Whatever a product uses stays, and the answer says so.\nrouter.post('/import/batches/:id/undo', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  let client;"
},
{
"old": "const CLEANUP_CONFIRMATION = 'REMOVE OLD';\nrouter.post('/cleanup/commit', ...guard, async (req, res, next) => {\n  let client;",
"new": "const CLEANUP_CONFIRMATION = 'REMOVE OLD';\nrouter.post('/cleanup/commit', ...guard, require('../auth/middleware').requireFunction(['categories', 'import']) /* patch-team-functions-2 */, async (req, res, next) => {\n  let client;"
},
{
"old": "\nrouter.patch('/categories/:id', ...guard, async (req, res, next) => {\n  try {\n    const out = await inTransaction((c) => details.updateCategory(c, req.params.id, req.body || {}));\n    await logAdminAction(req, 'category_updated', 'category', req.params.id, out.changes);\n    res.json(out.dto);\n  } catch (err) { editError(res, err, next); }\n});\nrouter.patch('/parts/:id', ...guard, async (req, res, next) => {\n  try {\n    const out = await inTransaction((c) => details.updatePart(c, req.params.id, req.body || {}));\n    await logAdminAction(req, 'part_updated', 'part', req.params.id, { ...out.changes, productsRenamed: out.productsRenamed });\n    res.json({ ...out.dto, productsRenamed: out.productsRenamed, productsAffectedBySize: out.productsAffectedBySize });\n  } catch (err) { editError(res, err, next); }\n});\nrouter.post('/parts/review', ...guard, async (req, res, next) => {\n  try {",
"new": "\nrouter.patch('/categories/:id', ...guard, require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {\n    const out = await inTransaction((c) => details.updateCategory(c, req.params.id, req.body || {}));\n    await logAdminAction(req, 'category_updated', 'category', req.params.id, out.changes);\n    res.json(out.dto);\n  } catch (err) { editError(res, err, next); }\n});\nrouter.patch('/parts/:id', ...guard, require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {\n    const out = await inTransaction((c) => details.updatePart(c, req.params.id, req.body || {}));\n    await logAdminAction(req, 'part_updated', 'part', req.params.id, { ...out.changes, productsRenamed: out.productsRenamed });\n    res.json({ ...out.dto, productsRenamed: out.productsRenamed, productsAffectedBySize: out.productsAffectedBySize });\n  } catch (err) { editError(res, err, next); }\n});\nrouter.post('/parts/review', ...guard, require('../auth/middleware').requireFunction(['categories', 'edit']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
}
]
},
{
"path": "services/api/src/modules/productPhotos/routes.js",
"edits": [
{
"old": "});\nrouter.put('/admin/rules', ...admin, async (req, res, next) => {\n  try {",
"new": "});\nrouter.put('/admin/rules', ...admin, require('../auth/middleware').requireFunction(['allProducts', 'requirements']) /* patch-team-functions-2 */, async (req, res, next) => {\n  try {"
},
{
"old": "\nrouter.post('/admin/check/:id', ...admin, async (req, res, next) => {\n  const action = (req.body || {}).action;",
"new": "\nrouter.post('/admin/check/:id', ...admin, require('../auth/middleware').requireFunction(['allProducts', 'photoCheck']) /* patch-team-functions-2 */, async (req, res, next) => {\n  const action = (req.body || {}).action;"
}
]
},
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "    }\n  };\n\n  const handleSave = async () => {\n    setIsSaving(true);\n    setErrorMessage(null);",
"new": "    }\n  };\n\n  // patch-team-functions-2: what the page would send, and what it would have sent when it opened (to send only the changes)\n  const basePayload = () =>({\n      category, part, oemNumber: oemNumber || null,      // position: not edited any more (kept as it is)\n      stockQuantity: stockQuantity === \"\" ? undefined : Number(stockQuantity),\n      lowStockThreshold: lowStockThreshold === \"\" ? undefined : Number(lowStockThreshold),\n      weightKg: weightKg === \"\" ? null : Number(weightKg),\n      lengthCm: lengthCm === \"\" ? null : Number(lengthCm),\n      widthCm: widthCm === \"\" ? null : Number(widthCm),\n      heightCm: heightCm === \"\" ? null : Number(heightCm),\n      images,\n      videoUrl: videoUrl || \"\",      // patch-admin-product-video: \"\" = no video\n      videoMuted,      // patch-buyer-video-muted\n      fitment: fitment.map((f) => ({ generationId: f.generationId, year: f.year, engineId: f.engineId, transmissionId: f.transmissionId, versionIds: f.versionIds || [] })),      // [] = every version\n    });\n  const firstPayload = useRef(null);\n  useEffect(() => { if (loadState === \"ready\" && product && firstPayload.current === null) firstPayload.current = basePayload(); });\n  const handleSave = async () => {\n    setIsSaving(true);\n    setErrorMessage(null);"
},
{
"old": "      // matching the backend's own already-established convention.\n      const payload = {\n        category, part, oemNumber: oemNumber || null,      // position: not edited any more (kept as it is)\n        stockQuantity: stockQuantity === \"\" ? undefined : Number(stockQuantity),\n        lowStockThreshold: lowStockThreshold === \"\" ? undefined : Number(lowStockThreshold),\n        weightKg: weightKg === \"\" ? null : Number(weightKg),\n        lengthCm: lengthCm === \"\" ? null : Number(lengthCm),\n        widthCm: widthCm === \"\" ? null : Number(widthCm),\n        heightCm: heightCm === \"\" ? null : Number(heightCm),\n        images,\n        videoUrl: videoUrl || \"\",      // patch-admin-product-video: \"\" = no video\n        videoMuted,      // patch-buyer-video-muted\n        fitment: fitment.map((f) => ({ generationId: f.generationId, year: f.year, engineId: f.engineId, transmissionId: f.transmissionId, versionIds: f.versionIds || [] })),      // [] = every version\n      };\n      if (nameEn !== (product.name || \"\")) payload.nameEn = nameEn;\n      if (nameAr !== (product.nameAr || \"\")) payload.nameAr = nameAr;\n      if (descriptionEn !== (product.description || \"\")) payload.descriptionEn = descriptionEn;\n      if (descriptionAr !== (product.descriptionAr || \"\")) payload.descriptionAr = descriptionAr;\n      await updateAdminProduct(getStoredToken(), productId, payload);\n      setSaveSuccess(true);",
"new": "      // matching the backend's own already-established convention.\n      const payload = basePayload();\n      // patch-team-functions-2: only what changed is sent, so a member who may change only photos (or only stock) can save her part\n      const first = firstPayload.current;\n      if (first) for (const k of Object.keys(payload)) if (JSON.stringify(payload[k]) === JSON.stringify(first[k])) delete payload[k];\n      if (nameEn !== (product.name || \"\")) payload.nameEn = nameEn;\n      if (nameAr !== (product.nameAr || \"\")) payload.nameAr = nameAr;\n      if (descriptionEn !== (product.description || \"\")) payload.descriptionEn = descriptionEn;\n      if (descriptionAr !== (product.descriptionAr || \"\")) payload.descriptionAr = descriptionAr;\n      await updateAdminProduct(getStoredToken(), productId, payload);\n      firstPayload.current = basePayload();      // patch-team-functions-2: the saved state is the new starting point\n      setSaveSuccess(true);"
}
]
},
{
"path": "apps/admin-dashboard/src/adminAccess.js",
"edits": [
{
"old": "  hubs: [[\"assign\", \"Assign a hub to an order\"]],\n};",
"new": "  hubs: [[\"assign\", \"Assign a hub to an order\"]],\n  // patch-team-functions-2: group 2\n  allProducts: [[\"edit\", \"Edit name, description, category, fit and size\"], [\"stock\", \"Change stock and the low-stock alert\"], [\"photos\", \"Replace / add / reorder photos and video\"],\n    [\"photoCheck\", \"Check a product photo again\"], [\"hide\", \"Send a product back to review (hide it)\"], [\"words\", \"Category words (name → category)\"], [\"discounts\", \"Discount rules\"],\n    [\"delete\", \"Delete products\", 1], [\"requirements\", \"Change product requirements and photo rules\", 1]],\n  moderation: [[\"approve\", \"Approve / reject a product\"], [\"bulk\", \"Approve or reject many at once\"], [\"text\", \"Correct the text before approving\"]],\n  categories: [[\"add\", \"Add categories and parts\"], [\"edit\", \"Edit names and details\"], [\"photos\", \"Change category and part photos\"], [\"order\", \"Change the order\"],\n    [\"import\", \"Import from Excel, bulk photos, undo an import\"], [\"delete\", \"Delete a category or part\", 1]],\n  vehicleData: [[\"add\", \"Add brands, models, years, versions, engines\"], [\"edit\", \"Edit names and details\"], [\"photos\", \"Change car photos\"], [\"order\", \"Change the order\"],\n    [\"import\", \"Import from Excel\"], [\"vin\", \"VIN codes and model patterns\"], [\"delete\", \"Delete a brand, model, year or version\", 1]],\n};"
},
{
"old": "  [/\\/catalog\\/categories\\/[^/]+\\/commission$/, [[\"payouts\", \"commission\"]]],\n];\nfunction forbiddenFunction(url, method) {\n  if (!guard.user || isOwnerLike(guard.user)) return false;\n  const path = String(url).split(\"?\")[0].replace(guard.apiBase, \"\");\n  for (const [re, pairs, only] of FUNCTION_URLS) {\n    if (only && only !== method) continue;\n    if (re.test(path)) return !pairs.some(([page, fn]) => canDo(guard.user, page, fn));\n  }",
"new": "  [/\\/catalog\\/categories\\/[^/]+\\/commission$/, [[\"payouts\", \"commission\"]]],\n  // patch-team-functions-2: group 2 (the first match counts, so the narrow ones come first)\n  [/\\/catalog\\/admin\\/products\\/(delete-check|delete)$/, [[\"allProducts\", \"delete\"]]],\n  [/\\/catalog\\/admin\\/products\\/send-to-review$/, [[\"allProducts\", \"hide\"]]],\n  [/\\/catalog\\/admin\\/products\\/[^/]+$/, \"PRODUCT_FIELDS\", \"PATCH\"],\n  [/\\/catalog\\/admin\\/product-requirements$/, [[\"allProducts\", \"requirements\"]]],\n  [/\\/product-photos\\/admin\\/rules$/, [[\"allProducts\", \"requirements\"]]],\n  [/\\/product-photos\\/admin\\/check\\//, [[\"allProducts\", \"photoCheck\"]]],\n  [/\\/catalog\\/admin\\/discount-rules/, [[\"allProducts\", \"discounts\"]]],\n  [/\\/admin\\/discount-hold\\/rules$/, [[\"allProducts\", \"discounts\"]]],\n  [/\\/supplier\\/admin\\/category-words/, [[\"allProducts\", \"words\"]]],\n  [/\\/catalog\\/products\\/[^/]+\\/moderation-text$/, [[\"moderation\", \"text\"]]],\n  [/\\/catalog\\/products\\/bulk-moderate$/, [[\"moderation\", \"bulk\"]]],\n  [/\\/catalog\\/products\\/[^/]+\\/moderate$/, [[\"moderation\", \"approve\"]]],\n  [/\\/catalog\\/admin\\/(categories|parts)\\/[^/]+$/, [[\"categories\", \"edit\"]], \"PATCH\"],\n  [/\\/catalog\\/admin\\/parts\\/review$/, [[\"categories\", \"edit\"]]],\n  [/\\/catalog\\/admin\\/(import|cleanup|photos)\\//, [[\"categories\", \"import\"]]],\n  [/\\/catalog\\/admin\\/turkish-names/, [[\"categories\", \"edit\"]]],\n  [/\\/catalog\\/categories\\/[^/]+\\/parts\\/[^/]+\\/fix-spelling$/, [[\"categories\", \"edit\"]]],\n  [/\\/catalog\\/(categories|parts)\\/[^/]+\\/photo$/, [[\"categories\", \"photos\"]]],\n  [/\\/catalog\\/(categories|parts)\\/[^/]+\\/move$/, [[\"categories\", \"order\"]]],\n  [/\\/catalog\\/(categories|parts)\\/[^/]+$/, [[\"categories\", \"delete\"]], \"DELETE\"],\n  [/\\/catalog\\/(categories|parts)\\/[^/]+$/, [[\"categories\", \"edit\"]], \"PATCH\"],\n  [/\\/catalog\\/categories(\\/[^/]+\\/parts)?$/, [[\"categories\", \"add\"]], \"POST\"],\n  [/\\/fitment\\/import\\//, [[\"vehicleData\", \"import\"]]],\n  [/\\/fitment\\/vin-/, [[\"vehicleData\", \"vin\"]]],\n  [/\\/fitment\\/(brands|models|generations|engines|transmissions|versions)\\/[^/]+\\/photo$/, [[\"vehicleData\", \"photos\"]]],\n  [/\\/fitment\\/(brands|models|generations|engines|transmissions|versions)\\/[^/]+\\/move$/, [[\"vehicleData\", \"order\"]]],\n  [/\\/fitment\\/(brands|models|generations|engines|transmissions|versions)\\/[^/]+$/, [[\"vehicleData\", \"delete\"]], \"DELETE\"],\n  [/\\/fitment\\/(brands|models|generations|engines|transmissions|versions)\\/[^/]+$/, [[\"vehicleData\", \"edit\"]], \"PATCH\"],\n  [/\\/fitment\\/(brands|brands\\/[^/]+\\/models|models\\/[^/]+\\/generations|generations\\/[^/]+\\/(engines|transmissions|versions))$/, [[\"vehicleData\", \"add\"]], \"POST\"],\n];\n// patch-team-functions-2: what each field of an admin product edit needs (the same as the server)\nconst PRODUCT_FIELDS = { stockQuantity: \"stock\", lowStockThreshold: \"stock\", images: \"photos\", videoUrl: \"photos\", videoMuted: \"photos\" };\nfunction forbiddenFunction(url, method, bodyText) {\n  if (!guard.user || isOwnerLike(guard.user)) return false;\n  const path = String(url).split(\"?\")[0].replace(guard.apiBase, \"\");\n  for (const [re, pairs, only] of FUNCTION_URLS) {\n    if (only && only !== method) continue;\n    if (!re.test(path)) continue;\n    if (pairs === \"PRODUCT_FIELDS\") {      // patch-team-functions-2: every field sent needs its own function\n      let body = {};\n      try { body = typeof bodyText === \"string\" ? JSON.parse(bodyText) : {}; } catch { body = {}; }\n      const needed = [...new Set(Object.keys(body || {}).map((k) => PRODUCT_FIELDS[k] || \"edit\"))];\n      return needed.some((fn) => !canDo(guard.user, \"allProducts\", fn));\n    }\n    return !pairs.some(([page, fn]) => canDo(guard.user, page, fn));\n  }"
},
{
"old": "function install() {\n  if (guard.installed || typeof window === \"undefined\" || typeof window.fetch !== \"function\") return;\n  guard.installed = true;\n  const original = window.fetch.bind(window);\n  window.fetch = (input, init = {}) => {\n    const url = typeof input === \"string\" ? input : (input && input.url) || \"\";\n    const method = String((init && init.method) || (input && input.method) || \"GET\").toUpperCase();\n    const api = !guard.apiBase || url.startsWith(guard.apiBase);\n    if (api && !READ.includes(method) && !guard.preview && forbiddenFunction(url, method)) {      // patch-team-functions\n      const error = refuse(\"function\");",
"new": "function install() {\n  if (typeof window === \"undefined\" || typeof window.fetch !== \"function\" || window.fetch.__leapGuard) return;      // patch-team-functions-2: again if fetch was replaced\n  const xhrDone = guard.installed;\n  guard.installed = true;\n  const original = window.fetch.bind(window);\n  window.fetch = (input, init = {}) => {\n    const url = typeof input === \"string\" ? input : (input && input.url) || \"\";\n    const method = String((init && init.method) || (input && input.method) || \"GET\").toUpperCase();\n    const api = !guard.apiBase || url.startsWith(guard.apiBase);\n    if (api && !READ.includes(method) && !guard.preview && forbiddenFunction(url, method, init && init.body)) {      // patch-team-functions\n      const error = refuse(\"function\");"
},
{
"old": "  };\n  if (window.XMLHttpRequest) {\n    const open = window.XMLHttpRequest.prototype.open;",
"new": "  };\n  window.fetch.__leapGuard = true;\n  if (window.XMLHttpRequest && !xhrDone) {\n    const open = window.XMLHttpRequest.prototype.open;"
},
{
"old": "      if (api && guard.preview) { try { this.setRequestHeader(\"X-Leap-Preview\", \"1\"); } catch { /* not open */ } }\n      const fnBlocked = api && !READ.includes(this.__leapMethod) && !guard.preview && forbiddenFunction(this.__leapUrl, this.__leapMethod);      // patch-team-functions\n      if (fnBlocked || (api && (guard.preview || guard.viewOnly) && !READ.includes(this.__leapMethod))) {",
"new": "      if (api && guard.preview) { try { this.setRequestHeader(\"X-Leap-Preview\", \"1\"); } catch { /* not open */ } }\n      const fnBlocked = api && !READ.includes(this.__leapMethod) && !guard.preview && forbiddenFunction(this.__leapUrl, this.__leapMethod, args[0]);      // patch-team-functions\n      if (fnBlocked || (api && (guard.preview || guard.viewOnly) && !READ.includes(this.__leapMethod))) {"
}
]
},
{
"path": "apps/admin-dashboard/src/adminAccess.test.js",
"edits": [
{
"old": "// patch-team-functions: who may use which function, and the portal stops a forbidden one before it reaches the server\nimport { describe, it, expect, vi } from 'vitest';",
"new": "// patch-team-functions: who may use which function (patch-team-functions-2: + products, moderation, categories, vehicle data), and the portal stops a forbidden one before it reaches the server\nimport { describe, it, expect, vi } from 'vitest';"
},
{
"old": "  });\n});",
"new": "  });\n  it('a photo-only member may save photos, not names or stock; a forbidden delete is stopped (group 2)', async () => {\n    const sara = { id: 'u2', isOwner: false, allowedPages: ['allProducts'], access: { role: 'Photo editor', levels: { allProducts: 'edit' }, functions: { 'allProducts.photos': true } } };\n    const real = vi.fn(async () => new Response('{}', { status: 200 }));\n    window.fetch = real;\n    setAccessGuard({ apiBase: 'https://api.test', user: sara, preview: false, viewOnly: false });\n    const ok = await window.fetch('https://api.test/catalog/admin/products/9', { method: 'PATCH', body: JSON.stringify({ images: ['/uploads/a.jpg'], videoMuted: true }) });\n    expect(ok.status).toBe(200);\n    const name = await window.fetch('https://api.test/catalog/admin/products/9', { method: 'PATCH', body: JSON.stringify({ images: [], nameEn: 'New name' }) });\n    expect(name.status).toBe(403);\n    const stock = await window.fetch('https://api.test/catalog/admin/products/9', { method: 'PATCH', body: JSON.stringify({ stockQuantity: 3 }) });\n    expect(stock.status).toBe(403);\n    const del = await window.fetch('https://api.test/catalog/admin/products/delete', { method: 'POST', body: '{}' });\n    expect(del.status).toBe(403);\n    const cat = await window.fetch('https://api.test/catalog/categories/7', { method: 'DELETE' });\n    expect(cat.status).toBe(403);\n    const car = await window.fetch('https://api.test/fitment/brands/3/photo', { method: 'PATCH' });\n    expect(car.status).toBe(403);\n    expect(real).toHaveBeenCalledTimes(1);\n  });\n});"
}
]
},
{
"path": "apps/admin-dashboard/src/TeamAccess.jsx",
"edits": [
{
"old": "// patch-team-access: Settings -> Team.\n// patch-team-functions: the matrix: one column per member, one row per page, its tabs and its functions; compare and change everyone in one table.\n//   Page / tab: Hidden · View · Use. Function: a tick (allowed) or not (forbidden); ⚠ = sensitive (money, cancelling, rules).",
"new": "// patch-team-access: Settings -> Team.\n// patch-team-functions: the matrix (patch-team-functions-2: + Products, Moderation, Categories, Vehicle Data): one column per member, one row per page, its tabs and its functions; compare and change everyone in one table.\n//   Page / tab: Hidden · View · Use. Function: a tick (allowed) or not (forbidden); ⚠ = sensitive (money, cancelling, rules)."
},
{
"old": "  Operations: [\"orders.assign\", \"orders.refusal\", \"orders.inspection\", \"orders.shipTogether\", \"orders.address\", \"returns.approve\", \"returns.msg\", \"returns.askAgain\", \"returns.limits\", \"hubs.assign\"],\n};",
"new": "  Operations: [\"orders.assign\", \"orders.refusal\", \"orders.inspection\", \"orders.shipTogether\", \"orders.address\", \"returns.approve\", \"returns.msg\", \"returns.askAgain\", \"returns.limits\", \"hubs.assign\"],\n  // patch-team-functions-2\n  \"Photo editor\": [\"allProducts.photos\", \"categories.photos\"],\n  \"Catalogue editor\": [\"allProducts.edit\", \"allProducts.stock\", \"allProducts.photos\", \"allProducts.photoCheck\", \"allProducts.hide\", \"allProducts.words\",\n    \"moderation.approve\", \"moderation.bulk\", \"moderation.text\", \"categories.add\", \"categories.edit\", \"categories.photos\", \"categories.order\", \"categories.import\",\n    \"vehicleData.add\", \"vehicleData.edit\", \"vehicleData.photos\", \"vehicleData.order\", \"vehicleData.import\", \"vehicleData.vin\"],\n};"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
