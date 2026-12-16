// patch-investors-page: the new Investors page (supplier portal): the header, the to-do strip, this month so far, profit by month,
// investor cards with profit paid and last seen, the distributions paid
import React from "react";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { LangContext } from "./langContext";
import InvestorsPage from "./InvestorsPage";

const program = { supplierId: "s1", enabled: true, projectName: "Warehouse", totalShares: 200, shareValue: 5000, currency: "SAR", minShares: 1, maxShares: 40, investorProfitPct: 50, profitOnSalesPct: 30, startsOn: "2026-04-01", endsOn: "2029-03-31" };
const pub = (id, kind, periodEnd, status, data, extra = {}) => ({ id, kind, periodEnd, periodLabel: periodEnd, status, data, ...extra });
const base = () => ({ enabled: true, program, sharesTaken: 60, recent: [],
  monthNow: { today: "2026-12-16", month: "2026-12", orders: 12, sales: 100000, estimated: 30000, otherCurrencyOrders: 0 },
  publications: [
    pub(1, "monthly", "2026-10-31", "published", { sales: 90000, estimated: 27000, costs: 10000, net: 17000 }),
    pub(2, "monthly", "2026-09-30", "published", { net: -2000, costs: 12000 }),
    pub(3, "half_year", "2026-06-30", "published", { perShare: 40, investorsPart: 8000, net: 16000 }, { paidOn: "2026-07-15" }),
  ],
  investors: [
    { id: 1, name: "Omar Hassan", email: "omar@x.t", shares: 40, status: "active", signedIn: true, lastSeenAt: new Date(Date.now() - 3 * 864e5).toISOString(), sharesRequest: { shares: 30, reason: "sold 10" }, history: [] },
    { id: 2, name: "Yousef", email: "y@x.t", shares: 20, status: "invited", inviteExpired: true, history: [] },
  ] });
let view;
beforeEach(() => { view = base(); global.fetch = vi.fn(async (u) => new Response(JSON.stringify(/\/preview\?/.test(String(u)) ? { sales: 0, salesDetail: { orders: 0, delivered: 0, returns: 0, returnsCount: 0, amount: 0 }, profitPct: 30, estimated: 0 } : view), { status: 200, headers: { "Content-Type": "application/json" } })); });
const page = async () => { render(<LangContext.Provider value={{ lang: "en" }}><InvestorsPage /></LangContext.Provider>); await screen.findByTestId("investor-row-1"); };

describe("Investors page overview", () => {
  it("shows money raised, the term and who holds the shares", async () => {
    await page();
    expect(screen.getByTestId("money-raised").textContent).toBe("SAR 300,000");
    expect(screen.getByTestId("term-ring").getAttribute("aria-label")).toBe("25%");      // Apr 2026 → Dec 2026 = 9 of 36 months
    expect(screen.getByTestId("share-bar").children.length).toBe(2);
  });
  it("lists what to do: November report, the June half-year is done, share change, expired invitation", async () => {
    await page();
    const t = screen.getByTestId("investors-todo");
    expect(within(t).getByTestId("todo-month").textContent).toMatch(/November 2026 report not written yet/);
    expect(within(t).getByTestId("todo-half").textContent).toMatch(/Next half-year close: 2026-12-31/);
    expect(within(t).getByTestId("todo-shares").textContent).toMatch(/Omar Hassan 40 → 30/);
    expect(within(t).getByTestId("todo-expired").textContent).toMatch(/1 invitation expired/);
    fireEvent.click(within(screen.getByTestId("todo-month")).getByRole("button", { name: "Write it" }));
    expect(await screen.findByTestId("report-editor")).toBeTruthy();
    await waitFor(() => expect(global.fetch.mock.calls.some(([u]) => /preview\?kind=monthly&periodEnd=/.test(String(u)))).toBe(true));
  });
  it("asks for a missing half-year close and a sent-back month", async () => {
    view.publications = [pub(5, "monthly", "2026-11-30", "rejected", {}, { adminNote: "Fix rent" })];
    await page();
    expect(screen.getByTestId("todo-month").textContent).toMatch(/sent back.*Fix rent/);
    expect(screen.getByTestId("todo-half").textContent).toMatch(/Half-year close to 2026-06-30.*Not written yet/);
  });
  it("shows this month so far and the profit chart with an estimate bar", async () => {
    await page();
    expect(screen.getByTestId("now-sales").textContent).toBe("SAR 100,000");
    expect(screen.getByTestId("now-est").textContent).toBe("SAR 30,000");
    expect(screen.getByTestId("now-share").textContent).toBe("≈ SAR 50");      // (30,000 − 10,000 last costs) × 50% / 200
    const bars = screen.getByTestId("profit-chart");
    expect(within(bars).getByText("17k")).toBeTruthy(); expect(within(bars).getByText("−2k")).toBeTruthy(); expect(within(bars).getByText("20k")).toBeTruthy();
  });
  it("cards show profit paid to date and last seen; the invite opens from a button", async () => {
    await page();
    expect(screen.getByTestId("paid-1").textContent).toBe("SAR 1,600");
    expect(screen.getByTestId("paid-2").textContent).toBe("—");
    expect(screen.getByTestId("seen-1").textContent).toBe("3 days ago");
    expect(screen.getByTestId("seen-2").textContent).toBe("not yet");
    expect(screen.queryByTestId("send-invite")).toBeNull();
    fireEvent.click(screen.getByTestId("open-invite"));
    expect(screen.getByTestId("send-invite")).toBeTruthy();
  });
  it("lists the distributions under the reports", async () => {
    await page();
    fireEvent.click(screen.getByRole("button", { name: "Reports and distributions" }));
    const d = screen.getByTestId("distributions");
    expect(d.textContent).toMatch(/SAR 40/); expect(d.textContent).toMatch(/Paid 2026-07-15/); expect(d.textContent).toMatch(/Paid per share since the start: SAR 40/);
  });
  it("still opens without the month so far", async () => {
    view.monthNow = null; await page();
    expect(screen.getByTestId("month-now").textContent).toMatch(/Cannot be counted right now/);
  });
});
