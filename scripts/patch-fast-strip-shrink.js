#!/usr/bin/env node
/* patch-fast-strip-shrink: storefront product page on a computer: the "⚡ Faster delivery" strip was squeezed by the scrolling product column,
 *   hiding its switch row (only the green line showed). It no longer shrinks.
 *   node scripts/patch-fast-strip-shrink.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-fast-strip-shrink";
const FILES = [
{
"path": "apps/web-storefront/components/FastDelivery.tsx",
"edits": [
{
"old": "  return (\n    <div data-testid=\"fast-strip\" data-on={on} className=\"mt-2 w-full max-w-[560px] overflow-hidden rounded-[14px] border border-line bg-white\">\n      <p data-stock=\"in\" className={`flex items-center gap-2 px-3.5 py-2 text-sm font-bold text-white transition-colors ${on ? \"bg-navy\" : \"bg-[#0f6b49]\"}`}>",
"new": "  return (\n    // patch-fast-strip-shrink: shrink-0 -- on a computer the product column is a scrolling flex column that squeezed the strip, hiding the switch row\n    <div data-testid=\"fast-strip\" data-on={on} className=\"mt-2 w-full max-w-[560px] shrink-0 overflow-hidden rounded-[14px] border border-line bg-white\">\n      <p data-stock=\"in\" className={`flex items-center gap-2 px-3.5 py-2 text-sm font-bold text-white transition-colors ${on ? \"bg-navy\" : \"bg-[#0f6b49]\"}`}>"
},
{
"old": "      <PriceBlock price={price + extra} originalPrice={originalPrice != null ? originalPrice + extra : originalPrice} lang={lang} />\n      {extra > 0 && <p data-testid=\"fast-incl\" className=\"text-[12.5px] font-semibold text-muted\">{t(lang, \"fast_incl\")}</p>}\n    </>",
"new": "      <PriceBlock price={price + extra} originalPrice={originalPrice != null ? originalPrice + extra : originalPrice} lang={lang} />\n      {extra > 0 && <p data-testid=\"fast-incl\" className=\"shrink-0 text-[12.5px] font-semibold text-muted\">{t(lang, \"fast_incl\")}</p>}\n    </>"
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
