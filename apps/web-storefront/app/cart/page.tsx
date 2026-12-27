"use client";

import { useEffect, useRef, useState } from "react";
import SafeImage from "@/components/SafeImage";
import { CartFitShort, useCartFit } from "@/components/CartFit";      // patch-cart-line-c: the short fit line (no ribbon)
import CartMergeNotice from "@/components/CartMergeNotice";
import Link from "@/components/LocLink";
import { useCart } from "@/components/CartProvider";
import NotDeliveredItems from "@/components/NotDeliveredItems";      // patch-sell-rules
import { useT, useLang } from "@/components/LangProvider";      // patch-fast-delivery: + useLang
import { useCurrency } from "@/components/CurrencyProvider";
import { Price } from "@/components/Price";
import { ShippingRow, FreeShippingHint, FreeShippingBadge } from "@/components/FreeShipping";
import { PartsDiscountRows, SavedDetail } from "@/components/SavingsSummary";
import { resolveImageUrl, type CartItem } from "@/lib/api";
import { estimatedWeightKg, isOnSale, lineTotal, loyaltyBeatsPromo, stockHint, supplierLabel, atStockLimit } from "@/lib/cart";
import { flyToTrash, foldAway } from "@/lib/flyToTrash";
import { lineCarText } from "@/lib/cartLine";      // patch-cart-line-c
import { CartFastTag } from "@/components/FastDelivery";      // patch-fast-delivery

const NO_SELECTION: ReadonlySet<string> = new Set();
const TRASH = <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>;

/** A tick box drawn as the mockup: navy with a white check when ticked, a dash when only some are ticked (Select all). */
function Tick({ checked, mixed = false, label, onChange }: { checked: boolean; mixed?: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={mixed ? "mixed" : checked} aria-label={label} onClick={onChange}
      className={`grid size-6 flex-none place-items-center rounded-md border-2 max-sm:size-5 ${checked || mixed ? "border-navy bg-navy text-white" : "border-[#8696a2] bg-white"}`}>
      {checked && !mixed && <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>}
      {mixed && <span aria-hidden="true" className="block h-0.5 w-3 rounded bg-white" />}
    </button>
  );
}

const stepper = "grid size-8 place-items-center text-base font-bold text-navy hover:bg-chalk lg:size-11 lg:text-lg disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent";

