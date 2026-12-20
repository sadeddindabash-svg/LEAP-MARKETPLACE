#!/usr/bin/env node
/* patch-tablet-line (website, tablet 768-1023 px only):
 *   - the logo's words "LEAP Auto Parts" are back;
 *   - the line under the menu: Sell on Leap and Get a quotation in one half (the quotation button leaves the navy bar), "Shopping for" in the
 *     other half; a car name too long for its half slides slowly to show all of it (not when the device asks for less motion);
 *   - brands and sections boxes: one row; the rest opens while the mouse is on the box, or with a tap on its title;
 *   - product cards: 3 in a row.
 *   Needs patch-tablet-home. Website only: push and deploy.
 *   node scripts/patch-tablet-line.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-tablet-line";
const FILES = [
{
"path": "apps/web-storefront/components/LoadMoreGrid.tsx",
"edits": [
{
"old": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home: 4 cards in a row on a tablet */\n      />",
"new": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */\n      />"
}
]
},
{
"path": "apps/web-storefront/components/ProductSection.tsx",
"edits": [
{
"old": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home: 4 cards in a row on a tablet */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}",
"new": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}"
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": " */\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div data-testid=\"hero-picker\" className=\"md:max-lg:flex md:max-lg:h-[170px] md:max-lg:flex-col md:max-lg:p-3.5 md:max-lg:[&_label]:mb-0.5 md:max-lg:[&_label]:text-xs md:max-lg:[&_select]:min-h-[38px] md:max-lg:[&_select]:text-sm rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold md:max-lg:mb-1.5 md:max-lg:text-base lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>",
"new": " */\n// patch-tablet-line: the tablet's smaller title is set from the box (the title keeps its own classes)\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div data-testid=\"hero-picker\" className=\"md:max-lg:[&_h2]:mb-1.5 md:max-lg:[&_h2]:text-base md:max-lg:flex md:max-lg:h-[170px] md:max-lg:flex-col md:max-lg:p-3.5 md:max-lg:[&_label]:mb-0.5 md:max-lg:[&_label]:text-xs md:max-lg:[&_select]:min-h-[38px] md:max-lg:[&_select]:text-sm rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>"
}
]
},
{
"path": "apps/web-storefront/components/SiteHeader.tsx",
"edits": [
{
"old": "            <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n            <span className=\"max-md:sr-only md:max-lg:sr-only\">{/* patch-tablet-home: a tablet shows the logo only, so the search is wider */}{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>\n          </Link>",
"new": "            <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n            <span className=\"max-md:sr-only\">{/* patch-tablet-line: the words are back on a tablet */}{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>\n          </Link>"
},
{
"old": "            {/* Get a quotation, car first (a phone: the gold icon) */}\n            <Link href=\"/quotations/new\" aria-label={t(lang, \"get_quotation\")} className=\"me-1 flex min-h-10 items-center lg:min-h-[38px] gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0\">\n              <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>",
"new": "            {/* Get a quotation, car first (a phone: the gold icon) */}\n            <Link href=\"/quotations/new\" aria-label={t(lang, \"get_quotation\")} className=\"me-1 flex min-h-10 items-center lg:min-h-[38px] gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0 md:max-lg:hidden\">      {/* patch-tablet-line: on a tablet it is in the line under the menu */}\n              <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>"
},
{
"old": "      </nav>\n      <VehicleBar where=\"row\" after={<SellOnLeap lang={lang} where=\"tablet\" />} />      {/* patch-tablet-home: Sell on Leap beside \"Shopping for\" (tablet) */}\n      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} />",
"new": "      </nav>\n      {/* patch-tablet-line: the line under the menu on a tablet: Sell on Leap and Get a quotation in one half, \"Shopping for\" in the other */}\n      <VehicleBar where=\"row\" after={\n        <span className=\"hidden min-w-0 basis-1/2 items-center gap-2 md:max-lg:order-first md:max-lg:flex\">\n          <SellOnLeap lang={lang} where=\"tablet\" />\n          <Link href=\"/quotations/new\" className=\"flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3 text-[12.5px] font-extrabold text-on-signal shadow-[0_3px_8px_rgba(227,159,12,0.35)] hover:brightness-105\">\n            <svg aria-hidden=\"true\" width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>\n            {t(lang, \"get_quotation\")}\n          </Link>\n        </span>\n      } />\n      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} />"
}
]
},
{
"path": "apps/web-storefront/components/LandingView.tsx",
"edits": [
{
"old": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home: 4 cards in a row on a tablet */\n          />",
"new": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */\n          />"
}
]
},
{
"path": "apps/web-storefront/components/TabletTileBoxes.tsx",
"edits": [
{
"old": "/* patch-tablet-home: on a tablet (768-1023 px) the home page's brands and sections are two boxes side by side, each with 2 rows of 4: seven icons\n * and a \"More\" that opens the rest in the same box (and \"Show fewer\" closes it). Not drawn on a phone or a computer (they keep their own rows). */\n",
"new": "/* patch-tablet-home: on a tablet (768-1023 px) the home page's brands and sections are two boxes side by side, each with 2 rows of 4: seven icons\n * and a \"More\" that opens the rest in the same box (and \"Show fewer\" closes it). Not drawn on a phone or a computer (they keep their own rows).\n * patch-tablet-line: only the first row shows; the rest opens while the mouse is on the box, or with a tap on its title (a touch tablet has no mouse). */\n"
},
{
"old": "  const [open, setOpen] = useState(false);\n  const list = open ? items : items.slice(0, SHOWN);\n  const icon = \"size-[52px]\";\n  return (\n    <div data-testid={testId} className=\"rounded-2xl border border-line bg-white px-3 pb-3 pt-2.5\">\n      <h2 className=\"mb-2 text-[14px] font-bold\">{title}</h2>\n      <ul className=\"grid grid-cols-4 gap-x-1.5 gap-y-2\">\n        {list.map((it) => (",
"new": "  const [open, setOpen] = useState(false);\n  const [rows, setRows] = useState(false);      // patch-tablet-line: the second row (and more) opened by a tap\n  const list = open ? items : items.slice(0, SHOWN);\n  const icon = \"size-[52px]\";\n  return (\n    <div data-testid={testId} data-open={rows || open} className=\"group rounded-2xl border border-line bg-white px-3 pb-3 pt-2.5\">\n      <h2 className=\"mb-2 text-[14px] font-bold\">\n        <button type=\"button\" aria-expanded={rows || open} onClick={() => setRows((v) => !v)} className=\"flex w-full items-center justify-between gap-2 text-start\">\n          {title}\n          <svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className={`shrink-0 text-muted transition-transform group-hover:rotate-180 ${rows || open ? \"rotate-180\" : \"\"}`}><path d=\"m6 9 6 6 6-6\" /></svg>\n        </button>\n      </h2>\n      <ul className={`grid grid-cols-4 gap-x-1.5 gap-y-2 overflow-hidden transition-[max-height] duration-300 ease-in-out ${rows || open ? \"max-h-[1000px]\" : \"max-h-[72px] group-hover:max-h-[1000px]\"}`}>\n        {list.map((it) => ("
}
]
},
{
"path": "apps/web-storefront/components/VehicleBar.tsx",
"edits": [
{
"old": "\nimport { useState } from \"react\";\nimport Image from \"next/image\";",
"new": "\nimport { useEffect, useRef, useState } from \"react\";\nimport Image from \"next/image\";"
},
{
"old": "    ) : (\n      <div data-where=\"row\" className=\"border-b border-line bg-white lg:hidden\"><div className=\"mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8 md:max-lg:py-1\"><div className=\"min-w-0 flex-1\">{card}</div>{after}</div></div>\n    );",
"new": "    ) : (\n      <div data-where=\"row\" className=\"border-b border-line bg-white lg:hidden\"><div className=\"mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8 md:max-lg:py-1\"><div className=\"min-w-0 flex-1 md:max-lg:basis-1/2\">{card}</div>{after}</div></div>\n    );"
},
{
"old": "        {label}\n        <span className=\"block w-fit max-w-full truncate rounded-md bg-navy px-2 py-0.5 text-[13px] font-semibold leading-4 text-white group-hover:bg-navy-deep\">{full}</span>\n      </span>",
"new": "        {label}\n        <SlidingName text={full} />      {/* patch-tablet-line: a name too long for its half slides to show all of it (tablet) */}\n      </span>"
},
{
"old": "    </Link>,\n  );\n}\n",
"new": "    </Link>,\n  );\n}\n\n/* patch-tablet-line: the car's name in its navy label. On a tablet a name that does not fit slides slowly to its end and back to the start\n * (it waits a moment at each end); everywhere else, and when the device asks for less motion, it is cut with \"…\" as before. */\nconst TABLET = \"(min-width: 768px) and (max-width: 1023.98px)\";\nconst NAME_CHIP = \"block w-fit max-w-full rounded-md bg-navy px-2 py-0.5 text-[13px] font-semibold leading-4 text-white group-hover:bg-navy-deep\";\nfunction SlidingName({ text }: { text: string }) {\n  const box = useRef<HTMLSpanElement>(null);\n  const inner = useRef<HTMLSpanElement>(null);\n  const [over, setOver] = useState(0);\n  useEffect(() => {\n    const measure = () => {\n      const b = box.current, i = inner.current;\n      if (!b || !i || typeof window.matchMedia !== \"function\") return setOver(0);\n      const slide = window.matchMedia(TABLET).matches && !window.matchMedia(\"(prefers-reduced-motion: reduce)\").matches;\n      setOver(slide ? Math.max(0, Math.ceil(i.scrollWidth - b.clientWidth)) : 0);      // against the label's room, so sliding does not change it\n    };\n    measure();\n    const ro = typeof ResizeObserver === \"function\" ? new ResizeObserver(measure) : null;\n    if (box.current) ro?.observe(box.current);\n    window.addEventListener(\"resize\", measure);\n    return () => { ro?.disconnect(); window.removeEventListener(\"resize\", measure); };\n  }, [text]);\n  const rtl = typeof document !== \"undefined\" && document.documentElement.dir === \"rtl\";\n  return (\n    <span ref={box} data-testid=\"vehicle-card-name\" className={`block w-fit min-w-0 max-w-full overflow-hidden rounded-md ${over > 0 ? \"bg-navy group-hover:bg-navy-deep\" : \"\"}`}>\n      <span\n        ref={inner}\n        data-sliding={over > 0 ? \"true\" : undefined}\n        className={`${NAME_CHIP} ${over > 0 ? \"max-w-none whitespace-nowrap\" : \"truncate\"}`}\n        style={over > 0 ? ({ \"--slide\": `${rtl ? over : -over}px`, animation: `leap-name-slide ${Math.max(6, over / 18)}s linear infinite` } as React.CSSProperties) : undefined}\n      >{text}</span>\n    </span>\n  );\n}\n"
}
]
},
{
"path": "apps/web-storefront/components/LazyProductRow.tsx",
"edits": [
{
"old": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home: 4 cards in a row on a tablet\n",
"new": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet\n"
}
]
},
{
"path": "apps/web-storefront/components/TabletTileBoxes.test.tsx",
"edits": [
{
"old": "    expect(within(sections).getAllByRole(\"link\")).toHaveLength(5);\n    expect(within(sections).queryByRole(\"button\")).toBeNull();\n  });",
"new": "    expect(within(sections).getAllByRole(\"link\")).toHaveLength(5);\n    expect(within(sections).queryByRole(\"button\", { name: /More/ })).toBeNull();      // patch-tablet-line: the title is a button now\n  });\n  it(\"shows one row; the rest opens with the mouse on the box or a tap on its title (patch-tablet-line)\", () => {\n    render(<TabletTileBoxes brands={items(12, \"B\")} sections={[]} brandsTitle=\"Shop by brand\" sectionsTitle=\"Shop by section\" moreLabel=\"More\" fewerLabel=\"Show fewer\" />);\n    const brands = screen.getByTestId(\"tablet-brands\");\n    const ul = brands.querySelector(\"ul\")!;\n    expect(ul.className).toContain(\"max-h-[72px]\"); expect(ul.className).toContain(\"group-hover:max-h-[1000px]\");\n    fireEvent.click(within(brands).getByRole(\"button\", { name: /Shop by brand/ }));\n    expect(ul.className).not.toContain(\"max-h-[72px]\"); expect(brands.dataset.open).toBe(\"true\");\n  });"
}
]
},
{
"path": "apps/web-storefront/app/globals.css",
"edits": [
{
"old": "  .leap-ticker-static { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.25rem 2rem; padding: 0.5rem 1rem; }\n}\n\n",
"new": "  .leap-ticker-static { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.25rem 2rem; padding: 0.5rem 1rem; }\n}\n\n/* patch-tablet-line: the car's name sliding in the \"Shopping for\" label on a tablet (VehicleBar) */\n@keyframes leap-name-slide { 0%, 15% { transform: translateX(0); } 85%, 100% { transform: translateX(var(--slide, 0px)); } }\n"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home: 4 cards in a row on a tablet */}\n        </section>",
"new": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */}\n        </section>"
}
]
},
{
"path": "apps/web-storefront/app/search/page.tsx",
"edits": [
{
"old": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-4 md:max-lg:gap-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home: 4 cards in a row on a tablet */\n              />",
"new": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet */\n              />"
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
