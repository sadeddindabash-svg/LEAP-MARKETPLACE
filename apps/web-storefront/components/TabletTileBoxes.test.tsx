/* patch-tablet-home: the tablet's brands and sections boxes */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TabletTileBoxes from "./TabletTileBoxes";

vi.mock("@/components/LocLink", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));
vi.mock("@/components/SafeImage", () => ({ default: () => <img alt="" /> }));

const items = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ id: `${k}${i}`, href: `/search?q=${k}${i}`, name: `${k} ${i}`, photo: null }));

describe("TabletTileBoxes", () => {
  it("is drawn on a tablet only, two boxes side by side, 4 icons to a row: seven and a More that opens the rest", () => {
    render(<TabletTileBoxes brands={items(12, "B")} sections={items(5, "S")} brandsTitle="Shop by brand" sectionsTitle="Shop by section" moreLabel="More" fewerLabel="Show fewer" />);
    const section = screen.getByTestId("tablet-tile-boxes");
    expect(section.className).toContain("hidden"); expect(section.className).toContain("md:max-lg:grid"); expect(section.className).toContain("grid-cols-2");
    const brands = screen.getByTestId("tablet-brands");
    expect(brands.querySelector("ul")!.className).toContain("grid-cols-4");
    expect(within(brands).getAllByRole("link")).toHaveLength(7);
    fireEvent.click(within(brands).getByRole("button", { name: /More/ }));
    expect(within(brands).getAllByRole("link")).toHaveLength(12);
    expect(within(brands).getByRole("button", { name: /Show fewer/ })).toBeInTheDocument();
    const sections = screen.getByTestId("tablet-sections");
    expect(within(sections).getAllByRole("link")).toHaveLength(5);
    expect(within(sections).queryByRole("button", { name: /More/ })).toBeNull();      // patch-tablet-line: the title is a button now
  });
  it("shows one row; the rest opens with the mouse on the box or a tap on its title (patch-tablet-line)", () => {
    render(<TabletTileBoxes brands={items(12, "B")} sections={[]} brandsTitle="Shop by brand" sectionsTitle="Shop by section" moreLabel="More" fewerLabel="Show fewer" />);
    const brands = screen.getByTestId("tablet-brands");
    const ul = brands.querySelector("ul")!;
    expect(ul.className).toContain("max-h-[72px]"); expect(ul.className).toContain("group-hover:max-h-[1000px]");
    fireEvent.click(within(brands).getByRole("button", { name: /Shop by brand/ }));
    expect(ul.className).not.toContain("max-h-[72px]"); expect(brands.dataset.open).toBe("true");
  });
});
