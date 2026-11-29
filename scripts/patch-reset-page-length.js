#!/usr/bin/env node
/**
 * The password reset page (English / Arabic, opened from the reset email) says the right length: "at least 12 characters" for admin,
 * supplier and hub accounts, "at least 8" for buyers, and checks the same before saving. The success message no longer says "in the
 * Leap app" (staff sign in on the portals). Run after patch-supplier-forgot-password.
 *   node scripts/patch-reset-page-length.js            dry run
 *   node scripts/patch-reset-page-length.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/auth/resetPage.js", "what": "the reset page says 12 characters for staff accounts, 8 for buyers", "done": "patch-reset-page-length", "pairs": [["  .hint { color: #666; font-size: 12.5px; margin-top: 4px; }\n", "  .hint { color: #666; font-size: 12.5px; margin-top: 4px; }\n  label b.n { font-weight: inherit; }      /* patch-reset-page-length: the number of characters, 8 or 12 */\n", false], ["    <label for=\"pw\">New password (at least 8 characters)<span>كلمة المرور الجديدة (8 أحرف على الأقل)</span></label>", "    <label for=\"pw\">New password (at least <b class=\"n\">8</b> characters)<span>كلمة المرور الجديدة (<b class=\"n\">8</b> أحرف على الأقل)</span></label>", false], ["function show(kind, en, ar) { msg.className = 'msg ' + kind; msg.textContent = en + '  ·  ' + ar; }\n", "function show(kind, en, ar) { msg.className = 'msg ' + kind; msg.textContent = en + '  ·  ' + ar; }\n// patch-reset-page-length: staff accounts (admin, supplier, hub) need 12 characters, buyers 8: the page asks the server which one this link is for\nlet MIN = 8;\nfetch('/auth/reset-password/info?token=' + encodeURIComponent(TOKEN)).then((r) => r.json()).then((d) => {\n  if (d && d.minLength) { MIN = d.minLength; document.querySelectorAll('b.n').forEach((x) => { x.textContent = String(MIN); }); }\n}).catch(() => {});\n", false], ["  if (pw.length < 8) return show('bad', 'The password must be at least 8 characters.', 'يجب ألا تقل كلمة المرور عن 8 أحرف.');", "  if (pw.length < MIN) return show('bad', 'The password must be at least ' + MIN + ' characters.', 'يجب ألا تقل كلمة المرور عن ' + MIN + ' أحرف.');", false], ["      show('ok', 'Your password has been changed. You can now sign in with it in the Leap app.', 'تم تغيير كلمة المرور. يمكنك الآن تسجيل الدخول بها في تطبيق Leap.');", "      show('ok', 'Your password has been changed. You can now sign in with it.', 'تم تغيير كلمة المرور. يمكنك الآن تسجيل الدخول بها.');", false]]}, {"file": "services/api/src/modules/auth/routes.js", "what": "GET /auth/reset-password/info (8 or 12 characters for this link)", "done": "patch-reset-page-length", "pairs": [["// PATCH /me/email { newEmail, currentPassword } — real, confirmed gap", "// GET /auth/reset-password/info?token=... -- patch-reset-page-length: how long the new password must be for the account this link is for\n// (12 for admin, supplier and hub accounts, 8 for buyers), so the reset page says the right number. Says nothing else about the account.\nrouter.get('/reset-password/info', async (req, res, next) => {\n  try {\n    const token = typeof req.query.token === 'string' ? req.query.token : '';\n    let minLength = 8;\n    if (/^[a-f0-9]{64}$/.test(token)) {\n      const { rows } = await db.query(\n        'SELECT u.role FROM password_reset_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = $1 AND t.used_at IS NULL AND t.expires_at > now()',\n        [resetCodeFingerprint(token)]\n      );\n      if (rows.length > 0 && mfaRoles().includes(rows[0].role)) minLength = 12;\n    }\n    res.json({ minLength });\n  } catch (err) {\n    next(err);\n  }\n});\n\n// PATCH /me/email { newEmail, currentPassword } — real, confirmed gap", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-reset-page-length`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
