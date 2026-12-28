/**
 * Real API client for the web storefront -- reads from the SAME real
 * backend (services/api) already serving the mobile app and every
 * other portal in this project. Deliberately plain, typed fetch
 * helpers (no client-side state library needed) since every call here
 * runs on the server, inside a real React Server Component, which is
 * the whole point of this app existing: real, crawlable HTML on first
 * load, not a client-rendered shell search engines can't read.
 *
 * Every field below was verified directly against
 * services/api/src/modules/catalog/routes.js's own real DTO-building
 * functions (toBuyerProductDto, attachBuyerImages, attachBuyerPrice,
 * attachPrimaryFitment, toCategoryDto) rather than assumed.
 */

import type { Lang } from "./i18n";
import type { HomeText } from "./homeText";
import type { FooterContent, LegalPageDto, PageKey } from "./footerContent";
import { apiMessage } from "./serverMessages";
import { NetworkError, netFetch } from "./net";
import type { FitTitle } from "@/components/ProductTitle";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";

export interface ProductSummary {
  id: string;
  name: string;
  description: string | null;
  category: string;
  part: string;
  position: string | null;
  oemNumber: string | null;
  currencyCode: string;
  rating: number | null;
  reviewCount: number;
  stockQuantity: number;
  estimatedDeliveryDays: number | null;
  /** ± days when the delivery date is shown as a range (Delivery Rules > How it works); null = one date. */
  estimatedDeliveryRange?: number | null;
  /** patch-fast-delivery: a heavy part's "⚡ Faster delivery" (the extra in dollars and its days), or null when not offered. */
  fastDelivery?: FastDeliveryOffer | null;
  weightKg: number | null;
  /** The size (cm) the shipping is worked out from, and whether it is only the part's typical size (shown as approximate). */
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  sizeApprox?: boolean;
  status: string;
  price: number;
  images: string[];
  /** The vehicle brand the part is for (the "More BYD parts" section is named by it). */
  brand?: string | null;
  /** Sent by the server for every product; shown in compare. */
  isVerifiedSeller?: boolean;
  shipsFromCountry?: string | null;
  shipsFromCountryAr?: string | null;
  /** patch-local-sales: sold by a supplier in the buyer's own country (priced in local money, shipped straight to the buyer after LEAP's photo check). */
  localSale?: boolean;
  /** patch-gulf-route: sold by a Saudi supplier to a buyer in a Gulf country (shipped from Saudi Arabia by courier after LEAP's photo check). */
  exportSale?: boolean;
  /** patch-supplier-holidays: the seller is on holiday (or starts one within 3 days) until this day (YYYY-MM-DD, its last day); the delivery days already include it. */
  supplierHolidayUntil?: string | null;
  /** Sent when a discount applies: the price before the discount (the price above is the one to pay). */
  originalPrice?: number | null;
  /** When the discount ends (ISO time), sent only while the product page should show the countdown. */
  discountEndsAt?: string | null;
  /** The vehicle brand's logo (the brand of the car the part fits), when the brand has one: shown in the corner of a product card's photo. */
  brandLogoUrl?: string | null;
  /** The title in parts (name · car · version · part number); absent from an older server. */
  fitTitle?: FitTitle | null;
}

/** One model a part fits: its brand and model (English and Arabic) and its years as ranges, [[2022, 2024], [2026, 2026]]. */
export interface FitGroup {
  brand: string;
  brandAr?: string | null;
  model: string;
  modelAr?: string | null;
  ranges: Array<[number, number]>;
  vehicleCount: number;
  /** The logo of the brand (the admin's vehicle brand photo), or null. */
  brandLogoUrl?: string | null;
}

export interface ProductDetail extends ProductSummary {
  brand: string | null;
  model: string | null;
  year: number | null;
  fitsVehicleIds: string[];
  /** The first cars the product fits, how many in all, and a "generation|year" key for each one (the "fits your car?" message). */
  fitCars?: { generationId: string; year: number | null; brand: string | null; brandAr?: string | null; model: string | null; modelAr?: string | null }[];
  fitCarCount?: number;
  fitKeys?: string[];
  /** The cars of this part that are narrowed to some versions ({ "generation|year": [version ids] }) and the names of those versions. A car that is not in it fits every version. */
  fitVersions?: Record<string, string[]>;
  fitVersionNames?: Record<string, { name: string; nameAr?: string | null; nameZh?: string | null }>;
  /** patch-exact-fit: the seller's file gave no years for the car: the part is listed for every year of it, but that is not confirmed (no green "Confirmed fit"). */
  fitUnconfirmed?: boolean;
  fitModelIds?: string[];      // patch-garage-optional-year: the models the part fits (for a garage car saved without its year)
  /** EVERY model the part fits with its year ranges, in the order they were added; [] = fits every vehicle; absent = an older server (or the fitment could not be read). */
  fitGroups?: FitGroup[];
  /** How many models in all (the list is capped at 60) and how many different vehicles (a generation and a year). */
  fitGroupCount?: number;
  fitVehicleCount?: number;
  /** The photo of the part class (an admin sets it; not every class has one). */
  partPhotoUrl?: string | null;
  /** The part's own attributes (material, colour...), as entered for this product. */
  attributes?: Array<{ name: string; value: string }>;
}

export interface ProductCategory {
  id: string;
  nameEn: string;
  nameAr: string;
  // Real category photo (new) -- the backend has supported this since
  // migration 046 (categories now require a real photo on creation),
  // but nothing on this storefront ever fetched or displayed it.
  photoUrl: string | null;
  sortOrder: number;
  commissionPercent: number;
}

export interface ReviewsSummary {
  averageRating: number | null;
  reviewCount: number;
  reviews: Array<{
    id: number;
    buyerName: string | null;
    rating: number;
    comment: string | null;
    createdAt: string;
    photos: string[];
    isVerifiedPurchase: boolean;
  }>;
}

// Real, server-side revalidation window -- product data doesn't need
// to be refetched on every single real request (that would put real,
// needless load on the backend for a storefront that's mostly read
// traffic), but it also shouldn't go stale for long. 60 real seconds
// balances both; tune this once real traffic patterns are known.
const REVALIDATE_SECONDS = 60;

// patch-price-country: when the storefront's SERVER builds a page, the prices are worked out for the visitor's country (the leap_country cookie,
// read by app/layout.tsx), as the cart does in the browser. In the browser nothing is added: the API sees the buyer itself.
async function serverCountry(): Promise<string | null> {
  if (typeof window !== "undefined") return null;
  const provider = (globalThis as unknown as { __leapServerCountry?: () => Promise<string | null> }).__leapServerCountry;
  if (!provider) return null;
  try { return await provider(); } catch { return null; }
}
// patch-best-match: the buyer's car ("generationId~modelId~year", any part may be empty) for "Best match": it does not filter, it brings that car's parts up
async function serverCar(): Promise<{ generationId?: string; modelId?: string; year?: string } | null> {
  if (typeof window !== "undefined") return null;
  const provider = (globalThis as unknown as { __leapServerCar?: () => Promise<string | null> }).__leapServerCar;
  if (!provider) return null;
  try {
    const v = await provider();
    if (!v) return null;
    const [generationId, modelId, year] = v.split("~");
    return { generationId: generationId || undefined, modelId: modelId || undefined, year: /^\d{4}$/.test(year || "") ? year : undefined };
  } catch { return null; }
}
async function addServerCar(query: URLSearchParams, sort?: string): Promise<void> {
  if (sort) return;      // only "Best match" uses it
  const car = await serverCar();
  if (!car) return;
  if (car.generationId) query.set("myGenerationId", car.generationId);
  if (car.modelId) query.set("myModelId", car.modelId);
  if (car.year) query.set("myYear", car.year);
}
async function withCountry(path: string): Promise<string> {
  const country = await serverCountry();
  return country ? `${path}${path.includes("?") ? "&" : "?"}country=${country}` : path;
}

