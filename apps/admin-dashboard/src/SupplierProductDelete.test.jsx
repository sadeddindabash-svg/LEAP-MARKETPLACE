// patch-supplier-delete-products
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SupplierProductDelete from "./SupplierProductDelete";

afterEach(() => { vi.restoreAllMocks(); });
describe("Admin: may this supplier delete its products", () => {
  it("starts off and turns on through the API", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, opts) => { calls.push([url, opts]); return { ok: true, status: 200, json: async () => ({ canDeleteProducts: JSON.parse(opts.body).allowed }) }; }));
    const changed = vi.fn();
    render(<SupplierProductDelete supplierId="s 1" initial={false} onChanged={changed} />);
    const sw = screen.getByTestId("product-delete-switch");
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/Off: no Delete button/)).toBeTruthy();
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("true"));
    expect(calls[0][0]).toMatch(/\/supplier\/s%201\/product-delete$/);
    expect(calls[0][1].method).toBe("PATCH");
    expect(JSON.parse(calls[0][1].body)).toEqual({ allowed: true });
    expect(changed).toHaveBeenCalledWith(true);
  });
  it("shows the error and keeps the switch when the API refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ error: "Supplier not found" }) })));
    render(<SupplierProductDelete supplierId="x" initial={true} />);
    fireEvent.click(screen.getByTestId("product-delete-switch"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Supplier not found"));
    expect(screen.getByTestId("product-delete-switch").getAttribute("aria-checked")).toBe("true");
  });
});
