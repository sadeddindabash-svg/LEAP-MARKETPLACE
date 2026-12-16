// patch-supplier-delete-products
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import DeleteProductsDialog from "./DeleteProductsDialog";
import { LangContext } from "./langContext";
const en = (el) => <LangContext.Provider value={{ lang: "en" }}>{el}</LangContext.Provider>;

afterEach(() => { vi.unstubAllGlobals(); });
const plan = { deletable: [{ id: "a", name: "Brake pads", keepsHistory: false }, { id: "b", name: "Oil filter", keepsHistory: true }], held: [{ id: "c", name: "Tail light", orders: [{ orderId: "LP-1", stage: "to ship" }] }], missing: [] };
describe("Supplier: delete products from Bulk edit", () => {
  it("shows the three groups and deletes only the ones that can go, after the tick", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, opts) => { calls.push([url, JSON.parse(opts.body)]); return { ok: true, status: 200, json: async () => (/delete-check$/.test(url) ? plan : { deleted: [{ id: "a" }, { id: "b" }], kept: [], missing: [] }) }; }));
    const done = vi.fn();
    render(en(<DeleteProductsDialog productIds={["a", "b", "c"]} onClose={() => {}} onDeleted={done} />));
    await screen.findByTestId("delete-gone");
    expect(screen.getByTestId("delete-gone").textContent).toContain("Brake pads");
    expect(screen.getByTestId("delete-retire").textContent).toContain("Oil filter");
    expect(screen.getByTestId("delete-held").textContent).toMatch(/Tail light.*LP-1/);
    const btn = screen.getByTestId("delete-confirm");
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe("Delete 2");
    fireEvent.click(screen.getByTestId("delete-understand"));
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(calls[0][0]).toMatch(/\/supplier\/me\/products\/delete-check$/);
    expect(calls[1][0]).toMatch(/\/supplier\/me\/products\/delete$/);
    expect(calls[1][1]).toEqual({ ids: ["a", "b"], confirm: true });
  });
  it("when nothing can be deleted there is only Close", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ deletable: [], held: plan.held, missing: [] }) })));
    render(en(<DeleteProductsDialog productIds={["c"]} onClose={() => {}} onDeleted={() => {}} />));
    await screen.findByTestId("delete-held");
    expect(screen.queryByTestId("delete-confirm")).toBeNull();
    expect(screen.getByText("Close")).toBeTruthy();
  });
  it("shows the server's refusal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: "Leap has not allowed deleting products for your shop." }) })));
    render(en(<DeleteProductsDialog productIds={["a"]} onClose={() => {}} onDeleted={() => {}} />));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not allowed/);
  });
});
