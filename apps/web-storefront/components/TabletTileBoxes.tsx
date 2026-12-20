"use client";

/* patch-tablet-home: on a tablet (768-1023 px) the home page's brands and sections are two boxes side by side, each with 2 rows of 4: seven icons
 * and a "More" that opens the rest in the same box (and "Show fewer" closes it). Not drawn on a phone or a computer (they keep their own rows). */

import { useState } from "react";
import Link from "@/components/LocLink";
import SafeImage from "@/components/SafeImage";
import PhotoBox from "@/components/PhotoBox";
import { resolveImageUrl } from "@/lib/api";
import type { RailItem } from "./SideRails";

const SHOWN = 7;

function Box({ title, items, round, moreLabel, fewerLabel, testId }: { title: string; items: RailItem[]; round: boolean; moreLabel: string; fewerLabel: string; testId: string }) {
  const [open, setOpen] = useState(false);
  const list = open ? items : items.slice(0, SHOWN);
  const icon = "size-[52px]";
  return (
    <div data-testid={testId} className="rounded-2xl border border-line bg-white px-3 pb-3 pt-2.5">
      <h2 className="mb-2 text-[14px] font-bold">{title}</h2>
      <ul className="grid grid-cols-4 gap-x-1.5 gap-y-2">
        {list.map((it) => (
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
            <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full flex-col items-center gap-1 text-center">
              <span className={`grid ${icon} place-items-center rounded-full border-[1.5px] border-dashed border-line text-lg font-bold text-muted`}>{open ? "−" : "⋯"}</span>
              <span className="block w-full truncate text-[11px] font-bold leading-tight text-muted">{open ? fewerLabel : moreLabel}</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

export default function TabletTileBoxes({ brands, sections, brandsTitle, sectionsTitle, moreLabel, fewerLabel }:
  { brands: RailItem[]; sections: RailItem[]; brandsTitle: string; sectionsTitle: string; moreLabel: string; fewerLabel: string }) {
  if (!brands.length && !sections.length) return null;
  return (
    <section data-testid="tablet-tile-boxes" aria-label={`${brandsTitle} · ${sectionsTitle}`} className="mx-auto hidden max-w-7xl grid-cols-2 items-start gap-3.5 px-8 pt-4 md:max-lg:grid">
      {brands.length > 0 && <Box testId="tablet-brands" title={brandsTitle} items={brands} round moreLabel={moreLabel} fewerLabel={fewerLabel} />}
      {sections.length > 0 && <Box testId="tablet-sections" title={sectionsTitle} items={sections} round={false} moreLabel={moreLabel} fewerLabel={fewerLabel} />}
    </section>
  );
}
