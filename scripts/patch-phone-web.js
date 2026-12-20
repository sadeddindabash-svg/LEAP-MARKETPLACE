#!/usr/bin/env node
/* patch-phone-web (website, phone only):
 *   - home: the sliding sections and brands rows show 6 tiles across (smaller tiles and names);
 *   - Find parts for your car: no car icon before the title;
 *   - bottom menu: "Search" becomes "Brands", a panel with every car brand (the search bar stays at the top of every page);
 *   - My quotations: "+ New quotation" floats in the lower corner, above the bottom menu;
 *   - product cards: a long name is measured again once the web fonts are in, so it slides to show the rest instead of being cut with "…".
 *   Needs patch-phone-shorter. Website only: push and deploy.
 *   node scripts/patch-phone-web.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-phone-web";
const FILES = [
{
"path": "apps/web-storefront/components/BrandTile.tsx",
"edits": [
{
"old": " *  No white ring: the circle has the page colour, and the logo picture is \"multiplied\" onto it, so a logo's white background takes the page colour too (confirmed with the person via mockup). With no photo the circle shows the grey picture icon. 96 px across (60 to 68 px on a phone, 4 per line). */\nexport default function BrandTile({ href, name, photo }: { href: string; name: string; photo?: string | null }) {\n  return (\n    <Link href={href} data-testid=\"brand-tile\" className=\"group flex flex-col items-center gap-2 p-1 text-center md:gap-3 md:p-1.5 md:max-lg:gap-2\">\n      <span data-testid=\"brand-tile-photo\" className=\"relative grid size-[60px] place-items-center overflow-hidden rounded-full border-[1.5px] border-transparent bg-chalk text-[#8696a2] transition-colors group-hover:border-signal min-[400px]:size-[68px] md:size-24 md:max-lg:size-[76px]\">\n        {photo ? (\n          <SafeImage src={resolveImageUrl(photo)} alt=\"\" fill sizes=\"96px\" className=\"object-cover mix-blend-multiply\" unoptimized />\n        ) : (\n          <svg aria-hidden=\"true\" width=\"34\" height=\"34\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"1.6\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\" /><circle cx=\"9\" cy=\"10\" r=\"1.6\" /><path d=\"m21 16-5-5-8 8\" /></svg>\n        )}\n      </span>\n      <span title={name} className=\"block w-full min-w-0 truncate whitespace-nowrap text-[11px] font-bold leading-tight tracking-tight min-[400px]:text-[11.5px] md:text-[14.5px] md:max-lg:text-[13px]\">{name}</span>\n    </Link>",
"new": " *  No white ring: the circle has the page colour, and the logo picture is \"multiplied\" onto it, so a logo's white background takes the page colour too (confirmed with the person via mockup). With no photo the circle shows the grey picture icon. 96 px across (60 to 68 px on a phone, 4 per line). */\n// patch-phone-web: on a phone the circle fills its (narrower) tile, so six brands are in view\nexport default function BrandTile({ href, name, photo }: { href: string; name: string; photo?: string | null }) {\n  return (\n    <Link href={href} data-testid=\"brand-tile\" className=\"group flex flex-col items-center gap-2 p-1 text-center md:gap-3 md:p-1.5 md:max-lg:gap-2\">\n      <span data-testid=\"brand-tile-photo\" className=\"relative grid size-[60px] max-md:h-auto! max-md:w-full! max-md:aspect-square place-items-center overflow-hidden rounded-full border-[1.5px] border-transparent bg-chalk text-[#8696a2] transition-colors group-hover:border-signal min-[400px]:size-[68px] md:size-24 md:max-lg:size-[76px]\">\n        {photo ? (\n          <SafeImage src={resolveImageUrl(photo)} alt=\"\" fill sizes=\"96px\" className=\"object-cover mix-blend-multiply\" unoptimized />\n        ) : (\n          <svg aria-hidden=\"true\" width=\"34\" height=\"34\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"1.6\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\" /><circle cx=\"9\" cy=\"10\" r=\"1.6\" /><path d=\"m21 16-5-5-8 8\" /></svg>\n        )}\n      </span>\n      <span title={name} className=\"block w-full min-w-0 truncate whitespace-nowrap text-[11px] font-bold leading-tight tracking-tight min-[400px]:text-[11.5px] max-md:text-[9.5px]! md:text-[14.5px] md:max-lg:text-[13px]\">{name}</span>\n    </Link>"
}
]
},
{
"path": "apps/web-storefront/components/TileRow.tsx",
"edits": [
{
"old": " */\n// phoneSlide (the home page, confirmed with the person): on a phone (under 768 px) every tile is in ONE line that slides sideways, with no More tile.",
"new": " */\n// patch-phone-web: six tiles in view on a phone (smaller tiles, 6 px apart).\n// phoneSlide (the home page, confirmed with the person): on a phone (under 768 px) every tile is in ONE line that slides sideways, with no More tile."
},
{
"old": "  return (\n    <ul ref={list} className={phoneSlide ? `${gridClassName} max-md:-mx-4 max-md:flex! max-md:snap-x max-md:snap-proximity max-md:scroll-px-4 max-md:gap-2! max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden` : gridClassName}>\n      {tiles.map((tile, i) => <li key={i} hidden={i >= shown} className={phoneSlide ? \"max-md:w-[76px] max-md:flex-none max-md:snap-start\" : undefined}>{tile}</li>)}\n      {!fits && (",
"new": "  return (\n    <ul ref={list} className={phoneSlide ? `${gridClassName} max-md:-mx-4 max-md:flex! max-md:snap-x max-md:snap-proximity max-md:scroll-px-4 max-md:gap-1.5! max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden` : gridClassName}>\n      {tiles.map((tile, i) => <li key={i} hidden={i >= shown} className={phoneSlide ? \"max-md:w-[calc((100vw-2rem-1.875rem)/6)] max-md:flex-none max-md:snap-start\" : undefined}>{tile}</li>)}\n      {!fits && ("
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.test.tsx",
"edits": [
{
"old": "describe(\"the home page's car finder\", () => {\n  it(\"is navy on a phone and white on a computer, with a gold car icon by the title on a phone\", () => {\n    show(); const box = screen.getByTestId(\"hero-picker\");\n    for (const c of [\"bg-white\", \"max-md:from-[#0B3146]\", \"max-md:to-[#07202F]\", \"max-md:[&_label]:sr-only\", \"max-md:[&_select:focus]:border-signal\"]) expect(box.className.split(\" \"), c).toContain(c);\n    expect(box.querySelector(\"h2 svg\")!.getAttribute(\"class\")).toContain(\"md:hidden\");\n  });",
"new": "describe(\"the home page's car finder\", () => {\n  it(\"is navy on a phone and white on a computer, with no car icon by the title (patch-phone-web)\", () => {\n    show(); const box = screen.getByTestId(\"hero-picker\");\n    for (const c of [\"bg-white\", \"max-md:from-[#0B3146]\", \"max-md:to-[#07202F]\", \"max-md:[&_label]:sr-only\", \"max-md:[&_select:focus]:border-signal\"]) expect(box.className.split(\" \"), c).toContain(c);\n    expect(box.querySelector(\"h2 svg\")).toBeNull();\n  });"
}
]
},
{
"path": "apps/web-storefront/components/MobileTabBar.tsx",
"edits": [
{
"old": "import PhotoBox from \"@/components/PhotoBox\";\nimport AccountMenuList from \"@/components/AccountMenuList\";",
"new": "import PhotoBox from \"@/components/PhotoBox\";\nimport SafeImage from \"@/components/SafeImage\";\nimport { resolveImageUrl } from \"@/lib/api\";\nimport AccountMenuList from \"@/components/AccountMenuList\";"
},
{
"old": "type Section = { id: string; name: string; photoUrl?: string | null };\n",
"new": "type Section = { id: string; name: string; photoUrl?: string | null };\n// patch-phone-web: the third tab is Brands (it was Search: the search bar is at the top of every page). It opens a panel like Sections, with every car\n// brand (round logo and name, 4 per line); a brand opens its parts. It closes the same ways as Sections.\ntype Brand = { id: string; name: string; q: string; photoUrl?: string | null };\n"
},
{
"old": "  sections: icon(<><rect x=\"3\" y=\"3\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /><rect x=\"13.5\" y=\"3\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /><rect x=\"3\" y=\"13.5\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /><rect x=\"13.5\" y=\"13.5\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /></>),\n  search: icon(<><circle cx=\"11\" cy=\"11\" r=\"7\" /><path d=\"M20 20l-3.5-3.5\" /></>),\n  cart: icon(<><path d=\"M4 5h2l2 10h9l2-7H7\" /><circle cx=\"9\" cy=\"19\" r=\"1.4\" /><circle cx=\"17\" cy=\"19\" r=\"1.4\" /></>),",
"new": "  sections: icon(<><rect x=\"3\" y=\"3\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /><rect x=\"13.5\" y=\"3\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /><rect x=\"3\" y=\"13.5\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /><rect x=\"13.5\" y=\"13.5\" width=\"7.5\" height=\"7.5\" rx=\"1.5\" /></>),\n  brands: icon(<><circle cx=\"12\" cy=\"12\" r=\"8.5\" /><circle cx=\"12\" cy=\"12\" r=\"3\" /><path d=\"M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5\" /></>),\n  cart: icon(<><path d=\"M4 5h2l2 10h9l2-7H7\" /><circle cx=\"9\" cy=\"19\" r=\"1.4\" /><circle cx=\"17\" cy=\"19\" r=\"1.4\" /></>),"
},
{
"old": "\nexport default function MobileTabBar({ sections }: { sections: Section[] }) {\n  const t = useT();\n  const { user } = useAuth();\n  const { itemCount } = useCart();\n  const here = splitLang(usePathname() || \"/\").path;\n  const [open, setOpen] = useState(false);\n  const [acct, setAcct] = useState(false);          // the account menu, from \"Account\" (signed in): the same list as beside the account pages\n\n  useEffect(() => { setOpen(false); setAcct(false); }, [here]);\n  useEffect(() => {\n    if (!open) return;\n    const onKey = (e: KeyboardEvent) => { if (e.key === \"Escape\") setOpen(false); };\n    window.addEventListener(\"keydown\", onKey);\n    return () => window.removeEventListener(\"keydown\", onKey);\n  }, [open]);\n",
"new": "\nexport default function MobileTabBar({ sections, brands = [] }: { sections: Section[]; brands?: Brand[] }) {\n  const t = useT();\n  const { user } = useAuth();\n  const { itemCount } = useCart();\n  const here = splitLang(usePathname() || \"/\").path;\n  const [open, setOpen] = useState(false);\n  const [brandsOpen, setBrandsOpen] = useState(false);      // patch-phone-web\n  const [acct, setAcct] = useState(false);          // the account menu, from \"Account\" (signed in): the same list as beside the account pages\n\n  useEffect(() => { setOpen(false); setAcct(false); setBrandsOpen(false); }, [here]);\n  useEffect(() => {\n    if (!open && !brandsOpen) return;\n    const onKey = (e: KeyboardEvent) => { if (e.key === \"Escape\") { setOpen(false); setBrandsOpen(false); } };\n    window.addEventListener(\"keydown\", onKey);\n    return () => window.removeEventListener(\"keydown\", onKey);\n  }, [open, brandsOpen]);\n"
},
{
"old": "  const accountHref = user ? \"/account\" : \"/login\";\n  const active = acct ? 4 : open ? 1 : is(\"/\") ? 0 : is(\"/search\") ? 2 : is(\"/cart\") ? 3 : is(\"/account\") ? 4 : -1;\n",
"new": "  const accountHref = user ? \"/account\" : \"/login\";\n  const active = acct ? 4 : open ? 1 : brandsOpen ? 2 : is(\"/\") ? 0 : is(\"/cart\") ? 3 : is(\"/account\") ? 4 : -1;\n"
},
{
"old": "            <Link href=\"/search\" onClick={() => setOpen(false)} className=\"mt-4 flex h-11 items-center justify-center rounded-xl border border-line text-sm font-bold text-navy\">{t(\"all_sections\")}</Link>\n          </div>",
"new": "            <Link href=\"/search\" onClick={() => setOpen(false)} className=\"mt-4 flex h-11 items-center justify-center rounded-xl border border-line text-sm font-bold text-navy\">{t(\"all_sections\")}</Link>\n          </div>\n        </>\n      )}\n      {brandsOpen && (\n        <>\n          <button type=\"button\" aria-label={t(\"cancel\")} onClick={() => setBrandsOpen(false)} className=\"fixed inset-0 z-40 bg-[#07202f]/40\" />\n          <div id=\"mobile-brands\" role=\"dialog\" aria-label={t(\"nav_brands\")} className=\"fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-50 max-h-[65vh] overflow-auto rounded-t-2xl border-t border-line bg-white p-4 shadow-[0_-8px_24px_rgba(7,32,47,0.18)]\">\n            <p className=\"mb-3 text-base font-extrabold text-ink\">{t(\"side_brands\")}</p>\n            <ul className=\"grid grid-cols-4 gap-x-2 gap-y-3\">\n              {brands.map((b) => (\n                <li key={b.id}>\n                  <Link href={`/search?q=${encodeURIComponent(b.q)}`} onClick={() => setBrandsOpen(false)} className=\"flex flex-col items-center gap-1.5 text-center\">\n                    <span className=\"relative grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-chalk text-[11px] font-black uppercase text-[#8696a2]\">\n                      {b.photoUrl ? <SafeImage src={resolveImageUrl(b.photoUrl)} alt=\"\" fill sizes=\"90px\" className=\"object-cover mix-blend-multiply\" unoptimized /> : b.name.slice(0, 3)}\n                    </span>\n                    <span className=\"line-clamp-2 w-full text-[11.5px] font-bold leading-tight [overflow-wrap:anywhere]\">{b.name}</span>\n                  </Link>\n                </li>\n              ))}\n            </ul>\n          </div>"
},
{
"old": "        <Link href=\"/\" aria-current={is(\"/\") ? \"page\" : undefined} className={`${tab} ${color(active === 0)}`}>{lift(active === 0, ICONS.home)}<span>{t(\"nav_home\")}</span></Link>\n        <button type=\"button\" aria-expanded={open} aria-controls=\"mobile-sections\" onClick={() => { setAcct(false); setOpen(!open); }} className={`${tab} ${color(active === 1)}`}>{lift(active === 1, ICONS.sections)}<span>{t(\"nav_sections\")}</span></button>\n        <Link href=\"/search\" aria-current={is(\"/search\") ? \"page\" : undefined} className={`${tab} ${color(active === 2)}`}>{lift(active === 2, ICONS.search)}<span>{t(\"search_button\")}</span></Link>\n        <Link href=\"/cart\" data-cart-target=\"\" aria-current={is(\"/cart\") ? \"page\" : undefined} className={`${tab} ${color(active === 3)}`}>          {/* a phone: added parts fly here (the header has no cart there) */}\n          {lift(active === 3, ICONS.cart)}<span>{t(\"cart\")}</span>\n          {itemCount > 0 && <span className={`leap-liquid-icon absolute top-1.5 start-[calc(50%+4px)] flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#d93025] px-1 text-[10.5px] font-extrabold text-white ring-2 ring-navy transition-transform duration-[164ms] ${active === 3 ? \"-translate-y-[13px]\" : \"\"}`}>{itemCount}</span>}\n        </Link>\n        {user ? (\n          <Link href=\"/account\" data-testid=\"tab-account\" data-patch=\"account-page\" aria-current={is(\"/account\") ? \"page\" : undefined} onClick={() => { setOpen(false); setAcct(false); }} className={`${tab} ${color(active === 4)}`}>{lift(active === 4, ICONS.account)}<span>{t(\"account\")}</span></Link>\n        ) : (",
"new": "        <Link href=\"/\" aria-current={is(\"/\") ? \"page\" : undefined} className={`${tab} ${color(active === 0)}`}>{lift(active === 0, ICONS.home)}<span>{t(\"nav_home\")}</span></Link>\n        <button type=\"button\" aria-expanded={open} aria-controls=\"mobile-sections\" onClick={() => { setAcct(false); setBrandsOpen(false); setOpen(!open); }} className={`${tab} ${color(active === 1)}`}>{lift(active === 1, ICONS.sections)}<span>{t(\"nav_sections\")}</span></button>\n        <button type=\"button\" data-testid=\"tab-brands\" aria-expanded={brandsOpen} aria-controls=\"mobile-brands\" onClick={() => { setAcct(false); setOpen(false); setBrandsOpen(!brandsOpen); }} className={`${tab} ${color(active === 2)}`}>{lift(active === 2, ICONS.brands)}<span>{t(\"nav_brands\")}</span></button>\n        <Link href=\"/cart\" data-cart-target=\"\" aria-current={is(\"/cart\") ? \"page\" : undefined} className={`${tab} ${color(active === 3)}`}>          {/* a phone: added parts fly here (the header has no cart there) */}\n          {lift(active === 3, ICONS.cart)}<span>{t(\"cart\")}</span>\n          {itemCount > 0 && <span className={`leap-liquid-icon absolute top-1.5 start-[calc(50%+4px)] flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#d93025] px-1 text-[10.5px] font-extrabold text-white ring-2 ring-navy transition-transform duration-[164ms] ${active === 3 ? \"-translate-y-[13px]\" : \"\"}`}>{itemCount}</span>}\n        </Link>\n        {user ? (\n          <Link href=\"/account\" data-testid=\"tab-account\" data-patch=\"account-page\" aria-current={is(\"/account\") ? \"page\" : undefined} onClick={() => { setOpen(false); setBrandsOpen(false); setAcct(false); }} className={`${tab} ${color(active === 4)}`}>{lift(active === 4, ICONS.account)}<span>{t(\"account\")}</span></Link>\n        ) : ("
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": " */\n// patch-phone-shorter: a shorter box on a phone (40 px brand field and button, tighter spacing). patch-tablet-line: the tablet's smaller title is set from the box (the title keeps its own classes)\nexport default function HeroPicker() {",
"new": " */\n// patch-phone-web: no car icon before the title on a phone. patch-phone-shorter: a shorter box on a phone (40 px brand field and button, tighter spacing). patch-tablet-line: the tablet's smaller title is set from the box (the title keeps its own classes)\nexport default function HeroPicker() {"
},
{
"old": "      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>\n        {t(\"picker_title\")}",
"new": "      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        {t(\"picker_title\")}"
}
]
},
{
"path": "apps/web-storefront/components/SiteHeader.tsx",
"edits": [
{
"old": "import Link from \"@/components/LocLink\";\nimport { fetchCategories, fetchHomeText } from \"@/lib/api\";\nimport { pickHomeText } from \"@/lib/homeText\";",
"new": "import Link from \"@/components/LocLink\";\nimport { fetchCategories, fetchHomeText, fetchVehicleBrands } from \"@/lib/api\";\nimport { pickHomeText } from \"@/lib/homeText\";"
},
{
"old": "export default async function SiteHeader({ lang }: { lang: Lang }) {\n  const [categories, reachable, homeText] = await Promise.all([fetchCategories(), isShopReachable(process.env.NEXT_PUBLIC_API_BASE_URL || \"http://localhost:4000\"), fetchHomeText()]);\n  return (",
"new": "export default async function SiteHeader({ lang }: { lang: Lang }) {\n  const [categories, reachable, homeText, brands] = await Promise.all([fetchCategories(), isShopReachable(process.env.NEXT_PUBLIC_API_BASE_URL || \"http://localhost:4000\"), fetchHomeText(), fetchVehicleBrands().catch(() => [])]);      // patch-phone-web: the brands, for the phone's Brands tab\n  return ("
},
{
"old": "      } />\n      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} />\n      {!reachable && <p role=\"alert\" className=\"bg-[#a12a21] px-4 py-2 text-center text-sm font-semibold text-white\">{t(lang, \"shop_unreachable\")}</p>}",
"new": "      } />\n      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} brands={brands.map((b) => ({ id: String(b.id), name: pickName(lang, b.name, b.nameAr), q: b.name, photoUrl: b.photoUrl }))} />\n      {!reachable && <p role=\"alert\" className=\"bg-[#a12a21] px-4 py-2 text-center text-sm font-semibold text-white\">{t(lang, \"shop_unreachable\")}</p>}"
}
]
},
{
"path": "apps/web-storefront/components/ProductTitle.tsx",
"edits": [
{
"old": "  }, [variant]);\n  const lastFull = useRef(full);",
"new": "  }, [variant]);\n  // patch-phone-web: measure again once the web fonts are in (measured with the fallback font, a name could look like 2 lines and then need 3,\n  // and was cut with \"…\" instead of moving to show the rest)\n  const [, setFontsTick] = useState(0);\n  useEffect(() => {\n    if (variant !== \"card\" || typeof document === \"undefined\" || !document.fonts?.ready) return;\n    let live = true;\n    document.fonts.ready.then(() => { if (live) { setSplit(null); setMove(null); setFontsTick((n) => n + 1); } }).catch(() => {});\n    return () => { live = false; };\n  }, [variant]);\n  const lastFull = useRef(full);"
}
]
},
{
"path": "apps/web-storefront/components/SectionTile.tsx",
"edits": [
{
"old": " */\nexport default function SectionTile({ href, name, photo }: { href: string; name: string; photo?: string | null }) {\n  return (\n    <Link href={href} data-testid=\"section-tile\" className=\"group flex flex-col items-center gap-1.5 text-center md:h-[104px] lg:h-[84px] md:max-lg:h-[84px] md:flex-row md:items-stretch md:gap-0 md:overflow-hidden md:rounded-[14px] md:border md:border-line md:bg-white md:text-start md:transition-colors md:hover:border-signal\">\n      <span className=\"order-2 line-clamp-2 w-full min-w-0 text-[11.5px] font-bold leading-tight [overflow-wrap:anywhere] md:order-none md:flex md:w-auto md:flex-1 md:items-center md:px-5 md:text-[17px] lg:px-3.5 lg:text-[15px] lg:max-xl:px-2.5 lg:max-xl:text-[13px] md:max-lg:px-3 md:max-lg:text-[14px]\">{name}</span>\n      <span data-testid=\"section-tile-photo\" className=\"relative order-1 grid aspect-square w-full shrink-0 place-items-center overflow-hidden rounded-[14px] border border-line bg-[#e6edf2] text-[#8696a2] transition-colors group-hover:border-signal md:order-none md:aspect-auto md:w-[44%] md:rounded-none md:border-0 md:[clip-path:polygon(22%_0,100%_0,100%_100%,0_100%)] md:rtl:[clip-path:polygon(0_0,78%_0,100%_100%,0_100%)]\">",
"new": " */\n// patch-phone-web: a smaller name on a phone, so six sections are in view\nexport default function SectionTile({ href, name, photo }: { href: string; name: string; photo?: string | null }) {\n  return (\n    <Link href={href} data-testid=\"section-tile\" className=\"group flex flex-col items-center gap-1.5 text-center md:h-[104px] lg:h-[84px] md:max-lg:h-[84px] md:flex-row md:items-stretch md:gap-0 md:overflow-hidden md:rounded-[14px] md:border md:border-line md:bg-white md:text-start md:transition-colors md:hover:border-signal\">\n      <span className=\"order-2 line-clamp-2 w-full min-w-0 text-[11.5px] max-md:text-[9.5px] font-bold leading-tight [overflow-wrap:anywhere] md:order-none md:flex md:w-auto md:flex-1 md:items-center md:px-5 md:text-[17px] lg:px-3.5 lg:text-[15px] lg:max-xl:px-2.5 lg:max-xl:text-[13px] md:max-lg:px-3 md:max-lg:text-[14px]\">{name}</span>\n      <span data-testid=\"section-tile-photo\" className=\"relative order-1 grid aspect-square w-full shrink-0 place-items-center overflow-hidden rounded-[14px] border border-line bg-[#e6edf2] text-[#8696a2] transition-colors group-hover:border-signal md:order-none md:aspect-auto md:w-[44%] md:rounded-none md:border-0 md:[clip-path:polygon(22%_0,100%_0,100%_100%,0_100%)] md:rtl:[clip-path:polygon(0_0,78%_0,100%_100%,0_100%)]\">"
}
]
},
{
"path": "apps/web-storefront/app/quotations/page.tsx",
"edits": [
{
"old": "        <h1 className=\"text-3xl font-bold tracking-tight text-navy\">{t(\"my_quotations\")}</h1>\n        <Link href=\"/quotations/new\" className=\"ms-auto inline-flex min-h-11 items-center rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-5 font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105\">{\"+ \"}{t(\"quote_new_quotation\")}</Link>\n      </div>",
"new": "        <h1 className=\"text-3xl font-bold tracking-tight text-navy\">{t(\"my_quotations\")}</h1>\n        {/* patch-phone-web: on a phone the button floats in the lower corner, above the bottom menu */}\n        <Link href=\"/quotations/new\" className=\"ms-auto inline-flex min-h-11 items-center max-md:fixed max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:end-4 max-md:z-40 max-md:min-h-12 max-md:shadow-[0_8px_18px_-6px_rgba(224,154,0,0.8)] rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-5 font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105\">{\"+ \"}{t(\"quote_new_quotation\")}</Link>\n      </div>"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  more_short: \"More\",      // patch-tablet-home\n  show_fewer: \"Show fewer\",",
"new": "  more_short: \"More\",      // patch-tablet-home\n  nav_brands: \"Brands\",      // patch-phone-web\n  show_fewer: \"Show fewer\","
},
{
"old": "  more_short: \"المزيد\",      // patch-tablet-home\n  show_fewer: \"عرض أقل\",",
"new": "  more_short: \"المزيد\",      // patch-tablet-home\n  nav_brands: \"الماركات\",      // patch-phone-web\n  show_fewer: \"عرض أقل\","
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
