#!/usr/bin/env node
/* patch-checkout-summary-a (website): the checkout's order summary in design A (confirmed with the person via mockup).
 *   Items (n) at their normal price and the shipping, then ONE soft green "You save" card listing each saving once (discount on parts,
 *   loyalty or promo code, free shipping), then the Total. The loud gold "You save" box and the repeated green rows are gone, so the
 *   yellow "Place order" button is the only bright thing. English and Arabic.
 *   Needs patch-sell-rules first.   node scripts/patch-checkout-summary-a.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-checkout-summary-a";
const FILES = [
{
"path": "apps/web-storefront/components/checkoutSummaryA.test.tsx",
"create": "import { describe, it, expect } from \"vitest\";\nimport { render, screen } from \"@testing-library/react\";\nimport { LangProvider } from \"@/components/LangProvider\";\nimport { CheckoutSummaryA } from \"@/components/SavingsSummary\";\n\n// patch-checkout-summary-a: items and shipping, one green \"You save\" card listing each saving once, then the Total\nconst base = { itemsBefore: 292, partsSaved: 58, subtotal: 234, discount: 12, source: \"loyalty\", loyaltyPercent: 5, shippingSaved: 21, saved: 91, total: 222, promoCode: null as string | null };\nconst ship = { enabled: true, thresholdUsd: 200, feeUsd: 21, chargedUsd: 0, remainingUsd: 0, qualifies: true, waivedByPromo: false };\nconst show = (summary: typeof base, shipping = ship as typeof ship | null, lang: \"en\" | \"ar\" = \"en\") => render(<LangProvider lang={lang}><CheckoutSummaryA summary={summary} shipping={shipping} itemCount={2} /></LangProvider>);\n\ndescribe(\"checkout summary, design A\", () => {\n  it(\"CRITICAL: items 292 + shipping 21, You save −91 (58 + 12 + 21), Total 222\", () => {\n    show(base);\n    expect(screen.getByTestId(\"summary-items\")).toHaveTextContent(\"Items (2)\");\n    expect(screen.getByTestId(\"summary-items\")).toHaveTextContent(\"292\");\n    expect(screen.getByTestId(\"shipping-fee\")).toHaveTextContent(\"21\");\n    const box = screen.getByTestId(\"you-save-box\");\n    expect(box).toHaveTextContent(\"You save\");\n    expect(box).toHaveTextContent(\"91\");\n    expect(screen.getByTestId(\"saving-parts\")).toHaveTextContent(\"Discount on parts\");\n    expect(screen.getByTestId(\"saving-discount\")).toHaveTextContent(\"Loyalty discount (5% off)\");\n    expect(screen.getByTestId(\"saving-shipping\")).toHaveTextContent(\"Free shipping\");\n    expect(screen.getByText(\"Total\").parentElement).toHaveTextContent(\"222\");\n  });\n  it(\"no savings: no card; a shipping fee is charged as it is\", () => {\n    show({ ...base, itemsBefore: 100, partsSaved: 0, subtotal: 100, discount: 0, shippingSaved: 0, saved: 0, total: 110 }, { ...ship, chargedUsd: 10, feeUsd: 10, qualifies: false, remainingUsd: 100 });\n    expect(screen.queryByTestId(\"you-save-box\")).not.toBeInTheDocument();\n    expect(screen.getByTestId(\"shipping-fee\")).toHaveTextContent(\"10\");\n    expect(screen.getByTestId(\"summary-items\")).toHaveTextContent(\"100\");\n  });\n  it(\"a promo code is named; shipping off: no shipping line\", () => {\n    show({ ...base, partsSaved: 0, itemsBefore: 234, discount: 20, source: \"promo\", promoCode: \"SAVE20\", shippingSaved: 0, saved: 20, total: 214 }, null);\n    expect(screen.getByTestId(\"saving-discount\")).toHaveTextContent(\"Promo code SAVE20\");\n    expect(screen.queryByTestId(\"shipping-row\")).not.toBeInTheDocument();\n  });\n  it(\"Arabic\", () => {\n    show(base, ship, \"ar\");\n    expect(screen.getByTestId(\"you-save-box\")).toHaveTextContent(\"وفّرت\");\n    expect(screen.getByTestId(\"saving-shipping\")).toHaveTextContent(\"شحن مجاني\");\n  });\n});\n"
},
{
"path": "apps/web-storefront/components/SavingsSummary.tsx",
"edits": [
{
"old": "import { Price } from \"@/components/Price\";\n",
"new": "import { Price } from \"@/components/Price\";\nimport type { CartShipping } from \"@/lib/api\";      // patch-checkout-summary-a\n"
},
{
"old": "const SWEEP_CSS = \"@keyframes leapSweep{0%{inset-inline-start:-60%}60%,100%{inset-inline-start:130%}}.leap-sweep{inset-inline-start:-60%;animation:leapSweep 2.6s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.leap-sweep{display:none}}\";\n",
"new": "const SWEEP_CSS = \"@keyframes leapSweep{0%{inset-inline-start:-60%}60%,100%{inset-inline-start:130%}}.leap-sweep{inset-inline-start:-60%;animation:leapSweep 2.6s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.leap-sweep{display:none}}\";\n\n/**\n * patch-checkout-summary-a (design A, confirmed with the person via mockup): the checkout summary. Items at their normal price and the\n * shipping, then ONE soft green \"You save\" card listing every saving once (parts discount, loyalty or promo, free shipping), then the Total.\n * Items − savings + shipping = the Total. The yellow \"Place order\" button stays the only bright thing.\n */\ntype SummaryA = Savings & { subtotal: number; total: number; loyaltyPercent?: number; promoCode?: string | null };\nexport function CheckoutSummaryA({ summary, shipping, itemCount }: { summary: SummaryA; shipping?: CartShipping | null; itemCount: number }) {\n  const t = useT();\n  const parts = (summary.partsSaved ?? 0) > 0.004 ? summary.partsSaved ?? 0 : 0;\n  const items = parts ? summary.itemsBefore ?? summary.subtotal + parts : summary.subtotal;\n  const shipOn = Boolean(shipping && shipping.enabled);\n  const shipShown = shipOn ? (summary.shippingSaved > 0.004 ? shipping!.feeUsd : shipping!.chargedUsd) : 0;\n  const lines: { key: string; label: string; usd: number }[] = [];\n  if (parts) lines.push({ key: \"parts\", label: t(\"parts_discount\"), usd: parts });\n  if (summary.discount > 0.004) lines.push({ key: \"discount\", label: summary.source === \"loyalty\" ? t(\"loyalty_discount_line\", { n: Math.round(summary.loyaltyPercent ?? 0) }) : summary.promoCode ? t(\"summary_promo_line\", { code: summary.promoCode }) : t(\"discount\"), usd: summary.discount });\n  if (summary.shippingSaved > 0.004) lines.push({ key: \"shipping\", label: t(\"summary_free_shipping\"), usd: summary.shippingSaved });\n  const saved = lines.reduce((n, l) => n + l.usd, 0);\n  return (\n    <div data-testid=\"checkout-summary-a\">\n      <div data-testid=\"summary-items\" className=\"flex justify-between border-t border-line py-2\"><span>{t(\"summary_items\", { n: itemCount })}</span><Price usd={items} /></div>\n      {shipOn && <div data-testid=\"shipping-row\" className=\"flex justify-between py-2\"><span>{t(\"shipping_fees\")}</span><span data-testid=\"shipping-fee\"><Price usd={shipShown} /></span></div>}\n      {lines.length > 0 && (\n        <div data-testid=\"you-save-box\" className=\"mt-2 rounded-[12px] border border-[#cbebda] bg-[#e9f7f0] px-3.5 py-3 text-[#0f6b49]\">\n          <div className=\"flex items-center justify-between gap-3 font-extrabold\">\n            <span className=\"flex items-center gap-2 text-[15px]\"><span aria-hidden=\"true\" className=\"grid h-[22px] w-[22px] place-items-center rounded-full bg-[#0f6b49] text-[12px] text-white\">✓</span>{t(\"you_save\")}</span>\n            <span className=\"text-[18px]\" dir=\"ltr\">−<Price usd={saved} /></span>\n          </div>\n          <ul className=\"mt-2 grid gap-1 text-[13px] text-[#2f6e55]\">\n            {lines.map((l) => <li key={l.key} data-testid={`saving-${l.key}`} className=\"flex justify-between gap-3\"><span>{l.label}</span><span dir=\"ltr\">−<Price usd={l.usd} /></span></li>)}\n          </ul>\n        </div>\n      )}\n      <div className=\"mt-2 flex justify-between border-t-2 border-line pt-3 text-[22px] font-extrabold\"><span>{t(\"total\")}</span><Price usd={summary.total} /></div>\n    </div>\n  );\n}\n"
}
]
},
{
"path": "apps/web-storefront/app/checkout/page.tsx",
"edits": [
{
"old": "import { Price } from \"@/components/Price\";\nimport { ShippingRow } from \"@/components/FreeShipping\";\nimport { PartsDiscountRows, YouSaveBox } from \"@/components/SavingsSummary\";\nimport { useLocRouter } from \"@/components/useLocRouter\";",
"new": "import { Price } from \"@/components/Price\";\n// patch-checkout-summary-a: the shipping line is inside CheckoutSummaryA\nimport { CheckoutSummaryA } from \"@/components/SavingsSummary\";      // patch-checkout-summary-a\nimport { useLocRouter } from \"@/components/useLocRouter\";"
},
{
"old": "          </ul>\n          <PartsDiscountRows summary={summary} />\n          <div className=\"flex justify-between border-t border-line py-2\"><span>{t(\"subtotal\")}</span><Price usd={summary.subtotal} /></div>\n          {summary.discount > 0 && (\n            <div className=\"flex justify-between py-2 font-semibold text-[#0f6b49]\">\n              <span>{summary.source === \"loyalty\" ? t(\"loyalty_discount_line\", { n: Math.round(summary.loyaltyPercent) }) : `${t(\"discount\")}${summary.promoCode ? ` (${summary.promoCode})` : \"\"}`}</span>\n              <span>−<Price usd={summary.discount} /></span>\n            </div>\n          )}\n          <ShippingRow shipping={cart.shipping} />\n          <div className=\"mt-1 flex justify-between border-t-2 border-line pt-3 text-[22px] font-extrabold\"><span>{t(\"total\")}</span><Price usd={summary.total} /></div>\n          <YouSaveBox summary={summary} />\n          {loyaltyBeatsPromo(cart) && <p className=\"mt-2 text-sm text-muted\">{t(\"loyalty_beats_promo\", { amount: format(summary.discount) })}</p>}",
"new": "          </ul>\n          {/* patch-checkout-summary-a: items and shipping, ONE soft green \"You save\" card, then the Total (design A) */}\n          <CheckoutSummaryA summary={summary} shipping={cart.shipping} itemCount={cart.items.reduce((n, i) => n + i.quantity, 0)} />\n          {loyaltyBeatsPromo(cart) && <p className=\"mt-2 text-sm text-muted\">{t(\"loyalty_beats_promo\", { amount: format(summary.discount) })}</p>}"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  you_save: \"You save\",\n  saved_part_parts: \"{amount} parts discount\",",
"new": "  you_save: \"You save\",\n  summary_items: \"Items ({n})\",      // patch-checkout-summary-a\n  summary_free_shipping: \"Free shipping\",\n  summary_promo_line: \"Promo code {code}\",\n  saved_part_parts: \"{amount} parts discount\","
},
{
"old": "  you_save: \"وفّرت\",\n  saved_part_parts: \"{amount} خصم القطع\",",
"new": "  you_save: \"وفّرت\",\n  summary_items: \"القطع ({n})\",      // patch-checkout-summary-a\n  summary_free_shipping: \"شحن مجاني\",\n  summary_promo_line: \"رمز الخصم {code}\",\n  saved_part_parts: \"{amount} خصم القطع\","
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
