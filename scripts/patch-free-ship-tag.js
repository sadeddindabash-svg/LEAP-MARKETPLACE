#!/usr/bin/env node
/* patch-free-ship-tag (website): free shipping shown as design D1 (confirmed with the person via mockup), on the basket and the checkout.
 *   The shipping fee struck through (a red line), then a solid golden-yellow "✓ Free" tag with navy text. A charged fee: as before.
 *   Needs patch-checkout-summary-a first.   node scripts/patch-free-ship-tag.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-free-ship-tag";
const FILES = [
{
"path": "apps/web-storefront/components/FreeShipping.tsx",
"edits": [
{
"old": "\nexport function ShippingRow({ shipping }: { shipping?: CartShipping | null }) {",
"new": "\n/**\n * patch-free-ship-tag (design D1, confirmed with the person via mockup): free shipping = the fee struck through, then a solid golden-yellow\n * \"✓ Free\" tag (navy text). The same on the basket and the checkout.\n */\nexport function FreeShipTag({ feeUsd }: { feeUsd: number }) {\n  const t = useT();\n  return (\n    <span className=\"inline-flex items-center gap-2\">\n      <del data-testid=\"shipping-fee-struck\" className=\"font-normal text-muted decoration-[#c4372c] decoration-2\"><Price usd={feeUsd} /></del>\n      <span data-testid=\"free-ship-tag\" className=\"inline-flex items-center gap-1 rounded-s-md rounded-e-full bg-gradient-to-br from-[#ffd567] to-[#f5b21b] py-0.5 pe-2.5 ps-2 text-[12px] font-extrabold text-navy shadow-[0_1px_0_rgba(0,0,0,0.06)]\">\n        <span aria-hidden=\"true\">✓</span><span>{t(\"shipping_free\")}</span>\n      </span>\n    </span>\n  );\n}\n\nexport function ShippingRow({ shipping }: { shipping?: CartShipping | null }) {"
},
{
"old": "      {free ? (\n        <span className=\"font-bold text-[#0f6b49]\"><del data-testid=\"shipping-fee-struck\" className=\"me-2 font-normal text-muted\"><Price usd={shipping.feeUsd} /></del>{t(\"shipping_free\")}</span>\n      ) : (",
"new": "      {free ? (\n        <FreeShipTag feeUsd={shipping.feeUsd} />\n      ) : ("
}
]
},
{
"path": "apps/web-storefront/components/FreeShipping.test.tsx",
"edits": [
{
"old": "  it(\"under the limit: \\\"Shipping fees\\\" and the fee with a plus\", () => { show(<ShippingRow shipping={below} />); expect(screen.getByText(\"Shipping fees\")).toBeInTheDocument(); expect(screen.getByTestId(\"shipping-fee\")).toHaveTextContent(\"+$5\"); expect(screen.queryByTestId(\"shipping-fee-struck\")).not.toBeInTheDocument(); });\n  it(\"at or above the limit: the fee is struck through and it says Free, in green\", () => { show(<ShippingRow shipping={reached} />); expect(screen.getByTestId(\"shipping-fee-struck\")).toHaveTextContent(\"$5\"); expect(screen.getByTestId(\"shipping-fee-struck\").tagName).toBe(\"DEL\"); expect(screen.getByText(\"Free\").closest(\"span\")!.className).toContain(\"text-[#0f6b49]\"); expect(screen.queryByTestId(\"shipping-fee\")).not.toBeInTheDocument(); });\n  it(\"waived by a promo code: also Free\", () => { show(<ShippingRow shipping={promo} />); expect(screen.getByText(\"Free\")).toBeInTheDocument(); });",
"new": "  it(\"under the limit: \\\"Shipping fees\\\" and the fee with a plus\", () => { show(<ShippingRow shipping={below} />); expect(screen.getByText(\"Shipping fees\")).toBeInTheDocument(); expect(screen.getByTestId(\"shipping-fee\")).toHaveTextContent(\"+$5\"); expect(screen.queryByTestId(\"shipping-fee-struck\")).not.toBeInTheDocument(); });\n  it(\"at or above the limit: the fee is struck through and it says Free, in green\", () => { show(<ShippingRow shipping={reached} />); expect(screen.getByTestId(\"shipping-fee-struck\")).toHaveTextContent(\"$5\"); expect(screen.getByTestId(\"shipping-fee-struck\").tagName).toBe(\"DEL\"); expect(screen.getByTestId(\"free-ship-tag\").className).toContain(\"from-[#ffd567]\"); expect(screen.getByTestId(\"free-ship-tag\")).toHaveTextContent(\"✓Free\"); /* patch-free-ship-tag: the gold tag */ expect(screen.queryByTestId(\"shipping-fee\")).not.toBeInTheDocument(); });\n  it(\"waived by a promo code: also Free\", () => { show(<ShippingRow shipping={promo} />); expect(screen.getByText(\"Free\")).toBeInTheDocument(); });"
}
]
},
{
"path": "apps/web-storefront/components/checkoutSummaryA.test.tsx",
"edits": [
{
"old": "    expect(screen.getByTestId(\"summary-items\")).toHaveTextContent(\"292\");\n    expect(screen.getByTestId(\"shipping-fee\")).toHaveTextContent(\"21\");\n    const box = screen.getByTestId(\"you-save-box\");",
"new": "    expect(screen.getByTestId(\"summary-items\")).toHaveTextContent(\"292\");\n    expect(screen.getByTestId(\"shipping-fee-struck\")).toHaveTextContent(\"21\");      // patch-free-ship-tag: struck, with the gold Free tag\n    expect(screen.getByTestId(\"free-ship-tag\")).toHaveTextContent(\"Free\");\n    const box = screen.getByTestId(\"you-save-box\");"
}
]
},
{
"path": "apps/web-storefront/components/SavingsSummary.tsx",
"edits": [
{
"old": "import type { CartShipping } from \"@/lib/api\";      // patch-checkout-summary-a\n",
"new": "import type { CartShipping } from \"@/lib/api\";      // patch-checkout-summary-a\nimport { FreeShipTag } from \"@/components/FreeShipping\";      // patch-free-ship-tag\n"
},
{
"old": "      <div data-testid=\"summary-items\" className=\"flex justify-between border-t border-line py-2\"><span>{t(\"summary_items\", { n: itemCount })}</span><Price usd={items} /></div>\n      {shipOn && <div data-testid=\"shipping-row\" className=\"flex justify-between py-2\"><span>{t(\"shipping_fees\")}</span><span data-testid=\"shipping-fee\"><Price usd={shipShown} /></span></div>}\n      {lines.length > 0 && (",
"new": "      <div data-testid=\"summary-items\" className=\"flex justify-between border-t border-line py-2\"><span>{t(\"summary_items\", { n: itemCount })}</span><Price usd={items} /></div>\n      {shipOn && (\n        <div data-testid=\"shipping-row\" className=\"flex items-center justify-between py-2\"><span>{t(\"shipping_fees\")}</span>\n          {summary.shippingSaved > 0.004 && shipping!.chargedUsd === 0 ? <FreeShipTag feeUsd={shipShown} /> : <span data-testid=\"shipping-fee\"><Price usd={shipShown} /></span>}{/* patch-free-ship-tag */}\n        </div>\n      )}\n      {lines.length > 0 && ("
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
