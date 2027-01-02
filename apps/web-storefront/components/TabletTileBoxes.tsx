"use client";

/* patch-tablet-home: on a tablet (768-1023 px) the home page's brands and sections are two boxes side by side. Not drawn on a phone or a computer.
 * patch-more-panel: each box is one row with no title and no arrow: 4 icons and "More", which opens the floating panel (MorePanel: 4 rows, scrolls).
 * patch-top-selling-layout: on a tablet held sideways (1024-1279 px) "More" instead adds one more row in the box each time; when every one shows,
 * it turns into "Less" (back to one row). Held upright (768-1023 px) "More" still opens the panel. */

import { useCallback, useEffect, useState } from "react";
import Link from "@/components/LocLink";
import SafeImage from "@/components/SafeImage";
import PhotoBox from "@/components/PhotoBox";
import { resolveImageUrl } from "@/lib/api";
import MorePanel from "./MorePanel";
import type { RailItem } from "./SideRails";

const SHOWN = 4;
const PER_ROW = 5;
const LANDSCAPE = "(min-width: 1024px)";

/** patch-top-selling-layout: true on a tablet held sideways (the boxes are drawn from 768 to 1279 px only). */
function useLandscape() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(LANDSCAPE);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return on;
}

function Box({ title, items, round, moreLabel, lessLabel, closeLabel, testId }: { title: string; items: RailItem[]; round: boolean; moreLabel: string; lessLabel: string; closeLabel: string; testId: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const landscape = useLandscape();
  const [rows, setRows] = useState(1);
  useEffect(() => { if (!landscape) setRows(1); }, [landscape]);
  // one row: 4 and More. Each More adds a row of 5 cells (the last cell of the last row is More), until every item shows and More turns into Less.
  const all = rows > 1 && items.length <= rows * PER_ROW;
  const shown = rows === 1 ? SHOWN : all ? items.length : rows * PER_ROW - 1;
  const icon = "size-[52px]";
  return (
    <div data-testid={testId} aria-label={title} role="group" className="rounded-2xl border border-line bg-white p-2.5">
      <ul className="grid grid-cols-5 gap-x-1.5 gap-y-2.5">
        {items.slice(0, shown).map((it) => (
          <li key={it.id} className="min-w-0">
            <Link href={it.href} className="group flex flex-col items-center gap-1 text-center">
              {round ? (
                <span className={`relative grid ${icon} place-items-center overflow-hidden rounded-full border-[1.5px] border-transparent bg-chalk text-[#8696a2] group-hover:border-signal`}>
                  {it.photo ? <SafeImage src={resolveImageUrl(it.photo)} alt="" fill sizes="52px" className="object-cover mix-blend-multiply" unoptimized /> : <span className="text-[11px] font-black uppercase">{it.name.slice(0, 3)}</span>}
                </span>
              ) : <PhotoBox src={it.photo} className={icon} sizes="52px" />}
              <span title={it.name} className="block w-full truncate text-[11px] font-bold leading-tight">{it.name}</span>
            </Link>
          </li>
        ))}
        {items.length > SHOWN && (
          <li className="min-w-0">
            {landscape ? (
              <button type="button" data-testid={`${testId}-${all ? "less" : "more"}`} aria-expanded={all} onClick={() => setRows(all ? 1 : rows + 1)} className="flex w-full flex-col items-center gap-1 text-center">
                <span className={`grid ${icon} place-items-center rounded-full border-[1.5px] border-dashed border-line text-lg font-bold text-muted`}>{all ? "−" : "⋯"}</span>
                <span className="block w-full truncate text-[11px] font-bold leading-tight text-muted">{all ? lessLabel : moreLabel}</span>
              </button>
            ) : (
              <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="flex w-full flex-col items-center gap-1 text-center">
                <span className={`grid ${icon} place-items-center rounded-full border-[1.5px] border-dashed border-line text-lg font-bold text-muted`}>⋯</span>
                <span className="block w-full truncate text-[11px] font-bold leading-tight text-muted">{moreLabel}</span>
              </button>
            )}
          </li>
        )}
      </ul>
      {open && <MorePanel title={title} items={items} round={round} onClose={close} closeLabel={closeLabel} />}
    </div>
  );
}

export default function TabletTileBoxes({ brands, sections, brandsTitle, sectionsTitle, moreLabel, fewerLabel, lessLabel = "Less" }:
  { brands: RailItem[]; sections: RailItem[]; brandsTitle: string; sectionsTitle: string; moreLabel: string; fewerLabel: string; lessLabel?: string }) {
  if (!brands.length && !sections.length) return null;
  return (
    <section data-testid="tablet-tile-boxes" aria-label={`${brandsTitle} · ${sectionsTitle}`} className="mx-auto hidden max-w-7xl grid-cols-2 items-start gap-3.5 px-8 pt-4 md:max-lg:grid lg:max-xl:grid lg:max-xl:gap-5 lg:max-xl:pt-5">      {/* patch-big-tablet: also on a 1024-1279 px screen */}
      {brands.length > 0 && <Box testId="tablet-brands" title={brandsTitle} items={brands} round moreLabel={moreLabel} lessLabel={lessLabel} closeLabel={fewerLabel} />}
      {sections.length > 0 && <Box testId="tablet-sections" title={sectionsTitle} items={sections} round={false} moreLabel={moreLabel} lessLabel={lessLabel} closeLabel={fewerLabel} />}
    </section>
  );
}
