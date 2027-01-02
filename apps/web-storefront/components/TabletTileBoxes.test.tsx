/* patch-tablet-home + patch-more-panel (patch-top-selling-layout): the tablet's brands and sections boxes */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TabletTileBoxes from "./TabletTileBoxes";

vi.mock("@/components/LocLink", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));
vi.mock("@/components/SafeImage", () => ({ default: () => <img alt="" /> }));

const items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));
const show = (b = 12, s = 4) => render(<TabletTileBoxes brands={items(b, "B")} sections={items(s, "S")} brandsTitle="Car brands" sectionsTitle="Part sections" moreLabel="More" fewerLabel="Close" />);

describe("TabletTileBoxes", () => {
  it("is drawn on a tablet only: two boxes side by side, each one row of 4 icons and More, with no title and no arrow", () => {
    show();
    const section = screen.getByTestId("tablet-tile-boxes");
    expect(section.className).toContain("hidden"); expect(section.className).toContain("md:max-lg:grid"); expect(section.className).toContain("grid-cols-2");
    const brands = screen.getByTestId("tablet-brands");
    expect(brands.querySelector("ul")!.className).toContain("grid-cols-5");
    expect(within(brands).getAllByRole("link")).toHaveLength(4);
    expect(brands.querySelector("h2, svg")).toBeNull();
    // 4 sections: no More
    expect(within(screen.getByTestId("tablet-sections")).queryByRole("button")).toBeNull();
  });
  it("More opens the floating panel with every item, 4 rows tall (it scrolls), and ✕ closes it", () => {
    show();
    fireEvent.click(within(screen.getByTestId("tablet-brands")).getByRole("button", { name: /More/ }));
    const panel = screen.getByRole("dialog", { name: "Car brands" });
    expect(within(panel).getAllByRole("link")).toHaveLength(12);
    const grid = screen.getByTestId("more-panel-grid");
    for (const c of ["grid-cols-5", "auto-rows-[72px]", "gap-y-3", "max-h-[324px]", "overflow-y-auto"]) expect(grid.className).toContain(c);
    fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("Escape closes the panel", () => {
    show();
    fireEvent.click(within(screen.getByTestId("tablet-brands")).getByRole("button", { name: /More/ }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("patch-top-selling-layout: held sideways, More adds one row each time, then Less goes back to one row; upright keeps the panel", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("1024"), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    try {
      show(12, 4);
      const box = screen.getByTestId("tablet-brands");
      expect(within(box).getAllByRole("link")).toHaveLength(4);
      fireEvent.click(screen.getByTestId("tablet-brands-more"));
      expect(within(box).getAllByRole("link")).toHaveLength(9);      // 2 rows of 5: 9 brands and More
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(screen.getByTestId("tablet-brands-more"));
      expect(within(box).getAllByRole("link")).toHaveLength(12);     // all 12: More becomes Less
      fireEvent.click(screen.getByTestId("tablet-brands-less"));
      expect(within(box).getAllByRole("link")).toHaveLength(4);
    } finally { vi.unstubAllGlobals(); }
  });
});
