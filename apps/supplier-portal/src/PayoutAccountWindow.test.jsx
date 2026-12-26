// patch-payout-window: the payout account window (design B: two tabs for a supplier paid in yuan)
import React, { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
vi.mock("./auth", async (orig) => ({ ...(await orig()), getStoredToken: () => "tok", uploadProductImage: vi.fn(async () => ({ url: "/uploads/qr.png" })) }));
import PayoutAccountWindow from "./PayoutAccountWindow";
import { LangContext } from "./langContext";

function Host({ china = true, onSave = () => {}, onClose = () => {}, error = null }) {
  const [b, setB] = useState(""); const [a, setA] = useState(""); const [h, setH] = useState("");
  const [cn, setCn] = useState({ accountType: "", branchName: "", bankCode: "", alipayAccount: "", alipayName: "", alipayQrUrl: "" });
  return <LangContext.Provider value={{ lang: "en", t: {} }}><PayoutAccountWindow isNew china={china} bankName={b} setBankName={setB} accountNumber={a} setAccountNumber={setA} accountHolderName={h} setAccountHolderName={setH} cn={cn} setCn={setCn} errorMessage={error} isSaving={false} onSave={onSave} onClose={onClose} /></LangContext.Provider>;
}

describe("payout account window", () => {
  it("CRITICAL: China: two tabs; bank first, then Next to Alipay, then Save account", () => {
    const onSave = vi.fn();
    render(<Host onSave={onSave} />);
    expect(screen.getByRole("dialog", { name: "Add payout account" })).toBeTruthy();
    expect(screen.getByText("Bank name")).toBeTruthy(); expect(screen.getByText("Account number")).toBeTruthy();
    expect(screen.queryByTestId("payout-alipay-account")).toBeNull();
    fireEvent.click(screen.getByText("对公 · Company account"));
    fireEvent.change(screen.getByTestId("payout-bank-name"), { target: { value: "CMB" } });
    fireEvent.change(screen.getByTestId("payout-account-number"), { target: { value: "6214" } });
    fireEvent.change(screen.getByTestId("payout-holder"), { target: { value: "Lee Yang" } });
    fireEvent.click(screen.getByTestId("payout-next"));
    expect(screen.getByTestId("payout-alipay-account")).toBeTruthy();
    expect(screen.getByTestId("payout-tab-1").textContent).toMatch(/Bank account/);
    fireEvent.click(screen.getByTestId("payout-save"));
    expect(onSave).toHaveBeenCalled();
  });
  it("not paid in yuan: one page, no tabs, no Alipay", () => {
    render(<Host china={false} />);
    expect(screen.queryByTestId("payout-tab-1")).toBeNull();
    expect(screen.queryByText(/Alipay/)).toBeNull();
    expect(screen.getByTestId("payout-save")).toBeTruthy();
  });
  it("Esc and ✕ close it", () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
