// patch-investor-sales-profit: LEAP sets the profit on sales % per supplier
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SupplierInvestorsCard from "./SupplierInvestorsCard";

const view = { supplierName: "R", sharesTaken: 12, events: [], investors: [],
  program: { enabled: true, projectName: "W", projectNameAr: "", totalShares: 200, shareValue: 1000, currency: "SAR", minShares: 5, maxShares: 30, investorProfitPct: 50, profitOnSalesPct: 30, startsOn: "2027-01-01", endsOn: "2027-12-31" },
  publications: [{ id: 3, kind: "monthly", periodLabel: "November 2027", periodEnd: "2027-11-30", status: "submitted", data: { sales: 39000, profitPct: 30, estimated: 11700, rent: 4000, salaries: 4500, operations: 800, equipment: 333, other: 0, costs: 9633, net: 2067, investorProfitPct: 50, investorsPart: 1033.5, perShare: 5.17, salesDetail: { orders: 48, delivered: 41250, returns: 2250, returnsCount: 3 } } }] };
let calls;
beforeEach(() => { calls = []; global.fetch = vi.fn(async (url, o = {}) => { calls.push({ url: String(url), method: o.method || "GET", body: o.body ? JSON.parse(o.body) : null }); return new Response(JSON.stringify(view), { status: 200, headers: { "Content-Type": "application/json" } }); }); });

describe("Admin: profit on sales", () => {
  it("CRITICAL: the % is shown (30) and saved with the terms", async () => {
    render(<SupplierInvestorsCard supplierId="lsa" onSessionExpired={() => {}} />);
    fireEvent.click(await screen.findByTestId("manage-investors"));
    const pct = await screen.findByLabelText("Profit on sales");
    expect(pct.value).toBe("30");
    fireEvent.change(pct, { target: { value: "25" } });
    const save = screen.getAllByRole("button").find((b) => /^Save/.test(b.textContent));
    fireEvent.click(save);
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && String(c.body.profitOnSalesPct) === "25")).toBe(true));
  });
  it("a report to approve shows sales from orders, estimated and actual profit", async () => {
    render(<SupplierInvestorsCard supplierId="lsa" onSessionExpired={() => {}} />);
    fireEvent.click(await screen.findByTestId("manage-investors"));
    expect(await screen.findByText("Estimated profit (30% of sales)")).toBeTruthy();
    expect(screen.getByText("Actual profit")).toBeTruthy(); expect(screen.getByText(/48 orders delivered/)).toBeTruthy();
    expect(screen.queryByText("Cost of parts sold")).toBeNull();
  });
});
