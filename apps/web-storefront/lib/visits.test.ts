// patch-visitors: the store's own visit counting (lib/visits.ts) sends nothing before the visitor answers the notice, nothing after "No, thanks".
import { describe, it, expect, beforeEach, vi } from "vitest";
import { sourceOf, pathForVisit, productIdOfPath } from "./visits";

describe("where a visit came from", () => {
  const at = (u: string, ref = "") => sourceOf(new URL(u), ref, "leapautoparts.com");
  it("a shared link, an email, an ad, a search engine, another site or direct", () => {
    expect(at("https://leapautoparts.com/products/p1?s=sheet")).toBe("share");
    expect(at("https://leapautoparts.com/?utm_source=newsletter&utm_medium=email")).toBe("email");
    expect(at("https://leapautoparts.com/?gclid=abc")).toBe("ads");
    expect(at("https://leapautoparts.com/", "https://www.google.com.sa/")).toBe("google");
    expect(at("https://leapautoparts.com/", "https://t.me/somechannel")).toBe("telegram");
    expect(at("https://leapautoparts.com/", "https://example.org/page")).toBe("other");
    expect(at("https://leapautoparts.com/", "https://leapautoparts.com/cart")).toBe("direct");
    expect(at("https://leapautoparts.com/")).toBe("direct");
  });
});

describe("what address is kept", () => {
  it("only the path and the search words, never a token or a code", () => {
    expect(pathForVisit(new URL("https://x.com/search?q=brake%20pads&page=2"))).toBe("/search?q=brake%20pads");
    expect(pathForVisit(new URL("https://x.com/reset-password?token=SECRET"))).toBe("/reset-password");
  });
  it("the product id of a product page, with or without /ar", () => {
    expect(productIdOfPath("/products/abc-1/front-brake-pads")).toBe("abc-1");
    expect(productIdOfPath("/ar/products/abc-1")).toBe("abc-1");
    expect(productIdOfPath("/cart")).toBeNull();
  });
});

describe("consent", () => {
  beforeEach(() => { vi.resetModules(); localStorage.clear(); sessionStorage.clear(); vi.useFakeTimers(); });
  it("waits for the answer, sends after Accept, and never after No, thanks", async () => {
    const sent: { url: string; body: { events: { kind: string }[]; visitorId: string; platform: string } }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { sent.push({ url, body: JSON.parse(String(init.body)) }); return new Response(null, { status: 204 }); }));
    const v = await import("./visits");
    v.countVisit({ kind: "page", path: "/" });
    await vi.advanceTimersByTimeAsync(3000);
    expect(sent).toHaveLength(0);                       // no answer yet: nothing sent
    localStorage.setItem("leap_cookie_choice", "granted");
    v.visitChoiceMade("granted");
    await vi.advanceTimersByTimeAsync(10);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toMatch(/\/visitors\/track$/);
    expect(sent[0].body.events.map((e) => e.kind)).toEqual(["page"]);
    expect(sent[0].body.platform).toBe("web");
    expect(sent[0].body.visitorId).toMatch(/^[a-z0-9]{16}$/);
    localStorage.setItem("leap_cookie_choice", "denied");
    v.countVisit({ kind: "cart", productId: "p1" });
    await vi.advanceTimersByTimeAsync(3000);
    expect(sent).toHaveLength(1);                       // said no: nothing more
    vi.unstubAllGlobals();
  });
});