// patch-live-catalog: the shop's "catalog version" goes up whenever something a buyer sees about a product changes (a photo, a price, stock, a name,
// the cars it fits). The website's server reads it (at most once a second, a tiny local request) and puts it in the address of what it asks
// the shop about products: a new number is a new address, so the page shows the change at once instead of up to a minute later.
// In the browser, or when the shop does not answer, nothing is added and the usual one-minute freshness applies.
let versionMemo: { at: number; value: Promise<string | null> } | null = null;
export async function catalogVersion(): Promise<string | null> {
  if (typeof window !== "undefined") return null;
  const now = Date.now();
  if (versionMemo && now - versionMemo.at < 1000) return versionMemo.value;
  const value = fetch(`${API_BASE_URL}/catalog-version`, { cache: "no-store", signal: AbortSignal.timeout(1500) })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { v?: unknown } | null) => (d && (typeof d.v === "string" || typeof d.v === "number") ? String(d.v) : null))
    .catch(() => null);
  versionMemo = { at: now, value };
  return value;
}
async function versioned(path: string): Promise<string> {
  if (!/^\/(catalog|fitment)\//.test(path)) return path;
  const v = await catalogVersion();
  return v ? `${path}${path.includes("?") ? "&" : "?"}v=${encodeURIComponent(v)}` : path;
}

async function apiGet<T>(path: string): Promise<T | null> {
  try {
    const res = await netFetch(`${API_BASE_URL}${await withCountry(await versioned(path))}`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // Real, honest fallback -- a real backend hiccup should show an
    // empty/graceful state on the page, never crash server rendering
    // entirely for every visitor.
    return null;
  }
}

export async function fetchCategories(): Promise<ProductCategory[]> {
  const data = await apiGet<ProductCategory[]>("/catalog/categories");
  return data ?? [];
}

export async function fetchProducts(params: {
  category?: string;
  search?: string;
  sort?: string;
  // Real vehicle-fitment filter (new) -- the same generationId/year
  // filter the mobile app's own search vehicle picker already uses
  // (see services/api/README.md's "Brand/Model/Generation(Year) filter
  // for search" section), against the real, structured
  // Brand->Model->Generation cascade every real product's fitment is
  // actually stored in -- not the flat, unpopulated-for-matching
  // reference table this storefront's own My Garage equivalent would
  // otherwise risk repeating (see apps/mobile/README.md's "My Garage"
  // section for that exact real bug, already fixed there).
  generationId?: string;
  year?: number;
  /** A part of the category, by its English name ("Front Brake Disc"): the server filters by it. */
  part?: string;
  /** "ar" asks the server for Arabic product names and descriptions. */
  lang?: Lang;
} = {}): Promise<ProductSummary[]> {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.part) query.set("part", params.part);
  if (params.search) query.set("search", params.search);
  if (params.sort) query.set("sort", params.sort);
  if (params.generationId) query.set("generationId", params.generationId);
  if (params.year) query.set("year", String(params.year));
  if (params.lang === "ar") query.set("lang", "ar");
  const qs = query.toString();
  const data = await apiGet<ProductSummary[]>(`/catalog/products${qs ? `?${qs}` : ""}`);
  return data ?? [];
}

// Real pagination (new) -- a separate function from fetchProducts
// above, deliberately: that one keeps returning a bare array for every
// existing caller (home page, wishlist, etc.), completely unaffected.
// This one is for /search specifically, which needs the real total
// count too (to build real page-number controls) -- exposed by the
// backend via a real X-Total-Count response header rather than a
// different body shape (see services/api/README.md's own note on
// this), so this needs its own real fetch to read response headers,
// which apiGet's shared helper above doesn't expose.
export async function fetchProductsPaginated(params: {
  category?: string;
  search?: string;
  sort?: string;
  generationId?: string;
  year?: number;
  /** The buyer's VERSION of that car: a part narrowed to other versions is then not listed. */
  versionId?: string;
  page?: number;
  limit?: number;
  lang?: Lang;
  part?: string;
  /** A car chosen step by step: its brand, then its model (with year, the model in that year). A generation (above) is more precise and wins. */
  brandId?: string;
  modelId?: string;
  /** Prices in US dollars (the server compares the buyer's price), and the most days the delivery may take. */
  minPrice?: number;
  maxPrice?: number;
  maxDeliveryDays?: number;
  /** This CONTINUES a list the buyer is already scrolling through (lazy loading): the server may answer from its short-lived cache of the computed list and does not count it as a new search. */
  more?: boolean;
} = {}): Promise<{ items: ProductSummary[]; total: number; unreachable?: boolean }> {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.part) query.set("part", params.part);
  if (params.search) query.set("search", params.search);
  if (params.sort) query.set("sort", params.sort);
  if (params.generationId) query.set("generationId", params.generationId);
  if (params.year) query.set("year", String(params.year));
  if (params.versionId) query.set("versionId", params.versionId);
  if (params.brandId) query.set("brandId", params.brandId);
  if (params.modelId) query.set("modelId", params.modelId);
  if (params.minPrice) query.set("minPrice", String(params.minPrice));
  if (params.maxPrice) query.set("maxPrice", String(params.maxPrice));
  if (params.maxDeliveryDays) query.set("maxDeliveryDays", String(params.maxDeliveryDays));
  if (params.lang === "ar") query.set("lang", "ar");
  if (params.more) query.set("more", "1");
  query.set("page", String(params.page || 1));
  query.set("limit", String(params.limit || 24));
  await addServerCar(query, params.sort);      // patch-best-match
  const version = await catalogVersion();      // patch-live-catalog
  if (version) query.set("v", version);
  const country = await serverCountry();      // patch-price-country
  if (country) query.set("country", country);
  let res: Response;
  try {
    res = await netFetch(`${API_BASE_URL}/catalog/products?${query.toString()}`, { next: { revalidate: REVALIDATE_SECONDS } });
  } catch (e) {
    if (e instanceof NetworkError) return { items: [], total: 0, unreachable: true };
    throw e;
  }
  if (!res.ok) return { items: [], total: 0 };
  const items = (await res.json()) as ProductSummary[];
  const total = Number(res.headers.get("X-Total-Count") || items.length);
  return { items, total };
}

/** The footer as the admin set it (texts, social media icons, which pages have text), or null when the shop cannot be reached (the website then uses its own footer). */
export async function fetchFooterContent(): Promise<FooterContent | null> {
  try {
    return await apiGet<FooterContent>("/platform-settings/footer");
  } catch {
    return null;
  }
}
/** One of the six pages (its title and text, in both languages), or null when it cannot be read. */
export async function fetchLegalPage(key: PageKey): Promise<LegalPageDto | null> {
  try {
    return await apiGet<LegalPageDto>(`/platform-settings/footer/pages/${key}`);
  } catch {
    return null;
  }
}

/** The texts the admin set for the home page (top bar, headline, sub-headline), or null when the shop cannot be reached (the website then uses its own wording). */
export async function fetchHomeText(): Promise<HomeText | null> {
  try {
    const data = await apiGet<{ text: HomeText }>("/platform-settings/home-text");
    return data?.text ?? null;
  } catch {
    return null;            // the shop cannot be reached: the website uses its own wording
  }
}

/** The pictures the admin chose for the four home page tiles (an address, or null: the tile then shows its icon). */
export interface HomePictures { parts: string | null; brands: string | null; models: string | null; countries: string | null }
export async function fetchHomePictures(): Promise<HomePictures | null> {
  const data = await apiGet<{ pictures: HomePictures }>("/platform-settings/home-pictures");
  return data?.pictures ?? null;
}

/** The home page banner: whether to show the headline or the banner, and the slides (services/api/src/modules/platform-settings/homeBanner.js). */
export async function fetchHomeBanner(): Promise<import("./homeBanner").HomeBanner | null> {
  return apiGet<import("./homeBanner").HomeBanner>("/platform-settings/home-banner");
}

/** The four real totals of the home page (counted by the server). */
export interface SiteStats { parts: number; brands: number; models: number; countries: number }
export async function fetchSiteStats(): Promise<SiteStats | null> {
  return apiGet<SiteStats>("/catalog/stats");
}

export async function fetchProductById(id: string, lang?: Lang): Promise<ProductDetail | null> {
  return apiGet<ProductDetail>(`/catalog/products/${id}${lang === "ar" ? "?lang=ar" : ""}`);
}

