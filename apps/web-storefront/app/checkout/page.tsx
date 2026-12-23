"use client";

import { useEffect, useRef, useState } from "react";
import SafeImage from "@/components/SafeImage";
import Link from "@/components/LocLink";
import AddressForm from "@/components/AddressFields";
import { getAuthToken, useAuth } from "@/components/AuthProvider";
import { useCart } from "@/components/CartProvider";
import { useCurrency } from "@/components/CurrencyProvider";
import { useLang, useT } from "@/components/LangProvider";
import { Price } from "@/components/Price";
import { ShippingRow } from "@/components/FreeShipping";
import { PartsDiscountRows, YouSaveBox } from "@/components/SavingsSummary";
import { useLocRouter } from "@/components/useLocRouter";
import { track } from "@/lib/analytics";      // patch-seo-launch
import {
  createAddress, deleteAddress, fetchMyAddresses, fetchPaymentMethodsForCountry, fetchShipTogether, placeOrder, startCardPayment, type ShipTogether, resolveImageUrl, type PaymentMethod, type SavedAddress, updateAddress,
} from "@/lib/api";
import { EMAIL_PATTERN, EMPTY_ADDRESS, addressPayload, addressProblem, fieldsOf, type AddressFields } from "@/lib/address";
import { hasMultipleSuppliers, loyaltyBeatsPromo, newIdempotencyKey, overStockItems } from "@/lib/cart";
import { countryName } from "@/lib/countries";
import type { DictKey } from "@/lib/i18n";
import InfoDot from "@/components/InfoDot";      // patch-info-dots
import NotDeliveredItems, { countryLabel } from "@/components/NotDeliveredItems";      // patch-sell-rules

const card = "rounded-[14px] border border-line bg-white p-6";
const input = "min-h-12 w-full rounded-[10px] border-[1.5px] border-[#c5d0d8] bg-white px-3 text-[15px] text-ink";
const PROBLEM_TEXT: Record<string, DictKey> = { fill_every_field: "fill_every_field", country_not_served: "country_not_served", national_address_format: "national_address_format_error" };

