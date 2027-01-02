import Link from "@/components/LocLink";
import CardPhotos from "@/components/CardPhotos";
import SafeImage from "@/components/SafeImage";
import BrandBadge from "@/components/BrandBadge";
import CardAddToCart from "@/components/CardAddToCart";
import WishlistHeart from "@/components/WishlistHeart";
import { resolveImageUrl, type ProductSummary } from "@/lib/api";
import { cardDiscount, cardDiscountTagClasses } from "@/lib/cardDiscount";
import { deliveryLine } from "@/lib/delivery";
import { cardReviews } from "@/lib/review";
import { t, type Lang } from "@/lib/i18n";
import { Price } from "./Price";
import ProductTitle from "./ProductTitle";

/**
 * One product on a list (home, search, the rows of a product page): the photo with the brand's logo in one corner and the discount tag in the other, the name, a green "In stock" or red "Out of stock" box (with the delivery date),
 * and the price (with the old price struck through when there is a discount) beside the add-to-cart icon. The photo, name and price are ONE link to the part; the add-to-cart icon is a button of its own beside it (a button cannot sit
 * inside a link).
 * patch-card-midnight: the "Midnight" colours: the photo fills its square edge to edge (zooms a little on hover), the info area is navy with a white name,
 * a gold part-number chip, gold price and cart, soft green / red stock badges (mockup confirmed with the person).
 */
