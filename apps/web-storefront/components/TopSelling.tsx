import Link from "@/components/LocLink";
import SafeImage from "@/components/SafeImage";
import ProductCard from "@/components/ProductCard";
import TopRow from "@/components/TopRow";      // patch-top-selling-layout
import { resolveImageUrl } from "@/lib/api";
import type { TopBrand, TopHead, TopModel, TopPart } from "@/lib/topSelling";
import { t, type Lang } from "@/lib/i18n";

// patch-top-selling-web: best sellers, top brands and top models of the buyer's country (design confirmed with the person via mockup).
// Server-safe (no hooks): the home page, the search page of a brand or car, the product page and the Garage use them.

const RANK = ["bg-[#F9B317] text-[#4A3500]", "bg-[#C9D1DA] text-[#1D2B36]", "bg-[#C98B58] text-[#2E1A0B]"];
const rankClass = (n: number) => RANK[n - 1] ?? "bg-white text-[#0B3146] border border-line";

/** The buyer's country in their language ("Saudi Arabia", "السعودية"), or null for the list of all countries. */
export function scopeName(lang: Lang, head: Pick<TopHead, "scope" | "scopeName">): string | null {
  if (!head.scope || head.scope === "ALL") return null;
  try {
    const n = new Intl.DisplayNames([lang === "ar" ? "ar" : "en"], { type: "region" }).of(head.scope);
    if (n && n !== head.scope) return n;
  } catch { /* the server's name */ }
  return head.scopeName;
}

/** "Best sellers in Saudi Arabia", "Popular now", ... */
export function bestTitle(lang: Lang, head: Pick<TopHead, "scope" | "scopeName" | "mode">): string {
  const c = scopeName(lang, head);
  if (head.mode === "best") return c ? t(lang, "ts_best_in", { country: c }) : t(lang, "ts_best");
  return c ? t(lang, "ts_popular_in", { country: c }) : t(lang, "ts_popular");
}

// patch-top-selling-layout: no line under the titles, less space, one row per list on every screen (TopRow: slides on a phone and a tablet,
// arrows on a computer), round brand logos, models that slide; "Top 10 brands" and "Top 10 models" on the home page.
function Heading({ id, title }: { id: string; title: string }) {
  return <h2 id={id} className="mb-0.5 text-2xl font-extrabold leading-tight tracking-tight text-navy max-md:text-xl">{title}</h2>;
}

const SECTION = "mx-auto max-w-7xl px-4 pt-3 max-md:pt-2 sm:px-8";
const ROW = "-mx-1 flex snap-x snap-mandatory overflow-x-auto px-1 pb-2 pt-2 [scrollbar-width:thin] [&>li]:flex-none [&>li]:snap-start xl:mx-0 xl:overflow-hidden xl:px-0";
const arrows = (lang: Lang) => ({ backLabel: t(lang, "ts_back"), nextLabel: t(lang, "ts_next") });

/** A row of ranked parts (the same cards as everywhere, with their place and, above the admin's minimum, how many sold). A computer shows 6. */
export function TopPartsRow({ id, title, parts, lang, ranked = true }: { id: string; title: string; parts: TopPart[]; lang: Lang; ranked?: boolean }) {
  if (!parts.length) return null;
  return (
    <section data-testid={id} className={SECTION} aria-labelledby={`${id}-h`}>
      <Heading id={`${id}-h`} title={title} />
      <TopRow {...arrows(lang)} className={`${ROW} gap-3 max-md:gap-2 max-md:[&>li]:w-[164px] md:[&>li]:w-[220px] xl:[&>li]:w-[calc((100%_-_60px)/6)]`}>
        {parts.map((p) => <ProductCard key={p.id} product={p} lang={lang} rank={ranked ? p.topRank : undefined} sold={ranked ? p.topSold : null} />)}
      </TopRow>
    </section>
  );
}

