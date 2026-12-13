// patch-investor-manage: the ⋯ menu on each investor (supplier portal > Investors)
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { LangContext } from "./langContext";
import InvestorsPage from "./InvestorsPage";

const program = { supplierId: "s1", enabled: true, projectName: "Warehouse", totalShares: 100, shareValue: 1000, currency: "SAR", minShares: 5, maxShares: 30, investorProfitPct: 50, startsOn: "2027-01-01", endsOn: "2027-12-31" };
const view = () => ({ enabled: true, program, sharesTaken: 65, publications: [],
  recent: [{ kind: "paused", detail: "Khalid: access paused", at: "2026-12-10" }],
  investors: [
    { id: 1, name: "Ahmed", email: "ahmed@x.t", shares: 20, status: "active", signedIn: true, history: [{ kind: "invited", detail: "Ahmed, 20 shares", by: "Chen", at: "2026-12-01" }, { kind: "accepted", detail: "Ahmed created their account", by: "investor", at: "2026-12-02" }] },
    { id: 2, name: "Khalid", email: "khalid@x.t", shares: 20, status: "paused", signedIn: true, history: [] },
    { id: 3, name: "Test", email: "test@x.t", shares: 25, status: "invited", history: [] },
    { id: 4, name: "Old", email: "old@x.t", shares: 10, status: "stopped", signedIn: true, history: [] },
  ] });
let calls;
beforeEach(() => {
  calls = [];
  global.fetch = vi.fn(async (url, opts = {}) => { calls.push({ url: String(url), method: opts.method || "GET", body: opts.body ? JSON.parse(opts.body) : null }); return new Response(JSON.stringify(view()), { status: 200, headers: { "Content-Type": "application/json" } }); });
});
const page = async () => { render(<LangContext.Provider value={{ lang: "en" }}><InvestorsPage /></LangContext.Provider>); await screen.findByTestId("investor-row-1"); };
const menu = (id) => fireEvent.click(screen.getByTestId(`investor-menu-${id}`));
const posted = () => calls.filter((c) => c.method === "POST").map((c) => [c.url.replace(/.*\/investors\/supplier/, ""), c.body]);

describe("Investors: change, pause, stop or remove an investor", () => {
  it("CRITICAL: each status shows only what makes sense in its menu", async () => {
    await page();
    menu(1); let m = screen.getByRole("menu");
    for (const k of ["edit", "shares", "pause", "stop", "remove"]) expect(within(m).getByTestId(`do-${k}`)).toBeTruthy();
    expect(within(m).queryByTestId("do-resume")).toBeNull();
    menu(1); menu(2); m = screen.getByRole("menu");
    expect(within(m).getByTestId("do-resume")).toBeTruthy(); expect(within(m).queryByTestId("do-pause")).toBeNull();
    menu(2); menu(3); m = screen.getByRole("menu");
    expect(within(m).getByTestId("do-resend")).toBeTruthy(); expect(within(m).queryByTestId("do-stop")).toBeNull(); expect(within(m).getByText("Cancel and remove")).toBeTruthy();
    menu(3); menu(4); m = screen.getByRole("menu");
    expect(within(m).getByTestId("do-restore")).toBeTruthy(); expect(within(m).queryByTestId("do-shares")).toBeNull();
  });
  it("CRITICAL: change shares needs a valid number and a reason, then goes to LEAP", async () => {
    await page(); menu(1); fireEvent.click(screen.getByTestId("do-shares"));
    const ok = screen.getByTestId("dialog-ok");
    expect(ok.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("New shares"), { target: { value: "31" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Added 5,000 SAR" } });
    expect(ok.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("New shares"), { target: { value: "25" } });
    expect(ok.disabled).toBe(false);
    fireEvent.click(ok);
    await waitFor(() => expect(posted()).toContainEqual(["/investors/1", { action: "shares", shares: 25, reason: "Added 5,000 SAR" }]));
  });
  it("the email is locked once they have signed in, and editable for an invitation", async () => {
    await page(); menu(1); fireEvent.click(screen.getByTestId("do-edit"));
    expect(screen.getByLabelText("Investor email").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Investor name"), { target: { value: "Ahmed Al-Harbi" } });
    fireEvent.click(screen.getByTestId("dialog-ok"));
    await waitFor(() => expect(posted()).toContainEqual(["/investors/1", { action: "edit", name: "Ahmed Al-Harbi" }]));
    menu(3); fireEvent.click(screen.getByTestId("do-edit"));
    expect(screen.getByLabelText("Investor email").disabled).toBe(false);
  });
  it("pause sends the optional message; resume is one click", async () => {
    await page(); menu(1); fireEvent.click(screen.getByTestId("do-pause"));
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Checking the agreement" } });
    fireEvent.click(screen.getByTestId("dialog-ok"));
    await waitFor(() => expect(posted()).toContainEqual(["/investors/1", { action: "pause", message: "Checking the agreement" }]));
    menu(2); fireEvent.click(screen.getByTestId("do-resume"));
    await waitFor(() => expect(posted()).toContainEqual(["/investors/2", { action: "resume" }]));
  });
  it("CRITICAL: stop needs a reason; remove needs the exact name (not for an invitation)", async () => {
    await page(); menu(2); fireEvent.click(screen.getByTestId("do-stop"));
    expect(screen.getByTestId("dialog-ok").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Capital returned" } });
    fireEvent.click(screen.getByTestId("dialog-ok"));
    await waitFor(() => expect(posted()).toContainEqual(["/investors/2", { action: "stop", reason: "Capital returned" }]));
    menu(1); fireEvent.click(screen.getByTestId("do-remove"));
    fireEvent.change(screen.getByLabelText("Confirm name"), { target: { value: "ahmed" } });
    expect(screen.getByTestId("dialog-ok").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Confirm name"), { target: { value: "Ahmed" } });
    fireEvent.click(screen.getByTestId("dialog-ok"));
    await waitFor(() => expect(posted()).toContainEqual(["/investors/1", { action: "remove", confirm: "Ahmed" }]));
    menu(3); fireEvent.click(screen.getByTestId("do-remove"));
    expect(screen.queryByLabelText("Confirm name")).toBeNull();
    expect(screen.getByTestId("dialog-ok").disabled).toBe(false);
  });
  it("a name opens its history; recent changes are listed", async () => {
    await page();
    expect(screen.queryByTestId("investor-history-1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ahmed" }));
    const h = screen.getByTestId("investor-history-1");
    expect(within(h).getByText("Invited")).toBeTruthy(); expect(within(h).getByText(/the investor/)).toBeTruthy();
    expect(within(screen.getByTestId("investors-recent")).getByText("Paused")).toBeTruthy();
  });
});
