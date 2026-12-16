// patch-investors-frame: the Investors page uses the portal's page header (TopBar) with folder tabs, like the other pages
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { LangContext } from "./langContext";
import InvestorsPage from "./InvestorsPage";

const program = { supplierId: "s1", enabled: true, projectName: "Warehouse", totalShares: 100, shareValue: 1000, currency: "SAR", minShares: 5, maxShares: 30, investorProfitPct: 50, profitOnSalesPct: 30, startsOn: "2026-01-01", endsOn: "2027-12-31" };
const view = { enabled: true, program, sharesTaken: 40, recent: [], monthNow: null, publications: [],
  investors: [{ id: 1, name: "Ahmed", email: "a@x.t", shares: 20, status: "active", signedIn: true, history: [] }, { id: 2, name: "Old", email: "o@x.t", shares: 20, status: "stopped", history: [] }] };
let seen;
function FakeTopBar({ title, subtitle, tabs }) {
  seen = { title, subtitle, tabs };
  return <header data-testid="topbar"><h1>{title}</h1>{tabs && tabs.tabs.map((t) => <button key={t.id} role="tab" aria-selected={t.id === tabs.activeId} onClick={() => tabs.onSelect(t.id)}>{t.label}{t.count != null ? ` ${t.count}` : ""}</button>)}</header>;
}
beforeEach(() => { seen = null; global.fetch = vi.fn(async () => new Response(JSON.stringify(view), { status: 200, headers: { "Content-Type": "application/json" } })); });
const page = (props) => render(<LangContext.Provider value={{ lang: "en" }}><InvestorsPage TopBar={FakeTopBar} {...props} /></LangContext.Provider>);

describe("Investors page in the portal frame", () => {
  it("shows the header while loading, then the folder tabs with the investors count", async () => {
    page();
    expect(screen.getByTestId("topbar")).toBeTruthy();
    await screen.findByTestId("investor-row-1");
    expect(seen.title).toBe("Investors");
    expect(seen.tabs.tabs.map((t) => t.id)).toEqual(["investors", "reports"]);
    expect(seen.tabs.tabs[0].count).toBe(1);
    expect(screen.queryByRole("button", { name: "Reports and distributions" })).toBeNull();      // no second row of tabs in the page
  });
  it("switches to the reports from the header tabs", async () => {
    page(); await screen.findByTestId("investor-row-1");
    fireEvent.click(screen.getByRole("tab", { name: "Reports and distributions" }));
    expect(await screen.findByTestId("new-monthly")).toBeTruthy();
    expect(seen.tabs.activeId).toBe("reports");
  });
  it("search and invite sit in the Investors card", async () => {
    page(); await screen.findByTestId("investor-row-1");
    fireEvent.click(screen.getByTestId("open-invite"));
    expect(screen.getByTestId("invite-panel")).toBeTruthy();
  });
});
