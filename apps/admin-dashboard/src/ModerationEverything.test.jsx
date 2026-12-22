// patch-moderation-everything: Moderation > what is missing, Ask the supplier, Asked, Changes
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ModerationFilters, moderationFilter, ModerationTags, MissingBox, AskDialog, AskedList, ChangesList } from "./ModerationExtras";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
const Q = [
  { id: "a", nameZh: "刹车盘", supplierName: "S1", missing: [] },
  { id: "b", nameZh: "减震器", supplierName: "S1", missing: ["category", "part", "photos"] },
  { id: "c", nameZh: "滤清器", supplierName: "S2", missing: [], supplierAnswered: true },
];

describe("Admin: Moderation for every product", () => {
  it("filters: all, complete, missing, supplier answered", () => {
    expect(moderationFilter(Q, "complete").map((m) => m.id)).toEqual(["a", "c"]);
    expect(moderationFilter(Q, "missing").map((m) => m.id)).toEqual(["b"]);
    expect(moderationFilter(Q, "answered").map((m) => m.id)).toEqual(["c"]);
    const onChange = vi.fn();
    render(<ModerationFilters queue={Q} value="all" onChange={onChange} />);
    expect(screen.getByTestId("moderation-filter-missing").textContent).toBe("Missing something (1)");
    fireEvent.click(screen.getByTestId("moderation-filter-answered"));
    expect(onChange).toHaveBeenCalledWith("answered");
    render(<ModerationTags m={Q[2]} />);
    expect(screen.getByTestId("supplier-answered")).toBeTruthy();
  });

  it("the missing box: says what, fills category and part, opens Ask", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => {
      calls.push([o.method || "GET", u, o.body]);
      if (u.endsWith("/catalog/categories")) return Promise.resolve(ok([{ id: "c_engine", nameEn: "Engine" }]));
      if (u.endsWith("/catalog/categories/c_engine/parts")) return Promise.resolve(ok([{ id: 1, nameEn: "Short Block" }]));
      if (u.includes("/moderation-classify")) return Promise.resolve(ok({ ok: true, category: "c_engine", part: "Short Block", missing: ["photos"] }));
      return Promise.resolve(ok({}));
    }));
    const onChanged = vi.fn(); const onAsk = vi.fn();
    render(<MissingBox m={Q[1]} onChanged={onChanged} onAsk={onAsk} />);
    expect(screen.getByTestId("missing-box").textContent).toContain("Missing: Category, Part, Photos");
    fireEvent.click(screen.getByTestId("ask-supplier"));
    expect(onAsk).toHaveBeenCalledWith(Q[1]);
    fireEvent.click(screen.getByTestId("fill-class"));
    await waitFor(() => expect(screen.getByRole("option", { name: "Engine" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "c_engine" } });
    await waitFor(() => expect(screen.getByRole("option", { name: "Short Block" })).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Part"), { target: { value: "Short Block" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith({ category: "c_engine", part: "Short Block", missing: ["photos"] }));
    const sent = calls.find((c) => c[1].includes("moderation-classify"));
    expect(sent[0]).toBe("PATCH"); expect(JSON.parse(sent[2])).toEqual({ category: "c_engine", part: "Short Block" });
  });

  it("nothing missing: no box", () => {
    const { container } = render(<MissingBox m={Q[0]} onChanged={() => {}} onAsk={() => {}} />);
    expect(container.textContent).toBe("");
  });

  it("Ask the supplier: starts with what is missing, needs a note for 'something else', sends", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => { calls.push([o.method, u, o.body]); return Promise.resolve(ok({ ok: true })); }));
    const onDone = vi.fn();
    render(<AskDialog m={Q[1]} onClose={() => {}} onDone={onDone} />);
    expect(screen.getByLabelText("Photos").checked).toBe(true);
    expect(screen.getByLabelText("Category and part").checked).toBe(true);
    expect(screen.getByLabelText("Price").checked).toBe(false);
    fireEvent.click(screen.getByLabelText("Something else"));
    expect(screen.getByTestId("ask-send").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Note for the supplier"), { target: { value: "The box label too" } });
    fireEvent.click(screen.getByTestId("ask-send"));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith("b"));
    expect(calls[0][0]).toBe("POST"); expect(calls[0][1]).toContain("/catalog/products/b/ask-supplier");
    expect(JSON.parse(calls[0][2])).toEqual({ asks: ["category", "photos", "other"], note: "The box label too" });
  });

  it("Asked: what Leap waits for, Remind", async () => {
    vi.stubGlobal("fetch", vi.fn((u) => Promise.resolve(ok(u.endsWith("/catalog/asked")
      ? { items: [{ id: "b", nameZh: "减震器", oemNumber: "OE1", supplierName: "S1", askedAt: new Date(Date.now() - 3 * 3600000).toISOString(), askedFor: ["photos"], askNote: "Clear ones" }] }
      : { ok: true }))));
    const onCount = vi.fn();
    render(<AskedList onCount={onCount} />);
    await waitFor(() => expect(screen.getByTestId("asked-list").textContent).toContain("asked 3 h ago for photos · “Clear ones”"));
    expect(onCount).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "Remind" }));
    await waitFor(() => expect(screen.getByText("Reminded ✓")).toBeTruthy());
  });

  it("Changes: old -> new price with %, approve, reject needs a reason", async () => {
    let items = [
      { id: 7, productId: "a", nameZh: "刹车盘", oemNumber: "OE2", currencyCode: "CNY", supplierName: "S1", sentAt: new Date().toISOString(), price: { from: 100, to: 120 }, classification: null },
      { id: 8, productId: "c", nameZh: "滤清器", oemNumber: "OE3", currencyCode: "CNY", supplierName: "S2", sentAt: new Date().toISOString(), price: null, classification: { from: { category: "c_engine", part: "Short Block" }, to: { category: "c_engine", part: "Cylinder Block" } } },
    ];
    const calls = [];
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => {
      calls.push([o.method, u, o.body]);
      const m = u.match(/change-requests\/(\d+)\/(approve|reject)/);
      if (m) { items = items.filter((x) => x.id !== Number(m[1])); return Promise.resolve(ok({ ok: true })); }
      return Promise.resolve(ok({ items }));
    }));
    render(<ChangesList />);
    await waitFor(() => expect(screen.getAllByTestId("change-row").length).toBe(2));
    expect(screen.getAllByTestId("change-row")[0].textContent).toContain("+20%");
    expect(screen.getAllByTestId("change-row")[1].textContent).toContain("Cylinder Block");
    fireEvent.click(screen.getAllByTestId("change-approve")[0]);
    await waitFor(() => expect(screen.getAllByTestId("change-row").length).toBe(1));
    fireEvent.click(screen.getByRole("button", { name: "Reject…" }));
    expect(screen.getByRole("button", { name: "Reject" }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Why (sent to the supplier)"), { target: { value: "Wrong part" } });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(screen.getByText("No changes waiting.")).toBeTruthy());
    const rej = calls.find((c) => /reject/.test(c[1]));
    expect(JSON.parse(rej[2])).toEqual({ reason: "Wrong part" });
  });
});
