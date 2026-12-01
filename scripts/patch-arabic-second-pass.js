#!/usr/bin/env node
/**
 * Storefront: Arabic pages really in Arabic (patch-arabic-second-pass). Storefront only. Run after patch-lang-switch-reload.
 *  On the server, Next sends the /ar rewrite through itself once more, and proxy.ts ran again on the plain address and set English. The rewrite now
 *  carries a marker (?__leap_lang=ar) that the second pass reads, so the page is told Arabic. Tests updated and added.
 *   node scripts/patch-arabic-second-pass.js            dry run
 *   node scripts/patch-arabic-second-pass.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/web-storefront/proxy.ts", "what": "Arabic survives Next's second pass", "done": "patch-arabic-second-pass", "pairs": [["export function proxy(request: NextRequest) {\n  const { lang, path } = splitLang(request.nextUrl.pathname);\n  const headers = new Headers(request.headers);\n  headers.set(LANG_HEADER, lang);\n  if (lang === \"ar\") {\n    const url = request.nextUrl.clone();\n    url.pathname = path;", "// patch-arabic-second-pass: on the server Next sends the rewritten request through ITSELF once more (as a plain http request to localhost), and this\n// proxy runs again on \"/search\": it used to set the language to English there, so every Arabic page came out English. The rewrite now carries a\n// marker in the address (?__leap_lang=ar) that the second pass reads. (A visitor who types the marker just gets the Arabic page: harmless, and the\n// address differs, so a cache can never mix the two languages.)\nexport const LANG_MARK = \"__leap_lang\";\nexport function proxy(request: NextRequest) {\n  const { lang: fromPath, path } = splitLang(request.nextUrl.pathname);\n  const lang = fromPath === \"ar\" || request.nextUrl.searchParams.get(LANG_MARK) === \"ar\" ? \"ar\" : \"en\";\n  const headers = new Headers(request.headers);\n  headers.set(LANG_HEADER, lang);\n  if (fromPath === \"ar\") {\n    const url = request.nextUrl.clone();\n    url.pathname = path;\n    url.searchParams.set(LANG_MARK, \"ar\");      // patch-arabic-second-pass", false]]}, {"file": "apps/web-storefront/proxy.test.ts", "what": "tests", "done": "patch-arabic-second-pass", "pairs": [["    expect(res.headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3001/search?category=brake\");\n    expect(langSentOn(res)).toBe(\"ar\");\n    expect(call(\"/ar\").headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3001/\");\n    expect(call(\"/ar/products/p1\").headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3001/products/p1\");", "    expect(res.headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3001/search?category=brake&__leap_lang=ar\");      // patch-arabic-second-pass: + the marker\n    expect(langSentOn(res)).toBe(\"ar\");\n    expect(call(\"/ar\").headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3001/?__leap_lang=ar\");\n    expect(call(\"/ar/products/p1\").headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3001/products/p1?__leap_lang=ar\");", false], ["    expect(res.headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3000/search?q=disc\");\n    expect(proxy(new NextRequest(\"https://localhost:3000/ar\")).headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3000/\");\n  });\n", "    expect(res.headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3000/search?q=disc&__leap_lang=ar\");\n    expect(proxy(new NextRequest(\"https://localhost:3000/ar\")).headers.get(\"x-middleware-rewrite\")).toBe(\"http://localhost:3000/?__leap_lang=ar\");\n  });\n\n  it(\"CRITICAL (patch-arabic-second-pass): the rewritten request coming through the proxy a second time stays Arabic, and is not rewritten again\", () => {\n    const res = call(\"/search?q=disc&__leap_lang=ar\");\n    expect(langSentOn(res)).toBe(\"ar\");\n    expect(res.headers.get(\"x-middleware-rewrite\")).toBeNull();\n    expect(langSentOn(call(\"/?__leap_lang=ar\"))).toBe(\"ar\");\n    expect(langSentOn(call(\"/?__leap_lang=fr\"))).toBe(\"en\");\n  });\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-arabic-second-pass`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Run the storefront tests, push and deploy (the deploy rebuilds the storefront).");
