#!/usr/bin/env node
/* patch-tablet-home (website):
 *   - Sell on Leap: no store icon (every screen); on a tablet it sits at the end of the white "Shopping for" line (not in the navy bar).
 *   Tablet only (768-1023 px), the computer and the phone are unchanged:
 *   - the header shows the logo without its words, so the search is wider; the "Shopping for" line is shorter (44 px);
 *   - home: the banner 150 px across, then the numbers and Find parts side by side (170 px); then two boxes side by side, brands and sections,
 *     2 rows of 4 (seven icons and "More", which opens the rest); the old brand and section rows are not shown on a tablet;
 *   - product cards: 4 in a row (home, search, landing pages, product sections, the rows under a part).
 *   Needs patch-sell-on-leap. Website only: push and deploy.
 *   node scripts/patch-tablet-home.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-tablet-home";
const FILES = [
{
"path": "apps/web-storefront/components/HomeBanner.tsx",
"edits": [
{
"old": "      data-testid=\"home-banner\"\n      className=\"group relative aspect-[5/2] w-full touch-pan-y select-none overflow-hidden rounded-[14px] bg-line lg:aspect-auto lg:h-full lg:min-h-0\"      /* patch-hero-row: as tall as its row (200 px) */\n      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}",
"new": "      data-testid=\"home-banner\"\n      className=\"group relative aspect-[5/2] w-full touch-pan-y select-none overflow-hidden rounded-[14px] bg-line lg:aspect-auto lg:h-full lg:min-h-0 md:max-lg:col-span-2 md:max-lg:aspect-auto md:max-lg:h-[150px]\"      /* patch-tablet-home: 150 px high and across on a tablet */      /* patch-hero-row: as tall as its row (200 px) */\n      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}"
}
]
},
{
"path": "apps/web-storefront/components/StatTile.tsx",
"edits": [
{
"old": " */\nexport default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {\n  return (\n    <li data-testid=\"stat-tile\" className=\"group relative flex h-[78px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:odd:before:hidden [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-t [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:lg:h-auto [[data-testid=stat-ribbon].grid-rows-2_&]:px-5\">\n      {picture && (",
"new": " */\n// patch-tablet-home: in the 2 x 2 block the tiles fill its height from the tablet up (it was the computer only)\nexport default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {\n  return (\n    <li data-testid=\"stat-tile\" className=\"group relative flex h-[78px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:odd:before:hidden [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-t [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:md:h-auto [[data-testid=stat-ribbon].grid-rows-2_&]:px-5\">\n      {picture && ("
}
]
},
{
"path": "apps/web-storefront/components/LoadMoreGrid.tsx",
"edits": [
{
"old": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */\n      />",
"new": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home: 4 cards in a row on a tablet */\n      />"
}
]
},
{
"path": "apps/web-storefront/components/ProductSection.tsx",
"edits": [
{
"old": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 lg:grid-cols-5 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}",
"new": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home: 4 cards in a row on a tablet */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}"
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": "  return (\n    <div data-testid=\"hero-picker\" className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>\n        {t(\"picker_title\")}\n      </h2>\n      {/* patch-hero-row: on a computer the box is 200 px: less space, 42 px boxes, the button at the foot */}\n      <form\n        className=\"lg:flex lg:flex-1 lg:flex-col\"\n        onSubmit={(e) => {\n          e.preventDefault();\n          if (choice) router.push(modelSearchHref(choice));\n        }}\n      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 max-md:mt-2.5 max-md:min-h-[46px] rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>",
"new": "  return (\n    <div data-testid=\"hero-picker\" className=\"md:max-lg:flex md:max-lg:h-[170px] md:max-lg:flex-col md:max-lg:p-3.5 md:max-lg:[&_label]:mb-0.5 md:max-lg:[&_label]:text-xs md:max-lg:[&_select]:min-h-[38px] md:max-lg:[&_select]:text-sm rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold md:max-lg:mb-1.5 md:max-lg:text-base lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>\n        {t(\"picker_title\")}\n      </h2>\n      {/* patch-hero-row: on a computer the box is 200 px: less space, 42 px boxes, the button at the foot */}\n      <form\n        className=\"lg:flex lg:flex-1 lg:flex-col md:max-lg:flex md:max-lg:flex-1 md:max-lg:flex-col\"      /* patch-tablet-home: 170 px high beside the numbers on a tablet */\n        onSubmit={(e) => {\n          e.preventDefault();\n          if (choice) router.push(modelSearchHref(choice));\n        }}\n      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 md:max-lg:mt-auto md:max-lg:min-h-10 max-md:mt-2.5 max-md:min-h-[46px] rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>"
}
]
},
{
"path": "apps/web-storefront/components/SellOnLeap.tsx",
"edits": [
{
"old": " * Three places, one per screen size: the end of the white menu row (computer), the end of the navy bar's Home / Products / Sections (tablet),\n * a small gold link in the thin top line (phone). */\nimport { t, type Lang } from \"@/lib/i18n\";\n\nexport const SUPPLIER_PORTAL_URL = (process.env.NEXT_PUBLIC_SUPPLIER_PORTAL_URL || \"https://supplier.leapautoparts.com\").replace(/\\/+$/, \"\") + \"/\";\n\nconst Store = ({ size }: { size: number }) => (\n  <svg aria-hidden=\"true\" width={size} height={size} viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.1\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"shrink-0 text-signal\"><path d=\"M3 9l1.5-5h15L21 9\" /><path d=\"M4 9v11h16V9\" /><path d=\"M3 9h18\" /><path d=\"M9 20v-6h6v6\" /></svg>\n);\n\nconst LOOK = {\n  menu: \"ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep lg:flex\",\n  tablet: \"ms-auto flex min-h-[34px] items-center gap-2 rounded-[9px] border border-white/15 bg-white/10 px-2.5 text-[13px] font-extrabold text-white hover:bg-white/15\",\n  phone: \"flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:hidden\",\n} as const;\n\nexport default function SellOnLeap({ lang, where }: { lang: Lang; where: keyof typeof LOOK }) {\n  return (\n    <a href={SUPPLIER_PORTAL_URL} target=\"_blank\" rel=\"noopener\" data-testid={`sell-on-leap-${where}`} className={LOOK[where]}>\n      <Store size={where === \"phone\" ? 14 : 17} />\n      <span className=\"whitespace-nowrap\">{t(lang, \"sell_on_leap\")}</span>",
"new": " * Three places, one per screen size: the end of the white menu row (computer), the end of the navy bar's Home / Products / Sections (tablet),\n * a small gold link in the thin top line (phone). patch-tablet-home: on a tablet it is at the end of the white \"Shopping for\" line. */\nimport { t, type Lang } from \"@/lib/i18n\";\n\nexport const SUPPLIER_PORTAL_URL = (process.env.NEXT_PUBLIC_SUPPLIER_PORTAL_URL || \"https://supplier.leapautoparts.com\").replace(/\\/+$/, \"\") + \"/\";\n\n/* patch-tablet-home: no store icon any more (on every screen) */\n\nconst LOOK = {\n  menu: \"ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep lg:flex\",\n  tablet: \"hidden min-h-[30px] shrink-0 items-center gap-2 rounded-[9px] bg-navy px-2.5 text-[12.5px] font-extrabold text-white hover:bg-navy-deep md:max-lg:flex\",      // patch-tablet-home: beside \"Shopping for\"\n  phone: \"flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:hidden\",\n} as const;\n\nexport default function SellOnLeap({ lang, where }: { lang: Lang; where: keyof typeof LOOK }) {\n  return (\n    <a href={SUPPLIER_PORTAL_URL} target=\"_blank\" rel=\"noopener\" data-testid={`sell-on-leap-${where}`} className={LOOK[where]}>\n      <span className=\"whitespace-nowrap\">{t(lang, \"sell_on_leap\")}</span>"
}
]
},
{
"path": "apps/web-storefront/components/SiteHeader.tsx",
"edits": [
{
"old": "            <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n            <span className=\"max-md:sr-only\">{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>\n          </Link>",
"new": "            <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n            <span className=\"max-md:sr-only md:max-lg:sr-only\">{/* patch-tablet-home: a tablet shows the logo only, so the search is wider */}{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>\n          </Link>"
},
{
"old": "            </NavDropdown>\n            <SellOnLeap lang={lang} where=\"tablet\" />      {/* patch-sell-on-leap: the tablet's menu is here */}\n          </div>",
"new": "            </NavDropdown>\n          </div>"
},
{
"old": "      </nav>\n      <VehicleBar where=\"row\" />\n      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} />",
"new": "      </nav>\n      <VehicleBar where=\"row\" after={<SellOnLeap lang={lang} where=\"tablet\" />} />      {/* patch-tablet-home: Sell on Leap beside \"Shopping for\" (tablet) */}\n      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} />"
}
]
},
{
"path": "apps/web-storefront/components/LandingView.tsx",
"edits": [
{
"old": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */\n          />",
"new": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home: 4 cards in a row on a tablet */\n          />"
}
]
},
{
"path": "apps/web-storefront/components/TabletTileBoxes.tsx",
"create": "\"use client\";\n\n/* patch-tablet-home: on a tablet (768-1023 px) the home page's brands and sections are two boxes side by side, each with 2 rows of 4: seven icons\n * and a \"More\" that opens the rest in the same box (and \"Show fewer\" closes it). Not drawn on a phone or a computer (they keep their own rows). */\n\nimport { useState } from \"react\";\nimport Link from \"@/components/LocLink\";\nimport SafeImage from \"@/components/SafeImage\";\nimport PhotoBox from \"@/components/PhotoBox\";\nimport { resolveImageUrl } from \"@/lib/api\";\nimport type { RailItem } from \"./SideRails\";\n\nconst SHOWN = 7;\n\nfunction Box({ title, items, round, moreLabel, fewerLabel, testId }: { title: string; items: RailItem[]; round: boolean; moreLabel: string; fewerLabel: string; testId: string }) {\n  const [open, setOpen] = useState(false);\n  const list = open ? items : items.slice(0, SHOWN);\n  const icon = \"size-[52px]\";\n  return (\n    <div data-testid={testId} className=\"rounded-2xl border border-line bg-white px-3 pb-3 pt-2.5\">\n      <h2 className=\"mb-2 text-[14px] font-bold\">{title}</h2>\n      <ul className=\"grid grid-cols-4 gap-x-1.5 gap-y-2\">\n        {list.map((it) => (\n          <li key={it.id} className=\"min-w-0\">\n            <Link href={it.href} className=\"group flex flex-col items-center gap-1 text-center\">\n              {round ? (\n                <span className={`relative grid ${icon} place-items-center overflow-hidden rounded-full border-[1.5px] border-transparent bg-chalk text-[#8696a2] group-hover:border-signal`}>\n                  {it.photo ? <SafeImage src={resolveImageUrl(it.photo)} alt=\"\" fill sizes=\"52px\" className=\"object-cover mix-blend-multiply\" unoptimized /> : <span className=\"text-[11px] font-black uppercase\">{it.name.slice(0, 3)}</span>}\n                </span>\n              ) : <PhotoBox src={it.photo} className={icon} sizes=\"52px\" />}\n              <span title={it.name} className=\"block w-full truncate text-[11px] font-bold leading-tight\">{it.name}</span>\n            </Link>\n          </li>\n        ))}\n        {items.length > SHOWN && (\n          <li className=\"min-w-0\">\n            <button type=\"button\" aria-expanded={open} onClick={() => setOpen((v) => !v)} className=\"flex w-full flex-col items-center gap-1 text-center\">\n              <span className={`grid ${icon} place-items-center rounded-full border-[1.5px] border-dashed border-line text-lg font-bold text-muted`}>{open ? \"−\" : \"⋯\"}</span>\n              <span className=\"block w-full truncate text-[11px] font-bold leading-tight text-muted\">{open ? fewerLabel : moreLabel}</span>\n            </button>\n          </li>\n        )}\n      </ul>\n    </div>\n  );\n}\n\nexport default function TabletTileBoxes({ brands, sections, brandsTitle, sectionsTitle, moreLabel, fewerLabel }:\n  { brands: RailItem[]; sections: RailItem[]; brandsTitle: string; sectionsTitle: string; moreLabel: string; fewerLabel: string }) {\n  if (!brands.length && !sections.length) return null;\n  return (\n    <section data-testid=\"tablet-tile-boxes\" aria-label={`${brandsTitle} · ${sectionsTitle}`} className=\"mx-auto hidden max-w-7xl grid-cols-2 items-start gap-3.5 px-8 pt-4 md:max-lg:grid\">\n      {brands.length > 0 && <Box testId=\"tablet-brands\" title={brandsTitle} items={brands} round moreLabel={moreLabel} fewerLabel={fewerLabel} />}\n      {sections.length > 0 && <Box testId=\"tablet-sections\" title={sectionsTitle} items={sections} round={false} moreLabel={moreLabel} fewerLabel={fewerLabel} />}\n    </section>\n  );\n}\n"
},
{
"path": "apps/web-storefront/components/VehicleBar.tsx",
"edits": [
{
"old": "\nconst CARD = \"group flex h-12 w-full min-w-0 items-center justify-end gap-3 text-ink\";\nconst CAR_BOX = \"relative h-12 w-40 shrink-0\";                                                       // the car's place in the row (48 px high, like the row)\n// patch-model-only-fit (the header car): the car (or the brand's logo) is exactly as tall as the row: top to top, bottom to bottom, never cut (it reached\n// 10 px out above and below, and a logo's white square covered the strip under the menu); no shadow under it any more\nconst CAR_RISE = \"pointer-events-none absolute inset-0 z-10 overflow-hidden\";\n\nexport default function VehicleBar({ where }: { where: \"menu\" | \"row\" }) {\n  const { user, isLoading } = useAuth();",
"new": "\nconst CARD = \"group flex h-12 w-full min-w-0 items-center justify-end gap-3 text-ink md:max-lg:h-9\";      // patch-tablet-home: a shorter line on a tablet\nconst CAR_BOX = \"relative h-12 w-40 shrink-0 md:max-lg:h-9 md:max-lg:w-28\";                                                       // the car's place in the row (48 px high, like the row)\n// patch-model-only-fit (the header car): the car (or the brand's logo) is exactly as tall as the row: top to top, bottom to bottom, never cut (it reached\n// 10 px out above and below, and a logo's white square covered the strip under the menu); no shadow under it any more\nconst CAR_RISE = \"pointer-events-none absolute inset-0 z-10 overflow-hidden\";\n\nexport default function VehicleBar({ where, after }: { where: \"menu\" | \"row\"; after?: React.ReactNode }) {      // patch-tablet-home: `after` sits at the end of the row\n  const { user, isLoading } = useAuth();"
},
{
"old": "    ) : (\n      <div data-where=\"row\" className=\"border-b border-line bg-white lg:hidden\"><div className=\"mx-auto max-w-7xl px-4 py-3 sm:px-8\">{card}</div></div>\n    );",
"new": "    ) : (\n      <div data-where=\"row\" className=\"border-b border-line bg-white lg:hidden\"><div className=\"mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8 md:max-lg:py-1\"><div className=\"min-w-0 flex-1\">{card}</div>{after}</div></div>\n    );"
}
]
},
{
"path": "apps/web-storefront/components/LazyProductRow.tsx",
"edits": [
{
"old": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5\";      // patch-cards-five: 5 cards in a row on a computer\n",
"new": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home: 4 cards in a row on a tablet\n"
}
]
},
{
"path": "apps/web-storefront/components/TabletTileBoxes.test.tsx",
"create": "/* patch-tablet-home: the tablet's brands and sections boxes */\nimport { fireEvent, render, screen, within } from \"@testing-library/react\";\nimport { describe, expect, it, vi } from \"vitest\";\nimport TabletTileBoxes from \"./TabletTileBoxes\";\n\nvi.mock(\"@/components/LocLink\", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));\nvi.mock(\"@/components/SafeImage\", () => ({ default: () => <img alt=\"\" /> }));\n\nconst items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));\n\ndescribe(\"TabletTileBoxes\", () => {\n  it(\"is drawn on a tablet only, two boxes side by side, 4 icons to a row: seven and a More that opens the rest\", () => {\n    render(<TabletTileBoxes brands={items(12, \"B\")} sections={items(5, \"S\")} brandsTitle=\"Shop by brand\" sectionsTitle=\"Shop by section\" moreLabel=\"More\" fewerLabel=\"Show fewer\" />);\n    const section = screen.getByTestId(\"tablet-tile-boxes\");\n    expect(section.className).toContain(\"hidden\"); expect(section.className).toContain(\"md:max-lg:grid\"); expect(section.className).toContain(\"grid-cols-2\");\n    const brands = screen.getByTestId(\"tablet-brands\");\n    expect(brands.querySelector(\"ul\")!.className).toContain(\"grid-cols-4\");\n    expect(within(brands).getAllByRole(\"link\")).toHaveLength(7);\n    fireEvent.click(within(brands).getByRole(\"button\", { name: /More/ }));\n    expect(within(brands).getAllByRole(\"link\")).toHaveLength(12);\n    expect(within(brands).getByRole(\"button\", { name: /Show fewer/ })).toBeInTheDocument();\n    const sections = screen.getByTestId(\"tablet-sections\");\n    expect(within(sections).getAllByRole(\"link\")).toHaveLength(5);\n    expect(within(sections).queryByRole(\"button\")).toBeNull();\n  });\n});\n"
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "import SideRails from \"@/components/SideRails\";      // patch-side-rails\nimport HeroPicker from \"@/components/HeroPicker\";",
"new": "import SideRails from \"@/components/SideRails\";      // patch-side-rails\nimport TabletTileBoxes from \"@/components/TabletTileBoxes\";      // patch-tablet-home\nimport HeroPicker from \"@/components/HeroPicker\";"
},
{
"old": "      {/* Every block of the page is 20 px (pt-5) below the one above it: the same space as between the product cards (gap-5). */}\n      <section className={`mx-auto grid max-w-7xl px-4 pt-5 max-md:gap-2.5 max-md:pt-2.5 sm:px-8 ${showBanner ? \"gap-5 lg:h-[200px] lg:grid-cols-3 lg:items-stretch\" : \"items-center gap-12 lg:grid-cols-[1.1fr_1fr]\"}`} aria-labelledby=\"home-h1\">\n        {showBanner ? (",
"new": "      {/* Every block of the page is 20 px (pt-5) below the one above it: the same space as between the product cards (gap-5). */}\n      <section className={`mx-auto grid max-w-7xl px-4 pt-5 max-md:gap-2.5 max-md:pt-2.5 sm:px-8 ${showBanner ? \"gap-5 md:max-lg:grid-cols-2 md:max-lg:gap-3.5 md:max-lg:pt-4 lg:h-[200px] lg:grid-cols-3 lg:items-stretch\" : \"items-center gap-12 lg:grid-cols-[1.1fr_1fr]\"}`} aria-labelledby=\"home-h1\">\n        {showBanner ? ("
},
{
"old": "            {stats.length > 0 && (\n              <ul data-testid=\"stat-ribbon\" className=\"grid grid-cols-2 grid-rows-2 overflow-hidden rounded-[16px] bg-gradient-to-br from-[#0B3146] to-[#07202F] shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:hidden lg:order-first lg:h-full\" aria-label=\"Leap Auto Parts\">\n                {stats.map((s) => <StatTile key={s.icon} n={number(s.n)} label={s.label} paths={STAT_ICONS[s.icon]} picture={s.picture} />)}",
"new": "            {stats.length > 0 && (\n              <ul data-testid=\"stat-ribbon\" className=\"grid grid-cols-2 grid-rows-2 overflow-hidden rounded-[16px] bg-gradient-to-br from-[#0B3146] to-[#07202F] shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:hidden md:max-lg:h-[170px] lg:order-first lg:h-full\" aria-label=\"Leap Auto Parts\">      {/* patch-tablet-home: on a tablet the numbers and Find parts are side by side under the banner, 170 px high */}\n                {stats.map((s) => <StatTile key={s.icon} n={number(s.n)} label={s.label} paths={STAT_ICONS[s.icon]} picture={s.picture} />)}"
},
{
"old": "      )}\n      {categories.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 min-[1440px]:hidden\" aria-labelledby=\"home-sections\">      {/* patch-side-rails: 1440 px and up, the sections are a column beside the page */}\n          {/* a phone: no title over the sliding sections (it stays for screen readers) */}",
"new": "      )}\n      {/* patch-tablet-home: on a tablet, brands and sections are two boxes side by side (2 rows of 4 each) instead of the two rows below */}\n      <TabletTileBoxes\n        brands={brands.map((b) => ({ id: String(b.id), href: `/search?q=${encodeURIComponent(b.name)}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}\n        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}\n        brandsTitle={t(lang, \"shop_by_brand\")} sectionsTitle={t(lang, \"shop_by_section\")} moreLabel={t(lang, \"more_short\")} fewerLabel={t(lang, \"show_fewer\")}\n      />\n      {categories.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 md:max-lg:hidden min-[1440px]:hidden\" aria-labelledby=\"home-sections\">      {/* patch-side-rails: 1440 px and up, the sections are a column beside the page */}\n          {/* a phone: no title over the sliding sections (it stays for screen readers) */}"
},
{
"old": "      {brands.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 min-[1440px]:hidden\" aria-labelledby=\"home-brands\">      {/* patch-side-rails: 1440 px and up, the brands are a column beside the page */}\n          {/* a phone: no title over the sliding brands (it stays for screen readers) */}",
"new": "      {brands.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 md:max-lg:hidden min-[1440px]:hidden\" aria-labelledby=\"home-brands\">      {/* patch-side-rails: 1440 px and up, the brands are a column beside the page */}\n          {/* a phone: no title over the sliding brands (it stays for screen readers) */}"
},
{
"old": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 lg:grid-cols-5 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}\n        </section>",
"new": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home: 4 cards in a row on a tablet */}\n        </section>"
}
]
},
{
"path": "apps/web-storefront/app/search/page.tsx",
"edits": [
{
"old": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */\n              />",
"new": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home: 4 cards in a row on a tablet */\n              />"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  sell_free: \"Free\",\n  show_fewer: \"Show fewer\",",
"new": "  sell_free: \"Free\",\n  more_short: \"More\",      // patch-tablet-home\n  show_fewer: \"Show fewer\","
},
{
"old": "  sell_free: \"مجانًا\",\n  show_fewer: \"عرض أقل\",",
"new": "  sell_free: \"مجانًا\",\n  more_short: \"المزيد\",      // patch-tablet-home\n  show_fewer: \"عرض أقل\","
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
