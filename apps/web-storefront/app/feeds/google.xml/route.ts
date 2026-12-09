// patch-seo-launch: the product feed for Google Merchant Center (English).
import { buildFeed } from "@/lib/feed";

export const revalidate = 21600;

export async function GET() {
  try {
    return new Response(await buildFeed("en"), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  } catch (err) {
    console.error("[feed] could not be built:", err instanceof Error ? err.message : err);
    return new Response("The product feed could not be built right now.", { status: 503, headers: { "Retry-After": "600" } });
  }
}
