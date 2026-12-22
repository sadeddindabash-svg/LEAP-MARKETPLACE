// patch-moderation-guess: close matches from Categories, and adding a missing part from the review window
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReviewClassify } from "./ModerationExtras";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d, status = 200) => ({ ok: status < 300, status, json: async () => d });
const m = { id: "p1", nameZh: "雾灯装饰罩（左侧）", missing: ["category", "part"] };
function api(calls, guess) {
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body]);
    if (u.endsWith("/catalog/categories")) return Promise.resolve(ok([{ id: "c_lighting", nameEn: "Lighting" }]));
    if (u.includes("/parts")) return Promise.resolve(ok([]));
    if (u.includes("moderation-suggest")) return Promise.resolve(ok(guess));
    if (u.includes("moderation-new-part")) { const b = JSON.parse(o.body); return Promise.resolve(ok({ ok: true, category: b.category, part: b.nameEn, missing: [] })); }
    return Promise.resolve(ok({}));
  });
}

describe("Admin: Moderation guesses from Categories", () => {
  it("a close match lists up to 3 parts to check, with their Chinese names", async () => {
    vi.stubGlobal("fetch", api([], { state: "close", words: "雾灯装饰罩", candidates: [
      { category: "c_lighting", categoryName: "Lighting", part: "Fog Lamp Assembly", nameZh: "雾灯总成" },
      { category: "c_engine", categoryName: "Engine", part: "Engine Cover", nameZh: "发动机装饰罩" }] }));
    render(<ReviewClassify m={m} onChanged={() => {}} onAsk={() => {}} />);
    await waitFor(() => expect(screen.getByTestId("review-guess").textContent).toContain("Close match from your Categories, check it:"));
    expect(screen.getByTestId("review-guess").textContent).toContain("Lighting › Fog Lamp Assembly (雾灯总成) · Use this");
    expect(screen.getAllByRole("button", { name: /Use this/ }).length).toBe(2);
  });

  it("add a part: names, sides from the name, weight and size; then it is used", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls, { state: "none", words: "雾灯装饰罩", candidates: [] }));
    const onChanged = vi.fn();
    render(<ReviewClassify m={m} onChanged={onChanged} onAsk={() => {}} />);
    await waitFor(() => expect(screen.getByText("Nothing in your Categories is close to this name.")).toBeTruthy());
    fireEvent.click(screen.getByTestId("add-part-open"));
    await waitFor(() => expect(screen.getByLabelText("Chinese name (Leap finds the part by it)").value).toBe("雾灯装饰罩"));
    expect(screen.getByRole("button", { name: "Left / Right" }).getAttribute("aria-pressed")).toBe("true");
    const save = screen.getByTestId("add-part-save");
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getAllByLabelText("Category")[1], { target: { value: "c_lighting" } });
    fireEvent.change(screen.getByLabelText("English name"), { target: { value: "Fog Light Cover" } });
    fireEvent.change(screen.getByLabelText("Arabic name"), { target: { value: "غطاء مصباح الضباب" } });
    for (const [l, v] of [["Weight (kg)", "0.4"], ["Length (cm)", "30"], ["Width (cm)", "15"], ["Height (cm)", "8"]]) fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith({ category: "c_lighting", part: "Fog Light Cover", missing: [] }));
    const sent = JSON.parse(calls.find((c) => c[1].includes("moderation-new-part"))[2]);
    expect(sent).toEqual({ category: "c_lighting", nameEn: "Fog Light Cover", nameAr: "غطاء مصباح الضباب", nameZh: "雾灯装饰罩", positions: "Left; Right", weightKg: 0.4, lengthCm: 30, widthCm: 15, heightCm: 8 });
    await waitFor(() => expect(screen.getByTestId("review-classify").textContent).toContain("✓ Lighting › Fog Light Cover: nothing is missing"));
  });
});
