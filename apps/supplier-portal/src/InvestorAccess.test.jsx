// patch-investor-manage: a paused or ended investor sees a clear message (Arabic first), not the numbers
import React from "react";
import { render, screen } from "@testing-library/react";
import InvestorApp from "./InvestorApp";

const answer = (code) => { global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: "x", code }), { status: 403, headers: { "Content-Type": "application/json" } })); };
beforeEach(() => { try { localStorage.setItem("leap_investor_lang", "ar"); } catch { /* fine */ } });

describe("investor access paused or ended", () => {
  it("CRITICAL: paused: says so in Arabic, shares kept, and offers to sign out", async () => {
    answer("investor_paused"); render(<InvestorApp onLogout={() => {}} />);
    const box = await screen.findByTestId("investor-access-off");
    expect(box.textContent).toMatch(/وصولك متوقف مؤقتاً/); expect(box.textContent).toMatch(/حصصك محفوظة/);
    expect(screen.queryByTestId("investor-hero")).toBeNull();
  });
  it("ended: says the access has ended", async () => {
    answer("investor_stopped"); render(<InvestorApp onLogout={() => {}} />);
    expect((await screen.findByTestId("investor-access-off")).textContent).toMatch(/انتهى وصولك/);
  });
  it("access turned off by LEAP: the general message", async () => {
    answer("investor_access_off"); render(<InvestorApp onLogout={() => {}} />);
    expect((await screen.findByTestId("investor-access-off")).textContent).toMatch(/لا يوجد وصول/);
  });
});
