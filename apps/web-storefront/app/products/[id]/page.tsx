import type { Metadata } from "next";
import ProductSideBoxes from "@/components/ProductSideBoxes";      // patch-product-side-boxes
import { notFound } from "next/navigation";
import { AddToCartButton } from "@/components/AddToCartButton";
import LazyProductRow from "@/components/LazyProductRow";
import NotifyWhenInStock from "@/components/NotifyWhenInStock";
import OemComparison from "@/components/OemComparison";
import ProductGallery from "@/components/ProductGallery";
import ProductDetails from "@/components/ProductDetails";
import ProductChips from "@/components/ProductChips";
import ReviewsSection from "@/components/ReviewsSection";
import ShareButton from "@/components/ShareButton";
import DealCountdown from "@/components/DealCountdown";
import { WishlistButton } from "@/components/WishlistButton";
import { JsonLd } from "@/components/JsonLd";
import StockBanner from "@/components/StockBanner";
import SellerSignals from "@/components/SellerSignals";
import PriceBlock from "@/components/PriceBlock";
import { FastStockStrip, FastPriceBlock } from "@/components/FastDelivery";      // patch-fast-delivery
import ProductNameBand, { type NameBandTitle } from "@/components/ProductNameBand";
import DescriptionMore from "@/components/DescriptionMore";
import UnconfirmedFitNote from "@/components/UnconfirmedFitNote";      // patch-exact-fit
import {
  fetchCategories,
  fetchOemAlternatives,
  fetchProductById,
  fetchNotDelivered,
  fetchProductReviews,
  resolveImageUrl,
} from "@/lib/api";
import { fetchTopForProduct } from "@/lib/topSelling";      // patch-top-selling-web
import { BestSellerBadge, TopPartsRow } from "@/components/TopSelling";      // patch-top-selling-web
import { pickName, localizePath, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { SITE_NAME, absoluteUrl, alternatesFor, breadcrumbJsonLd, productDescription, productJsonLd, productTitle } from "@/lib/seo";
import { productPath } from "@/lib/slug";      // patch-seo-launch
import { categoryPath } from "@/lib/landing";
import TrackEvent from "@/components/TrackEvent";

interface PageProps {
  params: Promise<{ id: string }>;
}

// Real, per-product SEO metadata -- generated server-side from the
// real product's own real name/description, so a search result for
// this exact part shows its real title and a real, specific snippet,
// not a generic site-wide description repeated on every page.
// patch-leap-decides-share: a photo on the API (/uploads/...) is asked for as its 480 px JPEG copy; any other address is used as it is
function previewPhoto(url: string): string {
  try {
    const u = new URL(url);
    if (u.search || u.hash || !/^\/uploads\/(?!p\/)[A-Za-z0-9._\/-]+\.(png|jpe?g|webp)$/i.test(u.pathname)) return url;
    u.searchParams.set("w", "480");
    u.searchParams.set("f", "jpg");
    return u.toString();
  } catch {
    return url;
  }
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const lang = await getLang();
  const product = await fetchProductById(id, lang);
  if (!product) return { title: t(lang, "part_not_found"), robots: { index: false, follow: false } };
  // Built from what the product really has (name, part number, fitment, stock, price): see lib/seo.ts.
  const title = productTitle(product);
  const description = productDescription(product, lang);
  // patch-leap-decides-share: the link preview's photo (WhatsApp, Telegram...): a 480 px JPEG copy of the first photo (big photos and WebP are often skipped)
  const images = product.images[0] ? [previewPhoto(resolveImageUrl(product.images[0]))] : undefined;
  // patch-seo-launch: the one address of this product: /products/<id>/<English name> (the Arabic page: the same under /ar)
  const english = lang === "ar" ? await fetchProductById(id, "en") : product;
  const path = productPath(product.id, english?.name ?? null);
  return {
    title,
    description,
    alternates: alternatesFor(lang, path),
    openGraph: { title, description, url: absoluteUrl(localizePath(lang, path)), siteName: SITE_NAME, type: "website", images, locale: lang === "ar" ? "ar_AR" : "en_US" },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { id } = await params;
  const lang = await getLang();
  // The product and what the page needs at once: its reviews, the sections, the other listings of the same OEM number. The three rows of parts at the bottom (same model, same brand, newest) are NOT fetched
  // here: each one asks for itself when the buyer scrolls close to it (components/LazyProductRow.tsx).
  const [product, reviews, categories, oemMatches, top] = await Promise.all([
    fetchProductById(id, lang),
    fetchProductReviews(id),
    fetchCategories(),
    fetchOemAlternatives(id, lang),
    fetchTopForProduct(id, lang),      // patch-top-selling-web: the "Best seller" badge and "also bought"
  ]);

  if (!product) {
    // patch-sell-rules: a part not delivered to the buyer's country says so, and where it is sold, instead of "not found"
    const nd = await fetchNotDelivered(id);
    if (!nd) notFound();
    const region = (iso: string | null, fallback: string | null) => {
      try { const n = iso ? new Intl.DisplayNames([lang], { type: "region" }).of(iso) : null; if (n && n !== iso) return n; } catch { /* the server's name */ }
      return fallback || iso || "";
    };
    const country = region(nd.country, nd.countryName) || t(lang, "your_country");
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-8" data-testid="product-not-delivered">
        <h1 className="text-2xl font-bold tracking-tight text-navy sm:text-3xl">{pickName(lang, nd.name, nd.nameAr)}</h1>
        <p className="mt-4 text-lg font-bold text-[#a12a21]">{t(lang, "not_delivered_page", { country })}</p>
        {nd.soldTo.length > 0 && <p className="mt-2 text-muted">{t(lang, "not_delivered_sold_to", { list: nd.soldTo.map((c) => region(c.isoCode, c.name)).join(lang === "ar" ? "، " : ", ") })}</p>}
        <a href={localizePath(lang, "/search")} className="mt-6 inline-flex min-h-12 items-center rounded-[10px] bg-signal px-6 font-bold text-on-signal hover:bg-signal-dark">{t(lang, "browse_products")}</a>
      </div>
    );
  }

  const found = categories.find((c) => c.id === product.category);
  const categoryName = found ? pickName(lang, found.nameEn, found.nameAr) : undefined;
  // patch-seo-launch: the same address as the metadata, the category crumb to its clean address, and the view_item event
  const english = lang === "ar" ? await fetchProductById(id, "en") : product;
  const productUrl = absoluteUrl(localizePath(lang, productPath(product.id, english?.name ?? null)));

  return (
    <div className="relative mx-auto max-w-6xl px-3 py-3 sm:px-4 sm:py-4 lg:px-6 min-[1280px]:max-w-[min(72rem,calc(100vw-356px))]">{/* patch-product-side-boxes: relative, for the boxes in the side spaces; patch-side-boxes-1280: from 1280 px the page leaves 178 px each side for them */}
      <ProductSideBoxes productId={product.id} />
      {/* Every space between the blocks: 12 px phone, 16 px tablet and computer, like the space between product cards (confirmed with the person via mockup). */}
      {/* Structured data: the price and stock a search result can show, the REAL review rating (only if real reviews exist), and the breadcrumb trail. */}
      <JsonLd data={productJsonLd(product, reviews, { url: productUrl, imageUrls: product.images.map(resolveImageUrl), categoryName })} />
      <TrackEvent event="view_item" currency={product.currencyCode} value={product.price} items={[{ item_id: product.id, item_name: product.name, price: product.price, item_category: product.category }]} />{/* patch-seo-launch */}
      <JsonLd data={breadcrumbJsonLd([
        { name: t(lang, "nav_home"), path: localizePath(lang, "/") },
        ...(categoryName && found ? [{ name: categoryName, path: localizePath(lang, categoryPath(found)) }] : []),      // patch-seo-launch
        { name: product.name, path: localizePath(lang, `/products/${product.id}`) },
      ])} />
      {/* On a phone (one column) the order is: the photos, the name with the price and the buttons, then the details card (confirmed with the person).
          The left column is "contents" there, so its two parts take their own places; on a tablet and a computer it is the column beside the name, as before. */}
      <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
        <div className="max-md:contents">
          <div className="max-md:order-1"><ProductGallery images={product.images.map(resolveImageUrl)} alt={product.name}
            video={(() => { const v = product as { videoUrl?: string | null; videoMuted?: boolean }; return v.videoUrl ? { url: resolveImageUrl(v.videoUrl), muted: v.videoMuted !== false } : null; })()} />      {/* patch-storefront-video: the video after the photos */}</div>
          <div className="max-md:order-3"><ProductDetails product={product} lang={lang} /></div>
          {/* "Same part, other suppliers" and the reviews sit in the photo column, under Technical Specifications, the same width: the name column beside
              them stays pinned until the reviews end (confirmed with the person via mockup). On a phone they come after the details, as before. */}
          <div className="max-md:order-4"><OemComparison products={oemMatches} lang={lang} /></div>
          <div className="max-md:order-5"><ReviewsSection productId={product.id} summary={reviews} /></div>
        </div>

        {/* The column beside the photos (title, price, Add to cart) stays in view while the photos and the details card are scrolled, and is released where they end. On a phone the page is one column: nothing is pinned.
            A very tall column (a long description) still scrolls by itself (mouse wheel, trackpad) so the buttons stay reachable, but shows no scroll bar. The header stays on top on a computer, so the column stays just under it (--header-h, see HeaderPin). */}
        {/* PC and tablet: the same 20 px between every block of this column (name, description, chips, stock, seller lines, price, countdown, buttons);
            a block that is not there takes its space with it (confirmed with the person via mockup). The phone keeps its own spacing. */}
        <div className="max-md:order-2 md:sticky md:top-[calc(var(--header-h,0px)+1rem)] md:max-h-[calc(100vh-var(--header-h,0px)-2rem)] md:self-start md:overflow-y-auto md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden md:flex md:flex-col md:gap-5 md:[&>*]:mt-0">
          {/* The whole title, on as many lines as it needs (patch-name-car-part, confirmed with the person via mockup): name · brand model · version (years) · part number; phone and tablet 20 px, computer 26 px. */}
          {/* patch-product-name-band: the name in a navy band (option 6, confirmed with the person via mockup): the part's name large in white, the car
              and versions with the years under it, the part number in a gold pill. */}
          <h1 title={product.name} className="font-display shrink-0 rounded-2xl bg-[linear-gradient(160deg,#1f5574_-30%,#0b3146_45%,#07202f_100%)] px-4 py-3 text-white shadow-[0_8px_14px_-8px_rgba(11,49,70,0.45)] [overflow-wrap:anywhere] sm:px-[18px] sm:py-3.5">
            <ProductNameBand title={(product as { fitTitle?: NameBandTitle | null }).fitTitle} name={product.name} lang={lang} partNumber={product.oemNumber} />
          </h1>
          {top && top.badge && <BestSellerBadge badge={top.badge} head={top} lang={lang} />}{/* patch-top-selling-web */}
          {/* patch-all-first-oe-note: the "check the OE number" line right under the name band with the part number */}
          {product.fitUnconfirmed && (
            <UnconfirmedFitNote lang={lang} oe={product.oemNumber} car={(product.fitGroups ?? []).map((g) => [pickName(lang, g.brand ?? "", g.brandAr), pickName(lang, g.model ?? "", g.modelAr)].filter(Boolean).join(" ")).filter(Boolean).slice(0, 3).join(", ") || [product.brand, product.model].filter(Boolean).join(" ")} />
          )}
          {/* In this order (confirmed with the person via mockup): the name, the description, then the chips (the part class and the car it fits), then the stock box. */}
          {product.description?.trim() && (
            // patch-product-name-compact: the first 2 lines with "… Read more" at the end of the 2nd line (inside the text); shrink-0 so the
            // computer's scrolling column never squeezes it away (it showed only "Read more" there)
            <p id="product-summary" data-testid="product-summary" className="relative mt-2 line-clamp-2 shrink-0 whitespace-pre-line text-base leading-relaxed text-ink/80 [overflow-wrap:anywhere]">{product.description.trim()}<DescriptionMore lang={lang} /></p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <ProductChips product={product} lang={lang} />
          </div>
          {/* Like the mobile app: the stock box with the delivery date, who ships it, then the price (with the old price and the discount when there is one). The description is under the name here AND in the specifications card (with the part number). */}
          {/* patch-fast-delivery: a heavy part that can go faster: the strip with the "⚡ Faster delivery" switch (design C); the price and Add to cart follow it */}
          {product.fastDelivery && product.stockQuantity > 0 && product.estimatedDeliveryDays != null
            ? <FastStockStrip productId={product.id} offer={product.fastDelivery} stockQuantity={product.stockQuantity} estimatedDeliveryDays={product.estimatedDeliveryDays} estimatedDeliveryRange={product.estimatedDeliveryRange} lang={lang} />
            : <StockBanner stockQuantity={product.stockQuantity} estimatedDeliveryDays={product.estimatedDeliveryDays} estimatedDeliveryRange={product.estimatedDeliveryRange} lang={lang} />}
          {/* patch-supplier-holidays: the seller is on holiday; the date above already includes it */}
          {product.supplierHolidayUntil && product.stockQuantity > 0 && /^\d{4}-\d{2}-\d{2}$/.test(product.supplierHolidayUntil) ? (
            <p data-testid="seller-holiday" className="mt-1.5 text-xs font-semibold text-[#8a5a12]">{t(lang, "seller_holiday_note", { date: new Date(`${product.supplierHolidayUntil}T00:00:00Z`).toLocaleDateString(lang === "ar" ? "ar" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) })}</p>
          ) : null}
          <SellerSignals isVerifiedSeller={product.isVerifiedSeller} shipsFromCountry={product.shipsFromCountry} shipsFromCountryAr={product.shipsFromCountryAr} lang={lang} localSale={product.localSale} />{/* patch-local-sales */}
          {product.fastDelivery && product.stockQuantity > 0 ? <FastPriceBlock productId={product.id} offer={product.fastDelivery} price={product.price} originalPrice={product.originalPrice} lang={lang} /> : <PriceBlock price={product.price} originalPrice={product.originalPrice} lang={lang} />}
          {/* the deal countdown, while a discount with an end is running (confirmed with the person via mockup, option B) */}
          {product.discountEndsAt && product.originalPrice != null && <DealCountdown endsAt={product.discountEndsAt} lang={lang} />}

          <div className="mt-4">
            <AddToCartButton productId={product.id} inStock={product.stockQuantity > 0} unitPrice={product.price} maxQuantity={product.stockQuantity} fastOffer={product.stockQuantity > 0 ? product.fastDelivery ?? null : null} />
            {product.stockQuantity === 0 && <div className="mt-3"><NotifyWhenInStock productId={product.id} /></div>}
            {/* "Add to wishlist" and Share on one line under Add to cart */}
            <div className="mt-2 flex items-stretch gap-2">
              <div className="min-w-0 flex-1 [&>*]:mt-0">
                <WishlistButton productId={product.id} />
              </div>
              <ShareButton title={product.name} boxed productId={product.id} />{/* patch-visitors */}
            </div>
          </div>
        </div>
      </div>

      {/* The rows under a part, in the mobile app's order (other suppliers and reviews are in the photo column above). Each one is drawn only when it has something to show. */}
      {top && top.also.length > 0 && (      /* patch-top-selling-web: what the owners of the same car bought most */
        <TopPartsRow id="also-bought" title={top.modelName ? t(lang, "ts_also", { car: top.modelName }) : t(lang, "ts_also_any")} parts={top.also} lang={lang} ranked={false} />
      )}
      {/* patch-cards-five: each row of parts shows 10 (two rows of 5) */}
      {(product.model || (product.fitCarCount ?? 0) > 0) && (
        <LazyProductRow id="model-h" title={t(lang, "more_model_parts", { name: [product.brand, product.model].filter(Boolean).join(" ") })} source={{ kind: "sameModel", productId: product.id }} pageSize={10} maxExtraPages={2} fullRows />
      )}
      {product.brand && <LazyProductRow id="brand-h" title={t(lang, "more_brand_parts", { brand: product.brand })} source={{ kind: "sameBrand", productId: product.id }} pageSize={10} maxExtraPages={2} fullRows />}
      <LazyProductRow id="newest-h" title={t(lang, "newest_products")} source={{ kind: "newest" }} pageSize={10} hiddenId={product.id} />
    </div>
  );
}