// patch-cart-line-c (design C, confirmed with the person via mockup): each basket line in two parts. On top: the photo, the name, a grey line
// with the car (years as one range) and the part number, the short fit line, and the price. Below a dashed line: the supplier, the stock note,
// the quantity and the bin. The bin asks "Are you sure?" first (RemoveConfirm, in the page).
function Line({ item, onChange, onRemove, busy, selected, onToggle }: { item: CartItem; onChange: (q: number) => void; onRemove: (photo: HTMLElement | null, row: HTMLElement | null) => void; busy: boolean; selected: boolean; onToggle: () => void }) {
  const t = useT();
  const hint = stockHint(item);
  const photo = useRef<HTMLAnchorElement>(null);
  const fit = useCartFit(item.productId);          // does it fit the buyer's car: the short line under the name
  const row = useRef<HTMLLIElement>(null);
  const carText = lineCarText(item.fitTitle, t("cart_all_cars"));
  const pn = item.fitTitle?.partNumber;
  const { setFastDelivery } = useCart();      // patch-fast-delivery
  const lang = useLang();
  return (
    <li ref={row} data-selected={selected} data-testid="cart-line" className={`border-b border-line py-3 transition-opacity last:border-b-0 lg:py-5 ${selected ? "" : "opacity-55"}`}>
      <div className="grid grid-cols-[20px_64px_minmax(0,1fr)_auto] items-start gap-2.5 lg:grid-cols-[24px_96px_minmax(0,1fr)_auto] lg:gap-4">
        <span className="self-center"><Tick checked={selected} label={`${t("cart_select_item")}: ${item.name}`} onChange={onToggle} /></span>
        <Link ref={photo} href={`/products/${item.productId}`} className="relative block h-16 overflow-hidden rounded-[10px] bg-[#e6edf2] lg:h-24 lg:rounded-xl">
          {item.imageUrl && <SafeImage src={resolveImageUrl(item.imageUrl)} alt="" fill sizes="96px" className="object-cover" unoptimized />}
        </Link>
        <div className="min-w-0">
          <Link href={`/products/${item.productId}`} className="block text-[14px] font-extrabold leading-snug hover:underline lg:text-[16px]">{item.fitTitle?.name || item.name}</Link>
          {(carText || pn) && (
            <p data-testid="cart-line-car" className="mt-0.5 text-[12px] text-muted lg:text-[13px]">
              {carText && <bdi>{carText}</bdi>}{carText && pn ? " · " : ""}
              {pn && <span className="whitespace-nowrap rounded-md bg-[#f3eee3] px-1.5 py-0.5 font-mono text-[11px] text-[#6b5a33]" dir="ltr">{pn}</span>}
            </p>
          )}
          <CartFitShort fit={fit} />
          <CartFastTag offer={item.fastDelivery} lang={lang} busy={busy} onSwitch={(on) => { setFastDelivery(item.productId, on).catch(() => {}); }} />{/* patch-fast-delivery */}
          {item.priceChanged && <p role="status" className="mt-1 text-[11.5px] font-semibold text-[#7a4e00] lg:text-sm">{t("price_updated_since_added")}</p>}
          {/* during a checkout hold: the held units and the units added later can be two lines at two prices (Pricing > Discount rules > Rules) */}
          {((item.lines?.length ?? 0) > 1 || item.lines?.some((l) => l.lowered)) && (
            <ul data-testid="cart-price-lines" className="mt-1 space-y-0.5 text-[11.5px] lg:mt-2 lg:text-sm">
              {item.lines!.map((l, k) => (
                <li key={k} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{l.quantity} × <Price usd={l.price} /></span>
                  {l.originalPrice ? <span className="text-muted line-through"><Price usd={l.originalPrice} /></span> : null}
                  <span className={`rounded px-1.5 text-[10.5px] font-extrabold ${l.isNew ? "bg-[#e8eef7] text-[#1d3f73]" : "bg-[#fff4d6] text-[#8a5a00]"}`}>{t(l.isNew ? "cart_line_new" : "cart_line_held")}</span>
                  {l.lowered && <span className="rounded bg-[#e3f6ea] px-1.5 text-[10.5px] font-extrabold text-[#17663a]">{t("cart_line_lowered")}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="text-end leading-tight">
          <Price usd={lineTotal(item)} className="text-[15.5px] font-extrabold text-navy lg:text-xl" />
          {isOnSale(item) && <p className="text-[11px] text-muted line-through lg:text-sm"><Price usd={(item.originalPrice as number) * item.quantity} /></p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-3 lg:ms-10">
        <span className="min-w-0 truncate text-[11.5px] text-muted lg:text-[12.5px]">{item.supplierName ? supplierLabel(item.supplierName, t("supplier_word")) : ""}</span>
        <span className="flex flex-wrap items-center justify-end gap-2 lg:gap-3">
          {hint && <span className="text-[11.5px] font-bold text-[#7a4e00] lg:text-[12px]">{hint.kind === "limit" ? t("cart_at_stock_limit") : t("cart_only_left", { n: hint.left })}</span>}
          <span role="group" aria-label={String(item.quantity)} className="inline-flex items-center rounded-[10px] border-[1.5px] border-[#c5d0d8] bg-white">
            <button type="button" className={stepper} disabled={busy || item.quantity <= 1} onClick={() => onChange(item.quantity - 1)} aria-label={t("decrease_quantity")}>−</button>
            <span className="min-w-6 text-center text-sm font-bold lg:min-w-9 lg:text-base" aria-live="polite">{item.quantity}</span>
            <button type="button" className={stepper} disabled={busy || atStockLimit(item)} onClick={() => onChange(item.quantity + 1)} aria-label={t("increase_quantity")}>+</button>
          </span>
          <button type="button" onClick={() => onRemove(photo.current, row.current)} disabled={busy} aria-label={`${t("remove")}: ${item.name}`} title={t("remove")} className="grid size-8 place-items-center rounded-lg text-[#a12a21] hover:bg-[#fbeceb] disabled:opacity-50 lg:size-10">{TRASH}</button>
        </span>
      </div>
    </li>
  );
}

/** patch-cart-line-c: "Are you sure you want to delete this item?" with the item's photo, name and price; Keep it (also Esc, or a tap outside) / Remove. */
function RemoveConfirm({ item, onKeep, onRemove }: { item: CartItem; onKeep: () => void; onRemove: () => void }) {
  const t = useT();
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    keep.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onKeep(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onKeep]);
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-[rgba(7,20,30,0.45)] p-4" onClick={(e) => { if (e.target === e.currentTarget) onKeep(); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="rm-q" aria-describedby="rm-note" data-testid="remove-confirm" className="w-full max-w-[420px] rounded-[18px] bg-white p-5 shadow-[0_20px_50px_rgba(0,0,0,0.25)] sm:p-6">
        <span aria-hidden="true" className="mb-3 grid size-11 place-items-center rounded-full bg-[#fdeeec] text-[#a12a21]">{TRASH}</span>
        <h2 id="rm-q" className="text-lg font-extrabold">{t("cart_remove_q")}</h2>
        <p id="rm-note" className="mt-1 text-sm text-muted">{t("cart_remove_note")}</p>
        <div className="my-4 flex items-center gap-3 rounded-xl bg-chalk p-2.5">
          <span className="relative block size-12 flex-none overflow-hidden rounded-[9px] bg-[#e6edf2]">{item.imageUrl && <SafeImage src={resolveImageUrl(item.imageUrl)} alt="" fill sizes="48px" className="object-cover" unoptimized />}</span>
          <span className="min-w-0"><b className="block truncate text-sm">{item.fitTitle?.name || item.name}</b><span className="text-[12.5px] text-muted"><Price usd={lineTotal(item)} /> · × {item.quantity}</span></span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button ref={keep} type="button" onClick={onKeep} className="min-h-12 rounded-[11px] border-[1.5px] border-navy bg-white font-extrabold text-navy">{t("cart_keep_it")}</button>
          <button type="button" onClick={onRemove} data-testid="remove-confirm-yes" className="min-h-12 rounded-[11px] bg-[#c4372c] font-extrabold text-white">{t("cart_remove_yes")}</button>
        </div>
      </div>
    </div>
  );
}

// On a phone and a tablet every part is a compact row (PC: as before); on every screen each quotation and the other parts are separate boxes (confirmed via mockups).
// The cart, with what the mobile app's cart shows: each part with its photo, supplier, line total (and the struck-through price when it is on sale), a stock hint when 5 or
// fewer would remain, "Price updated" when it moved, the estimated weight, and the discount the server applied. Each line has a tick box: only the ticked lines are
// ordered (the summary and Checkout follow them; the others stay in the basket). Removing a line sends its photo into a trash can, then the line folds away.
export default function CartPage() {
  const ctx = useCart();
  const { cart, isLoading, error, itemCount, updateQuantity, removeItem } = ctx;
  // What is ticked (an older provider without the choice: everything).
  const unselected = ctx.unselected ?? NO_SELECTION;
  const chosen = ctx.selected ?? cart;
  const summary = ctx.selectedSummary ?? ctx.summary;
  const t = useT();
  const { format } = useCurrency();
  const [busy, setBusy] = useState(false);
  const weight = chosen ? estimatedWeightKg(chosen) : null;
  // patch-cart-line-c: the bin asks first; after Remove, "… removed. Bring it back" for a few seconds (not for a part from a quotation)
  const [asking, setAsking] = useState<{ item: CartItem; photo: HTMLElement | null; row: HTMLElement | null } | null>(null);
  const [removed, setRemoved] = useState<CartItem | null>(null);
  useEffect(() => { if (!removed) return undefined; const timer = setTimeout(() => setRemoved(null), 6000); return () => clearTimeout(timer); }, [removed]);
  const remove = async (item: CartItem, photo: HTMLElement | null, row: HTMLElement | null) => {
    setBusy(true);
    try {
      await flyToTrash(photo);
      const fold = foldAway(row);
      await fold.done;
      await removeItem(item.productId);
      setTimeout(fold.undo, 0);           // still there (the removal failed): it unfolds; gone: nothing to undo
      if (!item.quotation?.id) setRemoved(item);
    } finally { setBusy(false); }
  };

  const guard = async (action: () => Promise<void>) => { setBusy(true); try { await action(); } finally { setBusy(false); } };
  const overlays = (      // patch-cart-line-c: the "Are you sure?" question and the "Bring it back" note
    <>
      {asking && <RemoveConfirm item={asking.item} onKeep={() => setAsking(null)} onRemove={() => { const a = asking; setAsking(null); void remove(a.item, a.photo, a.row); }} />}
      {removed && (
        <div role="status" data-testid="removed-toast" className="fixed inset-x-3 bottom-4 z-[70] mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-lg">
          <span className="min-w-0 truncate">{t("cart_removed_toast", { name: removed.fitTitle?.name || removed.name })}</span>
          <button type="button" className="flex-none font-extrabold text-signal" onClick={() => { const r = removed; setRemoved(null); void guard(() => ctx.addItem(r.productId, r.quantity)); }}>{t("cart_bring_back")}</button>
        </div>
      )}
    </>
  );

  if (isLoading) return <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 text-muted" aria-busy="true">{t("search_loading")}</div>;
  if (error && !cart) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
        <p role="alert" className="text-lg font-semibold text-[#a12a21]">{t("cart_load_error")}</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 inline-flex min-h-11 items-center rounded-[10px] border-[1.5px] border-navy px-5 font-bold text-navy">{t("retry")}</button>
      </div>
    );
  }
  const notDelivered = cart?.notDelivered ?? [];      // patch-sell-rules: parts not delivered to the buyer's country, shown greyed
  if (cart && cart.items.length === 0 && notDelivered.length > 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
        <h1 className="mb-3 text-2xl font-bold tracking-tight text-navy sm:text-3xl">{t("cart_title")}</h1>
        <CartMergeNotice />
        <NotDeliveredItems items={notDelivered} onRemove={removeItem} />
        <Link href="/search" className="mt-5 inline-flex min-h-12 items-center rounded-[10px] bg-signal px-6 font-bold text-on-signal hover:bg-signal-dark">{t("browse_products")}</Link>
      </div>
    );
  }
  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-navy">{t("cart_title")}</h1>
        <CartMergeNotice />
        <p className="mb-6 mt-3 text-lg text-muted">{t("cart_empty")}</p>
        <Link href="/search" className="inline-flex min-h-12 items-center rounded-[10px] bg-signal px-6 font-bold text-on-signal hover:bg-signal-dark">{t("browse_products")}</Link>
        {overlays}{/* patch-cart-line-c: the last part removed: "Bring it back" still shows */}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-2 pb-8 pt-2 sm:px-8">          {/* every gap between the boxes is 8 px, on every screen */}
      {/* The title and "Select all" on one line, as wide as the parts (on a PC the summary is beside them). */}
      <div className="mb-2 flex items-center justify-between gap-2 md:w-[calc((100%-0.5rem)*1.6/2.6)]">
        <h1 className="min-w-0 text-lg font-bold tracking-tight text-navy sm:text-3xl">{t("cart_title")} <span className="text-[13px] font-semibold text-muted sm:text-lg">({t("cart_items", { n: itemCount })})</span></h1>
        {typeof ctx.toggleSelected === "function" && (      /* patch-storefront-typecheck: the build's type check refused a plain truth test */
          <div className="flex flex-none items-center gap-1.5 text-[12.5px] font-bold sm:gap-3 sm:text-base">
            <Tick checked={unselected.size === 0} mixed={unselected.size > 0 && unselected.size < cart.items.length} label={t("cart_select_all", { n: cart.items.length })} onChange={() => ctx.setAllSelected(unselected.size > 0)} />
            <span aria-hidden="true">{t("cart_select_all", { n: cart.items.length })}</span>
          </div>
        )}
      </div>
      <CartMergeNotice />
      {error && <p role="alert" className="mb-4 text-sm font-semibold text-[#a12a21]">{error}</p>}
      {notDelivered.length > 0 && <div className="mb-2 md:w-[calc((100%-0.5rem)*1.6/2.6)]"><NotDeliveredItems items={notDelivered} onRemove={removeItem} /></div>}{/* patch-sell-rules */}
      <div className="grid items-start gap-2 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">          {/* tablet and PC: the summary beside the parts */}
        {/* on every screen: a box per quotation (its header and its parts, gold edge) and a box for the other parts, 8 px apart */}
        <section className="grid gap-2" aria-label={t("cart_title")}>
          {(() => {
            const line = (item: CartItem) => (
              <Line key={item.productId} item={item} busy={busy} selected={!unselected.has(item.productId)} onToggle={() => ctx.toggleSelected?.(item.productId)}
                onChange={(q) => guard(() => updateQuantity(item.productId, q))}
                onRemove={(photo, row) => setAsking({ item, photo, row })} />
            );
            // Parts from a quotation first, together under its navy header (tap it to open the quotation); then the other parts, from the catalogue.
            const groups = new Map<string, CartItem[]>();
            for (const i of cart.items) if (i.quotation?.id) groups.set(i.quotation.id, [...(groups.get(i.quotation.id) ?? []), i]);
            const others = cart.items.filter((i) => !i.quotation?.id);
            return (
              <>
                {[...groups.entries()].map(([id, list]) => {
                  const q = list[0].quotation;
                  const sub = [q?.partyName ? t("quote_for_name", { name: q.partyName }) : null, q?.car].filter(Boolean).join(" · ");
                  return (
                    <div key={id} data-testid="cart-quotation-group" className="rounded-[14px] border-[1.5px] border-signal bg-white px-2.5 pt-2 sm:px-5 sm:pt-4">
                      <Link href={`/quotations/${encodeURIComponent(id)}`} className="flex items-center gap-3 rounded-[14px] bg-gradient-to-br from-navy to-[#215a78] px-4 py-3 text-white shadow-[0_12px_26px_rgba(11,49,70,0.3)] max-sm:px-3 max-sm:py-2">
                        <span className="min-w-0 flex-1">
                          <b className="block">📄 {t("quote_doc_title_case")} <span dir="ltr">{id}</span></b>
                          {sub && <span className="block truncate text-sm text-[#f9d77a]"><bdi>{sub}</bdi></span>}
                          <span className="block text-xs text-[#bfe9d3]">✓ {t("quote_all_fit")}</span>
                        </span>
                        <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark text-lg font-black text-navy rtl:rotate-180">›</span>
                      </Link>
                      <ul className="mt-1">{list.map(line)}</ul>
                    </div>
                  );
                })}
                {others.length > 0 && (
                  <div className="rounded-[14px] border border-line bg-white px-2.5 sm:px-5">
                    {groups.size > 0 && <p className="pt-2 text-xs font-extrabold tracking-wide text-signal-dark sm:pt-4">{t("cart_other_parts")}</p>}
                    <ul>{others.map(line)}</ul>
                  </div>
                )}
              </>
            );
          })()}
        </section>
        <aside className="rounded-[14px] border border-line bg-white p-3 sm:p-6 md:sticky md:top-[calc(var(--header-h,0px)+0.5rem)]" aria-labelledby="cart-summary">          {/* tablet and PC: stays in view while the parts scroll, 8 px under the header */}
          <h2 id="cart-summary" className="mb-1 text-base font-bold sm:mb-4 sm:text-xl">{t("order_summary")}</h2>
          {unselected.size > 0 && <p data-testid="cart-selected-count" className="mb-2 text-sm font-semibold text-muted">{t("cart_items_of", { n: chosen?.items.length ?? 0, total: cart.items.length })}</p>}
          <PartsDiscountRows summary={summary} />
          <div className="flex justify-between py-2"><span>{t("subtotal")}</span><Price usd={summary.subtotal} /></div>
          {summary.discount > 0 && (
            <div className="flex justify-between py-2 font-semibold text-[#0f6b49]">
              <span>{summary.source === "loyalty" ? t("loyalty_discount_line", { n: Math.round(summary.loyaltyPercent) }) : `${t("discount")}${summary.promoCode ? ` (${summary.promoCode})` : ""}`}</span>
              <span>−<Price usd={summary.discount} /></span>
            </div>
          )}
          {weight !== null && <div className="flex justify-between py-2 text-sm text-muted"><span>{t("estimated_weight")}</span><span>{weight.toFixed(1)} {t("kg")}</span></div>}
          <ShippingRow shipping={chosen?.shipping} />
          <FreeShippingHint shipping={chosen?.shipping} />
          <div className="mt-2 flex justify-between border-t-2 border-line pt-2 text-lg font-extrabold sm:pt-4 sm:text-[22px]"><span>{t("total")}</span><Price usd={summary.total} /></div>
          {summary.saved > 0 && (
            <>
              <p data-testid="you-saved" className="mt-1 text-sm font-semibold text-[#0f6b49]">{t("you_saved")} <Price usd={summary.saved} /></p>
              {/* every saving: parts discount + promo or loyalty + free shipping */}
              <SavedDetail summary={summary} />
            </>
          )}
          {loyaltyBeatsPromo(cart) && <p className="mt-3 text-sm text-muted">{t("loyalty_beats_promo", { amount: format(summary.discount) })}</p>}
          {chosen && chosen.items.length > 0 ? (
            <Link href="/checkout" className="relative mt-2 flex min-h-12 w-full sm:mt-5 sm:min-h-13 items-center justify-center rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark">{unselected.size > 0 ? t("checkout_some", { n: chosen.items.length, total: cart.items.length }) : t("checkout")}<FreeShippingBadge shipping={chosen.shipping} /></Link>
          ) : (
            <span aria-disabled="true" className="mt-5 flex min-h-13 w-full cursor-not-allowed items-center justify-center rounded-[10px] bg-[#e6edf2] text-base font-bold text-[#8696a2]">{t("checkout")}</span>
          )}
          {unselected.size > 0 && <p className="mt-2 text-center text-[12.5px] text-muted">{chosen && chosen.items.length > 0 ? t("cart_unticked_note") : t("cart_none_selected")}</p>}
          {/* "Get a quotation" is no longer here: a quotation starts car first (the header's button, or + New quotation in My quotations) */}
          <Link href="/search" className="mt-3 block text-center text-sm font-semibold text-navy underline underline-offset-4">{t("continue_shopping")}</Link>
        </aside>
      </div>
      {overlays}
    </div>
  );
}
