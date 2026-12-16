"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/components/LocLink";
import { getAuthToken, useAuth } from "@/components/AuthProvider";
import { useT } from "@/components/LangProvider";
import { useCart } from "@/components/CartProvider";
import { useLocRouter } from "@/components/useLocRouter";
import { cancelCardPayment, fetchCardPaymentStatus, startCardPayment, type CardPaymentStatus } from "@/lib/api";
import { cardViewOf, minutesLeft as mmss, type CardView } from "@/lib/cardPayment";

// patch-card-payment-screens: the page Amazon Payment Services sends the buyer back to (/checkout/payment?order=...), also opened from
// "Pay now" on an order. It asks the server where the payment stands: paid, declined (try again while the parts are held), still being
// confirmed (checks again every few seconds), or the time to pay is over. Amazon also tells the server directly, so this page only shows it.

const CHECK_MS = 3000;
const CHECK_FOR_MS = 3 * 60 * 1000;

function Payment() {
  const params = useSearchParams();
  const orderId = params.get("order") || "";
  const { user, isLoading } = useAuth();
  const t = useT();
  const [status, setStatus] = useState<CardPaymentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // patch-card-basket: the basket kept its lines; "Cancel and back to basket" ends the unpaid order, and a paid one takes them out
  const { refreshCart } = useCart();
  const router = useLocRouter();
  const [cancelled, setCancelled] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [started] = useState(() => Date.now());
  const [skew, setSkew] = useState(0);      // the server's clock minus this device's, so the time left is right
  const guest = (() => { try { return params.get("guestEmail") || sessionStorage.getItem(`leap_pay_guest_${orderId}`) || null; } catch { return params.get("guestEmail"); } })();
  const who = useCallback(() => ({ token: user ? getAuthToken() : null, guestEmail: user ? null : guest }), [user, guest]);

  const load = useCallback(() => {
    if (!orderId) return Promise.resolve();
    return fetchCardPaymentStatus(orderId, who())
      .then((s) => { setSkew(new Date(s.serverTime).getTime() - Date.now()); setStatus(s); setError(null); })
      .catch((e) => { setError(e instanceof Error ? e.message : ""); });
  }, [orderId, who]);
  useEffect(() => {
    if (isLoading || !orderId) return undefined;
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [isLoading, orderId, load]);
  const view: CardView | "cancelled" = cancelled ? "cancelled" : error && !status ? "error" : cardViewOf(status, now + skew, params.get("pay") === "1");
  useEffect(() => { if (view === "paid") refreshCart().catch(() => {}); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  // still being confirmed: ask again every few seconds (for a few minutes), and keep the time left ticking
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    if (view !== "waiting") return undefined;
    const id = setTimeout(() => { if (Date.now() - started <= CHECK_FOR_MS) load(); }, CHECK_MS);
    return () => clearTimeout(id);
  }, [view, status, load, started]);

  const payAgain = async () => {
    setBusy(true); setError(null);
    try { window.location.assign(await startCardPayment(orderId, who())); } catch (e) { setError(e instanceof Error && e.message ? e.message : t("card_start_error")); setBusy(false); }
  };
  const btn = "inline-flex min-h-12 items-center justify-center rounded-[10px] px-6 font-bold";
  const cancelBack = async () => {
    setBusy(true); setError(null);
    try {
      await cancelCardPayment(orderId, who());
      setCancelled(true); setBusy(false);
      await refreshCart().catch(() => {});
    } catch (e) {
      setBusy(false);
      if ((e as { code?: string }).code === "payment_paid") { load(); return; }      // it went through after all: show it as paid
      setError(e instanceof Error && e.message ? e.message : t("card_start_error"));
    }
  };
  const cancelButton = <button type="button" data-testid="cancel-back" disabled={busy} onClick={cancelBack} className={`${btn} border-[1.5px] border-navy text-navy hover:bg-chalk disabled:opacity-50`}>{t("card_cancel_back")}</button>;
  const keptNote = <p data-testid="basket-kept" className="mx-auto mt-6 max-w-md rounded-[12px] border border-line bg-[#f8fafc] px-4 py-3 text-start text-sm text-ink">🛒 {t("card_basket_kept")}</p>;
  const left = status?.payment?.dueAt ? new Date(status.payment.dueAt).getTime() - (now + skew) : 0;
  const orderHref = `/orders/${encodeURIComponent(orderId)}${!user && guest ? `?guestEmail=${encodeURIComponent(guest)}` : ""}`;
  const amount = status ? `${status.currencyCode || "USD"} ${Number(status.total).toFixed(2)}` : "";
  const icon = (bg: string, fg: string, ch: string) => <div aria-hidden="true" className="mx-auto mb-4 grid size-16 place-items-center rounded-full text-3xl font-black" style={{ background: bg, color: fg }}>{ch}</div>;

  return (
    <div className="mx-auto max-w-xl px-4 py-14 text-center sm:px-8" data-testid="card-payment" data-view={view}>
      {view === "loading" && <p className="text-muted" aria-busy="true">{t("search_loading")}</p>}
      {view === "error" && <p role="alert" className="font-semibold text-[#a12a21]">{error || t("card_start_error")}</p>}
      {view === "paid" && <>
        {icon("#e3f2ea", "#0f6b49", "✓")}
        <h1 className="text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy">{t("card_paid_title")}</h1>
        <p className="mt-2 font-plate text-muted" dir="ltr">{orderId} · {amount}{status?.payment?.card ? ` · •••• ${status.payment.card.last4}` : ""}</p>
        <p className="mt-3 text-ink">{t("card_paid_body")}</p>
        <div className="mt-7"><Link href={orderHref} className={`${btn} bg-navy text-white hover:opacity-90`}>{t("card_see_order")}</Link></div>
      </>}
      {view === "failed" && <>
        {icon("#fbedec", "#a12a21", "✕")}
        <h1 className="text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy">{t("card_failed_title")}</h1>
        {status?.payment?.lastError && <p className="mt-2 text-muted">{status.payment.lastError}</p>}
        <p className="mt-3 text-ink">{t("card_failed_body")}</p>
        <p className="mt-2 font-bold" data-testid="time-left">{t("card_time_left", { time: mmss(left) })}</p>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#a12a21]">{error}</p>}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" data-testid="pay-again" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t("card_taking_you") : `${t("card_try_again")} · ${amount}`}</button>
          {cancelButton}
        </div>
        {keptNote}
      </>}
      {view === "topay" && <>
        {icon("#fdf1d6", "#7a4e00", "💳")}
        <h1 className="text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy">{t("card_order_waiting")}</h1>
        <p className="mt-2 font-plate text-muted" dir="ltr">{orderId} · {amount}</p>
        <p className="mt-2 font-bold" data-testid="time-left">{t("card_time_left", { time: mmss(left) })}</p>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#a12a21]">{error}</p>}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" data-testid="pay-again" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t("card_taking_you") : `${t("card_pay_now")} · ${amount}`}</button>
          {cancelButton}
        </div>
        {keptNote}
      </>}
      {view === "waiting" && <>
        <div aria-hidden="true" className="mx-auto mb-4 size-12 animate-spin rounded-full border-4 border-[#e3ebf5] border-t-navy motion-reduce:animate-none" />
        <h1 className="text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy">{t("card_checking_title")}</h1>
        <p className="mt-3 text-ink" aria-live="polite">{t("card_checking_body")}</p>
        <p className="mt-2 text-sm text-muted" data-testid="time-left">{t("card_time_left", { time: mmss(left) })}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" data-testid="pay-again" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t("card_taking_you") : `${t("card_pay_now")} · ${amount}`}</button>
          {cancelButton}
        </div>
        {keptNote}
      </>}
      {view === "cancelled" && <>
        {icon("#e3f2ea", "#0f6b49", "↺")}
        <h1 className="text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy">{t("card_cancelled_title")}</h1>
        <p className="mt-3 text-ink">{t("card_cancelled_body")}</p>
        <div className="mt-7"><button type="button" data-testid="go-basket" onClick={() => router.push("/cart")} className={`${btn} bg-navy text-white hover:opacity-90`}>{t("card_back_to_cart")}</button></div>
      </>}
      {view === "over" && <>
        {icon("#eef0f3", "#636b78", "⏱")}
        <h1 className="text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy">{t("card_over_title")}</h1>
        <p className="mt-3 text-ink">{t("card_over_body")}</p>
        <div className="mt-7"><Link href="/cart" className={`${btn} bg-navy text-white hover:opacity-90`}>{t("card_back_to_cart")}</Link></div>
      </>}
    </div>
  );
}

export default function CardPaymentPage() {
  return (
    <Suspense fallback={null}>
      <Payment />
    </Suspense>
  );
}
