"use client";

/* patch-side-rails: on a wide computer screen (1440 px and up) the home page's brands and part sections are not rows any more: they are two slim
 * columns of icons in the empty space beside the page (brands on the start side, sections on the end side; mirrored in Arabic), 8 icons each and a
 * "⋯" that opens the whole list. No names under the icons: a name shows beside an icon while the mouse is on it. Scrolling down hides both columns
 * (they slide out in 0.8 s). patch-sell-on-leap: no header buttons any more; moving the mouse into the empty space beside the page brings that
 * column back while the mouse stays there or on the column. patch-side-rails-align: at the top of the page a column starts level with the first row's three boxes. Below 1440 px nothing here is drawn and the home page keeps its rows. */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/components/LocLink";
import SafeImage from "@/components/SafeImage";
import PhotoBox from "@/components/PhotoBox";
import { resolveImageUrl } from "@/lib/api";

export type RailSide = "brands" | "sections";
export type RailItem = { id: string; href: string; name: string; photo?: string | null };
type RailState = { present: boolean; scrolled: boolean; pinned: Record<RailSide, boolean>; hover: Record<RailSide, boolean> };

/* one small shared state: the columns (home page) and the header buttons (every page; drawn only while the columns are on the page) */
let state: RailState = { present: false, scrolled: false, pinned: { brands: false, sections: false }, hover: { brands: false, sections: false } };
const listeners = new Set<() => void>();
const SERVER_STATE = state;
export function setRails(next: (s: RailState) => RailState) { state = next(state); listeners.forEach((l) => l()); }
export function useRails(): RailState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state, () => SERVER_STATE);
}
export const railShown = (s: RailState, side: RailSide) => !s.scrolled || s.pinned[side] || s.hover[side];

export const RAIL_ICONS = 8;              // icons in each column (the rest are under "⋯")
export const RAIL_SPEED = "0.8s";         // "slow": how long a column takes to slide away or come back

let leaveTimer: ReturnType<typeof setTimeout> | undefined;
/** the mouse is on a header button or on a column (true), or has left it (false; after a short pause, so it can cross the gap between them) */
export function hoverRail(side: RailSide, on: boolean) {
  clearTimeout(leaveTimer);
  if (on) setRails((s) => ({ ...s, hover: { ...s.hover, [side]: true } }));
  else leaveTimer = setTimeout(() => setRails((s) => ({ ...s, hover: { ...s.hover, [side]: false } })), 200);
}

function Icon({ item, round }: { item: RailItem; round: boolean }) {
  return round ? (
    <span className="relative grid size-11 place-items-center overflow-hidden rounded-full bg-chalk text-[#8696a2]">
      {item.photo
        ? <SafeImage src={resolveImageUrl(item.photo)} alt="" fill sizes="44px" className="object-cover mix-blend-multiply" unoptimized />
        : <span className="text-[11px] font-black uppercase">{item.name.slice(0, 3)}</span>}
    </span>
  ) : <PhotoBox src={item.photo} className="size-11" sizes="44px" />;
}

