"use client";

/* patch-side-rails: the two header buttons, at the outer ends of the navy bar (brands on the start side, sections on the end side), on a wide
 * computer screen and only on a page that has the side columns (the home page). The mouse on a button shows its column; a click keeps it open
 * (or closes it again). Lit (gold on navy) while its column is showing after the page was scrolled down. */

import { hoverRail, railShown, setRails, useRails, type RailSide } from "./SideRails";

const ICON: Record<RailSide, React.ReactNode> = {
  brands: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3" /><path d="M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5" /></>,
  sections: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
};

function One({ side, label, start }: { side: RailSide; label: string; start: boolean }) {
  const s = useRails();
  const lit = s.scrolled && railShown(s, side);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={s.pinned[side]}
      data-testid={`side-rail-btn-${side}`}
      onMouseEnter={() => s.scrolled && hoverRail(side, true)}
      onMouseLeave={() => hoverRail(side, false)}
      onClick={() => s.scrolled && setRails((x) => ({ ...x, pinned: { ...x.pinned, [side]: !x.pinned[side] } }))}
      className={`absolute top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-xl border transition-colors min-[1440px]:grid ${start ? "start-3" : "end-3"} ${lit ? "border-signal bg-signal text-navy" : "border-white/20 text-white hover:bg-white/10"}`}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICON[side]}</svg>
    </button>
  );
}

export default function SideRailButtons({ brandsLabel, sectionsLabel }: { brandsLabel: string; sectionsLabel: string }) {
  const s = useRails();
  if (!s.present) return null;
  return (<><One side="brands" label={brandsLabel} start /><One side="sections" label={sectionsLabel} start={false} /></>);
}
