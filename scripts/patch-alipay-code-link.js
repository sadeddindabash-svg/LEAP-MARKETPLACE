#!/usr/bin/env node
/**
 * Bug fix: the supplier's Alipay payment code (收款码) showed as a broken picture (Finance > Payout account, the admin's supplier page,
 * Payouts > China transfers). The picture was kept safely in the private folder, but its name was saved without "private:", so no
 * signed link was made and the portal pointed at "https://api…com<file>.webp".
 *  - Saved as "private:<file>" from now on.
 *  - A bare file name that IS in the private folder gets a signed link too (fixes what was saved, the history and China batches).
 *  - Migration 180 puts the "private:" mark back on the saved payment codes.
 * API only (no portal build). The supplier does not need to upload again.
 *   node scripts/patch-alipay-code-link.js            dry run
 *   node scripts/patch-alipay-code-link.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/db/migrations/180_alipay_code_private.sql", "what": "migration 180: saved payment codes marked private again", "text": "-- 180 (patch-alipay-code-link): Alipay payment codes saved by their bare file name (a bug in patch-china-payouts) get their \"private:\" mark\n-- back. The files are in services/api/private-uploads already; only the saved value changes. Safe to run twice.\nUPDATE supplier_payout_methods\n   SET alipay_qr_url = 'private:' || alipay_qr_url\n WHERE alipay_qr_url ~ '^[A-Za-z0-9_-][A-Za-z0-9._-]*\\.[A-Za-z0-9]{2,5}$';\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/shared/privateFiles.js", "what": "a private file saved by its bare name gets a signed link", "done": "// patch-alipay-code-link", "pairs": [["function viewUrl(value) {\n  if (typeof value !== 'string') return value;\n  const m = /^private:([A-Za-z0-9._-]+)$/.exec(value);\n  if (!m) return value;\n", "function viewUrl(value) {\n  if (typeof value !== 'string') return value;\n  let m = /^private:([A-Za-z0-9._-]+)$/.exec(value);\n  // patch-alipay-code-link: a bare file name (an Alipay payment code saved without \"private:\") is a private file too, when it is one\n  // in the private folder: it gets a signed link like the others. Anything else stays as it is.\n  if (!m && /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/.test(value) && /\\.[A-Za-z0-9]{2,5}$/.test(value)) {\n    try { if (fs.statSync(path.join(PRIVATE_DIR, value)).isFile()) m = [value, value]; } catch { /* not a private file */ }\n  }\n  if (!m) return value;\n", false]]}, {"file": "services/api/src/modules/supplierChanges/bank.js", "what": "the Alipay payment code is saved as a private file", "done": "// patch-alipay-code-link", "pairs": [["const cols = (v) => [v.bankName, v.accountNumber, v.accountHolderName, v.accountType || null, v.branchName || null, v.bankCode || null, v.alipayAccount || null, v.alipayName || null, v.alipayQrUrl ? qrKey(v.alipayQrUrl) : null];\n", "// patch-alipay-code-link: the payment code is saved as \"private:<file>\" (qrKey only compares two values; saving its bare name broke the link)\nconst qrStore = (u) => {\n  if (!u) return null;\n  if (/^private:/.test(u)) return u;\n  const back = privateFiles.fromLink(u);\n  if (back) return back;\n  const k = privateFiles.key(u);\n  return k && /^\\/uploads\\/p\\//.test(String(privateFiles.viewUrl(k))) ? `private:${k}` : u;      // a file in the private folder\n};\nconst cols = (v) => [v.bankName, v.accountNumber, v.accountHolderName, v.accountType || null, v.branchName || null, v.bankCode || null, v.alipayAccount || null, v.alipayName || null, v.alipayQrUrl ? qrStore(v.alipayQrUrl) : null];\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-alipay-code-link`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual (deploy.sh runs migration 180 and restarts the API). No portal build needed.");
