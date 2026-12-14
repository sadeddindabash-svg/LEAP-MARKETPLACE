// patch-supplier-note-translated: the supplier reads Leap's note in their language, Leap's original under it
import React from "react";
import { render, screen } from "@testing-library/react";
import { LangContext } from "./langContext";
import ApplicationBanner from "./ApplicationBanner";

const app = (extra) => ({ status: "more_info", reviewMessage: "Please send a clearer licence photo.", reviewedAt: "2026-12-14", email: "a@b.c", hasPayoutMethod: false, productCount: 0, documents: { sent: 3, required: 5, missing: [] }, ...extra });
const mount = (a, lang = "zh") => {
  global.fetch = vi.fn(async () => new Response(JSON.stringify(a), { status: 200, headers: { "Content-Type": "application/json" } }));
  return render(<LangContext.Provider value={{ lang }}><ApplicationBanner status="more_info" onGo={() => {}} /></LangContext.Provider>);
};
describe("Leap's note in the supplier's language", () => {
  it("CRITICAL: the Chinese first, the English original under it", async () => {
    mount(app({ reviewMessageLocal: "请发送更清晰的营业执照照片。" }));
    const m = await screen.findByTestId("application-message");
    expect(m.textContent.startsWith("请发送更清晰的营业执照照片。")).toBe(true);
    expect(screen.getByTestId("application-message-original").textContent).toBe("Leap 原文（英文）: Please send a clearer licence photo.");
  });
  it("no translation: the note as written, nothing under it", async () => {
    mount(app({ reviewMessageLocal: null }));
    expect((await screen.findByTestId("application-message")).textContent).toBe("Please send a clearer licence photo.");
    expect(screen.queryByTestId("application-message-original")).toBeNull();
  });
});
