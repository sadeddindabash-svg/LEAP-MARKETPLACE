#!/usr/bin/env node
/**
 * Fonts without Google, for China: the supplier, hub and admin portals and the website took their fonts from Google (fonts.googleapis.com),
 * which is blocked in China; there a page waited for them and sat blank or without text for many seconds. Now they come from your API:
 * the server fetches each font from Google once, keeps a copy on its disk (services/api/font-cache) and serves it from then on. Same fonts, same look.
 *   No database change. Build the admin, supplier, hub portals and the website after applying.
 *   node scripts/patch-fonts-self-hosted.js            dry run
 *   node scripts/patch-fonts-self-hosted.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/src/modules/fonts/routes.js", "what": "fonts kept on the server (fetched from Google once)", "text": "const express = require('express');\nconst fs = require('fs');\nconst path = require('path');\nconst crypto = require('crypto');\n\n/**\n * patch-fonts-self-hosted: the portals and the website take their fonts from here, not from Google. Google (fonts.googleapis.com / fonts.gstatic.com)\n * is blocked in China, where the suppliers and the hub staff work: a page waiting for a Google font there sat blank or without text for many seconds.\n * The server (where Google works) fetches each stylesheet and font file from Google the first time it is asked for, keeps a copy on its own disk,\n * and serves the copy from then on. The font addresses inside a stylesheet are rewritten to point here. Same fonts, same look.\n *   GET /fonts/css2?family=...&display=swap      the same question Google's css2 takes\n *   GET /fonts/file/<path>.woff2                 the font files those stylesheets name\n * Copies live in FONT_CACHE_DIR (default services/api/font-cache), kept for good: a font file's address never changes. Delete the folder to refresh.\n */\nconst router = express.Router();\nconst CACHE_DIR = process.env.FONT_CACHE_DIR || path.join(__dirname, '../../../font-cache');\nconst CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';      // Google answers woff2 with small per-script pieces\nconst YEAR = 'public, max-age=31536000, immutable';\nconst pending = new Map();\n\nfunction ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }\n\nasync function fetchWithTimeout(url, ms) {\n  const ctl = new AbortController();\n  const t = setTimeout(() => ctl.abort(), ms);\n  try { return await fetch(url, { headers: { 'User-Agent': CHROME, Accept: 'text/css,*/*;q=0.1' }, signal: ctl.signal }); }\n  finally { clearTimeout(t); }\n}\n\n/** Fetches once (several visitors at the same moment share one download), writes the copy, returns the bytes. */\nfunction once(key, work) {\n  if (!pending.has(key)) pending.set(key, work().finally(() => pending.delete(key)));\n  return pending.get(key);\n}\n\nfunction cors(res) {\n  res.set('Access-Control-Allow-Origin', '*');      // fonts are read by the portals' and the website's own addresses\n  res.set('Cross-Origin-Resource-Policy', 'cross-origin');\n}\n\nrouter.get('/css2', async (req, res) => {\n  try {\n    const raw = String(req.originalUrl.split('?')[1] || '');\n    if (!raw || raw.length > 800 || !/^[A-Za-z0-9+:;@,&=%._~-]+$/.test(raw) || !/(^|&)family=/.test(raw)) return res.status(400).type('text/plain').send('bad font request');\n    const file = path.join(CACHE_DIR, 'css', `${crypto.createHash('sha1').update(raw).digest('hex')}.css`);\n    let css;\n    if (fs.existsSync(file)) css = fs.readFileSync(file, 'utf8');\n    else {\n      css = await once(file, async () => {\n        const r = await fetchWithTimeout(`https://fonts.googleapis.com/css2?${raw}`, 15000);\n        if (!r.ok) throw Object.assign(new Error(`Google answered ${r.status}`), { status: r.status === 400 ? 400 : 502 });\n        const text = (await r.text()).replace(/https:\\/\\/fonts\\.gstatic\\.com\\/s\\//g, '/fonts/file/');\n        ensureDir(path.dirname(file));\n        fs.writeFileSync(`${file}.tmp`, text);\n        fs.renameSync(`${file}.tmp`, file);\n        return text;\n      });\n    }\n    cors(res);\n    res.set('Cache-Control', 'public, max-age=86400');      // a day: the stylesheet is small, the files it names are kept for a year\n    res.type('text/css').send(css);\n  } catch (err) {\n    console.error('[fonts] stylesheet failed:', err.message);\n    res.status(err.status || 502).type('text/css').send('/* font stylesheet unavailable */');\n  }\n});\n\nrouter.get(/^\\/file\\/(.+)$/, async (req, res) => {\n  try {\n    const rel = req.params[0];\n    if (!/^[A-Za-z0-9_\\-/.]+\\.(woff2|woff|ttf|otf)$/.test(rel) || rel.includes('..')) return res.status(404).end();\n    const file = path.join(CACHE_DIR, 'files', rel);\n    if (!fs.existsSync(file)) {\n      await once(file, async () => {\n        const r = await fetchWithTimeout(`https://fonts.gstatic.com/s/${rel}`, 20000);\n        if (!r.ok) throw Object.assign(new Error(`Google answered ${r.status}`), { status: r.status === 404 ? 404 : 502 });\n        const buf = Buffer.from(await r.arrayBuffer());\n        ensureDir(path.dirname(file));\n        fs.writeFileSync(`${file}.tmp`, buf);\n        fs.renameSync(`${file}.tmp`, file);\n      });\n    }\n    cors(res);\n    res.set('Cache-Control', YEAR);\n    const ext = path.extname(file).slice(1);\n    res.type(ext === 'woff2' ? 'font/woff2' : ext === 'woff' ? 'font/woff' : ext === 'otf' ? 'font/otf' : 'font/ttf');\n    res.sendFile(file);\n  } catch (err) {\n    console.error('[fonts] font file failed:', err.message);\n    res.status(err.status || 502).end();\n  }\n});\n\nmodule.exports = router;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/index.js", "what": "fonts served from the API (not Google)", "done": "// patch-fonts-self-hosted", "pairs": [["app.get('/health', async (req, res) => {", "app.use('/fonts', require('./modules/fonts/routes'));      // patch-fonts-self-hosted: the portals' and the website's fonts, kept on this server (Google is blocked in China)\n\napp.get('/health', async (req, res) => {", false]]}, {"file": "apps/admin-dashboard/src/theme.js", "what": "fonts from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["export const FONT_IMPORT = \"@import url('https://fonts.googleapis.com/css2?", "// patch-fonts-self-hosted: the fonts come from the API (it keeps a copy), not from Google, which is blocked in China\nconst FONT_BASE = `${(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").replace(/\\/+$/, \"\")}/fonts`;\nexport const FONT_IMPORT = \"@import url('\" + FONT_BASE + \"/css2?", false]]}, {"file": "apps/supplier-portal/src/theme.js", "what": "fonts from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["export const FONT_IMPORT = \"@import url('https://fonts.googleapis.com/css2?", "// patch-fonts-self-hosted: the fonts come from the API (it keeps a copy), not from Google, which is blocked in China\nconst FONT_BASE = `${(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").replace(/\\/+$/, \"\")}/fonts`;\nexport const FONT_IMPORT = \"@import url('\" + FONT_BASE + \"/css2?", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "the Arabic font from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["        link.href = \"https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic", "        // patch-fonts-self-hosted: from the API, not Google (blocked in China)\n        link.href = (import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").replace(/\\/+$/, \"\") + \"/fonts/css2?family=Noto+Sans+Arabic", false]]}, {"file": "apps/hub-portal/src/App.jsx", "what": "fonts from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["const HUB_CSS = `@import url('https://fonts.googleapis.com/css2?", "const HUB_FONT_BASE = `${(import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").replace(/\\/+$/, \"\")}/fonts`;      // patch-fonts-self-hosted: from the API, not Google (blocked in China)\nconst HUB_CSS = `@import url('${HUB_FONT_BASE}/css2?", false]]}, {"file": "apps/hub-portal/src/LoginPage.jsx", "what": "sign-in page fonts from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["import { login } from \"./auth\";", "import { login } from \"./auth\";\n// patch-fonts-self-hosted: the sign-in page's fonts come from the API, not Google (blocked in China)", false], ["      <style>{\"@import url('https://fonts.googleapis.com/css2?", "      <style>{\"@import url('\" + (import.meta.env.VITE_API_BASE_URL || \"http://localhost:4000\").replace(/\\/+$/, \"\") + \"/fonts/css2?", false]]}, {"file": "apps/web-storefront/lib/siteFonts.ts", "what": "website fonts from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["export const SITE_FONTS_HREF = \"https://fonts.googleapis.com/css2?", "// patch-fonts-self-hosted: the fonts come from the API (it keeps a copy), not from Google, which is blocked in China and held pages back there\nexport const FONT_BASE = `${(process.env.NEXT_PUBLIC_API_BASE_URL || \"http://localhost:4000\").replace(/\\/+$/, \"\")}/fonts`;\nexport const SITE_FONTS_HREF = FONT_BASE + \"/css2?", false]]}, {"file": "apps/web-storefront/lib/homeFontLinks.ts", "what": "home page fonts from the API, not Google", "done": "// patch-fonts-self-hosted", "pairs": [["import type { HomeFont } from \"./homeText\";", "import type { HomeFont } from \"./homeText\";\nimport { FONT_BASE } from \"./siteFonts\";      // patch-fonts-self-hosted", false], ["  return `https://fonts.googleapis.com/css2?${", "  return `${FONT_BASE}/css2?${", false]]}, {"file": "apps/web-storefront/app/layout.tsx", "what": "website: connect early to the API for the fonts", "done": "// patch-fonts-self-hosted", "pairs": [["import { SITE_FONTS_HREF, SITE_FONT_VARS } from \"@/lib/siteFonts\";", "import { FONT_BASE, SITE_FONTS_HREF, SITE_FONT_VARS } from \"@/lib/siteFonts\";      // patch-fonts-self-hosted", false], ["        <link rel=\"preconnect\" href=\"https://fonts.googleapis.com\" />\n        <link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossOrigin=\"anonymous\" />\n", "        <link rel=\"preconnect\" href={new URL(FONT_BASE).origin} crossOrigin=\"anonymous\" />\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-fonts-self-hosted`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the admin, supplier, hub portals and the website (npm run build in each), push and deploy (the API restarts).");
