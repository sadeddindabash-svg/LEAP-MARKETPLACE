// patch-investor-manage: LEAP approves (or not) a share change the supplier asked for
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SupplierInvestorsCard from "./SupplierInvestorsCard";

const view = { supplierName: "Riyadh Parts", sharesTaken: 40, publications: [], events: [],
  program: { enabled: true, projectName: "W", totalShares: 100, shareValue: 1000, currency: "SAR", minShares: 5, maxShares: 30, investorProfitPct: 50, startsOn: "2027-01-01", endsOn: "2027-12-31" },
  investors: [{ id: 7, name: "Ahmed", email: "ahmed@x.t", shares: 20, status: "active", acceptedAt: "2026-12-02", sharesRequest: { shares: 25, reason: "Added 5,000 SAR" } },
    { id: 8, name: "Khalid", email: "k@x.t", shares: 20, status: "paused", acceptedAt: "2026-12-02" }] };
let calls;
beforeEach(() => { calls = []; global.fetch = vi.fn(async (url, o = {}) => { calls.push({ url: String(url), method: o.method || "GET", body: o.body ? JSON.parse(o.body) : null }); return new Response(JSON.stringify(view), { status: 200, headers: { "Content-Type": "application/json" } }); }); });

describe("Admin: investors' share changes", () => {
  it("CRITICAL: a waiting share change counts as something to approve and can be approved", async () => {
    render(<SupplierInvestorsCard supplierId="lsa" onSessionExpired={() => {}} />);
    expect(await screen.findByText(/1 to approve/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("manage-investors"));
    expect((await screen.findByTestId("shares-request-7")).textContent).toMatch(/20 → 25 shares/);
    fireEvent.click(screen.getByTestId("approve-shares-7"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && /\/investors\/admin\/lsa\/investors\/7$/.test(c.url) && c.body.action === "approve_shares")).toBe(true));
  });
  it("a paused investor shows Paused, with Resume and Stop access", async () => {
    render(<SupplierInvestorsCard supplierId="lsa" onSessionExpired={() => {}} />);
    fireEvent.click(await screen.findByTestId("manage-investors"));
    expect(await screen.findByText("Paused")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && /investors\/8$/.test(c.url) && c.body.action === "resume")).toBe(true));
  });
});
