import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CardPaymentStatus } from "@/lib/api";
import { cardViewOf } from "@/lib/cardPayment";

// patch-card-payment-screens: the page Amazon sends the buyer back to (/checkout/payment?order=...): paid, declined (try again), being
// confirmed (asks again by itself), opened from "Pay now", and time over.
const m = vi.hoisted(() => ({ status: vi.fn(), start: vi.fn(), cancel: vi.fn(), refreshCart: vi.fn(async () => {}), push: vi.fn(), params: new URLSearchParams("order=LP-1"), user: { current: { id: "u1" } as { id: string } | null } }));
vi.mock("@/components/AuthProvider", () => ({ useAuth: () => ({ user: m.user.current, isLoading: false }), getAuthToken: () => (m.user.current ? "tok" : null) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => m.params, usePathname: () => "/checkout/payment" }));
vi.mock("@/lib/api", () => ({ fetchCardPaymentStatus: (...a: unknown[]) => m.status(...a), startCardPayment: (...a: unknown[]) => m.start(...a), cancelCardPayment: (...a: unknown[]) => m.cancel(...a) }));
vi.mock("@/components/CartProvider", () => ({ useCart: () => ({ refreshCart: m.refreshCart }) }));
vi.mock("@/components/useLocRouter", () => ({ useLocRouter: () => ({ push: m.push, replace: vi.fn() }) }));
import { LangProvider } from "@/components/LangProvider";
import CardPaymentPage from "./checkout/payment/page";

const NOW = Date.now();
const st = (payment: Partial<NonNullable<CardPaymentStatus["payment"]>> | null, status = "to_pay"): CardPaymentStatus => ({
  orderId: "LP-1", total: 48, currencyCode: "USD", status, serverTime: new Date(NOW).toISOString(),
  payment: payment === null ? null : { method: "card", status: "awaiting", dueAt: new Date(NOW + 20 * 60000).toISOString(), paidAt: null, card: null, lastError: null, ...payment },
});
const show = (lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}><CardPaymentPage /></LangProvider>);
beforeEach(() => { m.status.mockReset(); m.start.mockReset(); m.cancel.mockReset(); m.refreshCart.mockClear(); m.push.mockReset(); m.params = new URLSearchParams("order=LP-1"); m.user.current = { id: "u1" }; });

describe("card payment state", () => {
  it("reads every state", () => {
    expect(cardViewOf(null, NOW)).toBe("loading");
    expect(cardViewOf(st({ status: "paid" }), NOW)).toBe("paid");
    expect(cardViewOf(st({ status: "failed", lastError: "Declined" }), NOW)).toBe("failed");
    expect(cardViewOf(st({}), NOW)).toBe("waiting");
    expect(cardViewOf(st({}), NOW, true)).toBe("topay");
    expect(cardViewOf(st({ dueAt: new Date(NOW - 1000).toISOString() }), NOW)).toBe("over");
    expect(cardViewOf(st({ status: "expired" }), NOW)).toBe("over");
    expect(cardViewOf(st(null, "to_ship"), NOW)).toBe("paid");
  });
});