/** patch-sell-rules: when the product page has no product, whether it is because the part is not delivered to the buyer's country (else null: not found). */
export async function fetchNotDelivered(id: string): Promise<NotDeliveredProduct | null> {
  try {
    const res = await netFetch(`${API_BASE_URL}${await withCountry(await versioned(`/catalog/products/${id}`))}`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (res.status !== 404) return null;
    const b = (await res.json().catch(() => null)) as (NotDeliveredProduct & { code?: string }) | null;
    if (!b || b.code !== "not_sold_here" || typeof b.name !== "string") return null;
    return { name: b.name, nameAr: b.nameAr ?? null, country: b.country ?? null, countryName: b.countryName ?? null, soldTo: Array.isArray(b.soldTo) ? b.soldTo : [] };
  } catch {
    return null;
  }
}

export async function fetchProductReviews(id: string): Promise<ReviewsSummary> {
  const data = await apiGet<ReviewsSummary>(`/catalog/products/${id}/reviews`);
  return data ?? { averageRating: null, reviewCount: 0, reviews: [] };
}

// Real image URLs come back two real ways from the backend (see
// services/api/src/modules/uploads/routes.js): a real, relative path
// like "/uploads/xyz.jpg" for local dev storage, or a real, already-
// absolute URL for real cloud storage (S3-compatible). Prefixing an
// already-absolute URL with the API base would break it, so this
// checks first rather than assuming one shape.
export function resolveImageUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${API_BASE_URL}${url}`;
}


// ---------------- Real cart (client-side calls) ----------------
// Unlike everything above, these run in the BROWSER (called from
// Client Components), not on the server -- the cart is a real,
// per-visitor, interactive concern with no SEO value, so it's the one
// part of this app that doesn't need server rendering. Talks directly
// to the SAME real backend cart module the mobile app already uses
// (services/api/src/modules/cart/routes.js) -- a client-generated
// cart ID, no separate "create cart" call needed.

/** One price line of a basket part: during a checkout hold a part can have two (the held units, and units added later at today's price). */
export interface CartPriceLine {
  quantity: number;
  price: number;
  held: boolean;
  /** the price dropped during the hold */
  lowered: boolean;
  /** added after checkout was opened */
  isNew: boolean;
  originalPrice?: number | null;
}

/** patch-fast-delivery: what faster delivery costs and when it arrives (calendar days, like estimatedDeliveryDays). */
export interface FastDeliveryOffer { extraUsd: number; days: number; range?: number | null; standardDays?: number; on?: boolean }

export interface CartItem {
  productId: string;
  /** patch-fast-delivery: null = not offered; on = the buyer chose it (its extra is inside price). */
  fastDelivery?: FastDeliveryOffer | null;
  quantity: number;
  name: string;
  fitTitle?: FitTitle | null;
  price: number;
  /** The price before a reduction, when the part is on sale (shown struck through). */
  originalPrice?: number | null;
  /** The live price moved since the buyer's prices were locked. */
  priceChanged?: boolean;
  /** Its price lines (Pricing > Discount rules > Rules); `price` is their average, so price x quantity is the line total. */
  lines?: CartPriceLine[];
  lineTotal?: number;
  currencyCode: string;
  imageUrl?: string | null;
  supplierName: string | null;
  weightKg?: number | null;
  // Live stock quantity: an early warning, not a reservation (see services/api/src/modules/cart/routes.js).
  stockQuantity: number;
  /** From a quotation ("Order these parts", migration 141): its number, who it is for and its car. Null: a part from the catalogue. */
  quotation?: { id: string; partyName: string | null; car: string | null } | null;
}

/** What was combined when this device's basket joined the account basket (one cart per account): lines added, lines whose quantity was added to, quantities lowered for stock, lines dropped (no stock). */
export interface CartMerge {
  itemsAdded: number;
  itemsCombined: number;
  reduced: { productId: string; name: string; from: number; to: number }[];
  dropped: { productId: string; name: string }[];
}

/** patch-sell-rules: a part in the basket that is not delivered to the buyer's country (Delivery Rules > Where suppliers sell): shown greyed, with where it is sold. */
export interface NotDeliveredItem {
  productId: string;
  name: string;
  imageUrl: string | null;
  quantity: number;
  country: string | null;
  countryName: string | null;
  soldTo: { isoCode: string; name: string }[];
}

/** patch-sell-rules: why a product page has no product for this buyer: it is not delivered to their country. */
export interface NotDeliveredProduct { name: string; nameAr: string | null; country: string | null; countryName: string | null; soldTo: { isoCode: string; name: string }[] }

export interface Cart {
  cartId: string;
  items: CartItem[];
  /** patch-sell-rules: parts not delivered to the buyer's country (absent from an older server). */
  notDelivered?: NotDeliveredItem[];
  /** Only in the one answer that combined carts. */
  merge?: CartMerge;
  /** The promo code on the cart, and what it is (null when none, or when it stopped being valid). */
  appliedPromoCode?: string | null;
  appliedPromoDetails?: { code: string; type: string; value: number | null } | null;
  promoDiscountUsd?: number;
  /** The buyer's loyalty discount (only for a signed-in buyer, and only when the cart request carries their token). */
  loyaltyDiscountPercentage?: number;
  loyaltyDiscountUsd?: number;
  /** The server applies ONE discount, the bigger of loyalty and promo. */
  appliedDiscountSource?: "loyalty" | "promo" | "none";
  appliedDiscountUsd?: number;
  /** Prices are locked while the buyer checks out, so they cannot change under them. */
  lockActive?: boolean;
  lockExpiresAt?: string | null;
  /** The shipping fee on a small order (the admin's free-shipping rule): what to pay now, the limit, and how much more is needed. Absent from an older server. */
  shipping?: CartShipping | null;
}

/** The shipping fee of a cart (worked out by the server). `enabled` false means the rule is off: no fee is ever charged. */
export interface CartShipping {
  enabled: boolean;
  thresholdUsd: number;
  feeUsd: number;
  chargedUsd: number;
  remainingUsd: number;
  qualifies: boolean;
  waivedByPromo: boolean;
}

/** Who is asking and in which language: a signed-in buyer's token (so the server can apply THEIR loyalty discount and promo rules) and the page's language (Arabic names). */
export interface CartCallOptions { token?: string | null; lang?: Lang; /** patch-checkout-country: the country of the delivery address picked at checkout (its prices are shown). */ country?: string | null }

async function cartApiCall<T>(path: string, options?: RequestInit, who: CartCallOptions = {}): Promise<T> {
  const extra = [who.lang === "ar" ? "lang=ar" : "", who.country ? `country=${encodeURIComponent(who.country)}` : ""].filter(Boolean).join("&");
  const url = `${API_BASE_URL}/cart${path}${extra ? `${path.includes("?") ? "&" : "?"}${extra}` : ""}`;
  const res = await netFetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}), ...options?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Cart request failed (${res.status})`));
  }
  return res.json() as Promise<T>;
}

export const fetchCart = (cartId: string, who?: CartCallOptions) => cartApiCall<Cart>(`/${cartId}`, undefined, who);
export const addCartItem = (cartId: string, productId: string, quantity: number, who?: CartCallOptions, fastDelivery?: boolean) => cartApiCall<Cart>(`/${cartId}/items`, { method: "POST", body: JSON.stringify({ productId, quantity, ...(typeof fastDelivery === "boolean" ? { fastDelivery } : {}) }) }, who);
/** patch-fast-delivery: turns faster delivery on or off for a heavy part in the basket. */
export const setCartItemFastDelivery = (cartId: string, productId: string, on: boolean, who?: CartCallOptions) => cartApiCall<Cart>(`/${cartId}/items/${productId}/fast-delivery`, { method: "PUT", body: JSON.stringify({ on }) }, who);
/** `quotationId`: the part comes from that quotation of the buyer's (the basket groups it under the quotation). */
export const setCartItemQuantity = (cartId: string, productId: string, quantity: number, who?: CartCallOptions, quotationId?: string) => cartApiCall<Cart>(`/${cartId}/items/${productId}`, { method: "PATCH", body: JSON.stringify({ quantity, ...(quotationId ? { quotationId } : {}) }) }, who);
export const removeCartItem = (cartId: string, productId: string, who?: CartCallOptions) => cartApiCall<Cart>(`/${cartId}/items/${productId}`, { method: "DELETE" }, who);
/** Freezes the prices for the checkout (the app does this the moment the checkout opens). A lock already running is left as it is. */
export const lockCartPrices = (cartId: string, who?: CartCallOptions) => cartApiCall<Cart>(`/${cartId}/lock-prices`, { method: "POST" }, who);
/** Empties the cart after an order (its items, promo code and price lock): the same cart, so every device shows it empty. */
export const clearCart = (cartId: string, who?: CartCallOptions) => cartApiCall<Cart>(`/${cartId}/clear`, { method: "POST" }, who);
/** Puts a promo code on the cart (the server checks it; an invalid one is refused with the reason), or removes it with null. */
export const applyCartPromoCode = (cartId: string, code: string | null, who?: CartCallOptions) => cartApiCall<Cart>(`/${cartId}/promo-code`, { method: "PATCH", body: JSON.stringify({ code }) }, who);

// Real guest checkout -- POST /order with guestEmail + address (both
// optional for a real guest per migration 030, but the storefront's
// own confirmed Phase 1 scope always collects a real address upfront
// at checkout, rather than the mobile app's post-order geolocation
// flow, which doesn't make sense for a desktop browser).
export interface PlaceOrderAddress {
  recipientName: string;
  phone: string;
  country: string;
  city: string;
  streetAddress: string;
}

export interface PlaceOrderResult {
  id: string;
  total: number;
  currencyCode: string;
  payment?: { method: "card"; status: string; minutes?: number };      // patch-card-payment-screens: a card order waits for its payment
}

// REAL BUG FOUND AND FIXED HERE: this used to always send guestEmail,
// even for a real logged-in buyer (checked via useAuth() in
// app/checkout/page.tsx) -- every single order placed through this
// storefront's checkout became a guest order, buyer_id null, with zero
// connection to the real account that was actually logged in. The
// real backend (POST /order) already accepted userId + addressId (a
// saved address) the whole time; this client function just never used
// either. Renamed from placeGuestOrder to placeOrder to match its real,
// dual (guest OR logged-in) purpose -- the only real caller
// (app/checkout/page.tsx) is updated in the same pass.
export interface PlaceOrderOptions {
  /** The cart has parts from several suppliers: true waits and ships everything in ONE delivery (the app's "Wait and ship together"). */
  waitForAllShipments?: boolean;
  /** The same key sent twice returns the FIRST order, so a double click or a retry never places the order twice. */
  idempotencyKey?: string;
  lang?: Lang;
  /** The currency the buyer sees prices in (saved with the order for the receipt, migration 123). */
  displayCurrency?: string;
  /** patch-card-payment-screens: the payment method chosen at checkout (a card method makes a card order, paid on Amazon's page). */
  paymentMethod?: string | null;
}

export async function placeOrder(
  items: Array<{ productId: string; quantity: number; quotationId?: string }>,
  auth: { userId?: string; guestEmail?: string; token?: string | null },
  addressInput: { addressId: string } | { address: PlaceOrderAddress },
  promoCode?: string,
  options: PlaceOrderOptions = {}
): Promise<PlaceOrderResult> {
  // patch-security-fixes: the sign-in goes in the header (the server only accepts an order for an account from that account's sign-in)
  const { token, ...who } = auth;
  const res = await netFetch(`${API_BASE_URL}/order${options.lang === "ar" ? "?lang=ar" : ""}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({
      items, ...who, ...addressInput,
      ...(promoCode ? { promoCode } : {}),
      ...(options.waitForAllShipments !== undefined ? { waitForAllShipments: options.waitForAllShipments } : {}),
      ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
      ...(options.displayCurrency ? { displayCurrency: options.displayCurrency } : {}),
      ...(options.paymentMethod ? { paymentMethod: options.paymentMethod } : {}),      // patch-card-payment-screens
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(apiMessage(body.error) || apiMessage(`Failed to place order (${res.status})`));
  return body as PlaceOrderResult;
}

/** A way to pay that is available in a country (set up by the admin). In the app and here it is a CHOICE shown at checkout: no payment is collected online yet. */
export interface PaymentMethod { id: string; nameEn: string; nameAr: string; photoUrl: string | null; card?: boolean; cardTest?: boolean }      // patch-card-payment-screens: card = paid on Amazon's page

/** The payment methods active for a country (its English name or its code). An unknown country simply has none. */
// patch-two-country-orders: can these parts wait and ship together (only when all the suppliers are in one country)? null = unknown
export interface ShipTogether { suppliers: number; countries: { en: string; ar: string | null }[]; allowed: boolean; allBy?: string | null }      // patch-ship-together: allowed = all in China; allBy = the latest date of the parts
export async function fetchShipTogether(productIds: string[], country?: string): Promise<ShipTogether | null> {
  if (productIds.length === 0) return null;
  // patch-ship-together: + the delivery country, for "You'll get them all on …"
  return apiGet<ShipTogether>(`/order/ship-together?productIds=${encodeURIComponent([...productIds].sort().join(","))}${country ? `&country=${encodeURIComponent(country)}` : ""}`);
}

export async function fetchPaymentMethodsForCountry(country: string, token?: string | null): Promise<PaymentMethod[]> {
  // patch-card-payment-screens: with the buyer's sign-in, so card payment shows for test buyers (never cached: it depends on who asks)
  if (token) {
    try {
      const res = await netFetch(`${API_BASE_URL}/payment-methods/for-country/${encodeURIComponent(country)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (res.ok) return (await res.json()) as PaymentMethod[];
    } catch { /* falls back to the list everyone sees */ }
  }
  const data = await apiGet<PaymentMethod[]>(`/payment-methods/for-country/${encodeURIComponent(country)}`);
  return data ?? [];
}

