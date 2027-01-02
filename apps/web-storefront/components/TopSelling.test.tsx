// patch-top-selling-web (patch-top-selling-layout): best sellers, top brands and top models on the website
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within, cleanup, fireEvent } from "@testing-library/react";
import type { ProductSummary } from "@/lib/api";

vi.mock("@/components/Price", () => ({ Price: ({ usd }: { usd: number }) => <span>${usd}</span> }));
vi.mock("@/lib/api", async () => ({ resolveImageUrl: (u: string) => `http://api${u}` }));
import { TopPartsRow, TopBrandsGrid, TopModelsGrid, BestSellerBadge, bestTitle, scopeName } from "./TopSelling";
import { LangProvider } from "./LangProvider";
import type { TopPart } from "@/lib/topSelling";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const part = (i: number, over: Partial<TopPart> = {}): TopPart => ({ id: `p${i}`, name: `Part ${i}`, description: null, category: "c", part: "Bumper Bracket", position: null, images: [], price: 10 + i, stockQuantity: 5, oemNumber: `OE${i}`, topRank: i, topSold: null, ...over } as unknown as TopPart);
const head = { on: true as const, country: "SA", countryName: "Saudi Arabia", scope: "SA", scopeName: "Saudi Arabia", mode: "best" as const, period: "30" };

