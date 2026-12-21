import type { MetadataRoute } from "next";
import { localizePath } from "@/lib/i18n";
import { PRIVATE_PATHS, indexingOff, siteUrl } from "@/lib/seo";      // patch-seo-launch

// read on every request, so SITE_INDEXING takes effect on a restart, without a rebuild
export const dynamic = "force-dynamic";

// Crawlers may read everything EXCEPT the pages that belong to one person (cart, checkout, login, orders...). Those pages also carry a noindex tag (a layout.tsx
// in each of those folders): robots.txt keeps crawlers from wasting visits there, the tag is the safety net for a crawler that ignores robots.txt. A test
// compares this list with the real folders, so a new private page cannot be forgotten.
// patch-ai-crawlers (protection step 4): crawlers that collect pages to train AI models (or to answer from them) may not read the shop at all.
// Google Search, Bing and the other search engines read it as before ("*" below). Google-Extended and Applebot-Extended are not separate crawlers:
// they are the names Google and Apple read to know whether a site may be used for AI training; search is not affected. The API's own robots.txt
// (services/api/src/index.js) names the same crawlers. A crawler that ignores robots.txt is stopped by Copy protection's limits instead.
export const AI_CRAWLERS = ["GPTBot", "CCBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "Bytespider", "PerplexityBot", "meta-externalagent"];

export default function robots(): MetadataRoute.Robots {
  if (indexingOff()) return { rules: { userAgent: "*", disallow: "/" } };      // patch-seo-launch: a test address
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: "/" },      // patch-ai-crawlers
      // each private page is blocked in BOTH languages (/cart and /ar/cart)
      { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS, ...PRIVATE_PATHS.map((p) => localizePath("ar", p)), "/api/"] },          // /api/ is the door the lists load their next page through: not for crawlers
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
