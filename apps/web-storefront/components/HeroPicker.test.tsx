// patch-picker-navy: the home page's "Find parts for your car" box: navy on a phone, "Choose your car" until a model is chosen, then "Show parts →"
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LangProvider } from "@/components/LangProvider";

const push = vi.fn();
vi.mock("@/components/useLocRouter", () => ({ useLocRouter: () => ({ push }) }));
vi.mock("@/components/ModelPicker", () => ({
  default: ({ onChange }: { onChange: (c: unknown) => void }) => <button type="button" onClick={() => onChange({ brandId: "b1", modelId: "m1" })}>pick</button>,
  modelSearchHref: (c: { brandId: string; modelId: string }) => `/search?brandId=${c.brandId}&modelId=${c.modelId}`,
}));
import HeroPicker from "./HeroPicker";

const show = (lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}><HeroPicker /></LangProvider>);
describe("the home page's car finder", () => {
  it("is navy on a phone and white on a computer, with a gold car icon by the title on a phone", () => {
    show(); const box = screen.getByTestId("hero-picker");
    for (const c of ["bg-white", "max-md:from-[#0B3146]", "max-md:to-[#07202F]", "max-md:[&_label]:sr-only", "max-md:[&_select:focus]:border-signal"]) expect(box.className.split(" "), c).toContain(c);
    expect(box.querySelector("h2 svg")!.getAttribute("class")).toContain("md:hidden");
  });
  it("says Choose your car (dashed, on a phone) until a model is chosen, then Show parts → and opens the search", () => {
    show(); const button = screen.getAllByRole("button").find((b) => b.getAttribute("type") === "submit")!;
    expect(button).toBeDisabled(); expect(button.textContent).toContain("Choose your car"); expect(button.className).toContain("max-md:disabled:border-dashed");
    fireEvent.click(screen.getByText("pick")); expect(button).not.toBeDisabled(); expect(button.textContent).toContain("Show parts →"); expect(button.textContent).not.toContain("Choose your car");
    fireEvent.submit(button.closest("form")!); expect(push).toHaveBeenCalledWith("/search?brandId=b1&modelId=m1");
  });
  it("in Arabic: اختر سيارتك, then the arrow turns to point left", () => {
    show("ar"); const button = screen.getAllByRole("button").find((b) => b.getAttribute("type") === "submit")!; expect(button.textContent).toContain("اختر سيارتك");
    fireEvent.click(screen.getByText("pick")); expect(button.querySelector("span.rtl\\:rotate-180")).not.toBeNull();
  });
});
