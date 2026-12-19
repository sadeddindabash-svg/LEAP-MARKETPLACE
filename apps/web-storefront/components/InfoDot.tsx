"use client";
// patch-info-dots: a title's description is behind a small "i" at the end of the title.
// patch-info-box-full: the box opens ON TOP of the page (in document.body, fixed), so no box around the title can cut it: under the "i"
// with a small arrow (above it near the bottom of the screen), always inside the screen, long text wrapped. A second click on the "i", a
// click anywhere else, Esc, scrolling or resizing closes it. The text stays in the page for screen readers (aria-describedby).
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Place = { left: number; top: number; arrow: number; below: boolean };

export default function InfoDot({ text, label = "More information", tone = "muted", className = "" }: { text: string; label?: string; tone?: "muted" | "onNavy" | "gold"; className?: string }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const id = useId();
  const btn = useRef<HTMLButtonElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);

  // where the box goes: under the "i" (or above it), kept 8 px inside the screen, the arrow pointing at the "i"
  useLayoutEffect(() => {
    if (!open || !btn.current || !box.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = box.current.offsetWidth, h = box.current.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    const rtl = getComputedStyle(btn.current).direction === "rtl";
    const centre = r.left + r.width / 2;
    let left = rtl ? centre - w + 24 : centre - 24;
    left = Math.max(8, Math.min(left, vw - w - 8));
    const below = r.bottom + 10 + h <= vh - 8 || r.top - 10 - h < 8;
    setPlace({ left, top: below ? r.bottom + 10 : r.top - 10 - h, arrow: Math.max(12, Math.min(centre - left, w - 12)), below });
  }, [open, text]);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const t = e.target as Node;
      if (btn.current && btn.current.contains(t)) return;
      if (box.current && box.current.contains(t)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!text) return null;
  const colour = tone === "onNavy" ? "border-signal text-signal" : tone === "gold" ? "border-[#8a6a00] text-[#8a6a00]" : "border-muted text-muted";
  return (
    <span className={`inline-flex align-middle ${className}`}>
      <button ref={btn} type="button" data-testid="info-dot" aria-label={label} aria-expanded={open} aria-describedby={id}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPlace(null); setOpen((v) => !v); }}
        className={`ms-2 grid size-5 flex-none place-items-center rounded-full border-[1.6px] text-[12px] font-extrabold leading-none opacity-90 hover:opacity-100 ${open ? "bg-current/15" : ""} ${colour}`}>
        <span className="italic" style={{ fontFamily: "Georgia, serif" }}>i</span>
      </button>
      {/* always in the page (hidden) for screen readers and tests; shown on top of the page when open */}
      <span id={id} data-testid="info-dot-text" hidden>{text}</span>
      {open && typeof document !== "undefined" && createPortal(
        <div ref={box} role="tooltip" data-testid="info-dot-box"
          style={{ position: "fixed", left: place ? place.left : -9999, top: place ? place.top : -9999, zIndex: 1000, visibility: place ? "visible" : "hidden" }}
          className="w-max max-w-[min(340px,calc(100vw-16px))] rounded-[12px] border border-line bg-white px-3.5 py-2.5 text-start text-[14px] font-medium leading-relaxed text-ink shadow-[0_14px_32px_-12px_rgba(7,32,47,.45)] [overflow-wrap:anywhere]">
          {place && (
            <span aria-hidden="true" className="absolute size-3 rotate-45 border-line bg-white"
              style={place.below ? { top: -7, left: place.arrow - 6, borderLeftWidth: 1, borderTopWidth: 1 } : { bottom: -7, left: place.arrow - 6, borderRightWidth: 1, borderBottomWidth: 1 }} />
          )}
          {text}
        </div>,
        document.body,
      )}
    </span>
  );
}
