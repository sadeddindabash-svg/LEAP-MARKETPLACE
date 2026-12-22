#!/usr/bin/env node
/* patch-brand-links (storefront): a car brand chosen from the home page (the side rail, the tiles, "Car brands") or the phone menu opens its
 *   parts with that brand chosen in the Brand filter (?brandId=), instead of a word search for the brand's name (?q=GAC) that left the
 *   filter on "All brands". The model filter then lists that brand's models.   node scripts/patch-brand-links.js --write
 */
const DONE = 'Then commit, push and deploy (no migration).';
const M = "patch-brand-links";
const FILES = [
{
"path": "apps/web-storefront/components/MobileTabBar.tsx",
"edits": [
{
"old": "                <li key={b.id}>\n                  <Link href={`/search?q=${encodeURIComponent(b.q)}`} onClick={() => setBrandsOpen(false)} className=\"flex flex-col items-center gap-1 text-center\">\n                    <span className=\"relative grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-chalk text-[9px] font-black uppercase text-[#8696a2]\">",
"new": "                <li key={b.id}>\n                  <Link href={`/search?brandId=${encodeURIComponent(b.id)}`}      /* patch-brand-links: the Brand filter shows the brand */ onClick={() => setBrandsOpen(false)} className=\"flex flex-col items-center gap-1 text-center\">\n                    <span className=\"relative grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-chalk text-[9px] font-black uppercase text-[#8696a2]\">"
}
]
},
{
"path": "apps/web-storefront/app/pages-i18n.test.tsx",
"edits": [
{
"old": "    expect(screen.getByRole(\"link\", { name: \"Brake System\" }).getAttribute(\"href\")).toBe(\"/search?category=brake\");\n    expect(screen.getByRole(\"link\", { name: \"BYD\" }).getAttribute(\"href\")).toBe(\"/search?q=BYD\");\n    expect(screen.getAllByText(/Delivery: Oct\\. 29/).length).toBe(2);",
"new": "    expect(screen.getByRole(\"link\", { name: \"Brake System\" }).getAttribute(\"href\")).toBe(\"/search?category=brake\");\n    expect(screen.getByRole(\"link\", { name: \"BYD\" }).getAttribute(\"href\")).toBe(\"/search?brandId=b1\");      // patch-brand-links: the Brand filter shows BYD\n    expect(screen.getAllByText(/Delivery: Oct\\. 29/).length).toBe(2);"
}
]
},
{
"path": "apps/web-storefront/app/homeTiles.test.tsx",
"edits": [
{
"old": "  it(\"is a grid of round photos: 3 per row on a phone, 5 on a tablet, 10 on a wide screen (9 brands and More), each a link to the brand's parts\", async () => {\n    m.brands.current = Array.from({ length: 6 }, (_, i) => brand(i, `/uploads/b${i}.png`)); await show(); const tiles = screen.getAllByTestId(\"brand-tile\"); expect(tiles).toHaveLength(6); expect(tiles[0].getAttribute(\"href\")).toBe(\"/search?q=Brand%200\");\n    const ul = tiles[0].closest(\"ul\")!; for (const c of [\"grid-cols-4\", \"md:grid-cols-5\", \"xl:grid-cols-10\"]) expect(ul.className.split(\" \"), c).toContain(c);",
"new": "  it(\"is a grid of round photos: 3 per row on a phone, 5 on a tablet, 10 on a wide screen (9 brands and More), each a link to the brand's parts\", async () => {\n    m.brands.current = Array.from({ length: 6 }, (_, i) => brand(i, `/uploads/b${i}.png`)); await show(); const tiles = screen.getAllByTestId(\"brand-tile\"); expect(tiles).toHaveLength(6); expect(tiles[0].getAttribute(\"href\")).toBe(\"/search?brandId=b0\");      // patch-brand-links\n    const ul = tiles[0].closest(\"ul\")!; for (const c of [\"grid-cols-4\", \"md:grid-cols-5\", \"xl:grid-cols-10\"]) expect(ul.className.split(\" \"), c).toContain(c);"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "import type { Metadata } from \"next\";",
"new": "// patch-brand-links: a brand opens its parts with the brand chosen in the Brand filter (?brandId=), not as a word search (?q=)\nimport type { Metadata } from \"next\";"
},
{
"old": "      <SideRails\n        brands={brands.map((b) => ({ id: String(b.id), href: `/search?q=${encodeURIComponent(b.name)}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}\n        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}",
"new": "      <SideRails\n        brands={brands.map((b) => ({ id: String(b.id), href: `/search?brandId=${encodeURIComponent(String(b.id))}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}\n        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}"
},
{
"old": "      <TabletTileBoxes\n        brands={brands.map((b) => ({ id: String(b.id), href: `/search?q=${encodeURIComponent(b.name)}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}\n        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}",
"new": "      <TabletTileBoxes\n        brands={brands.map((b) => ({ id: String(b.id), href: `/search?brandId=${encodeURIComponent(String(b.id))}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}\n        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}"
},
{
"old": "          <TileRow phoneSlide variant=\"round\" defaultColumns={6} maxCollapsed={9} phoneCollapsed={7} tabletCollapsed={13} gridClassName=\"grid grid-cols-4 gap-x-1.5 gap-y-3 md:grid-cols-5 md:gap-x-4 md:gap-y-4 xl:grid-cols-10 md:max-lg:grid-cols-7 md:max-lg:gap-x-2\" moreLabel={t(lang, \"more_brands\")} fewerLabel={t(lang, \"show_fewer\")}>\n            {brands.map((b) => <BrandTile key={b.id} href={`/search?q=${encodeURIComponent(b.name)}`} name={pickName(lang, b.name, b.nameAr)} photo={b.photoUrl} />)}\n          </TileRow>",
"new": "          <TileRow phoneSlide variant=\"round\" defaultColumns={6} maxCollapsed={9} phoneCollapsed={7} tabletCollapsed={13} gridClassName=\"grid grid-cols-4 gap-x-1.5 gap-y-3 md:grid-cols-5 md:gap-x-4 md:gap-y-4 xl:grid-cols-10 md:max-lg:grid-cols-7 md:max-lg:gap-x-2\" moreLabel={t(lang, \"more_brands\")} fewerLabel={t(lang, \"show_fewer\")}>\n            {brands.map((b) => <BrandTile key={b.id} href={`/search?brandId=${encodeURIComponent(String(b.id))}`} name={pickName(lang, b.name, b.nameAr)} photo={b.photoUrl} />)}\n          </TileRow>"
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