// patch-card-payment-screens: card payment through Amazon Payment Services (the card is typed on Amazon's page, never here)
export interface CardPaymentStatus {
  orderId: string; total: number; currencyCode: string; status: string;
  payment: { method: "card"; status: "awaiting" | "paid" | "failed" | "expired" | "cancelled" | string; dueAt: string | null; paidAt: string | null; card: { brand: string | null; last4: string } | null; lastError: string | null } | null;
  serverTime: string;
}
type PayWho = { token?: string | null; guestEmail?: string | null };
/** Starts (or starts again) the card payment of an order: the address of the page that takes the buyer to Amazon. */
export async function startCardPayment(orderId: string, who: PayWho): Promise<string> {
  const res = await netFetch(`${API_BASE_URL}/payment/aps/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) },
    body: JSON.stringify({ orderId, ...(who.guestEmail ? { guestEmail: who.guestEmail } : {}) }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) { const e = new Error(apiMessage(body.error) || apiMessage(`Failed to start the payment (${res.status})`)) as Error & { code?: string }; e.code = body.code; throw e; }
  return body.url as string;
}
/** patch-card-basket: "Cancel and back to basket": cancels an order still waiting for its card payment (Amazon is asked first by the server).
 *  Throws with code "payment_paid" when it turned out to be paid, "payment_check_later" when Amazon could not be asked. */
export async function cancelCardPayment(orderId: string, who: PayWho): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/payment/aps/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) },
    body: JSON.stringify({ orderId, ...(who.guestEmail ? { guestEmail: who.guestEmail } : {}) }),
  });
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  const e = new Error(apiMessage(body.error) || apiMessage(`Failed to cancel (${res.status})`)) as Error & { code?: string }; e.code = body.code; throw e;
}
/** Where an order's card payment stands (paid, failed, still waiting, time over). */
export async function fetchCardPaymentStatus(orderId: string, who: PayWho): Promise<CardPaymentStatus> {
  const q = who.guestEmail ? `?guestEmail=${encodeURIComponent(who.guestEmail)}` : "";
  const res = await netFetch(`${API_BASE_URL}/payment/aps/status/${encodeURIComponent(orderId)}${q}`, { headers: who.token ? { Authorization: `Bearer ${who.token}` } : {}, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(body.error) || apiMessage(`Failed to load the payment (${res.status})`));
  return body as CardPaymentStatus;
}

// Real, immediate promo-code validation (new) -- calls the backend's
// own real POST /promo-codes/validate (optionalAuth -- works for a
// guest too), giving a buyer immediate feedback on whether a code is
// real and currently usable, WITHOUT computing or trusting any
// discount amount client-side. The actual, authoritative discount only
// ever comes from the real order-placement response itself
// (placeOrder's own real `total`) -- this is deliberately just a
// "is this code even real right now" check, not a discount preview,
// since replicating the backend's own discount math (which handles
// shipping-portion logic for free_shipping-type codes) client-side
// would risk it silently drifting out of sync with the real backend
// logic over time.
export async function validatePromoCode(code: string, token?: string): Promise<{ valid: true } | { valid: false; reason: string }> {
  const res = await netFetch(`${API_BASE_URL}/promo-codes/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ code }),
  });
  const body = await res.json();
  if (!res.ok) return { valid: false, reason: body.reason || body.error || "This code isn't valid." };
  return { valid: true };
}

// ---------------- Real buyer address book (client-side calls, new) ----------------
// Reuses the SAME real GET/POST/DELETE /addresses/me* endpoints the
// mobile app already uses (migration 017) -- a real logged-in buyer
// can save up to 3 addresses, enforced by the backend itself, not
// re-checked here.

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  country: string;
  state?: string | null;
  city: string;
  streetAddress: string;
  postalCode: string | null;
  nationalAddress?: string | null;
  isDefault: boolean;
  createdAt: string;
  /** patch-old-customers: brought from the old LEAP website; shown "please check" until confirmed or edited */
  fromOldLeap?: boolean;
}

export async function fetchMyAddresses(token: string): Promise<SavedAddress[]> {
  const res = await netFetch(`${API_BASE_URL}/addresses/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load addresses (${res.status})`));
  }
  return res.json();
}

/** What the server takes for a saved address (see lib/address.ts addressPayload). */
export interface AddressPayload { label: string; recipientName: string; phone: string; country: string; state?: string | null; city: string; streetAddress: string; postalCode?: string | null; nationalAddress?: string; isDefault?: boolean }

// patch-price-country-4: a saved, changed or deleted address can change the buyer's default country: the leap_country cookie is updated straight
// away (before the buyer opens the next page), so that page is built with the new country's prices the first time, without any refresh.
export async function syncCountryCookie(token?: string | null): Promise<string | null> {
  if (typeof document === "undefined") return null;
  try {
    const res = await netFetch(`${API_BASE_URL}/where-am-i`, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
    if (!res.ok) return null;
    const data = await res.json();
    const country = data && typeof data.country === "string" && /^[A-Z]{2}$/.test(data.country) ? data.country : null;
    if (!country) return null;
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `leap_country=${country}; path=/; SameSite=Lax${secure}; max-age=${60 * 60 * 24 * 30}`;
    return country;
  } catch {
    return null;
  }
}
async function thenSyncCountry<T>(token: string, done: Promise<T>): Promise<T> {
  const result = await done;
  await syncCountryCookie(token);
  return result;
}

export const createAddress = (token: string, address: AddressPayload) => thenSyncCountry(token, authedJson<SavedAddress>(token, "/addresses/me", "POST", "Failed to save address", address));
export const updateAddress = (token: string, id: string, updates: Partial<AddressPayload>) => thenSyncCountry(token, authedJson<SavedAddress>(token, `/addresses/me/${encodeURIComponent(id)}`, "PATCH", "Failed to update address", updates));
/** patch-old-customers: "Yes, it's right" on an address brought from the old website (it becomes a normal address, named Home). */
export const confirmOldAddress = (token: string, id: string) => authedJson<SavedAddress>(token, `/addresses/me/${encodeURIComponent(id)}/confirm`, "POST", "Failed to confirm the address");
export const deleteAddress = (token: string, id: string) => thenSyncCountry(token, authedJson<void>(token, `/addresses/me/${encodeURIComponent(id)}`, "DELETE", "Failed to delete address"));

// ---------------- Real saved searches (client-side calls) ----------------
// Same reasoning as the cart section above -- these run in the
// browser (Client Components), require a real logged-in account, and
// have no SEO value.

export interface SavedSearch {
  id: number;
  label: string;
  searchTerm: string | null;
  category: string | null;
  createdAt: string;
  lastCheckedAt: string | null;
}

async function savedSearchApiCall<T>(path: string, token: string, options?: RequestInit): Promise<T> {
  const res = await netFetch(`${API_BASE_URL}/saved-searches${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options?.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(body.error) || apiMessage(`Saved search request failed (${res.status})`));
  return body as T;
}

export function fetchSavedSearches(token: string): Promise<SavedSearch[]> {
  return savedSearchApiCall<SavedSearch[]>("/me", token);
}

export function createSavedSearch(
  token: string,
  params: { searchTerm?: string; category?: string; label: string }
): Promise<SavedSearch> {
  return savedSearchApiCall<SavedSearch>("/me", token, { method: "POST", body: JSON.stringify(params) });
}

export async function deleteSavedSearch(token: string, id: number): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/saved-searches/me/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to delete saved search (${res.status})`));
  }
}

// ---------------- Real order history + detail (client-side calls, new) ----------------
// Same reasoning as saved searches above -- real logged-in account,
// no SEO value, browser-only. Closes the single biggest gap this
// storefront had: a buyer who checked out here previously had no way
// to ever see a past order again. Same real GET /order and
// GET /order/:id endpoints the mobile app already uses -- verified
// directly against services/api/src/modules/order/routes.js's own DTO
// shape rather than assumed.

export interface OrderSummary {
  id: string;
  status: string;
  displayStatus: string;
  partsDelivered?: number;      // patch-photo-progress: "Delivered partially · 1 of 2"
  partsTotal?: number;
  faultEnding?: "replaced" | "refunded" | "closed" | null;      // patch-orders-fault-done
  replacementOrderIds?: string[];
  total: number;
  currencyCode: string;
  placedAt: string;
  guestEmail?: string | null;
  /** The anonymised supplier labels ("Supplier LEAP-SLR-AB12"). */
  supplierNames?: string[];
}

export interface HubShipmentEvent {
  step: string;
  notes: string | null;
  trackingNumber: string | null;
  performedBy: string | null;
  createdAt: string;
  photos: string[];
}

/** The photos the courier took when the parcel was delivered: the buyer's own evidence that it arrived. Since migration 120 also who received it, and
 *  whether the driver confirmed it with the buyer's code. */
export interface DeliveryProof { photos: Array<{ url: string; submittedAt: string }>; verified?: boolean; receivedBy?: "buyer" | "family" | "reception" | "door" | null; deliveredAt?: string }

