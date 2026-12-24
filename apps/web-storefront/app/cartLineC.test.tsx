import { describe, it, expect } from "vitest";
import { lineCarText } from "@/lib/cartLine";

// patch-cart-line-c: the car line under a basket line's name, and the short fit line
describe("basket line C", () => {
  it("the years as one range; All cars; more cars", () => {
    expect(lineCarText({ name: "Headlights", brand: "GAC", model: "GS3 Emzoom / Yingsu", yearFrom: 2023, yearTo: 2026 }, "All cars")).toBe("GAC GS3 Emzoom / Yingsu · 2023–2026");
    expect(lineCarText({ name: "x", brand: "BYD", model: "Seal", yearFrom: 2024, yearTo: 2024, moreCars: 2 }, "All cars")).toBe("BYD Seal · 2024 +2");
    expect(lineCarText({ name: "x", allCars: true }, "All cars")).toBe("All cars");
    expect(lineCarText(null, "All cars")).toBe("");
  });
});
