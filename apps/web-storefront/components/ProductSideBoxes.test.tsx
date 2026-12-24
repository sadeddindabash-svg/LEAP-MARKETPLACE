import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LangProvider } from "@/components/LangProvider";

// patch-product-side-boxes: the navy boxes in the side spaces of a product page (wide screens only)
const m = vi.hoisted(() => ({ add: vi.fn(async () => {}), vehicle: null as unknown }));
vi.mock("next/image", () => ({ default: (p: { src: string; alt: string }) => <img src={p.src} alt={p.alt} /> }));
vi.mock("@/components/GarageProvider", () => ({ useGarage: () => ({ defaultVehicle: m.vehicle }) }));
vi.mock("@/components/CartProvider", () => ({ useOptionalCart: () => ({ addItem: m.add, cart: { items: [{ productId: "inbasket" }] } }) }));
import ProductSideBoxes from "./ProductSideBoxes";

const prod = (id: string, name: string) => ({ id, name: `${name} NETA U`, fitTitle: { name }, price: 50, images: [], currencyCode: "USD" });
let wide = true;
beforeEach(() => {
  localStorage.clear(); m.add.mockClear(); m.vehicle = { generationId: "gen_neta_u", year: 2023 }; wide = true;
  window.matchMedia = ((q: string) => ({ matches: wide, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  global.fetch = vi.fn(async (url: string) => {
    if (url.includes("/by-ids")) return new Response(JSON.stringify([prod("r1", "Headlight, Left"), prod("r2", "Back bar")]));
    return new Response(JSON.stringify({ car: "NETA U", generationId: "gen_neta_u", mine: true, items: [prod("o1", "Fog cover, Right"), prod("o2", "Fog lamp")] }));
  }) as unknown as typeof fetch;
});
const show = (lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}><ProductSideBoxes productId="p0" /></LangProvider>);

describe("product side boxes", () => {
  it("CRITICAL: a wide screen: Recently viewed on one side, Other parts for your car on the other; + adds to the basket", async () => {
    localStorage.setItem("leap_recent_v1", JSON.stringify(["r1", "r2"]));
    show();
    expect(await screen.findByTestId("rail-recent")).toHaveTextContent("Recently viewed");
    expect(screen.getByTestId("rail-recent")).toHaveTextContent("Headlight, Left");
    expect(screen.getByTestId("rail-recent")).not.toHaveTextContent("NETA U");      // the short name
    const right = await screen.findByTestId("rail-for-car");
    expect(right).toHaveTextContent("Other parts for your NETA U");
    expect(right.querySelector('a[href="/search?generationId=gen_neta_u"]')).toBeTruthy();
    const forCar = (global.fetch as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]).find((u) => u.includes("/for-car"))!;
    expect(forCar).toContain("myGenerationId=gen_neta_u"); expect(forCar).toContain("myYear=2023"); expect(forCar).toContain("exclude=inbasket");
    fireEvent.click(screen.getByRole("button", { name: "Add to cart: Fog cover, Right" }));
    await waitFor(() => expect(m.add).toHaveBeenCalledWith("o1", 1));
    expect(JSON.parse(localStorage.getItem("leap_recent_v1")!)[0]).toBe("p0");      // this page is remembered, first
  });
  it("from 1280 px wide, one column of tiles (patch-side-boxes-1280)", async () => {
    const asked: string[] = [];
    window.matchMedia = ((q: string) => { asked.push(q); return { matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} }; }) as unknown as typeof window.matchMedia;
    show();
    const right = await screen.findByTestId("rail-for-car");
    expect(asked).toContain("(min-width: 1280px)");
    expect(right.querySelector("ul")!.className).toContain("grid-cols-1");
    expect(screen.getByTestId("rail-right").className).toContain("w-[150px]");
  });
  it("CRITICAL: a smaller screen: nothing is drawn and nothing is asked for (the page is still remembered)", async () => {
    wide = false;
    const { container } = show();
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe("");
    expect(global.fetch).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("leap_recent_v1")!)).toEqual(["p0"]);
  });
  it("nothing viewed before: no Recently viewed box; Clear empties it", async () => {
    show();
    await screen.findByTestId("rail-for-car");
    expect(screen.queryByTestId("rail-recent")).not.toBeInTheDocument();
  });
  it("Clear empties the list; not the buyer's car: 'Other parts for NETA U'; Arabic", async () => {
    localStorage.setItem("leap_recent_v1", JSON.stringify(["r1"]));
    global.fetch = vi.fn(async (url: string) => url.includes("/by-ids") ? new Response(JSON.stringify([prod("r1", "Headlight")])) : new Response(JSON.stringify({ car: "GAC GS3", generationId: "g", mine: false, items: [prod("o1", "x")] }))) as unknown as typeof fetch;
    show("ar");
    expect(await screen.findByTestId("rail-for-car")).toHaveTextContent("قطع أخرى لـ GAC GS3");
    fireEvent.click(screen.getByRole("button", { name: "مسح" }));
    expect(screen.queryByTestId("rail-recent")).not.toBeInTheDocument();
    expect(localStorage.getItem("leap_recent_v1")).toBe(null);
  });
});
