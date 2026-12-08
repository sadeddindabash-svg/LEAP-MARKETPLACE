#!/usr/bin/env node
/**
 * Launch guards (Patch B of the launch check). Apply patch-system-load-safe first.
 *   - Uploads per account an hour (before: no limit): buyers 100 photos; suppliers, hub staff and admins 3,000 photos; 300 videos.
 *   - Waits that could hang: the website server waits at most 15 s for the API, the photo storage 5 s to connect / 120 s per transfer,
 *     the VIN look-up 8 s.
 *   - A sign-in in a web address (?token=) is accepted only to download a receipt (the app's receipt button), nowhere else.
 *   - scripts/server-check.sh: a read-only check of the live server (settings, PM2, memory, disk, migrations, Caddy, backups). It prints no
 *     secret: secret settings only show "set" or "missing".
 * No migration.
 *   node scripts/patch-launch-guards.js            dry run
 *   node scripts/patch-launch-guards.js --write    applies it
 */
const DATA = {"created": [{"file": "scripts/server-check.sh", "what": "read-only server check (prints no secret)", "text": "#!/usr/bin/env bash\n# patch-launch-guards: a READ-ONLY check of the live server. It changes nothing and prints no password, key or secret: for secret settings it only\n# says \"set\" or \"missing\". Run on the server:  bash /srv/leap/app/scripts/server-check.sh\nset -u\nsay() { printf '%s\\n' \"$*\"; }\nok() { printf '  OK    %s\\n' \"$*\"; }\nbad() { printf '  CHECK %s\\n' \"$*\"; }\n\nsay \"== Server\"\nsay \"  $(nproc) CPU, memory: $(free -h | awk '/Mem:/{print $2\" total, \"$7\" free\"}')\"\nfor d in / /srv /var; do [ -d \"$d\" ] && df -h \"$d\" | awk -v d=\"$d\" 'NR==2{u=$5+0; printf \"  %-5s disk %s used of %s (%s)%s\\n\", d, $3, $2, $5, (u>=85?\"  <- nearly full\":\"\")}'; done\ncommand -v node >/dev/null && say \"  Node $(node -v)\" || bad \"node not found\"\n\nsay \"== The running API (PM2)\"\nif command -v pm2 >/dev/null; then\n  pm2 jlist 2>/dev/null | node -e '\n    let s = \"\"; process.stdin.on(\"data\", (c) => (s += c)).on(\"end\", () => {\n      let list = []; try { list = JSON.parse(s.slice(s.indexOf(\"[\"))); } catch (_) { console.log(\"  CHECK could not read pm2\"); return; }\n      if (!list.length) { console.log(\"  CHECK no process in PM2\"); return; }\n      const api = list.filter((p) => /api/i.test(p.name) || /services\\/api/.test((p.pm2_env || {}).pm_cwd || \"\"));\n      for (const p of list) { const e = p.pm2_env || {}; console.log(`  ${p.name}: ${e.status}, mode ${e.exec_mode}, restarts ${e.restart_time}, memory ${Math.round(((p.monit || {}).memory || 0) / 1048576)} MB`); }\n      if (api.length > 1 || api.some((p) => (p.pm2_env || {}).exec_mode === \"cluster_mode\")) console.log(\"  CHECK the API runs as more than one process: scheduled jobs and limits run in each. Tell Claude.\");\n      const env = (api[0] || list[0]).pm2_env || {};\n      // the settings file the API is started with, when this user may read it (used only for settings PM2 does not show)\n      const file = {}; try { for (const line of require(\"fs\").readFileSync(\"/etc/leap/api.env\", \"utf8\").split(/\\r?\\n/)) { const m = line.match(/^\\s*(?:export\\s+)?([A-Z0-9_]+)=(.*)$/); if (m) file[m[1]] = m[2].trim().replace(/^([\"\\x27])(.*)\\1$/, \"$2\"); } } catch (_) {}\n      const v = (k) => (env[k] !== undefined ? String(env[k]) : (env.env && env.env[k] !== undefined ? String(env.env[k]) : file[k]));\n      const show = (k, good) => { const x = v(k); const g = good(x); console.log(`  ${g ? \"OK   \" : \"CHECK\"} ${k} = ${x === undefined ? \"(not set)\" : x}`); };\n      show(\"NODE_ENV\", (x) => x === \"production\");\n      show(\"TRUST_PROXY\", (x) => !!x && x !== \"false\");\n      show(\"CORS_ORIGINS\", (x) => !!x);\n      show(\"PAYMENTS_ONLINE\", (x) => x === undefined || x === \"off\" || x === \"false\");\n      for (const k of [\"ALLOW_TEST_MANUAL_DELIVERY\", \"ALLOW_TEST_SHORTCUTS\"]) { const x = v(k); console.log(`  ${x && x !== \"false\" && x !== \"off\" ? \"CHECK\" : \"OK   \"} ${k} ${x ? \"= \" + x + \"  <- must not be set on the live server\" : \"not set\"}`); }\n      for (const [k, badv] of [[\"RATE_LIMITS\", \"off\"], [\"REQUIRE_MFA_ROLES\", \"off\"]]) { const x = v(k); console.log(`  ${x === badv ? \"CHECK\" : \"OK   \"} ${k} ${x === undefined ? \"not set (default)\" : \"= \" + x}`); }\n      for (const k of [\"JWT_SECRET\", \"DATABASE_URL\", \"CREDENTIALS_ENCRYPTION_KEY\", \"S3_ACCESS_KEY_ID\", \"SMTP_HOST\"]) {\n        const x = v(k); const dev = x && /dev-only-insecure/.test(x);\n        console.log(`  ${!x || dev ? \"CHECK\" : \"OK   \"} ${k} ${!x ? \"missing\" : dev ? \"is the DEVELOPMENT value\" : \"set\"}`);\n      }\n    });'\nelse bad \"pm2 not found for this user\"; fi\n\nsay \"== API health\"\nH=\"$(curl -s -m 5 http://127.0.0.1:4000/health || true)\"\nif [ -n \"$H\" ]; then printf '%s' \"$H\" | node -e 'let s=\"\";process.stdin.on(\"data\",c=>s+=c).on(\"end\",()=>{try{const h=JSON.parse(s);const p=h.pendingMigrations||[];console.log(p.length?\"  CHECK migrations not run yet: \"+p.join(\", \"):\"  OK    database up to date\");}catch(_){console.log(\"  answer: \"+s.slice(0,120));}})'; else bad \"the API did not answer on port 4000\"; fi\n\nsay \"== Web server\"\nif command -v systemctl >/dev/null; then systemctl is-active --quiet caddy && ok \"Caddy running\" || bad \"Caddy is not running\"; fi\n\nsay \"== Backups\"\nif ls /var/backups/leap/leap-*.tar.gz.enc >/dev/null 2>&1; then\n  NEWEST=\"$(ls -1t /var/backups/leap/leap-*.tar.gz.enc | head -1)\"\n  AGE=$(( ( $(date +%s) - $(stat -c %Y \"$NEWEST\") ) / 3600 ))\n  [ \"$AGE\" -le 30 ] && ok \"newest backup $(basename \"$NEWEST\"), ${AGE} h old\" || bad \"newest backup is ${AGE} h old: the nightly backup may not be running\"\nelse say \"  (this user cannot see /var/backups/leap: run   sudo ls -lt /var/backups/leap | head -3   as root once)\"; fi\nsay \"== done (nothing was changed)\"\n"}], "replaced": [], "anchored": [{"file": "services/api/src/middleware/rateLimit.js", "what": "uploads: at most so many per account an hour", "done": "patch-launch-guards", "pairs": [["  ['POST', /^\\/supplier-signup\\/(verify|resend)\\/?$/, 200, 15 * MIN, 'email code from one address', 'ip'],\n];", "  ['POST', /^\\/supplier-signup\\/(verify|resend)\\/?$/, 200, 15 * MIN, 'email code from one address', 'ip'],\n  // patch-launch-guards: uploads, per account (any signed-in buyer could upload without end and fill the storage).\n  // Buyers (review and return photos): 100 an hour. Suppliers, hub staff and admins (mass product uploads): 3,000 an hour. Videos: 300.\n  // UPLOAD_PHOTOS_PER_HOUR_BUYER / UPLOAD_PHOTOS_PER_HOUR / UPLOAD_VIDEOS_PER_HOUR in .env change them.\n  ['POST', /^\\/uploads\\/product-image\\/?$/, (req) => (req._limitRole === 'buyer' || !req._limitRole ? Math.max(20, parseInt(process.env.UPLOAD_PHOTOS_PER_HOUR_BUYER, 10) || 100) : Math.max(100, parseInt(process.env.UPLOAD_PHOTOS_PER_HOUR, 10) || 3000)), 60 * MIN, 'photo uploads', 'account'],\n  ['POST', /^\\/uploads\\/product-video\\/?$/, Math.max(10, parseInt(process.env.UPLOAD_VIDEOS_PER_HOUR, 10) || 300), 60 * MIN, 'video uploads', 'account'],\n];", false]]}, {"file": "services/api/src/modules/auth/middleware.js", "what": "a sign-in in the web address only for the receipt download", "done": "patch-launch-guards", "pairs": [["  const effectiveToken = scheme === 'Bearer' && token ? token : req.query.token;", "  // patch-launch-guards: a sign-in in the web address (?token=) is accepted ONLY for downloading a receipt (the app opens it in the phone's browser,\n  // which cannot send a header). Anywhere else a link with a sign-in in it (copied, logged, shared) gives no access.\n  const receiptDownload = req.method === 'GET' && /\\/order\\/[^/]+\\/receipt\\/?$/.test(String(req.originalUrl || req.url || '').split('?')[0]);\n  const effectiveToken = scheme === 'Bearer' && token ? token : (receiptDownload ? req.query.token : undefined);", false]]}, {"file": "services/api/src/modules/fitment/routes.js", "what": "VIN look-up: at most 8 seconds", "done": "patch-launch-guards", "pairs": [["      const nhtsaRes = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/decodevin/${vin}?format=json`);", "      const nhtsaRes = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/decodevin/${vin}?format=json`, { signal: AbortSignal.timeout(8000) });      // patch-launch-guards: never hangs", false]]}, {"file": "services/api/src/modules/storage/client.js", "what": "photo storage: limited waits", "done": "patch-launch-guards", "pairs": [["  cachedClient = new S3Client({\n    endpoint: process.env.S3_ENDPOINT || undefined, // undefined = real AWS S3's own default endpoint resolution", "  // patch-launch-guards: a slow or unreachable storage service no longer keeps an upload waiting for ever: 5 s to connect, 120 s for the transfer\n  let requestHandler;\n  try {\n    const { NodeHttpHandler } = require('@smithy/node-http-handler');\n    requestHandler = new NodeHttpHandler({ connectionTimeout: 5000, requestTimeout: 120000 });\n  } catch (_) {\n    requestHandler = { connectionTimeout: 5000, requestTimeout: 120000 };\n  }\n  cachedClient = new S3Client({\n    requestHandler,\n    endpoint: process.env.S3_ENDPOINT || undefined, // undefined = real AWS S3's own default endpoint resolution", false]]}, {"file": "apps/web-storefront/lib/net.ts", "what": "the website server waits at most 15 seconds for the API", "done": "patch-launch-guards", "pairs": [["export async function netFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {\n  try {\n    return await fetch(input, init);", "export async function netFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {\n  try {\n    // patch-launch-guards: at most 15 s (unless the caller set its own signal): a slow API makes a page show \"try again\" instead of piling up\n    // waiting pages until the website itself stops answering\n    return await fetch(input, init && init.signal ? init : { ...(init || {}), signal: AbortSignal.timeout(15000) });", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-launch-guards`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy.");
