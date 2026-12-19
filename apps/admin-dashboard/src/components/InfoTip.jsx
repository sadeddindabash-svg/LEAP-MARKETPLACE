// patch-info-dots (as the supplier portal's patch-supplier-info-tips): an "i" button beside a title; a tap or click shows the title's description in a small card (a tap or click
// anywhere else, Esc or scrolling closes it). Used in place of the grey description lines, on every device.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function InfoTip({ text, dark = false, size = 18, testId = "info-tip" }) {
  const [at, setAt] = useState(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!at) return undefined;
    const away = (e) => {
      if (btn.current && btn.current.contains(e.target)) return;
      if (e.target && e.target.closest && e.target.closest("[data-info-pop]")) return;
      setAt(null);
    };
    const key = (e) => { if (e.key === "Escape") setAt(null); };
    const close = () => setAt(null);
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [at]);
  if (!text) return null;
  const open = () => {
    const r = btn.current.getBoundingClientRect();
    const W = Math.min(300, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8));
    const below = r.bottom + 160 < window.innerHeight;
    setAt(below ? { left, top: r.bottom + 8, W } : { left, bottom: window.innerHeight - r.top + 8, W });
  };
  return (
    <>
      <button ref={btn} type="button" data-testid={testId} aria-label="i" aria-expanded={Boolean(at)}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); if (at) setAt(null); else open(); }}
        style={{ display: "inline-grid", placeItems: "center", width: size, height: size, flex: "none", padding: 0, margin: 0, boxSizing: "border-box", borderRadius: "50%",
          border: `1.5px solid ${dark ? "rgba(255,255,255,0.6)" : "#9AA3AF"}`, background: at ? (dark ? "rgba(255,255,255,0.18)" : "#EEF1F4") : "transparent",
          color: dark ? "#fff" : "#636B78", fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontWeight: 700, fontSize: Math.round(size * 0.62), lineHeight: 1,
          letterSpacing: 0, textTransform: "none", cursor: "pointer", verticalAlign: "middle" }}>i</button>
      {at && createPortal(
        <div data-info-pop="" role="tooltip" style={{ position: "fixed", zIndex: 3000, left: at.left, top: at.top, bottom: at.bottom, width: at.W, boxSizing: "border-box",
          background: "#fff", color: "#14171C", border: "1px solid #E4E6EA", borderRadius: 12, padding: "10px 12px", boxShadow: "0 12px 32px rgba(7,32,47,0.22)",
          fontFamily: "'Manrope', 'Noto Sans SC', sans-serif", fontSize: 12.5, fontWeight: 500, lineHeight: 1.55, whiteSpace: "pre-line", textAlign: "start", letterSpacing: 0, textTransform: "none" }}>
          {text}
        </div>,
        document.body
      )}
    </>
  );
}
