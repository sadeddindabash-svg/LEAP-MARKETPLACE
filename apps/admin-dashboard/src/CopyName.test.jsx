// patch-copy-zh-name: copy the product's Chinese name from the review window's title and the Moderation cards
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, cleanup } from "@testing-library/react";
import { CopyName, ModerationCard2, copyText } from "./ModerationBrowse";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const clip = () => { const writeText = vi.fn(async () => {}); Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true }); return writeText; };

describe("Admin: copy the Chinese name", () => {
  it("CRITICAL: the button copies only the name and says Copied, then goes back", async () => {
    const writeText = clip();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<CopyName text=" 后杠导流板 " />);
    fireEvent.click(screen.getByTestId("copy-name"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("后杠导流板"));
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Copied");
    await act(async () => { vi.advanceTimersByTime(2100); });
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("a click on the name copies it too", async () => {
    const writeText = clip();
    render(<CopyName text="前大灯" />);
    fireEvent.click(screen.getByTestId("copy-name-text"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("前大灯"));
  });
  it("without clipboard permission it copies the old way, and says so if that fails too", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => { throw new Error("denied"); }) }, configurable: true });
    document.execCommand = vi.fn(() => true);
    expect(await copyText("中网")).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    document.execCommand = vi.fn(() => false);
    render(<CopyName text="中网" />);
    fireEvent.click(screen.getByTestId("copy-name"));
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Select and copy it");
  });
  it("the card has it beside the Chinese name, and copying does not open the review", async () => {
    const writeText = clip();
    const review = vi.fn();
    render(<div onClick={review}><ModerationCard2 m={{ id: "p1", nameZh: "后杠导流板", name: "Rear spoiler", images: [], missing: [], submittedAt: new Date().toISOString() }} apiBase="" onReview={review} /></div>);
    fireEvent.click(screen.getByTestId("copy-name"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("后杠导流板"));
    expect(review).not.toHaveBeenCalled();
  });
  it("no Chinese name: no button", () => {
    render(<ModerationCard2 m={{ id: "p2", nameZh: "", name: "Rear spoiler", images: [], missing: [], submittedAt: new Date().toISOString() }} apiBase="" />);
    expect(screen.queryByTestId("copy-name")).toBeNull();
    expect(screen.getByText("Rear spoiler")).toBeTruthy();
  });
});
