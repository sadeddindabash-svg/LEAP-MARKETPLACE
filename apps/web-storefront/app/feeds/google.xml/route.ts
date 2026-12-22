// patch-seo-launch: the product feed for Google Merchant Center (English).
import { FeedKeyError, buildFeed } from "@/lib/feed";

export const revalidate = 21600;

// patch-photo-mark: ?key=... (Admin > Photos > Rules) gives Google the product photos without the Leap mark; a wrong key: "not found".
export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  try {
    return new Response(await buildFeed("en", key), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": key ? "private, no-store" : "public, max-age=3600" } });
  } catch (err) {
    if (err instanceof FeedKeyError) return new Response("Not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
    console.error("[feed] could not be built:", err instanceof Error ? err.message : err);
    return new Response("The product feed could not be built right now.", { status: 503, headers: { "Retry-After": "600" } });
  }
}
