import { describe, it, expect, vi, afterEach } from "vitest";
// patch-sell-rules: the product page asks why there is no product: not delivered to the buyer's country (else: not found)
afterEach(() => { vi.unstubAllGlobals(); });
describe("fetchNotDelivered", () => {
  it("a 404 with not_sold_here gives the name, the country and where it is sold; any other answer gives null", async () => {
    const { fetchNotDelivered } = await import("./api");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "x", code: "not_sold_here", name: "Fog Lamp", nameAr: null, country: "JO", countryName: "Jordan", soldTo: [{ isoCode: "SA", name: "Saudi Arabia" }] }), { status: 404 })));
    expect(await fetchNotDelivered("p9")).toEqual({ name: "Fog Lamp", nameAr: null, country: "JO", countryName: "Jordan", soldTo: [{ isoCode: "SA", name: "Saudi Arabia" }] });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Product not found" }), { status: 404 })));
    expect(await fetchNotDelivered("p9")).toBe(null);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    expect(await fetchNotDelivered("p9")).toBe(null);
  });
});
