#!/usr/bin/env node
/**
 * Admin portal: "Forgot password?" on the sign-in page (English). The admin enters the email; the usual reset email (English and Arabic)
 * opens the reset page (12+ characters for admin accounts). Signing in afterwards still needs the two-step code. Same answer whether or
 * not the email has an account; at most one email a minute (patch-supplier-forgot-password). Run after patch-supplier-signup.
 *   node scripts/patch-admin-forgot-password.js            dry run
 *   node scripts/patch-admin-forgot-password.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/admin-dashboard/src/auth.js", "what": "requestPasswordReset", "done": "patch-admin-forgot-password", "pairs": [["export async function verifySupplier(token, supplierId, status, message) {", "// patch-admin-forgot-password: asks for a reset email (the same answer whether or not the email has an account)\nexport async function requestPasswordReset(email) {\n  const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, { method: \"POST\", headers: { \"Content-Type\": \"application/json\" }, body: JSON.stringify({ email }) });\n  if (!response.ok && response.status !== 429) throw new Error(\"Request failed\");\n}\n\nexport async function verifySupplier(token, supplierId, status, message) {", false]]}, {"file": "apps/admin-dashboard/src/LoginPage.jsx", "what": "\"Forgot password?\" on the admin sign-in page", "done": "patch-admin-forgot-password", "pairs": [["import React, { useState } from \"react\";", "import React, { useEffect, useState } from \"react\";", false], ["import { login } from \"./auth\";", "import { login, requestPasswordReset } from \"./auth\";", false], ["export default function LoginPage({ onLoginSuccess }) {", "// patch-admin-forgot-password: \"Forgot password?\" -- the email step. The reset email (English and Arabic) opens the reset page (12+ characters\n// for admin accounts); signing in afterwards still needs the two-step code. Same answer whether or not the email has an account.\nfunction ForgotPassword({ startEmail, onBack }) {\n  const [email, setEmail] = useState(startEmail || \"\");\n  const [sent, setSent] = useState(false);\n  const [busy, setBusy] = useState(false);\n  const [error, setError] = useState(null);\n  const [waitUntil, setWaitUntil] = useState(0);\n  const [, tick] = useState(0);\n  useEffect(() => {      // the \"send again in .. s\" countdown\n    if (!waitUntil) return undefined;\n    const id = setInterval(() => { tick((n) => n + 1); if (Date.now() >= waitUntil) clearInterval(id); }, 1000);\n    return () => clearInterval(id);\n  }, [waitUntil]);\n  const waitLeft = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));\n  const send = async (e) => {\n    if (e) e.preventDefault();\n    setError(null);\n    const clean = email.trim();\n    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(clean)) { setError(\"Please enter a valid email address.\"); return; }\n    setBusy(true);\n    try { await requestPasswordReset(clean); setSent(true); setWaitUntil(Date.now() + 60000); }\n    catch { setError(\"It could not be sent. Please try again later.\"); }\n    finally { setBusy(false); }\n  };\n  const off = busy || (sent && waitLeft > 0);\n  return (\n    <>\n      <style>{FONT_IMPORT}</style>\n      <div style={{ ...body, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", minHeight: \"100vh\", background: `radial-gradient(circle at 20% 10%, ${C.navySoft}, ${C.navy} 45%, ${C.navyDeep})` }}>\n        <form onSubmit={send} data-testid=\"admin-forgot-password\" style={{ width: 360, background: C.card, border: `1px solid ${C.navyDeep}`, borderRadius: 16, padding: 32, boxShadow: \"0 16px 40px rgba(0,0,0,0.35)\" }}>\n          <div style={{ ...disp, fontSize: 24, fontWeight: 700, color: C.ink, marginBottom: 4 }}>{sent ? \"Check your email\" : \"Reset your password\"}</div>\n          {!sent && (\n            <>\n              <div style={{ fontSize: 13, color: C.muted, marginBottom: 18, lineHeight: 1.5 }}>Enter your account email and we will send you a reset link (valid for 60 minutes).</div>\n              <label htmlFor=\"admin-forgot-email\" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: \"block\", marginBottom: 6 }}>Email</label>\n              <input id=\"admin-forgot-email\" type=\"email\" required autoComplete=\"email\" value={email} onChange={(e) => setEmail(e.target.value)}\n                style={{ width: \"100%\", boxSizing: \"border-box\", padding: \"10px 12px\", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13, fontFamily: \"inherit\" }} />\n            </>\n          )}\n          {sent && (\n            <div role=\"status\" style={{ background: \"#E3F4EA\", color: \"#1E7A4F\", fontSize: 12.5, padding: \"10px 12px\", borderRadius: 8, lineHeight: 1.5, marginTop: 8 }}>\n              If this email is registered, we sent a reset link to {email.trim()}. Look in the inbox and in spam. After choosing the new password, sign in here with it and your two-step code.\n            </div>\n          )}\n          {error && <div role=\"alert\" style={{ background: C.redBg, color: C.red, fontSize: 12, padding: \"8px 10px\", borderRadius: 8, marginTop: 12 }}>{error}</div>}\n          <button type=\"submit\" disabled={off}\n            style={{ width: \"100%\", marginTop: 16, padding: \"11px 16px\", borderRadius: 8, border: \"none\", background: off ? \"#D1D5DB\" : C.signal, color: C.onSignal, fontWeight: 800, fontSize: 14, cursor: off ? \"default\" : \"pointer\", fontFamily: \"inherit\" }}>\n            {busy ? \"Sending…\" : sent ? (waitLeft > 0 ? `Send again (${waitLeft} s)` : \"Send again\") : \"Send the reset link\"}\n          </button>\n          <div style={{ textAlign: \"center\", marginTop: 14 }}>\n            <button type=\"button\" onClick={() => onBack(email.trim())} style={{ background: \"none\", border: \"none\", padding: 0, cursor: \"pointer\", color: C.ink, fontWeight: 700, fontSize: 12.5, textDecoration: \"underline\", fontFamily: \"inherit\" }}>Back to sign in</button>\n          </div>\n        </form>\n      </div>\n    </>\n  );\n}\n\nexport default function LoginPage({ onLoginSuccess }) {", false], ["  const [twoStep, setTwoStep] = useState(null);      // patch-portals-mfa: { userId, ticket } after the right password, when the code is needed\n", "  const [twoStep, setTwoStep] = useState(null);      // patch-portals-mfa: { userId, ticket } after the right password, when the code is needed\n  const [forgot, setForgot] = useState(false);      // patch-admin-forgot-password\n", false], ["  // patch-portals-mfa: the code step (same checks as a password-only sign-in once it succeeds)\n", "  // patch-admin-forgot-password: \"Forgot password?\" (back here with the email filled in)\n  if (forgot) {\n    return <ForgotPassword startEmail={email} onBack={(typed) => { setForgot(false); setError(null); if (typed) setEmail(typed); }} />;\n  }\n\n  // patch-portals-mfa: the code step (same checks as a password-only sign-in once it succeeds)\n", false], ["            style={{ width: \"100%\", boxSizing: \"border-box\", padding: \"10px 12px\", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 8, fontSize: 13, fontFamily: \"inherit\" }}\n          />\n", "            style={{ width: \"100%\", boxSizing: \"border-box\", padding: \"10px 12px\", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 8, fontSize: 13, fontFamily: \"inherit\" }}\n          />\n          {/* patch-admin-forgot-password */}\n          <div style={{ textAlign: \"right\", marginBottom: 8 }}>\n            <button type=\"button\" data-testid=\"open-forgot-password\" onClick={() => { setError(null); setForgot(true); }} style={{ background: \"none\", border: \"none\", padding: 0, cursor: \"pointer\", color: C.ink, fontWeight: 700, fontSize: 12, textDecoration: \"underline\", fontFamily: \"inherit\" }}>Forgot password?</button>\n          </div>\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-admin-forgot-password`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
