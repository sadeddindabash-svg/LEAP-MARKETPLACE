// patch-product-photos
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProductPhotoRules, PhotosToCheck } from "./ProductPhotos";

afterEach(() => { vi.unstubAllGlobals(); });
const RULES = { background: "#DDE1E6", fillPct: 84, shadow: true, nightOnly: true, enlargeCheck: 2.5, tinyPx: 200, remindDays: 7, tell: "weekly", updatedAt: null };
const ok = (data) => ({ ok: true, status: 200, json: async () => data });

describe("Admin: Settings > Product photos", () => {
  it("shows the rules in plain words, saves only after a change, sends every setting", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => {
      calls.push([url, opts]);
      if (/\/overview$/.test(url)) return ok({ counts: { done: 12, check: 3, waiting: 40 }, notScanned: 0, avgSeconds: 4, models: { installed: true, files: [] } });
      if (opts.method === "PUT") return ok({ ...RULES, ...JSON.parse(opts.body), updatedAt: "2026-12-17T10:00:00Z" });
      return ok(RULES);
    }));
    render(<ProductPhotoRules />);
    await screen.findByTestId("product-photo-rules");
    expect(screen.getByTestId("photo-rules-plain").textContent).toContain("#DDE1E6 background, 1000 × 1000, the part filling 84%, with a soft shadow");
    const save = screen.getByTestId("photo-rules-save"); expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Background #F2F3F5" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Off" })[0]);
    fireEvent.change(screen.getByLabelText("Part size"), { target: { value: "80" } });
    expect(screen.getByTestId("photo-rules-plain").textContent).toContain("#F2F3F5 background, 1000 × 1000, the part filling 80%.");
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(calls.some(([, o]) => o.method === "PUT")).toBe(true));
    const sent = JSON.parse(calls.find(([, o]) => o.method === "PUT")[1].body);
    expect(sent).toEqual({ background: "#F2F3F5", fillPct: 80, shadow: false, nightOnly: true, enlargeCheck: 2.5, tinyPx: 200, remindDays: 7, tell: "weekly" });
    await screen.findByText(/Saved\./);
  });
  it("says so when the models are missing", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => (/\/overview$/.test(url) ? ok({ counts: {}, notScanned: 5, models: { installed: false, files: ["isnet-general-use.onnx", "ppocr-det-v3.onnx"] } }) : ok(RULES))));
    render(<ProductPhotoRules />);
    expect((await screen.findByTestId("models-missing")).textContent).toContain("/srv/leap/models/photo");
  });
});

describe("Admin: Products > Photos to check", () => {
  it("approve removes the card and calls the server", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => {
      calls.push([url, opts]);
      if (opts.method === "POST") return ok({ ok: true });
      return ok({ items: [{ id: 7, productName: "Rear hub", supplierName: "LAP", oe: "123", originalUrl: "/uploads/a.webp", improvedUrl: "/uploads/b.webp", notes: ["writing on the part"], width: 532, height: 562, uses: 1 }] });
    }));
    render(<PhotosToCheck />);
    await screen.findByTestId("photo-check-card");
    expect(screen.getByText(/Is it really on the part/)).toBeTruthy();
    fireEvent.click(screen.getByText("Approve"));
    await screen.findByRole("status");
    expect(screen.queryByTestId("photo-check-card")).toBeNull();
    expect(calls[1][0]).toMatch(/\/product-photos\/admin\/check\/7$/);
    expect(JSON.parse(calls[1][1].body)).toEqual({ action: "approve" });
  });
});
