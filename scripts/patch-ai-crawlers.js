#!/usr/bin/env node
/* patch-ai-crawlers (website + API): protection step 4. robots.txt tells the crawlers that collect pages for AI models (GPTBot, CCBot, ClaudeBot,
 *   Google-Extended, Applebot-Extended, Bytespider, PerplexityBot, meta-externalagent) not to read the shop, on the website and on the API's address
 *   (where the photos are). Google Search, Bing and Google Images read everything as before. Push and deploy.
 *   node scripts/patch-ai-crawlers.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-ai-crawlers";
const FILES = [
{
"path": "services/api/src/index.js",
"edits": [
{
"old": "// Limits on repeated tries: sign-in, sign-up, password reset, codes, guest claim and lookup, promo codes, quotation shares, orders.\napp.use(require('./middleware/rateLimit').publicLimits);",
"new": "// Limits on repeated tries: sign-in, sign-up, password reset, codes, guest claim and lookup, promo codes, quotation shares, orders.\n// patch-ai-crawlers (protection step 4): the API's own robots.txt (the photos are served from this address). Crawlers that collect pages to train\n// AI models may read nothing here; every other crawler (Google, Bing, Google Images) as before. Same list as the website's app/robots.ts.\nconst AI_CRAWLERS = ['GPTBot', 'CCBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'Bytespider', 'PerplexityBot', 'meta-externalagent'];\napp.get('/robots.txt', (req, res) => {\n  res.set('Cache-Control', 'public, max-age=3600');\n  res.type('text/plain').send(`${AI_CRAWLERS.map((b) => `User-agent: ${b}`).join('\\n')}\\nDisallow: /\\n\\nUser-agent: *\\nAllow: /\\n`);\n});\napp.use(require('./middleware/rateLimit').publicLimits);"
}
]
},
{
"path": "apps/web-storefront/app/robots.ts",
"edits": [
{
"old": "// compares this list with the real folders, so a new private page cannot be forgotten.\nexport default function robots(): MetadataRoute.Robots {\n  if (indexingOff()) return { rules: { userAgent: \"*\", disallow: \"/\" } };      // patch-seo-launch: a test address\n  return {\n    // each private page is blocked in BOTH languages (/cart and /ar/cart)\n    rules: { userAgent: \"*\", allow: \"/\", disallow: [...PRIVATE_PATHS, ...PRIVATE_PATHS.map((p) => localizePath(\"ar\", p)), \"/api/\"] },          // /api/ is the door the lists load their next page through: not for crawlers\n    sitemap: `${siteUrl()}/sitemap.xml`,",
"new": "// compares this list with the real folders, so a new private page cannot be forgotten.\n// patch-ai-crawlers (protection step 4): crawlers that collect pages to train AI models (or to answer from them) may not read the shop at all.\n// Google Search, Bing and the other search engines read it as before (\"*\" below). Google-Extended and Applebot-Extended are not separate crawlers:\n// they are the names Google and Apple read to know whether a site may be used for AI training; search is not affected. The API's own robots.txt\n// (services/api/src/index.js) names the same crawlers. A crawler that ignores robots.txt is stopped by Copy protection's limits instead.\nexport const AI_CRAWLERS = [\"GPTBot\", \"CCBot\", \"ClaudeBot\", \"Google-Extended\", \"Applebot-Extended\", \"Bytespider\", \"PerplexityBot\", \"meta-externalagent\"];\n\nexport default function robots(): MetadataRoute.Robots {\n  if (indexingOff()) return { rules: { userAgent: \"*\", disallow: \"/\" } };      // patch-seo-launch: a test address\n  return {\n    rules: [\n      { userAgent: AI_CRAWLERS, disallow: \"/\" },      // patch-ai-crawlers\n      // each private page is blocked in BOTH languages (/cart and /ar/cart)\n      { userAgent: \"*\", allow: \"/\", disallow: [...PRIVATE_PATHS, ...PRIVATE_PATHS.map((p) => localizePath(\"ar\", p)), \"/api/\"] },          // /api/ is the door the lists load their next page through: not for crawlers\n    ],\n    sitemap: `${siteUrl()}/sitemap.xml`,"
}
]
},
{
"path": "apps/web-storefront/app/seo-routes.test.ts",
"edits": [
{
"old": "    const { PRIVATE_PATHS } = await import(\"@/lib/seo\");\n    const r = robots() as { rules: { userAgent: string; allow: string; disallow: string[] }; sitemap: string };\n    expect(r.rules).toEqual({ userAgent: \"*\", allow: \"/\", disallow: [...PRIVATE_PATHS, ...PRIVATE_PATHS.map((p) => `/ar${p}`), \"/api/\"] });          // /api/ is the lists' door for their next page: not for crawlers\n    expect(r.rules.disallow).toEqual(expect.arrayContaining([\"/cart\", \"/checkout\", \"/login\", \"/orders\", \"/support\", \"/ar/cart\", \"/ar/checkout\", \"/ar/login\", \"/ar/orders\", \"/ar/support\"]));       // both languages\n    expect(r.rules.disallow).not.toContain(\"/products\");\n    expect(r.rules.disallow).not.toContain(\"/search\");\n    expect(r.rules.disallow).not.toContain(\"/ar/search\");\n    expect(r.sitemap).toBe(\"https://shop.example.com/sitemap.xml\");\n  });",
"new": "    const { PRIVATE_PATHS } = await import(\"@/lib/seo\");\n    const all = robots() as { rules: { userAgent: string | string[]; allow?: string; disallow: string | string[] }[]; sitemap: string };\n    const r = { rules: all.rules[1] as { userAgent: string; allow: string; disallow: string[] }, sitemap: all.sitemap };\n    expect(r.rules).toEqual({ userAgent: \"*\", allow: \"/\", disallow: [...PRIVATE_PATHS, ...PRIVATE_PATHS.map((p) => `/ar${p}`), \"/api/\"] });          // /api/ is the lists' door for their next page: not for crawlers\n    expect(r.rules.disallow).toEqual(expect.arrayContaining([\"/cart\", \"/checkout\", \"/login\", \"/orders\", \"/support\", \"/ar/cart\", \"/ar/checkout\", \"/ar/login\", \"/ar/orders\", \"/ar/support\"]));       // both languages\n    expect(r.rules.disallow).not.toContain(\"/products\");\n    expect(r.rules.disallow).not.toContain(\"/search\");\n    expect(r.rules.disallow).not.toContain(\"/ar/search\");\n    expect(r.sitemap).toBe(\"https://shop.example.com/sitemap.xml\");\n  });\n  // patch-ai-crawlers\n  it(\"CRITICAL: AI-training crawlers may read nothing; the search engines are not named (they follow the \\\"*\\\" rules)\", async () => {\n    const { default: robots, AI_CRAWLERS } = await import(\"./robots\");\n    const r = robots() as { rules: { userAgent: string | string[]; disallow: string | string[] }[] };\n    expect(r.rules[0]).toEqual({ userAgent: AI_CRAWLERS, disallow: \"/\" });\n    for (const bot of [\"GPTBot\", \"CCBot\", \"ClaudeBot\", \"Google-Extended\", \"Applebot-Extended\", \"Bytespider\", \"PerplexityBot\", \"meta-externalagent\"]) expect(AI_CRAWLERS).toContain(bot);\n    for (const search of [\"Googlebot\", \"Bingbot\", \"*\"]) expect(AI_CRAWLERS).not.toContain(search);\n  });"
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
