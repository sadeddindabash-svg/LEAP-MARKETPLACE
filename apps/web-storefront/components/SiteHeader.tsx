import Link from "@/components/LocLink";
import { fetchCategories, fetchHomeText, fetchVehicleBrands } from "@/lib/api";
import { pickHomeText } from "@/lib/homeText";
import { isShopReachable } from "@/lib/net";
import { pickName, t, type Lang } from "@/lib/i18n";
import AccountMenu from "./AccountMenu";
import CartIcon from "./CartIcon";
import CurrencySwitcher from "./CurrencySwitcher";
import { Suspense } from "react";
import NavDropdown from "./NavDropdown";
import PhotoBox from "./PhotoBox";
import HeaderSearch from "./HeaderSearch";
import LanguageSwitcher from "./LanguageSwitcher";
import NotificationBell from "./NotificationBell";
import VehicleBar from "./VehicleBar";
import HeaderPin from "./HeaderPin";
import SellOnLeap from "./SellOnLeap";
import TabletPinnedSearch from "./TabletPinnedSearch";      // patch-more-panel      // patch-sell-on-leap (the side-column buttons are gone: a column comes back when the mouse goes to the side)
import MobileTabBar from "./MobileTabBar";      // a phone: the bottom menu (Home, Sections, Search, Cart, Account)

const actionClass = "relative flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/10";