export interface HubShipment {
  id: number;
  status: string;
  updatedAt: string;
  events: HubShipmentEvent[];
  deliveryProof?: DeliveryProof | null;
  /** The 4-digit code the buyer gives the driver; only while the parcel is on its way (migration 120). */
  deliveryCode?: string | null;
  /** The latest time the driver could not deliver, while it is still on its way. */
  lastDeliveryAttempt?: { reason: "not_home" | "wrong_address" | "refused" | "other"; createdAt: string } | null;
}

export interface OrderLineItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  imageUrl?: string | null;
}

// patch-buyer-fault-tracking: a part the inspection hub found a problem with
export interface FaultOutcome { state: "checking" | "problem" | "replaced" | "refunding" | "refunded" | "closed"; replacementOrderId?: string; refundAmount?: number }

export interface SupplierSubOrder {
  faultOutcome?: FaultOutcome | null;
  subOrderId: number;
  supplierId: string;
  supplierName: string | null;
  status: string;
  trackingNumber: string | null;
  hubId: string | null;
  hubName: string | null;
  hubShipment: HubShipment | null;
  /** Can this part still be returned? (the server: cancelled no; not delivered yes; delivered until the delivery date plus the admin's return window). Absent from an older server. */
  returnable?: boolean;
  returnUntil?: string | null;
  returnCase?: PartReturnCase | null;      // patch-return-limits
  returnNotice?: PartReturnNotice | null;
  items: OrderLineItem[];
}

/** patch-return-limits: the part's return (not cancelled) on the order page, and a note about the return limits. */
export interface PartReturnCase { id: string; status: string; createdAt: string; decidedAt: string | null; sendBack: boolean | null; receivedAt: string | null; refundAmount: number | null; refundedAt: string | null; needsCheck: boolean; canCancel: boolean; cancelAgainAt: string | null; cancelNotAllowed: boolean }
export interface PartReturnNotice { kind: "asked_too_often" | "blocked" | "warn" | "check"; number?: number; counted?: number; countMode?: "choice" | "all"; period?: "12m" | "life" }

export interface OrderAddress {
  recipientName: string;
  phone: string;
  country: string;
  city: string;
  streetAddress: string;
  postalCode: string | null;
  source: string;
}

/** The delivery address in English letters, for the inspection hub. `source` "auto" is a machine's guess nobody has confirmed yet. */
export interface EnglishAddress {
  recipientName: string; country: string; city: string; streetAddress: string; state: string | null;
  source: "same" | "auto" | "buyer" | "admin" | string; confirmed: boolean; updatedAt: string | null;
}

export interface OrderDetail {
  /** The quotations this order came from (migration 141). */
  quotations?: { id: string; partyName: string | null; partyType: string }[];
  id: string;
  isReplacement?: boolean;
  userId: string | null;
  guestEmail: string | null;
  isGuestOrder: boolean;
  status: string;
  displayStatus: string;
  partsDelivered?: number;
  partsTotal?: number;
  total: number;
  discountAmount: number;
  /** The shipping fee charged on this order (0 when there was none); the total includes it. */
  shippingFee?: number;
  promoCode: string | null;
  currencyCode: string;
  /** patch-ship-together: where the one delivery stands (null: the order does not ship together) */
  shipTogether?: { by: string | null; released: boolean; total: number; here: number; allHere: boolean; held: boolean } | null;
  waitForAllShipments?: boolean;
  placedAt: string;
  address: OrderAddress | null;
  addressEnglish?: EnglishAddress | null;
  supplierSubOrders: SupplierSubOrder[];
}

export async function fetchMyOrders(token: string): Promise<OrderSummary[]> {
  const res = await netFetch(`${API_BASE_URL}/order`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load orders (${res.status})`));
  }
  return res.json();
}

/** Who is asking about an order: a signed-in buyer (token) or a guest (the email the order was placed with). */
export interface OrderWho { token?: string | null; guestEmail?: string | null }

async function orderCall<T>(path: string, who: OrderWho, init: { method?: string; body?: Record<string, unknown>; query?: Record<string, string> } = {}, failure = "Request failed"): Promise<T> {
  const query = new URLSearchParams(init.query ?? {});
  const method = init.method ?? "GET";
  // A guest is identified by the email the order was placed with: in the query of a read, in the body of a change (that is where the server looks for it).
  const guest = !who.token && who.guestEmail ? { guestEmail: who.guestEmail } : {};
  if (method === "GET" && "guestEmail" in guest) query.set("guestEmail", guest.guestEmail as string);
  const body = method === "GET" ? undefined : { ...(init.body ?? {}), ...guest };
  const qs = query.toString();
  const res = await netFetch(`${API_BASE_URL}/order${path}${qs ? `?${qs}` : ""}`, {
    method,
    headers: { ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(data.error) || apiMessage(`${failure} (${res.status})`));
  return data as T;
}

export const fetchOrderById = (token: string | null, orderId: string, guestEmail?: string | null, lang?: Lang) =>
  orderCall<OrderDetail>(`/${encodeURIComponent(orderId)}`, { token, guestEmail }, { query: lang === "ar" ? { lang: "ar" } : {} }, "Failed to load order");

// ---------------- Real wishlist (client-side calls, new) ----------------
// Same reasoning as saved searches/orders above -- real logged-in
// account, browser-only. Reuses ProductSummary since the backend's
// GET /wishlist/me genuinely returns the same product DTO shape as
// GET /catalog/products (see services/api/src/modules/wishlist/routes.js,
// which reuses the catalog module's own DTO-building helpers directly
// rather than a separate wishlist-specific shape).

export async function fetchWishlist(token: string): Promise<ProductSummary[]> {
  const res = await netFetch(`${API_BASE_URL}/wishlist/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load wishlist (${res.status})`));
  }
  return res.json();
}

export async function checkWishlisted(token: string, productId: string): Promise<boolean> {
  const res = await netFetch(`${API_BASE_URL}/wishlist/me/${productId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return false;
  const body = await res.json();
  return body.wishlisted;
}

export async function addToWishlist(token: string, productId: string): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/wishlist/me/${productId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to add to wishlist (${res.status})`));
  }
}

export async function removeFromWishlist(token: string, productId: string): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/wishlist/me/${productId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to remove from wishlist (${res.status})`));
  }
}

// ---------------- Real review submission (client-side calls, new) ----------------
// Reading reviews (fetchProductReviews above) already existed and is
// server-rendered for real SEO value. WRITING one is the missing
// half -- real logged-in account, no SEO value in the act of
// submitting, so this is a browser-only Client Component concern,
// same reasoning as cart/wishlist/orders above.

export interface SubmittedReview {
  id: number;
  productId: string;
  rating: number;
  comment: string | null;
  status: string;
  isVerifiedPurchase: boolean;
  photos: string[];
}

/** An error from the server that keeps its machine-readable `code` (when it sends one), so the page can word the problem in the buyer's language. */
export class ApiError extends Error {
  // patch-storefront-delete-steps: `blockers` is what is still open when deleting the account is refused (409 deletion_blocked)
  constructor(message: string, public code?: string, public status?: number, public blockers?: DeletionBlocker[]) { super(message); this.name = "ApiError"; }
}

export async function submitReview(
  token: string,
  params: { productId: string; rating: number; comment?: string; photos?: string[] }
): Promise<SubmittedReview> {
  const res = await netFetch(`${API_BASE_URL}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(params),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error || `Failed to submit review (${res.status})`, body.code, res.status);
  return body;
}

// Real photo upload for a review, reusing the SAME generic backend
// endpoint the mobile app's review photos and every other real photo
// upload in this project already use (services/api/src/modules/
// uploads/routes.js) -- validates real dimensions/type there, not
// re-implemented here. Plain File here (not XFile like mobile), since
// this runs against a real <input type="file"> in a browser.
export async function uploadReviewPhoto(token: string, file: File): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  const res = await netFetch(`${API_BASE_URL}/uploads/product-image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(body.error) || apiMessage(`Failed to upload photo (${res.status})`));
  return body.url;
}

// ---------------- Real referrals (client-side calls, new) ----------------
// Same reasoning as orders/wishlist/saved-searches above -- real
// logged-in account, browser-only. Reuses the SAME GET /referrals/me
// endpoint the mobile app already uses (see
// services/api/src/modules/referrals/routes.js) -- a buyer's own code
// is created on first request if they don't have one yet.

export interface ReferralInfo {
  code: string;
  totalReferred: number;
  rewardsEarned: number;
  maxRewards: number;
  capReached: boolean;
}

export async function fetchMyReferral(token: string): Promise<ReferralInfo> {
  const res = await netFetch(`${API_BASE_URL}/referrals/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load referral info (${res.status})`));
  }
  return res.json();
}



// ---------------- Real notifications (client-side calls, new) ----------------
// Same reasoning as orders/wishlist/referrals above -- real logged-in
// account, browser-only. Reuses the SAME GET/PATCH /notifications/me*
// endpoints the mobile app already uses (migration 019) -- created by
// real order-status changes, return-status changes, support-ticket
// replies, price-drop alerts, and saved-search matches (see
// services/api/src/modules/notifications/routes.js's own header
// comment for the 4 real trigger points).

export interface Notification {
  id: number;
  type: string;
  title: string;
  body: string;
  linkType: string | null;
  linkId: string | null;
  isRead: boolean;
  createdAt: string;
}

export async function fetchNotifications(token: string, lang?: Lang): Promise<Notification[]> {
  const res = await netFetch(`${API_BASE_URL}/notifications/me${lang === "ar" ? "?lang=ar" : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load notifications (${res.status})`));
  }
  return res.json();
}

