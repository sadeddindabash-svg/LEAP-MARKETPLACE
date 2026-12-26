// patch-part-offers: Orders > Offers from Leap (a part the supplier doesn't list yet)
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
const api = vi.hoisted(() => ({ fetchPartOffers: vi.fn(), acceptPartOffer: vi.fn(), declinePartOffer: vi.fn() }));
vi.mock("./auth", async (orig) => ({ ...(await orig()), getStoredToken: () => "tok", ...api }));
import PartOffers from "./PartOffers";
import { LangContext } from "./langContext";

const offer = { id: 3, orderId: "LEAP-77", respondBy: new Date(Date.now() + 20 * 3600e3).toISOString(), items: [{ productId: "p1", name: "后保险杠包角", nameEn: "Rear bumper corner cap", oemNumber: "7105412", position: "Right", quantity: 2, photo: "https://img/a.jpg" }] };
const show = (lang = "en") => render(<LangContext.Provider value={{ lang, t: {} }}><PartOffers /></LangContext.Provider>);
beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });

describe("Offers from Leap", () => {
  it("nothing shows without an offer", async () => {
    api.fetchPartOffers.mockResolvedValue([]);
    const { container } = show();
    await waitFor(() => expect(api.fetchPartOffers).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
  it("CRITICAL: the part, OEM number and quantity show, never a price; Accept needs a price and enough stock", async () => {
    api.fetchPartOffers.mockResolvedValue([offer]);
    api.acceptPartOffer.mockResolvedValue({ status: "accepted" });
    show();
    const card = await screen.findByTestId("part-offer-3");
    expect(card.textContent).toMatch(/Rear bumper corner cap/); expect(card.textContent).toMatch(/7105412/);
    expect(card.textContent).not.toMatch(/\d+\.\d\d/);      // no target price anywhere
    const acceptBtn = screen.getByTestId("part-offer-accept-3");
    expect(acceptBtn.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("part-offer-price-3-p1"), { target: { value: "230" } });
    fireEvent.change(screen.getByTestId("part-offer-stock-3-p1"), { target: { value: "1" } });
    expect(acceptBtn.disabled).toBe(true);      // less stock than the quantity
    fireEvent.change(screen.getByTestId("part-offer-stock-3-p1"), { target: { value: "5" } });
    fireEvent.change(screen.getByTestId("part-offer-days-3"), { target: { value: "2" } });
    api.fetchPartOffers.mockResolvedValue([]);
    fireEvent.click(acceptBtn);
    await waitFor(() => expect(api.acceptPartOffer).toHaveBeenCalledWith("tok", 3, { items: [{ productId: "p1", price: 230, stock: 5 }], shipDays: 2 }));
    expect((await screen.findByTestId("part-offers-message")).textContent).toMatch(/order LEAP-77 is yours.*within 2 days/);
  });
  it("above Leap's limit: told that Leap checks the price; Chinese texts", async () => {
    api.fetchPartOffers.mockResolvedValue([offer]);
    api.acceptPartOffer.mockResolvedValue({ status: "price_check" });
    show("zh");
    await screen.findByTestId("part-offer-3");
    expect(screen.getByText("接受订单")).toBeTruthy();
    fireEvent.change(screen.getByTestId("part-offer-price-3-p1"), { target: { value: "300" } });
    fireEvent.click(screen.getByTestId("part-offer-accept-3"));
    expect((await screen.findByTestId("part-offers-message")).textContent).toMatch(/Leap 将核对您的价格/);
  });
  it("Decline", async () => {
    api.fetchPartOffers.mockResolvedValue([offer]);
    api.declinePartOffer.mockResolvedValue({ status: "declined" });
    show();
    fireEvent.click(await screen.findByTestId("part-offer-decline-3"));
    await waitFor(() => expect(api.declinePartOffer).toHaveBeenCalledWith("tok", 3));
  });
});
