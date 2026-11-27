#!/usr/bin/env node
/**
 * Before going live (found while testing on your PC):
 *  - The storefront builds its pages on the server, so those requests all reach the API from the server's own address, for every buyer at
 *    once. They are no longer counted in the overall per-address limit (RATE_LIMIT_PER_MINUTE). Each buyer's browser and phone still are,
 *    and the sign-in / order / code limits still apply to everyone. Your PC (localhost) is the server's own address too.
 *  - The API refuses to start in production while a test-only setting is on: RATE_LIMITS=off, ALLOW_TEST_SHORTCUTS,
 *    ALLOW_TEST_MANUAL_DELIVERY, REQUIRE_MFA_ROLES=off.
 *  - deploy/api.env.example and deploy/README-DEPLOY.md: explained.
 *   node scripts/patch-rate-limit-server.js            dry run
 *   node scripts/patch-rate-limit-server.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/middleware/rateLimit.js", "what": "The overall per-address limit does not count the server's own requests (the storefront's pages ask the API from the server itself); (the check); (exported for the check script)", "done": "// patch-rate-limit-server: the storefront builds its pages ON the server, so all those requests reach the API from the server's own address,", "pairs": [["const ALL_PER_MINUTE = () => Math.max(60, parseInt(process.env.RATE_LIMIT_PER_MINUTE, 10) || 600);", "const ALL_PER_MINUTE = () => Math.max(60, parseInt(process.env.RATE_LIMIT_PER_MINUTE, 10) || 600);\n// patch-rate-limit-server: the storefront builds its pages ON the server, so all those requests reach the API from the server's own address,\n// for every buyer at once. They are not counted in the overall limit (each buyer's own browser and phone still are, and the sign-in, order,\n// code ... limits below still apply to everyone). \"Own address\" = this machine's network addresses (read once a minute) + RATE_LIMIT_EXEMPT_IPS.\nconst ownAddresses = { at: 0, set: new Set() };\nconst bare = (ip) => String(ip || '').replace(/^::ffff:/, '');\nfunction isOwnAddress(ip) {\n  const now = Date.now();\n  if (now - ownAddresses.at > MIN) {\n    const set = new Set(['127.0.0.1', '::1']);\n    try { for (const list of Object.values(require('os').networkInterfaces())) for (const a of list || []) set.add(bare(a.address)); } catch (_) { /* keep loopback */ }\n    for (const x of String(process.env.RATE_LIMIT_EXEMPT_IPS || '').split(',')) if (x.trim()) set.add(bare(x.trim()));\n    ownAddresses.at = now; ownAddresses.set = set;\n  }\n  return ownAddresses.set.has(bare(ip));\n}", false], ["  if (!p.startsWith('/uploads') && p !== '/health') {", "  if (!p.startsWith('/uploads') && p !== '/health' && !isOwnAddress(req.ip)) {", false], ["module.exports = { publicLimits, RULES };", "module.exports = { publicLimits, RULES, isOwnAddress };", false]]}, {"file": "services/api/src/config/env.js", "what": "Production start refused while a test-only setting is on (RATE_LIMITS=off, ALLOW_TEST_SHORTCUTS, ALLOW_TEST_MANUAL_DELIVERY)", "done": "  // patch-rate-limit-server: settings for your PC and the automated tests only. On the live server they would switch off protections.", "pairs": [["  if (env.credentialsEncryptionKey.length < 32) {\n    throw new Error('CREDENTIALS_ENCRYPTION_KEY is too short in production (at least 32 characters). Generate a random one (e.g. `openssl rand -hex 32`).');\n  }\n}", "  if (env.credentialsEncryptionKey.length < 32) {\n    throw new Error('CREDENTIALS_ENCRYPTION_KEY is too short in production (at least 32 characters). Generate a random one (e.g. `openssl rand -hex 32`).');\n  }\n  // patch-rate-limit-server: settings for your PC and the automated tests only. On the live server they would switch off protections.\n  const testOnly = [];\n  if (process.env.RATE_LIMITS === 'off') testOnly.push('RATE_LIMITS=off');\n  if (process.env.ALLOW_TEST_SHORTCUTS === 'true') testOnly.push('ALLOW_TEST_SHORTCUTS');\n  if (process.env.ALLOW_TEST_MANUAL_DELIVERY === 'true') testOnly.push('ALLOW_TEST_MANUAL_DELIVERY');\n  if (process.env.REQUIRE_MFA_ROLES === 'off') testOnly.push('REQUIRE_MFA_ROLES=off');\n  if (testOnly.length) {\n    throw new Error(`Test-only settings are on in production: ${testOnly.join(', ')}. Remove them from the server's settings (they switch off protections).`);\n  }\n}", false]]}, {"file": "deploy/api.env.example", "what": "RATE_LIMIT_EXEMPT_IPS explained; (the list of never-on-server settings)", "done": "# The server's own requests (the storefront's pages) are not counted in that limit: its addresses are found by itself.", "pairs": [["RATE_LIMIT_PER_MINUTE=600\n", "RATE_LIMIT_PER_MINUTE=600\n# The server's own requests (the storefront's pages) are not counted in that limit: its addresses are found by itself.\n# Only if the storefront ever runs on ANOTHER machine: put that machine's address here (comma between several).\nRATE_LIMIT_EXEMPT_IPS=\n", false], ["# ALLOW_TEST_MANUAL_DELIVERY, ALLOW_TEST_SHORTCUTS, RATE_LIMITS=off", "# ALLOW_TEST_MANUAL_DELIVERY, ALLOW_TEST_SHORTCUTS, RATE_LIMITS=off, REQUIRE_MFA_ROLES=off\n# (the API refuses to start in production while any of them is set)", false]]}, {"file": "deploy/README-DEPLOY.md", "what": "README: test-only settings", "done": "   Never copy `RATE_LIMITS=off` or any `ALLOW_TEST_...` line from your PC's `.env`: the API refuses to start with them.", "pairs": [["2. Fill in the database password, the two keys, and SMTP. **Leave `PAYMENTS_ONLINE=off`.**", "2. Fill in the database password, the two keys, and SMTP. **Leave `PAYMENTS_ONLINE=off`.**\n   Never copy `RATE_LIMITS=off` or any `ALLOW_TEST_...` line from your PC's `.env`: the API refuses to start with them.", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-rate-limit-server`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Restart the API (Ctrl+C, then npm run dev). You can remove RATE_LIMITS=off from services\\api\\.env now.");
