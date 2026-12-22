// patch-moderation-everything: the supplier sees a change waiting for Leap, or why Leap said no
import { describe, it, expect } from "vitest";
import { pendingChangeText } from "./ProductBrowser";

describe("Supplier: a change waiting for Leap", () => {
  it("price and category, in Chinese and English", () => {
    const c = { status: "waiting", price: { from: 100, to: 120 }, classification: { from: {}, to: {} } };
    expect(pendingChangeText(c, "en")).toBe("New price ¥120 waits for Leap (buyers see ¥100) · New category and part wait for Leap");
    expect(pendingChangeText(c, "zh")).toContain("新价格 ¥120 待 Leap 批准（买家仍看到 ¥100）");
  });
  it("Leap's no, with the reason", () => {
    expect(pendingChangeText({ status: "rejected", reason: "Too high" }, "en")).toBe("Leap did not approve your change: Too high");
    expect(pendingChangeText(null, "en")).toBe(null);
  });
});
