// patch-moderation-search: the search box of Moderation
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ModerationSearch, ModerationTags } from "./ModerationExtras";

describe("Admin: Moderation search", () => {
  it("types, clears with ×, and Esc clears", () => {
    const change = vi.fn();
    const { rerender } = render(<ModerationSearch value="" onChange={change} q="" shown={0} total={0} />);
    fireEvent.change(screen.getByTestId("moderation-search-input"), { target: { value: "2803248" } });
    expect(change).toHaveBeenLastCalledWith("2803248");
    rerender(<ModerationSearch value="2803248" onChange={change} q="2803248" shown={1} total={1} />);
    expect(screen.getByTestId("moderation-search-result").textContent).toBe('1 waiting product matches "2803248"');
    fireEvent.click(screen.getByRole("button", { name: "Clear the search" }));
    expect(change).toHaveBeenLastCalledWith("");
    fireEvent.change(screen.getByTestId("moderation-search-input"), { target: { value: "x" } });
    fireEvent.keyDown(screen.getByTestId("moderation-search-input"), { key: "Escape" });
    expect(change).toHaveBeenLastCalledWith("");
  });
  it("says when only the first 100 are shown, and Searching… while it waits", () => {
    const { rerender } = render(<ModerationSearch value="fog" onChange={() => {}} q="fog" shown={100} total={137} />);
    expect(screen.getByTestId("moderation-search-result").textContent).toBe('137 waiting products match "fog" (the first 100 are shown)');
    rerender(<ModerationSearch value="fog l" onChange={() => {}} q="fog" busy shown={100} total={137} />);
    expect(screen.getByTestId("moderation-search-result").textContent).toBe("Searching…");
  });
  it("/ jumps to the box", () => {
    render(<ModerationSearch value="" onChange={() => {}} q="" shown={0} total={0} />);
    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(screen.getByTestId("moderation-search-input"));
  });
  it("a card shows where the search found it", () => {
    render(<ModerationTags m={{ matchedIn: "Part no." }} />);
    expect(screen.getByTestId("matched-in").textContent).toBe("Found in: Part no.");
  });
});
