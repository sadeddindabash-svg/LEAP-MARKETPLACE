// patch-pin-card: the Verification page shows the pin and map buttons, no outside map window (OpenStreetMap's needs WebGL now)
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
vi.mock("./auth", async (orig) => ({ ...(await orig()), getStoredToken: () => "tok", fetchMyVerification: vi.fn(async () => ({})) }));
import VerificationPage from "./VerificationPage";
import { LangContext } from "./langContext";

describe("the location box", () => {
  it("CRITICAL: a pasted link shows a map drawn in the page (no iframe, no link to another page)", async () => {
    const { container } = render(<LangContext.Provider value={{ lang: "en", t: {} }}><VerificationPage /></LangContext.Provider>);
    expect(await screen.findByTestId("map-empty")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Or paste a map link (Amap, Baidu, Google)"), { target: { value: "https://www.google.com/maps/@23.129110,113.264385,17z" } });
    expect((await screen.findByTestId("pin-coords")).textContent).toBe("23.129110, 113.264385");
    const map = screen.getByTestId("tile-map");      // patch-tile-map: the map is drawn in the page from map pictures (Amap in China)
    expect(map.dataset.source).toBe("amap");
    const tiles = screen.getAllByTestId("map-tile").map((t) => t.getAttribute("src"));
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.every((u) => u.includes("is.autonavi.com/appmaptile") && u.includes("z=16"))).toBe(true);
    fireEvent.click(screen.getByTestId("map-zoom-in"));
    expect(screen.getAllByTestId("map-tile")[0].getAttribute("src")).toContain("z=17");
    expect(screen.queryAllByTestId("pin-open")).toHaveLength(0);
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.innerHTML).not.toMatch(/openstreetmap/);
  });
});

// patch-tile-map: the map maths
import { inChina, toGcj, worldPixel, tileUrl } from "./components/TileMap";
describe("the small map", () => {
  it("China uses Amap (shifted), elsewhere OpenStreetMap", () => {
    expect(inChina(23.13, 113.26)).toBe(true);
    expect(inChina(24.8, 46.8)).toBe(false);      // Riyadh
    expect(inChina(22.3, 114.17)).toBe(false);      // Hong Kong
    const [a, b] = toGcj(23.12911, 113.264385);
    expect(Math.abs(a - 23.12911)).toBeGreaterThan(0.001); expect(Math.abs(b - 113.264385)).toBeGreaterThan(0.001);
    expect(tileUrl(false, 1, 2, 3)).toBe("https://tile.openstreetmap.org/3/1/2.png");
  });
  it("world pixels", () => {
    const [x, y] = worldPixel(0, 0, 1);
    expect(x).toBeCloseTo(256); expect(y).toBeCloseTo(256);
  });
});
