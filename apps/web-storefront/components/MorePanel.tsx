"use client";

/* patch-more-panel: the floating panel behind "More" (the tablet's brands and sections boxes) and "⋯" (the side columns on a wide computer screen):
 * every item, 5 to a row, exactly 4 rows tall; more items scroll inside the panel. It closes with ✕, a tap outside it, Escape, or a choice.
 * Drawn at the end of the page (a portal), so nothing (the header, a side column) can sit over it. */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/LocLink";
import SafeImage from "@/components/SafeImage";
import PhotoBox from "@/components/PhotoBox";
import { resolveImageUrl } from "@/lib/api";
import type { RailItem } from "./SideRails";

export default function MorePanel({ title, items, round, onClose, closeLabel }: { title: string; items: RailItem[]; round: boolean; onClose: () => void; closeLabel: string }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.body);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";      // the page behind does not scroll while the panel is open
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = before; };
  }, [onClose]);
  if (!host) return null;
  return createPortal(
    <div data-testid="more-panel" className="fixed inset-0 z-[60] grid place-items-center p-4">
      <button type="button" aria-label={closeLabel} onClick={onClose} className="absolute inset-0 bg-[#07202f]/45" />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative w-[min(560px,100%)] rounded-[18px] bg-white px-4 pb-4 pt-3.5 text-ink shadow-[0_20px_50px_rgba(7,32,47,0.35)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-[15px] font-extrabold">{title}</p>
          <button type="button" aria-label={closeLabel} onClick={onClose} className="grid size-8 place-items-center rounded-full bg-chalk text-[#6b7a86] hover:bg-line">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        {/* 4 rows of 72 px with 12 px between them; the rest scroll */}
        <ul data-testid="more-panel-grid" className="grid max-h-[324px] auto-rows-[72px] grid-cols-5 gap-x-1.5 gap-y-3 overflow-y-auto overscroll-contain pe-1">
          {items.map((it) => (
            <li key={it.id} className="min-w-0">
              <Link href={it.href} onClick={onClose} className="group flex h-full flex-col items-center gap-1 text-center">
                {round ? (
                  <span className="relative grid size-[52px] shrink-0 place-items-center overflow-hidden rounded-full border-[1.5px] border-transparent bg-chalk text-[#8696a2] group-hover:border-signal">
                    {it.photo ? <SafeImage src={resolveImageUrl(it.photo)} alt="" fill sizes="52px" className="object-cover mix-blend-multiply" unoptimized /> : <span className="text-[11px] font-black uppercase">{it.name.slice(0, 3)}</span>}
                  </span>
                ) : <PhotoBox src={it.photo} className="size-[52px] shrink-0" sizes="52px" />}
                <span title={it.name} className="block w-full truncate text-[11px] font-bold leading-tight">{it.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    host,
  );
}
