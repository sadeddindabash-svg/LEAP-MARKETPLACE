#!/usr/bin/env node
/* patch-sticky-page: admin: the box around each page was a scroll box that never scrolls (the window scrolls the page), so panels set to stay in
 *   place while scrolling (the supplier verification ring, the order preview) scrolled away. It now only clips sideways. Needs patch-sticky-rail.
 *   node scripts/patch-sticky-page.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-sticky-page";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "      <main style={{ flex: 1, minWidth: 0, display: \"flex\", background: PANEL.bg }}>\n        <div style={{ flex: 1, minWidth: 0, overflowY: \"auto\", padding: PANEL.inset }}>\n          <div ref={pageBoxRef} data-leap-page=\"\" style={{ minHeight: \"100%\", boxSizing: \"border-box\", background: C.canvas, border: `1px solid ${C.line}`, borderRadius: PANEL.boxRadius, overflow: \"hidden\", borderWidth: PANEL.inset ? 1 : 0 }}>",
"new": "      <main style={{ flex: 1, minWidth: 0, display: \"flex\", background: PANEL.bg }}>\n        {/* patch-sticky-page: the window scrolls the page, so this box must not be a scroll box (\"auto\" made one that never scrolls, and nothing\n            inside could stay in place while scrolling). It only clips what sticks out sideways. */}\n        <div style={{ flex: 1, minWidth: 0, overflowX: \"clip\", padding: PANEL.inset }}>\n          <div ref={pageBoxRef} data-leap-page=\"\" style={{ minHeight: \"100%\", boxSizing: \"border-box\", background: C.canvas, border: `1px solid ${C.line}`, borderRadius: PANEL.boxRadius, overflow: \"hidden\", borderWidth: PANEL.inset ? 1 : 0 }}>"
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
