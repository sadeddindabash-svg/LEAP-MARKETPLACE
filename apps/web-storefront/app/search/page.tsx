import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "@/components/LocLink";
import { fetchCategories, fetchPartsForCategory, fetchProductsPaginated, type CategoryPart } from "@/lib/api";
import { fetchTopForBrand, fetchTopForCar } from "@/lib/topSelling";      // patch-top-selling-web
import { TopPartsRow, TopModelsGrid } from "@/components/TopSelling";      // patch-top-selling-web
import InfiniteProductGrid from "@/components/InfiniteProductGrid";
import { pickName, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { SearchFilters } from "@/components/SearchFilters";
import { filterHref, readExtraFilters } from "@/lib/searchFilters";
import { alternatesFor, categoryPageDescription, categoryPageTitle, robotsFor, searchIndexing } from "@/lib/seo";
import { categoryPath } from "@/lib/landing";      // patch-seo-launch
import { slugify } from "@/lib/slug";

const PAGE_SIZE = 25;      // patch-cards-five: five full rows of 5

interface PageProps {
  searchParams: Promise<{ q?: string; category?: string; part?: string; generationId?: string; year?: string; versionId?: string; brandId?: string; modelId?: string; page?: string; sort?: string; minPrice?: string; maxPrice?: string; maxDeliveryDays?: string }>;
}

export async function generateMetadata({
  searchParams,
}: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const { q, category, part } = params;
  // A category page is a real landing page: indexed, with its own title. Every other combination (a typed query, a vehicle filter, page 2...) is a variation of
  // it: followed, but kept out of the index and pointing at the category page as the one real version (see searchIndexing in lib/seo.ts).
  const lang = await getLang();
  const { index, canonicalPath } = searchIndexing(params);
  let title = q ? t(lang, "search_results_for", { q }) : t(lang, "search_all_parts");
  let description: string | undefined;
  let landing: string | undefined;      // patch-seo-launch: the clean address of this category (or part) page
  if (!q && category) {
    const found = (await fetchCategories()).find((c) => c.id === category);
    if (found) {
      landing = part ? `${categoryPath(found)}/${slugify(part)}` : categoryPath(found);
      const categoryName = pickName(lang, found.nameEn, found.nameAr);
      title = part ? `${part} — ${categoryName}` : categoryPageTitle(categoryName, lang);          // a part page is titled by its part
      description = categoryPageDescription(categoryName, lang);
    }
  }
  return { title, description, alternates: alternatesFor(lang, landing ?? canonicalPath), robots: robotsFor(index && !landing) };      // patch-seo-launch: the clean address is the indexed one
}

// Real Server Component -- re-fetches real, filtered results on every
// real navigation (a new search query, category, real vehicle
// fitment, or page number is a real new page request in this model),
// so a search engine can index each real filtered result page on its
// own, with its own real URL.
export default async function SearchPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const { q, category, part, generationId, year, versionId, page } = sp;
  const brandId = sp.brandId && /^[\w.:\-]{1,120}$/.test(sp.brandId) ? sp.brandId : undefined;          // the car chosen step by step (brand, then model, then year)
  const modelId = sp.modelId && /^[\w.:\-]{1,120}$/.test(sp.modelId) ? sp.modelId : undefined;
  const extra = readExtraFilters((n) => sp[n as keyof typeof sp]);          // sort, price range, delivery time (checked; anything odd is ignored)
  const lang = await getLang();
  const pageNum = Math.max(Number(page) || 1, 1);
  const [categories, { items: products, total, unreachable }, sectionParts] = await Promise.all([
    fetchCategories(),
    fetchProductsPaginated({ search: q, category, part, generationId, year: year ? Number(year) : undefined, versionId, brandId, modelId, ...extra, page: pageNum, limit: PAGE_SIZE, lang }),
    part && category ? fetchPartsForCategory(category).catch((): CategoryPart[] => []) : Promise.resolve<CategoryPart[]>([]),          // only for the part's name in the page's language
  ]);
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  // patch-top-selling-web: a brand's or a car's page (first page, nothing else chosen): its best sellers above the results
  const plain = pageNum === 1 && !q && !category && !part && !generationId && !versionId && !year && !Object.values(extra).some(Boolean);
  const top = plain && brandId && modelId ? await fetchTopForCar(modelId, lang) : plain && brandId ? await fetchTopForBrand(brandId, lang) : null;
  const sectionName = category ? (() => { const c = categories.find((x) => x.id === category); return c ? pickName(lang, c.nameEn, c.nameAr) : category; })() : null;
  const current = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string"));
  // A link to another page of the SAME results: every filter is kept (search words, section, part, car, sort, price, delivery), only the page changes.
  const pageHref = (p: number) => {
    const href = filterHref(current, {});
    return p > 1 ? `${href}${href.includes("?") ? "&" : "?"}page=${p}` : href;
  };
  // The title says what is being looked at: the part, else the section, else the search words; under it, where, and how many parts (fit the car).
  const partInfo = part ? sectionParts.find((p) => p.nameEn === part) : undefined;
  const title = (part && (partInfo ? pickName(lang, partInfo.nameEn, partInfo.nameAr) : part)) || sectionName || (q ? t(lang, "search_results_for", { q }) : t(lang, "search_all_parts"));
  const countText = generationId || modelId || brandId
    ? (total === 1 ? t(lang, "sf_fit_car_one") : t(lang, "sf_fit_car_many", { n: total }))
    : (total === 1 ? t(lang, "parts_found_one") : t(lang, "parts_found", { n: total }));
  const heading = (
    <div>          {/* not shown on any screen (SearchFilters keeps it for screen readers and search engines): the filters and the chips say what is shown */}
      <h1 className="text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      <p className="mt-1 text-sm text-muted">{part && sectionName ? `${t(lang, "sf_in_section", { section: sectionName })} · ` : ""}{countText}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-2 pb-8 pt-2 sm:px-4 lg:px-6">
      {/* no second search box on any screen: the one at the top of the page is enough */}

      {/* The title, the car, ONE bar of filters (section, part, price, delivery, sort) and the filters that are on, as chips: all in one place above the results, which keep
          four columns. A real <Suspense> boundary is required around useSearchParams() (a production build fails without one); its fallback is the title alone. */}
      <Suspense fallback={<div className="sr-only">{heading}</div>}>
        <SearchFilters sections={categories.map((c) => ({ id: c.id, nameEn: c.nameEn, nameAr: c.nameAr }))} heading={heading} />
      </Suspense>
      {top && top.parts.length > 0 && (
        <div className="-mx-2 mb-2 sm:-mx-4 lg:-mx-6 [&>section]:px-2! sm:[&>section]:px-4! lg:[&>section]:px-6!">
          <TopPartsRow id="top-here" title={modelId && top.carName ? t(lang, "ts_brand_best", { brand: top.carName }) : top.brandName ? t(lang, "ts_brand_best", { brand: top.brandName }) : t(lang, top.mode === "best" ? "ts_best" : "ts_popular")} parts={top.parts} lang={lang} />
          {!modelId && top.models && top.models.length > 1 && <TopModelsGrid id="top-here-models" models={top.models} lang={lang} title={t(lang, "ts_top_models")} />}{/* patch-top-selling-layout: a brand's own models keep "Top models" */}
        </div>
      )}
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        <div className="min-w-0 flex-1">
          {products.length === 0 ? (
            <p className="text-muted">
              {unreachable
                ? t(lang, "shop_unreachable")
                : generationId || modelId || brandId
                  ? t(lang, "no_parts_vehicle")
                  : t(lang, "no_parts_search")}
            </p>
          ) : (
            <>
              {pageNum > 1 && <p className="mb-4"><Link href={pageHref(1)} className="text-sm font-bold text-navy underline underline-offset-4">{t(lang, "grid_back_to_start")}</Link></p>}
              {/* The first page is drawn here, on the server (in the page's HTML); the rest loads as the buyer scrolls. The key starts a fresh list whenever the search or a filter changes. */}
              <InfiniteProductGrid
                key={`${filterHref(current, {})}|${pageNum}`}
                id="results"
                source={{ kind: "search", params: { q, category, part, generationId, year: year ? Number(year) : undefined, versionId, brandId, modelId, ...extra } }}
                initial={products}
                total={total}
                startPage={pageNum}
                pageSize={PAGE_SIZE}
                gridClassName="grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */
              />
            </>
          )}

          {/* Real pagination controls (new) -- closes a real, confirmed
              gap: GET /catalog/products had no pagination at all before
              this, so every existing page fetched the ENTIRE real
              catalog on every request. Only rendered when there's
              genuinely more than one real page -- an honest, not just
              cosmetic, hidden state. */}
          {totalPages > 1 && (
            <>
              {/* Without JavaScript the list cannot load itself: ordinary links to the other pages. */}
              <noscript>
                <nav className="mt-8 flex items-center justify-center gap-2" aria-label={t(lang, "search_pages_nav")}>
                  <Link
                    href={pageHref(pageNum - 1)}
                    aria-disabled={pageNum <= 1}
                    className={`rounded-md border border-line px-3 py-1.5 text-sm ${pageNum <= 1 ? "pointer-events-none opacity-40" : "hover:border-ink"}`}
                  >
                    {t(lang, "previous")}
                  </Link>
                  <span className="text-sm text-muted px-2">
                    {t(lang, "page_x_of_y", { page: pageNum, total: totalPages })}
                  </span>
                  <Link
                    href={pageHref(pageNum + 1)}
                    aria-disabled={pageNum >= totalPages}
                    className={`rounded-md border border-line px-3 py-1.5 text-sm ${pageNum >= totalPages ? "pointer-events-none opacity-40" : "hover:border-ink"}`}
                  >
                    {t(lang, "next")}
                  </Link>
                </nav>

              </noscript>
              {/* With JavaScript the same links stay in the page, out of sight, so a search engine can still follow them to every page of results. */}
              <div aria-hidden="true" className="sr-only">
                <Link href={pageHref(Math.max(pageNum - 1, 1))} tabIndex={-1}>{t(lang, "previous")}</Link>
                <Link href={pageHref(Math.min(pageNum + 1, totalPages))} tabIndex={-1}>{t(lang, "next")}</Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
