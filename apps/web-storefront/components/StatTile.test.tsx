import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// patch-stats-ribbon: one of the four totals at the top of the home page: one part of the navy ribbon.
vi.mock("@/lib/api", () => ({ resolveImageUrl: (u: string) => `https://api.example.com${u}` }));
import StatTile from "./StatTile";

const PATHS = ["M21 8 12 3 3 8v8l9 5 9-5V8Z", "m3 8 9 5 9-5M12 13v8"];
const show = (picture?: string | null) => render(<ul><StatTile n="1,284" label="Parts" paths={PATHS} picture={picture} /></ul>);
describe("a part of the navy ribbon (patch-stats-clean: no icons, no gold line)", () => {
  it("has only the big GOLD number and the label", () => {
    show(); const tile = screen.getByTestId("stat-tile"); /* patch-shorter-bars */ for (const c of ["h-[78px]", "overflow-hidden", "group", "first:before:hidden"]) expect(tile.className.split(" "), c).toContain(c); expect(tile.className.split(" ")).not.toContain("bg-white");
    expect(screen.getByText("1,284").className).toContain("text-[#F9B317]"); expect(screen.getByText("1,284").tagName).toBe("B"); expect(screen.getByText("Parts").className).toContain("text-[#C9D6E0]");
    expect(tile.querySelector("svg")).toBeNull(); expect(screen.queryByTestId("stat-tile-line")).toBeNull(); expect(screen.queryByTestId("stat-tile-mark")).toBeNull();
  });
  it("with a picture: the picture is faint behind and comes up on hover", () => {
    const { container } = show("/uploads/p.jpg"); const img = container.querySelector("img")!; expect(img.getAttribute("src")).toBe("https://api.example.com/uploads/p.jpg"); expect(img.getAttribute("alt")).toBe("");
    for (const c of ["object-cover", "inset-0", "opacity-[0.16]", "group-hover:opacity-[0.28]", "group-hover:scale-[1.06]"]) expect(img.className.split(" "), c).toContain(c);
    expect(container.querySelector("svg")).toBeNull();
  });
  it("the text sits above the picture", () => { show("/uploads/p.jpg"); expect(screen.getByText("1,284").closest("span.relative")).not.toBeNull(); });
});
