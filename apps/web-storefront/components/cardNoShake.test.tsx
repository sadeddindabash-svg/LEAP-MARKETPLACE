import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { LangProvider } from "@/components/LangProvider";
import type { ProductSummary } from "@/lib/api";
vi.mock("next/image", () => ({ default: (p: { src: string; alt: string }) => <img src={p.src} alt={p.alt} /> }));
import ProductCard from "./ProductCard";

// patch-card-no-shake: the list item (what the pointer is over) never moves; only the card inside lifts on hover
const p = { id: "p1", name: "Brake disc", price: 35, currencyCode: "USD", stockQuantity: 3, images: [], supplierId: "s1" } as unknown as ProductSummary;
describe("the product card does not shake at its lower edge", () => {
  it("the li has no lift; the card inside lifts when the li is pointed at", () => {
    const { container } = render(<LangProvider lang="en"><ul><ProductCard product={p} lang="en" /></ul></LangProvider>);
    const li = container.querySelector("li")!;
    expect(li.className).not.toMatch(/translate/);
    expect(li.className).toContain("group");
    const card = li.firstElementChild as HTMLElement;
    expect(card.className).toContain("group-hover:-translate-y-[3px]");
    expect(card.className).toContain("rounded-[14px]");
  });
});
