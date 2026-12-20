/* patch-side-rails: the two columns beside the home page (patch-sell-on-leap: brought back by the mouse in the side space, no header buttons) */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SideRails from "./SideRails";

vi.mock("@/components/LocLink", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));
vi.mock("@/components/SafeImage", () => ({ default: () => <img alt="" /> }));

const items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));
const show = (b = 10, c = 6) => render(<><SideRails brands={items(b, "B")} sections={items(c, "S")} brandsTitle="Car brands" sectionsTitle="Part sections" moreBrands="More brands" moreSections="More sections" /></>);
const scrollTo = (y: number) => act(() => { Object.defineProperty(window, "scrollY", { value: y, configurable: true }); window.dispatchEvent(new Event("scroll")); });

describe("SideRails", () => {
  it("shows 8 icons in a column with no names under them, and a ⋯ that opens the whole list", () => {
    scrollTo(0); show();
    const col = screen.getByTestId("side-rail-brands");
    expect(col.querySelectorAll("li a")).toHaveLength(8);
    expect(col.className).toContain("min-[1440px]:block");
    fireEvent.click(screen.getByRole("button", { name: "More brands" }));
    // patch-more-panel: a floating panel (drawn at the end of the page) with every brand
    expect(screen.getAllByRole("link", { hidden: false }).length).toBeGreaterThan(0);
    expect(screen.getByRole("dialog", { name: "Car brands" }).querySelectorAll("a")).toHaveLength(10);
    // 6 sections: no ⋯
    expect(screen.queryByRole("button", { name: "More sections" })).toBeNull();
  });
  it("hides both columns after scrolling down; the mouse in the side space brings that column back, and back at the top both are there (patch-sell-on-leap)", () => {
    vi.useFakeTimers(); scrollTo(0); show();
    expect(screen.getByTestId("side-rail-edge-brands").className).toContain("pointer-events-none");
    scrollTo(400);
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("false");
    expect(screen.getByTestId("side-rail-sections").dataset.shown).toBe("false");
    fireEvent.mouseEnter(screen.getByTestId("side-rail-edge-brands"));
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("true");
    expect(screen.getByTestId("side-rail-sections").dataset.shown).toBe("false");
    fireEvent.mouseLeave(screen.getByTestId("side-rail-edge-brands")); act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("false");
    scrollTo(0);
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("true");
    vi.useRealTimers();
  });
});
