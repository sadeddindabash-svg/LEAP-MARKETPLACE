#!/usr/bin/env node
/* patch-card-no-shake (website): two fixes.
 *   1. A product card no longer shakes when the pointer is at its lower edge: the card lifted 3 px out from under the pointer, dropped
 *      back, lifted again, without end. Now the list item stays still and only the card inside it lifts.
 *   2. The home banner arrows in design A (confirmed with the person via mockup): a frosted circle (44 px) with a drawn navy chevron,
 *      always centred (was the text "‹ ›"), a soft shadow, a little bigger on hover; mirrored in Arabic.
 *   node scripts/patch-card-no-shake.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-card-no-shake";
const FILES = [
{
"path": "apps/web-storefront/components/cardNoShake.test.tsx",
"create": "import { describe, it, expect, vi } from \"vitest\";\nimport { render } from \"@testing-library/react\";\nimport { LangProvider } from \"@/components/LangProvider\";\nimport type { ProductSummary } from \"@/lib/api\";\nvi.mock(\"next/image\", () => ({ default: (p: { src: string; alt: string }) => <img src={p.src} alt={p.alt} /> }));\nimport ProductCard from \"./ProductCard\";\n\n// patch-card-no-shake: the list item (what the pointer is over) never moves; only the card inside lifts on hover\nconst p = { id: \"p1\", name: \"Brake disc\", price: 35, currencyCode: \"USD\", stockQuantity: 3, images: [], supplierId: \"s1\" } as unknown as ProductSummary;\ndescribe(\"the product card does not shake at its lower edge\", () => {\n  it(\"the li has no lift; the card inside lifts when the li is pointed at\", () => {\n    const { container } = render(<LangProvider lang=\"en\"><ul><ProductCard product={p} lang=\"en\" /></ul></LangProvider>);\n    const li = container.querySelector(\"li\")!;\n    expect(li.className).not.toMatch(/translate/);\n    expect(li.className).toContain(\"group\");\n    const card = li.firstElementChild as HTMLElement;\n    expect(card.className).toContain(\"group-hover:-translate-y-[3px]\");\n    expect(card.className).toContain(\"rounded-[14px]\");\n  });\n});\n"
},
{
"path": "apps/web-storefront/components/HomeBanner.tsx",
"edits": [
{
"old": "        <>\n          <button type=\"button\" onClick={prev} aria-label={t(\"banner_prev\")} className=\"absolute start-2 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-lg font-bold text-ink opacity-0 shadow transition-opacity focus:opacity-100 group-hover:opacity-100 sm:grid\">\n            <span aria-hidden=\"true\" className=\"rtl:rotate-180\">‹</span>\n          </button>\n          <button type=\"button\" onClick={() => next()} aria-label={t(\"banner_next\")} className=\"absolute end-2 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-lg font-bold text-ink opacity-0 shadow transition-opacity focus:opacity-100 group-hover:opacity-100 sm:grid\">\n            <span aria-hidden=\"true\" className=\"rtl:rotate-180\">›</span>\n          </button>",
"new": "        <>\n          <button type=\"button\" onClick={prev} aria-label={t(\"banner_prev\")} className=\"absolute start-3 top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/70 text-navy opacity-0 shadow-[0_6px_18px_rgba(11,49,70,0.18)] backdrop-blur-md transition-[opacity,transform,background-color] hover:scale-105 hover:bg-white focus:opacity-100 group-hover:opacity-100 sm:grid\">\n            <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.4\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M15 6l-6 6 6 6\" /></svg>{/* patch-card-no-shake (banner arrows A): a drawn chevron, always centred */}\n          </button>\n          <button type=\"button\" onClick={() => next()} aria-label={t(\"banner_next\")} className=\"absolute end-3 top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/70 text-navy opacity-0 shadow-[0_6px_18px_rgba(11,49,70,0.18)] backdrop-blur-md transition-[opacity,transform,background-color] hover:scale-105 hover:bg-white focus:opacity-100 group-hover:opacity-100 sm:grid\">\n            <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.4\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M9 6l6 6-6 6\" /></svg>{/* patch-card-no-shake (banner arrows A): a drawn chevron, always centred */}\n          </button>"
}
]
},
{
"path": "apps/web-storefront/components/ProductCard.tsx",
"edits": [
{
"old": "  return (\n    <li className=\"group relative flex flex-col overflow-hidden rounded-[14px] border border-line bg-[#0B3146] transition-[border-color,transform,box-shadow] duration-300 [contain-intrinsic-size:auto_440px] [content-visibility:auto] hover:-translate-y-[3px] hover:border-[#F9B317] hover:shadow-[0_16px_28px_-18px_rgba(7,32,47,0.8)] motion-reduce:hover:translate-y-0\">          {/* a long list: the browser draws a card only when it is near the screen */}\n      <Link href={`/products/${p.id}`} className=\"flex flex-1 flex-col\">",
"new": "  return (\n    // patch-card-no-shake: the list item never moves, so the pointer at the card's lower edge stays over it; only the card inside lifts\n    // (it lifted itself out from under the pointer, dropped back, lifted again: the card shook until the pointer left)\n    <li className=\"group relative flex flex-col [contain-intrinsic-size:auto_440px] [content-visibility:auto]\">\n     <div className=\"relative flex flex-1 flex-col overflow-hidden rounded-[14px] border border-line bg-[#0B3146] transition-[border-color,transform,box-shadow] duration-300 group-hover:-translate-y-[3px] group-hover:border-[#F9B317] group-hover:shadow-[0_16px_28px_-18px_rgba(7,32,47,0.8)] motion-reduce:group-hover:translate-y-0\">          {/* a long list: the browser draws a card only when it is near the screen */}\n      <Link href={`/products/${p.id}`} className=\"flex flex-1 flex-col\">"
},
{
"old": "      <WishlistHeart productId={p.id} name={p.name} variant=\"card\" />\n    </li>",
"new": "      <WishlistHeart productId={p.id} name={p.name} variant=\"card\" />\n     </div>{/* patch-card-no-shake */}\n    </li>"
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
