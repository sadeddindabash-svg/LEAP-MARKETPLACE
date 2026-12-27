"use client";
// patch-fast-delivery: "⚡ Faster delivery" for heavy parts, design C (confirmed with the person via mockup): the stock strip gets a lower row with a
// switch; on, the strip turns navy with the faster date, the price and "Add to cart" include the extra (only the shipping difference), and the
// part goes into the basket with faster delivery on. The server decides when it is offered (Delivery Rules > Faster delivery).
// The product page's three places (strip, price, Add to cart) share the switch through a small store keyed by the product.
import { useSyncExternalStore } from "react";
import PriceBlock from "@/components/PriceBlock";
import { Price } from "@/components/Price";
import { deliveryLine } from "@/lib/delivery";
import { t, type Lang } from "@/lib/i18n";
import type { FastDeliveryOffer } from "@/lib/api";

const chosen = new Map<string, boolean>();
const listeners = new Set<() => void>();
function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function setFastOn(productId: string, on: boolean) {
  chosen.set(productId, on);
  listeners.forEach((fn) => fn());
}
/** Whether faster delivery is switched on for this part on the product page. */
export function useFastOn(productId: string): boolean {
  return useSyncExternalStore(subscribe, () => chosen.get(productId) === true, () => false);
}

/** The switch: a whole row that can be tapped (not only the small switch). */
export function FastSwitchRow({ on, onToggle, extraUsd, sooner, lang, busy = false, compact = false }: { on: boolean; onToggle: () => void; extraUsd: number; sooner: number; lang: Lang; busy?: boolean; compact?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-testid="fast-switch" disabled={busy} onClick={onToggle}
      className={`flex w-full items-center gap-3 text-start disabled:opacity-60 ${compact ? "px-2.5 py-2" : "px-3.5 py-2.5"}`}>
      <span aria-hidden="true" className={`relative h-[26px] w-11 flex-none rounded-full transition-colors ${on ? "bg-[#f8b11b]" : "bg-[#d3d8df]"}`}>
        <span className={`absolute top-[3px] size-5 rounded-full bg-white shadow transition-all ${on ? "start-[21px]" : "start-[3px]"}`} />
      </span>
      <span className="min-w-0 leading-tight">
        <b className={`block ${compact ? "text-[12.5px]" : "text-sm"}`}>{t(lang, "fast_title")}</b>
        {sooner > 0 && <span className={`text-muted ${compact ? "text-[11.5px]" : "text-[12.5px]"}`}>{t(lang, on ? "fast_sub_on" : "fast_sub_off", { n: sooner })}</span>}
      </span>
      <span className="ms-auto whitespace-nowrap rounded-full bg-[#fff4d6] px-2.5 py-0.5 text-[12.5px] font-extrabold text-[#7a5300]">+<Price usd={extraUsd} /></span>
    </button>
  );
}

/** The product page's stock box for a heavy part that can go faster: the strip with the switch under it. */
export function FastStockStrip({ productId, offer, estimatedDeliveryDays, estimatedDeliveryRange = null, lang }: { productId: string; offer: FastDeliveryOffer; stockQuantity: number; estimatedDeliveryDays: number; estimatedDeliveryRange?: number | null; lang: Lang }) {
  const on = useFastOn(productId);
  const sooner = Math.max(0, estimatedDeliveryDays - offer.days);
  const date = deliveryLine(on ? offer.days : estimatedDeliveryDays, lang, undefined, on ? offer.range ?? null : estimatedDeliveryRange);
  return (
    // patch-fast-strip-shrink: shrink-0 -- on a computer the product column is a scrolling flex column that squeezed the strip, hiding the switch row
    <div data-testid="fast-strip" data-on={on} className="mt-2 w-full max-w-[560px] shrink-0 overflow-hidden rounded-[14px] border border-line bg-white">
      <p data-stock="in" className={`flex items-center gap-2 px-3.5 py-2 text-sm font-bold text-white transition-colors ${on ? "bg-navy" : "bg-[#0f6b49]"}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><path d="m8 12 3 3 5-6" /></svg>
        <span data-testid="fast-strip-date">{[t(lang, "in_stock"), date].filter(Boolean).join(" · ")}</span>
      </p>
      <FastSwitchRow on={on} onToggle={() => setFastOn(productId, !on)} extraUsd={offer.extraUsd} sooner={sooner} lang={lang} />
    </div>
  );
}

/** The price: with the extra when faster delivery is on. */
export function FastPriceBlock({ productId, offer, price, originalPrice, lang }: { productId: string; offer: FastDeliveryOffer; price: number; originalPrice?: number | null; lang: Lang }) {
  const on = useFastOn(productId);
  const extra = on ? offer.extraUsd : 0;
  return (
    <>
      <PriceBlock price={price + extra} originalPrice={originalPrice != null ? originalPrice + extra : originalPrice} lang={lang} />
      {extra > 0 && <p data-testid="fast-incl" className="shrink-0 text-[12.5px] font-semibold text-muted">{t(lang, "fast_incl")}</p>}
    </>
  );
}

/** The basket line's choice: "⚡ Faster · date  [Standard]" or "Standard · date  [⚡ Faster +$X]" (one tap to switch). */
export function CartFastTag({ offer, onSwitch, lang, busy = false }: { offer: FastDeliveryOffer | null | undefined; onSwitch: (on: boolean) => void; lang: Lang; busy?: boolean }) {
  if (!offer) return null;
  const on = offer.on === true;
  const date = deliveryLine(on ? offer.days : offer.standardDays ?? null, lang, undefined, offer.range ?? null);
  return (
    <p data-testid="cart-fast-tag" data-on={on} className={`mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold lg:text-[12.5px] ${on ? "bg-[#fff4d6] text-[#7a5300]" : "bg-[#eef0f3] text-[#4b5563]"}`}>
      <span>{t(lang, on ? "fast_cart_on" : "fast_cart_std")}{date ? ` · ${date}` : ""}</span>
      <button type="button" data-testid="cart-fast-switch" disabled={busy} onClick={() => onSwitch(!on)} className="font-extrabold text-navy underline disabled:opacity-50">
        {on ? t(lang, "fast_to_std") : <>{t(lang, "fast_to_fast")} +<Price usd={offer.extraUsd} /></>}
      </button>
    </p>
  );
}
