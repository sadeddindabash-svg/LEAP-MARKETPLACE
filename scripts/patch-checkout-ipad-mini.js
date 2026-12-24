#!/usr/bin/env node
/* patch-checkout-ipad-mini (website): the checkout in two columns from 768 px wide (iPad mini), as on a normal iPad: the address and
 *   payment on the left, the order summary on the right (it stays in view while scrolling). Under 768 px (phones): one column, as before.
 *   node scripts/patch-checkout-ipad-mini.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-checkout-ipad-mini";
const FILES = [
{
"path": "apps/web-storefront/app/checkout/page.tsx",
"edits": [
{
"old": "      <h1 className=\"mb-6 text-3xl font-bold tracking-tight text-navy\">{t(\"checkout\")}</h1>\n      <div className=\"grid items-start gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]\">\n        <div className=\"grid gap-6\">",
"new": "      <h1 className=\"mb-6 text-3xl font-bold tracking-tight text-navy\">{t(\"checkout\")}</h1>\n      <div className=\"grid items-start gap-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8\">{/* patch-checkout-ipad-mini: two columns from 768 px (iPad mini), as on a normal iPad */}\n        <div className=\"grid gap-6\">"
},
{
"old": "\n        <aside ref={summaryRef} className={`${card} min-w-0 ${summaryFits ? \"lg:sticky lg:top-[calc(var(--header-h,0px)+0.5rem)]\" : \"\"}`} aria-labelledby=\"co-summary\" data-testid=\"checkout-summary\">{/* patch-checkout-summary-fit: as tall as it needs (no scroll bar); kept in view only while it fits the screen */}{/* // patch-hub-checkout-fixes: stays in view while the page scrolls (as the basket) */}\n          <h2 id=\"co-summary\" className=\"mb-4 text-xl font-bold\">{t(\"order_summary\")}</h2>",
"new": "\n        <aside ref={summaryRef} className={`${card} min-w-0 ${summaryFits ? \"md:sticky md:top-[calc(var(--header-h,0px)+0.5rem)]\" : \"\"}`} aria-labelledby=\"co-summary\" data-testid=\"checkout-summary\">{/* patch-checkout-summary-fit: as tall as it needs (no scroll bar); kept in view only while it fits the screen */}{/* // patch-hub-checkout-fixes: stays in view while the page scrolls (as the basket) */}\n          <h2 id=\"co-summary\" className=\"mb-4 text-xl font-bold\">{t(\"order_summary\")}</h2>"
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