// patch-top-selling-web: in a best-sellers list the card shows its place (1, 2, 3 in gold, silver and bronze) and, above the admin's minimum, how many sold
const RANK_CLASS = ["bg-[#F9B317] text-[#4A3500]", "bg-[#C9D1DA] text-[#1D2B36]", "bg-[#C98B58] text-[#2E1A0B]"];
export default function ProductCard({ product: p, lang, rank, sold }: { product: ProductSummary; lang: Lang; rank?: number; sold?: number | null }) {
  const inStock = p.stockQuantity > 0;
  const percent = cardDiscount(p.price, p.originalPrice);
  const delivery = inStock ? deliveryLine(p.estimatedDeliveryDays, lang, undefined, p.estimatedDeliveryRange) : null;
  return (
    // patch-card-no-shake: the list item never moves, so the pointer at the card's lower edge stays over it; only the card inside lifts
    // (it lifted itself out from under the pointer, dropped back, lifted again: the card shook until the pointer left)
    <li className="group relative flex flex-col [contain-intrinsic-size:auto_440px] [content-visibility:auto]">
     <div className="relative flex flex-1 flex-col overflow-hidden rounded-[14px] border border-line bg-[#0B3146] transition-[border-color,transform,box-shadow] duration-300 group-hover:-translate-y-[3px] group-hover:border-[#F9B317] group-hover:shadow-[0_16px_28px_-18px_rgba(7,32,47,0.8)] motion-reduce:group-hover:translate-y-0">          {/* a long list: the browser draws a card only when it is near the screen */}
      <Link href={`/products/${p.id}`} className="flex flex-1 flex-col">
        {/* A true SQUARE. A real photo is drawn WHOLE (object-contain) inside a small margin, so a long part (a wiper blade) is never cut off; no photo shows the icon on grey. */}
        <div data-fly-photo="" className={`relative aspect-square overflow-hidden ${p.images[0] ? "bg-[#eef1f4]" : "bg-[#e6edf2]"}`}>      {/* patch-card-midnight: no white margin, the photo fills the square */}
          {p.images[0] ? (
            <CardPhotos images={p.images.map(resolveImageUrl)} alt={p.name} />
          ) : (
            <div className="absolute inset-0 grid place-items-center">
              <svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#0b3146" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 4v2M12 18v2M4 12h2M18 12h2" /></svg>
            </div>
          )}
          {p.brandLogoUrl && <BrandBadge src={resolveImageUrl(p.brandLogoUrl)} name={p.brand ?? ""} />}
          {rank ? (      /* bottom-start: the top corners hold the brand's logo and the discount, the bottom-end the wishlist heart */
            <span className="absolute bottom-2.5 start-2.5 z-10 flex items-center gap-1.5">
              <span data-testid="top-rank" aria-label={t(lang, "ts_rank", { n: rank })} className={`grid min-w-9 place-items-center rounded-[10px] px-2 py-1 text-lg font-extrabold leading-none shadow-md ${RANK_CLASS[rank - 1] ?? "bg-white text-[#0B3146]"}`}>{rank}</span>
              {sold ? <span data-testid="top-sold" className="rounded-full bg-[#FDECEA] px-2 py-0.5 text-[11.5px] font-extrabold text-[#B3261E] shadow-sm">{t(lang, "ts_sold", { n: sold.toLocaleString(lang === "ar" ? "ar" : "en") })}</span> : null}
            </span>
          ) : null}
          {percent !== null && <span data-testid="discount-tag" aria-label={t(lang, "percent_off", { n: percent })} className={`absolute end-2.5 top-2.5 max-md:hidden rounded-lg px-2.5 py-1 text-sm font-extrabold shadow-sm ${cardDiscountTagClasses(percent)}`}><bdi dir="ltr">-{percent}%</bdi></span>}
        </div>
        {/* a phone (confirmed with the person via mockup): every line in its own place, the same in every card: the name (2 lines), the stars, the stock box,
            the delivery date, the price with the add-to-cart icon, the discount; a line a card does not have keeps its place, so the cards line up */}
        <div data-tone="dark" className="flex flex-1 flex-col gap-2 bg-gradient-to-br from-[#0B3146] to-[#07202F] p-4 max-md:grid max-md:flex-none max-md:grid-rows-[33px_16px_20px_16px_22px_26px] max-md:gap-[3px] max-md:p-2">
          <h3 className="text-base font-bold leading-snug text-white max-md:text-[13px] max-md:leading-[16.5px]"><ProductTitle title={p.fitTitle} name={p.name} lang={lang} /></h3>
          {p.oemNumber && !p.fitTitle && <p className="self-start rounded-[6px] border border-[#F9B317]/30 bg-[#F9B317]/[0.14] px-1.5 font-plate text-[12.5px] font-bold text-[#FFD36B] max-md:hidden">{p.oemNumber}</p>}
          <CardReviews rating={p.rating} count={p.reviewCount} lang={lang} />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-[#9FB4C3] max-md:contents">
            <span data-testid="stock-box" data-stock={inStock ? "in" : "out"} className={`rounded-md px-2.5 py-0.5 text-[12.5px] font-bold text-white max-md:self-center max-md:justify-self-start max-md:rounded-[5px] max-md:px-[7px] max-md:text-[11px] ${inStock ? "bg-[#1E9D6B]/[0.22] !text-[#8FE0BE]" : "bg-[#C0362C]/[0.28] !text-[#FFB4AC]"}`}>{t(lang, inStock ? "in_stock" : "out_of_stock")}</span>
            {delivery ? <span className="max-md:truncate max-md:text-[11.5px] max-md:leading-4">{p.localSale && <b data-testid="local-tag" className="font-extrabold text-[#8FE0BE]">{t(lang, "local_tag")} · </b>}{/* patch-local-sales */}{p.exportSale && <b data-testid="gulf-tag" className="font-extrabold text-[#9CC3F0]">{t(lang, "gulf_tag")} · </b>}{/* patch-gulf-route */}{delivery}</span> : <span aria-hidden="true" className="md:hidden">&nbsp;</span>}
          </p>
          {/* patch-card-oldprice: the old price (before the discount) is as big as the price, on its own line ABOVE it, struck through in red; a phone too */}
          <p data-testid="card-prices" className="mt-auto flex flex-col-reverse items-start pt-3 pe-14 max-md:contents">
            <span className="text-[22px] font-extrabold text-[#F9B317] max-md:row-start-6 max-md:self-center max-md:pe-10 max-md:text-base"><Price usd={p.price} /></span>
            {percent !== null && p.originalPrice != null ? (
              <span className="inline-flex items-center gap-1.5 max-md:row-start-5 max-md:self-center">
                <span aria-hidden="true" className={`rounded-[5px] px-[5px] text-[11px] font-extrabold leading-4 md:hidden ${cardDiscountTagClasses(percent)}`}><bdi dir="ltr">-{percent}%</bdi></span>
                <del className="text-[22px] font-bold leading-tight text-[#9FB4C3] decoration-[#FF6B5E] decoration-2 max-md:text-base"><Price usd={p.originalPrice} /></del>
              </span>
            ) : <span aria-hidden="true" className="md:hidden max-md:row-start-5">&nbsp;</span>}
          </p>
        </div>
      </Link>
      <div className="absolute bottom-4 end-4 [&_button:disabled]:bg-[#1F5574] [&_button:disabled]:text-[#6f8aa0] max-md:bottom-[5px] max-md:end-2 max-md:[&_button]:size-8 max-md:[&_button]:rounded-[9px] max-md:[&_svg]:size-4"><CardAddToCart productId={p.id} name={p.name} inStock={inStock} /></div>
      <WishlistHeart productId={p.id} name={p.name} variant="card" />
     </div>{/* patch-card-no-shake */}
    </li>
  );
}

/** The part's stars, average and number of reviews (approved reviews only, counted by the server), or "No reviews yet". */
function CardReviews({ rating, count, lang }: { rating: number | null; count: number; lang: Lang }) {
  const r = cardReviews(rating, count);
  if (!r) {
    return (
      <p data-testid="card-reviews" className="flex items-center gap-1.5 text-[13px] text-[#9FB4C3] max-md:h-4">
        <span className="contents max-md:hidden"><CardStar filled={false} /></span>
        <span className="max-md:hidden">{t(lang, "card_no_reviews")}</span>
        {/* a phone: five grey stars, no words */}
        <span className="flex md:hidden" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <CardStar key={i} filled={false} />)}</span>
      </p>
    );
  }
  return (
    <p data-testid="card-reviews" className="flex items-center gap-1.5 text-[13px] text-[#9FB4C3] max-md:h-4">
      <span className="flex" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <CardStar key={i} filled={i < r.fullStars} />)}</span>
      {/* a phone: the stars only */}
      <bdi dir="ltr" className="font-bold text-white max-md:hidden">{r.average}</bdi>
      <span className="max-md:hidden">({r.count === 1 ? t(lang, "card_review_one") : t(lang, "reviews_count", { n: r.count })})</span>
    </p>
  );
}

function CardStar({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z" fill={filled ? "#F5A623" : "none"} stroke="#F5A623" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
