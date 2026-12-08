#!/usr/bin/env node
/**
 * Fixes from the live server's error log.
 *   - Products > Rules: the daily admin summary failed every time ("timestamp < interval"); it is sent again.
 *   - Exchange rates: the Saudi riyal (and the other currencies the European Central Bank list does not carry) come from the secondary
 *     source; asking Frankfurter for them failed every 30 minutes and they were never refreshed.
 *   - The 60-second query limit (patch-system-load-safe) is a connection setting, so pg no longer warns at start-up.
 * Apply patch-system-load-safe first. No migration.
 *   node scripts/patch-log-fixes.js            dry run
 *   node scripts/patch-log-fixes.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/productFlow/service.js", "what": "the daily admin summary: the time is a timestamp", "done": "patch-log-fixes", "pairs": [["\"UPDATE product_live_rules SET last_summary_at = $1 WHERE id = 1 AND (last_summary_at IS NULL OR last_summary_at < $1 - interval '20 hours') RETURNING id\"", "\"UPDATE product_live_rules SET last_summary_at = $1::timestamptz WHERE id = 1 AND (last_summary_at IS NULL OR last_summary_at < $1::timestamptz - interval '20 hours') RETURNING id\" /* patch-log-fixes: it failed every time (\"timestamp < interval\") */", false]]}, {"file": "services/api/src/modules/pricing/fxRateRefresh.js", "what": "only the currencies Frankfurter publishes go to Frankfurter", "done": "patch-log-fixes", "pairs": [["const FRANKFURTER_UNSUPPORTED = new Set(['BGN', 'ARS', 'CLP', 'DOP', 'JOD', 'KWD', 'PEN', 'PYG', 'UYU', 'VES']);", "const FRANKFURTER_UNSUPPORTED = new Set(['BGN', 'ARS', 'CLP', 'DOP', 'JOD', 'KWD', 'PEN', 'PYG', 'UYU', 'VES']);\n// patch-log-fixes: the currencies Frankfurter (the European Central Bank list) publishes. Any other shown currency (the Saudi riyal, the\n// dirham, the Omani, Bahraini and Qatari currencies...) comes from the secondary source, which carries every currency: asking Frankfurter\n// for the riyal failed every 30 minutes (404) and the riyal was never refreshed.\nconst FRANKFURTER_SUPPORTED = new Set(['AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'ZAR']);", false], ["  return [...(await shownOrOriginal())].filter((c) => c !== 'USD' && ORIGINAL_MARKET_CURRENCIES.has(c) && !FRANKFURTER_UNSUPPORTED.has(c));", "  return [...(await shownOrOriginal())].filter((c) => c !== 'USD' && ORIGINAL_MARKET_CURRENCIES.has(c) && !FRANKFURTER_UNSUPPORTED.has(c) && FRANKFURTER_SUPPORTED.has(c));      // patch-log-fixes", false], ["  return [...new Set([...SECONDARY_SOURCE_CURRENCIES, ...[...(await shownOrOriginal())].filter((c) => c !== 'USD' && !ORIGINAL_MARKET_CURRENCIES.has(c))])];", "  return [...new Set([...SECONDARY_SOURCE_CURRENCIES, ...[...(await shownOrOriginal())].filter((c) => c !== 'USD' && c !== 'BGN' && (!ORIGINAL_MARKET_CURRENCIES.has(c) || !FRANKFURTER_SUPPORTED.has(c)))])];      // patch-log-fixes: + the shown currencies Frankfurter does not publish (BGN follows the euro)", false]]}, {"file": "services/api/src/index.js", "what": "query time limit as a connection setting (no warning)", "done": "patch-log-fixes", "pairs": [["    pool.on('connect', (client) => { client.query(`SET statement_timeout = ${statementTimeout}`).catch(() => {}); });", "    pool.options.statement_timeout = statementTimeout;      // patch-log-fixes: sent when each connection opens (a query on 'connect' made pg warn)", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-log-fixes`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy.");
