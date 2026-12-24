import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { LangProvider } from "@/components/LangProvider";
import { CheckoutSummaryA } from "@/components/SavingsSummary";

// patch-checkout-summary-a: items and shipping, one green "You save" card listing each saving once, then the Total
const base = { itemsBefore: 292, partsSaved: 58, subtotal: 234, discount: 12, source: "loyalty", loyaltyPercent: 5, shippingSaved: 21, saved: 91, total: 222, promoCode: null as string | null };
const ship = { enabled: true, thresholdUsd: 200, feeUsd: 21, chargedUsd: 0, remainingUsd: 0, qualifies: true, waivedByPromo: false };
const show = (summary: typeof base, shipping = ship as typeof ship | null, lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}><CheckoutSummaryA summary={summary} shipping={shipping} itemCount={2} /></LangProvider>);

describe("checkout summary, design A", () => {
  it("CRITICAL: items 292 + shipping 21, You save −91 (58 + 12 + 21), Total 222", () => {
    show(base);
    expect(screen.getByTestId("summary-items")).toHaveTextContent("Items (2)");
    expect(screen.getByTestId("summary-items")).toHaveTextContent("292");
    expect(screen.getByTestId("shipping-fee-struck")).toHaveTextContent("21");      // patch-free-ship-tag: struck, with the gold Free tag
    expect(screen.getByTestId("free-ship-tag")).toHaveTextContent("Free");
    const box = screen.getByTestId("you-save-box");
    expect(box).toHaveTextContent("You save");
    expect(box).toHaveTextContent("91");
    expect(screen.getByTestId("saving-parts")).toHaveTextContent("Discount on parts");
    expect(screen.getByTestId("saving-discount")).toHaveTextContent("Loyalty discount (5% off)");
    expect(screen.getByTestId("saving-shipping")).toHaveTextContent("Free shipping");
    expect(screen.getByText("Total").parentElement).toHaveTextContent("222");
  });
  it("no savings: no card; a shipping fee is charged as it is", () => {
    show({ ...base, itemsBefore: 100, partsSaved: 0, subtotal: 100, discount: 0, shippingSaved: 0, saved: 0, total: 110 }, { ...ship, chargedUsd: 10, feeUsd: 10, qualifies: false, remainingUsd: 100 });
    expect(screen.queryByTestId("you-save-box")).not.toBeInTheDocument();
    expect(screen.getByTestId("shipping-fee")).toHaveTextContent("10");
    expect(screen.getByTestId("summary-items")).toHaveTextContent("100");
  });
  it("a promo code is named; shipping off: no shipping line", () => {
    show({ ...base, partsSaved: 0, itemsBefore: 234, discount: 20, source: "promo", promoCode: "SAVE20", shippingSaved: 0, saved: 20, total: 214 }, null);
    expect(screen.getByTestId("saving-discount")).toHaveTextContent("Promo code SAVE20");
    expect(screen.queryByTestId("shipping-row")).not.toBeInTheDocument();
  });
  it("Arabic", () => {
    show(base, ship, "ar");
    expect(screen.getByTestId("you-save-box")).toHaveTextContent("وفّرت");
    expect(screen.getByTestId("saving-shipping")).toHaveTextContent("شحن مجاني");
  });
});
