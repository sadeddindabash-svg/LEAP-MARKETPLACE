// patch-fast-delivery: "⚡ Faster delivery" (design C): the product page strip, its price and Add to cart, the basket tag, the checkout line
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { LangProvider } from "@/components/LangProvider";
import { FastStockStrip, FastPriceBlock, CartFastTag, setFastOn } from "@/components/FastDelivery";
import { CheckoutSummaryA } from "@/components/SavingsSummary";

const offer = { extraUsd: 18, days: 5, range: null };
const page = (lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}>
  <FastStockStrip productId="p1" offer={offer} stockQuantity={4} estimatedDeliveryDays={14} lang={lang} />
  <FastPriceBlock productId="p1" offer={offer} price={126} lang={lang} />
</LangProvider>);

describe("faster delivery", () => {
  it("CRITICAL: the switch changes the strip's date and colour and adds the extra to the price", () => {
    act(() => setFastOn("p1", false));
    page();
    const strip = screen.getByTestId("fast-strip");
    expect(strip.dataset.on).toBe("false");
    expect(screen.getByTestId("fast-switch")).toHaveTextContent("⚡ Faster delivery");
    expect(screen.getByTestId("fast-switch")).toHaveTextContent("about 9 days sooner");
    expect(screen.getByTestId("fast-switch")).toHaveTextContent("+$18");
    const before = screen.getByTestId("fast-strip-date").textContent;
    expect(document.body.textContent).toContain("$126");
    fireEvent.click(screen.getByTestId("fast-switch"));
    expect(strip.dataset.on).toBe("true");
    expect(screen.getByTestId("fast-switch").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("fast-strip-date").textContent).not.toBe(before);
    expect(document.body.textContent).toContain("$144");
    expect(screen.getByTestId("fast-incl")).toHaveTextContent("incl. faster delivery");
    act(() => setFastOn("p1", false));
  });
  it("Arabic texts", () => {
    page("ar");
    expect(screen.getByTestId("fast-switch")).toHaveTextContent("توصيل أسرع");
  });
  it("the basket tag switches both ways", () => {
    const onSwitch = vi.fn();
    const { rerender } = render(<LangProvider lang="en"><CartFastTag offer={{ ...offer, standardDays: 14, on: false }} onSwitch={onSwitch} lang="en" /></LangProvider>);
    expect(screen.getByTestId("cart-fast-tag")).toHaveTextContent("Standard");
    fireEvent.click(screen.getByTestId("cart-fast-switch"));
    expect(onSwitch).toHaveBeenCalledWith(true);
    rerender(<LangProvider lang="en"><CartFastTag offer={{ ...offer, standardDays: 14, on: true }} onSwitch={onSwitch} lang="en" /></LangProvider>);
    expect(screen.getByTestId("cart-fast-tag")).toHaveTextContent("⚡ Faster");
    fireEvent.click(screen.getByTestId("cart-fast-switch"));
    expect(onSwitch).toHaveBeenLastCalledWith(false);
  });
  it("no offer: no tag", () => {
    const { container } = render(<LangProvider lang="en"><CartFastTag offer={null} onSwitch={() => {}} lang="en" /></LangProvider>);
    expect(container.textContent).toBe("");
  });
  it("checkout shows what faster delivery adds", () => {
    const summary = { itemsBefore: 144, partsSaved: 0, subtotal: 144, discount: 0, source: "none", loyaltyPercent: 0, shippingSaved: 0, saved: 0, total: 144, promoCode: null };
    render(<LangProvider lang="en"><CheckoutSummaryA summary={summary} shipping={null} itemCount={1} fastUsd={18} /></LangProvider>);
    expect(screen.getByTestId("fast-row")).toHaveTextContent("+$18");
  });
});
