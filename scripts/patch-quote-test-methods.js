#!/usr/bin/env node
/* patch-quote-test-methods: a quotation's "Who pays" form asks for the delivery country's payment methods WITH the sign-in, as the checkout
 *   does, so a test buyer (Card payment in test mode) sees the card method there too and can confirm a share. Someone who opens the link
 *   without signing in sees the methods everyone sees (no card while card payment is in test mode). Website only: push and deploy.
 *   node scripts/patch-quote-test-methods.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-quote-test-methods";
const FILES = [
{
"path": "apps/web-storefront/components/QuotationShares.test.tsx",
"create": "// patch-quote-test-methods: the share form asks for the country's payment methods WITH the sign-in (a test buyer sees the card method in test mode)\nimport React from \"react\";\nimport { it, expect, vi } from \"vitest\";\nimport { render, waitFor } from \"@testing-library/react\";\nimport { LangProvider } from \"./LangProvider\";\n\nconst m = vi.hoisted(() => ({ methods: vi.fn(async () => []) }));\nvi.mock(\"@/lib/api\", async (orig) => ({ ...(await orig<typeof import(\"@/lib/api\")>()), fetchPaymentMethodsForCountry: m.methods }));\nvi.mock(\"./AuthProvider\", async (orig) => ({ ...(await orig<typeof import(\"./AuthProvider\")>()), getAuthToken: () => \"tok\" }));\nimport QuotationShares from \"./QuotationShares\";\n\nit(\"asks for Saudi Arabia's payment methods with the buyer's sign-in\", async () => {\n  const quote = { state: \"open\", delivery: { country: \"SA\" }, shares: [], currency: { code: \"SAR\", rate: 3.75 } } as unknown as Parameters<typeof QuotationShares>[0][\"quote\"];\n  render(<LangProvider lang=\"en\"><QuotationShares quote={quote} onChange={() => {}} /></LangProvider>);\n  await waitFor(() => expect(m.methods).toHaveBeenCalledWith(\"SA\", \"tok\"));\n});\n"
},
{
"path": "apps/web-storefront/components/QuotationShares.tsx",
"edits": [
{
"old": "import { useLang, useT } from \"./LangProvider\";\nimport { fetchPaymentMethodsForCountry, type PaymentMethod } from \"@/lib/api\";",
"new": "import { useLang, useT } from \"./LangProvider\";\nimport { getAuthToken } from \"./AuthProvider\";      // patch-quote-test-methods\nimport { fetchPaymentMethodsForCountry, type PaymentMethod } from \"@/lib/api\";"
},
{
"old": "    let current = true;\n    fetchPaymentMethodsForCountry(country).then((m) => { if (current) setMethods(m); }).catch(() => { if (current) setMethods([]); });\n    return () => { current = false; };",
"new": "    let current = true;\n    // patch-quote-test-methods: with the sign-in when there is one, as at checkout, so a test buyer also sees the card method in test mode\n    fetchPaymentMethodsForCountry(country, getAuthToken()).then((m) => { if (current) setMethods(m); }).catch(() => { if (current) setMethods([]); });\n    return () => { current = false; };"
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
