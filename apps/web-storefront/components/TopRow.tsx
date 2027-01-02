"use client";

/* patch-top-selling-layout: one row of the Top selling lists (design confirmed with the person via mockup).
 * Phone and tablet: the row slides sideways (swipe). Computer (1280 px and up): one row that does not scroll by hand; an arrow at the
 * end side (right in English, left in Arabic) moves to the next ones, and once moved an arrow at the start side goes back. */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const chevron = (d: string) => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180"><path d={d} /></svg>
);

export default function TopRow({ children, className, testId, backLabel, nextLabel }: { children: ReactNode; className: string; testId?: string; backLabel: string; nextLabel: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const x = Math.abs(el.scrollLeft);      // negative in a right-to-left page
    setEdge({ start: x <= 2, end: x + el.clientWidth >= el.scrollWidth - 2 });
  }, []);
  useEffect(() => {
    const el = ref.current;
    measure();
    el?.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => { el?.removeEventListener("scroll", measure); window.removeEventListener("resize", measure); };
  }, [measure]);
  const go = (step: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: (rtl ? -1 : 1) * step * (el.clientWidth + gap), behavior: "smooth" });
  };
  const arrow = "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-white text-navy shadow-[0_3px_12px_rgba(0,0,0,0.14)] transition-colors hover:border-signal xl:grid";
  return (
    <div className="relative">
      <ul ref={ref} data-testid={testId} className={className}>{children}</ul>
      {!edge.start && <button type="button" data-testid="top-row-back" aria-label={backLabel} onClick={() => go(-1)} className={`${arrow} -start-3.5`}>{chevron("M15 6l-6 6 6 6")}</button>}
      {!edge.end && <button type="button" data-testid="top-row-next" aria-label={nextLabel} onClick={() => go(1)} className={`${arrow} -end-3.5`}>{chevron("M9 6l6 6-6 6")}</button>}
    </div>
  );
}
