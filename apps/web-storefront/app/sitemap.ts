import type { MetadataRoute } from "next";
import { fetchCategories, fetchProducts } from "@/lib/api";
import { languageAlternates } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { allParts, categorySlug, partSlug as partSlugOf } from "@/lib/landing";      // patch-seo-launch
import { productPath, slugify } from "@/lib/slug";

// Google reads at most this many URLs from one sitemap file. (When the catalog outgrows it, split it with generateSitemaps: see the Next.js docs.)
const MAX_URLS = 50000;

// Every page is listed once per language (English, and Arabic under /ar), each entry pointing at the other: that is how a search engine learns they are the same page.
//
// The pages worth finding: the home page, the full catalog, every CATEGORY page that has products (a real landing page for "brake parts", "filters"...), and
// every product. A category with no products is left out: an empty landing page is thin content and does the site no good.
//
// Deliberately NOT here: lastModified, changeFrequency, priority. A product page has no "last changed" date to be honest about (prices are worked out live),
// and a sitemap that says "changed just now" for every page teaches Google to ignore it. Google also ignores the other two. Add a real lastModified only when
// products carry a real updated date.
//
// Regenerated as the product data is (see REVALIDATE_SECONDS in lib/api.ts), so new products appear without a rebuild.
// One page, as its English and Arabic entries.
function bothLanguages(path: string): MetadataRoute.Sitemap {
  const alt = languageAlternates(path, absoluteUrl);
  const languages = { en: alt.en, ar: alt.ar };
  return [{ url: alt.en, alternates: { languages } }, { url: alt.ar, alternates: { languages } }];
}

// patch-seo-launch: the clean addresses: /parts/<category>, /parts/<category>/<part>, /cars/<brand>/<model>, /cars/<brand>/<model>/<part> (each only
// when parts are sold for it) and /products/<id>/<name>. Products come first in the room left (a sitemap file holds 50,000 addresses).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, parts] = await Promise.all([fetchProducts(), fetchCategories(), allParts()]);

  const byId = new Map(categories.map((c) => [c.id, c]));
  // a product's part counts only when it is one of its category's parts (compared as the API's part filter does: case and spaces ignored)
  const key = (categoryId: string, name: string | null | undefined) => `${categoryId}|${String(name ?? "").trim().toLowerCase()}`;
  const realPart = new Map(parts.map((x) => [key(x.category.id, x.part.nameEn), x.part]));
  const pages = new Set<string>();
  for (const p of products) {
    const c = byId.get(p.category);
    const part = c ? realPart.get(key(c.id, p.part)) : undefined;
    const partSlug = part ? partSlugOf(part) : "";
    if (c) {
      pages.add(`/parts/${categorySlug(c)}`);
      if (partSlug) pages.add(`/parts/${categorySlug(c)}/${partSlug}`);
    }
    // the car the part is listed for (its first fitment, in English): its car page and its "part for this car" page
    const car = p as { brand?: string | null; model?: string | null };
    const b = slugify(car.brand), m = slugify(car.model);
    if (b && m) {
      pages.add(`/cars/${b}/${m}`);
      if (partSlug) pages.add(`/cars/${b}/${m}/${partSlug}`);
    }
  }
  const fixed: MetadataRoute.Sitemap = [...bothLanguages("/"), ...bothLanguages("/search")];
  const productEntries = products.map((p) => productPath(p.id, p.name));
  const room = Math.max(MAX_URLS - fixed.length, 0);
  const capacity = Math.floor(room / 2);
  const paths = [...productEntries, ...[...pages].sort()];
  if (paths.length > capacity) {
    console.warn(`[sitemap] ${paths.length} pages but a sitemap file holds ${MAX_URLS} URLs (two per page, one per language): the last ${paths.length - capacity} are left out. Split the sitemap.`);
  }
  return [...fixed, ...paths.slice(0, capacity).flatMap((path) => bothLanguages(path))];
}
