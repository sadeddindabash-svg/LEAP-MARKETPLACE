// patch-investor-sales-profit: the investor sees live stock and the new monthly report; no Purchases section
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import InvestorApp from "./InvestorApp";

const dash = { name: "Ahmed", supplierName: "W", lastUpdate: null, estimate: null, halves: [],
  program: { projectName: "W", totalShares: 200, shareValue: 1000, currency: "SAR", investorProfitPct: 50, profitOnSalesPct: 30, startsOn: "2027-01-01", endsOn: "2027-12-31" },
  me: { shares: 12, capital: 12000, pctOfCapital: 6, pctOfProfit: 3 } };
const monthly = [{ id: 1, kind: "monthly", periodLabel: "November 2027", periodEnd: "2027-11-30", publishedAt: "2027-12-03", data: { sales: 39000, profitPct: 30, estimated: 11700, rent: 4000, salaries: 4500, operations: 800, equipment: 333, other: 0, costs: 9633, net: 2067, investorProfitPct: 50, investorsPart: 1033.5, perShare: 5.1675 } }];
const stock = { currency: "SAR", pieces: 64, kinds: 2, outOfStock: 1, value: 8320, items: [{ name: "Brake pads", nameAr: "فحمات", available: 64, waiting: 3, value: 8320, currency: "SAR" }, { name: "Oil filter", nameAr: "فلتر زيت", available: 0, waiting: 0, value: 0, currency: "SAR" }] };
beforeEach(() => {
  localStorage.setItem("leap_investor_lang", "en");
  global.fetch = vi.fn(async (url) => { const u = String(url); const body = /\/me\/stock/.test(u) ? stock : /publications/.test(u) ? monthly : /\/me\/sales/.test(u) ? [] : dash; return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }); });
});

describe("investor: live stock, profit from sales", () => {
  it("CRITICAL: no Purchases in the menu", async () => {
    render(<InvestorApp onLogout={() => {}} />); await screen.findByTestId("investor-hero");
    expect(screen.queryByRole("button", { name: /Purchases/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Inventory/ })).toBeTruthy();
  });
  it("CRITICAL: Inventory is live from the products, with value at selling price and out of stock", async () => {
    render(<InvestorApp onLogout={() => {}} />); await screen.findByTestId("investor-hero");
    fireEvent.click(screen.getByRole("button", { name: /Inventory/ }));
    const s = await screen.findByTestId("investor-stock");
    expect(s.textContent).toMatch(/Stock now/); expect(s.textContent).toMatch(/Brake pads/); expect(s.textContent).toMatch(/8,320/); expect(s.textContent).toMatch(/out of stock/);
    expect(s.textContent).not.toMatch(/Cost of|invoice|freight/i);
    expect(global.fetch.mock.calls.some(([u]) => /\/investors\/me\/stock$/.test(String(u)))).toBe(true);
  });
  it("CRITICAL: a monthly report shows sales, estimated profit (30% of sales), costs, actual profit and the investor's part", async () => {
    render(<InvestorApp onLogout={() => {}} />); await screen.findByTestId("investor-hero");
    fireEvent.click(screen.getByRole("button", { name: /Reports/ }));
    const card = (await screen.findByText(/Estimated profit \(30% of sales\)/)).closest(".inv-card");
    expect(card.textContent).toMatch(/11,700/); expect(card.textContent).toMatch(/Actual profit.*2,067/); expect(card.textContent).not.toMatch(/Cost of parts sold/);
    expect(card.textContent).toMatch(/Yours \(12 \/ 200\)62\.01/);
  });
});