describe("website: top selling", () => {
  it("CRITICAL: a row of ranked parts: 1, 2, 3 in their colours, the number sold only when the shop sends it", () => {
    render(<LangProvider lang="en"><TopPartsRow id="top-parts" title="Best sellers in Saudi Arabia" parts={[part(1, { topSold: 320 }), part(2), part(3), part(4)]} lang="en" /></LangProvider>);
    const row = screen.getByTestId("top-parts");
    expect(within(row).getByRole("heading", { name: "Best sellers in Saudi Arabia" })).toBeTruthy();
    const ranks = within(row).getAllByTestId("top-rank");
    expect(ranks.map((r) => r.textContent)).toEqual(["1", "2", "3", "4"]);
    expect(ranks[0].className).toContain("bg-[#F9B317]");
    expect(ranks[3].className).toContain("bg-white");
    expect(within(row).getAllByTestId("top-sold").map((x) => x.textContent)).toEqual(["320 sold"]);
    expect(within(row).getAllByRole("link").some((a) => a.getAttribute("href")?.endsWith("/products/p1"))).toBe(true);
  });
  it("an empty list draws nothing; \"also bought\" has no ranks", () => {
    const { container } = render(<LangProvider lang="en"><TopPartsRow id="x" title="t" parts={[]} lang="en" /></LangProvider>);
    expect(container.textContent).toBe("");
    render(<LangProvider lang="en"><TopPartsRow id="also" title="T5 owners also bought" parts={[part(1, { topSold: 99 })]} lang="en" ranked={false} /></LangProvider>);
    expect(screen.queryByTestId("top-rank")).toBeNull();
    expect(screen.queryByTestId("top-sold")).toBeNull();
  });
  it("titles: the buyer's country, or all countries; best sellers or popular now; Arabic", () => {
    expect(bestTitle("en", head)).toBe("Best sellers in Saudi Arabia");
    expect(bestTitle("en", { ...head, mode: "popular" })).toBe("Popular now in Saudi Arabia");
    expect(bestTitle("en", { ...head, scope: "ALL", scopeName: null })).toBe("Best sellers");
    expect(bestTitle("ar", head)).toContain("الأكثر مبيعًا في");
    expect(scopeName("en", { scope: "JO", scopeName: "Jordan" })).toBe("Jordan");
  });
  it("top 10 brands: round logos that link to the brand, with \"Up 2\" (no parts sold); ten at most", () => {
    render(<LangProvider lang="en"><TopBrandsGrid lang="en" brands={[{ rank: 1, id: "b1", name: "BYD", nameEn: "BYD", photoUrl: null, sold: 1200, up: 2 }, { rank: 2, id: "b 2", name: "Dongfeng", nameEn: "Dongfeng", photoUrl: "/uploads/df.png", sold: null, up: 0 }]} /></LangProvider>);
    const cards = screen.getAllByTestId("top-brand");
    expect(cards[0].getAttribute("href")).toContain("/search?brandId=b1");
    expect(cards[1].getAttribute("href")).toContain("brandId=b%202");
    expect(cards[0].textContent).toContain("Up 2");
    expect(cards[0].textContent).not.toContain("sold");
    expect(cards[0].querySelector(".rounded-full")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Top 10 brands" })).toBeTruthy();
    cleanup();
    const many = Array.from({ length: 12 }, (_, i) => ({ rank: i + 1, id: `b${i}`, name: `B${i}`, nameEn: `B${i}`, photoUrl: null, sold: null, up: 0 }));
    render(<LangProvider lang="en"><TopBrandsGrid lang="en" brands={many} /></LangProvider>);
    expect(screen.getAllByTestId("top-brand")).toHaveLength(10);
  });
  it("top models link to the brand and model, with the car's photo", () => {
    render(<LangProvider lang="en"><TopModelsGrid lang="en" models={[{ rank: 1, id: "m1", name: "Forthing T5 EVO", nameEn: "Forthing T5 EVO", brandId: "b1", brandName: "DONGFENG", photoUrl: "/uploads/t5.jpg", sold: 60 }]} /></LangProvider>);
    const card = screen.getByTestId("top-model");
    expect(card.getAttribute("href")).toContain("/search?brandId=b1&modelId=m1");
    expect(card.textContent).toContain("DONGFENG");
    expect(card.textContent).not.toContain("sold");
    expect(screen.getByRole("heading", { name: "Top 10 models" })).toBeTruthy();
    expect(card.querySelector("img")?.getAttribute("src")).toContain("t5.jpg");
  });
  it("CRITICAL: one row per list: it slides on a phone and a tablet, a computer shows 6 parts, 10 brands, 5 models with no scrolling by hand; no line under the titles", () => {
    render(<LangProvider lang="en"><TopPartsRow id="top-parts" title="Best sellers" parts={[part(1), part(2)]} lang="en" /></LangProvider>);
    const ul = screen.getByTestId("top-parts").querySelector("ul")!;
    for (const c of ["flex", "overflow-x-auto", "snap-x", "xl:overflow-hidden", "xl:[&>li]:w-[calc((100%_-_60px)/6)]"]) expect(ul.className).toContain(c);
    expect(screen.getByRole("heading", { name: "Best sellers" }).nextElementSibling?.tagName).toBe("DIV");      // the row right under the title, no line between
    cleanup();
    render(<LangProvider lang="en"><TopBrandsGrid lang="en" brands={[{ rank: 1, id: "b1", name: "BYD", nameEn: "BYD", photoUrl: null, sold: null, up: 0 }]} /></LangProvider>);
    expect(screen.getByTestId("top-brands").querySelector("ul")!.className).toContain("xl:[&>li]:w-[calc((100%_-_144px)/10)]");
    cleanup();
    render(<LangProvider lang="en"><TopModelsGrid lang="en" models={[{ rank: 1, id: "m1", name: "T5", nameEn: "T5", brandId: "b1", brandName: "DF", photoUrl: null, sold: null }]} /></LangProvider>);
    const mul = screen.getByTestId("top-models").querySelector("ul")!;
    expect(mul.className).toContain("overflow-x-auto");
    expect(mul.className).toContain("xl:[&>li]:w-[calc((100%_-_48px)/5)]");
    expect(mul.className).toContain("max-md:[&>li]:w-[calc((100%_-_16px)/3.2)]");
  });
  it("the computer arrows: Next at the end; once moved, Back at the start; each moves a whole row", () => {
    render(<LangProvider lang="en"><TopPartsRow id="top-parts" title="Best sellers" parts={[part(1), part(2), part(3)]} lang="en" /></LangProvider>);
    const ul = screen.getByTestId("top-parts").querySelector("ul")!;
    Object.defineProperty(ul, "clientWidth", { value: 600, configurable: true });
    Object.defineProperty(ul, "scrollWidth", { value: 1800, configurable: true });
    const scrollBy = vi.fn();
    (ul as unknown as { scrollBy: typeof scrollBy }).scrollBy = scrollBy;
    fireEvent.scroll(ul);
    expect(screen.queryByTestId("top-row-back")).toBeNull();
    fireEvent.click(screen.getByTestId("top-row-next"));
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 600 }));
    ul.scrollLeft = 600; fireEvent.scroll(ul);
    expect(screen.getByTestId("top-row-back").getAttribute("aria-label")).toBe("Back");
    ul.scrollLeft = 1200; fireEvent.scroll(ul);
    expect(screen.queryByTestId("top-row-next")).toBeNull();
  });
  it("the product badge: best seller or popular, with the country", () => {
    const { rerender } = render(<BestSellerBadge lang="en" head={head} badge={{ rank: 1, part: "Bumper Bracket", best: true }} />);
    expect(screen.getByTestId("best-seller-badge").textContent).toBe("Best seller · #1 in Bumper Bracket in Saudi Arabia");
    rerender(<BestSellerBadge lang="en" head={{ scope: "ALL", scopeName: null }} badge={{ rank: 3, part: "Headlight", best: false }} />);
    expect(screen.getByTestId("best-seller-badge").textContent).toBe("Popular · #3 in Headlight");
  });
});

describe("website: top selling calls", () => {
  it("CRITICAL: a list that is switched off, an older shop or no answer gives nothing (the page is as before)", async () => {
    const { fetchTopHome, fetchTopForCar } = await import("@/lib/topSelling");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ on: false }) })));
    expect(await fetchTopHome("en")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
    expect(await fetchTopForCar("m1")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect(await fetchTopHome()).toBeNull();
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ on: true, parts: [] }) }));
    vi.stubGlobal("fetch", f);
    expect(await fetchTopForCar("m 1", "ar")).toEqual({ on: true, parts: [] });
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain("/top-selling/car?modelId=m%201&lang=ar");
  });
});
