#!/usr/bin/env node
/* patch-sell-on-leap (website + app):
 *   - "Sell on Leap · Free" / "افتح متجرك في ليب · مجانًا", opening the supplier portal (supplier.leapautoparts.com, or NEXT_PUBLIC_SUPPLIER_PORTAL_URL)
 *     in a new tab: the end of the white menu row (computer), the end of Home / Products / Sections in the navy bar (tablet), a small gold link in the
 *     thin top line (phone website); in the app a navy card at the top of Account (opens the portal in the browser).
 *   - Home page: no visible "Newest parts" title (it stays for screen readers).
 *   - The side columns: no header buttons any more; after scrolling down, moving the mouse into the empty space beside the page brings that column back.
 *   Needs patch-side-rails-align. Push and deploy; then build the app.
 *   node scripts/patch-sell-on-leap.js --write
 */
const DONE = 'Then push and deploy, and build the app.';
const M = "patch-sell-on-leap";
const FILES = [
{
"path": "apps/web-storefront/components/SideRails.test.tsx",
"edits": [
{
"old": "/* patch-side-rails: the two columns beside the home page and their header buttons */\nimport { act, fireEvent, render, screen } from \"@testing-library/react\";\nimport { describe, expect, it, vi } from \"vitest\";\nimport SideRails from \"./SideRails\";\nimport SideRailButtons from \"./SideRailButtons\";\n\nvi.mock(\"@/components/LocLink\", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));\nvi.mock(\"@/components/SafeImage\", () => ({ default: () => <img alt=\"\" /> }));\n\nconst items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));\nconst show = (b = 10, c = 6) => render(<><SideRailButtons brandsLabel=\"Car brands\" sectionsLabel=\"Part sections\" /><SideRails brands={items(b, \"B\")} sections={items(c, \"S\")} brandsTitle=\"Car brands\" sectionsTitle=\"Part sections\" moreBrands=\"More brands\" moreSections=\"More sections\" /></>);\nconst scrollTo = (y: number) => act(() => { Object.defineProperty(window, \"scrollY\", { value: y, configurable: true }); window.dispatchEvent(new Event(\"scroll\")); });",
"new": "/* patch-side-rails: the two columns beside the home page (patch-sell-on-leap: brought back by the mouse in the side space, no header buttons) */\nimport { act, fireEvent, render, screen } from \"@testing-library/react\";\nimport { describe, expect, it, vi } from \"vitest\";\nimport SideRails from \"./SideRails\";\n\nvi.mock(\"@/components/LocLink\", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));\nvi.mock(\"@/components/SafeImage\", () => ({ default: () => <img alt=\"\" /> }));\n\nconst items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));\nconst show = (b = 10, c = 6) => render(<><SideRails brands={items(b, \"B\")} sections={items(c, \"S\")} brandsTitle=\"Car brands\" sectionsTitle=\"Part sections\" moreBrands=\"More brands\" moreSections=\"More sections\" /></>);\nconst scrollTo = (y: number) => act(() => { Object.defineProperty(window, \"scrollY\", { value: y, configurable: true }); window.dispatchEvent(new Event(\"scroll\")); });"
},
{
"old": "  });\n  it(\"hides both columns after scrolling down; a header button brings its column back while the mouse is on it, a click keeps it\", () => {\n    vi.useFakeTimers(); scrollTo(0); show();\n    scrollTo(400);\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"false\");\n    expect(screen.getByTestId(\"side-rail-sections\").dataset.shown).toBe(\"false\");\n    fireEvent.mouseEnter(screen.getByTestId(\"side-rail-btn-brands\"));\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"true\");\n    fireEvent.mouseLeave(screen.getByTestId(\"side-rail-btn-brands\")); act(() => { vi.advanceTimersByTime(300); });\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"false\");\n    fireEvent.click(screen.getByTestId(\"side-rail-btn-sections\"));\n    expect(screen.getByTestId(\"side-rail-sections\").dataset.shown).toBe(\"true\");\n    scrollTo(0);\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"true\");\n    vi.useRealTimers();\n  });\n  it(\"the header buttons are drawn only while the columns are on the page\", () => {\n    render(<SideRailButtons brandsLabel=\"Car brands\" sectionsLabel=\"Part sections\" />);\n    expect(screen.queryByTestId(\"side-rail-btn-brands\")).toBeNull();\n  });\n});",
"new": "  });\n  it(\"hides both columns after scrolling down; the mouse in the side space brings that column back, and back at the top both are there (patch-sell-on-leap)\", () => {\n    vi.useFakeTimers(); scrollTo(0); show();\n    expect(screen.getByTestId(\"side-rail-edge-brands\").className).toContain(\"pointer-events-none\");\n    scrollTo(400);\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"false\");\n    expect(screen.getByTestId(\"side-rail-sections\").dataset.shown).toBe(\"false\");\n    fireEvent.mouseEnter(screen.getByTestId(\"side-rail-edge-brands\"));\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"true\");\n    expect(screen.getByTestId(\"side-rail-sections\").dataset.shown).toBe(\"false\");\n    fireEvent.mouseLeave(screen.getByTestId(\"side-rail-edge-brands\")); act(() => { vi.advanceTimersByTime(300); });\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"false\");\n    scrollTo(0);\n    expect(screen.getByTestId(\"side-rail-brands\").dataset.shown).toBe(\"true\");\n    vi.useRealTimers();\n  });\n});"
}
]
},
{
"path": "apps/web-storefront/components/SellOnLeap.tsx",
"create": "/* patch-sell-on-leap: \"Sell on Leap · Free\" (\"افتح متجرك في ليب · مجانًا\"), the way into the supplier portal (it opens in a new tab).\n * Three places, one per screen size: the end of the white menu row (computer), the end of the navy bar's Home / Products / Sections (tablet),\n * a small gold link in the thin top line (phone). */\nimport { t, type Lang } from \"@/lib/i18n\";\n\nexport const SUPPLIER_PORTAL_URL = (process.env.NEXT_PUBLIC_SUPPLIER_PORTAL_URL || \"https://supplier.leapautoparts.com\").replace(/\\/+$/, \"\") + \"/\";\n\nconst Store = ({ size }: { size: number }) => (\n  <svg aria-hidden=\"true\" width={size} height={size} viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.1\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"shrink-0 text-signal\"><path d=\"M3 9l1.5-5h15L21 9\" /><path d=\"M4 9v11h16V9\" /><path d=\"M3 9h18\" /><path d=\"M9 20v-6h6v6\" /></svg>\n);\n\nconst LOOK = {\n  menu: \"ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep lg:flex\",\n  tablet: \"ms-auto flex min-h-[34px] items-center gap-2 rounded-[9px] border border-white/15 bg-white/10 px-2.5 text-[13px] font-extrabold text-white hover:bg-white/15\",\n  phone: \"flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:hidden\",\n} as const;\n\nexport default function SellOnLeap({ lang, where }: { lang: Lang; where: keyof typeof LOOK }) {\n  return (\n    <a href={SUPPLIER_PORTAL_URL} target=\"_blank\" rel=\"noopener\" data-testid={`sell-on-leap-${where}`} className={LOOK[where]}>\n      <Store size={where === \"phone\" ? 14 : 17} />\n      <span className=\"whitespace-nowrap\">{t(lang, \"sell_on_leap\")}</span>\n      <em className=\"rounded-md bg-signal px-1.5 py-px text-[11px] font-black not-italic text-on-signal max-md:text-[10px]\">{t(lang, \"sell_free\")}</em>\n    </a>\n  );\n}\n"
},
{
"path": "apps/web-storefront/components/SiteHeader.tsx",
"edits": [
{
"old": "import HeaderPin from \"./HeaderPin\";\nimport SideRailButtons from \"./SideRailButtons\";      // patch-side-rails: the brands and sections buttons (wide screens, home page)\nimport MobileTabBar from \"./MobileTabBar\";      // a phone: the bottom menu (Home, Sections, Search, Cart, Account)",
"new": "import HeaderPin from \"./HeaderPin\";\nimport SellOnLeap from \"./SellOnLeap\";      // patch-sell-on-leap (the side-column buttons are gone: a column comes back when the mouse goes to the side)\nimport MobileTabBar from \"./MobileTabBar\";      // a phone: the bottom menu (Home, Sections, Search, Cart, Account)"
},
{
"old": "          <span className=\"flex items-center gap-5\">\n            <Link href=\"/support\" className=\"hover:underline\">{t(lang, \"support\")}</Link>",
"new": "          <span className=\"flex items-center gap-5\">\n            <SellOnLeap lang={lang} where=\"phone\" />      {/* patch-sell-on-leap: a phone has no menu row */}\n            <Link href=\"/support\" className=\"hover:underline\">{t(lang, \"support\")}</Link>"
},
{
"old": "      <div className=\"relative bg-navy text-white\">      {/* patch-side-rails: relative, for the two side buttons */}\n        <SideRailButtons brandsLabel={t(lang, \"side_brands\")} sectionsLabel={t(lang, \"side_sections\")} />\n        <div className=\"mx-auto grid max-w-7xl items-center gap-x-6 gap-y-3 px-4 py-3 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2 max-md:px-3 max-md:py-2 sm:px-8 lg:py-2.5 lg:grid-cols-[auto_minmax(260px,1fr)_auto] lg:transition-[padding] lg:group-data-[scrolled=true]:py-1.5\">",
"new": "      <div className=\"relative bg-navy text-white\">      {/* patch-side-rails: relative, for the two side buttons */}\n        <div className=\"mx-auto grid max-w-7xl items-center gap-x-6 gap-y-3 px-4 py-3 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2 max-md:px-3 max-md:py-2 sm:px-8 lg:py-2.5 lg:grid-cols-[auto_minmax(260px,1fr)_auto] lg:transition-[padding] lg:group-data-[scrolled=true]:py-1.5\">"
},
{
"old": "            </NavDropdown>\n          </div>",
"new": "            </NavDropdown>\n            <SellOnLeap lang={lang} where=\"tablet\" />      {/* patch-sell-on-leap: the tablet's menu is here */}\n          </div>"
},
{
"old": "          <VehicleBar where=\"menu\" />\n        </div>",
"new": "          <VehicleBar where=\"menu\" />\n          <SellOnLeap lang={lang} where=\"menu\" />      {/* patch-sell-on-leap: the end of the menu row */}\n        </div>"
}
]
},
{
"path": "apps/web-storefront/components/SideRails.tsx",
"edits": [
{
"old": " * \"⋯\" that opens the whole list. No names under the icons: a name shows beside an icon while the mouse is on it. Scrolling down hides both columns\n * (they slide out in 0.8 s); the two header buttons (SideRailButtons) bring a column back while the mouse is on the button or the column, and a\n * click keeps it open until the page is back at the top. patch-side-rails-align: at the top of the page a column starts level with the first row's three boxes. Below 1440 px nothing here is drawn and the home page keeps its rows. */\n",
"new": " * \"⋯\" that opens the whole list. No names under the icons: a name shows beside an icon while the mouse is on it. Scrolling down hides both columns\n * (they slide out in 0.8 s). patch-sell-on-leap: no header buttons any more; moving the mouse into the empty space beside the page brings that\n * column back while the mouse stays there or on the column. patch-side-rails-align: at the top of the page a column starts level with the first row's three boxes. Below 1440 px nothing here is drawn and the home page keeps its rows. */\n"
},
{
"old": "  return (\n    <div",
"new": "  return (\n    <>\n    {/* patch-sell-on-leap: the empty space beside the page, under the header; the mouse there brings the column back (only after scrolling down) */}\n    <div\n      aria-hidden=\"true\"\n      data-testid={`side-rail-edge-${side}`}\n      onMouseEnter={() => s.scrolled && hoverRail(side, true)}\n      onMouseLeave={() => hoverRail(side, false)}\n      style={{ top: \"var(--header-h, 0px)\", width: \"max(80px, calc((100vw - 80rem) / 2))\", [start ? \"insetInlineStart\" : \"insetInlineEnd\"]: 0 }}\n      className={`fixed bottom-0 z-20 hidden min-[1440px]:block ${s.scrolled ? \"\" : \"pointer-events-none\"}`}\n    />\n    <div"
},
{
"old": "    </div>\n  );",
"new": "    </div>\n    </>\n  );"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "        <section className=\"mx-auto max-w-7xl px-4 pb-4 pt-5 max-md:pt-2 sm:px-8\" aria-labelledby=\"home-newest\">\n          <h2 id=\"home-newest\" className=\"mb-6 text-3xl font-bold tracking-tight max-md:sr-only\">{t(lang, \"newest_parts\")}</h2>\n          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}",
"new": "        <section className=\"mx-auto max-w-7xl px-4 pb-4 pt-5 max-md:pt-2 sm:px-8\" aria-labelledby=\"home-newest\">\n          <h2 id=\"home-newest\" className=\"sr-only\">{t(lang, \"newest_parts\")}</h2>      {/* patch-sell-on-leap: no visible title over the newest parts (it stays for screen readers) */}\n          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  side_sections: \"Part sections\",\n  show_fewer: \"Show fewer\",",
"new": "  side_sections: \"Part sections\",\n  sell_on_leap: \"Sell on Leap\",      // patch-sell-on-leap\n  sell_free: \"Free\",\n  show_fewer: \"Show fewer\","
},
{
"old": "  side_sections: \"أقسام القطع\",\n  show_fewer: \"عرض أقل\",",
"new": "  side_sections: \"أقسام القطع\",\n  sell_on_leap: \"افتح متجرك في ليب\",      // patch-sell-on-leap\n  sell_free: \"مجانًا\",\n  show_fewer: \"عرض أقل\","
}
]
},
{
"path": "apps/mobile/lib/features/account/account_screen.dart",
"edits": [
{
"old": "import '../../widgets/info_dot.dart';      // patch-info-dots\n",
"new": "import '../../widgets/info_dot.dart';      // patch-info-dots\nimport 'package:url_launcher/url_launcher.dart';      // patch-sell-on-leap\n"
},
{
"old": "          if (auth.isLoggedIn) slide('tier', const LoyaltyCard()),\n          slide('quick', _AcctCard(tiles: quickTiles)),",
"new": "          if (auth.isLoggedIn) slide('tier', const LoyaltyCard()),\n          slide('sell', const _SellOnLeapCard()),      // patch-sell-on-leap: open a shop on the supplier portal\n          slide('quick', _AcctCard(tiles: quickTiles)),"
},
{
"old": "    ));\n  }\n}\n",
"new": "    ));\n  }\n}\n\n// patch-sell-on-leap: \"Sell on Leap · Free\" (\"افتح متجرك في ليب · مجانًا\"), a navy card at the top of Account; it opens the supplier portal in the browser.\nconst String _supplierPortalUrl = String.fromEnvironment('SUPPLIER_PORTAL_URL', defaultValue: 'https://supplier.leapautoparts.com/');\n\nclass _SellOnLeapCard extends StatelessWidget {\n  const _SellOnLeapCard();\n\n  @override\n  Widget build(BuildContext context) {\n    final isAr = context.watch<LanguageState>().isArabic;\n    const gold = Color(0xFFF9B317);\n    const deep = Color(0xFF07202F);\n    final dark = Theme.of(context).brightness == Brightness.dark;\n    return Padding(\n      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),\n      child: Material(\n        color: Colors.transparent,\n        child: InkWell(\n          borderRadius: BorderRadius.circular(16),\n          onTap: () => launchUrl(Uri.parse(_supplierPortalUrl), mode: LaunchMode.externalApplication),\n          child: Ink(\n            padding: const EdgeInsets.all(14),\n            decoration: BoxDecoration(\n              borderRadius: BorderRadius.circular(16),\n              gradient: LinearGradient(colors: dark ? const [Color(0xFF123A52), Color(0xFF1A4C69)] : const [Color(0xFF0B3146), Color(0xFF13405C)]),\n            ),\n            child: Row(\n              children: [\n                Container(\n                  width: 44, height: 44,\n                  decoration: BoxDecoration(color: gold, borderRadius: BorderRadius.circular(12)),\n                  child: const Icon(Icons.storefront_outlined, color: deep, size: 24),\n                ),\n                const SizedBox(width: 12),\n                Expanded(\n                  child: Column(\n                    crossAxisAlignment: CrossAxisAlignment.start,\n                    children: [\n                      Row(\n                        children: [\n                          Flexible(child: Text(isAr ? 'افتح متجرك في ليب' : 'Sell on Leap', overflow: TextOverflow.ellipsis,\n                              style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800))),\n                          const SizedBox(width: 6),\n                          Container(\n                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),\n                            decoration: BoxDecoration(color: gold, borderRadius: BorderRadius.circular(6)),\n                            child: Text(isAr ? 'مجانًا' : 'Free', style: const TextStyle(color: deep, fontSize: 11, fontWeight: FontWeight.w900)),\n                          ),\n                        ],\n                      ),\n                      const SizedBox(height: 3),\n                      Text(isAr ? 'افتح متجرك مجانًا وبِع قطعك على ليب' : 'Open your shop for free and sell your parts on Leap',\n                          style: const TextStyle(color: Color(0xFFC9D6DE), fontSize: 12)),\n                    ],\n                  ),\n                ),\n                Icon(isAr ? Icons.chevron_left : Icons.chevron_right, color: gold),\n              ],\n            ),\n          ),\n        ),\n      ),\n    );\n  }\n}\n"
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
