// patch-brand-links: a brand opens its parts with the brand chosen in the Brand filter (?brandId=), not as a word search (?q=)
import type { Metadata } from "next";
import TileRow from "@/components/TileRow";
import StatTile from "@/components/StatTile";
import SectionTile from "@/components/SectionTile";
import BrandTile from "@/components/BrandTile";
import SideRails from "@/components/SideRails";      // patch-side-rails
import TabletTileBoxes from "@/components/TabletTileBoxes";      // patch-tablet-home
import HeroPicker from "@/components/HeroPicker";
import { JsonLd } from "@/components/JsonLd";
import InfiniteProductGrid from "@/components/InfiniteProductGrid";
import AnnouncementBar from "@/components/AnnouncementBar";
import { fetchAnnouncements, fetchCategories, fetchHomeBanner, fetchHomePictures, fetchHomeText, fetchProducts, fetchSiteStats, fetchVehicleBrands, resolveImageUrl } from "@/lib/api";
import { fetchTopForMyCar, fetchTopHome } from "@/lib/topSelling";      // patch-top-selling-web
import { homeFontStyle } from "@/lib/homeFonts";
import HomeFontLink from "@/components/HomeFontLink";
import { HEADLINE_SIZE_CLASS, SUBHEADLINE_SIZE_CLASS, pickHomeText } from "@/lib/homeText";
import { pickName, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { alternatesFor, websiteJsonLd } from "@/lib/seo";
import HomeBanner from "@/components/HomeBanner";
import { viewSlides } from "@/lib/homeBanner";
import { TopPartsRow, TopBrandsGrid, TopModelsGrid, bestTitle } from "@/components/TopSelling";      // patch-top-selling-web

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: alternatesFor(await getLang(), "/") };
}

const number = (n: number) => n.toLocaleString("en-US");      // Western digits in both languages, like the rest of the page
const NEWEST_PAGE_SIZE = 10;      // patch-cards-five: two full rows of 5
// The picture tile of each total: a plain placeholder until a real photo is chosen for it.
const STAT_ICONS: Record<string, string[]> = {
  parts: ["M21 8 12 3 3 8v8l9 5 9-5V8Z", "m3 8 9 5 9-5M12 13v8"],
  brands: ["M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6l-8-3Z", "m9 12 2 2 4-4"],
  models: ["M5 16v-5l2-5h10l2 5v5M3 16h18M7 16v2M17 16v2", "M7.5 12.5h.01M16.5 12.5h.01"],
  countries: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"],
};

