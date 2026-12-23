// patch-sell-rules: Delivery Rules > Where suppliers sell
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SellRulesCard, sellRuleProblems } from "./SellRules";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d) => ({ ok: true, status: 200, json: async () => d });
const countries = [{ isoCode: "SA", name: "Saudi Arabia" }, { isoCode: "JO", name: "Jordan" }, { isoCode: "AE", name: "United Arab Emirates" }, { isoCode: "CN", name: "China" }];

describe("Where suppliers sell", () => {
  it("problems: a supplier country, at least one buyer country, once each", () => {
    expect(sellRuleProblems([{ fromCountry: "", toIsos: ["SA"] }])).toEqual(["Rule 1: choose the supplier country."]);
    expect(sellRuleProblems([{ fromCountry: "China", toIsos: [] }])).toEqual(["Rule 1: choose at least one buyer country."]);
    expect(sellRuleProblems([{ fromCountry: "China", toIsos: ["SA"] }, { fromCountry: "China", toIsos: ["JO"] }])).toEqual(["Rule 2: China already has a rule."]);
  });
  it("add a rule: supplier from the dropdown, buyers ticked, save", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => {
      calls.push([o.method || "GET", o.body]);
      if (o.method === "PUT") return Promise.resolve(ok({ rules: JSON.parse(o.body).rules }));
      return Promise.resolve(ok({ rules: [{ fromCountry: "China", toIsos: ["SA", "AE"] }] }));
    }));
    render(<SellRulesCard countries={countries} warehouseCountries={["China", "Saudi Arabia"]} onSessionExpired={() => {}} />);
    await waitFor(() => expect(screen.getAllByTestId("sell-rule").length).toBe(1));
    expect(screen.getByTestId("sell-save").disabled).toBe(true);
    fireEvent.click(screen.getByTestId("sell-add"));
    const sel = screen.getByLabelText("Supplier in", { selector: "#sell-from-1" });
    expect([...sel.options].find((o) => o.value === "China").disabled).toBe(true);      // China already has a rule
    fireEvent.change(sel, { target: { value: "Saudi Arabia" } });
    expect(screen.getByText("Rule 2: choose at least one buyer country.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rule 2: buyer countries" }));
    fireEvent.click(screen.getByLabelText("Saudi Arabia", { selector: "input" }));
    fireEvent.click(screen.getByLabelText("Jordan", { selector: "input" }));
    expect(screen.getByTestId("sell-save").disabled).toBe(false);
    fireEvent.click(screen.getByTestId("sell-save"));
    await waitFor(() => expect(screen.getByText("Saved. Buyers see it within a minute.")).toBeTruthy());
    expect(JSON.parse(calls.find((c) => c[0] === "PUT")[1]).rules).toEqual([{ fromCountry: "China", toIsos: ["SA", "AE"] }, { fromCountry: "Saudi Arabia", toIsos: ["SA", "JO"] }]);
  });
  it("a chip's × takes the country off; All countries ticks every one", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(ok({ rules: [{ fromCountry: "China", toIsos: ["SA", "AE"] }] }))));
    render(<SellRulesCard countries={countries} warehouseCountries={["China"]} onSessionExpired={() => {}} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove Saudi Arabia" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Remove Saudi Arabia" }));
    expect(screen.queryByRole("button", { name: "Remove Saudi Arabia" })).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Rule 1: buyer countries" }));
    fireEvent.click(screen.getByLabelText("All countries"));
    expect(screen.getByRole("button", { name: "Remove China" })).toBeTruthy();
  });
});
