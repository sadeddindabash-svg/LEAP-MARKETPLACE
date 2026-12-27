// patch-fast-delivery-screens: the hub sees how each parcel is shipped; faster parcels are marked and go first
import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ShipMethodTag, ShipMethodBanner, fastWaiting } from "./ShipMethod";

describe("shipping method", () => {
  it("CRITICAL: a faster parcel: gold badge with the method, in Chinese and English", () => {
    const s = { fast: true, shipMethod: "Air express", shipMethodZh: "空运快线", status: "received" };
    const { rerender } = render(<ShipMethodTag s={s} lang="zh" />);
    expect(screen.getByTestId("ship-method-tag")).toHaveTextContent("⚡ 加急（买家已付费） · 空运快线 Air express");
    expect(screen.getByTestId("ship-method-tag").dataset.fast).toBe("true");
    rerender(<ShipMethodTag s={s} lang="en" />);
    expect(screen.getByTestId("ship-method-tag")).toHaveTextContent("⚡ Faster (buyer paid) · Air express 空运快线");
  });
  it("a standard parcel: Ship by: method; none: nothing", () => {
    const { rerender, container } = render(<ShipMethodTag s={{ fast: false, shipMethod: "Air economy", shipMethodZh: "空运经济" }} lang="en" />);
    expect(screen.getByTestId("ship-method-tag")).toHaveTextContent("Ship by: Air economy 空运经济");
    rerender(<ShipMethodTag s={{ fast: false, shipMethod: null }} lang="en" />);
    expect(container.textContent).toBe("");
  });
  it("the parcel page banner says not to use the cheaper method", () => {
    render(<ShipMethodBanner shipment={{ fast: true, shipMethod: "Air express", shipMethodZh: "空运快线" }} lang="zh" />);
    expect(screen.getByTestId("ship-method-banner")).toHaveTextContent("不要改用更便宜的方式");
  });
  it("faster parcels still to ship go first; shipped ones not", () => {
    expect(fastWaiting({ fast: true, status: "inspected" })).toBe(true);
    expect(fastWaiting({ fast: true, status: "shipped_to_buyer" })).toBe(false);
    expect(fastWaiting({ fast: false, status: "received" })).toBe(false);
  });
});
