#!/usr/bin/env node
/* patch-big-tablet (website, screens 1024-1279 px: a large tablet upright, or a small laptop):
 *   - Sell on Leap in the thin top line after Support (on a phone too, where it was before Support); Get a quotation ends the white menu row;
 *   - "LEAP Auto Parts" on one line; Account, Wishlist, Notifications and Cart closer together;
 *   - brands and sections: the two boxes of 4 icons and More (floating panel), not the rows;
 *   - scrolling: only the logo and search row stays at the top;
 *   - product cards: 4 in a row.
 *   Needs patch-more-panel. Website only: push and deploy.
 *   node scripts/patch-big-tablet.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-big-tablet";
const FILES = [
{
"path": "apps/web-storefront/components/TabletPinnedSearch.tsx",
"edits": [
{
"old": "\nconst TABLET = \"(min-width: 768px) and (max-width: 1023.98px)\";\n",
"new": "\nconst TABLET = \"(min-width: 768px) and (max-width: 1279.98px)\";      // patch-big-tablet: also 1024-1279 px\n"
},
{
"old": "  return (\n    <div ref={place} data-testid=\"tablet-search-place\" className=\"contents md:max-lg:col-span-2 md:max-lg:block\" style={pinned && height ? { height } : undefined}>\n      <div\n        ref={row}\n        data-pinned={pinned ? \"true\" : undefined}\n        className={`contents md:max-lg:grid md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:items-center md:max-lg:gap-x-3 ${pinned ? \"md:max-lg:fixed md:max-lg:inset-x-0 md:max-lg:top-0 md:max-lg:z-40 md:max-lg:bg-navy md:max-lg:px-8 md:max-lg:py-2 md:max-lg:shadow-[0_6px_18px_rgba(11,49,70,0.3)]\" : \"\"}`}\n      >",
"new": "  return (\n    <div ref={place} data-testid=\"tablet-search-place\" className=\"contents md:max-lg:col-span-2 md:max-lg:block lg:max-xl:col-span-2 lg:max-xl:block\" style={pinned && height ? { height } : undefined}>\n      <div\n        ref={row}\n        data-pinned={pinned ? \"true\" : undefined}\n        className={`contents md:max-lg:grid md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:items-center md:max-lg:gap-x-3 lg:max-xl:grid lg:max-xl:grid-cols-[auto_minmax(0,1fr)] lg:max-xl:items-center lg:max-xl:gap-x-6 ${pinned ? \"md:max-lg:fixed md:max-lg:inset-x-0 md:max-lg:top-0 md:max-lg:z-40 md:max-lg:bg-navy md:max-lg:px-8 md:max-lg:py-2 md:max-lg:shadow-[0_6px_18px_rgba(11,49,70,0.3)] lg:max-xl:fixed lg:max-xl:inset-x-0 lg:max-xl:top-0 lg:max-xl:z-40 lg:max-xl:bg-navy lg:max-xl:px-8 lg:max-xl:py-2 lg:max-xl:shadow-[0_6px_18px_rgba(11,49,70,0.3)]\" : \"\"}`}\n      >"
}
]
},
{
"path": "apps/web-storefront/components/LoadMoreGrid.tsx",
"edits": [
{
"old": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */\n      />",
"new": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */\n      />"
}
]
},
{
"path": "apps/web-storefront/components/ProductSection.tsx",
"edits": [
{
"old": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}",
"new": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}"
}
]
},
{
"path": "apps/web-storefront/components/SellOnLeap.tsx",
"edits": [
{
"old": "const LOOK = {\n  menu: \"ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep lg:flex\",\n  tablet: \"hidden min-h-[30px] shrink-0 items-center gap-2 rounded-[9px] bg-navy px-2.5 text-[12.5px] font-extrabold text-white hover:bg-navy-deep md:max-lg:flex\",      // patch-tablet-home: beside \"Shopping for\"\n  phone: \"flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:hidden\",\n} as const;",
"new": "const LOOK = {\n  menu: \"ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep xl:flex\",      // patch-big-tablet: 1280 px and up (1024-1279: the thin top line)\n  tablet: \"hidden min-h-[30px] shrink-0 items-center gap-2 rounded-[9px] bg-navy px-2.5 text-[12.5px] font-extrabold text-white hover:bg-navy-deep md:max-lg:flex\",      // patch-tablet-home: beside \"Shopping for\"\n  phone: \"flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:max-lg:hidden lg:text-[12.5px] xl:hidden\",      // patch-big-tablet: also on a 1024-1279 px screen\n} as const;"
}
]
},
{
"path": "apps/web-storefront/components/SiteHeader.tsx",
"edits": [
{
"old": "    // It stays on top while the page scrolls (from the large screen up): its top is minus the thin line's height, so that line scrolls away and the rest stays (HeaderPin).\n    <header data-pin=\"\" className=\"group z-40 max-md:sticky max-md:top-[calc(-1*var(--topbar-h,36px))] lg:sticky lg:top-[calc(-1*var(--topbar-h,36px))] lg:transition-shadow lg:data-[scrolled=true]:shadow-[0_6px_18px_rgba(11,49,70,0.22)]\">\n      <HeaderPin />",
"new": "    // It stays on top while the page scrolls (from the large screen up): its top is minus the thin line's height, so that line scrolls away and the rest stays (HeaderPin).\n    <header data-pin=\"\" className=\"group z-40 max-md:sticky max-md:top-[calc(-1*var(--topbar-h,36px))] lg:sticky lg:top-[calc(-1*var(--topbar-h,36px))] lg:max-xl:static lg:transition-shadow lg:data-[scrolled=true]:shadow-[0_6px_18px_rgba(11,49,70,0.22)]\">\n      <HeaderPin />"
},
{
"old": "          <span className=\"flex items-center gap-5\">\n            <SellOnLeap lang={lang} where=\"phone\" />      {/* patch-sell-on-leap: a phone has no menu row */}\n            <Link href=\"/support\" className=\"hover:underline\">{t(lang, \"support\")}</Link>\n            <CurrencySwitcher />",
"new": "          <span className=\"flex items-center gap-5\">\n            <Link href=\"/support\" className=\"hover:underline\">{t(lang, \"support\")}</Link>\n            <SellOnLeap lang={lang} where=\"phone\" />      {/* patch-sell-on-leap; patch-big-tablet: after Support, on a phone and on a 1024-1279 px screen */}\n            <CurrencySwitcher />"
},
{
"old": "              <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n              <span className=\"max-md:sr-only\">{/* patch-tablet-line: the words are back on a tablet */}{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>\n            </Link>",
"new": "              <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n              <span className=\"whitespace-nowrap max-md:sr-only\">{/* patch-tablet-line: the words are back on a tablet; patch-big-tablet: on one line */}{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>\n            </Link>"
},
{
"old": "          {/* patch-shorter-bars: on a computer each label sits beside its icon (not under it), and the number sits on the icon */}\n          <nav aria-label={t(lang, \"account_menu\")} className=\"flex items-center justify-end gap-1 max-md:gap-0 max-md:[&>a>span:not([class])]:sr-only lg:[&_.flex-col]:min-h-10 lg:[&_.flex-col]:flex-row lg:[&_.flex-col]:gap-1.5 lg:[&_.flex-col]:px-2.5 lg:[&_.flex-col>.absolute]:-top-1.5 lg:[&_.flex-col>.absolute]:start-4 lg:[&_.flex-col>.absolute]:end-auto\">\n            {/* Get a quotation, car first (a phone: the gold icon) */}\n            <Link href=\"/quotations/new\" aria-label={t(lang, \"get_quotation\")} className=\"me-1 flex min-h-10 items-center lg:min-h-[38px] gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0 md:max-lg:hidden\">      {/* patch-tablet-line: on a tablet it is in the line under the menu */}\n              <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>",
"new": "          {/* patch-shorter-bars: on a computer each label sits beside its icon (not under it), and the number sits on the icon */}\n          <nav aria-label={t(lang, \"account_menu\")} className=\"flex items-center justify-end gap-1 max-md:gap-0 max-md:[&>a>span:not([class])]:sr-only lg:[&_.flex-col]:min-h-10 lg:[&_.flex-col]:flex-row lg:[&_.flex-col]:gap-1.5 lg:[&_.flex-col]:px-2.5 lg:max-xl:gap-0 lg:max-xl:[&_.flex-col]:gap-1 lg:max-xl:[&_.flex-col]:px-1.5 lg:[&_.flex-col>.absolute]:-top-1.5 lg:[&_.flex-col>.absolute]:start-4 lg:[&_.flex-col>.absolute]:end-auto\">\n            {/* Get a quotation, car first (a phone: the gold icon) */}\n            <Link href=\"/quotations/new\" aria-label={t(lang, \"get_quotation\")} className=\"me-1 flex min-h-10 items-center lg:min-h-[38px] gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0 md:max-lg:hidden lg:max-xl:hidden\">      {/* patch-tablet-line: on a tablet it is in the line under the menu */}\n              <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>"
},
{
"old": "          <SellOnLeap lang={lang} where=\"menu\" />      {/* patch-sell-on-leap: the end of the menu row */}\n        </div>",
"new": "          <SellOnLeap lang={lang} where=\"menu\" />      {/* patch-sell-on-leap: the end of the menu row */}\n          {/* patch-big-tablet: at 1024-1279 px Get a quotation ends the menu row (Sell on Leap is in the thin top line there) */}\n          <Link href=\"/quotations/new\" className=\"ms-3 hidden min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-[13px] font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.35)] hover:brightness-105 lg:max-xl:flex\">\n            <svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>\n            {t(lang, \"get_quotation\")}\n          </Link>\n        </div>"
}
]
},
{
"path": "apps/web-storefront/components/LandingView.tsx",
"edits": [
{
"old": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */\n          />",
"new": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */\n          />"
}
]
},
{
"path": "apps/web-storefront/components/TabletTileBoxes.tsx",
"edits": [
{
"old": "  return (\n    <section data-testid=\"tablet-tile-boxes\" aria-label={`${brandsTitle} · ${sectionsTitle}`} className=\"mx-auto hidden max-w-7xl grid-cols-2 items-start gap-3.5 px-8 pt-4 md:max-lg:grid\">\n      {brands.length > 0 && <Box testId=\"tablet-brands\" title={brandsTitle} items={brands} round moreLabel={moreLabel} closeLabel={fewerLabel} />}",
"new": "  return (\n    <section data-testid=\"tablet-tile-boxes\" aria-label={`${brandsTitle} · ${sectionsTitle}`} className=\"mx-auto hidden max-w-7xl grid-cols-2 items-start gap-3.5 px-8 pt-4 md:max-lg:grid lg:max-xl:grid lg:max-xl:gap-5 lg:max-xl:pt-5\">      {/* patch-big-tablet: also on a 1024-1279 px screen */}\n      {brands.length > 0 && <Box testId=\"tablet-brands\" title={brandsTitle} items={brands} round moreLabel={moreLabel} closeLabel={fewerLabel} />}"
}
]
},
{
"path": "apps/web-storefront/components/LazyProductRow.tsx",
"edits": [
{
"old": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet\n",
"new": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px\n"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "      )}\n      {/* patch-more-panel: on a phone the brands and sections rows are not shown (they are in the bottom menu: Sections and Brands) */}",
"new": "      )}\n      {/* patch-big-tablet: at 1024-1279 px the two boxes are used too (TabletTileBoxes) and the rows are hidden */}\n      {/* patch-more-panel: on a phone the brands and sections rows are not shown (they are in the bottom menu: Sections and Brands) */}"
},
{
"old": "      {categories.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 max-md:hidden md:max-lg:hidden min-[1440px]:hidden\" aria-labelledby=\"home-sections\">      {/* patch-side-rails: 1440 px and up, the sections are a column beside the page */}\n          {/* a phone: no title over the sliding sections (it stays for screen readers) */}",
"new": "      {categories.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 max-md:hidden md:max-lg:hidden lg:max-xl:hidden min-[1440px]:hidden\" aria-labelledby=\"home-sections\">      {/* patch-side-rails: 1440 px and up, the sections are a column beside the page */}\n          {/* a phone: no title over the sliding sections (it stays for screen readers) */}"
},
{
"old": "      {brands.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 max-md:hidden md:max-lg:hidden min-[1440px]:hidden\" aria-labelledby=\"home-brands\">      {/* patch-side-rails: 1440 px and up, the brands are a column beside the page */}\n          {/* a phone: no title over the sliding brands (it stays for screen readers) */}",
"new": "      {brands.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 max-md:hidden md:max-lg:hidden lg:max-xl:hidden min-[1440px]:hidden\" aria-labelledby=\"home-brands\">      {/* patch-side-rails: 1440 px and up, the brands are a column beside the page */}\n          {/* a phone: no title over the sliding brands (it stays for screen readers) */}"
},
{
"old": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */}\n        </section>",
"new": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */}\n        </section>"
}
]
},
{
"path": "apps/web-storefront/app/search/page.tsx",
"edits": [
{
"old": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */\n              />",
"new": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px */\n              />"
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