// The checkout, in the order the mobile app has it: who is ordering, where it goes, how it will be paid (the payment methods available for that country, as a choice: no payment
// is collected online yet, in the app or here), "wait and ship together" when the cart has several suppliers, the summary with the discount the server applied, then place the order.
// The same order can never be placed twice (a double click or a retry sends the same key, and the server answers with the first order).
export default function CheckoutPage() {
  const { user, isLoading: authLoading } = useAuth();
  // Only the lines ticked in the basket are ordered (with their own discount and shipping fee); the others stay in the basket.
  const { selected: cart, cart: wholeCart, isLoading, selectedSummary: summary, lockPrices, applyPromo, clearAfterOrder, setPriceCountry, removeItem } = useCart();      // patch-sell-rules: + removeItem
  const lang = useLang();
  const t = useT();
  const { format, code: currencyCode } = useCurrency();
  const router = useLocRouter();

  const [guestEmail, setGuestEmail] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[] | null>(null);
  const [selectedId, setSelectedId] = useState<string>("new");                        // a saved address id, or "new"
  const [fields, setFields] = useState<AddressFields>(EMPTY_ADDRESS);
  // patch-hub-checkout-fixes: a saved address is edited right here (✏️), without leaving checkout
  const [editAddr, setEditAddr] = useState<SavedAddress | null>(null);
  // patch-address-limit-box: 3 saved addresses is the most: "add a new address" first opens a box to edit or delete one (on the checkout)
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitAsk, setLimitAsk] = useState<string | null>(null);      // the address whose delete is being confirmed
  const [limitBusy, setLimitBusy] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [limitNote, setLimitNote] = useState<string | null>(null);
  const ADDRESS_MAX = 3;
  const chooseNew = () => {
    if (savedAddresses && savedAddresses.length >= ADDRESS_MAX) { setLimitAsk(null); setLimitError(null); setLimitOpen(true); return; }
    setSelectedId("new");
  };
  const limitDelete = async (a: SavedAddress) => {
    const token = getAuthToken();
    if (!token) return;
    setLimitBusy(true); setLimitError(null);
    try {
      await deleteAddress(token, a.id);
      const list = await fetchMyAddresses(token);
      setSavedAddresses(list);
      setLimitAsk(null);
      if (list.length < ADDRESS_MAX) {      // room again: close the box and open the new-address form straight away
        setLimitOpen(false);
        setSelectedId("new");
        setLimitNote(t("address_deleted"));
        setTimeout(() => setLimitNote(null), 3500);
      }
    } catch (err) {
      setLimitError(err instanceof Error && err.message ? err.message : t("generic_error"));
    } finally {
      setLimitBusy(false);
    }
  };
  useEffect(() => {
    if (!limitOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !limitBusy) setLimitOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [limitOpen, limitBusy]);
  const [editFields, setEditFields] = useState<AddressFields>(EMPTY_ADDRESS);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [saveNew, setSaveNew] = useState(true);
  const [chosenPayment, setChosenPayment] = useState<string | null>(null);
  const [methodsFor, setMethodsFor] = useState<{ country: string; methods: PaymentMethod[] } | null>(null);
  const [waitAll, setWaitAll] = useState(false);
  // patch-checkout-summary-fit: the summary stays in view beside the form only while it is shorter than the screen (a long one scrolls with the page)
  const summaryRef = useRef<HTMLElement | null>(null);
  const [summaryFits, setSummaryFits] = useState(true);
  useEffect(() => {
    const el = summaryRef.current;
    if (!el || typeof window === "undefined") return;
    const check = () => setSummaryFits(el.offsetHeight + 120 < window.innerHeight);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    if (ro) ro.observe(el);
    window.addEventListener("resize", check);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", check); };
  });      // patch-ship-together: the "i" 
  // patch-two-country-orders: "wait and ship together" only when every supplier is in one country
  const [together, setTogether] = useState<{ key: string; info: ShipTogether | null } | null>(null);
  const togetherKey = (cart?.items ?? []).map((i) => i.productId).sort().join(",");
  const [togetherCountry, setTogetherCountry] = useState("");      // patch-ship-together: the delivery country (for the date)
  useEffect(() => {
    if (!togetherKey) return;
    let current = true;
    fetchShipTogether(togetherKey.split(","), togetherCountry).then((info) => { if (current) setTogether({ key: togetherKey, info }); }).catch(() => { if (current) setTogether({ key: togetherKey, info: null }); });
    return () => { current = false; };
  }, [togetherKey, togetherCountry]);
  const shipInfo = together?.key === togetherKey ? together.info : null;
  const [promoInput, setPromoInput] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);
  const lockedOnce = useRef(false);

  // like the app: the prices are held the moment the checkout opens
  useEffect(() => {
    if (lockedOnce.current || !cart || cart.items.length === 0) return;
    lockedOnce.current = true;
    lockPrices();
    track("begin_checkout", { currency: cart.items[0]?.currencyCode, value: cart.items.reduce((s, i) => s + i.price * i.quantity, 0), items: cart.items.map((i) => ({ item_id: i.productId, item_name: i.name, price: i.price, quantity: i.quantity })) });      // patch-seo-launch
  }, [cart, lockPrices]);

  // a signed-in buyer's saved addresses (the default one is picked)
  useEffect(() => {
    if (!user) return;
    const token = getAuthToken();
    if (!token) return;
    let current = true;
    fetchMyAddresses(token).then((list) => {
      if (!current) return;
      setSavedAddresses(list);
      const pick = list.find((a) => a.isDefault) ?? list[0];
      if (pick) setSelectedId(pick.id);
    }).catch(() => { if (current) setSavedAddresses([]); });
    return () => { current = false; };
  }, [user]);

  const startEdit = (a: SavedAddress) => { setEditFields(fieldsOf(a)); setEditError(null); setEditAddr(a); };
  const saveEdit = async () => {
    const token = getAuthToken();
    if (!editAddr || !token) return;
    const problem = addressProblem(editFields, { needLabel: true });
    if (problem) return setEditError(t(PROBLEM_TEXT[problem]));
    setEditBusy(true); setEditError(null);
    try {
      await updateAddress(token, editAddr.id, addressPayload(editFields));
      const list = await fetchMyAddresses(token);
      setSavedAddresses(list); setSelectedId(editAddr.id); setEditAddr(null);
    } catch (err) {
      setEditError(err instanceof Error && err.message ? err.message : t("generic_error"));
    } finally {
      setEditBusy(false);
    }
  };
  const savedPick = user && selectedId !== "new" ? savedAddresses?.find((a) => a.id === selectedId) : undefined;
  const country = savedPick ? savedPick.country : fields.country;
  useEffect(() => { setTogetherCountry(country || ""); }, [country]);      // patch-ship-together

  // the payment methods for the country being delivered to
  useEffect(() => {
    if (!country) return;
    let current = true;
    fetchPaymentMethodsForCountry(country, user ? getAuthToken() : null).then((methods) => { if (current) setMethodsFor({ country, methods }); }).catch(() => { if (current) setMethodsFor({ country, methods: [] }); });      // patch-card-payment-screens: with the sign-in
    return () => { current = false; };
  }, [country, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // patch-checkout-country: the summary shows the prices for the country of the address picked (Saudi Arabia, Jordan...), the same the order is saved at;
  // leaving the checkout gives the basket back its usual country
  useEffect(() => { setPriceCountry(country || null); }, [country, setPriceCountry]);
  useEffect(() => () => setPriceCountry(null), [setPriceCountry]);
  const methods = country && methodsFor?.country === country ? methodsFor.methods : null;      // null = still loading (or no country yet)
  const payment = chosenPayment && methods?.some((m) => m.id === chosenPayment) ? chosenPayment : methods?.[0]?.id ?? null;
  const cardChosen = Boolean(methods?.find((m) => m.id === payment)?.card);      // patch-card-payment-screens: paid now on Amazon's page

  if (isLoading || authLoading) return <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8 text-muted" aria-busy="true">{t("search_loading")}</div>;
  // patch-sell-rules: parts not delivered to the chosen address's country keep the page (to choose another address), but the order waits
  const notDelivered = cart?.notDelivered ?? [];
  if (!cart || (cart.items.length === 0 && notDelivered.length === 0)) {
    const noneTicked = (wholeCart?.items.length ?? 0) > 0;          // the basket has parts, but none is ticked
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-navy">{t("checkout")}</h1>
        <p className="mb-6 mt-3 text-lg text-muted">{noneTicked ? t("cart_none_selected") : t("cart_empty")}</p>
        {noneTicked && <p className="mb-6"><Link href="/cart" className="font-bold text-navy underline underline-offset-4">{t("cart_back_to_basket")}</Link></p>}
        <Link href="/search" className="inline-flex min-h-12 items-center rounded-[10px] bg-signal px-6 font-bold text-on-signal hover:bg-signal-dark">{t("browse_products")}</Link>
      </div>
    );
  }

  const overStock = overStockItems(cart);
  const several = hasMultipleSuppliers(cart);
  const showForm = !user || selectedId === "new" || savedAddresses?.length === 0;

  const applyCode = async () => {
    const code = promoInput.trim();
    if (!code) return;
    setCheckingPromo(true); setPromoError(null);
    try { await applyPromo(code); setPromoInput(""); } catch (e) { setPromoError(e instanceof Error ? e.message : t("generic_error")); } finally { setCheckingPromo(false); }
  };

  const place = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user) {
      if (!guestEmail.trim()) return setError(t("please_enter_email_order"));
      if (!EMAIL_PATTERN.test(guestEmail.trim())) return setError(t("please_enter_valid_email"));
    }
    if (user && !showForm && !savedPick) return setError(t("please_select_address"));
    if (showForm) {
      const problem = addressProblem(fields, { needLabel: false });
      if (problem) return setError(t(PROBLEM_TEXT[problem]));
    }
    if (overStock.length > 0 || notDelivered.length > 0) return;      // patch-sell-rules

    const items = cart.items.map((i) => ({ productId: i.productId, quantity: i.quantity, ...(i.quotation?.id ? { quotationId: i.quotation.id } : {}) }));
    const payload = showForm ? addressPayload(fields) : null;
    const address = payload && { recipientName: payload.recipientName, phone: payload.phone, country: payload.country, city: payload.city, streetAddress: payload.streetAddress };
    keyRef.current ??= newIdempotencyKey();
    // the basket goes with the order, so the order keeps the prices held at checkout (Pricing > Discount rules > Rules)
    const who: { userId?: string; guestEmail?: string; token?: string | null } = user ? { userId: user.id, token: getAuthToken() } : { guestEmail: guestEmail.trim() };      // patch-security-fixes: with the sign-in
    Object.assign(who, { cartId: (wholeCart ?? cart).cartId });
    setPlacing(true);
    try {
      const order = await placeOrder(
        items,
        who,
        savedPick ? { addressId: savedPick.id } : { address: address! },
        cart.appliedPromoCode ?? undefined,
        { waitForAllShipments: waitAll && several && shipInfo?.allowed === true /* patch-ship-together */, idempotencyKey: keyRef.current, lang, displayCurrency: currencyCode, paymentMethod: payment },
      );
      // a new address typed by a signed-in buyer is kept for next time (best effort: the order is already placed)
      const token = getAuthToken();
      if (user && showForm && saveNew && token && payload) await createAddress(token, { ...payload, label: payload.label || t("address_fallback_label") }).catch(() => {});
      track("purchase", { transaction_id: order.id, value: order.total, currency: order.currencyCode, items: cart.items.map((i) => ({ item_id: i.productId, item_name: i.name, price: i.price, quantity: i.quantity })) });      // patch-seo-launch
      // patch-card-payment-screens: a card order is paid now: on to Amazon's page (the result page comes back here after it)
      // patch-card-basket: the basket keeps its lines until Amazon confirms the payment (the server takes them out then)
      if (order.payment?.method === "card") {
        const guest = user ? null : guestEmail.trim();
        try { if (guest) sessionStorage.setItem(`leap_pay_guest_${order.id}`, guest); } catch { /* private mode: the result page asks again */ }
        try {
          const url = await startCardPayment(order.id, { token: user ? getAuthToken() : null, guestEmail: guest });
          window.location.assign(url);
        } catch {
          router.push(`/checkout/payment?order=${encodeURIComponent(order.id)}`);
        }
        return;
      }
      clearAfterOrder(items.map((i) => i.productId));
      router.push(`/checkout/confirmation?orderId=${encodeURIComponent(order.id)}${user ? "" : `&guestEmail=${encodeURIComponent(guestEmail.trim())}`}`);
    } catch (err) {
      if (!(err instanceof TypeError)) keyRef.current = null;                    // the server answered (a refusal): a new attempt is a new order. No answer at all: the retry keeps its key.
      setError(err instanceof Error && err.message ? err.message : t("order_placement_error"));
      setPlacing(false);
    }
  };

  return (
    <form onSubmit={place} noValidate className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      {/* Back to the basket (to change what is in it, or what is ticked): above the title, and again under Place order. */}
      <Link href="/cart" data-testid="back-to-cart-top" className="mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#e6edf2] pe-3 ps-1.5 text-sm font-bold text-navy hover:bg-[#d8e3ea]"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180"><path d="M15 6l-6 6 6 6" /></svg>{t("back_to_cart")}</Link>
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-navy">{t("checkout")}</h1>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid gap-6">
          <section className={card} aria-labelledby={user ? "co-contact" : undefined}>
            {user ? (
              <><h2 id="co-contact" className="mb-1 text-xl font-bold">{t("ordering_as")}</h2><p className="text-muted">{user.email}</p></>
            ) : (
              <>
                <p className="mb-3 text-sm text-muted">{t("guest_checkout_note")}</p>
                <label htmlFor="co-email" className="mb-1.5 block text-[13px] font-bold text-navy">{t("email_for_confirmation")}</label>
                <input id="co-email" type="email" inputMode="email" autoComplete="email" dir="ltr" className={input} value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} />
                <p className="mt-3"><Link href="/login" className="text-sm font-semibold text-navy underline underline-offset-4">{t("have_account_login_instead")}</Link></p>
              </>
            )}
          </section>

          <section className={card} aria-labelledby="co-address">
            <h2 id="co-address" className="mb-4 text-xl font-bold">{t("delivery_address")}</h2>
            {user && savedAddresses && savedAddresses.length > 0 && (
              <div className="mb-4 grid gap-2.5" role="radiogroup" aria-label={t("delivery_address")}>
                {savedAddresses.map((a) => editAddr?.id === a.id ? (
                  <div key={a.id} data-testid="checkout-address-form" className="rounded-xl border-[1.5px] border-navy bg-white p-4">
                    <AddressForm idPrefix="coe" value={editFields} onChange={setEditFields} withLabel disabled={editBusy} />
                    {editError && <p role="alert" className="mt-3 text-sm font-semibold text-[#a12a21]">{editError}</p>}
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button type="button" onClick={saveEdit} disabled={editBusy} className="inline-flex min-h-11 items-center rounded-[10px] bg-signal px-5 font-bold text-on-signal hover:bg-signal-dark disabled:opacity-50">{editBusy ? t("saving") : t("save")}</button>
                      <button type="button" onClick={() => { setEditAddr(null); setEditError(null); }} disabled={editBusy} className="inline-flex min-h-11 items-center rounded-[10px] border-[1.5px] border-navy px-5 font-bold text-navy">{t("cancel")}</button>
                    </div>
                  </div>
                ) : (
                  <label key={a.id} data-testid="checkout-address" className={`flex cursor-pointer items-start gap-3 rounded-xl border-[1.5px] p-3.5 ${selectedId === a.id ? "border-navy bg-[#f4f8fb]" : "border-line"}`}>
                    <input type="radio" name="address" className="mt-1 size-5 accent-[#0b3146]" checked={selectedId === a.id} onChange={() => setSelectedId(a.id)} />
                    {/* patch-hub-checkout-fixes: the whole address shows (phone, district, postcode, national address) */}
                    <span className="min-w-0 flex-1 text-sm leading-6 text-muted">
                      <strong className="flex flex-wrap items-center gap-x-2 text-[15px] text-ink"><bdi>{a.label}</bdi><span aria-hidden="true">·</span><bdi>{a.recipientName}</bdi>{a.isDefault && <span className="rounded-full bg-navy px-2 py-px text-[11px] font-bold text-white">{t("default_label")}</span>}</strong>
                      {a.phone && <span className="block"><bdi dir="ltr">{a.phone}</bdi></span>}
                      <span className="block"><bdi>{[a.streetAddress, a.city, a.state?.trim(), a.postalCode?.trim()].filter(Boolean).join(", ")}</bdi></span>
                      <span className="block">{countryName(lang, a.country)}{a.nationalAddress?.trim() ? <> · <span dir="ltr" className="font-mono text-[12.5px] font-bold text-navy">{a.nationalAddress}</span></> : null}</span>
                    </span>
                    <button type="button" data-testid="checkout-address-edit" aria-label={`${t("edit")}: ${a.label}`} title={t("edit")} disabled={placing} onClick={(e) => { e.preventDefault(); startEdit(a); }}
                      className="flex size-9 flex-none items-center justify-center rounded-lg border border-line bg-white text-navy hover:border-navy disabled:opacity-50">
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                    </button>
                  </label>
                ))}
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] p-3.5 ${selectedId === "new" ? "border-navy bg-[#f4f8fb]" : "border-line"}`}>
                  <input type="radio" name="address" data-testid="checkout-address-new" className="size-5 accent-[#0b3146]" checked={selectedId === "new"} onChange={chooseNew} />{/* patch-address-limit-box */}
                  <span className="font-semibold">{t("use_new_address")}</span>
                </label>
              </div>
            )}
            {user && savedAddresses && savedAddresses.length === 0 && <p className="mb-3 text-sm text-muted">{t("no_saved_addresses")}</p>}
            {limitNote && <p role="status" data-testid="address-limit-note" className="mb-3 rounded-[10px] bg-[#e6f4ec] px-3 py-2 text-sm font-semibold text-[#13714b]">✓ {limitNote}</p>}
            {limitOpen && savedAddresses && (      /* patch-address-limit-box: 3 is the most: edit one or delete one, here on the checkout */
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(7,32,47,.55)] p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !limitBusy) setLimitOpen(false); }}>
                <div role="dialog" aria-modal="true" aria-labelledby="addr-limit-h" data-testid="address-limit-box" className="w-full max-w-[500px] overflow-hidden rounded-[18px] bg-white shadow-[0_30px_60px_-24px_rgba(0,0,0,.6)]">
                  <div className="relative bg-gradient-to-br from-[#07202f] via-navy to-[#173f57] px-5 py-4 text-white">
                    <h2 id="addr-limit-h" className="text-lg font-extrabold">📍 {t("address_limit_title", { n: ADDRESS_MAX })}</h2>
                    <p className="mt-1.5 text-[13.5px] leading-snug text-[#c7d4de]">{t("address_limit_text", { n: ADDRESS_MAX })}</p>
                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-signal via-[#f9c440] to-transparent" />
                  </div>
                  <div className="grid gap-2 p-4">
                    {savedAddresses.map((a) => (
                      <div key={a.id}>
                        <div data-testid="address-limit-item" className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-[13.5px]">
                          <span className="min-w-0 flex-1"><strong className="block"><bdi>{a.label}</bdi></strong><span className="block truncate text-muted"><bdi>{[a.recipientName, a.streetAddress, a.city].filter(Boolean).join(" · ")}</bdi></span></span>
                          <button type="button" disabled={limitBusy} onClick={() => { setLimitOpen(false); setSelectedId(a.id); startEdit(a); }} className="rounded-[9px] border border-line bg-white px-3 py-1.5 text-[13px] font-extrabold text-navy hover:border-navy">{t("edit")}</button>
                          {a.id === selectedId
                            ? <span className="w-[74px] text-center text-[11.5px] leading-tight text-muted">{t("address_chosen_for_order")}</span>
                            : <button type="button" disabled={limitBusy} data-testid="address-limit-delete" onClick={() => { setLimitAsk(a.id); setLimitError(null); }} className="rounded-[9px] border border-[#f0c9c6] bg-white px-3 py-1.5 text-[13px] font-extrabold text-[#b3261e]">{t("delete")}</button>}
                        </div>
                        {limitAsk === a.id && (
                          <div role="alertdialog" className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#f0c9c6] bg-[#fbeceb] px-3 py-2 text-[13px]">
                            <span className="flex-1">{t("address_delete_q", { label: a.label })}</span>
                            <button type="button" disabled={limitBusy} onClick={() => setLimitAsk(null)} className="rounded-[9px] border border-line bg-white px-3 py-1.5 font-extrabold">{t("address_keep")}</button>
                            <button type="button" disabled={limitBusy} data-testid="address-limit-delete-yes" onClick={() => limitDelete(a)} className="rounded-[9px] bg-[#b3261e] px-3 py-1.5 font-extrabold text-white disabled:opacity-60">{limitBusy ? t("saving") : t("delete")}</button>
                          </div>
                        )}
                      </div>
                    ))}
                    {limitError && <p role="alert" className="text-sm font-semibold text-[#a12a21]">{limitError}</p>}
                  </div>
                  <div className="flex justify-end px-4 pb-4"><button type="button" disabled={limitBusy} onClick={() => setLimitOpen(false)} className="rounded-[11px] border border-line px-5 py-2.5 font-extrabold">{t("cancel")}</button></div>
                </div>
              </div>
            )}
            {showForm && (
              <>
                <AddressForm idPrefix="co" value={fields} onChange={setFields} disabled={placing} />
                {user && (
                  <label className="mt-4 flex items-center gap-2.5 text-sm text-muted">
                    <input type="checkbox" className="size-5 accent-[#0b3146]" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                    {t("save_address_for_next_time")}
                  </label>
                )}
              </>
            )}
          </section>

          <section className={card} aria-labelledby="co-pay">
            <div className="mb-3 flex items-center"><h2 id="co-pay" className="text-xl font-bold">{t("payment_method")}</h2>{cardChosen && <InfoDot text={`🔒 ${t("card_pay_note", { amount: `USD ${Number(summary?.total ?? 0).toFixed(2)}` })}`} label={t("more_info")} />}</div>{/* patch-info-dots */}
            {!country ? null : methods === null ? (
              <p className="text-muted" aria-busy="true">{t("search_loading")}</p>
            ) : methods.length === 0 ? (
              <p className="text-sm text-muted">{t("no_payment_methods_for_country")}</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("payment_method")}>{/* // patch-hub-checkout-fixes: about half the height, two a row */}
                {methods.map((m) => (
                  <label key={m.id} data-testid="payment-method" className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] border-[1.5px] px-3 py-1.5 ${payment === m.id ? "border-navy bg-[#f4f8fb]" : "border-line"}`}>
                    <input type="radio" name="payment" className="size-4 accent-[#0b3146]" checked={payment === m.id} onChange={() => setChosenPayment(m.id)} />
                    {m.photoUrl && <SafeImage src={resolveImageUrl(m.photoUrl)} alt="" width={22} height={22} className="rounded object-contain" unoptimized />}
                    <span className="min-w-0 truncate text-sm font-semibold">{lang === "ar" && m.nameAr ? m.nameAr : m.nameEn}</span>
                  </label>
                ))}
              </div>
            )}
            {cardChosen && (
              <div data-testid="card-note" className="mt-3 grid gap-2">{/* // patch-card-payment-screens */}
                {methods?.find((m) => m.id === payment)?.cardTest && <span className="w-fit rounded-full bg-[#fdf1d6] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#7a4e00]">{t("card_test_mode")}</span>}
              </div>
            )}
          </section>

          {several && shipInfo?.allowed === false && shipInfo.countries.length > 1 && (      /* patch-ship-together: the note only when the parts come from 2+ countries */
            <p data-testid="separate-parcels" className={`${card} text-sm text-ink`}>{/* // patch-two-country-orders */}
              📦 {lang === "ar"
                ? `قطعك تأتي من ${shipInfo.countries.length} دول (${shipInfo.countries.map((c) => c.ar || c.en).join("، ")})، لذلك تصل في طرود منفصلة.`
                : `Your parts come from ${shipInfo.countries.length} countries (${shipInfo.countries.map((c) => c.en).join(", ")}), so they arrive in separate parcels.`}
            </p>
          )}
          {several && shipInfo?.allowed === true && (      /* patch-ship-together: 2+ suppliers, all in China; the explanation behind the "i" */
            <div className={`${card} flex items-start gap-3`} data-testid="ship-together">
              <input id="ship-together" type="checkbox" role="switch" className="mt-1 size-5 cursor-pointer accent-[#0b3146]" checked={waitAll} onChange={(e) => setWaitAll(e.target.checked)} />
              <div className="min-w-0">
                <span className="flex items-center">
                  <label htmlFor="ship-together" className="cursor-pointer font-bold">{t("wait_for_all_shipments_title")}</label>
                  <InfoDot text={t("ship_together_info_text")} label={t("ship_together_info")} />{/* patch-info-box-full: the same "i" box as everywhere */}
                </span>
                {waitAll && shipInfo.allBy && <p data-testid="ship-together-date" className="mt-1 text-sm font-semibold text-[#145c33]">{t("ship_together_all_on", { date: new Date(`${shipInfo.allBy}T00:00:00`).toLocaleDateString(lang === "ar" ? "ar" : "en-GB", { day: "numeric", month: "short" }) })}</p>}
              </div>
            </div>
          )}
        </div>

        <aside ref={summaryRef} className={`${card} min-w-0 ${summaryFits ? "lg:sticky lg:top-[calc(var(--header-h,0px)+0.5rem)]" : ""}`} aria-labelledby="co-summary" data-testid="checkout-summary">{/* patch-checkout-summary-fit: as tall as it needs (no scroll bar); kept in view only while it fits the screen */}{/* // patch-hub-checkout-fixes: stays in view while the page scrolls (as the basket) */}
          <h2 id="co-summary" className="mb-4 text-xl font-bold">{t("order_summary")}</h2>
          <ul className="mb-3 grid gap-2 text-sm">
            {cart.items.map((i) => (
              <li key={i.productId} data-testid="checkout-summary-line" className="flex items-start justify-between gap-3 leading-snug"><span className="min-w-0 [overflow-wrap:anywhere]">{i.name}<span className="block text-xs text-muted" dir="ltr">× {i.quantity}</span>{/* patch-checkout-summary-fit: the whole name, on as many lines as it needs */}{i.quotation?.id && <span className="block text-[11px] font-extrabold text-signal-dark" dir="ltr">📄 {i.quotation.id}</span>}{(i.lines?.length ?? 0) > 1 && <span data-testid="checkout-price-lines" className="block text-[11px] text-muted">{i.lines!.map((l, k) => <span key={k} className="me-2 inline-block">{l.quantity} × <Price usd={l.price} /> · {t(l.isNew ? "cart_line_new" : "cart_line_held")}</span>)}</span>}</span>{/* no struck-through price here: the savings lines below show it */}<Price usd={i.price * i.quantity} className="shrink-0 whitespace-nowrap font-semibold" /></li>
            ))}
          </ul>
          <PartsDiscountRows summary={summary} />
          <div className="flex justify-between border-t border-line py-2"><span>{t("subtotal")}</span><Price usd={summary.subtotal} /></div>
          {summary.discount > 0 && (
            <div className="flex justify-between py-2 font-semibold text-[#0f6b49]">
              <span>{summary.source === "loyalty" ? t("loyalty_discount_line", { n: Math.round(summary.loyaltyPercent) }) : `${t("discount")}${summary.promoCode ? ` (${summary.promoCode})` : ""}`}</span>
              <span>−<Price usd={summary.discount} /></span>
            </div>
          )}
          <ShippingRow shipping={cart.shipping} />
          <div className="mt-1 flex justify-between border-t-2 border-line pt-3 text-[22px] font-extrabold"><span>{t("total")}</span><Price usd={summary.total} /></div>
          <YouSaveBox summary={summary} />
          {loyaltyBeatsPromo(cart) && <p className="mt-2 text-sm text-muted">{t("loyalty_beats_promo", { amount: format(summary.discount) })}</p>}
          {cart.lockActive && <p className="mt-2 text-xs text-muted">{t("price_locked_note")}</p>}

          <div className="mt-4 border-t border-line pt-4">
            {cart.appliedPromoCode ? (
              <p className="flex items-center justify-between gap-3 text-sm font-semibold text-[#0f6b49]">
                <span>{cart.appliedPromoCode} · {t("promo_applied")}</span>
                <button type="button" className="text-sm font-bold text-navy underline underline-offset-4" onClick={() => { setPromoError(null); applyPromo(null).catch(() => {}); }}>{t("remove")}</button>
              </p>
            ) : (
              <div className="flex gap-2">
                <label htmlFor="co-promo" className="sr-only">{t("promo_code_field")}</label>
                <input id="co-promo" className={input} placeholder={t("promo_code_field")} value={promoInput} dir="ltr" onChange={(e) => setPromoInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCode(); } }} />
                <button type="button" onClick={applyCode} disabled={checkingPromo || !promoInput.trim()} className="min-h-12 flex-none rounded-[10px] bg-navy px-5 font-bold text-white disabled:opacity-50">{checkingPromo ? t("checking") : t("apply")}</button>
              </div>
            )}
            {promoError && <p role="alert" className="mt-2 text-sm font-semibold text-[#a12a21]">{promoError}</p>}
          </div>

          {notDelivered.length > 0 && (      /* patch-sell-rules */
            <div className="mt-4 grid gap-2">
              <NotDeliveredItems items={notDelivered} onRemove={removeItem} />
              <p role="alert" data-testid="not-delivered-block" className="text-sm font-semibold text-[#a12a21]">{t("not_delivered_block", { country: countryLabel(lang, notDelivered[0].country, notDelivered[0].countryName) || t("your_country") })}</p>
            </div>
          )}
          {overStock.length > 0 && (
            <p role="alert" className="mt-4 text-sm font-semibold text-[#a12a21]">{t(overStock.length === 1 ? "stock_changed_one" : "stock_changed_many", { items: overStock.map((i) => i.name).join(", ") })}</p>
          )}
          {error && <p role="alert" className="mt-4 text-sm font-semibold text-[#a12a21]">{error}</p>}
          <button type="submit" disabled={placing || overStock.length > 0 || notDelivered.length > 0} className="mt-5 min-h-13 w-full rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50">
            {placing ? t("placing_order") : cardChosen ? t("place_order_and_pay") : t("place_order")}
          </button>
          <Link href="/cart" data-testid="back-to-cart-bottom" className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-[10px] border-[1.5px] border-navy text-[15px] font-bold text-navy hover:bg-chalk"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180"><path d="M15 6l-6 6 6 6" /></svg>{t("back_to_cart")}</Link>
        </aside>
      </div>
    </form>
  );
}
