#!/usr/bin/env node
/* patch-live-catalog: a change to a product (a new photo, price, stock, name, the cars it fits) shows on the website at once, on the home page
 * and on the product page, instead of up to a minute later.
 *   Server: migration 212 (a number that goes up on every such change, by database triggers, no lock) and GET /catalog-version.
 *   Website: its server reads that number (at most once a second) and puts it in the address of what it asks the shop about products,
 *   so a new number means fresh data. When the shop gives no number, it works as before (one-minute freshness).
 *   node scripts/patch-live-catalog.js            dry run
 *   node scripts/patch-live-catalog.js --write    applies it
 */
const DONE = 'Then build the website, push and deploy (the deploy runs migration 212).';
const M = "patch-live-catalog";
const FILES = [
{
"path": "services/api/src/index.js",
"edits": [
{
"old": "app.use('/supplier', supplierRoutes);\napp.use('/product-photos', require('./modules/productPhotos/routes'));      // patch-product-photos: grey backgrounds for every product photo (admin rules, photos to check, supplier's photos to improve)\napp.use('/support', supportRoutes);",
"new": "app.use('/supplier', supplierRoutes);\napp.use('/product-photos', require('./modules/productPhotos/routes'));\napp.use('/catalog-version', require('./modules/catalogVersion/routes'));      // patch-live-catalog: the website asks for fresh products as soon as one changes      // patch-product-photos: grey backgrounds for every product photo (admin rules, photos to check, supplier's photos to improve)\napp.use('/support', supportRoutes);"
}
]
},
{
"path": "services/api/src/modules/catalogVersion/routes.js",
"create": "// patch-live-catalog: GET /catalog-version -> { v }. Goes up whenever something a buyer sees about a product changes (migration 212).\n// The website's server reads it before it reads products: a new number means fresh data at once (no minute-long wait after a photo change).\nconst express = require('express');\nconst db = require('../../../db/pool');\n\nconst router = express.Router();\nrouter.get('/', async (req, res) => {\n  try {\n    const { rows: [r] } = await db.query('SELECT last_value::text AS v, is_called FROM catalog_version_seq');\n    res.set('Cache-Control', 'no-store');\n    res.json({ v: r ? `${r.v}${r.is_called ? '' : '-0'}` : null });\n  } catch {\n    res.set('Cache-Control', 'no-store');\n    res.json({ v: null });      // before the migration ran: the website keeps its usual one-minute freshness\n  }\n});\nmodule.exports = router;\n"
},
{
"path": "services/api/db/migrations/212_catalog_version.sql",
"create": "-- patch-live-catalog: a number that goes up whenever something a buyer sees about a product changes (product, photos, attributes, cars it fits).\n-- The website reads it (GET /catalog-version) and asks for fresh data as soon as it changes, instead of waiting up to a minute.\n-- A sequence: no lock, nothing waits for it; it may also go up for a change that was undone, which only means one extra fresh read.\nCREATE SEQUENCE IF NOT EXISTS catalog_version_seq;\n\nCREATE OR REPLACE FUNCTION bump_catalog_version() RETURNS trigger AS $$\nBEGIN\n  PERFORM nextval('catalog_version_seq');\n  RETURN NULL;\nEND $$ LANGUAGE plpgsql;\n\nDROP TRIGGER IF EXISTS catalog_version_products_ins_del ON products;\nCREATE TRIGGER catalog_version_products_ins_del AFTER INSERT OR DELETE ON products FOR EACH ROW EXECUTE FUNCTION bump_catalog_version();\n-- updates that change nothing a buyer sees (the shop's own check times, the price-drop memory) do not count\nDROP TRIGGER IF EXISTS catalog_version_products_upd ON products;\nCREATE TRIGGER catalog_version_products_upd AFTER UPDATE ON products FOR EACH ROW\n  WHEN ((to_jsonb(OLD) - ARRAY['auto_checked_at', 'last_known_buyer_price_usd', 'spot_check_due', 'updated_at']) IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['auto_checked_at', 'last_known_buyer_price_usd', 'spot_check_due', 'updated_at']))\n  EXECUTE FUNCTION bump_catalog_version();\n\nDO $$\nDECLARE t TEXT;\nBEGIN\n  FOREACH t IN ARRAY ARRAY['product_images', 'product_attributes', 'product_fitment', 'product_fitment_entries'] LOOP\n    IF to_regclass(t) IS NOT NULL THEN\n      EXECUTE format('DROP TRIGGER IF EXISTS catalog_version_%s ON %I', t, t);\n      EXECUTE format('CREATE TRIGGER catalog_version_%s AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION bump_catalog_version()', t, t);\n    END IF;\n  END LOOP;\nEND $$;\n"
},
{
"path": "apps/web-storefront/lib/api.ts",
"edits": [
{
"old": "\nasync function apiGet<T>(path: string): Promise<T | null> {\n  try {\n    const res = await netFetch(`${API_BASE_URL}${await withCountry(path)}`, {\n      next: { revalidate: REVALIDATE_SECONDS },",
"new": "\n// patch-live-catalog: the shop's \"catalog version\" goes up whenever something a buyer sees about a product changes (a photo, a price, stock, a name,\n// the cars it fits). The website's server reads it (at most once a second, a tiny local request) and puts it in the address of what it asks\n// the shop about products: a new number is a new address, so the page shows the change at once instead of up to a minute later.\n// In the browser, or when the shop does not answer, nothing is added and the usual one-minute freshness applies.\nlet versionMemo: { at: number; value: Promise<string | null> } | null = null;\nexport async function catalogVersion(): Promise<string | null> {\n  if (typeof window !== \"undefined\") return null;\n  const now = Date.now();\n  if (versionMemo && now - versionMemo.at < 1000) return versionMemo.value;\n  const value = fetch(`${API_BASE_URL}/catalog-version`, { cache: \"no-store\", signal: AbortSignal.timeout(1500) })\n    .then((r) => (r.ok ? r.json() : null))\n    .then((d: { v?: unknown } | null) => (d && (typeof d.v === \"string\" || typeof d.v === \"number\") ? String(d.v) : null))\n    .catch(() => null);\n  versionMemo = { at: now, value };\n  return value;\n}\nasync function versioned(path: string): Promise<string> {\n  if (!/^\\/(catalog|fitment)\\//.test(path)) return path;\n  const v = await catalogVersion();\n  return v ? `${path}${path.includes(\"?\") ? \"&\" : \"?\"}v=${encodeURIComponent(v)}` : path;\n}\n\nasync function apiGet<T>(path: string): Promise<T | null> {\n  try {\n    const res = await netFetch(`${API_BASE_URL}${await withCountry(await versioned(path))}`, {\n      next: { revalidate: REVALIDATE_SECONDS },"
},
{
"old": "  query.set(\"limit\", String(params.limit || 24));\n  const country = await serverCountry();      // patch-price-country",
"new": "  query.set(\"limit\", String(params.limit || 24));\n  const version = await catalogVersion();      // patch-live-catalog\n  if (version) query.set(\"v\", version);\n  const country = await serverCountry();      // patch-price-country"
}
]
},
{
"path": "apps/web-storefront/lib/liveCatalog.test.ts",
"create": "// @vitest-environment node\n// patch-live-catalog: the website's server puts the shop's catalog version in the address of product requests, so a change shows at once\nimport { describe, it, expect, vi, afterEach } from \"vitest\";\n\nafterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.useRealTimers(); });\nfunction stub(version: string | null) {\n  const urls: string[] = [];\n  vi.stubGlobal(\"fetch\", vi.fn(async (url: string) => {\n    urls.push(String(url));\n    if (String(url).endsWith(\"/catalog-version\")) return version === null ? { ok: false, status: 500, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ v: version }) };\n    return { ok: true, status: 200, headers: new Headers({ \"X-Total-Count\": \"0\" }), json: async () => (String(url).includes(\"/catalog/products?\") ? [] : { id: \"p1\" }) };\n  }));\n  return urls;\n}\n\ndescribe(\"live catalog\", () => {\n  it(\"adds the version to product lists and product pages, asking for it at most once a second\", async () => {\n    const urls = stub(\"42\");\n    const api = await import(\"./api\");\n    await api.fetchProductsPaginated({ sort: \"newest\", page: 1, limit: 8 });\n    await api.fetchProductById(\"p1\");\n    const asked = urls.filter((u) => u.endsWith(\"/catalog-version\"));\n    expect(asked).toHaveLength(1);\n    expect(urls.find((u) => u.includes(\"/catalog/products?\"))).toMatch(/[?&]v=42(&|$)/);\n    expect(urls.find((u) => /\\/catalog\\/products\\/p1/.test(u))).toMatch(/[?&]v=42(&|$)/);\n  });\n  it(\"a new number is a new address\", async () => {\n    let v = \"1\"; const urls: string[] = [];\n    vi.stubGlobal(\"fetch\", vi.fn(async (url: string) => { urls.push(String(url)); return String(url).endsWith(\"/catalog-version\") ? { ok: true, json: async () => ({ v }) } : { ok: true, headers: new Headers(), json: async () => ({ id: \"p1\" }) }; }));\n    vi.useFakeTimers({ toFake: [\"Date\"] });\n    const api = await import(\"./api\");\n    await api.fetchProductById(\"p1\");\n    v = \"2\"; vi.setSystemTime(Date.now() + 1500);\n    await api.fetchProductById(\"p1\");\n    const pages = urls.filter((u) => /\\/catalog\\/products\\/p1/.test(u));\n    expect(pages[0]).toMatch(/v=1/); expect(pages[1]).toMatch(/v=2/);\n  });\n  it(\"when the shop gives no version, nothing is added (the usual one-minute freshness)\", async () => {\n    const urls = stub(null);\n    const api = await import(\"./api\");\n    await api.fetchProductById(\"p1\");\n    expect(urls.find((u) => /\\/catalog\\/products\\/p1/.test(u))).not.toMatch(/v=/);\n  });\n});\n"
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
