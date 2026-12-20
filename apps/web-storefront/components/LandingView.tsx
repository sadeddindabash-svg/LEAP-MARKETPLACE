// patch-seo-launch: one clean landing page (a category, a part, a car, a part for a car): its own heading and links, the parts (24, then more as the buyer
// scrolls), and a link to the full search with every filter. The breadcrumb trail goes to search engines too.
import Link from "@/components/LocLink";
import InfiniteProductGrid from "@/components/InfiniteProductGrid";
import { JsonLd } from "@/components/JsonLd";
import { fetchProductsPaginated, type ProductSummary } from "@/lib/api";
import { localizePath, t, type Lang } from "@/lib/i18n";
import { breadcrumbJsonLd } from "@/lib/seo";

const PAGE_SIZE = 25;      // patch-cards-five: five full rows of 5

export type LandingFilter = { category?: string; part?: string; brandId?: string; modelId?: string };

/** The first page of the parts a landing page shows (also used by its metadata: a page with no parts is kept out of search results). */
export function landingProducts(lang: Lang, filter: LandingFilter): Promise<{ items: ProductSummary[]; total: number; unreachable?: boolean }> {
  return fetchProductsPaginated({ ...filter, page: 1, limit: PAGE_SIZE, lang });
}

export default async function LandingView({ lang, title, intro, filter, links, crumbs, searchHref }: {
  lang: Lang;
  title: string;
  intro: string;
  filter: LandingFilter;
  links: { href: string; label: string }[];
  crumbs: { name: string; path: string }[];
  searchHref: string;
}) {
  const { items, total, unreachable } = await landingProducts(lang, filter);
  return (
    <div className="mx-auto max-w-7xl px-2 pb-8 pt-3 sm:px-4 lg:px-6">
      <JsonLd data={breadcrumbJsonLd(crumbs.map((c) => ({ name: c.name, path: localizePath(lang, c.path) })))} />
      <nav aria-label={t(lang, "nav_home")} className="mb-2 flex flex-wrap items-center gap-1.5 text-sm text-muted">
        {crumbs.map((c, i) => (
          <span key={c.path} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">›</span>}
            {i < crumbs.length - 1 ? <Link href={c.path} className="hover:text-navy hover:underline">{c.name}</Link> : <span className="text-ink">{c.name}</span>}
          </span>
        ))}
      </nav>
      <h1 className="text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-muted">{intro}</p>
      {links.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {links.map((l) => (
            <li key={l.href}><Link href={l.href} className="inline-flex min-h-9 items-center rounded-full border border-line bg-white px-3 text-sm font-semibold text-navy hover:border-navy">{l.label}</Link></li>
          ))}
        </ul>
      )}
      <p className="mt-4"><Link href={searchHref} className="inline-flex min-h-10 items-center rounded-[10px] border-[1.5px] border-navy px-4 text-sm font-bold text-navy hover:bg-chalk">{t(lang, "seo_filter_sort")}</Link></p>
      <div className="mt-5">
        {items.length === 0 ? (
          <p className="text-muted">{t(lang, unreachable ? "shop_unreachable" : "no_parts_search")}</p>
        ) : (
          <InfiniteProductGrid
            id="results"
            source={{ kind: "search", params: { ...filter } }}
            initial={items}
            total={total}
            startPage={1}
            pageSize={PAGE_SIZE}
            gridClassName="grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4" /* patch-cards-five: 5 in a row on a computer */      /* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */
          />
        )}
      </div>
    </div>
  );
}
