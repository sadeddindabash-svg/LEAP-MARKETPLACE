// patch-part-size-follows: on the product page the part's weight and size follow the part chosen
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("./auth", async (orig) => {
  const real = await orig();
  return {
    ...real,
    fetchAdminProductDetail: vi.fn(async () => ({ id: "p1", name: "Side lamp", nameAr: "", description: "", descriptionAr: "", category: "c_lights", part: "Side Marker Lamp",
      price: 50, currencyCode: "CNY", stockQuantity: 1, lowStockThreshold: 5, weightKg: null, lengthCm: null, widthCm: null, heightCm: null,
      effectiveShipping: { source: "part", weightKg: 2, lengthCm: 90, widthCm: 30, heightCm: 15 }, images: [], videoUrl: null, fitment: [], status: "active", volumetricDivisor: 5000 })),
    fetchCategories: vi.fn(async () => [{ id: "c_lights", nameEn: "Lights" }, { id: "c_body", nameEn: "Body" }]),
    fetchPartsForCategory: vi.fn(async (c) => (c === "c_lights"
      ? [{ id: 1, nameEn: "Side Marker Lamp", weightKg: 2, lengthCm: 90, widthCm: 30, heightCm: 15 }, { id: 2, nameEn: "Fog Lamp", weightKg: 1, lengthCm: 20, widthCm: 20, heightCm: 10 }]
      : [{ id: 3, nameEn: "Bumper Cover", weightKg: 6.5, lengthCm: 170, widthCm: 50, heightCm: 45 }, { id: 4, nameEn: "No Size Part", weightKg: null, lengthCm: null, widthCm: null, heightCm: null }])),
    fetchVehicleBrands: vi.fn(async () => []), fetchBrands: vi.fn(async () => []),
    fetchMediaRequirements: vi.fn(async () => ({ minPhotos: 1, videoRequired: false, maxSeconds: 8 })),
  };
});
import { ProductEditPage } from "./App";

const weight = () => screen.getByLabelText("Weight (kg)").getAttribute("placeholder");
const len = () => screen.getByLabelText("Length (cm)").getAttribute("placeholder");

describe("Product page: the part's size follows the part chosen", () => {
  it("another part, then another category: the weight, size and fee weight follow", async () => {
    render(<ProductEditPage productId="p1" onBack={() => {}} onSessionExpired={() => {}} />);
    await waitFor(() => expect(weight()).toBe("2"));
    expect(len()).toBe("90");
    const partSel = () => screen.getAllByRole("combobox").find((s) => [...s.options].some((o) => o.value === "Side Marker Lamp" || o.value === "Bumper Cover"));
    fireEvent.change(partSel(), { target: { value: "Fog Lamp" } });
    await waitFor(() => expect(weight()).toBe("1"));
    expect(len()).toBe("20");
    const catSel = screen.getAllByRole("combobox").find((s) => [...s.options].some((o) => o.value === "c_body"));
    fireEvent.change(catSel, { target: { value: "c_body" } });
    await waitFor(() => expect(partSel()).toBeTruthy());
    expect(screen.getByText("Size missing")).toBeTruthy();      // no part chosen yet
    fireEvent.change(partSel(), { target: { value: "Bumper Cover" } });
    await waitFor(() => expect(weight()).toBe("6.5"));
    expect(len()).toBe("170");
    expect(screen.getByText("Using the part's size")).toBeTruthy();
    expect(document.body.textContent).toContain("76.50 kg");      // 170 x 50 x 45 / 5000
    fireEvent.change(partSel(), { target: { value: "No Size Part" } });
    await waitFor(() => expect(screen.getByText("Size missing")).toBeTruthy());
  });
});
