// patch-size-resets-on-class: a new category or part class takes off this product's own size (Undo puts it back)
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("./auth", async (orig) => {
  const real = await orig();
  return {
    ...real,
    fetchAdminProductDetail: vi.fn(async () => ({ id: "p1", name: "Side lamp", nameAr: "", description: "", descriptionAr: "", category: "c_lights", part: "Side Marker Lamp",
      price: 50, currencyCode: "CNY", stockQuantity: 1, lowStockThreshold: 5, weightKg: 3, lengthCm: 50, widthCm: 50, heightCm: 20,
      effectiveShipping: { source: "product", weightKg: 3, lengthCm: 50, widthCm: 50, heightCm: 20 }, images: [], videoUrl: null, fitment: [], status: "active", volumetricDivisor: 5000 })),
    fetchCategories: vi.fn(async () => [{ id: "c_lights", nameEn: "Lights" }, { id: "c_body", nameEn: "Body" }]),
    fetchPartsForCategory: vi.fn(async (c) => (c === "c_lights"
      ? [{ id: 1, nameEn: "Side Marker Lamp", weightKg: 2, lengthCm: 90, widthCm: 30, heightCm: 15 }, { id: 2, nameEn: "Fog Lamp", weightKg: 1, lengthCm: 20, widthCm: 20, heightCm: 10 }]
      : [{ id: 3, nameEn: "Bumper Cover", weightKg: 6.5, lengthCm: 170, widthCm: 50, heightCm: 45 }, { id: 4, nameEn: "No Size Part", weightKg: null, lengthCm: null, widthCm: null, heightCm: null }])),
    fetchVehicleBrands: vi.fn(async () => []), fetchBrands: vi.fn(async () => []),
    fetchMediaRequirements: vi.fn(async () => ({ minPhotos: 1, videoRequired: false, maxSeconds: 8 })),
  };
});
import { ProductEditPage } from "./App";

const val = (l) => screen.getByLabelText(l).value;
const partSel = () => screen.getAllByRole("combobox").find((s) => [...s.options].some((o) => o.value === "Side Marker Lamp" || o.value === "Bumper Cover"));

describe("Product page: a new part class takes off the product's own size", () => {
  it("another part class: the own size is emptied, the new class's size is used; Undo puts the numbers back", async () => {
    render(<ProductEditPage productId="p1" onBack={() => {}} onSessionExpired={() => {}} />);
    await waitFor(() => expect(val("Weight (kg)")).toBe("3"));
    expect(screen.getByText("This product's size")).toBeTruthy();
    fireEvent.change(partSel(), { target: { value: "Fog Lamp" } });
    await waitFor(() => expect(val("Weight (kg)")).toBe(""));
    expect(val("Length (cm)")).toBe("");
    expect(screen.getByText("Using the part's size")).toBeTruthy();
    expect(screen.getByLabelText("Weight (kg)").getAttribute("placeholder")).toBe("1");
    expect(screen.getByTestId("size-reset-note").textContent).toContain("3 kg, 50 × 50 × 20 cm");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(val("Weight (kg)")).toBe("3");
    expect(val("Height (cm)")).toBe("20");
    expect(screen.queryByTestId("size-reset-note")).toBeNull();
    expect(screen.getByText("This product's size")).toBeTruthy();
  });
  it("another category: the own size is emptied too", async () => {
    render(<ProductEditPage productId="p1" onBack={() => {}} onSessionExpired={() => {}} />);
    await waitFor(() => expect(val("Weight (kg)")).toBe("3"));
    const catSel = screen.getAllByRole("combobox").find((s) => [...s.options].some((o) => o.value === "c_body"));
    fireEvent.change(catSel, { target: { value: "c_body" } });
    await waitFor(() => expect(val("Weight (kg)")).toBe(""));
    fireEvent.change(partSel(), { target: { value: "Bumper Cover" } });
    await waitFor(() => expect(screen.getByLabelText("Weight (kg)").getAttribute("placeholder")).toBe("6.5"));
    expect(screen.getByText("Using the part's size")).toBeTruthy();
  });
});
