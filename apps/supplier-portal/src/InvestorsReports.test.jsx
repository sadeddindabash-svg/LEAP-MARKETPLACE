// patch-investor-sales-profit: the warehouse's monthly report: sales by themselves, estimated profit = sales × %, costs typed, actual = estimated − costs
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LangContext } from "./langContext";
import InvestorsPage from "./InvestorsPage";

const program = { supplierId: "s1", enabled: true, projectName: "W", totalShares: 200, shareValue: 1000, currency: "SAR", minShares: 5, maxShares: 30, investorProfitPct: 50, profitOnSalesPct: 30, startsOn: "2027-01-01", endsOn: "2027-12-31" };
const view = { enabled: true, program, sharesTaken: 12, investors: [], recent: [], publications: [] };
const preview = (kind) => (kind === "half_year"
  ? { months: [{ periodLabel: "July 2027" }, { periodLabel: "August 2027" }], sales: 70000, estimated: 21000, costs: 18000, net: 3000, investorsPart: 1500, perShare: 7.5 }
  : { sales: 39000, salesDetail: { orders: 48, delivered: 41250, returns: 2250, returnsCount: 3, otherCurrencyOrders: 1 }, profitPct: 30, estimated: 11700 });
let calls;
beforeEach(() => {
  calls = [];
  global.fetch = vi.fn(async (url, o = {}) => {
    const u = String(url); calls.push({ url: u, method: o.method || "GET", body: o.body ? JSON.parse(o.body) : null });
    const body = /\/preview\?/.test(u) ? preview(new URL(u, "http://x").searchParams.get("kind")) : /\/publications$/.test(u) && o.method === "POST" ? { id: 5, ...view } : view;
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
});
const open = async () => {
  render(<LangContext.Provider value={{ lang: "en" }}><InvestorsPage /></LangContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Reports and distributions" }));
};

describe("investor reports without product costs", () => {
  it("CRITICAL: only monthly and half-year reports can be written (no stock count, no purchases)", async () => {
    await open();
    expect(screen.getByTestId("new-monthly")).toBeTruthy(); expect(screen.getByTestId("new-half_year")).toBeTruthy();
    expect(screen.queryByTestId("new-stock")).toBeNull(); expect(screen.queryByTestId("new-purchases")).toBeNull();
  });
  it("CRITICAL: sales come by themselves; estimated = 30%; actual = estimated − the costs typed; sales are not sent", async () => {
    await open(); fireEvent.click(screen.getByTestId("new-monthly"));
    const sums = await screen.findByTestId("monthly-sums");
    expect(sums.textContent).toMatch(/Sales.*automatic.*39,000/); expect(sums.textContent).toMatch(/sales × 30%.*11,700/);
    expect(sums.textContent).toMatch(/1 order\(s\) in another currency are not counted/);
    expect(screen.queryByLabelText("Sales")).toBeNull(); expect(screen.queryByLabelText("Cost of parts sold")).toBeNull();
    fireEvent.change(screen.getByLabelText("Rent"), { target: { value: "4000" } });
    fireEvent.change(screen.getByLabelText("Salaries (total)"), { target: { value: "4500" } });
    fireEvent.change(screen.getByLabelText("Operations"), { target: { value: "800" } });
    fireEvent.change(screen.getByLabelText("Equipment wear"), { target: { value: "333" } });
    expect(screen.getByTestId("actual-profit").textContent).toMatch(/2,067/);
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2027-11" } });
    await waitFor(() => expect(calls.some((c) => /preview\?kind=monthly&periodEnd=2027-11-30/.test(c.url))).toBe(true));
    fireEvent.click(screen.getByTestId("save-draft"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && /\/publications$/.test(c.url))).toBe(true));
    const sent = calls.find((c) => c.method === "POST" && /\/publications$/.test(c.url)).body;
    expect(sent.kind).toBe("monthly"); expect(sent.periodEnd).toBe("2027-11-30"); expect(sent.data.sales).toBeUndefined(); expect(sent.data.rent).toBe("4000");
  });
  it("a loss month says the investors get 0 for it", async () => {
    await open(); fireEvent.click(screen.getByTestId("new-monthly")); await screen.findByTestId("monthly-sums");
    fireEvent.change(screen.getByLabelText("Rent"), { target: { value: "20000" } });
    expect(screen.getByTestId("monthly-sums").textContent).toMatch(/investors get 0 for this month/);
  });
  it("half-year close adds up the published months, nothing to type", async () => {
    await open(); fireEvent.click(screen.getByTestId("new-half_year"));
    const h = await screen.findByTestId("half-sums");
    expect(h.textContent).toMatch(/July 2027 · August 2027/); expect(h.textContent).toMatch(/Only 2 of 6 months/); expect(h.textContent).toMatch(/7\.5/);
    fireEvent.change(screen.getByLabelText("Half"), { target: { value: "1" } });
    await waitFor(() => expect(calls.some((c) => /preview\?kind=half_year&periodEnd=\d{4}-06-30/.test(c.url))).toBe(true));
  });
});
