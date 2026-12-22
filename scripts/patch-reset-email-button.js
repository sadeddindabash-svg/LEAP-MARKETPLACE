#!/usr/bin/env node
/* patch-reset-email-button (API + app): the password reset email shows only the Reset Password button: no code box, no link to paste, nothing
 *   under the button (the hidden plain-text copy still carries the link). The app's "I have a reset code" link is removed (next app build).
 *   Push and deploy; the app part comes with the next app build.
 *   node scripts/patch-reset-email-button.js --write
 */
const DONE = 'Then push and deploy. The app part comes with the next app build.';
const M = "patch-reset-email-button";
const FILES = [
{
"path": "services/api/src/modules/email/templates.js",
"edits": [
{
"old": "// The reset email: the BUTTON opens a reset page that works in any browser, and the CODE (the same secret) can be typed into the app instead.\nfunction passwordResetEmail({ recipientName, resetUrl, expiryMinutes, code, lang = 'en' }) {\n  return composeEmail(lang, (l) => {",
"new": "// The reset email: the BUTTON opens a reset page that works in any browser, and the CODE (the same secret) can be typed into the app instead.\n// patch-reset-email-button: the email shows ONLY the button (no code box, no link to paste, nothing under the button). The plain-text copy\n// (for email programs that cannot show the design) still carries the link, so the email can be used there and is not taken for spam.\nfunction passwordResetEmail({ recipientName, resetUrl, expiryMinutes, lang = 'en' }) {      // patch-reset-email-button: no code any more\n  return composeEmail(lang, (l) => {"
},
{
"old": "      : `This link expires in ${expiryMinutes} minutes. If you didn't request this, you can safely ignore this email — your password will not be changed.`;\n    const codeLabel = ar ? 'أو أدخل هذا الرمز في تطبيق Leap:' : 'Or enter this code in the Leap app:';\n    const pasteLabel = ar ? 'أو الصق هذا الرابط في المتصفح:' : 'Or paste this link into your browser:';\n    const codeBlock = code ? `\n      <div style=\"font-size: 12.5px; color: ${BRAND.muted}; margin-top: 4px;\">${codeLabel}</div>\n      <div dir=\"ltr\" style=\"font-family: Consolas, 'Courier New', monospace; font-size: 13px; text-align: left; background-color: ${BRAND.chalk}; border: 1px dashed ${BRAND.line}; border-radius: 8px; padding: 10px 12px; margin-top: 6px; word-break: break-all;\">${code}</div>` : '';\n    return {\n      heading: ar ? 'إعادة تعيين كلمة المرور' : 'Reset your password',\n      bodyHtml: `${greeting(l, h(recipientName))}<br/><br/>${body}`,\n      ctaUrl: resetUrl,\n      ctaLabel: ar ? 'إعادة تعيين كلمة المرور' : 'Reset Password',\n      footerHtml: `${codeBlock}\n      <div style=\"font-size: 12.5px; color: ${BRAND.muted}; line-height: 1.6; margin-top: 14px;\">${expiry}</div>\n      <div dir=\"ltr\" style=\"font-size: 12px; color: ${BRAND.muted}; margin-top: 12px; word-break: break-all; text-align: ${ar ? 'right' : 'left'};\">${pasteLabel} ${resetUrl}</div>`,\n      text: `${hi}\\n\\n${ar ? 'تلقينا طلبًا لإعادة تعيين كلمة مرور حسابك في Leap. افتح هذا الرابط لاختيار كلمة مرور جديدة:' : 'We received a request to reset your Leap password. Open this link to choose a new one:'}\\n\\n${resetUrl}\\n\\n${code ? `${codeLabel}\\n${code}\\n\\n` : ''}${expiry}`,\n    };",
"new": "      : `This link expires in ${expiryMinutes} minutes. If you didn't request this, you can safely ignore this email — your password will not be changed.`;\n    return {\n      heading: ar ? 'إعادة تعيين كلمة المرور' : 'Reset your password',\n      bodyHtml: `${greeting(l, h(recipientName))}<br/><br/>${body}`,\n      ctaUrl: resetUrl,\n      ctaLabel: ar ? 'إعادة تعيين كلمة المرور' : 'Reset Password',\n      text: `${hi}\\n\\n${ar ? 'تلقينا طلبًا لإعادة تعيين كلمة مرور حسابك في Leap. افتح هذا الرابط لاختيار كلمة مرور جديدة:' : 'We received a request to reset your Leap password. Open this link to choose a new one:'}\\n\\n${resetUrl}\\n\\n${expiry}`,\n    };"
}
]
},
{
"path": "apps/mobile/lib/features/auth/forgot_password_screen.dart",
"edits": [
{
"old": "            ],\n            const SizedBox(height: 12),\n            TextButton(\n              onPressed: () => context.push('/reset-password'),\n              child: Text(tr(context, 'have_reset_code')),\n            ),\n          ],",
"new": "            ],\n            // patch-reset-email-button: the \"I have a reset code\" link is gone: the email has only the button now (it opens the reset page).\n          ],"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
