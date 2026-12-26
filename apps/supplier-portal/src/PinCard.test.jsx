// patch-pin-card: the Verification page shows the pin and map buttons, no outside map window (OpenStreetMap's needs WebGL now)
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
vi.mock("./auth", async (orig) => ({ ...(await orig()), getStoredToken: () => "tok", fetchMyVerification: vi.fn(async () => ({})) }));
import VerificationPage from "./VerificationPage";
import { LangContext } from "./langContext";

describe("the location box", () => {
  it("CRITICAL: a pasted link shows the pin card with Amap / Baidu / Google, and no iframe", async () => {
    const { container } = render(<LangContext.Provider value={{ lang: "en", t: {} }}><VerificationPage /></LangContext.Provider>);
    expect(await screen.findByTestId("map-empty")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Or paste a map link (Amap, Baidu, Google)"), { target: { value: "https://www.google.com/maps/@23.129110,113.264385,17z" } });
    expect((await screen.findByTestId("pin-coords")).textContent).toBe("23.129110, 113.264385");
    const links = screen.getAllByTestId("pin-open").map((a) => a.getAttribute("href"));
    expect(links[0]).toContain("uri.amap.com/marker?position=113.264385,23.12911");
    expect(links[1]).toContain("api.map.baidu.com/marker?location=23.12911,113.264385");
    expect(links[2]).toContain("google.com/maps/search/?api=1&query=23.12911,113.264385");
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.innerHTML).not.toMatch(/openstreetmap/);
  });
});
