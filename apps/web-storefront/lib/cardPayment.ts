import type { CardPaymentStatus } from "./api";

// patch-card-payment-screens: what the card payment page shows for an order's payment state (kept here: a page file may only export the page)
export type CardView = "loading" | "paid" | "failed" | "waiting" | "topay" | "over" | "error";

/** paid / failed (try again) / waiting (being confirmed) / topay (opened from "Pay now", not tried yet) / over (time is up or cancelled) */
export function cardViewOf(s: CardPaymentStatus | null, now: number, fromPayNow = false): CardView {
  if (!s) return "loading";
  if (!s.payment) return s.status === "cancelled" ? "over" : "paid";
  const p = s.payment.status;
  if (p === "paid") return "paid";
  if (p === "expired" || p === "cancelled" || s.status === "cancelled") return "over";
  const due = s.payment.dueAt ? new Date(s.payment.dueAt).getTime() : null;
  if (due !== null && due <= now) return "over";
  if (p === "failed" || s.payment.lastError) return "failed";
  return fromPayNow ? "topay" : "waiting";
}

/** 29:05 */
export const minutesLeft = (ms: number): string => { const sec = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
