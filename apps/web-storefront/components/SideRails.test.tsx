/* patch-side-rails: the two columns beside the home page and their header buttons */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SideRails from "./SideRails";
import SideRailButtons from "./SideRailButtons";

vi.mock("@/components/LocLink", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));
vi.mock("@/components/SafeImage", () => ({ default: () => <img alt="" /> }));

const items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));
const show = (b = 10, c = 6) => render(<><SideRailButtons brandsLabel="Car brands" sectionsLabel="Part sections" /><SideRails brands={items(b, "B")} sections={items(c, "S")} brandsTitle="Car brands" sectionsTitle="Part sections" moreBrands="More brands" moreSections="More sections" /></>);
const scrollTo = (y: number) => act(() => { Object.defineProperty(window, "scrollY", { value: y, configurable: true }); window.dispatchEvent(new Event("scroll")); });

describe("SideRails", () => {
  it("shows 8 icons in a column with no names under them, and a ⋯ that opens the whole list", () => {
    scrollTo(0); show();
    const col = screen.getByTestId("side-rail-brands");
    expect(col.querySelectorAll("li a")).toHaveLength(8);
    expect(col.className).toContain("min-[1440px]:block");
    fireEvent.click(screen.getByRole("button", { name: "More brands" }));
    expect(col.querySelectorAll("a")).toHaveLength(8 + 10);
    // 6 sections: no ⋯
    expect(screen.queryByRole("button", { name: "More sections" })).toBeNull();
  });
  it("hides both columns after scrolling down; a header button brings its column back while the mouse is on it, a click keeps it", () => {
    vi.useFakeTimers(); scrollTo(0); show();
    scrollTo(400);
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("false");
    expect(screen.getByTestId("side-rail-sections").dataset.shown).toBe("false");
    fireEvent.mouseEnter(screen.getByTestId("side-rail-btn-brands"));
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("true");
    fireEvent.mouseLeave(screen.getByTestId("side-rail-btn-brands")); act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("false");
    fireEvent.click(screen.getByTestId("side-rail-btn-sections"));
    expect(screen.getByTestId("side-rail-sections").dataset.shown).toBe("true");
    scrollTo(0);
    expect(screen.getByTestId("side-rail-brands").dataset.shown).toBe("true");
    vi.useRealTimers();
  });
  it("the header buttons are drawn only while the columns are on the page", () => {
    render(<SideRailButtons brandsLabel="Car brands" sectionsLabel="Part sections" />);
    expect(screen.queryByTestId("side-rail-btn-brands")).toBeNull();
  });
});
