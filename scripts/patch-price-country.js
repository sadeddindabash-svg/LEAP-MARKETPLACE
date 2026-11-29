#!/usr/bin/env node
/**
 * Storefront prices: the product cards showed a price for the wrong country (e.g. $1,277 on the card, $133 in the cart). The pages are built on the
 * server, whose requests to the API carried neither the buyer's sign-in nor their address, so the API priced them for the server's own country.
 *  - The storefront asks the API once a visit (and after signing in or out) which country the prices are for: the signed-in buyer's default
 *    address, else where the visitor is, else the fallback country. It keeps the answer in a cookie (leap_country) and rebuilds the page if it changed.
 *  - Pages built on the server send that country with their product requests (?country=JO); each country has its own cached pages.
 *  - The API takes that country only for showing prices (GET requests); an order is still priced from its delivery address. A request from the
 *    server itself is never given the server's own country (the fallback country instead).
 *   node scripts/patch-price-country.js            dry run
 *   node scripts/patch-price-country.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/deliveryEstimate/engine.js", "what": "the country from the storefront (?country=, GET only); never the server's own address", "done": "patch-price-country", "pairs": [["const { isoCodeForName } = require('../shared/countries');", "const { isoCodeForName, nameForIsoCode } = require('../shared/countries');\nconst os = require('os');", false], ["async function resolveDestinationIsoCode(req) {", "// patch-price-country: the server's own addresses (the storefront building a page on this server calls the API from here): never a visitor's country\nfunction isOwnServerAddress(ip) {\n  if (!ip) return false;\n  const clean = String(ip).replace(/^::ffff:/, '');\n  if (clean === '127.0.0.1' || clean === '::1') return true;\n  try { return Object.values(os.networkInterfaces()).flat().some((a) => a && a.address === clean); } catch { return false; }\n}\n\nasync function resolveDestinationIsoCode(req) {", false], ["  try {\n    const geo = geoip.lookup(req.ip);", "  // patch-price-country: the storefront builds its pages for the visitor's country (?country=JO, from the visitor's leap_country cookie). Only on a GET:\n  // it changes the prices SHOWN, never what an order costs (an order is placed with a POST and priced from its delivery address).\n  const asked = req.method === 'GET' && req.query && typeof req.query.country === 'string' ? req.query.country.toUpperCase() : '';\n  if (/^[A-Z]{2}$/.test(asked) && nameForIsoCode(asked)) return asked;\n  // a request from this server itself has no country of its own (it would be the server's: Finland): the fallback country instead\n  if (isOwnServerAddress(req.ip)) return (await getDeliverySettings()).fallbackCountryIso || FALLBACK_ISO_CODE;\n\n  try {\n    const geo = geoip.lookup(req.ip);", false]]}, {"file": "services/api/src/index.js", "what": "GET /where-am-i", "done": "patch-price-country", "pairs": [["app.use('/catalog', catalogRoutes);\n", "// patch-price-country: which country the prices are shown for (the signed-in buyer's default address, else where the visitor is, else the fallback).\n// The storefront asks once a visit and keeps the answer in its leap_country cookie, so the pages it builds show the same prices as the cart.\napp.get('/where-am-i', require('./modules/auth/middleware').optionalAuth, async (req, res, next) => {\n  try {\n    const { resolveDestinationIsoCode } = require('./modules/deliveryEstimate/engine');\n    res.json({ country: await resolveDestinationIsoCode({ ...req, method: 'POST', query: {}, user: req.user, ip: req.ip }) });\n  } catch (err) {\n    next(err);\n  }\n});\napp.use('/catalog', catalogRoutes);\n", false]]}, {"file": "apps/web-storefront/lib/api.ts", "what": "pages built on the server: prices for the visitor's country", "done": "patch-price-country", "pairs": [["async function apiGet<T>(path: string): Promise<T | null> {\n  try {\n    const res = await netFetch(`${API_BASE_URL}${path}`, {", "// patch-price-country: when the storefront's SERVER builds a page, the prices are worked out for the visitor's country (the leap_country cookie,\n// read by app/layout.tsx), as the cart does in the browser. In the browser nothing is added: the API sees the buyer itself.\nasync function serverCountry(): Promise<string | null> {\n  if (typeof window !== \"undefined\") return null;\n  const provider = (globalThis as unknown as { __leapServerCountry?: () => Promise<string | null> }).__leapServerCountry;\n  if (!provider) return null;\n  try { return await provider(); } catch { return null; }\n}\nasync function withCountry(path: string): Promise<string> {\n  const country = await serverCountry();\n  return country ? `${path}${path.includes(\"?\") ? \"&\" : \"?\"}country=${country}` : path;\n}\n\nasync function apiGet<T>(path: string): Promise<T | null> {\n  try {\n    const res = await netFetch(`${API_BASE_URL}${await withCountry(path)}`, {", false], ["  query.set(\"page\", String(params.page || 1));\n  query.set(\"limit\", String(params.limit || 24));\n  let res: Response;", "  query.set(\"page\", String(params.page || 1));\n  query.set(\"limit\", String(params.limit || 24));\n  const country = await serverCountry();      // patch-price-country\n  if (country) query.set(\"country\", country);\n  let res: Response;", false]]}, {"file": "apps/web-storefront/components/AuthProvider.tsx", "what": "keeps the leap_country cookie", "done": "patch-price-country", "pairs": [["import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from \"react\";", "import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from \"react\";\nimport { useRouter } from \"next/navigation\";", false], ["  const logout = useCallback(() => {\n    clearTokenCookie();\n    setUser(null);\n  }, []);\n", "  const logout = useCallback(() => {\n    clearTokenCookie();\n    setUser(null);\n  }, []);\n\n  // patch-price-country: the country the prices are shown for (the signed-in buyer's default address, else where the visitor is), kept in the\n  // leap_country cookie so the pages the server builds show the same prices as the cart. Asked once a visit and after signing in or out; when it\n  // changes, the page is built again with it.\n  const router = useRouter();\n  useEffect(() => {\n    if (isLoading) return;\n    const token = readTokenCookie();\n    let live = true;\n    netFetch(`${API_BASE_URL}/where-am-i`, token ? { headers: { Authorization: `Bearer ${token}` } } : {})\n      .then((res) => (res.ok ? res.json() : null))\n      .then((data) => {\n        const country = data && typeof data.country === \"string\" && /^[A-Z]{2}$/.test(data.country) ? data.country : null;\n        if (!live || !country) return;\n        const had = document.cookie.match(/(?:^|; )leap_country=([A-Z]{2})/);\n        if (had && had[1] === country) return;\n        document.cookie = `leap_country=${country}${cookieFlags()}; max-age=${60 * 60 * 24 * 30}`;\n        router.refresh();\n      })\n      .catch(() => {});\n    return () => { live = false; };\n  }, [isLoading, user?.id, router]);\n", false]]}, {"file": "apps/web-storefront/app/layout.tsx", "what": "reads the leap_country cookie for the server", "done": "patch-price-country", "pairs": [["import \"./globals.css\";\n", "import \"./globals.css\";\nimport { cookies } from \"next/headers\";\n\n// patch-price-country: the visitor's country (the leap_country cookie, set by AuthProvider) for the prices on the pages this server builds\n// (lib/api.ts adds it to the product requests). Kept on globalThis so every page's copy of lib/api.ts finds it.\n(globalThis as unknown as { __leapServerCountry?: () => Promise<string | null> }).__leapServerCountry = async () => {\n  try {\n    const value = (await cookies()).get(\"leap_country\")?.value;\n    return value && /^[A-Z]{2}$/.test(value) ? value : null;\n  } catch {\n    return null;      // outside a visitor's request (building the site): no country\n  }\n};\n", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-price-country`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\web-storefront, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
