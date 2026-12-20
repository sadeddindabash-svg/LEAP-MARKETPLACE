#!/usr/bin/env node
/* patch-phone-panels (website):
 *   - phone: the Sections and Brands panels of the bottom menu show 6 to a row;
 *   - Find parts for your car (every screen): the fields say "Brand" and "Model" (الماركة / الموديل); the labels above them are for screen readers only;
 *   - a phone held sideways: 4 product cards in a row (upright stays 2).
 *   Needs patch-big-tablet. Website only: push and deploy.
 *   node scripts/patch-phone-panels.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-phone-panels";
const FILES = [
{
"path": "apps/web-storefront/components/LoadMoreGrid.tsx",
"edits": [
{
"old": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */\n      />",
"new": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */\n      />"
}
]
},
{
"path": "apps/web-storefront/components/ProductSection.tsx",
"edits": [
{
"old": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}",
"new": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}"
}
]
},
{
"path": "apps/web-storefront/components/ModelPicker.tsx",
"edits": [
{
"old": "/** Brand, then model. Tells its parent the choice once a model is chosen, and null while it is incomplete. progressive: on a phone the model box appears once a brand is chosen. */\nexport default function ModelPicker({ idPrefix, onChange, progressive = false }: { idPrefix: string; onChange: (choice: ModelChoice | null) => void; progressive?: boolean }) {\n  const lang = useLang();",
"new": "/** Brand, then model. Tells its parent the choice once a model is chosen, and null while it is incomplete. progressive: on a phone the model box appears once a brand is chosen. */\n// patch-phone-panels: short: the fields themselves say \"Brand\" and \"Model\" (the labels above them are for screen readers only), so nothing is cut off in a narrow box\nexport default function ModelPicker({ idPrefix, onChange, progressive = false, short = false }: { idPrefix: string; onChange: (choice: ModelChoice | null) => void; progressive?: boolean; short?: boolean }) {\n  const lang = useLang();"
},
{
"old": "      <div>\n        <label htmlFor={`${idPrefix}-brand`} className=\"mb-1.5 block text-[13px] font-bold text-navy\">{t(\"picker_brand\")}</label>\n        <select id={`${idPrefix}-brand`} className={select} value={brandId} onChange={(e) => chooseBrand(e.target.value)}>\n          <option value=\"\">{t(\"picker_choose_brand\")}</option>\n          {brands.map((b) => <option key={b.id} value={b.id}>{pickName(lang, b.name, b.nameAr)}</option>)}\n        </select>\n      </div>\n      <div className={progressive && !brandId ? \"max-md:hidden\" : undefined}>\n        <label htmlFor={`${idPrefix}-model`} className=\"mb-1.5 block text-[13px] font-bold text-navy\">{t(\"picker_model\")}</label>\n        <select id={`${idPrefix}-model`} className={select} value={modelId} disabled={!brandId} onChange={(e) => chooseModel(e.target.value)}>\n          <option value=\"\">{t(\"picker_choose_model\")}</option>\n          {models.map((m) => <option key={m.id} value={m.id}>{pickName(lang, m.name, m.nameAr)}</option>)}",
"new": "      <div>\n        <label htmlFor={`${idPrefix}-brand`} className={short ? \"sr-only\" : \"mb-1.5 block text-[13px] font-bold text-navy\"}>{t(\"picker_brand\")}</label>\n        <select id={`${idPrefix}-brand`} className={select} value={brandId} onChange={(e) => chooseBrand(e.target.value)}>\n          <option value=\"\">{t(short ? \"picker_brand\" : \"picker_choose_brand\")}</option>\n          {brands.map((b) => <option key={b.id} value={b.id}>{pickName(lang, b.name, b.nameAr)}</option>)}\n        </select>\n      </div>\n      <div className={progressive && !brandId ? \"max-md:hidden\" : undefined}>\n        <label htmlFor={`${idPrefix}-model`} className={short ? \"sr-only\" : \"mb-1.5 block text-[13px] font-bold text-navy\"}>{t(\"picker_model\")}</label>\n        <select id={`${idPrefix}-model`} className={select} value={modelId} disabled={!brandId} onChange={(e) => chooseModel(e.target.value)}>\n          <option value=\"\">{t(short ? \"picker_model\" : \"picker_choose_model\")}</option>\n          {models.map((m) => <option key={m.id} value={m.id}>{pickName(lang, m.name, m.nameAr)}</option>)}"
}
]
},
{
"path": "apps/web-storefront/components/MobileTabBar.tsx",
"edits": [
{
"old": "// brand (round logo and name, 4 per line); a brand opens its parts. It closes the same ways as Sections.\ntype Brand = { id: string; name: string; q: string; photoUrl?: string | null };",
"new": "// brand (round logo and name, 4 per line); a brand opens its parts. It closes the same ways as Sections.\n// patch-phone-panels: both panels show 6 to a row (smaller tiles and names; a long name takes a second line)\ntype Brand = { id: string; name: string; q: string; photoUrl?: string | null };"
},
{
"old": "            <p className=\"mb-3 text-base font-extrabold text-ink\">{t(\"nav_sections\")}</p>\n            <ul className=\"grid grid-cols-4 gap-x-2 gap-y-3\">\n              {sections.map((s) => (\n                <li key={s.id}>\n                  <Link href={`/search?category=${encodeURIComponent(s.id)}`} onClick={() => setOpen(false)} className=\"flex flex-col items-center gap-1.5 text-center\">\n                    <PhotoBox src={s.photoUrl} className=\"aspect-square w-full\" sizes=\"90px\" />\n                    <span className=\"line-clamp-2 w-full text-[11.5px] font-bold leading-tight [overflow-wrap:anywhere]\">{s.name}</span>\n                  </Link>",
"new": "            <p className=\"mb-3 text-base font-extrabold text-ink\">{t(\"nav_sections\")}</p>\n            <ul className=\"grid grid-cols-6 gap-x-1.5 gap-y-2.5\">\n              {sections.map((s) => (\n                <li key={s.id}>\n                  <Link href={`/search?category=${encodeURIComponent(s.id)}`} onClick={() => setOpen(false)} className=\"flex flex-col items-center gap-1 text-center\">\n                    <PhotoBox src={s.photoUrl} className=\"aspect-square w-full\" sizes=\"90px\" />\n                    <span className=\"line-clamp-2 w-full text-[9.5px] font-bold leading-tight [overflow-wrap:anywhere]\">{s.name}</span>\n                  </Link>"
},
{
"old": "            <p className=\"mb-3 text-base font-extrabold text-ink\">{t(\"side_brands\")}</p>\n            <ul className=\"grid grid-cols-4 gap-x-2 gap-y-3\">\n              {brands.map((b) => (\n                <li key={b.id}>\n                  <Link href={`/search?q=${encodeURIComponent(b.q)}`} onClick={() => setBrandsOpen(false)} className=\"flex flex-col items-center gap-1.5 text-center\">\n                    <span className=\"relative grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-chalk text-[11px] font-black uppercase text-[#8696a2]\">\n                      {b.photoUrl ? <SafeImage src={resolveImageUrl(b.photoUrl)} alt=\"\" fill sizes=\"90px\" className=\"object-cover mix-blend-multiply\" unoptimized /> : b.name.slice(0, 3)}\n                    </span>\n                    <span className=\"line-clamp-2 w-full text-[11.5px] font-bold leading-tight [overflow-wrap:anywhere]\">{b.name}</span>\n                  </Link>",
"new": "            <p className=\"mb-3 text-base font-extrabold text-ink\">{t(\"side_brands\")}</p>\n            <ul className=\"grid grid-cols-6 gap-x-1.5 gap-y-2.5\">\n              {brands.map((b) => (\n                <li key={b.id}>\n                  <Link href={`/search?q=${encodeURIComponent(b.q)}`} onClick={() => setBrandsOpen(false)} className=\"flex flex-col items-center gap-1 text-center\">\n                    <span className=\"relative grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-chalk text-[9px] font-black uppercase text-[#8696a2]\">\n                      {b.photoUrl ? <SafeImage src={resolveImageUrl(b.photoUrl)} alt=\"\" fill sizes=\"90px\" className=\"object-cover mix-blend-multiply\" unoptimized /> : b.name.slice(0, 3)}\n                    </span>\n                    <span className=\"line-clamp-2 w-full text-[9.5px] font-bold leading-tight [overflow-wrap:anywhere]\">{b.name}</span>\n                  </Link>"
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": "      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 md:max-lg:mt-auto md:max-lg:min-h-10 max-md:mt-1.5 max-md:min-h-10 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">",
"new": "      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive short />      {/* patch-phone-panels: the fields say Brand and Model */}\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 md:max-lg:mt-auto md:max-lg:min-h-10 max-md:mt-1.5 max-md:min-h-10 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">"
}
]
},
{
"path": "apps/web-storefront/components/LandingView.tsx",
"edits": [
{
"old": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */\n          />",
"new": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */\n          />"
}
]
},
{
"path": "apps/web-storefront/components/LazyProductRow.tsx",
"edits": [
{
"old": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px\n",
"new": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4!\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways\n"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */}\n        </section>",
"new": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */}\n        </section>"
}
]
},
{
"path": "apps/web-storefront/app/search/page.tsx",
"edits": [
{
"old": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */\n              />",
"new": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */\n              />"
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