function Column({ side, items, title, moreLabel, start, top }: { side: RailSide; items: RailItem[]; title: string; moreLabel: string; start: boolean; top: number | null }) {
  const s = useRails();
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = railShown(s, side);
  const round = side === "brands";
  useEffect(() => {
    if (!all) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setAll(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [all]);
  useEffect(() => { if (!shown) setAll(false); }, [shown]);
  // the name tip and the full list open towards the page (inwards)
  const tip = start ? "start-full ms-2" : "end-full me-2";
  return (
    <>
    {/* patch-sell-on-leap: the empty space beside the page, under the header; the mouse there brings the column back (only after scrolling down) */}
    <div
      aria-hidden="true"
      data-testid={`side-rail-edge-${side}`}
      onMouseEnter={() => s.scrolled && hoverRail(side, true)}
      onMouseLeave={() => hoverRail(side, false)}
      style={{ top: "var(--header-h, 0px)", width: "max(80px, calc((100vw - 80rem) / 2))", [start ? "insetInlineStart" : "insetInlineEnd"]: 0 }}
      className={`fixed bottom-0 z-20 hidden min-[1440px]:block ${s.scrolled ? "" : "pointer-events-none"}`}
    />
    <div
      ref={box}
      data-testid={`side-rail-${side}`}
      data-shown={shown}
      aria-label={title}
      role="navigation"
      onMouseEnter={() => s.scrolled && hoverRail(side, true)}
      onMouseLeave={() => hoverRail(side, false)}
      style={{ transitionDuration: RAIL_SPEED, // at the top of the page the column starts level with the three boxes of the first row (numbers, photos, Find parts) and moves with them
               top: s.scrolled || top === null ? "calc(var(--header-h, 0px) + 16px)" : `${top}px`,
               [start ? "insetInlineStart" : "insetInlineEnd"]: "max(12px, calc((100vw - 80rem) / 4 - 34px))" }}
      className={`fixed z-30 hidden transition-[translate,opacity] ease-in-out min-[1440px]:block ${shown ? "" : `pointer-events-none opacity-0 ${start ? "-translate-x-[160%] rtl:translate-x-[160%]" : "translate-x-[160%] rtl:-translate-x-[160%]"}`}`}
    >
      <ul className="grid w-[68px] gap-1.5 rounded-2xl border border-line bg-white p-2 shadow-[0_10px_26px_-14px_rgba(7,32,47,0.45)]">
        {items.slice(0, RAIL_ICONS).map((item) => (
          <li key={item.id}>
            <Link href={item.href} aria-label={item.name} className="group relative grid place-items-center rounded-xl p-[3px] hover:bg-chalk">
              <Icon item={item} round={round} />
              <span aria-hidden="true" className={`pointer-events-none absolute top-1/2 ${tip} -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100`}>{item.name}</span>
            </Link>
          </li>
        ))}
        {items.length > RAIL_ICONS && (
          <li>
            <button type="button" aria-label={moreLabel} aria-expanded={all} onClick={() => setAll((v) => !v)} className="group relative grid h-11 w-full place-items-center rounded-xl border border-dashed border-line text-lg font-bold text-muted hover:bg-chalk">
              ⋯
              <span aria-hidden="true" className={`pointer-events-none absolute top-1/2 ${tip} -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-semibold text-white opacity-0 transition-opacity ${all ? "" : "group-hover:opacity-100"}`}>{moreLabel}</span>
            </button>
          </li>
        )}
      </ul>
      {all && (
        <div className={`absolute top-0 ${tip} max-h-[70vh] w-[300px] overflow-y-auto rounded-2xl border border-line bg-white p-2 text-ink shadow-lg`}>
          <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-wide text-muted">{title}</p>
          <ul className="grid grid-cols-2 gap-1">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="flex items-center gap-2 rounded-lg p-1.5 text-[13px] font-semibold hover:bg-chalk">
                  <span className="[&>span]:size-8"><Icon item={item} round={round} /></span>
                  <span className="min-w-0 truncate">{item.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
    </>
  );
}

export default function SideRails({ brands, sections, brandsTitle, sectionsTitle, moreBrands, moreSections }:
  { brands: RailItem[]; sections: RailItem[]; brandsTitle: string; sectionsTitle: string; moreBrands: string; moreSections: string }) {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    // the top of the first row's boxes on the screen (the row's own top plus its 20 px top space), measured again as the page scrolls or resizes
    const hero = document.querySelector<HTMLElement>("section[aria-labelledby=home-h1]");
    const measure = () => { if (hero) setTop(Math.round(hero.getBoundingClientRect().top + parseFloat(getComputedStyle(hero).paddingTop || "0"))); };
    let scrolled = window.scrollY > 120;
    setRails((s) => ({ ...s, present: true, scrolled }));
    const onScroll = () => {
      const next = scrolled ? window.scrollY > 40 : window.scrollY > 120;   // two thresholds, so it cannot flicker at one spot
      measure();
      if (next === scrolled) return;
      scrolled = next;
      // back at the top: both columns are there again, and the buttons' "keep open" is cleared
      setRails((s) => ({ ...s, scrolled: next, ...(next ? {} : { pinned: { brands: false, sections: false }, hover: { brands: false, sections: false } }) }));
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", measure); setRails((s) => ({ ...s, present: false, scrolled: false, pinned: { brands: false, sections: false } })); };
  }, []);
  return (
    <>
      {brands.length > 0 && <Column side="brands" items={brands} title={brandsTitle} moreLabel={moreBrands} start top={top} />}
      {sections.length > 0 && <Column side="sections" items={sections} title={sectionsTitle} moreLabel={moreSections} start={false} top={top} />}
    </>
  );
}