// The home page ("Navy Workshop"): find a part for your car, the real totals, shop by section and by brand (one row each, "More" opens the rest), and the newest parts, which load as you scroll. A Server Component: everything here is real data, in real
// HTML, in the page's language, which is the whole point of having this site next to the mobile app (a search engine reads it as it is).
export default async function HomePage() {
  const lang = await getLang();
  // The banner is optional: if it cannot be read (or is not set up) the home page simply shows the headline, as it always did.
  const bannerPromise = (async () => { try { return await fetchHomeBanner(); } catch { return null; } })();
  const [categories, products, brands, announcements, totals, pictures, homeText, top, topCar] = await Promise.all([fetchCategories(), fetchProducts({ sort: "newest", lang }), fetchVehicleBrands(), fetchAnnouncements(), fetchSiteStats(), fetchHomePictures(), fetchHomeText(), fetchTopHome(lang), fetchTopForMyCar(lang)]);      // patch-top-selling-web: + top, topCar
  const newest = products.slice(0, NEWEST_PAGE_SIZE);
  const banner = await bannerPromise;
  const bannerSlides = banner?.mode === "banner" ? viewSlides(banner, lang, resolveImageUrl) : [];
  const showBanner = bannerSlides.length > 0;
  // The four real totals counted by the server (not the length of a list that was fetched). If the server cannot give them, the row is left out rather than showing numbers that are not true.
  const stats = totals ? [
    { icon: "parts", n: totals.parts, picture: pictures?.parts ?? null, label: t(lang, "home_stat_parts") }, { icon: "brands", n: totals.brands, picture: pictures?.brands ?? null, label: t(lang, "home_stat_brands") },
    { icon: "models", n: totals.models, picture: pictures?.models ?? null, label: t(lang, "home_stat_models") }, { icon: "countries", n: totals.countries, picture: pictures?.countries ?? null, label: t(lang, "home_stat_countries") },
  ] : [];

  return (
    <div>
      {/* The announcement line belongs to the HOME page only: it is no longer in the header, so no other page has it. */}
      <AnnouncementBar announcements={announcements} />
      {/* patch-side-rails: the brands and sections as two columns of icons beside the page (1440 px and up) */}
      <SideRails
        brands={brands.map((b) => ({ id: String(b.id), href: `/search?brandId=${encodeURIComponent(String(b.id))}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}
        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}
        brandsTitle={t(lang, "side_brands")} sectionsTitle={t(lang, "side_sections")} moreBrands={t(lang, "more_brands")} moreSections={t(lang, "more_sections")} closeLabel={t(lang, "cancel")}
      />
      <JsonLd data={websiteJsonLd()} />
      {/* The left side of the hero is EITHER the headline and sub-headline OR the banner (one switch in the admin portal), never both. The banner is as big as the finder box beside it. The page keeps its h1 for search engines either way. */}
      {/* Every block of the page is 20 px (pt-5) below the one above it: the same space as between the product cards (gap-5). */}
      <section className={`mx-auto grid max-w-7xl px-4 pt-5 max-md:gap-2.5 max-md:pt-2.5 sm:px-8 ${showBanner ? "gap-5 md:max-lg:grid-cols-2 md:max-lg:gap-3.5 md:max-lg:pt-4 lg:h-[200px] lg:grid-cols-3 lg:items-stretch" : "items-center gap-12 lg:grid-cols-[1.1fr_1fr]"}`} aria-labelledby="home-h1">
        {showBanner ? (
          <>
            <h1 id="home-h1" className="sr-only">{pickHomeText(homeText?.headline, lang, t(lang, "hero_title"))}</h1>
            <HomeBanner slides={bannerSlides} rtl={lang === "ar"} />
            {/* patch-hero-row: on a computer the four numbers are the FIRST of three boxes of the same width (numbers, photos, Find parts; mirrored in
                Arabic), as a 2 x 2 navy block; on a tablet they come under the other two; not on a phone */}
            {stats.length > 0 && (
              <ul data-testid="stat-ribbon" className="grid grid-cols-2 grid-rows-2 overflow-hidden rounded-[16px] bg-gradient-to-br from-[#0B3146] to-[#07202F] shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:hidden md:max-lg:h-[170px] lg:order-first lg:h-full" aria-label="Leap Auto Parts">      {/* patch-tablet-home: on a tablet the numbers and Find parts are side by side under the banner, 170 px high */}
                {stats.map((s) => <StatTile key={s.icon} n={number(s.n)} label={s.label} paths={STAT_ICONS[s.icon]} picture={s.picture} />)}
              </ul>
            )}
          </>
        ) : (
          <div>
            <HomeFontLink fonts={[homeText?.headline.font, homeText?.subheadline.font]} />
            <h1 id="home-h1" style={homeFontStyle(homeText?.headline.font)} className={`${HEADLINE_SIZE_CLASS[homeText?.headline.size ?? "large"]} font-bold leading-[1.08] tracking-tight text-navy`}>{pickHomeText(homeText?.headline, lang, t(lang, "hero_title"))}</h1>
            <p style={homeFontStyle(homeText?.subheadline.font)} className={`mt-4 max-w-lg ${SUBHEADLINE_SIZE_CLASS[homeText?.subheadline.size ?? "medium"]} text-muted`}>{pickHomeText(homeText?.subheadline, lang, t(lang, "hero_lead"))}</p>
          </div>
        )}
        <HeroPicker />
      </section>

      {stats.length > 0 && !showBanner && (      /* patch-hero-row: with the banner, the numbers are in the row above */
        <section className="mx-auto max-w-7xl px-4 pt-5 max-md:hidden sm:px-8" aria-label="Leap Auto Parts">          {/* the totals: not on a phone */}
          <ul data-testid="stat-ribbon" className="grid grid-cols-2 overflow-hidden rounded-[18px] bg-gradient-to-r from-[#07202F] via-[#0B3146] to-[#123E57] shadow-[0_18px_34px_-22px_rgba(7,32,47,0.8)] rtl:bg-gradient-to-l lg:grid-cols-4">      {/* patch-stats-ribbon: one navy ribbon */}      {/* patch-stats-clean: no icons, no gold lines */}
            {stats.map((s) => <StatTile key={s.icon} n={number(s.n)} label={s.label} paths={STAT_ICONS[s.icon]} picture={s.picture} />)}
          </ul>
        </section>
      )}
      {/* patch-big-tablet: at 1024-1279 px the two boxes are used too (TabletTileBoxes) and the rows are hidden */}
      {/* patch-more-panel: on a phone the brands and sections rows are not shown (they are in the bottom menu: Sections and Brands) */}
      {/* patch-tablet-home: on a tablet, brands and sections are two boxes side by side (2 rows of 4 each) instead of the two rows below */}
      <TabletTileBoxes
        brands={brands.map((b) => ({ id: String(b.id), href: `/search?brandId=${encodeURIComponent(String(b.id))}`, name: pickName(lang, b.name, b.nameAr), photo: b.photoUrl }))}
        sections={categories.map((c) => ({ id: String(c.id), href: `/search?category=${encodeURIComponent(c.id)}`, name: pickName(lang, c.nameEn, c.nameAr), photo: c.photoUrl }))}
        brandsTitle={t(lang, "shop_by_brand")} sectionsTitle={t(lang, "shop_by_section")} moreLabel={t(lang, "more_short")} fewerLabel={t(lang, "cancel")}
      />
      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 max-md:hidden md:max-lg:hidden lg:max-xl:hidden min-[1440px]:hidden" aria-labelledby="home-sections">      {/* patch-side-rails: 1440 px and up, the sections are a column beside the page */}
          {/* a phone: no title over the sliding sections (it stays for screen readers) */}
          <h2 id="home-sections" className="mb-6 text-3xl font-bold tracking-tight max-md:sr-only">{t(lang, "shop_by_section")}</h2>
          <TileRow phoneSlide variant="wide" defaultColumns={5} gridClassName="grid grid-cols-4 gap-x-2 gap-y-3 md:grid-cols-3 md:gap-4 lg:grid-cols-5 lg:max-xl:grid-cols-6 lg:max-xl:gap-3 md:max-lg:grid-cols-4 md:max-lg:gap-3" moreLabel={t(lang, "more_sections")} fewerLabel={t(lang, "show_fewer")}>
            {categories.map((c) => <SectionTile key={c.id} href={`/search?category=${encodeURIComponent(c.id)}`} name={pickName(lang, c.nameEn, c.nameAr)} photo={c.photoUrl} />)}
          </TileRow>
        </section>
      )}
      {brands.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-5 max-md:pt-2 sm:px-8 max-md:hidden md:max-lg:hidden lg:max-xl:hidden min-[1440px]:hidden" aria-labelledby="home-brands">      {/* patch-side-rails: 1440 px and up, the brands are a column beside the page */}
          {/* a phone: no title over the sliding brands (it stays for screen readers) */}
          <h2 id="home-brands" className="mb-6 text-3xl font-bold tracking-tight max-md:sr-only">{t(lang, "shop_by_brand")}</h2>
          <TileRow phoneSlide variant="round" defaultColumns={6} maxCollapsed={9} phoneCollapsed={7} tabletCollapsed={13} gridClassName="grid grid-cols-4 gap-x-1.5 gap-y-3 md:grid-cols-5 md:gap-x-4 md:gap-y-4 xl:grid-cols-10 md:max-lg:grid-cols-7 md:max-lg:gap-x-2" moreLabel={t(lang, "more_brands")} fewerLabel={t(lang, "show_fewer")}>
            {brands.map((b) => <BrandTile key={b.id} href={`/search?brandId=${encodeURIComponent(String(b.id))}`} name={pickName(lang, b.name, b.nameAr)} photo={b.photoUrl} />)}
          </TileRow>
        </section>
      )}

      {/* patch-top-selling-web: the buyer's car first (the car they shop for), then the best sellers, top brands and top models of their country */}
      {topCar && topCar.carName && <TopPartsRow id="top-for-car" title={t(lang, "ts_for_car", { car: topCar.carName })} subtitle={t(lang, "ts_for_car_sub", { car: topCar.carName })} parts={topCar.parts} lang={lang} />}
      {top && <TopPartsRow id="top-parts" title={bestTitle(lang, top)} subtitle={t(lang, top.mode === "best" ? "ts_parts_sub" : "ts_popular_sub")} parts={top.parts} lang={lang} />}
      {top && <TopBrandsGrid brands={top.brands} lang={lang} />}
      {top && <TopModelsGrid models={top.models} lang={lang} />}

      {newest.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-4 pt-5 max-md:pt-2 sm:px-8" aria-labelledby="home-newest">
          <h2 id="home-newest" className="sr-only">{t(lang, "newest_parts")}</h2>      {/* patch-sell-on-leap: no visible title over the newest parts (it stays for screen readers) */}
          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}
          <InfiniteProductGrid id="home-newest-grid" source={{ kind: "newest" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName="grid grid-cols-2 gap-5 max-md:gap-2 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4" />      {/* patch-cards-five: 5 cards in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */}
        </section>
      )}
    </div>
  );
}