// The header of every page, in the "Navy Workshop" theme: a thin bar (tagline, support, language), the main bar (logo, search, account, wishlist, alerts, cart), the menu
// (Home, Products, Sections). A Server Component: the menu's section names come from the real categories, in the page's language.
export default async function SiteHeader({ lang }: { lang: Lang }) {
  const [categories, reachable, homeText, brands] = await Promise.all([fetchCategories(), isShopReachable(process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000"), fetchHomeText(), fetchVehicleBrands().catch(() => [])]);      // patch-phone-web: the brands, for the phone's Brands tab
  return (
    // It stays on top while the page scrolls (from the large screen up): its top is minus the thin line's height, so that line scrolls away and the rest stays (HeaderPin).
    <header data-pin="" className="group z-40 max-md:sticky max-md:top-[calc(-1*var(--topbar-h,36px))] lg:sticky lg:top-[calc(-1*var(--topbar-h,36px))] lg:max-xl:static lg:transition-shadow lg:data-[scrolled=true]:shadow-[0_6px_18px_rgba(11,49,70,0.22)]">
      <HeaderPin />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-signal focus:px-4 focus:py-2 focus:font-bold focus:text-on-signal">{t(lang, "skip_to_content")}</a>
      <div data-topbar="" className="bg-navy-deep text-[13px] text-[#c9d6de]">
        <div className="mx-auto flex min-h-[30px] max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 md:text-[12.5px] max-md:min-h-7 max-md:justify-end sm:px-8">      {/* patch-shorter-bars: the thin line 36 -> 30 px */}
          {/* the top bar's message: not on a phone (support, currency and language stay) */}
          <span className="max-md:hidden">{pickHomeText(homeText?.topBar, lang, t(lang, "util_tagline"))}</span>
          <span className="flex items-center gap-5">
            <Link href="/support" className="hover:underline">{t(lang, "support")}</Link>
            <SellOnLeap lang={lang} where="phone" />      {/* patch-sell-on-leap; patch-big-tablet: after Support, on a phone and on a 1024-1279 px screen */}
            <CurrencySwitcher />
            <Suspense fallback={null}><LanguageSwitcher /></Suspense>
          </span>
        </div>
      </div>
      <div className="relative bg-navy text-white">      {/* patch-side-rails: relative, for the two side buttons */}
        <div className="mx-auto grid max-w-7xl items-center gap-x-6 gap-y-3 px-4 py-3 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2 max-md:px-3 max-md:py-2 sm:px-8 lg:py-2.5 lg:grid-cols-[auto_minmax(260px,1fr)_auto] lg:transition-[padding] lg:group-data-[scrolled=true]:py-1.5">
          {/* patch-more-panel: on a tablet the logo and the search stay at the top as the page scrolls (the menu row does not) */}
          <TabletPinnedSearch>
            <Link href="/" aria-label={t(lang, "logo_home_label")} className={`flex items-center gap-3 text-[22px] font-bold lg:text-[19px] ${lang === "ar" ? "tracking-normal" : "tracking-tight"}`}>
              {/* the logo, drawn like an engraving when the site opens (public/brand/leap-logo-animated.svg: the same as the portals and the apps) */}
              {/* eslint-disable-next-line @next/next/no-img-element -- an animated SVG is shown as it is (next/image would not play it) */}
              <img src="/brand/leap-logo-animated.svg" alt="" width={52} height={52} className="size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10" />      {/* patch-shorter-bars: a smaller logo on a computer */}
              <span className="whitespace-nowrap max-md:sr-only">{/* patch-tablet-line: the words are back on a tablet; patch-big-tablet: on one line */}{t(lang, "brand_lead")}<span className="font-medium"> {t(lang, "brand_rest")}</span></span>
            </Link>
            <HeaderSearch />
          </TabletPinnedSearch>
          {/* patch-ipad-header: the iPad upright (768-1023 px) has Home, Products and Sections here, beside the icons (the white menu row is hidden there) */}
          <div className="hidden items-center gap-1 md:max-lg:flex">
            <Link href="/" className="flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-bold text-white hover:bg-white/10">{t(lang, "nav_home")}</Link>
            <Link href="/search" className="flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-bold text-white hover:bg-white/10">{t(lang, "nav_products")}</Link>
            <NavDropdown
              rootClassName=""
              trigger={<>{t(lang, "nav_sections")}<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-data-[open=true]:rotate-180"><path d="M6 9l6 6 6-6" /></svg></>}
              triggerClassName="flex min-h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-3 text-[15px] font-bold text-white hover:bg-white/10"
              panelClassName="absolute inset-x-4 top-full z-30 mt-1 grid max-h-[70vh] grid-cols-5 gap-1 overflow-auto rounded-xl border border-line bg-white p-3 text-ink shadow-lg sm:inset-x-8"
            >
              {categories.map((c) => (
                <Link key={c.id} href={`/search?category=${encodeURIComponent(c.id)}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium hover:bg-chalk"><PhotoBox src={c.photoUrl} className="size-10" sizes="40px" /><span className="min-w-0 [overflow-wrap:anywhere]">{pickName(lang, c.nameEn, c.nameAr)}</span></Link>
              ))}
              <Link href="/search" className="rounded-lg px-3 py-2.5 text-sm font-bold text-navy underline hover:bg-chalk">{t(lang, "all_sections")}</Link>
            </NavDropdown>
          </div>
          {/* a phone: only the gold quotation icon, so the search is wider (the cart, the account and the alerts are in the bottom menu; the wishlist in Account) */}
          {/* patch-shorter-bars: on a computer each label sits beside its icon (not under it), and the number sits on the icon */}
          <nav aria-label={t(lang, "account_menu")} className="flex items-center justify-end gap-1 max-md:gap-0 max-md:[&>a>span:not([class])]:sr-only lg:[&_.flex-col]:min-h-10 lg:[&_.flex-col]:flex-row lg:[&_.flex-col]:gap-1.5 lg:[&_.flex-col]:px-2.5 lg:max-xl:gap-0 lg:max-xl:[&_.flex-col]:gap-1 lg:max-xl:[&_.flex-col]:px-1.5 lg:[&_.flex-col>.absolute]:-top-1.5 lg:[&_.flex-col>.absolute]:start-4 lg:[&_.flex-col>.absolute]:end-auto">
            {/* Get a quotation, car first (a phone: the gold icon) */}
            <Link href="/quotations/new" aria-label={t(lang, "get_quotation")} className="me-1 flex min-h-10 items-center lg:min-h-[38px] gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0 md:max-lg:hidden lg:max-xl:hidden">      {/* patch-tablet-line: on a tablet it is in the line under the menu */}
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
              <span className="max-md:sr-only">{t(lang, "get_quotation")}</span>
            </Link>
            <span aria-hidden="true" className="me-1 hidden h-8 w-px bg-white/20 md:max-lg:block" />
            <span className="contents max-md:hidden"><AccountMenu /></span>
            <Link href="/wishlist" className={`${actionClass} max-md:hidden`}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
              <span>{t(lang, "wishlist")}</span>
            </Link>
            <span className="contents max-md:hidden"><NotificationBell /></span>
            <span className="contents max-md:hidden"><CartIcon /></span>
          </nav>
        </div>
      </div>
      <nav aria-label="Main" className="border-b border-line bg-white text-ink max-md:hidden md:max-lg:hidden">
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-center gap-1 px-4 sm:px-8 lg:flex-nowrap">
          <Link href="/" className="flex min-h-12 items-center rounded-lg px-4 text-[15px] font-semibold hover:bg-chalk">{t(lang, "nav_home")}</Link>
          <Link href="/search" className="flex min-h-12 items-center rounded-lg px-4 text-[15px] font-semibold hover:bg-chalk">{t(lang, "nav_products")}</Link>
          <NavDropdown
            rootClassName=""
            trigger={<>{t(lang, "nav_sections")}<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-data-[open=true]:rotate-180"><path d="M6 9l6 6 6-6" /></svg></>}
            triggerClassName="flex min-h-12 cursor-pointer items-center gap-1 rounded-lg px-4 text-[15px] font-semibold hover:bg-chalk"
            panelClassName="absolute inset-x-0 top-full z-30 grid max-h-[70vh] grid-cols-2 gap-1 overflow-auto rounded-xl border border-line bg-white p-3 shadow-lg sm:grid-cols-3 lg:grid-cols-6"
          >
            {categories.map((c) => (
                <Link key={c.id} href={`/search?category=${encodeURIComponent(c.id)}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium hover:bg-chalk"><PhotoBox src={c.photoUrl} className="size-10" sizes="40px" /><span className="min-w-0 [overflow-wrap:anywhere]">{pickName(lang, c.nameEn, c.nameAr)}</span></Link>
              ))}
            <Link href="/search" className="rounded-lg px-3 py-2.5 text-sm font-bold text-navy underline hover:bg-chalk">{t(lang, "all_sections")}</Link>
          </NavDropdown>
          <VehicleBar where="menu" />
          <SellOnLeap lang={lang} where="menu" />      {/* patch-sell-on-leap: the end of the menu row */}
          {/* patch-big-tablet: at 1024-1279 px Get a quotation ends the menu row (Sell on Leap is in the thin top line there) */}
          <Link href="/quotations/new" className="ms-3 hidden min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-[13px] font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.35)] hover:brightness-105 lg:max-xl:flex">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
            {t(lang, "get_quotation")}
          </Link>
        </div>
      </nav>
      {/* patch-tablet-line: the line under the menu on a tablet: Sell on Leap and Get a quotation in one half, "Shopping for" in the other */}
      <VehicleBar where="row" after={
        <span className="hidden min-w-0 basis-1/2 items-center gap-2 md:max-lg:order-first md:max-lg:flex">
          <SellOnLeap lang={lang} where="tablet" />
          <Link href="/quotations/new" className="flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3 text-[12.5px] font-extrabold text-on-signal shadow-[0_3px_8px_rgba(227,159,12,0.35)] hover:brightness-105">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
            {t(lang, "get_quotation")}
          </Link>
        </span>
      } />
      <MobileTabBar sections={categories.map((c) => ({ id: c.id, name: pickName(lang, c.nameEn, c.nameAr), photoUrl: c.photoUrl }))} brands={brands.map((b) => ({ id: String(b.id), name: pickName(lang, b.name, b.nameAr), q: b.name, photoUrl: b.photoUrl }))} />
      {!reachable && <p role="alert" className="bg-[#a12a21] px-4 py-2 text-center text-sm font-semibold text-white">{t(lang, "shop_unreachable")}</p>}
    </header>
  );
}
