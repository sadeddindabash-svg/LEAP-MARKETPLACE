#!/usr/bin/env node
/* patch-card-oldprice: on the storefront's product cards the old price (before the discount) is as big as the price, on its own line ABOVE
 *   the gold price, light blue-grey and struck through in red (phone, tablet, computer; English and Arabic; every currency).
 *   Needs patch-card-midnight. Storefront only: push and deploy.
 *   node scripts/patch-card-oldprice.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-card-oldprice";
const FILES = [
{
"path": "apps/web-storefront/components/ProductCard.tsx",
"edits": [
{
"old": "            the delivery date, the price with the add-to-cart icon, the discount; a line a card does not have keeps its place, so the cards line up */}\n        <div data-tone=\"dark\" className=\"flex flex-1 flex-col gap-2 bg-gradient-to-br from-[#0B3146] to-[#07202F] p-4 max-md:grid max-md:flex-none max-md:grid-rows-[33px_16px_20px_16px_32px_16px] max-md:gap-[3px] max-md:p-2\">\n          <h3 className=\"text-base font-bold leading-snug text-white max-md:text-[13px] max-md:leading-[16.5px]\"><ProductTitle title={p.fitTitle} name={p.name} lang={lang} /></h3>",
"new": "            the delivery date, the price with the add-to-cart icon, the discount; a line a card does not have keeps its place, so the cards line up */}\n        <div data-tone=\"dark\" className=\"flex flex-1 flex-col gap-2 bg-gradient-to-br from-[#0B3146] to-[#07202F] p-4 max-md:grid max-md:flex-none max-md:grid-rows-[33px_16px_20px_16px_22px_26px] max-md:gap-[3px] max-md:p-2\">\n          <h3 className=\"text-base font-bold leading-snug text-white max-md:text-[13px] max-md:leading-[16.5px]\"><ProductTitle title={p.fitTitle} name={p.name} lang={lang} /></h3>"
},
{
"old": "          </p>\n          <p className=\"mt-auto flex flex-wrap items-baseline gap-x-2 pt-3 pe-14 max-md:contents\">\n            <span className=\"text-[22px] font-extrabold text-[#F9B317] max-md:self-center max-md:pe-10 max-md:text-base\"><Price usd={p.price} /></span>\n            {percent !== null && p.originalPrice != null ? (\n              <span className=\"inline-flex items-baseline gap-1.5 max-md:items-center max-md:text-[11.5px]\">\n                <span aria-hidden=\"true\" className={`rounded-[5px] px-[5px] text-[11px] font-extrabold leading-4 md:hidden ${cardDiscountTagClasses(percent)}`}><bdi dir=\"ltr\">-{percent}%</bdi></span>\n                <del className=\"text-sm text-[#7f97a8] max-md:text-[11.5px]\"><Price usd={p.originalPrice} /></del>\n              </span>\n            ) : <span aria-hidden=\"true\" className=\"md:hidden\">&nbsp;</span>}\n          </p>\n        </div>\n      </Link>\n      <div className=\"absolute bottom-4 end-4 [&_button:disabled]:bg-[#1F5574] [&_button:disabled]:text-[#6f8aa0] max-md:bottom-[27px] max-md:end-2 max-md:[&_button]:size-8 max-md:[&_button]:rounded-[9px] max-md:[&_svg]:size-4\"><CardAddToCart productId={p.id} name={p.name} inStock={inStock} /></div>\n      <WishlistHeart productId={p.id} name={p.name} variant=\"card\" />",
"new": "          </p>\n          {/* patch-card-oldprice: the old price (before the discount) is as big as the price, on its own line ABOVE it, struck through in red; a phone too */}\n          <p data-testid=\"card-prices\" className=\"mt-auto flex flex-col-reverse items-start pt-3 pe-14 max-md:contents\">\n            <span className=\"text-[22px] font-extrabold text-[#F9B317] max-md:row-start-6 max-md:self-center max-md:pe-10 max-md:text-base\"><Price usd={p.price} /></span>\n            {percent !== null && p.originalPrice != null ? (\n              <span className=\"inline-flex items-center gap-1.5 max-md:row-start-5 max-md:self-center\">\n                <span aria-hidden=\"true\" className={`rounded-[5px] px-[5px] text-[11px] font-extrabold leading-4 md:hidden ${cardDiscountTagClasses(percent)}`}><bdi dir=\"ltr\">-{percent}%</bdi></span>\n                <del className=\"text-[22px] font-bold leading-tight text-[#9FB4C3] decoration-[#FF6B5E] decoration-2 max-md:text-base\"><Price usd={p.originalPrice} /></del>\n              </span>\n            ) : <span aria-hidden=\"true\" className=\"md:hidden max-md:row-start-5\">&nbsp;</span>}\n          </p>\n        </div>\n      </Link>\n      <div className=\"absolute bottom-4 end-4 [&_button:disabled]:bg-[#1F5574] [&_button:disabled]:text-[#6f8aa0] max-md:bottom-[5px] max-md:end-2 max-md:[&_button]:size-8 max-md:[&_button]:rounded-[9px] max-md:[&_svg]:size-4\"><CardAddToCart productId={p.id} name={p.name} inStock={inStock} /></div>\n      <WishlistHeart productId={p.id} name={p.name} variant=\"card\" />"
}
]
},
{
"path": "apps/web-storefront/components/ProductCardNewLook.test.tsx",
"edits": [
{
"old": "    show({ price: 10, originalPrice: 14, brandLogoUrl: \"/uploads/byd.png\", brand: \"BYD\" }); const tag = screen.getByTestId(\"discount-tag\"); expect(tag.textContent).toBe(\"-29%\"); expect(tag.getAttribute(\"aria-label\")).toBe(\"-29% off\"); for (const c of [\"absolute\", \"end-2.5\", \"top-2.5\"]) expect(tag.className.split(\" \"), c).toContain(c); expect(screen.getByTestId(\"brand-badge\").className).toContain(\"start-2.5\");\n    const old = screen.getByText(\"$14\").closest(\"del\")!; expect(old).not.toBeNull(); expect(old.className).toContain(\"text-[#7f97a8]\"); expect(screen.getByText(\"$10\").closest(\"del\")).toBeNull();\n  });",
"new": "    show({ price: 10, originalPrice: 14, brandLogoUrl: \"/uploads/byd.png\", brand: \"BYD\" }); const tag = screen.getByTestId(\"discount-tag\"); expect(tag.textContent).toBe(\"-29%\"); expect(tag.getAttribute(\"aria-label\")).toBe(\"-29% off\"); for (const c of [\"absolute\", \"end-2.5\", \"top-2.5\"]) expect(tag.className.split(\" \"), c).toContain(c); expect(screen.getByTestId(\"brand-badge\").className).toContain(\"start-2.5\");\n    const old = screen.getByText(\"$14\").closest(\"del\")!; expect(old).not.toBeNull(); for (const c of [\"text-[22px]\", \"text-[#9FB4C3]\", \"decoration-[#FF6B5E]\"]) expect(old.className.split(\" \"), c).toContain(c); /* patch-card-oldprice: as big as the price */ const prices = screen.getByTestId(\"card-prices\"); expect(prices.className).toContain(\"flex-col-reverse\"); expect(prices.firstElementChild!.textContent).toBe(\"$10\"); /* the price is first in the code, drawn BELOW the old price */ expect(screen.getByText(\"$10\").closest(\"del\")).toBeNull();\n  });"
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
