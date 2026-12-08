import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";

// patch-category-visibility: what buyers really see (mockup "Why a product is missing from its category").
//   PartVisibility       the part card's footer: "3 on sale · 9 hidden" and the "Why hidden" window with the fix one click away
//   NoPartNotice         products whose part is not one of this category's parts any more
//   HiddenProductsBox    the Overview box: approved products buyers can't see (their part has no weight/size or no shipping rule)
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", gold: "#F9B317", red: "#B42318", redBg: "#FBE7E5", green: "#127A4B", greenBg: "#E6F5EE", amber: "#8A5A12", amberBg: "#FDF3E1", grey: "#EEF1F4" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };
async function call(method, path, onSessionExpired) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}` } });
  if (res.status === 401 && onSessionExpired) { onSessionExpired(); throw new Error("Your session has ended."); }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
export const fetchCategoryVisibility = (categoryId, onSessionExpired) => call("GET", `/catalog/categories/${encodeURIComponent(categoryId)}/visibility`, onSessionExpired);
const pill = (bg, color) => ({ ...font, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color, whiteSpace: "nowrap" });
const btn = (gold) => ({ ...font, minHeight: 32, padding: "0 12px", borderRadius: 8, border: gold ? "none" : "1px solid #CFD4DB", background: gold ? K.gold : "#fff", color: K.navy, fontSize: 12, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" });

export function PartVisibility({ part, vis, categoryId, onEdit, onFixed, onSessionExpired }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  if (!vis) return <span style={{ ...font, fontSize: 12, fontWeight: 700, color: K.muted }}>{part.productCount === undefined ? "" : `${part.productCount} ${part.productCount === 1 ? "product" : "products"}`}</span>;
  const hidden = vis.total - vis.onSale;
  const fix = async () => {
    setBusy(true); setMsg(null);
    try { const r = await call("POST", `/catalog/categories/${encodeURIComponent(categoryId)}/parts/${encodeURIComponent(part.id)}/fix-spelling`, onSessionExpired); setMsg(`${r.fixed} fixed`); if (onFixed) onFixed(); } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const rows = [
    ["unpriced", K.red, `No weight and size for "${part.nameEn}" (or no shipping rule fits)`, "They can't be priced, so buyers never see them. Set the weight and size once for the part.", <button key="b" type="button" style={btn(true)} onClick={() => { setOpen(false); onEdit(); }}>Set weight &amp; size</button>],
    ["review", K.amber, "Waiting for review", "Submitted by suppliers, not approved yet: Moderation.", null],
    ["draft", K.muted, "Drafts", "Not finished by the supplier (photos or details missing).", null],
    ["rejected", K.red, "Rejected", "Rejected in Moderation; the supplier was told why.", null],
    ["frozen", K.muted, "Supplier frozen", "Hidden while the supplier is frozen.", null],
    ["inactive", K.muted, "Hidden", "Hidden by the supplier or an admin.", null],
    ["spelling", K.green, "Part name written differently", "Matched anyway and counted as on sale; fix the spelling in one click.", <button key="s" type="button" style={btn(false)} disabled={busy} onClick={fix}>{busy ? "Fixing…" : "Fix spelling"}</button>],
  ].filter(([k]) => vis[k] > 0);
  return (
    <>
      <span data-testid="part-visibility" style={{ display: "inline-flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
        <span style={pill(K.greenBg, K.green)}>● {vis.onSale} on sale</span>
        {hidden > 0 && <button type="button" onClick={() => setOpen(true)} style={{ ...pill(K.redBg, K.red), border: "none", cursor: "pointer" }} title="Why hidden">{hidden} hidden ▾</button>}
        {hidden === 0 && vis.spelling > 0 && <button type="button" onClick={() => setOpen(true)} style={{ ...pill(K.grey, K.muted), border: "none", cursor: "pointer" }}>spelling ▾</button>}
      </span>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={`Why ${part.nameEn} products are hidden`} onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...font, background: "#fff", borderRadius: 14, padding: 18, width: 520, maxWidth: "100%", boxShadow: "0 16px 40px rgba(0,0,0,0.25)", color: K.ink }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: K.navy }}>{part.nameEn}</div>
            <div style={{ display: "flex", gap: 6, margin: "6px 0 12px", flexWrap: "wrap" }}>
              <span style={pill(K.greenBg, K.green)}>● {vis.onSale} on sale</span><span style={pill(K.redBg, K.red)}>{hidden} hidden</span><span style={pill(K.grey, K.muted)}>{vis.total} in all</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {rows.map(([k, color, title, text, action]) => (
                <div key={k} style={{ display: "flex", gap: 10, alignItems: "center", border: `1px solid ${K.line}`, borderRadius: 10, padding: 10 }}>
                  <span style={{ fontSize: 20, fontWeight: 800, color, minWidth: 30, textAlign: "center" }}>{vis[k]}</span>
                  <span style={{ flex: 1 }}><b style={{ display: "block", fontSize: 13 }}>{title}</b><span style={{ fontSize: 12, color: K.muted }}>{text}</span></span>
                  {action}
                </div>
              ))}
            </div>
            {msg && <div style={{ fontSize: 12.5, color: K.green, marginTop: 8 }}>{msg}</div>}
            <div style={{ textAlign: "right", marginTop: 12 }}><button type="button" style={btn(false)} onClick={() => setOpen(false)}>Close</button></div>
          </div>
        </div>
      )}
    </>
  );
}

export function NoPartNotice({ noPart }) {
  if (!noPart || !noPart.length) return null;
  const n = noPart.reduce((s, x) => s + x.count, 0);
  return (
    <div data-testid="no-part-notice" style={{ ...font, background: K.amberBg, color: K.amber, borderRadius: 10, padding: "10px 12px", fontSize: 12.5, marginBottom: 12 }}>
      <b>{n} product{n === 1 ? "" : "s"} in this category have a part that is not in the list below</b>, so no part tile shows them:{" "}
      {noPart.slice(0, 8).map((x) => `"${x.part}" (${x.count})`).join(", ")}{noPart.length > 8 ? "…" : ""}. Add the part, or move the products to an existing one.
    </div>
  );
}

export function HiddenProductsBox({ onSessionExpired }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { call("GET", "/catalog/visibility/unpriced", onSessionExpired).then(setData).catch(() => {}); }, []);      // eslint-disable-line react-hooks/exhaustive-deps
  if (!data || !data.hidden) return null;
  return (
    <div data-testid="hidden-products-box" style={{ ...font, background: "#fff", border: `1px solid ${K.line}`, borderLeft: `4px solid ${K.red}`, borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 24, fontWeight: 800, color: K.red }}>{data.hidden}</span>
        <span style={{ flex: 1, fontSize: 13 }}><b>approved products buyers can't see</b> · their part has no weight and size, or no shipping rule fits ({data.parts.length} part{data.parts.length === 1 ? "" : "s"}). Set them in Categories to put the products on sale.</span>
        <button type="button" onClick={() => setOpen((x) => !x)} style={btn(true)}>{open ? "Hide" : `Show the ${data.parts.length} part${data.parts.length === 1 ? "" : "s"}`}</button>
      </div>
      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
          {data.parts.slice(0, 40).map((g) => <div key={`${g.categoryId}|${g.part}`}><b>{g.category}</b> › {g.part} — {g.count} product{g.count === 1 ? "" : "s"}</div>)}
          <div style={{ fontSize: 11.5, color: K.muted }}>Checked {new Date(data.checkedAt).toLocaleTimeString()} (every 10 minutes).</div>
        </div>
      )}
    </div>
  );
}
