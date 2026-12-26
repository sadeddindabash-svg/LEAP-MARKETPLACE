// patch-part-offers: offer a refused or unanswered part to a supplier who doesn't list it
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ fetchOfferSuppliers: vi.fn(), createPartOffer: vi.fn(), withdrawPartOffer: vi.fn(), decidePartOfferPrice: vi.fn() }));
vi.mock("./auth", () => ({ getStoredToken: () => "tok", SessionExpiredError: class extends Error {}, ...api }));
import PartOfferPanel from "./PartOfferPanel";

const row = (extra = {}) => ({ subOrderId: 7, orderId: "LEAP-1", supplierName: "Foshan Bumper", kind: "refused", items: [], offer: null, pickBy: null, ...extra });
beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });

describe("offer to a supplier who doesn't list it", () => {
  it("lists only what the server gives (same country), sorted by brand / category, and sends the offer", async () => {
    api.fetchOfferSuppliers.mockResolvedValue({ country: "China", suppliers: [
      { id: "s2", name: "Ningbo Lights", country: "China", liveParts: 40, sameBrand: false, sameCategory: false },
      { id: "s3", name: "Guangzhou Body", country: "China", liveParts: 312, sameBrand: true, sameCategory: true } ] });
    api.createPartOffer.mockResolvedValue({ id: 1 });
    const onDone = vi.fn();
    render(<PartOfferPanel row={row()} onDone={onDone} />);
    fireEvent.click(screen.getByTestId("offer-show-7"));
    await screen.findByText(/Only suppliers in/);
    expect(screen.getByText("China", { selector: "b" })).toBeTruthy();
    const labels = screen.getAllByTestId(/offer-supplier-/).map((x) => x.dataset.testid);
    expect(labels).toEqual(["offer-supplier-s3", "offer-supplier-s2"]);
    expect(screen.getByTestId("offer-send-7").disabled).toBe(true);
    fireEvent.click(screen.getByTestId("offer-supplier-s3").querySelector("input"));
    expect(screen.getByTestId("offer-send-7").textContent).toBe("Send the offer to Guangzhou Body");
    fireEvent.click(screen.getByTestId("offer-send-7"));
    await waitFor(() => expect(api.createPartOffer).toHaveBeenCalledWith("tok", 7, "s3"));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });
  it("an open offer shows who has it and can be withdrawn", async () => {
    api.withdrawPartOffer.mockResolvedValue({});
    render(<PartOfferPanel row={row({ offer: { id: 4, status: "open", supplierName: "Guangzhou Body", respondBy: new Date(Date.now() + 5 * 3600e3).toISOString() } })} onDone={() => {}} />);
    expect(screen.getByTestId("offer-open-7").textContent).toMatch(/Offered to Guangzhou Body · waiting for an answer \([45] h \d+ min left\)/);
    fireEvent.click(screen.getByTestId("offer-withdraw-7"));
    await waitFor(() => expect(api.withdrawPartOffer).toHaveBeenCalledWith("tok", 4));
  });
  it("a price above the limit: Leap accepts or declines", async () => {
    api.decidePartOfferPrice.mockResolvedValue({});
    render(<PartOfferPanel row={row({ offer: { id: 5, status: "price_check", supplierName: "Guangzhou Body", prices: [{ price: 150, currency: "CNY" }], increasePct: 50, shipDays: 5 } })} onDone={() => {}} />);
    expect(screen.getByTestId("offer-price-check-7").textContent).toMatch(/¥150\.00.*\+50%.*ships in 5 days/);
    fireEvent.click(screen.getByTestId("offer-accept-price-7"));
    await waitFor(() => expect(api.decidePartOfferPrice).toHaveBeenCalledWith("tok", 5, true));
  });
  it('"Ask me": the time left to pick a supplier is shown', () => {
    render(<PartOfferPanel row={row({ kind: "no_answer", pickBy: new Date(Date.now() + 2 * 3600e3).toISOString() })} />);
    expect(screen.getByTestId("offer-pick-by-7").textContent).toMatch(/Nobody in the same country lists this part.*[12] h \d+ min left/);
  });
});
