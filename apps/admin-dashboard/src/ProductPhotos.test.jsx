// patch-product-photos; patch-photo-backgrounds: every photo is checked, with a background chosen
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
    expect(screen.getByTestId("photo-rules-plain").textContent).toContain("for a #DDE1E6 background or one from the library, the part filling 84%, with a soft shadow");
    expect(screen.getByTestId("photo-rules-plain").textContent).toContain("Nothing goes live by itself");
    const save = screen.getByTestId("photo-rules-save"); expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Background #F2F3F5" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Off" })[0]);
    fireEvent.change(screen.getByLabelText("Part size"), { target: { value: "80" } });
    expect(screen.getByTestId("photo-rules-plain").textContent).toContain("for a #F2F3F5 background or one from the library, the part filling 80%.");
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
  const ITEM = { id: 7, productName: "Rear hub", supplierName: "LAP", oe: "123", originalUrl: "/uploads/a.webp", improvedUrl: "/uploads/b.webp", ownBgUrl: "/uploads/o.webp", cutoutUrl: "/uploads/c.webp",
    suggested: [21], returned: true, notes: ["writing on the part"], width: 532, height: 562, uses: 1 };
  const BGS = [{ id: 21, name: "Concrete", url: "/uploads/k.webp" }, { id: 22, name: "Oak", url: "/uploads/w.webp" }];
  const mock = (calls, items = [ITEM]) => vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => {
    calls.push([url, opts]);
    if (opts.method === "POST") return ok({ ok: true });
    if (/\/preview\?/.test(url)) return { ok: true, status: 200, blob: async () => new Blob(["x"]) };
    return ok({ items, backgrounds: BGS });
  }));
  it("shows three pictures; approving with the original background sends background: own and removes the card", async () => {
    const calls = []; mock(calls);
    render(<PhotosToCheck />);
    await screen.findByTestId("photo-check-card");
    expect(screen.getByText(/Is it really on the part/)).toBeTruthy();
    expect(screen.getByText("Was approved by Leap")).toBeTruthy();
    expect(screen.getByAltText(/Supplier's photo/).getAttribute("src")).toMatch(/\/uploads\/a\.webp$/);
    expect(screen.getByAltText(/What buyers will see: original background/).getAttribute("src")).toMatch(/\/uploads\/o\.webp$/);
    fireEvent.click(screen.getByText("Approve with original background"));
    await screen.findByRole("status");
    expect(screen.queryByTestId("photo-check-card")).toBeNull();
    const post = calls.find(([, o]) => o.method === "POST");
    expect(post[0]).toMatch(/\/product-photos\/admin\/check\/7$/);
    expect(JSON.parse(post[1].body)).toEqual({ action: "approve", background: "own" });
  });
  it("a library background: the preview is asked for, and approving sends its id", async () => {
    const calls = []; mock(calls);
    render(<PhotosToCheck />);
    await screen.findByTestId("photo-check-card");
    expect(screen.queryByTitle("Oak")).toBeNull();      // only the suggested ones, until "All"
    fireEvent.click(screen.getByTitle("Concrete"));
    await waitFor(() => expect(calls.some(([u]) => /\/check\/7\/preview\?background=21$/.test(u))).toBe(true));
    fireEvent.click(screen.getByText("All 2 ›"));
    expect(screen.getByTitle("Oak")).toBeTruthy();
    fireEvent.click(screen.getByText("Approve on Concrete"));
    await screen.findByRole("status");
    expect(JSON.parse(calls.find(([, o]) => o.method === "POST")[1].body)).toEqual({ action: "approve", background: "21" });
  });
  it("no clear cut-out: only its own background; Use supplier's photo sends keep", async () => {
    const calls = []; mock(calls, [{ ...ITEM, cutoutUrl: null, suggested: [], returned: false, notes: ["cut-out not sure: photo only framed"] }]);
    render(<PhotosToCheck />);
    await screen.findByTestId("photo-check-card");
    expect(screen.queryByTitle("Plain grey")).toBeNull(); expect(screen.queryByTitle("Concrete")).toBeNull();
    expect(screen.getByText("Leap not sure")).toBeTruthy();
    fireEvent.click(screen.getByText("Use supplier's photo"));
    await screen.findByRole("status");
    expect(JSON.parse(calls.find(([, o]) => o.method === "POST")[1].body)).toEqual({ action: "keep" });
  });
  it("the mouse on a picture opens a big zoomed copy beside the card (patch-photo-zoom), and leaving closes it", async () => {
    const calls = []; mock(calls);
    render(<PhotosToCheck />);
    await screen.findByTestId("photo-check-card");
    expect(screen.queryByTestId("photo-zoom")).toBeNull();
    const target = screen.getAllByTestId("photo-zoom-target")[0];
    fireEvent.mouseMove(target, { clientX: 10, clientY: 10 });
    const big = screen.getByTestId("photo-zoom");
    expect(big.querySelector("img").getAttribute("src")).toMatch(/\/uploads\/a\.webp$/);
    expect(big.querySelector("img").style.transform).toBe("scale(2)");
    expect(big.textContent).toContain("Supplier's photo");
    fireEvent.mouseLeave(target);
    expect(screen.queryByTestId("photo-zoom")).toBeNull();
  });
});
