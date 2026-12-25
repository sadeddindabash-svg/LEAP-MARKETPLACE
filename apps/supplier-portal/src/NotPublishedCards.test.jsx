// patch-not-published-cards: Products › Not published, design B
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
const m = vi.hoisted(() => ({ drafts: [] }));
vi.mock("./auth", async (orig) => ({ ...(await orig()), getStoredToken: () => "tok", fetchMyDrafts: async () => m.drafts, fetchCategories: async () => [{ id: "c_filter", nameEn: "Filters" }] }));
import { DraftsPanel } from "./App";
import { LangContext } from "./langContext";


const d = (over) => ({ id: "d1", name: "Filter housing", category: "c_filter", part: "Carbon Cabin Filter", oemNumber: "23423432", price: 15, currencyCode: "SAR", images: [], missing: [], ...over });
const show = () => render(<LangContext.Provider value={{ lang: "en", t: {} }}><DraftsPanel onCancel={() => {}} /></LangContext.Provider>);
beforeEach(() => { m.drafts = []; });

describe("Not published", () => {
  it("CRITICAL: the price says the money once; a rejected part shows a Rejected chip and why; the button is inside the card", async () => {
    m.drafts = [d({ rejected: true, rejectedAt: "2026-12-25T10:00:00Z", rejectionReasons: ["price"], rejectionNote: "Too low" })];
    show();
    const card = await screen.findByTestId("draft-card");
    expect(screen.getByTestId("np-price").textContent).toBe("SAR 15.00");
    expect(screen.getByTestId("draft-badge").textContent).toBe("✕ Rejected");
    expect(screen.getByTestId("np-why").textContent).toContain("Too low");
    expect(card.contains(screen.getByRole("button", { name: "Fix and resubmit" }))).toBe(true);
    expect(card.textContent).toContain("Filters › Carbon Cabin Filter");
  });
  it("the filter splits 'Leap asks you to fix' and 'Rejected', with counts", async () => {
    m.drafts = [d({ id: "a", rejected: true, rejectionReasons: ["price"] }), d({ id: "b", name: "Corner cap", askedAt: "2026-12-24T10:00:00Z", askedFor: ["photos"], askNote: "Back side please", price: 580, currencyCode: "CNY", missing: ["photos"] })];
    show();
    await waitFor(() => expect(screen.getAllByTestId("draft-card")).toHaveLength(2));
    expect(screen.getByTestId("np-filter-asked").textContent).toContain("1");
    fireEvent.click(screen.getByTestId("np-filter-asked"));
    expect(screen.getAllByTestId("draft-card")).toHaveLength(1);
    expect(screen.getByTestId("draft-badge").textContent).toBe("! Leap asks you to fix");
    expect(screen.getByTestId("np-price").textContent).toBe("¥580.00");
    expect(screen.getByTestId("leap-asked").textContent).toContain("Back side please");
    fireEvent.click(screen.getByTestId("np-filter-rejected"));
    expect(screen.getAllByTestId("draft-card")).toHaveLength(1);
    expect(screen.getByTestId("draft-badge").textContent).toBe("✕ Rejected");
  });
  it("nothing to fix: a calm message", async () => {
    show();
    expect(await screen.findByTestId("np-empty")).toHaveTextContent("Nothing to fix");
  });
});
