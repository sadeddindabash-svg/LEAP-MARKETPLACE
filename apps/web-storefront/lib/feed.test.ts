// @vitest-environment node
// patch-photo-mark: the Google feed with the Leap mark on photos: with the key, clean photo links; a wrong key, "not found"; no key, as before.
import { describe, it, expect, vi, afterEach } from "vitest";
import { buildFeed, FeedKeyError } from "./feed";
import { GET } from "../app/feeds/google.xml/route";

afterEach(() => { vi.unstubAllGlobals(); });
const product = (id: string, images: string[]) => ({ id, name: `Part ${id}`, description: "A part", price: 10, originalPrice: null, images, stockQuantity: 3, brand: "Geely", currencyCode: "USD" });
function api(feedLinks: (body: { key: string; urls: string[] }) => Response) {
  const asked: { url: string; body?: { key: string; urls: string[] } }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    asked.push({ url, body });
    if (url.includes("/pricing/display-rates")) return new Response(JSON.stringify({ rates: { SAR: 3.75 } }));
    if (url.includes("/catalog/products")) return new Response(JSON.stringify([product("p1", ["/uploads/a.webp", "/uploads/b.webp"]), product("p2", ["/uploads/a.webp"])]), { headers: { "X-Total-Count": "2" } });
    if (url.includes("/photo-mark/feed-links")) return feedLinks(body);
    return new Response("{}", { status: 404 });
  }));
  return asked;
}

describe("Google feed and the Leap mark", () => {
  it("CRITICAL: with the key, every photo link gets its code from the API (each photo asked for once)", async () => {
    const asked = api((b) => new Response(JSON.stringify({ links: b.urls.map((u) => `${u}?g=CODE`) })));
    const xml = await buildFeed("en", "k123");
    const call = asked.find((a) => a.url.includes("/photo-mark/feed-links"));
    expect(call?.body?.key).toBe("k123");
    expect(call?.body?.urls).toHaveLength(2);
    expect(xml).toMatch(/<g:image_link>[^<]*\/uploads\/a\.webp\?g=CODE<\/g:image_link>/);
    expect(xml).toMatch(/<g:additional_image_link>[^<]*\/uploads\/b\.webp\?g=CODE<\/g:additional_image_link>/);
  });
  it("CRITICAL: no key: the feed as before, the API is not asked", async () => {
    const asked = api(() => new Response("{}", { status: 500 }));
    const xml = await buildFeed("en");
    expect(asked.some((a) => a.url.includes("/photo-mark"))).toBe(false);
    expect(xml).toMatch(/<g:image_link>[^<]*\/uploads\/a\.webp<\/g:image_link>/);
  });
  it("CRITICAL: a wrong key: the feed address answers 'not found', and is not kept by caches", async () => {
    api(() => new Response(JSON.stringify({ error: "Wrong key." }), { status: 403 }));
    await expect(buildFeed("en", "bad")).rejects.toBeInstanceOf(FeedKeyError);
    const res = await GET(new Request("https://shop.example.com/feeds/google.xml?key=bad"));
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
  it("with the key, the feed itself is not kept by caches (it holds the clean links)", async () => {
    api((b) => new Response(JSON.stringify({ links: b.urls.map((u) => `${u}?g=C`) })));
    const res = await GET(new Request("https://shop.example.com/feeds/google.xml?key=k1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});
