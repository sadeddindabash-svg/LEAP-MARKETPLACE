#!/usr/bin/env node
/**
 * Settings > Email test works (patch-email-test-route). API only, no migration. Run after patch-email-theme.
 *  - The admin page called POST /platform-settings/test-email, which was never built ("No route for POST /platform-settings/test-email").
 *  - Now it sends one email, in the new LEAP design, to the signed-in admin's own address, and says where it went. If sending fails it says
 *    why (not set up, or the mail server's own reason, never a password). At most one every 30 seconds per admin.
 *   node scripts/patch-email-test-route.js            dry run
 *   node scripts/patch-email-test-route.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/platform-settings/routes.js", "what": "POST /platform-settings/test-email", "done": "patch-email-test-route", "pairs": [["\nmodule.exports = router;\n", "\n// patch-email-test-route: POST /platform-settings/test-email (Settings > Email test). The admin page already called it, but it was never built\n// (\"No route for POST /platform-settings/test-email\"). It sends one email, in the same design as every other email, to the signed-in admin's\n// own address and answers { recipientEmail }. A failure says what went wrong (the mail server's own words, never a password); once every\n// 30 seconds per admin, so it cannot be used to flood a mailbox.\nconst lastTestEmailAt = new Map();\nrouter.post('/test-email', requireAuth, requireRole('admin'), requireAnyPageAccess('settings'), async (req, res, next) => {\n  try {\n    const { isEmailConfigured, sendEmail } = require('../email/client');\n    const { shell, section, escapeHtml } = require('../email/templates');\n    if (!isEmailConfigured()) {\n      return res.status(503).json({ error: 'Email is not set up on the server: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM_EMAIL must all be in the API settings.' });\n    }\n    const userId = req.user?.sub;\n    const { rows } = await db.query('SELECT email, name FROM users WHERE id = $1', [userId]);\n    const to = rows[0]?.email;\n    if (!to) return res.status(400).json({ error: 'Your admin account has no email address.' });\n    const last = lastTestEmailAt.get(String(userId)) || 0;\n    if (Date.now() - last < 30 * 1000) return res.status(429).json({ error: 'A test email was just sent. Wait 30 seconds, then try again.' });\n    lastTestEmailAt.set(String(userId), Date.now());\n    const when = new Date().toISOString().replace('T', ' ').slice(0, 19);\n    const html = shell(section({\n      heading: 'Test email: sending works',\n      bodyHtml: `Hi${rows[0].name ? ` ${escapeHtml(rows[0].name)}` : ''},<br><br>This test email was sent from Leap's admin (Settings &rarr; Email test) at ${when} UTC.<br><br>`\n        + `If you can read it, the server can send email: buyers and suppliers receive their emails the same way.`,\n    }));\n    const text = `Test email: sending works\\n\\nThis test email was sent from Leap's admin (Settings > Email test) at ${when} UTC. If you can read it, the server can send email.`;\n    try {\n      await sendEmail({ to, subject: 'Leap test email', html, text });\n    } catch (err) {\n      lastTestEmailAt.delete(String(userId));\n      const reason = String(err && (err.response || err.message) || 'unknown error').replace(/\\s+/g, ' ').slice(0, 200);\n      console.error('[test-email] sending failed:', err && err.code, reason);\n      return res.status(502).json({ error: `The mail server did not accept the email${err && err.code ? ` (${err.code})` : ''}: ${reason}` });\n    }\n    await logAdminAction(req, 'test_email_sent', 'platform_setting', 'email', {});\n    res.json({ recipientEmail: to });\n  } catch (err) {\n    next(err);\n  }\n});\n\nmodule.exports = router;\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-email-test-route`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. No build needed (API only): push and deploy as usual; the deploy restarts the API.");
