// patch-product-photos
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PhotosToImprove from "./PhotosToImprove";
import { LangContext } from "./langContext";

afterEach(() => { vi.unstubAllGlobals(); });
const en = (el) => <LangContext.Provider value={{ lang: "en" }}>{el}</LangContext.Provider>;
const LIST = { improved: 31, minPx: 200, goodPx: 800, items: [{ id: 5, url: "/uploads/a.webp", width: 150, height: 150, reason: "small", name: "Oil filter", oe: "123" }, { id: 6, url: "/uploads/b.webp", width: 900, height: 900, reason: "asked", name: "Hub", oe: null }] };

describe("Supplier: Products › Photos to improve", () => {
  it("lists the photos and uploads a new one", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => { calls.push([url, opts]); return { ok: true, status: 200, json: async () => (opts.method === "POST" ? { ok: true } : LIST) }; }));
    const changed = vi.fn();
    render(en(<PhotosToImprove onChanged={changed} />));
    expect((await screen.findAllByTestId("photo-improve-card")).length).toBe(2);
    expect(screen.getByText("31")).toBeTruthy();
    expect(screen.getByText(/Leap asks you for another photo/)).toBeTruthy();
    const file = new File(["x"], "p.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getAllByTestId("photo-improve-file")[0], { target: { files: [file] } });
    await screen.findByRole("status");
    expect(screen.getAllByTestId("photo-improve-card").length).toBe(1);
    expect(calls[1][0]).toMatch(/\/product-photos\/supplier\/5\/replace$/);
    expect(calls[1][1].body instanceof FormData).toBe(true);
    expect(changed).toHaveBeenCalled();
  });
  it("explains a photo that is still too small", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => (opts.method === "POST"
      ? { ok: false, status: 400, json: async () => ({ error: "x", code: "too_small", width: 160, height: 120 }) }
      : { ok: true, status: 200, json: async () => LIST })));
    render(en(<PhotosToImprove />));
    await screen.findAllByTestId("photo-improve-card");
    fireEvent.change(screen.getAllByTestId("photo-improve-file")[0], { target: { files: [new File(["x"], "p.jpg", { type: "image/jpeg" })] } });
    expect((await screen.findByRole("alert")).textContent).toBe("This photo is 160 × 120. It must be at least 200 × 200; 800 × 800 or more is best.");
    expect(screen.getAllByTestId("photo-improve-card").length).toBe(2);
  });
});
