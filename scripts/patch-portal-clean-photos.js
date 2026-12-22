#!/usr/bin/env node
/* patch-portal-clean-photos (API + admin, supplier and hub portals): the Leap mark only on the storefront and the app.
 *   Inside the portals product photos come without it: after sign-in each portal gets a 24-hour pass (GET /photo-mark/pass) and asks for
 *   every product photo with it. Admin and hub staff: all photos. A supplier: the photos of their OWN products only (another supplier's
 *   product photos stay marked). Clean photos are sent "private", so Cloudflare never keeps them. Buyers, the app, Google: as before.
 *   node scripts/patch-portal-clean-photos.js --write
 */
const DONE = 'Then commit, push and deploy (no migration).';
const M = "patch-portal-clean-photos";
const FILES = [
{
"path": "services/api/src/modules/uploads/mark.js",
"edits": [
{
"old": "//   - tiny photos (?w=120 / 240): never marked (the mark could not be read).\n// Clean (no mark): a signed-in admin or hub staff (Authorization), the admin's photo pages (a 24-hour pass ?k=, sent \"private\" so Cloudflare",
"new": "//   - tiny photos (?w=120 / 240): never marked (the mark could not be read).\n// patch-portal-clean-photos: the portals (admin, supplier, hub) show photos clean with a pass from GET /photo-mark/pass (a supplier: own products only).\n// Clean (no mark): a signed-in admin or hub staff (Authorization), the admin's photo pages (a 24-hour pass ?k=, sent \"private\" so Cloudflare"
},
{
"old": "}\nfunction codeOk(secret, rel, g) {\n  const want = feedCode(secret, rel); const got = String(g || '');\n  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got));\n}\n\n// ---- which files are product photos (refreshed every 2 minutes) ----\nlet productFiles = { at: 0, set: new Set(), loading: null };\nconst relOf = (url) => { const m = /\\/uploads(\\/[^?#]+)/.exec(String(url || '')); return m ? m[1] : null; };\nasync function isProductPhoto(rel) {\n  if (Date.now() - productFiles.at > 2 * 60 * 1000 && !productFiles.loading) {\n    productFiles.loading = db.query('SELECT DISTINCT url FROM product_images').then(({ rows }) => {\n      productFiles = { at: Date.now(), set: new Set(rows.map((r) => relOf(r.url)).filter(Boolean)), loading: null };\n    }).catch(() => { productFiles.loading = null; productFiles.at = Date.now() - 60 * 1000; });",
"new": "}\n// patch-portal-clean-photos: a supplier's pass (their portal): clean photos of their OWN products only, for 24 hours\nfunction makeSupplierPass(secret, supplierId, now = Date.now()) {\n  const exp = Math.floor(now / 1000) + 24 * 3600; const sid = Buffer.from(String(supplierId)).toString('base64url');\n  return `${exp}.${sid}.${sign(secret, `spass|${exp}|${supplierId}`).slice(0, 22)}`;\n}\nfunction supplierPassOk(secret, k, now = Date.now()) {      // -> the supplier id, or null\n  const m = /^(\\d{10})\\.([A-Za-z0-9_-]{1,80})\\.([A-Za-z0-9_-]{22})$/.exec(String(k || ''));\n  if (!m || Number(m[1]) * 1000 < now) return null;\n  let sid; try { sid = Buffer.from(m[2], 'base64url').toString(); } catch { return null; }\n  const want = sign(secret, `spass|${m[1]}|${sid}`).slice(0, 22);\n  return crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[3])) ? sid : null;\n}\nfunction codeOk(secret, rel, g) {\n  const want = feedCode(secret, rel); const got = String(g || '');\n  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got));\n}\n\n// ---- which files are product photos (refreshed every 2 minutes) ----\nlet productFiles = { at: 0, set: new Set(), owner: new Map(), loading: null };      // patch-portal-clean-photos: owner = the file's supplier\nconst relOf = (url) => { const m = /\\/uploads(\\/[^?#]+)/.exec(String(url || '')); return m ? m[1] : null; };\nasync function isProductPhoto(rel) {\n  if (Date.now() - productFiles.at > 2 * 60 * 1000 && !productFiles.loading) {\n    productFiles.loading = db.query('SELECT DISTINCT i.url, p.supplier_id FROM product_images i LEFT JOIN products p ON p.id = i.product_id').then(({ rows }) => {\n      const owner = new Map();\n      for (const r of rows) { const rel = relOf(r.url); if (rel && r.supplier_id && !owner.has(rel)) owner.set(rel, String(r.supplier_id)); }\n      productFiles = { at: Date.now(), set: new Set(rows.map((r) => relOf(r.url)).filter(Boolean)), owner, loading: null };\n    }).catch(() => { productFiles.loading = null; productFiles.at = Date.now() - 60 * 1000; });"
},
{
"old": "    if (req.query.k !== undefined && passOk(m.secret, req.query.k)) { privately(res); return next(); }      // the admin's photo pages: clean\n    if (m.style === 'off') return next();",
"new": "    if (req.query.k !== undefined && passOk(m.secret, req.query.k)) { privately(res); return next(); }      // the admin's photo pages: clean\n    if (req.query.k !== undefined) {      // patch-portal-clean-photos: a supplier's own product photos, in their portal: clean\n      const sid = supplierPassOk(m.secret, req.query.k);\n      if (sid) { await isProductPhoto(rel); const owner = productFiles.owner.get(rel); if (!owner || owner === sid) { privately(res); return next(); } }\n    }\n    if (m.style === 'off') return next();"
},
{
"old": "});\n// the website's feed asks for the clean links of its photos; only with the right key",
"new": "});\n// patch-portal-clean-photos: the pass for every portal (admin, hub staff: all photos; a supplier: their own products' photos)\nrouter.get('/pass', requireAuth, requireRole('admin', 'hub_staff', 'supplier'), async (req, res, next) => {\n  try {\n    const m = await getMark();\n    res.set('Cache-Control', 'no-store');\n    if (!m.secret) return res.json({ pass: null });\n    if (req.user.role === 'supplier') return res.json({ pass: req.user.supplierId ? makeSupplierPass(m.secret, req.user.supplierId) : null });\n    res.json({ pass: makePass(m.secret) });\n  } catch (e) { next(e); }\n});\n// the website's feed asks for the clean links of its photos; only with the right key"
},
{
"old": "\nconst _forTests = { reset() { cache = { at: 0, value: null }; productFiles = { at: 0, set: new Set(), loading: null }; OVERLAYS.clear(); } };\nmodule.exports = { marked, router, getMark, saveMark, newFeedKey, makePass, passOk, feedCode, codeOk, drawMarked, MarkError, _forTests };\n",
"new": "\nconst _forTests = { reset() { cache = { at: 0, value: null }; productFiles = { at: 0, set: new Set(), owner: new Map(), loading: null }; OVERLAYS.clear(); } };\nmodule.exports = { marked, router, getMark, saveMark, newFeedKey, makePass, passOk, makeSupplierPass, supplierPassOk, feedCode, codeOk, drawMarked, MarkError, _forTests };\n"
}
]
},
{
"path": "apps/admin-dashboard/src/PortalCleanPhotos.test.jsx",
"create": "// patch-portal-clean-photos: inside the portal, product photos are asked for with the pass (no Leap mark)\nimport { describe, it, expect, vi } from \"vitest\";\nimport { waitFor } from \"@testing-library/react\";\nimport { installPhotoProgress } from \"./photoProgress\";\n\ndescribe(\"Portal photos without the Leap mark\", () => {\n  it(\"asks for the pass once with the sign-in, then every API product photo with ?k=\", async () => {\n    const asked = [];\n    URL.createObjectURL = URL.createObjectURL || (() => \"blob:x\");\n    vi.stubGlobal(\"fetch\", vi.fn((u, o = {}) => {\n      asked.push([String(u), o.headers && o.headers.Authorization]);\n      if (String(u).endsWith(\"/photo-mark/pass\")) return Promise.resolve({ ok: true, json: async () => ({ pass: \"1999999999.abcdefghijklmnopqrstuv\" }) });\n      const body = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } });\n      return Promise.resolve({ ok: true, body, headers: new Headers({ \"content-type\": \"image/webp\", \"content-length\": \"3\" }) });\n    }));\n    installPhotoProgress({ getToken: () => \"tok123\" });\n    const base = new URL(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").origin;\n    for (const src of [`${base}/uploads/a.webp`, `${base}/uploads/b.webp?k=old.pass`, `${base}/uploads/p/logo.png`]) {\n      const img = document.createElement(\"img\"); img.src = src; document.body.appendChild(img);\n    }\n    await waitFor(() => expect(asked.filter((a) => a[0].includes(\"/uploads/\")).length).toBe(3));\n    const passCalls = asked.filter((a) => a[0].endsWith(\"/photo-mark/pass\"));\n    expect(passCalls.length).toBe(1);\n    expect(passCalls[0][1]).toBe(\"Bearer tok123\");\n    const photos = asked.filter((a) => a[0].includes(\"/uploads/\")).map((a) => a[0]);\n    expect(photos).toContain(`${base}/uploads/a.webp?k=1999999999.abcdefghijklmnopqrstuv`);\n    expect(photos).toContain(`${base}/uploads/b.webp?k=1999999999.abcdefghijklmnopqrstuv`);\n    expect(photos).toContain(`${base}/uploads/p/logo.png`);      // not a product photo: no pass\n  });\n});\n"
},
{
"path": "apps/admin-dashboard/src/main.jsx",
"edits": [
{
"old": "import { installPhotoProgress } from './photoProgress'      // patch-photo-progress\n\ninstallPhotoProgress()\n",
"new": "import { installPhotoProgress } from './photoProgress'      // patch-photo-progress\nimport { getStoredToken } from './auth'      // patch-portal-clean-photos\n\ninstallPhotoProgress({ getToken: getStoredToken })      // patch-portal-clean-photos: product photos without the Leap mark inside the portal\n"
}
]
},
{
"path": "apps/admin-dashboard/src/photoProgress.js",
"edits": [
{
"old": "    img.removeEventListener(\"load\", done); img.removeEventListener(\"error\", failed);\n    if (blobUrl && img.dataset.leapFrom === url) { img.dataset.leapPlainUrl = url; img.src = url; }\n    unpaint(img);\n  };\n  img.addEventListener(\"load\", done); img.addEventListener(\"error\", failed);\n  if (blobUrl) img.src = blobUrl;\n  else { img.dataset.leapPlainUrl = url; img.src = url; }\n}\n\nasync function download(url, job) {\n  let blobUrl = null;\n  try {\n    const res = await fetch(url, { mode: \"cors\", credentials: \"omit\" });\n    if (!res.ok || !res.body) throw new Error(\"not readable\");",
"new": "    img.removeEventListener(\"load\", done); img.removeEventListener(\"error\", failed);\n    if (blobUrl && img.dataset.leapFrom === url) { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }\n    unpaint(img);\n  };\n  img.addEventListener(\"load\", done); img.addEventListener(\"error\", failed);\n  if (blobUrl) img.src = blobUrl;\n  else { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }      // patch-portal-clean-photos: with the pass\n}\n\nasync function download(url, job) {\n  let blobUrl = null;\n  try {\n    await askPass();      // patch-portal-clean-photos\n    const res = await fetch(withPass(url), { mode: \"cors\", credentials: \"omit\" });\n    if (!res.ok || !res.body) throw new Error(\"not readable\");"
},
{
"old": "\nlet lazy = null;\nfunction handle(img, force = false) {\n  const first = wanted(img);\n  if (!first) return;\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small",
"new": "\n// patch-portal-clean-photos: the Leap mark is for the storefront and the app only. Inside the portals (admin, supplier, hub) product photos\n// come without it: a signed-in person gets a pass from the API (GET /photo-mark/pass, 24 hours; a supplier's pass is for their own products\n// only), and every product photo of the API's /uploads is asked for with it (?k=). Without a pass (signed out, or the API says no), as before.\nlet PASS = null; let passAt = 0; let passWait = null; let passToken = () => null;\nfunction askPass() {\n  const token = passToken();\n  if (!token || !API_ORIGIN) return Promise.resolve();\n  if (PASS && Date.now() - passAt < 12 * 3600 * 1000) return Promise.resolve();\n  if (!passWait) {\n    const stop = new Promise((r) => setTimeout(r, 4000));      // never hold the photos longer than this\n    passWait = Promise.race([stop, fetch(`${API_ORIGIN}/photo-mark/pass`, { headers: { Authorization: `Bearer ${token}` } })\n      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.pass) { PASS = d.pass; passAt = Date.now(); } }).catch(() => {})])\n      .finally(() => { passWait = null; });\n  }\n  return passWait;\n}\nfunction isOurPhoto(u) { return (u.origin === API_ORIGIN || /^api(-cn)?\\./i.test(u.hostname)) && /^\\/uploads\\/(?!p\\/)/.test(u.pathname); }\nfunction withoutPass(url) {\n  try { const u = new URL(url); if (!u.searchParams.has(\"k\")) return url; u.searchParams.delete(\"k\"); return u.href; } catch { return url; }\n}\nfunction withPass(url) {\n  if (!PASS) return url;\n  try { const u = new URL(url); if (!isOurPhoto(u) || u.searchParams.has(\"g\")) return url; u.searchParams.set(\"k\", PASS); return u.href; } catch { return url; }\n}\n\nlet lazy = null;\nfunction handle(img, force = false) {\n  const asked = wanted(img);\n  if (!asked) return;\n  const first = withoutPass(asked);      // patch-portal-clean-photos: a page that added the pass itself still gets the small copy\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small"
},
{
"old": "\nexport function installPhotoProgress() {\n  if (typeof window === \"undefined\" || window.__leapPhotoProgress) return;\n  window.__leapPhotoProgress = true;\n  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;",
"new": "\nexport function installPhotoProgress({ getToken } = {}) {      // patch-portal-clean-photos: getToken = the portal's sign-in, for the pass\n  if (typeof window === \"undefined\" || window.__leapPhotoProgress) return;\n  window.__leapPhotoProgress = true;\n  if (typeof getToken === \"function\") passToken = () => { try { return getToken(); } catch { return null; } };\n  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;"
}
]
},
{
"path": "apps/supplier-portal/src/main.jsx",
"edits": [
{
"old": "import { installPhotoProgress } from './photoProgress'      // patch-photo-progress\n\ninstallPhotoProgress()\n",
"new": "import { installPhotoProgress } from './photoProgress'      // patch-photo-progress\nimport { getStoredToken } from './auth'      // patch-portal-clean-photos\n\ninstallPhotoProgress({ getToken: getStoredToken })      // patch-portal-clean-photos: product photos without the Leap mark inside the portal\n"
}
]
},
{
"path": "apps/supplier-portal/src/photoProgress.js",
"edits": [
{
"old": "    img.removeEventListener(\"load\", done); img.removeEventListener(\"error\", failed);\n    if (blobUrl && img.dataset.leapFrom === url) { img.dataset.leapPlainUrl = url; img.src = url; }\n    unpaint(img);\n  };\n  img.addEventListener(\"load\", done); img.addEventListener(\"error\", failed);\n  if (blobUrl) img.src = blobUrl;\n  else { img.dataset.leapPlainUrl = url; img.src = url; }\n}\n\nasync function download(url, job) {\n  let blobUrl = null;\n  try {\n    const res = await fetch(url, { mode: \"cors\", credentials: \"omit\" });\n    if (!res.ok || !res.body) throw new Error(\"not readable\");",
"new": "    img.removeEventListener(\"load\", done); img.removeEventListener(\"error\", failed);\n    if (blobUrl && img.dataset.leapFrom === url) { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }\n    unpaint(img);\n  };\n  img.addEventListener(\"load\", done); img.addEventListener(\"error\", failed);\n  if (blobUrl) img.src = blobUrl;\n  else { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }      // patch-portal-clean-photos: with the pass\n}\n\nasync function download(url, job) {\n  let blobUrl = null;\n  try {\n    await askPass();      // patch-portal-clean-photos\n    const res = await fetch(withPass(url), { mode: \"cors\", credentials: \"omit\" });\n    if (!res.ok || !res.body) throw new Error(\"not readable\");"
},
{
"old": "\nlet lazy = null;\nfunction handle(img, force = false) {\n  const first = wanted(img);\n  if (!first) return;\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small",
"new": "\n// patch-portal-clean-photos: the Leap mark is for the storefront and the app only. Inside the portals (admin, supplier, hub) product photos\n// come without it: a signed-in person gets a pass from the API (GET /photo-mark/pass, 24 hours; a supplier's pass is for their own products\n// only), and every product photo of the API's /uploads is asked for with it (?k=). Without a pass (signed out, or the API says no), as before.\nlet PASS = null; let passAt = 0; let passWait = null; let passToken = () => null;\nfunction askPass() {\n  const token = passToken();\n  if (!token || !API_ORIGIN) return Promise.resolve();\n  if (PASS && Date.now() - passAt < 12 * 3600 * 1000) return Promise.resolve();\n  if (!passWait) {\n    const stop = new Promise((r) => setTimeout(r, 4000));      // never hold the photos longer than this\n    passWait = Promise.race([stop, fetch(`${API_ORIGIN}/photo-mark/pass`, { headers: { Authorization: `Bearer ${token}` } })\n      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.pass) { PASS = d.pass; passAt = Date.now(); } }).catch(() => {})])\n      .finally(() => { passWait = null; });\n  }\n  return passWait;\n}\nfunction isOurPhoto(u) { return (u.origin === API_ORIGIN || /^api(-cn)?\\./i.test(u.hostname)) && /^\\/uploads\\/(?!p\\/)/.test(u.pathname); }\nfunction withoutPass(url) {\n  try { const u = new URL(url); if (!u.searchParams.has(\"k\")) return url; u.searchParams.delete(\"k\"); return u.href; } catch { return url; }\n}\nfunction withPass(url) {\n  if (!PASS) return url;\n  try { const u = new URL(url); if (!isOurPhoto(u) || u.searchParams.has(\"g\")) return url; u.searchParams.set(\"k\", PASS); return u.href; } catch { return url; }\n}\n\nlet lazy = null;\nfunction handle(img, force = false) {\n  const asked = wanted(img);\n  if (!asked) return;\n  const first = withoutPass(asked);      // patch-portal-clean-photos: a page that added the pass itself still gets the small copy\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small"
},
{
"old": "\nexport function installPhotoProgress() {\n  if (typeof window === \"undefined\" || window.__leapPhotoProgress) return;\n  window.__leapPhotoProgress = true;\n  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;",
"new": "\nexport function installPhotoProgress({ getToken } = {}) {      // patch-portal-clean-photos: getToken = the portal's sign-in, for the pass\n  if (typeof window === \"undefined\" || window.__leapPhotoProgress) return;\n  window.__leapPhotoProgress = true;\n  if (typeof getToken === \"function\") passToken = () => { try { return getToken(); } catch { return null; } };\n  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;"
}
]
},
{
"path": "apps/hub-portal/src/main.jsx",
"edits": [
{
"old": "import { installPhotoProgress } from './photoProgress'      // patch-photo-progress\n\ninstallPhotoProgress()\n",
"new": "import { installPhotoProgress } from './photoProgress'      // patch-photo-progress\nimport { getStoredToken } from './auth'      // patch-portal-clean-photos\n\ninstallPhotoProgress({ getToken: getStoredToken })      // patch-portal-clean-photos: product photos without the Leap mark inside the portal\n"
}
]
},
{
"path": "apps/hub-portal/src/photoProgress.js",
"edits": [
{
"old": "    img.removeEventListener(\"load\", done); img.removeEventListener(\"error\", failed);\n    if (blobUrl && img.dataset.leapFrom === url) { img.dataset.leapPlainUrl = url; img.src = url; }\n    unpaint(img);\n  };\n  img.addEventListener(\"load\", done); img.addEventListener(\"error\", failed);\n  if (blobUrl) img.src = blobUrl;\n  else { img.dataset.leapPlainUrl = url; img.src = url; }\n}\n\nasync function download(url, job) {\n  let blobUrl = null;\n  try {\n    const res = await fetch(url, { mode: \"cors\", credentials: \"omit\" });\n    if (!res.ok || !res.body) throw new Error(\"not readable\");",
"new": "    img.removeEventListener(\"load\", done); img.removeEventListener(\"error\", failed);\n    if (blobUrl && img.dataset.leapFrom === url) { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }\n    unpaint(img);\n  };\n  img.addEventListener(\"load\", done); img.addEventListener(\"error\", failed);\n  if (blobUrl) img.src = blobUrl;\n  else { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }      // patch-portal-clean-photos: with the pass\n}\n\nasync function download(url, job) {\n  let blobUrl = null;\n  try {\n    await askPass();      // patch-portal-clean-photos\n    const res = await fetch(withPass(url), { mode: \"cors\", credentials: \"omit\" });\n    if (!res.ok || !res.body) throw new Error(\"not readable\");"
},
{
"old": "\nlet lazy = null;\nfunction handle(img, force = false) {\n  const first = wanted(img);\n  if (!first) return;\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small",
"new": "\n// patch-portal-clean-photos: the Leap mark is for the storefront and the app only. Inside the portals (admin, supplier, hub) product photos\n// come without it: a signed-in person gets a pass from the API (GET /photo-mark/pass, 24 hours; a supplier's pass is for their own products\n// only), and every product photo of the API's /uploads is asked for with it (?k=). Without a pass (signed out, or the API says no), as before.\nlet PASS = null; let passAt = 0; let passWait = null; let passToken = () => null;\nfunction askPass() {\n  const token = passToken();\n  if (!token || !API_ORIGIN) return Promise.resolve();\n  if (PASS && Date.now() - passAt < 12 * 3600 * 1000) return Promise.resolve();\n  if (!passWait) {\n    const stop = new Promise((r) => setTimeout(r, 4000));      // never hold the photos longer than this\n    passWait = Promise.race([stop, fetch(`${API_ORIGIN}/photo-mark/pass`, { headers: { Authorization: `Bearer ${token}` } })\n      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.pass) { PASS = d.pass; passAt = Date.now(); } }).catch(() => {})])\n      .finally(() => { passWait = null; });\n  }\n  return passWait;\n}\nfunction isOurPhoto(u) { return (u.origin === API_ORIGIN || /^api(-cn)?\\./i.test(u.hostname)) && /^\\/uploads\\/(?!p\\/)/.test(u.pathname); }\nfunction withoutPass(url) {\n  try { const u = new URL(url); if (!u.searchParams.has(\"k\")) return url; u.searchParams.delete(\"k\"); return u.href; } catch { return url; }\n}\nfunction withPass(url) {\n  if (!PASS) return url;\n  try { const u = new URL(url); if (!isOurPhoto(u) || u.searchParams.has(\"g\")) return url; u.searchParams.set(\"k\", PASS); return u.href; } catch { return url; }\n}\n\nlet lazy = null;\nfunction handle(img, force = false) {\n  const asked = wanted(img);\n  if (!asked) return;\n  const first = withoutPass(asked);      // patch-portal-clean-photos: a page that added the pass itself still gets the small copy\n  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small"
},
{
"old": "\nexport function installPhotoProgress() {\n  if (typeof window === \"undefined\" || window.__leapPhotoProgress) return;\n  window.__leapPhotoProgress = true;\n  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;",
"new": "\nexport function installPhotoProgress({ getToken } = {}) {      // patch-portal-clean-photos: getToken = the portal's sign-in, for the pass\n  if (typeof window === \"undefined\" || window.__leapPhotoProgress) return;\n  window.__leapPhotoProgress = true;\n  if (typeof getToken === \"function\") passToken = () => { try { return getToken(); } catch { return null; } };\n  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;"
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
