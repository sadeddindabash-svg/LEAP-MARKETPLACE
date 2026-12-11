"use client";
// patch-seo-launch: Google Tag Manager, loaded only after the visitor accepts cookies (Saudi data protection: no tracking without consent).
// Nothing at all happens until NEXT_PUBLIC_GTM_ID (e.g. GTM-ABC1234) is set when the storefront is built. The choice is kept on the device.
import { useEffect, useState } from "react";
import { useT } from "@/components/LangProvider";
import { visitChoiceMade } from "@/lib/visits";      // patch-visitors

const GTM_ID = (process.env.NEXT_PUBLIC_GTM_ID || "").trim();
const VALID = /^GTM-[A-Z0-9]{4,12}$/.test(GTM_ID);
const KEY = "leap_cookie_choice";
type Choice = "granted" | "denied";

export default function Analytics() {
  const t = useT();
  const [choice, setChoice] = useState<Choice | null | "loading">("loading");

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { saved = null; }
    setChoice(saved === "granted" || saved === "denied" ? saved : null);
  }, []);

  useEffect(() => {
    if (!VALID || choice !== "granted" || document.getElementById("leap-gtm")) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    const s = document.createElement("script");
    s.id = "leap-gtm";
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
    document.head.appendChild(s);
  }, [choice]);

  if (choice !== null) return null;      // patch-visitors: asked even without Tag Manager: LEAP counts visits itself (Admin > Visitors)
  const save = (value: Choice) => {
    try { localStorage.setItem(KEY, value); } catch { /* private mode: asked again next visit */ }
    setChoice(value);
    visitChoiceMade(value);      // patch-visitors
  };
  return (
    <div role="region" aria-label={t("seo_cookie_title")} data-testid="cookie-notice"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-white px-4 py-3 shadow-[0_-6px_20px_rgba(7,32,47,0.12)] max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
        <p className="min-w-[220px] flex-1 text-sm text-ink">{t("seo_cookie_text")}</p>
        <button type="button" onClick={() => save("denied")} className="min-h-10 rounded-[10px] border-[1.5px] border-navy px-4 text-sm font-bold text-navy hover:bg-chalk">{t("seo_cookie_decline")}</button>
        <button type="button" onClick={() => save("granted")} className="min-h-10 rounded-[10px] bg-signal px-4 text-sm font-bold text-on-signal">{t("seo_cookie_accept")}</button>
      </div>
    </div>
  );
}
