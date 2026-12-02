import React, { useState, useEffect, useRef } from "react";
import { C, body, mono } from "./theme";

/**
 * The admin's product card in the supplier portal's navy look (patch-products-navy, mockup A): photo on a light square with the
 * status and the OEM number, a tick box, a ⋯ menu (Send back to review, Delete); the name, category / part, the supplier in gold,
 * what it fits (brand, year); what a buyer pays with the supplier's own price beside it, the stock and Open.
 * Same props as ProductCard in ProductCards.jsx, plus catName (the category's name).
 */
const SYMBOL = { CNY: "¥", USD: "$", SAR: "SAR ", TRY: "₺", EUR: "€", AED: "AED " };
const STATUS = { active: ["Live", "#16603A", "#E3F4E8"], inactive: ["Hidden", "#636B78", "#EEEFF1"], translating: ["Translating", "#1F4F75", "#E5F0F8"] };
const PROBLEM = { no_price: "No price", no_size: "Needs size and weight", no_rule: "No shipping rule", error: "Price not worked out" };
const pill = (text, fg, bg) => <span style={{ ...body, display: "inline-block", fontSize: 10.5, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{text}</span>;
const money = (n) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const navyProductGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 14 };

export default function NavyProductCard({ p, apiBase = "", showStatus = true, catName, picked = false, onToggle, onOpen, onReview, onDelete }) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!menu) return undefined;
    const off = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [menu]);
  const st = STATUS[p.status] || [p.status, C.muted, "#EEF0F3"];
  const img = p.firstImage ? (/^(https?:|data:|blob:)/.test(p.firstImage) ? p.firstImage : `${apiBase}${p.firstImage.startsWith("/") ? "" : "/"}${p.firstImage}`) : null;
  const stock = Number(p.stockQuantity || 0);
  const category = [catName || p.category, p.part].filter(Boolean).join(" / ");
  const fits = [p.brand, p.year].filter(Boolean).join(" ");
  const hasMenu = Boolean(onReview || onDelete);
  const item = { ...body, display: "block", width: "100%", textAlign: "left", padding: "8px 12px", border: "none", background: "transparent", fontSize: 12.5, fontWeight: 700, cursor: "pointer" };
  return (
    <div data-testid="product-card" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onOpen?.(); }}
      style={{ position: "relative", display: "flex", flexDirection: "column", cursor: "pointer", minWidth: 0, color: "#C9D6E0", borderRadius: 14,
        background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, border: `1px solid ${picked ? C.signal : C.navyDeep}`,
        boxShadow: picked ? `0 0 0 2px ${C.signal}, 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)` : "0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)" }}>
      <div style={{ position: "relative", aspectRatio: "1 / 1", background: C.canvas || "#F4F6F8", borderRadius: 10, margin: "10px 10px 0", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {img ? <img src={img} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span aria-hidden="true" style={{ fontSize: 30, opacity: 0.35 }}>📦</span>}
        {showStatus && <span style={{ position: "absolute", left: 10, bottom: 8 }}>{pill(st[0], st[1], st[2])}</span>}
        {/* patch-admin-product-video: whether the supplier sent a video */}
        {p.hasVideo !== undefined && <span data-testid="card-video" style={{ ...body, position: "absolute", left: "50%", top: 8, transform: "translateX(-50%)", fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap", background: p.hasVideo ? "#E3F4EC" : "#FAE6E4", color: p.hasVideo ? "#13714B" : "#A82E25" }}>{p.hasVideo ? "▶ video" : "no video"}</span>}
        {p.oemNumber && <span style={{ ...mono, position: "absolute", right: 10, bottom: 8, maxWidth: "58%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 10.5, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.72)", borderRadius: 6, padding: "2px 7px" }}>{p.oemNumber}</span>}
      </div>
      {onToggle && (
        <label title={`Select ${p.name}`} onClick={(e) => e.stopPropagation()} style={{ position: "absolute", left: 18, top: 18, width: 22, height: 22, borderRadius: 7, boxSizing: "border-box", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
          background: picked ? C.signal : "rgba(255,255,255,0.95)", border: `1.5px solid ${picked ? (C.signalDark || C.signal) : (C.lineStrong || "#CBD1D8")}`, boxShadow: "0 1px 3px rgba(0,0,0,0.12)" }}>
          <input type="checkbox" aria-label={`Select ${p.name}`} checked={picked} onChange={onToggle} style={{ position: "absolute", opacity: 0, width: "100%", height: "100%", margin: 0, cursor: "pointer" }} />
          {picked && <span aria-hidden="true" style={{ fontSize: 13, fontWeight: 900, color: C.onSignal }}>✓</span>}
        </label>
      )}
      {hasMenu && (
        <div ref={menuRef} onClick={(e) => e.stopPropagation()} style={{ position: "absolute", right: 18, top: 18 }}>
          <button type="button" aria-label={`More for ${p.name}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}
            style={{ width: 26, height: 26, borderRadius: 8, border: "none", background: "rgba(255,255,255,0.95)", color: C.navy, fontWeight: 900, fontSize: 15, lineHeight: "20px", cursor: "pointer", boxShadow: "0 1px 3px rgba(0,0,0,0.12)" }}>⋯</button>
          {menu && (
            <div role="menu" style={{ position: "absolute", right: 0, top: 30, zIndex: 20, minWidth: 180, background: "#fff", borderRadius: 10, boxShadow: "0 10px 26px rgba(7,32,47,0.25)", overflow: "hidden", padding: "4px 0" }}>
              {onReview && <button type="button" role="menuitem" onClick={() => { setMenu(false); onReview(); }} style={{ ...item, color: C.ink }}>Send back to review</button>}
              {onDelete && <button type="button" role="menuitem" onClick={() => { setMenu(false); onDelete(); }} style={{ ...item, color: C.red }}>Delete</button>}
            </div>
          )}
        </div>
      )}
      <div style={{ ...body, padding: "10px 12px", flex: 1, minWidth: 0 }}>
        <div title={p.name} style={{ fontSize: 13.5, fontWeight: 800, color: "#fff", lineHeight: 1.3, overflowWrap: "anywhere" }}>{p.name}</div>
        {category && <div style={{ fontSize: 11.5, color: C.onNavyMuted, marginTop: 4, lineHeight: 1.4 }}>{category}</div>}
        {p.supplierName && <div style={{ fontSize: 11.5, fontWeight: 700, color: C.signal, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.supplierName}</div>}
        {fits && <div style={{ display: "inline-block", maxWidth: "100%", marginTop: 6, fontSize: 11, color: "#CFE0FA", background: "rgba(156,195,240,0.16)", borderRadius: 6, padding: "2px 7px", lineHeight: 1.45, boxSizing: "border-box" }}>Fits: {fits}</div>}
      </div>
      <div style={{ ...body, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "9px 12px", borderTop: "1px solid rgba(255,255,255,0.1)", background: "rgba(0,0,0,0.12)", borderRadius: "0 0 14px 14px" }}>
        <div style={{ flex: "1 0 100%", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 6, minWidth: 0 }}>
          {p.buyerPrice != null
            ? <span title="What a buyer pays now, before any discount" style={{ fontSize: 14.5, fontWeight: 800, color: "#fff", whiteSpace: "nowrap" }}>{SYMBOL[p.buyerCurrency] ?? `${p.buyerCurrency || ""} `}{money(p.buyerPrice)} <span style={{ fontSize: 10.5, color: C.onNavyMuted }}>buyer</span></span>
            : <span style={{ fontSize: 11.5, fontWeight: 800, color: "#FFB4AC" }}>{PROBLEM[p.buyerPriceProblem] || "No buyer price"}</span>}
          <span title="The supplier's own price" style={{ fontSize: 11, color: C.onNavyMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>supplier {SYMBOL[p.currencyCode] ?? `${p.currencyCode || ""} `}{Number(p.price || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
        <span>{stock <= 0 ? pill("Out of stock", C.redInk || C.red, C.redBg) : pill(`${stock} in stock`, stock < 10 ? (C.amberInk || C.amber) : (C.gaugeInk || C.gauge), stock < 10 ? C.amberBg : (C.gaugeBg || "#E3F4E8"))}</span>
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen?.(); }} style={{ ...body, marginLeft: "auto", height: 30, padding: "0 14px", borderRadius: 8, border: "none", background: C.signal, fontSize: 12, fontWeight: 800, color: C.onSignal, cursor: "pointer" }}>Open</button>
      </div>
    </div>
  );
}
