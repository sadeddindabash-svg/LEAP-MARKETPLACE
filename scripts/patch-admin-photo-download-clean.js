#!/usr/bin/env node
/* patch-admin-photo-download-clean (admin): Products > a product > Photos > "..." > Download saves the ORIGINAL photo without the Leap mark
 *   (the portal pass + the admin's sign-in: full size, never Cloudflare's marked copy). Needs patch-portal-clean-photos (GET /photo-mark/pass).
 *   node scripts/patch-admin-photo-download-clean.js --write
 */
const DONE = 'Then commit, push and deploy (no migration).';
const M = "patch-admin-photo-download-clean";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "    try {\n      const fullUrl = url.startsWith(\"http\") ? url : `${API_BASE_URL}${url}`;\n      const response = await fetch(fullUrl);\n      if (!response.ok) throw new Error(`Failed to download photo (${response.status})`);",
"new": "    try {\n      let fullUrl = url.startsWith(\"http\") ? url : `${API_BASE_URL}${url}`;\n      // patch-admin-photo-download-clean: the admin downloads the ORIGINAL photo without the Leap mark: the portal pass (so Cloudflare never\n      // gives the marked copy it keeps) and the admin's sign-in (so the server sends the full size, not the buyers' 1,000 px copy)\n      const headers = { Authorization: `Bearer ${getStoredToken()}` };\n      if (/\\/uploads\\/(?!p\\/)/.test(fullUrl)) {\n        try {\n          const p = await fetch(`${API_BASE_URL}/photo-mark/pass`, { headers }).then((r) => (r.ok ? r.json() : null));\n          if (p && p.pass) fullUrl = `${fullUrl}${fullUrl.includes(\"?\") ? \"&\" : \"?\"}k=${encodeURIComponent(p.pass)}`;\n        } catch { /* without the pass: as before */ }\n      }\n      const response = await fetch(fullUrl, /\\/uploads\\//.test(fullUrl) ? { headers } : undefined);\n      if (!response.ok) throw new Error(`Failed to download photo (${response.status})`);"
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
