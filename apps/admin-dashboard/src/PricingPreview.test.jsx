// patch-preview-restyle: Pricing > Preview calculator in the mockup style
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ preview: vi.fn() }));
vi.mock("./auth", () => ({
  getStoredToken: () => "t", SessionExpiredError: class extends Error {},
  previewPricing: (...a) => m.preview(...a),
  fetchCountriesList: async () => [{ isoCode: "SA", name: "Saudi Arabia" }, { isoCode: "JO", name: "Jordan" }],
}));
import { PricingPreview, stepNote } from "./PricingPreview";

const RESULT = {
  buyerPriceUsd: 75.98, landedCostCny: 505.57, fxRate: 0.15028, fxSource: "set by hand",
  breakdown: [
    { step: "Supplier cost (SAR 150.00, in RMB at the day's rate + margin)", amountCny: 266.2, runningTotalCny: 266.2, supplierCurrency: "SAR", supplierAmount: 150 },
    { step: "Local Transport Fee", type: "flat", amountCny: 15, runningTotalCny: 281.2 },
    { step: "Shipping Fee", type: "shipping_volumetric", amountCny: 48, runningTotalCny: 329.2, shipping: { warehouseCountry: "Saudi Arabia", destinationIsoCode: "JO", rateCnyPerKg: 10, chargeableKg: 4.8, matched: true } },
    { step: "Leap Platform Fee", type: "percentage", value: 40, defaultValue: 30, forSupplierCountry: "SA", onShipping: false, amountCny: 126.53, runningTotalCny: 455.73 },
    { step: "Payment Gateway Fee", type: "percentage", value: 3, onShipping: true, amountCny: 14.73, runningTotalCny: 505.57 },
  ],
};
const countries = [{ isoCode: "CN", name: "China", currency: "CNY" }, { isoCode: "SA", name: "Saudi Arabia", currency: "SAR" }];
beforeEach(() => { m.preview.mockReset(); m.preview.mockResolvedValue(RESULT); });

describe("Preview calculator", () => {
  it("CRITICAL: a Saudi supplier in SAR, buyer in Jordan: the receipt, the country's own value in green, Buyer pays", async () => {
    render(<PricingPreview supplierCountries={countries} onSessionExpired={() => {}} />);
    fireEvent.change(screen.getByLabelText("Supplier in"), { target: { value: "Saudi Arabia" } });
    expect(screen.getByText("Supplier's price (SAR)")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Supplier's price"), { target: { value: "150" } });
    await waitFor(() => expect(screen.getByLabelText("Buyer in").querySelectorAll("option").length).toBe(2));
    fireEvent.change(screen.getByLabelText("Buyer in"), { target: { value: "JO" } });
    await waitFor(() => expect(m.preview).toHaveBeenLastCalledWith("t", expect.objectContaining({ supplierCostCny: 150, supplierCurrency: "SAR", warehouseCountry: "Saudi Arabia", destinationIsoCode: "JO", weightKg: 2, lengthCm: 40 })));
    await waitFor(() => expect(screen.getAllByTestId("receipt-line").length).toBe(5));
    const lines = screen.getAllByTestId("receipt-line");
    expect(lines[0].textContent).toContain("SAR 150.00 in RMB at the day's rate");
    expect(lines[2].textContent).toContain("Delivery Rules: Saudi Arabia → Jordan, 10.00 ¥/kg × 4.80 kg");
    expect(lines[3].textContent).toContain("Leap Platform Fee 40%");
    expect(lines[3].textContent).toContain("Saudi Arabia suppliers' value (others 30%)");
    expect(lines[3].style.background).not.toBe("transparent");
    expect(lines[4].textContent).toContain("on the part + the shipping");
    expect(screen.getByText("¥ 505.57")).toBeTruthy();
    expect(screen.getByTestId("buyer-pays").textContent).toContain("75.98");
  });
  it("a server error is shown; no weight asks for it", async () => {
    m.preview.mockRejectedValue(new Error("No exchange rate for SAR"));
    render(<PricingPreview supplierCountries={countries} onSessionExpired={() => {}} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No exchange rate for SAR"));
    fireEvent.change(screen.getByLabelText("Real weight"), { target: { value: "" } });
    expect(screen.getByRole("alert").textContent).toContain("Enter the supplier's price and the real weight.");
  });
  it("no rule fits: says the general price", () => {
    expect(stepNote({ step: "Shipping Fee", shipping: { matched: false, warehouseCountry: "China", rateCnyPerKg: 72, chargeableKg: 1 } }, "China", "Egypt")).toBe("no rule fits → general price: China → Egypt, 72.00 ¥/kg × 1.00 kg");
  });
});
