import Link from "@/components/LocLink";
import SafeImage from "@/components/SafeImage";
import ProductCard from "@/components/ProductCard";
import { resolveImageUrl } from "@/lib/api";
import type { TopBrand, TopHead, TopModel, TopPart } from "@/lib/topSelling";
import { t, type Lang } from "@/lib/i18n";

// patch-top-selling-web: best sellers, top brands and top models of the buyer's country (design confirmed with the person via mockup).
// Server-safe (no hooks): the home page, the search page of a brand or car, the product page and the Garage use them.

const RANK = ["bg-[#F9B317] text-[#4A3500]", "bg-[#C9D1DA] text-[#1D2B36]", "bg-[#C98B58] text-[#2E1A0B]"];
const rankClass = (n: number) => RANK[n - 1] ?? "bg-white text-[#0B3146] border border-line";
const fmt = (n: number, lang: Lang) => n.toLocaleString(lang === "ar" ? "ar" : "en");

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

function Heading({ id, title, subtitle }: { id: string; title: string; subtitle?: string | null }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="text-2xl font-extrabold tracking-tight text-navy max-md:text-xl">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm font-semibold text-muted">{subtitle}</p>}
    </div>
  );
}

/** A row of ranked parts that slides sideways (the same cards as everywhere, with their place and, above the admin's minimum, how many sold). */
export function TopPartsRow({ id, title, subtitle, parts, lang, ranked = true }: { id: string; title: string; subtitle?: string | null; parts: TopPart[]; lang: Lang; ranked?: boolean }) {
  if (!parts.length) return null;
  return (
    <section data-testid={id} className="mx-auto max-w-7xl px-4 pb-2 pt-6 max-md:pt-3 sm:px-8" aria-labelledby={`${id}-h`}>
      <Heading id={`${id}-h`} title={title} subtitle={subtitle} />
      <ul className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-3 [scrollbar-width:thin] [&>li]:w-[220px] [&>li]:flex-none [&>li]:snap-start max-md:gap-2 max-md:[&>li]:w-[164px]">
        {parts.map((p) => <ProductCard key={p.id} product={p} lang={lang} rank={ranked ? p.topRank : undefined} sold={ranked ? p.topSold : null} />)}
      </ul>
    </section>
  );
}

/** Top brands: the logo, the name, the place, how many parts sold (above the minimum) and "Up 2" when it climbed. */
export function TopBrandsGrid({ brands, lang }: { brands: TopBrand[]; lang: Lang }) {
  if (!brands.length) return null;
  return (
    <section data-testid="top-brands" className="mx-auto max-w-7xl px-4 pb-2 pt-6 max-md:pt-3 sm:px-8" aria-labelledby="top-brands-h">
      <Heading id="top-brands-h" title={t(lang, "ts_top_brands")} subtitle={t(lang, "ts_top_brands_sub")} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3 max-md:grid-cols-2 max-md:gap-2">
        {brands.map((b) => (
          <li key={b.id} className="relative">
            <Link href={`/search?brandId=${encodeURIComponent(b.id)}`} data-testid="top-brand" className="flex min-h-[68px] items-center gap-3 rounded-[14px] border border-line bg-white px-3 py-2.5 transition-colors hover:border-[#F9B317]">
              <span aria-label={t(lang, "ts_rank", { n: b.rank })} className={`absolute -top-2 start-[-6px] grid min-w-6 place-items-center rounded-[8px] px-1.5 py-0.5 text-xs font-extrabold ${rankClass(b.rank)}`}>{b.rank}</span>
              <span className="relative grid size-11 flex-none place-items-center overflow-hidden rounded-full bg-[#0B3146] text-[13px] font-extrabold text-white">
                {b.photoUrl ? <SafeImage src={resolveImageUrl(b.photoUrl)} alt="" fill sizes="44px" className="bg-white object-contain p-1" unoptimized /> : b.nameEn.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 block font-extrabold leading-tight text-ink [overflow-wrap:anywhere]">{b.name}</span>
                <span className="block text-xs text-muted">
                  {b.sold ? t(lang, "ts_parts_sold", { n: fmt(b.sold, lang) }) : null}
                  {b.up > 0 ? <b className="ms-1 font-extrabold text-[#13714B]">↑ {t(lang, "ts_climbed", { n: b.up })}</b> : null}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Top models: dark cards with the car's photo (from Vehicle Data), the place and the brand. */
export function TopModelsGrid({ models, lang, id = "top-models", title }: { models: TopModel[]; lang: Lang; id?: string; title?: string }) {
  if (!models.length) return null;
  return (
    <section data-testid={id} className="mx-auto max-w-7xl px-4 pb-4 pt-6 max-md:pt-3 sm:px-8" aria-labelledby={`${id}-h`}>
      <Heading id={`${id}-h`} title={title ?? t(lang, "ts_top_models")} subtitle={title ? null : t(lang, "ts_top_models_sub")} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3 max-md:grid-cols-2 max-md:gap-2">
        {models.map((m) => (
          <li key={m.id}>
            <Link href={`/search?brandId=${encodeURIComponent(m.brandId)}&modelId=${encodeURIComponent(m.id)}`} data-testid="top-model"
              className="relative flex min-h-[150px] flex-col justify-end overflow-hidden rounded-[16px] bg-gradient-to-br from-[#1A4A66] to-[#07202F] p-3.5 text-white max-md:min-h-[120px]">
              {m.photoUrl && <SafeImage src={resolveImageUrl(m.photoUrl)} alt="" fill sizes="(max-width: 768px) 50vw, 240px" className="object-cover opacity-80" unoptimized />}
              <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#07202F] via-[#07202F]/40 to-transparent" />
              <span aria-label={t(lang, "ts_rank", { n: m.rank })} className={`absolute start-2.5 top-2.5 grid min-w-8 place-items-center rounded-[10px] px-2 py-1 text-base font-extrabold leading-none ${rankClass(m.rank)}`}>{m.rank}</span>
              <span className="relative block text-lg font-extrabold leading-tight max-md:text-base">{m.name}</span>
              <span className="relative block text-[12.5px] text-[#BFD0DC]">{m.brandName}{m.sold ? ` · ${t(lang, "ts_parts_sold", { n: fmt(m.sold, lang) })}` : ""}</span>
            </Link>
          </li>
        ))}
      </ul>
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
