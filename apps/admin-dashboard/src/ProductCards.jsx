import React from "react";
import { PackageSearch, Pencil, RotateCcw, Trash2, AlertTriangle, Check, X } from "lucide-react";
import { C, disp, body, mono } from "./theme";
import { usePhotoPass, withPass } from "./PhotoMark";      // patch-moderation-classify
import { CardMenu, cardStyle } from "./CatalogCards";

// patch-product-cards: Products > All / Live / Hidden products and Moderation as cards (the same look as Categories and Vehicle data).
// A product card: photo (OEM number on it, the status on the All tab), name, category / part, supplier;
// at the bottom the price a buyer pays (in $, for the default delivery country), the stock, and the supplier's own price (RMB).

export const productGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 14 };

const photoSrc = (url, apiBase) => (url ? (url.startsWith("http") ? url : `${apiBase}${url}`) : null);
const money = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// RMB for the Chinese currency (how the suppliers and the admin say it), every other code as it is
export const supplierCurrency = (code) => (code === "CNY" ? "RMB" : code || "");

const PROBLEM_TEXT = {
  no_size: ["No weight or size", "The buyer price needs the part's weight and size (on the product or its part)."],
  no_rule: ["No delivery price", "No delivery rule fits this product and no general shipping price is set."],
  no_price: ["No supplier price", "The supplier's price is 0 or missing."],
  error: ["Price not worked out", "The buyer price could not be worked out right now."],
};

const STATUS = {
  active: ["Live", C.gaugeInk, C.gaugeBg],
  inactive: ["Hidden", C.muted, "#EEF0F3"],
  translating: ["Waiting for review", C.amberInk, C.amberBg],
};

function Tick({ checked, onToggle, label }) {
  return (
    <label onClick={(e) => e.stopPropagation()} title={label}
      style={{ position: "absolute", left: 10, top: 10, zIndex: 2, width: 22, height: 22, borderRadius: 7, boxSizing: "border-box", cursor: "pointer",
        display: "flex", alignItems: "center", justifyContent: "center", background: checked ? C.signal : "rgba(255,255,255,0.95)",
        border: `1.5px solid ${checked ? C.signalDark : C.lineStrong}`, boxShadow: "0 1px 3px rgba(0,0,0,0.12)" }}>
      <input type="checkbox" aria-label={label} checked={checked} onChange={onToggle} style={{ position: "absolute", opacity: 0, width: "100%", height: "100%", margin: 0, cursor: "pointer" }} />
      {checked && <Check size={14} color={C.onSignal} strokeWidth={3} />}
    </label>
  );
}

