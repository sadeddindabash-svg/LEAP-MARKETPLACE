// patch-fast-delivery: Delivery Rules › Faster delivery for heavy parts
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
const api = vi.hoisted(() => ({ fetchFastDeliverySettings: vi.fn(), saveFastDeliverySettings: vi.fn() }));
vi.mock("./auth", () => ({ getStoredToken: () => "tok", SessionExpiredError: class extends Error {}, ...api }));
import FastDeliveryCard from "./FastDeliveryCard";

const rules = [
  { id: "a", minWeightKg: 10, maxWeightKg: 20, methodName: "Air express" },
  { id: "b", minWeightKg: 0, maxWeightKg: 10, methodName: "Air express" },
  { id: "c", minWeightKg: 20, maxWeightKg: 30, methodName: "Air economy" },
];
beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });

describe("Faster delivery for heavy parts", () => {
  it("CRITICAL: lighter bands only, the chosen one is shown, and Save sends the band's middle weight", async () => {
    api.fetchFastDeliverySettings.mockResolvedValue({ enabled: false, fromKg: 20, toKg: 30, asKg: 15 });
    api.saveFastDeliverySettings.mockImplementation(async (t, s) => s);
    render(<FastDeliveryCard rules={rules} />);
    await screen.findByTestId("fast-delivery-card");
    expect(screen.getByRole("button", { name: "10–20 kg · Air express" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: /20–30 kg/ })).toBeNull();      // not a lighter band
    expect(screen.getByTestId("fast-delivery-save").disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "On" }));
    fireEvent.click(screen.getByRole("button", { name: "0–10 kg · Air express" }));
    fireEvent.click(screen.getByTestId("fast-delivery-save"));
    await waitFor(() => expect(api.saveFastDeliverySettings).toHaveBeenCalledWith("tok", { enabled: true, fromKg: 20, toKg: 30, asKg: 5 }));
    expect(await screen.findByText("Saved.")).toBeTruthy();
  });
  it("no lighter rule yet: says so", async () => {
    api.fetchFastDeliverySettings.mockResolvedValue({ enabled: false, fromKg: 20, toKg: 30, asKg: 15 });
    render(<FastDeliveryCard rules={[rules[2]]} />);
    expect(await screen.findByText(/No rule for a lighter weight band yet/)).toBeTruthy();
  });
});