export async function fetchUnreadNotificationCount(token: string): Promise<number> {
  const res = await netFetch(`${API_BASE_URL}/notifications/me/unread-count`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return 0;
  const body = await res.json();
  return body.count;
}

export async function markNotificationRead(token: string, id: number): Promise<void> {
  await netFetch(`${API_BASE_URL}/notifications/me/${id}/read`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function markAllNotificationsRead(token: string): Promise<void> {
  await netFetch(`${API_BASE_URL}/notifications/me/read-all`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// Real deep-link resolution for a notification's real linkType/linkId.
// 'ticket' used to correctly resolve to null -- this storefront had no
// support-ticket UI at all. Now that /support/[id] is real, it
// resolves there instead.
export function resolveNotificationLink(n: Notification): string | null {
  // patch-notification-links-all: a referral reward (promo_code) opens Referrals; saved searches and referrals need no id
  if (n.linkType === "saved_search") return "/saved-searches";
  if (n.linkType === "promo_code") return "/referrals";
  if (!n.linkType || !n.linkId) return null;
  switch (n.linkType) {
    case "order": return `/orders/${n.linkId}`;
    case "product": return `/products/${n.linkId}`;
    case "saved_search": return "/saved-searches";
    case "ticket": return `/support/${n.linkId}`;
    default: return null;
  }
}

// ---------------- Real returns (client-side calls, new) ----------------
// Reuses the SAME real GET/POST /returns/my-cases* endpoints the
// mobile app already uses -- now genuinely guest-accessible too (a
// real gap closed this session: previously requireAuth only, so a
// guest who filed a return via POST /returns with guestEmail could
// never check on it again). A logged-in buyer passes `token`; a guest
// passes the real guestEmail their return was filed under instead --
// exactly mirroring GET /order/:id's own established
// account-or-matching-guestEmail pattern.

export interface ReturnCaseMessage {
  senderRole: string;
  message: string;
  createdAt: string;
}

export interface ReturnCaseDetail {
  id: string;
  orderId: string;
  subOrderId: number;
  buyerId: string | null;
  guestEmail: string | null;
  reason: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messages: ReturnCaseMessage[];
  photos: string[];
  // patch-returns-flow (migration 146): the reason from the list, and once approved: where to send the part (the case id is the return code) and the refund
  reasonCode?: ReturnReasonCode | null;
  sendBack?: boolean | null;
  returnHub?: { id: string; name: string | null; address: string | null } | null;
  refundAmount?: number | null;
  refundStatus?: "waiting_part" | "pending" | "auto_done" | "manual_done" | "failed" | null;
  refundedAt?: string | null;
  receivedAt?: string | null;
}

export const RETURN_REASON_CODES = ["wrong_part", "damaged", "doesnt_fit", "not_as_described", "other"] as const;
export type ReturnReasonCode = (typeof RETURN_REASON_CODES)[number];

export interface ReturnCaseSummary {
  id: string;
  orderId: string;
  subOrderId: number;
  reason: string;
  reasonCode?: ReturnReasonCode | null;
  status: string;
  updatedAt: string;
}

export async function fetchMyReturnCases(token: string): Promise<ReturnCaseSummary[]> {
  const res = await netFetch(`${API_BASE_URL}/returns/my-cases`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load return cases (${res.status})`));
  }
  return res.json();
}

export async function fetchReturnCase(caseId: string, auth: { token?: string; guestEmail?: string }): Promise<ReturnCaseDetail> {
  const url = new URL(`${API_BASE_URL}/returns/my-cases/${caseId}`);
  if (auth.guestEmail) url.searchParams.set("guestEmail", auth.guestEmail);
  const res = await netFetch(url.toString(), {
    headers: auth.token ? { Authorization: `Bearer ${auth.token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Return case not found (${res.status})`));
  }
  return res.json();
}

export async function sendReturnCaseMessage(caseId: string, message: string, auth: { token?: string; guestEmail?: string }): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/returns/my-cases/${caseId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
    body: JSON.stringify({ message, ...(auth.guestEmail ? { guestEmail: auth.guestEmail } : {}) }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to send message (${res.status})`));
  }
}

// patch-return-limits: the buyer (or the guest, by e-mail) cancels their return while Leap has not decided
export async function cancelReturnCase(caseId: string, who: { token?: string | null; guestEmail?: string | null }): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/returns/my-cases/${encodeURIComponent(caseId)}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) },
    body: JSON.stringify(who.guestEmail ? { guestEmail: who.guestEmail } : {}),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to cancel the return (${res.status})`));
  }
}

// ---------------- Real vehicle fitment cascade (new) ----------------
// Reuses the SAME real GET /fitment/brands -> /brands/:id/models ->
// /models/:id/generations cascade the mobile app's own search vehicle
// filter and the supplier portal's product-submission form already
// use -- the real, populated Brand->Model->Generation system every
// real product's fitment is actually stored in.

export interface VehicleBrand {
  id: string;
  name: string;
  nameAr?: string | null;
  photoUrl?: string | null;
}

export interface VehicleModel {
  id: string;
  brandId: string;
  name: string;
  nameAr?: string | null;
}

export interface VehicleGeneration {
  id: string;
  modelId: string;
  name: string;
  yearStart: number;
  yearEnd: number | null;
  photoUrl?: string | null;
}

export async function fetchVehicleBrands(): Promise<VehicleBrand[]> {
  const data = await apiGet<VehicleBrand[]>("/fitment/brands");
  return data ?? [];
}

export async function fetchModelsForBrand(brandId: string): Promise<VehicleModel[]> {
  const data = await apiGet<VehicleModel[]>(`/fitment/brands/${brandId}/models`);
  return data ?? [];
}

export async function fetchGenerationsForModel(modelId: string): Promise<VehicleGeneration[]> {
  const data = await apiGet<VehicleGeneration[]>(`/fitment/models/${modelId}/generations`);
  return data ?? [];
}

/** One vehicle year (generation) with the brand it belongs to, or null: the car filter shows the brand and model of a car that arrives as a year only (the garage car). */
export async function fetchGeneration(generationId: string): Promise<(VehicleGeneration & { brandId: string }) | null> {
  return apiGet<VehicleGeneration & { brandId: string }>(`/fitment/generations/${encodeURIComponent(generationId)}`);
}

// ---------------- Real support tickets (client-side calls, new) ----------------
// Reuses the SAME real GET/POST /support/my-tickets* endpoints the
// mobile app already uses -- now genuinely guest-accessible too (a
// real gap closed this session: previously requireAuth only, so a
// guest who filed a ticket via POST /support/tickets with guestEmail
// could never check on it again). Mirrors GET /order/:id and
// GET /returns/my-cases/:id's own established account-or-matching-
// guestEmail pattern exactly.

export interface SupportTicketMessage {
  senderRole: string;
  message: string;
  createdAt: string;
}

export interface SupportTicketDetail {
  id: string;
  subject: string;
  buyerId: string | null;
  guestEmail: string | null;
  orderId: string | null;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  resolutionHelpful?: boolean | null;
  messages: SupportTicketMessage[];
}

export interface SupportTicketSummary {
  id: string;
  subject: string;
  orderId: string | null;
  status: string;
  priority: string;
  updatedAt: string;
  createdAt?: string;
  /** null until the buyer says whether the resolution helped (only asked once the ticket is resolved or closed). */
  resolutionHelpful?: boolean | null;
}

export async function createSupportTicket(
  input: { subject: string; message: string; orderId?: string },
  auth: { token?: string; guestEmail?: string }
): Promise<{ id: string }> {
  const res = await netFetch(`${API_BASE_URL}/support/tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
    body: JSON.stringify({ ...input, ...(auth.guestEmail ? { guestEmail: auth.guestEmail } : {}) }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(apiMessage(body.error) || apiMessage(`Failed to create ticket (${res.status})`));
  return body;
}

export async function fetchMyTickets(token: string): Promise<SupportTicketSummary[]> {
  const res = await netFetch(`${API_BASE_URL}/support/my-tickets`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to load tickets (${res.status})`));
  }
  return res.json();
}

export async function fetchSupportTicket(ticketId: string, auth: { token?: string; guestEmail?: string }): Promise<SupportTicketDetail> {
  const url = new URL(`${API_BASE_URL}/support/my-tickets/${ticketId}`);
  if (auth.guestEmail) url.searchParams.set("guestEmail", auth.guestEmail);
  const res = await netFetch(url.toString(), {
    headers: auth.token ? { Authorization: `Bearer ${auth.token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Ticket not found (${res.status})`));
  }
  return res.json();
}

export async function sendSupportTicketMessage(ticketId: string, message: string, auth: { token?: string; guestEmail?: string }): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/support/my-tickets/${ticketId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
    body: JSON.stringify({ message, ...(auth.guestEmail ? { guestEmail: auth.guestEmail } : {}) }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(apiMessage(body.error) || apiMessage(`Failed to send message (${res.status})`));
  }
}

// ---------------------------------------------------------------- Stage 1b: garage, VIN, parts of a category, display rates

/** A car the buyer saved: one generation and one year, with the names in both languages and the photo to show. */
export interface GarageVehicle {
  /** patch-garage-optional-year: null for a car saved as just its brand and model (the year and version are optional) */
  generationId: string | null;
  year: number | null;
  brandId?: string | null;      // patch-search-no-year: searching uses the brand and model only
  modelId?: string | null;
  brand: string;
  brandAr?: string | null;
  model: string;
  modelAr?: string | null;
  generation: string | null;
  yearStart: number | null;
  yearEnd: number | null;
  isDefault: boolean;
  brandPhotoUrl?: string | null;
  generationPhotoUrl?: string | null;
  /** The VERSION of the car (a row of the vehicle data the admin adds): null for a car saved before versions existed and for a year that has none. */
  versionId?: string | null;
  version?: GarageVersion | null;
  /** How many versions this car's year has: a car with none chosen but versionCount above 0 can be given its version ("Choose its version"). */
  versionCount?: number;
}

export interface GarageVersion { id: string; name: string; nameAr?: string | null; engine: string; engineAr?: string | null; seats: number; photoUrl?: string | null }

/** One version of a vehicle year, as the choosing step lists it (the Chinese texts are for suppliers and are not shown on the website). */
export interface VehicleVersion { id: string; generationId: string; name: string; nameAr?: string | null; nameZh?: string | null; engine: string; engineAr?: string | null; engineZh?: string | null; seats: number; photoUrl?: string | null; sortOrder?: number }

/** The versions of a year (empty when it has none, or when they could not be read: the server then asks for the version if one is needed). */
export async function fetchVersionsForGeneration(generationId: string): Promise<VehicleVersion[]> {
  return (await apiGet<VehicleVersion[]>(`/fitment/generations/${encodeURIComponent(generationId)}/versions`)) ?? [];
}

/** What a VIN says about its car (GET /fitment/vin-decode/:vin). */
export interface VinDecode {
  vin: string;
  isValidCheckDigit: boolean;
  make: string | null;
  model: string | null;
  modelYear: number | null;
  source: string;
}

/** A part of a category (the sub-category: "Front Brake Disc" under "Brake System"). The English name is what the product filter takes. */
export interface CategoryPart {
  id: string;
  categoryId: string;
  nameEn: string;
  nameAr: string | null;
  sortOrder: number;
  photoUrl?: string | null;
}

async function authedJson<T>(token: string, path: string, method: string, failure: string, body?: unknown): Promise<T> {
  const res = await netFetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(apiMessage(data.error) || apiMessage(`${failure} (${res.status})`));
  }
  return (res.status === 204 ? undefined : await res.json().catch(() => undefined)) as T;
}

export const fetchMyGarage = (token: string) => authedJson<GarageVehicle[]>(token, "/garage/me", "GET", "Failed to load your garage");
// A car is its brand, model, year and (when the year has versions) VERSION. Removing and choosing the default act on that exact car.
const versionQuery = (versionId?: string | null) => (versionId ? `?versionId=${encodeURIComponent(versionId)}` : "");
export const addVehicleToGarage = (token: string, generationId: string, year: number, versionId?: string | null) => authedJson<GarageVehicle>(token, "/garage/me", "POST", "Failed to save the vehicle", { generationId, year, ...(versionId ? { versionId } : {}) });
export const removeVehicleFromGarage = (token: string, generationId: string, year: number, versionId?: string | null) => authedJson<void>(token, `/garage/me/${encodeURIComponent(generationId)}/${year}${versionQuery(versionId)}`, "DELETE", "Failed to remove the vehicle");
export const setDefaultVehicle = (token: string, generationId: string, year: number, versionId?: string | null) => authedJson<void>(token, `/garage/me/${encodeURIComponent(generationId)}/${year}/default${versionQuery(versionId)}`, "PATCH", "Failed to set the default vehicle");
// patch-garage-optional-year: a car saved as just its brand and model (no year): save it, make it the default, remove it
export const addModelToGarage = (token: string, modelId: string) => authedJson<GarageVehicle>(token, "/garage/me", "POST", "Failed to save the vehicle", { modelId });
export const setDefaultModel = (token: string, modelId: string) => authedJson<void>(token, `/garage/me/model/${encodeURIComponent(modelId)}/default`, "PATCH", "Failed to set the default vehicle");
export const removeModelFromGarage = (token: string, modelId: string) => authedJson<void>(token, `/garage/me/model/${encodeURIComponent(modelId)}`, "DELETE", "Failed to remove the vehicle");
/** Gives a car saved before versions existed (a car with no version) its version. Answers the whole garage. */
export const chooseGarageVersion = (token: string, generationId: string, year: number, versionId: string) => authedJson<GarageVehicle[]>(token, `/garage/me/${encodeURIComponent(generationId)}/${year}/version`, "PATCH", "Failed to save the version", { versionId });

/** Decodes a VIN. Throws with the server's own message when it is not a valid VIN (17 characters, no I, O or Q). */
export async function decodeVin(vin: string): Promise<VinDecode> {
  const res = await netFetch(`${API_BASE_URL}/fitment/vin-decode/${encodeURIComponent(vin.trim().toUpperCase())}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(data.error) || apiMessage(`Could not look up this VIN (${res.status})`));
  return data as VinDecode;
}

export async function fetchPartsForCategory(categoryId: string): Promise<CategoryPart[]> {
  const data = await apiGet<CategoryPart[]>(`/catalog/categories/${encodeURIComponent(categoryId)}/parts`);
  return data ?? [];
}

/** USD to each currency, for DISPLAY only (the order is still placed in US dollars). */
export async function fetchDisplayRates(): Promise<Record<string, number>> {
  const data = await apiGet<{ rates: Record<string, number> }>("/pricing/display-rates");
  return data?.rates ?? {};
}

// ---------------------------------------------------------------- Stage 1c: the rest of the product page

/** The sections under a product: the same part from other suppliers, similar parts, more of the brand. Each is the buyer-facing product shape, in the page's language. */
async function productList(path: string, lang?: Lang, extra: Record<string, string | number> = {}): Promise<ProductSummary[]> {
  const query = new URLSearchParams(Object.entries(extra).map(([k, v]) => [k, String(v)]));
  if (lang === "ar") query.set("lang", "ar");
  const qs = query.toString();
  return (await apiGet<ProductSummary[]>(`${path}${qs ? `?${qs}` : ""}`)) ?? [];
}
/** The same OEM part number, listed by other suppliers (empty when the product has no OEM number). */
export const fetchOemAlternatives = (id: string, lang?: Lang) => productList(`/catalog/products/${encodeURIComponent(id)}/oem-alternatives`, lang);
/** Similar parts (the same part or category, and the same vehicle model). */
export const fetchAlternatives = (id: string, lang?: Lang) => productList(`/catalog/products/${encodeURIComponent(id)}/alternatives`, lang);
/** More parts for the same vehicle brand, 10 a page, without anything already shown above. */
export const fetchSameBrand = (id: string, lang?: Lang, page = 1, limit?: number) => productList(`/catalog/products/${encodeURIComponent(id)}/same-brand`, lang, limit ? { page, limit } : { page });
/** More parts for the same vehicle MODEL (any section), without the part itself. */
export const fetchSameModel = (id: string, lang?: Lang, page = 1, limit?: number) => productList(`/catalog/products/${encodeURIComponent(id)}/same-model`, lang, limit ? { page, limit } : { page });

/** A review as its author sees it (with its moderation status). */
export interface MyReview {
  id: number;
  productId: string;
  rating: number;
  comment: string | null;
  status: "pending" | "approved" | "rejected";
  photos: string[];
  isVerifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
  /** Edited once already: a review can be edited only once, so the Edit button is gone. */
  edited?: boolean;
}
export async function fetchMyReviews(token: string): Promise<MyReview[]> {
  const res = await netFetch(`${API_BASE_URL}/reviews/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(apiMessage(`Failed to load your reviews (${res.status})`));
  return res.json();
}

/** Reports a review to the moderators, with the buyer's reason. */
export async function flagReview(token: string, reviewId: number, reason: string): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/reviews/${reviewId}/flag`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.error || `Failed to report the review (${res.status})`, body.code, res.status);
  }
}

// ---------------------------------------------------------------- Stage 3a: orders after the sale

export interface AnnualSpend { year: number; orderCount: number; totalSpent: number; currencyCode: string }
export const fetchAnnualSpend = (token: string, year?: number) => orderCall<AnnualSpend>("/me/annual-summary", { token }, { query: year ? { year: String(year) } : {} }, "Failed to load your spending");

export interface TrackingStep { time: string; description: string; kind: string; location: string | null; source: string }
export interface SubOrderTracking { subOrderId: number; supplierTrackingNumber: string | null; hubTrackingNumber: string | null; timeline: TrackingStep[]; isDelayed: boolean; faultOutcome?: FaultOutcome | null }
export interface OrderTracking { orderId: string; subOrders: SubOrderTracking[] }
/** The live tracking of every part of an order, with the steps in the page's language. */
export const fetchOrderTracking = (orderId: string, who: OrderWho, lang?: Lang) =>
  orderCall<OrderTracking>(`/${encodeURIComponent(orderId)}/tracking`, who, { query: lang === "ar" ? { lang: "ar" } : {} }, "Failed to load tracking");

export const cancelOrder = (orderId: string, who: OrderWho) => orderCall<{ status?: string }>(`/${encodeURIComponent(orderId)}/cancel`, who, { method: "POST", body: {} }, "Failed to cancel the order");
export const cancelSubOrder = (orderId: string, subOrderId: number, who: OrderWho) => orderCall<{ status?: string }>(`/${encodeURIComponent(orderId)}/sub-orders/${subOrderId}/cancel`, who, { method: "POST", body: {} }, "Failed to cancel this part");

/** Confirms the English version of the address as it is, or with the buyer's edits (English letters only: the server refuses anything else). */
export const confirmEnglishAddress = (orderId: string, who: OrderWho, edits?: { recipientName: string; country: string; city: string; streetAddress: string; state?: string }) =>
  orderCall<EnglishAddress>(`/${encodeURIComponent(orderId)}/address-english/confirm`, who, { method: "PUT", body: edits ?? {} }, "Failed to confirm the address");

/** The receipt as a PDF (the sign-in token goes in a header, not in the address, so it can never end up in a link, a history or a log). */
export async function fetchOrderReceipt(orderId: string, who: OrderWho, lang?: Lang, currency?: string): Promise<Blob> {
  const query = new URLSearchParams();
  if (lang === "ar") query.set("lang", "ar");
  if (currency) query.set("currency", currency);   // used only for an order placed before its currency was saved
  if (!who.token && who.guestEmail) query.set("guestEmail", who.guestEmail);
  const res = await netFetch(`${API_BASE_URL}/order/${encodeURIComponent(orderId)}/receipt?${query.toString()}`, { headers: who.token ? { Authorization: `Bearer ${who.token}` } : {} });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(apiMessage(data.error) || apiMessage(`Failed to load the receipt (${res.status})`));
  }
  return res.blob();
}

/** A return request for one part of an order (the server enforces the return window after delivery). A guest gives their email; photos are for signed-in buyers. */
export async function createReturnCase(input: { subOrderId: number; reasonCode?: ReturnReasonCode; reason?: string; message: string; photos?: string[] }, who: OrderWho): Promise<{ id: string }> {
  const res = await netFetch(`${API_BASE_URL}/returns`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) },
    body: JSON.stringify({ ...input, ...(who.token ? {} : { guestEmail: who.guestEmail }) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(data.error) || apiMessage(`Failed to send the return request (${res.status})`));
  return data as { id: string };
}

// ---------------------------------------------------------------- Stage 3b: ticket feedback and bug reports

/** "Was this resolution helpful?": only accepted once the ticket is resolved or closed (the server refuses it before, and says so). */
export async function submitTicketFeedback(ticketId: string, helpful: boolean, auth: { token?: string | null; guestEmail?: string | null }): Promise<{ id: string; resolutionHelpful: boolean }> {
  const res = await netFetch(`${API_BASE_URL}/support/my-tickets/${encodeURIComponent(ticketId)}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
    body: JSON.stringify({ helpful, ...(!auth.token && auth.guestEmail ? { guestEmail: auth.guestEmail } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(data.error) || apiMessage(`Failed to send feedback (${res.status})`));
  return data;
}

/** A bug report (anyone may send one; a screenshot is a photo uploaded first, which needs a signed-in buyer, like the app). */
export async function submitBugReport(input: { description: string; screenshotUrl?: string | null; deviceInfo?: string }, token?: string | null): Promise<{ id: number; createdAt: string }> {
  const res = await netFetch(`${API_BASE_URL}/bug-reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(apiMessage(data.error) || apiMessage(`Failed to send the report (${res.status})`));
  return data;
}

// ---------------------------------------------------------------- Stage 4a: account and sign-in security

/** One loyalty tier. `color` and `icon` are names the server sends ("amber", "award"); lib/loyalty.ts turns them into what the page shows. */
export interface LoyaltyTier { id: number | string; name: string; nameAr?: string | null; color: string; icon: string; discountPercentage: number; spendThreshold: number; photoUrl?: string | null }
export interface LoyaltyStatus { currentTier: LoyaltyTier | null; nextTier: LoyaltyTier | null; progressPercent: number; lifetimeSpend: number; amountToNextTier: number | null; allTiers: LoyaltyTier[] }
export const fetchLoyaltyStatus = (token: string) => authedJson<LoyaltyStatus>(token, "/loyalty/me", "GET", "Failed to load your loyalty status");

/** Changes the sign-in email (the current password is asked for). The server answers with a NEW sign-in token for the new email, which the page must adopt. */
export const changeEmail = (token: string, newEmail: string, currentPassword: string) =>
  authedJson<{ token: string; user: { id: string; email: string; name: string | null; role: string } }>(token, "/auth/me/email", "PATCH", "Failed to change your email", { newEmail, currentPassword });
export const updateAvatar = (token: string, avatarUrl: string | null) => authedJson<{ avatarUrl: string | null }>(token, "/auth/me/avatar", "PATCH", "Failed to update your photo", { avatarUrl });
/** Deletes the account (the password confirms it): personal info goes, the order history is kept. */
export const deleteAccount = (token: string, password: string) => authedJson<void>(token, "/auth/me/delete", "POST", "Failed to delete the account", { password });
// patch-storefront-delete-steps: the same steps as the app. What is still open (an order not delivered, a return or a refund), and whether
// two-factor sign-in is on (then the code is asked for too).
export interface DeletionBlocker { kind: "order" | "return"; id: string | number; shipped?: boolean; orderId?: string | number; refundPending?: boolean }
export const fetchDeleteCheck = (token: string) => authedJson<{ blockers: DeletionBlocker[]; twoFactorEnabled: boolean }>(token, "/auth/me/delete-check", "GET", "Failed to check your account");
/** Deletes the account: the password, the authenticator code (two-factor on), and the optional reason. Throws ApiError with the server's code
 *  (two_factor_code_required, two_factor_code_wrong, deletion_blocked with its blockers; 401 for a wrong password). */
export async function deleteAccountSteps(token: string, password: string, opts: { code?: string; reason?: string; note?: string } = {}): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/auth/me/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ password, ...(opts.code ? { code: opts.code } : {}), ...(opts.reason ? { reason: opts.reason } : {}), ...(opts.note ? { note: opts.note } : {}) }),
  });
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  throw new ApiError(apiMessage(body.error) || `Failed to delete the account (${res.status})`, body.code, res.status, Array.isArray(body.blockers) ? body.blockers : undefined);
}

