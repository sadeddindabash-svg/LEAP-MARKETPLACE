// patch-old-customers: Settings > Old LEAP customers
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import OldCustomersSection from "./OldCustomersSection";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d, status = 200) => ({ ok: status < 300, status, json: async () => d });
const preview = {
  summary: { rows: 2523, rowsWithAll4: 1255, merged: 215, customers: 1040, alreadyHere: 3, toImport: 1037, withSeveralAddresses: 92, phoneCodeAdded: 399, checkEmail: 4, withCompany: 25, addressesCut: 6,
    leftOut: { bot: 462, noName: 0, noEmail: 578, noPhone: 208, noAddress: 19, notValid: 1 }, byCountry: { "Saudi Arabia": 428, "United States": 93 } },
  sample: [{ name: "Noura Saleh", company: "Saleh Trading", email: "noura@example.com", phone: "+966509876543", checkEmail: false, address: { street: "Prince Sultan St", city: "Jeddah", country: "Saudi Arabia" }, addresses: 2, mergedRows: 2 }],
  leftOut: [{ row: 5, why: "No email", name: "A", email: "", phone: "1" }],
};
function api(calls) {
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body]);
    if (u.endsWith("/status")) return Promise.resolve(ok({ imported: 0, setPassword: 0, confirmedAddress: 0 }));
    if (u.endsWith("/preview")) return Promise.resolve(ok(preview));
    if (u.endsWith("/import")) return Promise.resolve(ok({ created: 1037, alreadyHere: 3, addresses: 1140 }));
    return Promise.resolve(ok({}));
  });
}

describe("Admin: import old LEAP customers", () => {
  it("CRITICAL: checks the file first, imports only after the tick, and says nobody was emailed", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    render(<OldCustomersSection />);
    const f = new File(["x"], "Contact (res.partner).xlsx");
    fireEvent.change(screen.getByTestId("old-customers-file"), { target: { files: [f] } });
    await waitFor(() => expect(screen.getByText("customers to import")).toBeInTheDocument());
    expect(screen.getByText("1,037")).toBeInTheDocument();
    expect(screen.getByText("Google test shopper (…joonix.net)")).toBeInTheDocument();
    expect(screen.getByText("Noura Saleh")).toBeInTheDocument();
    const imp = screen.getByTestId("old-customers-import");
    expect(imp).toBeDisabled();
    fireEvent.click(screen.getByTestId("old-customers-agree"));
    expect(imp).not.toBeDisabled();
    fireEvent.click(imp);
    await waitFor(() => expect(screen.getByTestId("old-customers-done").textContent).toContain("1,037 customers imported with 1,140 addresses (3 already had an account and were left as they are). Nobody was emailed."));
    const im = calls.find((c) => c[1].endsWith("/import"));
    expect(im[2].get("confirm")).toBe("yes");
  });
});
