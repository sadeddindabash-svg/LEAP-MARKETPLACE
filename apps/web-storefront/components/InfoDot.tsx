"use client";
// patch-info-dots: a title's description is behind a small "i" at the end of the title: click (or tap) to open it in a small box under
// the title; click again, anywhere else, or press Esc to close. The text stays in the page for screen readers (aria-describedby).
import { useEffect, useId, useRef, useState } from "react";

export default function InfoDot({ text, label = "More information", tone = "muted", className = "" }: { text: string; label?: string; tone?: "muted" | "onNavy" | "gold"; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!text) return null;
  const colour = tone === "onNavy" ? "border-signal text-signal" : tone === "gold" ? "border-[#8a6a00] text-[#8a6a00]" : "border-muted text-muted";
  return (
    <span ref={ref} className={`relative inline-flex align-middle ${className}`}>
      <button type="button" data-testid="info-dot" aria-label={label} aria-expanded={open} aria-describedby={id} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }}
        className={`ms-2 grid size-5 flex-none place-items-center rounded-full border-[1.6px] text-[12px] font-extrabold not-italic leading-none opacity-90 hover:opacity-100 ${colour}`}>
        <span className="italic" style={{ fontFamily: "Georgia, serif" }}>i</span>
      </button>
      <span id={id} role="note" data-testid="info-dot-text" hidden={!open}
        className="absolute start-0 top-full z-30 mt-2 w-max max-w-[min(340px,80vw)] rounded-[10px] border border-line bg-white px-3 py-2 text-start text-[13px] font-medium normal-case leading-snug tracking-normal text-ink shadow-[0_10px_24px_-12px_rgba(0,0,0,.45)]">
        {text}
      </span>
    </span>
  );
}
