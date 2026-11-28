#!/usr/bin/env node
/**
 * Storefront pictures at the size they are shown. Before, every tile, banner and card loaded the whole uploaded picture ("unoptimized").
 *  - next.config.ts: Next.js resizes the API's public pictures (/uploads/...) to each place's size, as WebP, cached for a year.
 *  - components/SafeImage.tsx: such a picture is always resized; previews, svg and private signed links stay as they are.
 *  - deploy/ecosystem.config.js: the running storefront knows the API address (the picture settings read it).
 * On your PC (API on localhost) pictures are shown as before: Next.js does not resize from local addresses.
 *   node scripts/patch-image-sizes.js --write      then: cd apps\web-storefront ; npm run build   (must pass), commit, push, deploy
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/web-storefront/next.config.ts", "what": "Storefront: pictures from the API are resized to the size they are shown at, as WebP, and kept for a year", "done": "// patch-image-sizes: the shop's pictures (the API's /uploads/...) are resized by Next.js to the size each place shows them (a 96 px brand", "pairs": [["const nextConfig: NextConfig = {\n  poweredByHeader: false,\n", "// patch-image-sizes: the shop's pictures (the API's /uploads/...) are resized by Next.js to the size each place shows them (a 96 px brand\n// tile gets a ~5 KB WebP, not the whole photo) and kept for a year (an uploaded file never changes: new photo = new name).\n// On a PC with the API on localhost Next.js may not fetch from a local address, so there the pictures are shown as they are, as before.\nconst apiBase = (() => { try { return new URL(process.env.NEXT_PUBLIC_API_BASE_URL || \"http://localhost:4000\"); } catch { return new URL(\"http://localhost:4000\"); } })();\nconst localApi = /^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[?::1\\]?$)/.test(apiBase.hostname);\n\nconst nextConfig: NextConfig = {\n  poweredByHeader: false,\n  images: {\n    unoptimized: localApi,\n    remotePatterns: [{ protocol: apiBase.protocol === \"http:\" ? \"http\" : \"https\", hostname: apiBase.hostname, port: apiBase.port, pathname: \"/uploads/**\" }],\n    formats: [\"image/webp\"],\n    minimumCacheTTL: 31536000,\n  },\n", false]]}, {"file": "apps/web-storefront/components/SafeImage.tsx", "what": "Pictures: a public picture from the API is resized (the places that said 'unoptimized' get the small version)", "done": "  // patch-image-sizes: a public picture of the API (/uploads/<name>.jpg|png|webp) is always resized by Next.js (see next.config.ts), even where", "pairs": [["  // eslint-disable-next-line jsx-a11y/alt-text -- alt comes through props\n  return <Image {...props} onError={(event) => { setFailed(true); props.onError?.(event); }} />;", "  // patch-image-sizes: a public picture of the API (/uploads/<name>.jpg|png|webp) is always resized by Next.js (see next.config.ts), even where\n  // a caller asked for \"unoptimized\"; anything else (a preview of a photo being picked, an svg, a private signed link) stays as it is.\n  const src = typeof props.src === \"string\" ? props.src : \"\";\n  const resizable = process.env.NODE_ENV !== \"test\" && /^https?:\\/\\/[^/]+\\/uploads\\/(?!p\\/)[^?#]+\\.(jpe?g|png|webp|gif)$/i.test(src);\n  // eslint-disable-next-line jsx-a11y/alt-text -- alt comes through props\n  return <Image {...props} unoptimized={resizable ? false : props.unoptimized} onError={(event) => { setFailed(true); props.onError?.(event); }} />;", false]]}, {"file": "deploy/ecosystem.config.js", "what": "The storefront also knows the API address while running (its picture settings read it)", "done": "      env: { NODE_ENV: 'production', NEXT_PUBLIC_API_BASE_URL: 'https://api.leapautoparts.com' },      // patch-image-sizes: next.config.ts reads it at start too", "pairs": [["      env: { NODE_ENV: 'production' },\n      instances: 1,\n      max_memory_restart: '1200M',", "      env: { NODE_ENV: 'production', NEXT_PUBLIC_API_BASE_URL: 'https://api.leapautoparts.com' },      // patch-image-sizes: next.config.ts reads it at start too\n      instances: 1,\n      max_memory_restart: '1200M',", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-image-sizes`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Check: cd apps\\web-storefront ; npm run build  -- then commit, push and deploy.");
