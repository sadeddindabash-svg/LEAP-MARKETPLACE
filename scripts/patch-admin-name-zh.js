#!/usr/bin/env node
/* patch-admin-name-zh (admin): the product page header shows the Chinese name next to the Arabic one, on one line with a dot between them
 *   (design B, confirmed with the person via mockup). It is the supplier's own Chinese name; a product without one shows the Arabic alone.
 *   Needs patch-preview-restyle first.   node scripts/patch-admin-name-zh.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-admin-name-zh";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "            <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: \"#fff\", letterSpacing: \"-0.02em\", lineHeight: 1.25 }}>{nameEn || product.name || \"Untitled product\"}</div>\n            {nameAr && <div dir=\"rtl\" style={{ ...body, fontSize: 13.5, color: C.onNavyMuted, marginTop: 3, textAlign: \"left\" }}>{nameAr}</div>}\n            <div style={{ display: \"flex\", alignItems: \"center\", gap: 8, flexWrap: \"wrap\", marginTop: 10 }}>",
"new": "            <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: \"#fff\", letterSpacing: \"-0.02em\", lineHeight: 1.25 }}>{nameEn || product.name || \"Untitled product\"}</div>\n            {/* patch-admin-name-zh (design B): the Arabic and the Chinese name on one line, \"· \" between them */}\n            {(nameAr || product.nameZh) && (\n              <div data-testid=\"product-other-names\" style={{ ...body, fontSize: 13.5, color: C.onNavyMuted, marginTop: 3 }}>\n                {nameAr && <span dir=\"rtl\">{nameAr}</span>}\n                {nameAr && product.nameZh && <span style={{ opacity: 0.6, margin: \"0 7px\" }}>·</span>}\n                {product.nameZh && <span lang=\"zh\" style={{ fontFamily: \"'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif\" }}>{product.nameZh}</span>}\n              </div>\n            )}\n            <div style={{ display: \"flex\", alignItems: \"center\", gap: 8, flexWrap: \"wrap\", marginTop: 10 }}>"
}
]
},
{
"path": "apps/admin-dashboard/src/AdminNameZh.test.jsx",
"create": "// patch-admin-name-zh: the admin product page header shows the Arabic and the Chinese name on one line\nimport { describe, it, expect } from \"vitest\";\nimport fs from \"node:fs\";\nimport path from \"node:path\";\ndescribe(\"product header names\", () => {\n  it(\"the Chinese name is shown after the Arabic one, with a dot between them\", () => {\n    const src = fs.readFileSync(path.join(process.cwd(), \"src\", \"App.jsx\"), \"utf8\");\n    const i = src.indexOf('data-testid=\"product-other-names\"');\n    expect(i).toBeGreaterThan(0);\n    const block = src.slice(i, i + 700);\n    expect(block).toContain(\"{nameAr && <span dir=\\\"rtl\\\">{nameAr}</span>}\");\n    expect(block).toContain(\"product.nameZh && <span lang=\\\"zh\\\"\");\n    expect(block.indexOf(\"nameAr\")).toBeLessThan(block.indexOf(\"product.nameZh\"));\n  });\n});\n"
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
