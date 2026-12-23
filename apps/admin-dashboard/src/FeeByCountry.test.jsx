// patch-fee-by-country: a fee's own value for a supplier country
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FeeByCountry } from "./FeeByCountry";

const countries = [{ isoCode: "CN", name: "China" }, { isoCode: "SA", name: "Saudi Arabia" }, { isoCode: "TR", name: "Turkey" }];
const fee = (by = {}, type = "percentage") => ({ id: "f9", name: "Leap Platform Fee", type, value: 30, byCountry: by });

describe("a fee's value per supplier country", () => {
  it("＋ Different for Saudi Arabia starts at the main value", async () => {
    const onSave = vi.fn(async () => {});
    render(<FeeByCountry fee={fee()} countries={countries} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText("Leap Platform Fee: different for a supplier country"), { target: { value: "SA" } });
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ SA: 30 }));
  });
  it("a chip: change the value, or × to remove it; the others note", async () => {
    const onSave = vi.fn(async () => {});
    render(<FeeByCountry fee={fee({ SA: 40 })} countries={countries} onSave={onSave} />);
    expect(screen.getByText(/every other supplier country: 30 %/)).toBeTruthy();
    const box = screen.getByLabelText("Leap Platform Fee for Saudi Arabia suppliers");
    fireEvent.change(box, { target: { value: "45" } }); fireEvent.blur(box);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ SA: 45 }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Saudi Arabia from Leap Platform Fee" }));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({}));
  });
  it("a wrong value is refused here; a server error is shown", async () => {
    const onSave = vi.fn(async () => { throw new Error("Saudi Arabia: the value must be between 0 and 100"); });
    render(<FeeByCountry fee={fee({ SA: 40 })} countries={countries} onSave={onSave} />);
    const box = screen.getByLabelText("Leap Platform Fee for Saudi Arabia suppliers");
    fireEvent.change(box, { target: { value: "140" } }); fireEvent.blur(box);
    expect(screen.getByRole("alert").textContent).toContain("between 0 and 100");
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove Saudi Arabia from Leap Platform Fee" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("must be between"));
  });
  it("shipping fees have none (they follow Delivery Rules)", () => {
    const { container } = render(<FeeByCountry fee={fee({}, "shipping_rules")} countries={countries} onSave={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });
});