export const setupTwoFactor = (token: string) => authedJson<{ secret: string; qrCodeDataUrl: string }>(token, "/auth/2fa/setup", "POST", "Failed to start two-factor setup");
export const confirmTwoFactor = (token: string, code: string) => authedJson<unknown>(token, "/auth/2fa/confirm", "POST", "Failed to turn on two-factor authentication", { code });
export const disableTwoFactor = (token: string, password: string) => authedJson<unknown>(token, "/auth/2fa/disable", "POST", "Failed to turn off two-factor authentication", { password });

/** Asks for a reset email. The answer is always the same whether or not the address is registered (so nobody can find out who has an account). The link opens a page the SERVER serves. */
export async function forgotPassword(email: string): Promise<void> {
  const res = await netFetch(`${API_BASE_URL}/auth/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(apiMessage(data.error) || apiMessage(`Failed to send the reset link (${res.status})`));
  }
}

// ---------------------------------------------------------------- Stage 4b: quote requests ("My requests"), referral history

export type QuoteItemStatus = "pending" | "priced" | "unavailable" | string;
export interface QuoteRequestItem {
  id: number;
  name: string;
  description: string | null;
  referencePhotoUrl: string | null;
  quantity: number;
  status: QuoteItemStatus;
  /** Set once the Leap team made the part (a real product): the price is the buyer's own, in US dollars. */
  productId: string | null;
  price?: number;
  currencyCode?: string;
  /** The made product has been approved and can be bought. */
  readyToOrder?: boolean;
}
export type QuoteRequestStatus = "draft" | "submitted" | "quoted" | "ordered" | "cancelled" | string;
export interface QuoteRequest {
  id: string;
  generationId: string;
  year: number;
  brand: string | null;
  model: string | null;
  generation: string | null;
  status: QuoteRequestStatus;
  createdAt: string;
  submittedAt: string | null;
  quotedAt: string | null;
  /** A quote is valid for 7 days from when it was sent. */
  expiresAt: string | null;
  items: QuoteRequestItem[];
}

export const createQuoteRequest = (token: string, generationId: string, year: number) => authedJson<QuoteRequest>(token, "/quote-requests", "POST", "Failed to start the request", { generationId, year });
export const fetchMyQuoteRequests = (token: string) => authedJson<QuoteRequest[]>(token, "/quote-requests/mine", "GET", "Failed to load your requests");
export const fetchQuoteRequest = (token: string, id: string) => authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}`, "GET", "Failed to load this request");
export const addQuoteRequestItem = (token: string, id: string, item: { name: string; description?: string | null; referencePhotoUrl?: string | null; quantity?: number }) =>
  authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}/items`, "POST", "Failed to add the part", item);
export const updateQuoteRequestItem = (token: string, id: string, itemId: number, changes: { quantity?: number; name?: string; description?: string | null; referencePhotoUrl?: string | null }) =>
  authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}/items/${itemId}`, "PATCH", "Failed to change the part", changes);