describe("the payment page", () => {
  it("paid: says so with the card's last digits and links to the order", async () => {
    m.status.mockResolvedValue(st({ status: "paid", card: { brand: "VISA", last4: "4242" } }));
    show();
    expect(await screen.findByText("Payment received")).toBeTruthy();
    expect(screen.getByText(/LP-1 · USD 48.00 · •••• 4242/)).toBeTruthy();
    expect(m.status).toHaveBeenCalledWith("LP-1", { token: "tok", guestEmail: null });
  });
  it("declined: shows the reason and the time left, and Try again goes back to Amazon", async () => {
    m.status.mockResolvedValue(st({ status: "failed", lastError: "Insufficient funds" }));
    m.start.mockResolvedValue("https://api.example/payment/aps/go/r1?k=x");
    const assign = vi.fn(); Object.defineProperty(window, "location", { value: { ...window.location, assign }, writable: true });
    show();
    expect(await screen.findByText("The payment did not go through")).toBeTruthy();
    expect(screen.getByText("Insufficient funds")).toBeTruthy();
    expect(screen.getByTestId("time-left").textContent).toMatch(/held for (19|20):\d\d more/);
    fireEvent.click(screen.getByTestId("pay-again"));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://api.example/payment/aps/go/r1?k=x"));
  });
  it("from Pay now: the order waiting for payment, in Arabic", async () => {
    m.params = new URLSearchParams("order=LP-1&pay=1");
    m.status.mockResolvedValue(st({}));
    show("ar");
    expect(await screen.findByText("هذا الطلب بانتظار الدفع بالبطاقة.")).toBeTruthy();
    expect(screen.getByTestId("pay-again").textContent).toMatch(/ادفع الآن/);
  });
  it("a guest: the email saved at checkout goes with the check", async () => {
    m.user.current = null;
    sessionStorage.setItem("leap_pay_guest_LP-1", "g@x.t");
    m.status.mockResolvedValue(st({ status: "paid" }));
    show();
    await screen.findByText("Payment received");
    expect(m.status).toHaveBeenCalledWith("LP-1", { token: null, guestEmail: "g@x.t" });
  });
  it("time over: says the order was cancelled", async () => {
    m.status.mockResolvedValue(st({ status: "expired" }, "cancelled"));
    show();
    expect(await screen.findByText("The time to pay is over")).toBeTruthy();
  });
});

describe("while the payment is being confirmed", () => {
  it("asks again by itself until Amazon's answer arrives", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    m.status.mockResolvedValueOnce(st({})).mockResolvedValueOnce(st({})).mockResolvedValue(st({ status: "paid" }));
    show();
    expect(await screen.findByText("Checking your payment…")).toBeTruthy();
    await vi.advanceTimersByTimeAsync(3100);
    await vi.advanceTimersByTimeAsync(3100);
    expect(await screen.findByText("Payment received")).toBeTruthy();
    expect(m.status.mock.calls.length).toBeGreaterThanOrEqual(3);
    vi.useRealTimers();
  });
});

describe("Cancel and back to basket (patch-card-basket)", () => {
  it("declined: the basket is kept, and cancelling ends the order and opens the basket", async () => {
    m.status.mockResolvedValue(st({ status: "failed", lastError: "Declined" }));
    m.cancel.mockResolvedValue(undefined);
    show();
    expect(await screen.findByTestId("basket-kept")).toBeTruthy();
    fireEvent.click(screen.getByTestId("cancel-back"));
    expect(await screen.findByText("Back to your basket")).toBeTruthy();
    expect(m.cancel).toHaveBeenCalledWith("LP-1", { token: "tok", guestEmail: null });
    expect(m.refreshCart).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("go-basket"));
    expect(m.push).toHaveBeenCalledWith("/cart");
  });
  it("it turned out paid: shows Payment received instead", async () => {
    m.status.mockResolvedValueOnce(st({})).mockResolvedValue(st({ status: "paid" }));
    m.cancel.mockRejectedValue(Object.assign(new Error("This order is already paid."), { code: "payment_paid" }));
    m.params = new URLSearchParams("order=LP-1&pay=1");
    show();
    fireEvent.click(await screen.findByTestId("cancel-back"));
    expect(await screen.findByText("Payment received")).toBeTruthy();
    await waitFor(() => expect(m.refreshCart).toHaveBeenCalled());      // a paid order's lines leave the basket
  });
  it("Amazon could not be asked: says so and cancels nothing", async () => {
    m.status.mockResolvedValue(st({}));
    m.params = new URLSearchParams("order=LP-1&pay=1");
    m.cancel.mockRejectedValue(Object.assign(new Error("We could not check the payment with Amazon right now. Please try again in a minute."), { code: "payment_check_later" }));
    show();
    fireEvent.click(await screen.findByTestId("cancel-back"));
    expect(await screen.findByText(/try again in a minute/)).toBeTruthy();
    expect(screen.queryByText("Back to your basket")).toBeNull();
  });
});
