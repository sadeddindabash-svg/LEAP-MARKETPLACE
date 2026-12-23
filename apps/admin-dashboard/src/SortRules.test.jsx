// patch-best-match: Products > Sorting
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SortRulesCard } from "./SortRules";

afterEach(() => { vi.unstubAllGlobals(); });
const RULES = { oe: 1000, exact: 400, start: 300, words: 200, near: 50, car: 300, model: 100, outOfStock: "bottom", stock: 80, fast: 5, photo: 15, video: 25, star: 30, sold: 6, verified: 20, newBoost: 60, newDays: 30, bonusMode: "points", bonus: 150, updatedAt: "2026-12-23T10:00:00Z" };
const ok = (d) => ({ ok: true, status: 200, json: async () => d });

describe("Products > Sorting", () => {
  it("shows the rules, saves a change, and tries the rules on the page", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => {
      calls.push([o.method || "GET", String(u), o.body]);
      if (String(u).endsWith("/sort-rules/preview")) return Promise.resolve(ok({ count: 3, items: [{ id: "b", name: "Fog Lamp", oemNumber: "X", points: 500, why: ["name = search +400"], wasPlace: 2 }, { id: "a", name: "Fog Lamp Bracket", oemNumber: "Y", points: 376, why: [], wasPlace: 1 }] }));
      if (o.method === "PUT") return Promise.resolve(ok({ ...JSON.parse(o.body), updatedAt: "2026-12-23T11:00:00Z" }));
      return Promise.resolve(ok(RULES));
    }));
    render(<SortRulesCard onSessionExpired={() => {}} />);
    await waitFor(() => expect(screen.getByTestId("sort-plain").textContent).toContain("Out-of-stock parts go to the bottom."));
    expect(screen.getByTestId("sort-save").disabled).toBe(true);
    fireEvent.click(screen.getByTestId("oos-hide"));
    fireEvent.change(screen.getByLabelText("Fits the buyer's car, that year"), { target: { value: "500" } });
    expect(screen.getByTestId("sort-plain").textContent).toContain("Out-of-stock parts are hidden.");
    expect(screen.getByTestId("sort-plain").textContent).toContain("Parts for the buyer's car +500");
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "fog lamp" } });
    fireEvent.click(screen.getByTestId("sort-try"));
    await waitFor(() => expect(screen.getByTestId("sort-preview").textContent).toContain("▲1"));
    const pv = JSON.parse(calls.find((c) => c[1].endsWith("/preview"))[2]);
    expect(pv.search).toBe("fog lamp"); expect(pv.rules.outOfStock).toBe("hide"); expect(pv.rules.car).toBe(500); expect(pv.rules.updatedAt).toBe(undefined);
    fireEvent.click(screen.getByTestId("sort-save"));
    await waitFor(() => expect(screen.getByText("Saved. Buyers see the new order within a minute.")).toBeTruthy());
    expect(JSON.parse(calls.find((c) => c[0] === "PUT")[2]).car).toBe(500);
    expect(screen.getByTestId("sort-save").disabled).toBe(true);
  });
  it("the bonus: always first hides its points", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(ok(RULES))));
    render(<SortRulesCard onSessionExpired={() => {}} />);
    await waitFor(() => expect(screen.getByLabelText("Points")).toBeTruthy());
    fireEvent.click(screen.getByTestId("bonus-first"));
    expect(screen.queryByLabelText("Points")).toBe(null);
    expect(screen.getByTestId("sort-plain").textContent).toContain("puts the winner's parts first");
  });
});
