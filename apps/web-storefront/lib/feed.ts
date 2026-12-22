// patch-seo-launch: the Google Merchant Center product feed (Google Shopping ads and free listings), for buyers in Saudi Arabia, prices in SAR.
// /feeds/google.xml (English) and /feeds/google-ar.xml (Arabic). Read by Google once a day; rebuilt at most every 6 hours.
import { resolveImageUrl, type ProductSummary } from "./api";
import { localizePath, type Lang } from "./i18n";
import { SITE_NAME, absoluteUrl } from "./seo";
import { productPath } from "./slug";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
const PAGE = 200;
const MAX_PRODUCTS = 50000;
/** Google's product category "Vehicles & Parts > Vehicle Parts & Accessories". */
const GOOGLE_CATEGORY = "5613";

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] as string);
const clean = (s: string | null | undefined, max: number) => (s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

async function json<T>(path: string): Promise<{ data: T; total: number }> {
  const res = await fetch(`${API}${path}`, { next: { revalidate: 21600 }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return { data: (await res.json()) as T, total: Number(res.headers.get("X-Total-Count") || 0) };
}

/** Every product on sale, priced for a buyer in Saudi Arabia, page by page. */
async function allProducts(lang: Lang): Promise<ProductSummary[]> {
  const out: ProductSummary[] = [];
  for (let page = 1; out.length < MAX_PRODUCTS; page++) {
    const q = new URLSearchParams({ country: "SA", page: String(page), limit: String(PAGE) });
    if (lang === "ar") q.set("lang", "ar");
    if (page > 1) q.set("more", "1");
    const { data, total } = await json<ProductSummary[]>(`/catalog/products?${q}`);
    out.push(...data);
    if (data.length < PAGE || out.length >= total) break;
  }
  return out;
}

// patch-photo-mark: with the Leap mark on product photos, Google must get them WITHOUT it (Google Shopping refuses watermarked photos). The feed
// address carries a key (Admin > Photos > Rules > "Leap mark on photos" shows it); with it, the shop's API gives every photo link its own code,
// and a photo asked for with its code comes clean. A wrong key: the feed answers "not found". No key: the feed as before (photos as buyers see them).
export class FeedKeyError extends Error {}
async function cleanLinks(key: string, urls: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < urls.length; i += 500) {      // 500 links a request (the API takes small requests)
    const part = urls.slice(i, i + 500);
    const res = await fetch(`${API}/photo-mark/feed-links`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, urls: part }), cache: "no-store", signal: AbortSignal.timeout(60000),
    });
    if (res.status === 403) throw new FeedKeyError("wrong feed key");
    if (!res.ok) throw new Error(`/photo-mark/feed-links: ${res.status}`);
    const { links } = (await res.json()) as { links: string[] };
    part.forEach((u, n) => out.set(u, typeof links?.[n] === "string" ? links[n] : u));
  }
  return out;
}

export async function buildFeed(lang: Lang, key?: string | null): Promise<string> {
  const [{ data: rates }, products, english] = await Promise.all([
    json<{ rates: Record<string, number> }>("/pricing/display-rates"),
    allProducts(lang),
    lang === "ar" ? allProducts("en") : Promise.resolve<ProductSummary[]>([]),
  ]);
  const sar = Number(rates?.rates?.SAR);
  if (!Number.isFinite(sar) || sar <= 0) throw new Error("no SAR rate");
  const enName = new Map(english.map((p) => [p.id, p.name]));
  const cleanPhotos = key ? await cleanLinks(key, [...new Set(products.flatMap((p) => p.images.map(resolveImageUrl)))]) : null;      // patch-photo-mark
  const photo = (u: string) => (cleanPhotos ? cleanPhotos.get(u) ?? u : u);
  const money = (usd: number) => `${(usd * sar).toFixed(2)} SAR`;
  const items = products
    .filter((p) => p.price > 0 && p.images.length > 0)
    .map((p) => {
      const link = absoluteUrl(localizePath(lang, productPath(p.id, lang === "ar" ? enName.get(p.id) ?? null : p.name)));
      const [first, ...more] = p.images.map(resolveImageUrl).map(photo);
      const onSale = p.originalPrice != null && p.originalPrice > p.price;
      return [
        "<item>",
        `<g:id>${esc(p.id)}</g:id>`,
        `<title>${esc(clean(p.name, 150))}</title>`,
        `<description>${esc(clean(p.description || p.name, 5000))}</description>`,
        `<link>${esc(link)}</link>`,
        `<g:image_link>${esc(first)}</g:image_link>`,
        ...more.slice(0, 10).map((u) => `<g:additional_image_link>${esc(u)}</g:additional_image_link>`),
        `<g:availability>${p.stockQuantity > 0 ? "in_stock" : "out_of_stock"}</g:availability>`,
        onSale ? `<g:price>${money(p.originalPrice as number)}</g:price><g:sale_price>${money(p.price)}</g:sale_price>` : `<g:price>${money(p.price)}</g:price>`,
        "<g:condition>new</g:condition>",
        // aftermarket parts: the maker is not known for every part, so no brand or maker number is claimed (the part number is in the title)
        "<g:identifier_exists>no</g:identifier_exists>",
        `<g:google_product_category>${GOOGLE_CATEGORY}</g:google_product_category>`,
        `<g:product_type>${esc(clean([p.category, p.part].filter(Boolean).join(" > "), 750))}</g:product_type>`,
        "</item>",
      ].join("");
    });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>',
    `<title>${esc(SITE_NAME)}</title><link>${esc(absoluteUrl(localizePath(lang, "/")))}</link><description>${esc(SITE_NAME)}</description>`,
    ...items,
    "</channel></rss>",
  ].join("\n");
}
