#!/usr/bin/env node
/* patch-side-boxes-1280 (website): the product page side boxes (Recently viewed, Other parts for your car) show from 1280 px wide (was 1680),
 *   so on laptops too, as ONE column of tiles (was two), 150 px wide; a box taller than the screen scrolls inside. Between 1280 and about
 *   1510 px the product page is a little narrower to make room for them; wider, the page is its full width. Under 1280 px: nothing, as before.
 *   Needs patch-product-side-boxes first.   node scripts/patch-side-boxes-1280.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-side-boxes-1280";
const FILES = [
{
"path": "apps/web-storefront/components/ProductSideBoxes.test.tsx",
"edits": [
{
"old": "  });\n  it(\"CRITICAL: a smaller screen: nothing is drawn and nothing is asked for (the page is still remembered)\", async () => {",
"new": "  });\n  it(\"from 1280 px wide, one column of tiles (patch-side-boxes-1280)\", async () => {\n    const asked: string[] = [];\n    window.matchMedia = ((q: string) => { asked.push(q); return { matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} }; }) as unknown as typeof window.matchMedia;\n    show();\n    const right = await screen.findByTestId(\"rail-for-car\");\n    expect(asked).toContain(\"(min-width: 1280px)\");\n    expect(right.querySelector(\"ul\")!.className).toContain(\"grid-cols-1\");\n    expect(screen.getByTestId(\"rail-right\").className).toContain(\"w-[150px]\");\n  });\n  it(\"CRITICAL: a smaller screen: nothing is drawn and nothing is asked for (the page is still remembered)\", async () => {"
}
]
},
{
"path": "apps/web-storefront/components/ProductSideBoxes.tsx",
"edits": [
{
"old": "// patch-product-side-boxes (design 3, navy photo tiles, confirmed with the person via mockup): in the empty side spaces of a product page, on wide\n// screens only (nothing on smaller screens). Left: \"Recently viewed\" (kept in this browser). Right: \"Other parts for your NETA U\" (or for this\n// part's own car). 3 rows of 2 tiles at most; a box with nothing to show is not drawn. Both stay in view while the page scrolls.",
"new": "// patch-product-side-boxes (design 3, navy photo tiles, confirmed with the person via mockup): in the empty side spaces of a product page, on wide\n// screens only (nothing on smaller screens; patch-side-boxes-1280: from 1280 px, one column of tiles, 150 px wide, scrolls inside when taller than the screen). Left: \"Recently viewed\" (kept in this browser). Right: \"Other parts for your NETA U\" (or for this\n// part's own car). 3 rows of 2 tiles at most; a box with nothing to show is not drawn. Both stay in view while the page scrolls."
},
{
"old": "      <h2 className=\"mb-2 text-[14px] font-extrabold leading-snug\"><bdi>{title}</bdi></h2>\n      <ul className=\"grid grid-cols-2 gap-2\">\n        {items.map((p) => {\n          const name = p.fitTitle?.name || p.name;\n          return (\n            <li key={p.id} className=\"relative\">\n              <Link href={`/products/${p.id}`} className=\"block rounded-[11px] border border-white/10 bg-white/[0.06] p-1.5 transition-colors hover:border-[#F9B317]\">\n                <span className=\"relative mb-1 block aspect-square overflow-hidden rounded-lg bg-[#16425b]\">\n                  {p.images[0] && <SafeImage src={resolveImageUrl(p.images[0])} alt=\"\" fill sizes=\"100px\" className=\"object-cover\" unoptimized />}\n                </span>\n                <span className=\"line-clamp-2 min-h-[28px] text-[11px] font-bold leading-[14px]\">{name}</span>\n                <Price usd={p.price} className=\"text-[13px] font-black text-[#F9B317]\" />",
"new": "      <h2 className=\"mb-2 text-[14px] font-extrabold leading-snug\"><bdi>{title}</bdi></h2>\n      <ul className=\"grid grid-cols-1 gap-2\">{/* patch-side-boxes-1280: one column */}\n        {items.map((p) => {\n          const name = p.fitTitle?.name || p.name;\n          return (\n            <li key={p.id} className=\"relative\">\n              <Link href={`/products/${p.id}`} className=\"block rounded-[11px] border border-white/10 bg-white/[0.06] p-1.5 transition-colors hover:border-[#F9B317]\">\n                <span className=\"relative mb-1 block aspect-[4/3] overflow-hidden rounded-lg bg-[#16425b]\">\n                  {p.images[0] && <SafeImage src={resolveImageUrl(p.images[0])} alt=\"\" fill sizes=\"100px\" className=\"object-cover\" unoptimized />}\n                </span>\n                <span className=\"line-clamp-2 min-h-[28px] text-[11.5px] font-bold leading-[14px]\">{name}</span>\n                <Price usd={p.price} className=\"text-[13px] font-black text-[#F9B317]\" />"
},
{
"old": "      {recent.length > 0 && (\n        <aside className=\"absolute inset-y-0 end-full me-5 w-[220px]\" data-testid=\"rail-left\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)]\">\n            <Box testid=\"rail-recent\" title={t(\"rails_recent\")} items={recent} add={false}\n              footer={<button type=\"button\" onClick={() => { clearRecent(); setRecent([]); }} className=\"underline-offset-4 hover:underline\">{t(\"rails_clear\")}</button>} />\n          </div>\n        </aside>\n      )}\n      {forCar && forCar.items.length > 0 && (\n        <aside className=\"absolute inset-y-0 start-full ms-5 w-[220px]\" data-testid=\"rail-right\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)]\">\n            <Box testid=\"rail-for-car\" title={forCar.mine ? t(\"rails_for_your\", { car }) : t(\"rails_for_car\", { car })} items={forCar.items} add",
"new": "      {recent.length > 0 && (\n        <aside className=\"absolute inset-y-0 end-full me-4 w-[150px]\" data-testid=\"rail-left\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]\">\n            <Box testid=\"rail-recent\" title={t(\"rails_recent\")} items={recent} add={false}\n              footer={<button type=\"button\" onClick={() => { clearRecent(); setRecent([]); }} className=\"underline-offset-4 hover:underline\">{t(\"rails_clear\")}</button>} />\n          </div>\n        </aside>\n      )}\n      {forCar && forCar.items.length > 0 && (\n        <aside className=\"absolute inset-y-0 start-full ms-4 w-[150px]\" data-testid=\"rail-right\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]\">\n            <Box testid=\"rail-for-car\" title={forCar.mine ? t(\"rails_for_your\", { car }) : t(\"rails_for_car\", { car })} items={forCar.items} add"
}
]
},
{
"path": "apps/web-storefront/app/products/[id]/page.tsx",
"edits": [
{
"old": "  return (\n    <div className=\"relative mx-auto max-w-6xl px-3 py-3 sm:px-4 sm:py-4 lg:px-6\">{/* patch-product-side-boxes: relative, for the boxes in the side spaces */}\n      <ProductSideBoxes productId={product.id} />",
"new": "  return (\n    <div className=\"relative mx-auto max-w-6xl px-3 py-3 sm:px-4 sm:py-4 lg:px-6 min-[1280px]:max-w-[min(72rem,calc(100vw-356px))]\">{/* patch-product-side-boxes: relative, for the boxes in the side spaces; patch-side-boxes-1280: from 1280 px the page leaves 178 px each side for them */}\n      <ProductSideBoxes productId={product.id} />"
}
]
},
{
"path": "apps/web-storefront/lib/productSideBoxes.ts",
"edits": [
{
"old": "const KEEP = 20;\n/** The side spaces are there from this width (the page is 1152 px; two 220 px boxes and their gaps need about 1680 px). */\nexport const SIDE_RAILS_MEDIA = \"(min-width: 1680px)\";\n",
"new": "const KEEP = 20;\n/** The boxes show from this width (patch-side-boxes-1280: was 1680). Between 1280 and about 1510 px the page is made a little narrower for them\n * (app/products/[id]/page.tsx); wider, the page is its full 1152 px and the boxes sit in the free space. */\nexport const SIDE_RAILS_MEDIA = \"(min-width: 1280px)\";\n"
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
