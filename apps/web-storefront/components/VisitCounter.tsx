"use client";
// patch-visitors: counts each page the visitor opens, their searches and a shared link they opened (lib/visits.ts; nothing is sent before
// they answer the cookie notice). It watches the address: Next.js changes pages without reloading.
import { useEffect } from "react";
import { countVisit, sendVisitsNow, productIdOfPath, pathForVisit } from "@/lib/visits";

export default function VisitCounter() {
  useEffect(() => {
    let last = "";
    const look = () => {
      const href = window.location.pathname + window.location.search;
      if (href === last) return;
      last = href;
      const url = new URL(window.location.href);
      const path = pathForVisit(url);
      const q = url.searchParams.get("q");
      const shared = url.searchParams.get("s");
      // the title is set a moment after the address changes
      setTimeout(() => countVisit({ kind: "page", path, title: document.title.slice(0, 200) }), 400);
      if (q && /\/search\/?$/.test(url.pathname)) countVisit({ kind: "search", query: q.slice(0, 120) });
      const productId = productIdOfPath(url.pathname);
      if (shared && productId) countVisit({ kind: "share_open", productId, channel: ["sheet", "copy"].includes(shared) ? shared : undefined });
    };
    look();
    const every = setInterval(look, 800);
    const hidden = () => { if (document.visibilityState === "hidden") sendVisitsNow(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", sendVisitsNow);
    return () => { clearInterval(every); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", sendVisitsNow); };
  }, []);
  return null;
}
