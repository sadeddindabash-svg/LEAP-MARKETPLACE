// @vitest-environment node
// patch-live-catalog: the website's server puts the shop's catalog version in the address of product requests, so a change shows at once
import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.useRealTimers(); });
function stub(version: string | null) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(String(url));
    if (String(url).endsWith("/catalog-version")) return version === null ? { ok: false, status: 500, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ v: version }) };
    return { ok: true, status: 200, headers: new Headers({ "X-Total-Count": "0" }), json: async () => (String(url).includes("/catalog/products?") ? [] : { id: "p1" }) };
  }));
  return urls;
}

describe("live catalog", () => {
  it("adds the version to product lists and product pages, asking for it at most once a second", async () => {
    const urls = stub("42");
    const api = await import("./api");
    await api.fetchProductsPaginated({ sort: "newest", page: 1, limit: 8 });
    await api.fetchProductById("p1");
    const asked = urls.filter((u) => u.endsWith("/catalog-version"));
    expect(asked).toHaveLength(1);
    expect(urls.find((u) => u.includes("/catalog/products?"))).toMatch(/[?&]v=42(&|$)/);
    expect(urls.find((u) => /\/catalog\/products\/p1/.test(u))).toMatch(/[?&]v=42(&|$)/);
  });
  it("a new number is a new address", async () => {
    let v = "1"; const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { urls.push(String(url)); return String(url).endsWith("/catalog-version") ? { ok: true, json: async () => ({ v }) } : { ok: true, headers: new Headers(), json: async () => ({ id: "p1" }) }; }));
    vi.useFakeTimers({ toFake: ["Date"] });
    const api = await import("./api");
    await api.fetchProductById("p1");
    v = "2"; vi.setSystemTime(Date.now() + 1500);
    await api.fetchProductById("p1");
    const pages = urls.filter((u) => /\/catalog\/products\/p1/.test(u));
    expect(pages[0]).toMatch(/v=1/); expect(pages[1]).toMatch(/v=2/);
  });
  it("when the shop gives no version, nothing is added (the usual one-minute freshness)", async () => {
    const urls = stub(null);
    const api = await import("./api");
    await api.fetchProductById("p1");
    expect(urls.find((u) => /\/catalog\/products\/p1/.test(u))).not.toMatch(/v=/);
  });
});
