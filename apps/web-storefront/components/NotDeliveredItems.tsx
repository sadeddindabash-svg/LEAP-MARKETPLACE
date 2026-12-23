"use client";
// patch-sell-rules: parts in the basket that are not delivered to the buyer's country (Delivery Rules > Where suppliers sell).
// They stay in the basket, greyed, with where they are sold, instead of disappearing; the buyer changes the address or removes them.
import { useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { resolveImageUrl, type NotDeliveredItem } from "@/lib/api";
import type { Lang } from "@/lib/i18n";

/** A country's name in the page's language (the browser knows them), else the name the server gave. */
export function countryLabel(lang: Lang, isoCode: string | null | undefined, fallback?: string | null): string {
  if (isoCode) {
    try {
      const n = new Intl.DisplayNames([lang], { type: "region" }).of(isoCode);
      if (n && n !== isoCode) return n;
    } catch { /* an old browser: the server's name */ }
  }
  return fallback || isoCode || "";
}

export default function NotDeliveredItems({ items, onRemove }: { items: NotDeliveredItem[]; onRemove: (productId: string) => Promise<void> }) {
  const t = useT();
  const lang = useLang();
  const [busy, setBusy] = useState<string | null>(null);
  if (!items.length) return null;
  const country = countryLabel(lang, items[0].country, items[0].countryName) || t("your_country");
  return (
    <section data-testid="not-delivered" aria-label={t("not_delivered_title", { country })} className="rounded-[12px] border border-[#f0c9c6] bg-[#fdf3f2] p-3 sm:p-4">
      <p className="text-[15px] font-extrabold text-[#a12a21]">{t("not_delivered_title", { country })}</p>
      <p className="mb-2 text-[13px] text-muted">{t("not_delivered_hint")}</p>
      <ul className="grid gap-2">
        {items.map((i) => (
          <li key={i.productId} data-testid="not-delivered-line" className="flex items-center gap-3 rounded-[10px] bg-white p-2">
            {i.imageUrl
              ? <img src={resolveImageUrl(i.imageUrl)} alt="" width={52} height={52} className="h-13 w-13 flex-none rounded-[8px] object-cover opacity-50 grayscale" />
              : <span aria-hidden="true" className="h-13 w-13 flex-none rounded-[8px] bg-chalk" />}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-muted [overflow-wrap:anywhere]">{i.name}</span>
              <span className="block text-xs text-muted" dir="ltr">× {i.quantity}</span>
              {i.soldTo.length > 0 && (
                <span className="block text-xs font-semibold text-navy">{t("not_delivered_sold_to", { list: i.soldTo.map((c) => countryLabel(lang, c.isoCode, c.name)).join(lang === "ar" ? "، " : ", ") })}</span>
              )}
            </span>
            <button type="button" data-testid="not-delivered-remove" disabled={busy !== null} aria-label={`${t("remove")}: ${i.name}`}
              onClick={async () => { setBusy(i.productId); try { await onRemove(i.productId); } finally { setBusy(null); } }}
              className="flex-none rounded-[9px] border border-line bg-white px-3 py-1.5 text-[13px] font-extrabold text-[#a12a21] disabled:opacity-50">{t("remove")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
