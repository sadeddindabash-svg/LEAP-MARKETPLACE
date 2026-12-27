// patch-fast-delivery: Add to cart follows the "⚡ Faster delivery" switch (its price and the basket's choice)
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
const m = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock("@/components/CartProvider", () => ({ useCart: () => ({ addItem: m.add }) }));
import { AddToCartButton } from "./AddToCartButton";
import { LangProvider } from "./LangProvider";
import { setFastOn } from "./FastDelivery";

const main = () => screen.getAllByRole("button").at(-1)!;
beforeEach(() => { m.add.mockReset(); m.add.mockResolvedValue(undefined); act(() => setFastOn("p9", false)); });

describe("Add to cart with faster delivery", () => {
  it("CRITICAL: off: the normal price, added with faster off; on: the price with the extra, added with it on", async () => {
    render(<LangProvider lang="en"><AddToCartButton productId="p9" inStock unitPrice={126} fastOffer={{ extraUsd: 18, days: 5 }} /></LangProvider>);
    expect(main().textContent).toMatch(/\$126/);
    act(() => setFastOn("p9", true));
    expect(main().textContent).toMatch(/\$144/);
    act(() => setFastOn("p9", false));
    expect(main().textContent).toMatch(/\$126/);
    fireEvent.click(main());
    await waitFor(() => expect(m.add).toHaveBeenCalledWith("p9", 1, false));
  });
  it("on: the part goes into the basket with faster delivery on", async () => {
    act(() => setFastOn("p9", true));
    render(<LangProvider lang="en"><AddToCartButton productId="p9" inStock unitPrice={126} fastOffer={{ extraUsd: 18, days: 5 }} /></LangProvider>);
    fireEvent.click(main());
    await waitFor(() => expect(m.add).toHaveBeenCalledWith("p9", 1, true));
  });
});
