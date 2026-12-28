// patch-moderation-filters: equal cards, the filter panel, sort, saved views and the active filters of Moderation
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ModerationCard2, ModerationFilterPanel, ModerationToolbar, ModerationActiveFilters, tagsOf, noFilter, loadBrowse, saveBrowse } from "./ModerationBrowse";

const base = { id: "p1", nameZh: "后视镜 R", nameEn: "Mirror right", oemNumber: "B-200", supplierName: "Alpha Lamps", submittedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  images: ["/uploads/a.jpg", "/uploads/b.jpg"], videoUrl: null, price: 300, currencyCode: "CNY", category: "cat_mir", categoryName: "Mirrors", part: "Side Mirror Assembly", missing: [], makes: ["Haval"] };
const FACETS = [
  { id: "status", title: "Status", kind: "one", options: [{ value: "ready", label: "Ready to approve", count: 2 }, { value: "missing", label: "Missing something", count: 3 }] },
  { id: "missing", title: "What is missing", kind: "many", options: [{ value: "price", label: "Price", count: 1 }, { value: "photos", label: "Photos", count: 0 }] },
  { id: "side", title: "Side", kind: "many", options: [{ value: "L", label: "Left", count: 1 }, { value: "R", label: "Right", count: 2 }] },
  { id: "supplier", title: "Supplier", kind: "many", options: Array.from({ length: 10 }, (_, i) => ({ value: `s${i}`, label: `Supplier ${i}`, count: i })) },
  { id: "price", title: "Price", kind: "range", min: 12, max: 900 },
];

beforeEach(() => { localStorage.clear(); });

describe("Admin: Moderation card", () => {
  it("CRITICAL: the same height with or without tags and missing items", () => {
    const { container, rerender } = render(<ModerationCard2 m={base} apiBase="" />);
    const h1 = container.querySelector('[data-testid="moderation-card"]').style.height;
    rerender(<ModerationCard2 m={{ ...base, missing: ["price", "photos", "video"], supplierAnswered: { at: 1 }, textsAuto: true, autoProblems: ["Price looks high"], flags: ["New supplier"], textsCopied: { side: "Left" } }} apiBase="" />);
    expect(container.querySelector('[data-testid="moderation-card"]').style.height).toBe(h1);
    rerender(<ModerationCard2 m={base} apiBase="" compact />);
    expect(container.querySelector('[data-testid="moderation-card"]').style.height).not.toBe(h1);
  });
  it("ready: Everything is there and Approve; missing: the list and Fix N missing (both open the review)", () => {
    const review = vi.fn();
    const { rerender } = render(<ModerationCard2 m={base} apiBase="" onReview={review} />);
    expect(screen.getByTestId("card-complete").textContent).toBe("✓ Everything is there");
    fireEvent.click(screen.getByTestId("card-approve"));
    rerender(<ModerationCard2 m={{ ...base, missing: ["price", "video"] }} apiBase="" onReview={review} />);
    expect(screen.getByTestId("card-missing").textContent).toBe("✕ Missing: Price · Video");
    expect(screen.getByTestId("card-fix").textContent).toBe("Fix 2 missing");
    fireEvent.click(screen.getByTestId("card-fix"));
    expect(review).toHaveBeenCalledTimes(2);
  });
  it("shows the English name or says it is missing, the car and side, the price in RMB and the category name", () => {
    const { rerender } = render(<ModerationCard2 m={base} apiBase="" />);
    const card = screen.getByTestId("moderation-card");
    expect(within(card).getByText("Mirror right")).toBeTruthy();
    expect(within(card).getByText("Haval · Right")).toBeTruthy();
    expect(within(card).getByText("300.00 RMB")).toBeTruthy();
    expect(within(card).getByText("Mirrors · Side Mirror Assembly")).toBeTruthy();
    expect(within(card).getByText("3 days")).toBeTruthy();
    rerender(<ModerationCard2 m={{ ...base, nameEn: null, price: null, makes: [] }} apiBase="" />);
    expect(screen.getByText("No English name yet")).toBeTruthy();
    expect(screen.getByText("No price")).toBeTruthy();
    expect(screen.getByText("No car yet · Right")).toBeTruthy();
  });
  it("two tags at most, then +N; the tick selects", () => {
    const toggle = vi.fn();
    render(<ModerationCard2 m={{ ...base, supplierAnswered: { at: 1 }, textsAuto: true, autoProblems: ["A", "B"] }} apiBase="" onToggle={toggle} />);
    expect(tagsOf({ ...base, supplierAnswered: { at: 1 }, textsAuto: true, autoProblems: ["A", "B"] })).toHaveLength(4);
    expect(screen.getByTestId("supplier-answered")).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Select 后视镜 R"));
    expect(toggle).toHaveBeenCalled();
  });
});

