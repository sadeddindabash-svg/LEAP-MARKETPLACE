"use client";

import { useState } from "react";
import { useT } from "./LangProvider";
import { countVisit } from "@/lib/visits";      // patch-visitors

/** Shares the page: the phone's or the browser's own share sheet when there is one, otherwise the link is copied (and it says so). */
// patch-visitors: with productId, the share is counted (Admin > Visitors > Shared) and the link carries ?s=sheet or ?s=copy, so opening it is counted too.
export default function ShareButton({ title, boxed = false, productId }: { title: string; boxed?: boolean; productId?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const link = (via: string) => { if (!productId) return window.location.href; const u = new URL(window.location.href); u.searchParams.set("s", via); return u.toString(); };
    try {
      if (typeof navigator.share === "function") { await navigator.share({ title, url: link("sheet") }); if (productId) countVisit({ kind: "share", productId, channel: "sheet" }); return; }
      await navigator.clipboard.writeText(link("copy"));
      if (productId) countVisit({ kind: "share", productId, channel: "copy" });
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* the buyer closed the share sheet, or the browser refused: nothing to report */ }
  };
  return (
    <button type="button" onClick={share} className={boxed
      ? "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-line px-4 py-3 font-bold text-navy transition-colors hover:border-signal hover:text-signal"      // beside "Add to wishlist", same height and border
      : "inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-bold text-navy underline underline-offset-4 hover:bg-chalk"}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.2 11l7.6-4M8.2 13l7.6 4" /></svg>
      {t("share")}
      <span role="status" className="text-[#0f6b49]">{copied ? t("link_copied") : ""}</span>
    </button>
  );
}
