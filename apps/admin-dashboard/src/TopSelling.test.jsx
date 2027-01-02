// patch-top-selling: Admin > Settings > Top selling
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import TopSellingSection from "./TopSellingSection";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const ok = (d) => ({ ok: true, status: 200, json: async () => d });
const SETTINGS = { showHome: true, showBrand: true, showCar: true, showProduct: true, counts: "blend", period: "30", minSales: 20, showNumberAbove: 50, pinned: [], hidden: [] };
const DATA = (over = {}) => ({
  settings: SETTINGS, countries: [{ iso: "SA", name: "Saudi Arabia", units: 33, score: 400 }, { iso: "JO", name: "Jordan", units: 5, score: 50 }], all: { units: 38, score: 450 },
  preview: { on: true, scope: "ALL", scopeName: null, mode: "popular", shown: true, parts: [{ rank: 1, id: "p1", label: "T5 bumper support · SX5-2803", units: 30, score: 300 }],
    brands: [{ rank: 1, id: "b1", label: "DONGFENG", units: 33, score: 2600 }], models: [{ rank: 1, id: "m1", label: "Forthing T5 EVO", units: 33, score: 2600 }] },
  ...over,
});
function api(calls, data = DATA()) {
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body && JSON.parse(o.body)]);
    if (o.method === "PUT") return Promise.resolve(ok({ settings: { ...SETTINGS, ...JSON.parse(o.body) } }));
    if (u.includes("country=SA")) return Promise.resolve(ok(DATA({ preview: { ...data.preview, scope: "SA", scopeName: "Saudi Arabia", mode: "best" } })));
    return Promise.resolve(ok(data));
  });
}

describe("Admin: Top selling settings", () => {
  it("CRITICAL: switches, counting and numbers are saved together; Save waits for a change", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    render(<TopSellingSection />);
    await screen.findByTestId("top-selling-section");
    expect(screen.getByTestId("ts-save").disabled).toBe(true);
    fireEvent.click(within(screen.getByTestId("ts-showProduct")).getByRole("button", { name: "Off" }));
    fireEvent.click(within(screen.getByTestId("ts-counts")).getByRole("button", { name: "Orders only" }));
    fireEvent.change(screen.getByTestId("ts-min"), { target: { value: "5a0" } });
    fireEvent.click(screen.getByTestId("ts-save"));
    await waitFor(() => expect(calls.some((c) => c[0] === "PUT")).toBe(true));
    const body = calls.find((c) => c[0] === "PUT")[2];
    expect(body).toMatchObject({ showProduct: false, counts: "orders", minSales: 50, showHome: true, period: "30" });
    expect(await screen.findByText(/Saved/)).toBeTruthy();
  });
  it("the preview per country: own list or all countries, and the title", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    render(<TopSellingSection />);
    expect((await screen.findByTestId("ts-scope")).textContent).toContain("The list of all countries.");
    expect(screen.getByTestId("ts-scope").textContent).toContain("Popular now");
    fireEvent.change(screen.getByTestId("ts-country"), { target: { value: "SA" } });
    await waitFor(() => expect(screen.getByTestId("ts-scope").textContent).toContain("Saudi Arabia has its own list."));
    expect(screen.getByTestId("ts-scope").textContent).toContain("Best sellers");
  });
  it("pin and hide from the preview are saved with the settings", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    render(<TopSellingSection />);
    await screen.findByTestId("top-selling-section");
    const brandRow = screen.getAllByTestId("ts-row-brand")[0];
    fireEvent.click(within(brandRow).getByRole("button", { name: "Pin" }));
    const partRow = screen.getAllByTestId("ts-row-part")[0];
    fireEvent.click(within(partRow).getByRole("button", { name: "Hide" }));
    expect(screen.getByText(/Pinned first: Brand DONGFENG/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("ts-save"));
    await waitFor(() => expect(calls.some((c) => c[0] === "PUT")).toBe(true));
    const body = calls.find((c) => c[0] === "PUT")[2];
    expect(body.pinned).toEqual([{ kind: "brand", id: "b1", label: "DONGFENG" }]);
    expect(body.hidden).toEqual([{ kind: "part", id: "p1", label: "T5 bumper support · SX5-2803" }]);
  });
  it("the server's reason shows when it refuses", async () => {
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => Promise.resolve(o.method === "PUT" ? { ok: false, status: 400, json: async () => ({ error: "The fewest sales must be a whole number from 0 to 100000" }) } : ok(DATA()))));
    render(<TopSellingSection />);
    await screen.findByTestId("top-selling-section");
    fireEvent.click(within(screen.getByTestId("ts-period")).getByRole("button", { name: "Week" }));
    fireEvent.click(screen.getByTestId("ts-save"));
    expect((await screen.findByRole("alert")).textContent).toContain("whole number");
  });
});
