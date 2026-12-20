"use client";

/* patch-more-panel: on a tablet (768-1023 px) only the logo and the search stay on screen as the page scrolls (the menu row and the "Shopping for"
 * line scroll away). The row keeps its place in the header (so nothing below jumps) and is pinned to the top once it reaches it.
 * Everywhere else this wrapper is invisible to the layout (display: contents): the logo and the search stay two cells of the header grid. */

import { useEffect, useRef, useState } from "react";

const TABLET = "(min-width: 768px) and (max-width: 1279.98px)";      // patch-big-tablet: also 1024-1279 px

export default function TabletPinnedSearch({ children }: { children: React.ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(TABLET);
    const check = () => {
      if (!mq.matches || !place.current) { setPinned(false); setHeight(null); return; }
      const top = place.current.getBoundingClientRect().top;
      setPinned((was) => {
        if (!was && row.current) setHeight(row.current.offsetHeight);      // keep the row's room while it is pinned
        return top <= 0;
      });
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    mq.addEventListener?.("change", check);
    return () => { window.removeEventListener("scroll", check); window.removeEventListener("resize", check); mq.removeEventListener?.("change", check); };
  }, []);
  return (
    <div ref={place} data-testid="tablet-search-place" className="contents md:max-lg:col-span-2 md:max-lg:block lg:max-xl:col-span-2 lg:max-xl:block" style={pinned && height ? { height } : undefined}>
      <div
        ref={row}
        data-pinned={pinned ? "true" : undefined}
        className={`contents md:max-lg:grid md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:items-center md:max-lg:gap-x-3 lg:max-xl:grid lg:max-xl:grid-cols-[auto_minmax(0,1fr)] lg:max-xl:items-center lg:max-xl:gap-x-6 ${pinned ? "md:max-lg:fixed md:max-lg:inset-x-0 md:max-lg:top-0 md:max-lg:z-40 md:max-lg:bg-navy md:max-lg:px-8 md:max-lg:py-2 md:max-lg:shadow-[0_6px_18px_rgba(11,49,70,0.3)] lg:max-xl:fixed lg:max-xl:inset-x-0 lg:max-xl:top-0 lg:max-xl:z-40 lg:max-xl:bg-navy lg:max-xl:px-8 lg:max-xl:py-2 lg:max-xl:shadow-[0_6px_18px_rgba(11,49,70,0.3)]" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}
