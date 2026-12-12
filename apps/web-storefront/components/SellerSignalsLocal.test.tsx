// patch-local-sales: a product sold by a supplier in the buyer's own country says so, in both languages.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SellerSignals from "./SellerSignals";

describe("local seller", () => {
  it("shows Local seller in your country only for a local sale", () => {
    const { rerender } = render(<SellerSignals isVerifiedSeller shipsFromCountry="Saudi Arabia" lang="en" localSale />);
    expect(screen.getByTestId("local-seller").textContent).toContain("Local seller in your country");
    rerender(<SellerSignals isVerifiedSeller shipsFromCountry="China" lang="en" />);
    expect(screen.queryByTestId("local-seller")).toBeNull();
  });
  it("in Arabic", () => {
    render(<SellerSignals shipsFromCountry="Saudi Arabia" lang="ar" localSale />);
    expect(screen.getByTestId("local-seller").textContent).toContain("بائع محلي في بلدك");
  });
});
