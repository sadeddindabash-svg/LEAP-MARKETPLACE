import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// patch-stats-ribbon: one of the four totals at the top of the home page: one part of the navy ribbon.
vi.mock("@/lib/api", () => ({ resolveImageUrl: (u: string) => `https://api.example.com${u}` }));
import StatTile from "./StatTile";

const PATHS = ["M21 8 12 3 3 8v8l9 5 9-5V8Z", "m3 8 9 5 9-5M12 13v8"];
const show = (picture?: string | null) => render(<ul><StatTile n="1,284" label="Parts" paths={PATHS} picture={picture} /></ul>);
describe("a part of the navy ribbon", () => {
  it("has a small gold icon, the big GOLD number, the label and a gold line that draws in (mirrored in Arabic)", () => {
    show(); const tile = screen.getByTestId("stat-tile"); for (const c of ["h-[104px]", "overflow-hidden", "group", "first:before:hidden"]) expect(tile.className.split(" "), c).toContain(c); expect(tile.className.split(" ")).not.toContain("bg-white");
    expect(screen.getByText("1,284").className).toContain("text-[#F9B317]"); expect(screen.getByText("1,284").tagName).toBe("B"); expect(screen.getByText("Parts").className).toContain("text-[#C9D6E0]");
    expect(screen.getByTestId("stat-tile-mark").querySelectorAll("path")).toHaveLength(2);
    const line = screen.getByTestId("stat-tile-line"); expect(line.className).toContain("leapStatLine"); expect(line.className).toContain("rtl:origin-right"); expect(line.className).toContain("motion-reduce:[animation:none]");
  });
  it("without a picture: a huge faint gold icon at the end side", () => {
    show(); const icon = screen.getByTestId("stat-tile-icon"); expect(icon.getAttribute("aria-hidden")).toBe("true"); for (const c of ["absolute", "-end-2", "opacity-[0.14]", "text-[#F9B317]"]) expect(icon.getAttribute("class")!.split(" "), c).toContain(c);
  });
  it("with a picture: the picture is faint behind (comes up on hover), and the big icon is not drawn", () => {
    const { container } = show("/uploads/p.jpg"); const img = container.querySelector("img")!; expect(img.getAttribute("src")).toBe("https://api.example.com/uploads/p.jpg"); expect(img.getAttribute("alt")).toBe("");
    for (const c of ["object-cover", "inset-0", "opacity-[0.16]", "group-hover:opacity-[0.28]", "group-hover:scale-[1.06]"]) expect(img.className.split(" "), c).toContain(c);
    expect(screen.queryByTestId("stat-tile-icon")).not.toBeInTheDocument();
  });
  it("the text sits above the picture", () => { show("/uploads/p.jpg"); expect(screen.getByText("1,284").closest("span.relative")).not.toBeNull(); });
});