/** Top 10 brands: round logos with their place and "Up 2" when a brand climbed. A computer shows 10 in a row. */
export function TopBrandsGrid({ brands, lang }: { brands: TopBrand[]; lang: Lang }) {
  if (!brands.length) return null;
  return (
    <section data-testid="top-brands" className={SECTION} aria-labelledby="top-brands-h">
      <Heading id="top-brands-h" title={t(lang, "ts_top10_brands")} />
      <TopRow {...arrows(lang)} className={`${ROW} gap-2 md:gap-3.5 xl:gap-4 max-md:[&>li]:w-[76px] md:[&>li]:w-[88px] xl:[&>li]:w-[calc((100%_-_144px)/10)]`}>
        {brands.slice(0, 10).map((b) => (
          <li key={b.id} className="min-w-0">
            <Link href={`/search?brandId=${encodeURIComponent(b.id)}`} data-testid="top-brand" className="group relative flex flex-col items-center gap-1 text-center">
              <span aria-label={t(lang, "ts_rank", { n: b.rank })} className={`absolute start-0 top-0 z-[1] grid min-w-6 place-items-center rounded-[8px] px-1.5 py-0.5 text-xs font-extrabold shadow-sm ${rankClass(b.rank)}`}>{b.rank}</span>
              <span className="relative grid size-[60px] place-items-center overflow-hidden rounded-full border-[1.5px] border-line bg-white text-[13px] font-black uppercase text-[#6c7c88] transition-colors group-hover:border-signal md:size-[68px] xl:size-20">
                {b.photoUrl ? <SafeImage src={resolveImageUrl(b.photoUrl)} alt="" fill sizes="80px" className="object-cover mix-blend-multiply" unoptimized /> : b.nameEn.replace(/[^A-Za-z]/g, "").slice(0, 2)}
              </span>
              <span title={b.name} className="block w-full truncate text-xs font-bold leading-tight text-ink">{b.name}</span>
              {b.up > 0 ? <span className="text-[11px] font-extrabold leading-none text-[#13714B]">↑ {t(lang, "ts_climbed", { n: b.up })}</span> : null}
            </Link>
          </li>
        ))}
      </TopRow>
    </section>
  );
}

/** Top 10 models: dark cards with the car's photo (from Vehicle Data), the place and the brand, in one row. A computer shows 5. */
export function TopModelsGrid({ models, lang, id = "top-models", title }: { models: TopModel[]; lang: Lang; id?: string; title?: string }) {
  if (!models.length) return null;
  return (
    <section data-testid={id} className={`${SECTION} pb-2`} aria-labelledby={`${id}-h`}>
      <Heading id={`${id}-h`} title={title ?? t(lang, "ts_top10_models")} />
      <TopRow {...arrows(lang)} className={`${ROW} gap-3 max-md:gap-2 max-md:[&>li]:w-[calc((100%_-_16px)/3.2)] md:[&>li]:w-[230px] xl:[&>li]:w-[calc((100%_-_48px)/5)]`}>
        {models.slice(0, 10).map((m) => (
          <li key={m.id}>
            <Link href={`/search?brandId=${encodeURIComponent(m.brandId)}&modelId=${encodeURIComponent(m.id)}`} data-testid="top-model"
              className="relative flex h-[140px] flex-col justify-end overflow-hidden rounded-[16px] bg-gradient-to-br from-[#1A4A66] to-[#07202F] p-3 text-white max-md:h-[100px] max-md:p-2.5 xl:h-[150px]">
              {m.photoUrl && <SafeImage src={resolveImageUrl(m.photoUrl)} alt="" fill sizes="(max-width: 768px) 33vw, 240px" className="object-cover opacity-80" unoptimized />}
              <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#07202F] via-[#07202F]/40 to-transparent" />
              <span aria-label={t(lang, "ts_rank", { n: m.rank })} className={`absolute start-2 top-2 grid min-w-7 place-items-center rounded-[9px] px-1.5 py-1 text-sm font-extrabold leading-none ${rankClass(m.rank)}`}>{m.rank}</span>
              <span className="relative block truncate text-base font-extrabold leading-tight max-md:text-sm">{m.name}</span>
              <span className="relative block truncate text-xs text-[#BFD0DC] max-md:text-[11px]">{m.brandName}</span>
            </Link>
          </li>
        ))}
      </TopRow>
    </section>
  );
}

/** On the product page: "Best seller · #1 in Bumper Bracket in Saudi Arabia" (the top 10 of its part in the buyer's country). */
export function BestSellerBadge({ badge, head, lang }: { badge: { rank: number; part: string; best: boolean }; head: Pick<TopHead, "scope" | "scopeName">; lang: Lang }) {
  const c = scopeName(lang, head);
  return (
    <p data-testid="best-seller-badge" className="mt-2 inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-[#F3D58A] bg-[#FFF4CC] px-3 py-1 text-[13px] font-extrabold text-[#6B4E00]">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" /></svg>
      {t(lang, badge.best ? "ts_badge_best" : "ts_badge_popular", { n: badge.rank, part: badge.part })}{c ? ` ${t(lang, "ts_badge_country", { country: c })}` : ""}
    </p>
  );
}
