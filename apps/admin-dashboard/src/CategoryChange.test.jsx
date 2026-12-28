// patch-category-change: the category and part always show in the review window, and "Change" corrects them even when already chosen
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReviewClassify } from "./ModerationExtras";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d) => ({ ok: true, status: 200, json: async () => d });
const m = { id: "p1", missing: [], category: "c_body", categoryName: "Body", part: "Bumper Cover" };
function api(calls) {
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body]);
    if (u.endsWith("/catalog/categories")) return Promise.resolve(ok([{ id: "c_body", nameEn: "Body" }, { id: "c_lighting", nameEn: "Lighting" }]));
    if (u.endsWith("/categories/c_body/parts")) return Promise.resolve(ok([{ id: 1, nameEn: "Bumper Cover" }, { id: 2, nameEn: "Rear Bumper Skin" }]));
    if (u.endsWith("/categories/c_lighting/parts")) return Promise.resolve(ok([{ id: 3, nameEn: "Fog Lamp Assembly" }]));
    if (u.includes("moderation-suggest")) return Promise.resolve(ok({ state: "found", category: "c_body", categoryName: "Body", part: "Rear Bumper Skin", candidates: [] }));
    if (u.includes("moderation-classify")) { const b = JSON.parse(o.body); return Promise.resolve(ok({ ok: true, category: b.category, part: b.part, missing: [] })); }
    return Promise.resolve(ok({}));
  });
}

describe("Admin: change the category and part the supplier or Leap chose", () => {
  it("CRITICAL: shows what is set, Change opens the lists, Save sends the new part, and Leap learns it", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    const onChanged = vi.fn();
    render(<ReviewClassify m={m} onChanged={onChanged} onAsk={() => {}} />);
    expect(screen.getByTestId("class-path").textContent).toBe("Body › Bumper Cover");
    expect(screen.getByTestId("class-by").textContent).toBe("set by the supplier or Leap");
    expect(calls.length).toBe(0);
    fireEvent.click(screen.getByTestId("class-change"));
    await waitFor(() => expect(screen.getByRole("option", { name: "Rear Bumper Skin" })).toBeTruthy());
    expect(screen.getByLabelText("Category").value).toBe("c_body");
    expect(screen.getByLabelText("Part").value).toBe("Bumper Cover");
    fireEvent.change(screen.getByLabelText("Part"), { target: { value: "Rear Bumper Skin" } });
    expect(calls.some((c) => c[1].includes("classify"))).toBe(false);
    fireEvent.click(screen.getByTestId("class-save"));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith({ category: "c_body", part: "Rear Bumper Skin", categoryName: "Body", missing: [] }));
    expect(JSON.parse(calls.find((c) => c[1].includes("classify"))[2])).toEqual({ category: "c_body", part: "Rear Bumper Skin" });
    await waitFor(() => expect(screen.getByTestId("class-path").textContent).toBe("Body › Rear Bumper Skin"));
    expect(screen.getByTestId("class-by").textContent).toBe("changed by you");
    expect(screen.getByTestId("class-learned")).toBeTruthy();
  });
  it("another category: the part list follows; Save waits for a part; Cancel keeps it as it was", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    render(<ReviewClassify m={m} onChanged={() => {}} onAsk={() => {}} />);
    fireEvent.click(screen.getByTestId("class-change"));
    await waitFor(() => expect(screen.getByRole("option", { name: "Lighting" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "c_lighting" } });
    await waitFor(() => expect(screen.getByRole("option", { name: "Fog Lamp Assembly" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Part"), { target: { value: "" } });
    expect(screen.getByTestId("class-save").disabled).toBe(true);
    fireEvent.click(screen.getByTestId("class-cancel"));
    expect(screen.getByTestId("class-path").textContent).toBe("Body › Bumper Cover");
    expect(calls.some((c) => c[1].includes("classify"))).toBe(false);
  });
  it("Leap's suggestion saves at once from Change too", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    const onChanged = vi.fn();
    render(<ReviewClassify m={m} onChanged={onChanged} onAsk={() => {}} />);
    fireEvent.click(screen.getByTestId("class-change"));
    await waitFor(() => expect(screen.getByTestId("review-guess")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Use this/ }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ category: "c_body", part: "Rear Bumper Skin" })));
  });
  it("a spot check (already live) shows nothing here; a product missing its part shows the lists as before", () => {
    vi.stubGlobal("fetch", api([]));
    const { container, rerender } = render(<ReviewClassify m={{ ...m, spotCheck: true }} onChanged={() => {}} onAsk={() => {}} />);
    expect(container.textContent).toBe("");
    rerender(<ReviewClassify m={{ id: "p2", missing: ["part"], category: "c_body", part: null }} onChanged={() => {}} onAsk={() => {}} />);
    expect(screen.queryByTestId("class-change")).toBeNull();
    expect(screen.getByLabelText("Part")).toBeTruthy();
  });
});
