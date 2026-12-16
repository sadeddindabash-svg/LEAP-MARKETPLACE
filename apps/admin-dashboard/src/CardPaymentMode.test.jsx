// patch-card-payment-test: Payment providers > Amazon Payment Services > who can pay by card
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CardPaymentMode from "./CardPaymentMode";

let calls, state;
beforeEach(() => {
  calls = [];
  state = { mode: "off", testEmails: [], testBuyers: [], serverOnline: false, minutes: 30, last: [{ orderId: "LP-1", amount: 48, currency: "USD", status: "paid", card: "4242", at: "2026-12-16T08:20:00Z" }] };
  global.fetch = vi.fn(async (url, o = {}) => {
    const body = o.body ? JSON.parse(o.body) : null; calls.push({ method: o.method || "GET", body });
    if (body) state = { ...state, mode: body.mode, testEmails: body.testEmails, testBuyers: body.testEmails.map((e) => ({ email: e, hasAccount: e !== "nobody@x.t" })) };
    return new Response(JSON.stringify(state), { status: 200, headers: { "Content-Type": "application/json" } });
  });
});

describe("Who can pay by card", () => {
  it("shows the setting and the last payments", async () => {
    render(<CardPaymentMode />);
    expect(await screen.findByTestId("card-mode-off")).toBeTruthy();
    expect(screen.getByTestId("card-mode-off").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("card-tx").textContent).toMatch(/LP-1.*USD 48.00.*Paid/);
    expect(screen.getByTestId("save-card-mode").disabled).toBe(true);
  });
  it("adds test buyers and saves test mode", async () => {
    render(<CardPaymentMode />);
    fireEvent.click(await screen.findByTestId("card-mode-test"));
    fireEvent.change(screen.getByLabelText("Test buyer email"), { target: { value: "Test@Leap.com" } });
    fireEvent.click(screen.getByTestId("add-test-buyer"));
    fireEvent.change(screen.getByLabelText("Test buyer email"), { target: { value: "nobody@x.t" } });
    fireEvent.click(screen.getByTestId("add-test-buyer"));
    expect(screen.getAllByTestId("test-buyer").length).toBe(2);
    fireEvent.click(screen.getByTestId("save-card-mode"));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(calls.find((c) => c.method === "PUT").body).toEqual({ mode: "test", testEmails: ["test@leap.com", "nobody@x.t"] });
    expect(await screen.findByText("no buyer account with this email")).toBeTruthy();
  });
  it("refuses a bad email and warns about live", async () => {
    render(<CardPaymentMode />);
    fireEvent.change(await screen.findByLabelText("Test buyer email"), { target: { value: "bad" } });
    fireEvent.click(screen.getByTestId("add-test-buyer"));
    expect(screen.getByRole("alert").textContent).toMatch(/valid email/);
    fireEvent.click(screen.getByTestId("card-mode-live"));
    expect(screen.getByText(/Live charges real cards/)).toBeTruthy();
  });
});
