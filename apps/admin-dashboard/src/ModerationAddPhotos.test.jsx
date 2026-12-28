// patch-moderation-add-photos: the admin adds the photos of a product waiting for review without any
import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReviewClassify, MissingBox } from "./ModerationExtras";

beforeEach(() => { globalThis.URL.createObjectURL = vi.fn(() => "blob:x"); globalThis.URL.revokeObjectURL = vi.fn(); });
afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d, status = 200) => ({ ok: status < 300, status, json: async () => d });
const m = { id: "p9", nameEn: "Fog Light Trim Strip, Right", category: "cat_trm", part: "Fog Light Trim", missing: ["photos"] };
const file = (name) => new File(["x"], name, { type: "image/png" });
function api(calls, { smallName } = {}) {
  let n = 0;
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body]);
    if (u.includes("/uploads/product-image")) {
      const f = o.body.get("image");
      if (f.name === smallName) return Promise.resolve(ok({ error: "Image resolution too low (60x60). Shortest side must be at least 100px." }, 400));
      n += 1; return Promise.resolve(ok({ url: `/uploads/${String(n).padStart(32, "a")}.webp` }, 201));
    }
    if (u.includes("moderation-photos")) { const b = JSON.parse(o.body); return Promise.resolve(ok({ ok: true, images: b.images, missing: [] })); }
    return Promise.resolve(ok({}));
  });
}

describe("Admin: add photos in the review window", () => {
  it("CRITICAL: chooses photos, uploads each as a product photo, keeps the order, saves, and the box turns green with nothing missing", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    const changed = vi.fn();
    render(<ReviewClassify m={m} onChanged={changed} onAsk={() => {}} />);
    expect(screen.getByText("It still needs the photos")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("add-photos-input"), { target: { files: [file("a.png"), file("b.png")] } });
    await waitFor(() => expect(screen.getByTestId("add-photos-save")).not.toBeDisabled());
    expect(calls.filter((c) => c[1].includes("/uploads/product-image?purpose=product")).length).toBe(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Move right" })[0]);      // the second becomes the main photo
    fireEvent.click(screen.getByTestId("add-photos-save"));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    const put = calls.find((c) => c[0] === "PUT");
    expect(put[1]).toContain("/catalog/products/p9/moderation-photos");
    expect(JSON.parse(put[2]).images).toEqual([`/uploads/${"2".padStart(32, "a")}.webp`, `/uploads/${"1".padStart(32, "a")}.webp`]);
    expect(changed.mock.calls[0][0].missing).toEqual([]);
  });

  it("a photo the server refuses shows its reason, and Save stays off until it is removed", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls, { smallName: "tiny.png" }));
    render(<ReviewClassify m={m} onChanged={() => {}} onAsk={() => {}} />);
    fireEvent.change(screen.getByTestId("add-photos-input"), { target: { files: [file("ok.png"), file("tiny.png")] } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Shortest side must be at least 100px"));
    expect(screen.getByTestId("add-photos-save")).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
    await waitFor(() => expect(screen.getByTestId("add-photos-save")).not.toBeDisabled());
  });

  it("the card's missing box offers ＋ Photos only when photos are missing", () => {
    const open = vi.fn();
    const { rerender } = render(<MissingBox m={m} onChanged={() => {}} onAsk={() => {}} onAddPhotos={open} />);
    fireEvent.click(screen.getByTestId("add-photos-open"));
    expect(open).toHaveBeenCalled();
    rerender(<MissingBox m={{ ...m, missing: ["price"] }} onChanged={() => {}} onAsk={() => {}} onAddPhotos={open} />);
    expect(screen.queryByTestId("add-photos-open")).toBeNull();
  });
});
