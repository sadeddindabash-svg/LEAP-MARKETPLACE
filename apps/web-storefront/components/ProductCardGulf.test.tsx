// patch-gulf-route: a Saudi supplier's product shown to a buyer in a Gulf country says where it ships from
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ProductSummary } from "@/lib/api";

vi.mock("@/components/Price", () => ({ Price: ({ usd }: { usd: number }) => <span>${usd}</span> }));
vi.mock("@/lib/api", async () => ({ resolveImageUrl: (u: string) => `http://api${u}` }));
import ProductCard from "./ProductCard";
import { LangProvider } from "./LangProvider";

const product = (over: Partial<ProductSummary> = {}): ProductSummary => ({ id: "p1", name: "Front brake pads", images: ["/uploads/b.jpg"], price: 76.5, stockQuantity: 5, oemNumber: "X1", estimatedDeliveryDays: 5, ...over } as ProductSummary);
const show = (p: ProductSummary, lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}><ul><ProductCard product={p} lang={lang} /></ul></LangProvider>);

describe("the product card: Saudi → Gulf", () => {
  it("shows 'From Saudi Arabia ·' before the delivery time", () => {
    show(product({ exportSale: true }));
    expect(screen.getByTestId("gulf-tag").textContent).toBe("From Saudi Arabia · ");
    expect(screen.queryByTestId("local-tag")).toBeNull();
  });
  it("in Arabic", () => {
    show(product({ exportSale: true }), "ar");
    expect(screen.getByTestId("gulf-tag").textContent).toBe("من السعودية · ");
  });
  it("no tag for other products", () => {
    show(product());
    expect(screen.queryByTestId("gulf-tag")).toBeNull();
  });
});
