// patch-moderation-classify: the category and part are set in the review window
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReviewClassify } from "./ModerationExtras";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d) => ({ ok: true, status: 200, json: async () => d });
const m = { id: "p1", missing: ["category", "part"] };
function api(calls, guess) {
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body]);
    if (u.endsWith("/catalog/categories")) return Promise.resolve(ok([{ id: "c_lighting", nameEn: "Lighting" }]));
    if (u.endsWith("/categories/c_lighting/parts")) return Promise.resolve(ok([{ id: 1, nameEn: "Fog Lamp Assembly" }]));
    if (u.includes("moderation-suggest")) return Promise.resolve(ok(guess));
    if (u.includes("moderation-classify")) { const b = JSON.parse(o.body); return Promise.resolve(ok({ ok: true, category: b.category, part: b.part, missing: [] })); }
    return Promise.resolve(ok({}));
  });
}

describe("Admin: Moderation review window, category and part", () => {
  it("choosing the part saves both; the box turns green", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls, { state: "none", candidates: [] }));
    const onChanged = vi.fn();
    render(<ReviewClassify m={m} onChanged={onChanged} onAsk={() => {}} />);
    expect(screen.getByTestId("review-classify").textContent).toContain("It still needs a category, a part");
    await waitFor(() => expect(screen.getByRole("option", { name: "Lighting" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "c_lighting" } });
    await waitFor(() => expect(screen.getByRole("option", { name: "Fog Lamp Assembly" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Part"), { target: { value: "Fog Lamp Assembly" } });
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith({ category: "c_lighting", part: "Fog Lamp Assembly", categoryName: "Lighting", missing: [] }));      // patch-category-change: + the category name
    expect(JSON.parse(calls.find((c) => c[1].includes("classify"))[2])).toEqual({ category: "c_lighting", part: "Fog Lamp Assembly" });
  });

  it("Leap's guess: one click saves it", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls, { state: "found", category: "c_lighting", categoryName: "Lighting", part: "Fog Lamp Assembly", candidates: [] }));
    const onChanged = vi.fn();
    render(<ReviewClassify m={m} onChanged={onChanged} onAsk={() => {}} />);
    await waitFor(() => expect(screen.getByTestId("review-guess").textContent).toContain("Lighting › Fog Lamp Assembly · Use this"));
    fireEvent.click(screen.getByRole("button", { name: /Use this/ }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("photos missing: says the supplier must send them, with Ask the supplier", () => {
    vi.stubGlobal("fetch", api([], { state: "none", candidates: [] }));
    const onAsk = vi.fn();
    render(<ReviewClassify m={{ id: "p2", missing: ["photos"] }} onChanged={() => {}} onAsk={onAsk} />);
    expect(screen.getByTestId("review-classify").textContent).toContain("Or let the supplier send the photos.");      // patch-category-change: the wording since patch-moderation-add-photos
    expect(screen.queryByLabelText("Category")).toBe(null);
    fireEvent.click(screen.getByTestId("review-ask"));
    expect(onAsk).toHaveBeenCalled();
  });

  it("nothing missing: nothing shown", () => {
    const { container } = render(<ReviewClassify m={{ id: "p3", missing: [] }} onChanged={() => {}} onAsk={() => {}} />);
    expect(container.textContent).toBe("");
  });
});