export const deleteQuoteRequestItem = (token: string, id: string, itemId: number) => authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}/items/${itemId}`, "DELETE", "Failed to remove the part");
export const submitQuoteRequest = (token: string, id: string) => authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}/submit`, "POST", "Failed to send the request");
export const cancelQuoteRequest = (token: string, id: string) => authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}/cancel`, "POST", "Failed to cancel the request");
/** Puts the quote's ready items in the given cart (the buyer then checks out as usual). */
export const placeQuoteRequestOrder = (token: string, id: string, cartId: string) => authedJson<QuoteRequest>(token, `/quote-requests/${encodeURIComponent(id)}/place-order`, "POST", "Failed to add the quote to your cart", { cartId });

export interface ReferralHistoryEntry { firstName: string | null; joinedAt: string; rewardGranted: boolean }
export const fetchReferralHistory = (token: string) => authedJson<ReferralHistoryEntry[]>(token, "/referrals/me/history", "GET", "Failed to load the referral history");

// ---------------------------------------------------------------- the home page's announcement line

import type { Announcement } from "./announcements";
/** How long the website keeps the announcements before asking again. Short on purpose: it is one tiny setting, and an admin who saves a change expects to see it on the home page within seconds, not minutes (the lists of products are cached longer). */
export const ANNOUNCEMENTS_REVALIDATE_SECONDS = 10;

/** The announcements an admin set. Anything wrong (the shop unreachable, an odd answer) means no bar: the home page always loads. */
export async function fetchAnnouncements(): Promise<Announcement[]> {
  try {
    const res = await netFetch(`${API_BASE_URL}/platform-settings/announcements`, { next: { revalidate: ANNOUNCEMENTS_REVALIDATE_SECONDS } });
    if (!res.ok) return [];
    const body = await res.json();
    if (!Array.isArray(body?.announcements)) return [];
    return body.announcements
      .filter((x: unknown): x is Announcement => !!x && typeof (x as Announcement).en === "string" && (x as Announcement).en.trim() !== "")
      .map((x: Announcement) => ({ en: x.en, ar: typeof x.ar === "string" ? x.ar : "" }))
      .slice(0, 5);
  } catch {
    return [];
  }
}