function Photo({ url, apiBase, children }) {
  usePhotoPass();      // patch-moderation-classify: admin cards show the photos without the Leap mark (the admin's pass)
  const src = withPass(photoSrc(url, apiBase));
  return (
    <div style={{ position: "relative", aspectRatio: "4 / 3", background: C.canvas, borderRadius: "14px 14px 0 0", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
      {src ? <img src={src} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <PackageSearch size={28} color={C.muted} />}
      {children}
    </div>
  );
}

const pill = (label, color, bg, extra) => <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap", ...extra }}>{label}</span>;
const oemTag = (oem) => oem ? <span style={{ ...mono, position: "absolute", right: 10, bottom: 8, maxWidth: "62%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 10.5, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.72)", borderRadius: 6, padding: "2px 7px" }}>{oem}</span> : null;

function stockPill(n) {
  if (n == null) return null;
  if (n <= 0) return pill("Out of stock", C.redInk, C.redBg);
  if (n < 5) return pill(`${n} in stock`, C.amberInk, C.amberBg);
  return pill(`${n} in stock`, C.gaugeInk, C.gaugeBg);
}

/** One product of All / Live / Hidden products. */
export function ProductCard({ p, apiBase, showStatus, buyerCountry, picked, onToggle, onOpen, onReview, onDelete }) {
  const status = STATUS[p.status];
  const problem = p.buyerPriceProblem ? PROBLEM_TEXT[p.buyerPriceProblem] || PROBLEM_TEXT.error : null;
  const menu = [
    { label: "Open and edit", icon: <Pencil size={14} color={C.torque} />, onClick: onOpen },
    ...(onReview ? [{ label: "Send back to review", icon: <RotateCcw size={14} color={C.navy} />, onClick: onReview }] : []),
    { label: "Delete…", danger: true, icon: <Trash2 size={14} color={C.red} />, onClick: onDelete },
  ];
  return (
    <div data-testid="product-card" style={{ ...cardStyle, boxShadow: picked ? `0 0 0 2px ${C.signal}` : cardStyle.boxShadow, borderColor: picked ? C.signal : C.line }}>
      <div onClick={onOpen} role="button" tabIndex={0} aria-label={`Open ${p.name}`} onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }} style={{ cursor: "pointer", flex: 1, display: "flex", flexDirection: "column" }}>
        <Photo url={p.firstImage} apiBase={apiBase}>
          {showStatus && status && <span style={{ position: "absolute", left: 10, bottom: 8 }}>{pill(status[0], status[1], status[2])}</span>}
          {oemTag(p.oemNumber)}
        </Photo>
        <div style={{ padding: "10px 12px 10px", flex: 1 }}>
          <div title={p.name} style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 35 }}>{p.name}</div>
          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.category}{p.part ? ` / ${p.part}` : ""}</div>
          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.supplierName || "—"}</div>
        </div>
      </div>
      <Tick checked={picked} onToggle={onToggle} label={`Select ${p.name}`} />
      <CardMenu label={`${p.name} options`} items={menu} />
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, padding: "8px 12px 9px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ ...body, display: "block", fontSize: 10, fontWeight: 800, letterSpacing: "0.06em", color: C.muted, whiteSpace: "nowrap" }}>BUYER{buyerCountry ? ` · ${buyerCountry}` : ""}</span>
          {problem
            ? <span title={problem[1]} data-testid="buyer-price-problem" style={{ ...body, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 6, padding: "2px 7px", whiteSpace: "nowrap" }}><AlertTriangle size={12} /> {problem[0]}</span>
            : <span data-testid="buyer-price" style={{ ...disp, fontSize: 15, fontWeight: 800, color: C.ink, whiteSpace: "nowrap" }}>{p.buyerPrice == null ? "—" : p.buyerCurrency && p.buyerCurrency !== "USD" ? `${money(p.buyerPrice)} ${supplierCurrency(p.buyerCurrency)}` : `${money(p.buyerPrice)} $`}</span>}
        </span>
        <span style={{ marginLeft: "auto", textAlign: "right", minWidth: 0 }}>
          {stockPill(p.stockQuantity)}
          <span data-testid="supplier-price" style={{ ...body, display: "block", fontSize: 11, color: C.muted, marginTop: 4, whiteSpace: "nowrap" }}>Supplier: {money(p.price)} {supplierCurrency(p.currencyCode)}</span>
        </span>
      </div>
    </div>
  );
}

/** One listing waiting in Moderation: Review & approve and Reject at the bottom (the review itself opens under the cards). */
export function ModerationCard({ m, apiBase, picked, onToggle, onReview, onReject, busy, active }) {
  return (
    <div data-testid="moderation-card" style={{ ...cardStyle, boxShadow: active || picked ? `0 0 0 2px ${C.signal}` : cardStyle.boxShadow, borderColor: active || picked ? C.signal : C.line }}>
      <Photo url={m.images && m.images[0]} apiBase={apiBase}>
        {m.submittedAt && <span style={{ position: "absolute", left: 10, bottom: 8 }}>{pill(`Submitted ${new Date(m.submittedAt).toLocaleDateString()}`, C.amberInk, C.amberBg)}</span>}
        {oemTag(m.oemNumber)}
      </Photo>
      <Tick checked={picked} onToggle={onToggle} label={`Select ${m.nameZh || m.name}`} />
      <div style={{ padding: "10px 12px", flex: 1 }}>
        <div style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{m.nameZh || m.name}</div>
        <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.supplierName}</div>
        <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{[m.category, m.part].filter(Boolean).join(" · ")}</div>
        {m.flags && m.flags.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
            {m.flags.map((f) => <span key={f} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 999, padding: "2px 8px" }}><AlertTriangle size={11} />{f}</span>)}
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 6, padding: "9px 12px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
        <button type="button" disabled={busy} onClick={onReview} aria-label="Review & Approve"
          style={{ ...body, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, height: 32, borderRadius: 8, border: "none", background: C.gaugeBg, color: C.gaugeInk, fontSize: 12, fontWeight: 800, cursor: busy ? "default" : "pointer", whiteSpace: "nowrap" }}><Check size={13} />Review</button>
        <button type="button" disabled={busy} onClick={onReject} aria-label="Reject"
          style={{ ...body, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, height: 32, borderRadius: 8, border: "none", background: C.redBg, color: C.redInk, fontSize: 12, fontWeight: 800, cursor: busy ? "default" : "pointer", whiteSpace: "nowrap" }}><X size={13} />Reject</button>
      </div>
    </div>
  );
}