describe("Admin: Moderation filters", () => {
  it("CRITICAL: ticks and unticks, a pick-one filter keeps one, counts show", () => {
    const change = vi.fn();
    const { rerender } = render(<ModerationFilterPanel facets={FACETS} value={{}} onChange={change} />);
    expect(within(screen.getByTestId("opt-status-missing")).getByText("3")).toBeTruthy();
    fireEvent.click(within(screen.getByTestId("opt-missing-price")).getByRole("checkbox"));
    expect(change).toHaveBeenLastCalledWith({ missing: ["price"] });
    rerender(<ModerationFilterPanel facets={FACETS} value={{ status: ["ready"] }} onChange={change} />);
    fireEvent.click(within(screen.getByTestId("opt-status-missing")).getByRole("radio"));
    expect(change).toHaveBeenLastCalledWith({ status: ["missing"] });
    fireEvent.click(within(screen.getByTestId("opt-status-ready")).getByRole("radio"));
    expect(change).toHaveBeenLastCalledWith({ status: [] });
  });
  it("closed filters open; one with a choice on is open; the supplier list has a find box", () => {
    render(<ModerationFilterPanel facets={FACETS} value={{ side: ["R"] }} onChange={() => {}} />);
    expect(screen.getByTestId("opt-side-R")).toBeTruthy();
    expect(screen.queryByTestId("opt-supplier-s1")).toBeNull();
    fireEvent.click(screen.getByTestId("filter-supplier"));
    fireEvent.change(screen.getByLabelText("Find a supplier"), { target: { value: "supplier 7" } });
    expect(screen.getByTestId("opt-supplier-s7")).toBeTruthy();
    expect(screen.queryByTestId("opt-supplier-s1")).toBeNull();
  });
  it("price: sent on Enter, emptied removes it", () => {
    const change = vi.fn();
    render(<ModerationFilterPanel facets={FACETS} value={{}} onChange={change} />);
    fireEvent.click(screen.getByTestId("filter-price"));
    fireEvent.change(screen.getByLabelText("Lowest price"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Highest price"), { target: { value: "4x00" } });
    fireEvent.keyDown(screen.getByLabelText("Highest price"), { key: "Enter" });
    expect(change).toHaveBeenLastCalledWith({ priceMin: 50, priceMax: 400 });
  });
  it("active filters: each removable, the search too, Clear all", () => {
    const change = vi.fn(); const clearQ = vi.fn();
    render(<ModerationActiveFilters facets={FACETS} value={{ side: ["L", "R"], priceMin: 10 }} onChange={change} q="fog" onClearSearch={clearQ} matched={3} total={20} />);
    expect(screen.getByTestId("moderation-active").textContent).toContain("3 of 20 match");
    fireEvent.click(screen.getByLabelText("Remove Side: Left"));
    expect(change).toHaveBeenLastCalledWith({ side: ["R"], priceMin: 10 });
    fireEvent.click(screen.getByLabelText("Remove Price 10 to any"));
    expect(change).toHaveBeenLastCalledWith({ side: ["L", "R"] });
    fireEvent.click(screen.getByLabelText("Remove Search: fog"));
    expect(clearQ).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("active-clear"));
    expect(change).toHaveBeenLastCalledWith({});
  });
});

describe("Admin: Moderation sort and saved views", () => {
  it("sort and card size", () => {
    const sort = vi.fn(); const size = vi.fn();
    render(<ModerationToolbar sort="old" onSort={sort} size="big" onSize={size} value={{}} onChange={() => {}} />);
    fireEvent.change(screen.getByTestId("moderation-sort"), { target: { value: "priceHi" } });
    expect(sort).toHaveBeenCalledWith("priceHi");
    fireEvent.click(screen.getByTestId("size-small"));
    expect(size).toHaveBeenCalledWith("small");
  });
  it("Leap's views switch on and off; my view is saved, used and deleted", () => {
    const change = vi.fn();
    const { rerender } = render(<ModerationToolbar sort="old" onSort={() => {}} size="big" onSize={() => {}} value={{}} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "Ready to approve" }));
    expect(change).toHaveBeenLastCalledWith({ status: ["ready"] });
    expect(screen.getByTestId("view-save").disabled).toBe(true);
    rerender(<ModerationToolbar sort="old" onSort={() => {}} size="big" onSize={() => {}} value={{ status: ["ready"] }} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "Ready to approve" }));
    expect(change).toHaveBeenLastCalledWith({});
    rerender(<ModerationToolbar sort="old" onSort={() => {}} size="big" onSize={() => {}} value={{ side: ["L"] }} onChange={change} />);
    fireEvent.click(screen.getByTestId("view-save"));
    fireEvent.change(screen.getByLabelText("Name of the view"), { target: { value: "Left ones" } });
    fireEvent.click(screen.getByTestId("view-save-ok"));
    expect(JSON.parse(localStorage.getItem("leap.moderationViews"))).toEqual([{ name: "Left ones", f: { side: ["L"] } }]);
    rerender(<ModerationToolbar sort="old" onSort={() => {}} size="big" onSize={() => {}} value={{}} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "Left ones" }));
    expect(change).toHaveBeenLastCalledWith({ side: ["L"] });
    fireEvent.click(screen.getByLabelText("Delete the view Left ones"));
    expect(JSON.parse(localStorage.getItem("leap.moderationViews"))).toEqual([]);
  });
  it("the last filters, sort and size are kept; broken saved data is ignored", () => {
    saveBrowse({ f: { side: ["L"] }, sort: "newest", size: "small" });
    expect(loadBrowse()).toEqual({ f: { side: ["L"] }, sort: "newest", size: "small" });
    localStorage.setItem("leap.moderationBrowse", "{bad");
    expect(loadBrowse()).toEqual({ f: {}, sort: "old", size: "big" });
    expect(noFilter({ side: [] })).toBe(true);
    expect(noFilter({ priceMin: 0 })).toBe(false);
  });
});
