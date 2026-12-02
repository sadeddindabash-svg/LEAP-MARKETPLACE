// patch-supplier-freeze: Admin > Suppliers — sort, country filter, the supplier card (orders, last order, ⋯ menu) and Freeze / Unfreeze / Delete.
// patch-suppliers-navy (mockup A): navy supplier cards; a frozen supplier stays navy but iced over (frost, sparkles, a big faint ❄); the Country / Sort buttons on the navy bar.
import React, { useState, useEffect, useRef } from "react";
import { C, body, mono } from "./theme";
import { Badge } from "./components/ui";
import { TrustBadge } from "./SupplierVerificationCard";
import { CountryFlag } from "./Flag";
import { isoForCountry } from "./countryIso";
import { WaitingChips } from "./changesWaiting";      // patch-admin-changes-waiting
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function call(method, path, payload) {
  const response = await fetch(`${API_BASE_URL}/supplier${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const err = new Error(data.error || `Request failed (${response.status})`); err.code = data.code; throw err; }
  return data;
}

export const SUPPLIER_SORTS = [
  ["name", "Name A–Z"], ["country", "Country A–Z"], ["orders", "Most orders"], ["products", "Most products"], ["sales", "Most sales (¥, 90 days)"],
  ["last_order", "Last order (recent first)"], ["newest", "Newest joined"], ["oldest", "Oldest joined"], ["rating", "Best rating"],
];
/** The same country however it is written ("China", "الصين", "CN"): its code when known, else the name in capitals. */
export const countryKey = (country) => isoForCountry(country) || String(country || "").trim().toUpperCase();
const time = (t) => (t ? new Date(t).getTime() : 0);
export function sortSuppliers(list, by) {
  const name = (s) => String(s.name || "").toLowerCase();
  const cmp = {
    name: (a, b) => name(a).localeCompare(name(b)),
    country: (a, b) => String(a.country || "~").localeCompare(String(b.country || "~")) || name(a).localeCompare(name(b)),
    orders: (a, b) => (b.orderCount || 0) - (a.orderCount || 0) || name(a).localeCompare(name(b)),
    products: (a, b) => (b.listingCount || 0) - (a.listingCount || 0) || name(a).localeCompare(name(b)),
    sales: (a, b) => (b.sales90Cny || 0) - (a.sales90Cny || 0) || name(a).localeCompare(name(b)),
    last_order: (a, b) => time(b.lastOrderAt) - time(a.lastOrderAt) || name(a).localeCompare(name(b)),
    newest: (a, b) => time(b.createdAt) - time(a.createdAt),
    oldest: (a, b) => time(a.createdAt) - time(b.createdAt),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.ratingCount || 0) - (a.ratingCount || 0) || name(a).localeCompare(name(b)),
  }[by] || (() => 0);
  return [...list].sort(cmp);
}
const ago = (t) => {
  if (!t) return "—";
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : m < 60 * 24 * 60 ? `${Math.round(m / 1440)} d ago` : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
};

function Dropdown({ label, value, options, onChange, testId, dark = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const current = options.find((o) => o.value === value) || options[0];
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" data-testid={testId} onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open}
        style={{ ...body, display: "inline-flex", alignItems: "center", gap: 8, height: dark ? 34 : 38, boxSizing: "border-box", background: dark ? "rgba(255,255,255,0.08)" : "#fff", border: dark ? "1px solid rgba(255,255,255,0.22)" : `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", fontSize: 12.5, color: dark ? "#fff" : C.ink, cursor: "pointer", whiteSpace: "nowrap" }}>
        <b style={{ color: dark ? C.onNavyMuted : C.muted, fontWeight: 700 }}>{label}</b>{current.icon}{current.label} <span aria-hidden="true" style={{ color: dark ? C.onNavyMuted : C.muted }}>▾</span>
      </button>
      {open && (
        <div role="listbox" style={{ position: "absolute", top: 42, left: 0, zIndex: 30, minWidth: 220, maxHeight: 360, overflowY: "auto", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: "0 10px 30px rgba(11,49,70,0.15)", padding: 6 }}>
          {options.map((o) => (
            <button key={o.value} type="button" role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); setOpen(false); }}
              style={{ ...body, display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", border: "none", borderRadius: 8, padding: "7px 10px", fontSize: 12.5, cursor: "pointer", background: o.value === value ? C.ink : "transparent", color: o.value === value ? "#fff" : C.ink }}>
              {o.icon}{o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The Country and Sort buttons next to the search. */
export function SupplierSortControls({ suppliers, country, onCountry, sort, onSort, dark = false }) {
  const byCountry = new Map();
  for (const s of suppliers) {
    if (!s.country) continue;
    const key = countryKey(s.country);
    const e = byCountry.get(key) || { value: key, name: s.country, count: 0 };
    e.count += 1; byCountry.set(key, e);
  }
  const countries = [...byCountry.values()].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <Dropdown dark={dark} label="Country" value={country} onChange={onCountry} testId="supplier-country-filter"
        options={[{ value: "", label: "All countries" }, ...countries.map((c) => ({ value: c.value, label: `${c.name} (${c.count})`, icon: <CountryFlag country={c.name} /> }))]} />
      <Dropdown dark={dark} label="Sort" value={sort} onChange={onSort} testId="supplier-sort" options={SUPPLIER_SORTS.map(([value, label]) => ({ value, label }))} />
    </>
  );
}

function Menu({ s, onAction }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const item = (label, kind, color) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(false); onAction(kind); }}
      style={{ ...body, display: "block", width: "100%", textAlign: "left", border: "none", background: "transparent", borderRadius: 8, padding: "8px 10px", fontSize: 13, color: color || C.ink, cursor: "pointer" }}>{label}</button>
  );
  return (
    <div ref={ref} style={{ position: "relative" }} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" aria-label={`Actions for ${s.name}`} data-testid={`supplier-menu-${s.id}`} onClick={() => setOpen((v) => !v)}
        style={{ width: 30, height: 30, borderRadius: 8, border: "none", background: "rgba(255,255,255,0.95)", boxShadow: "0 1px 3px rgba(0,0,0,0.15)", cursor: "pointer", color: C.navy, fontWeight: 900, fontSize: 15, lineHeight: 1 }}>⋯</button>
      {open && (
        <div style={{ position: "absolute", right: 0, top: 34, zIndex: 30, width: 190, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: "0 10px 30px rgba(11,49,70,0.15)", padding: 6 }}>
          {item("Open supplier", "open")}
          {s.frozenAt ? item("☀ Unfreeze", "unfreeze", C.gauge) : item("❄ Freeze…", "freeze", "#1D4E89")}
          {item("🗑 Delete…", "delete", C.red)}
        </div>
      )}
    </div>
  );
}

const initialsOf = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

// patch-suppliers-3-per-line: 3 cards per line on a computer, 2 on a narrow window, 1 on a phone (the page has the side menu next to it)
export const SUPPLIER_GRID_CSS = ".leap-sup-grid{display:grid;gap:16px;grid-template-columns:repeat(3,minmax(0,1fr))}@media (max-width:1200px){.leap-sup-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:760px){.leap-sup-grid{grid-template-columns:minmax(0,1fr)}}";

/** One supplier on the Suppliers page. */
export function SupplierCard({ s, onOpen, onAction }) {
  const verified = s.verificationStatus === "verified";
  const frozen = Boolean(s.frozenAt);
  const soft = frozen ? "#D6EEFB" : C.onNavyMuted;
  const stat = (value, label, title) => (
    <div title={title} style={{ padding: "9px 12px", minWidth: 0 }}>
      <b style={{ ...mono, display: "block", fontSize: 13.5, color: frozen ? "#fff" : C.signal, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</b>
      <small style={{ ...body, fontSize: 10.5, fontWeight: 700, color: soft }}>{label}</small>
    </div>
  );
  return (
    <div data-testid={`supplier-row-${s.id}`} onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }}
      style={{ position: "relative", color: "#fff", background: frozen ? "linear-gradient(135deg, #0B3146 0%, #1F5574 58%, #3B7CA3 100%)" : `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, border: `1px solid ${frozen ? "#9FD3F2" : C.navyDeep}`, borderRadius: 14,
        boxShadow: frozen ? "0 0 0 1px #CFEAFB, 0 10px 24px rgba(59,124,163,0.25)" : "0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)", cursor: "pointer", display: "flex", flexDirection: "column" }}>
      {frozen && (
        <span aria-hidden="true" data-testid="supplier-ice" style={{ position: "absolute", inset: 0, borderRadius: 14, pointerEvents: "none", overflow: "hidden",
          background: "radial-gradient(circle at 12% 18%, rgba(255,255,255,0.55) 0 2px, transparent 3px), radial-gradient(circle at 78% 30%, rgba(255,255,255,0.45) 0 1.5px, transparent 3px), radial-gradient(circle at 40% 72%, rgba(255,255,255,0.4) 0 1.5px, transparent 3px), radial-gradient(circle at 88% 84%, rgba(255,255,255,0.5) 0 2px, transparent 3px), linear-gradient(160deg, rgba(214,240,255,0.36), rgba(214,240,255,0.05) 45%, rgba(214,240,255,0.28))" }}>
          <span style={{ position: "absolute", right: 8, bottom: 2, fontSize: 76, lineHeight: 1, color: "rgba(220,242,255,0.2)" }}>❄</span>
        </span>
      )}
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "14px 14px 12px", flex: 1 }}>
        <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: 12, overflow: "hidden", background: frozen ? "#E8F6FF" : "#fff", color: C.navy, border: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", ...body, fontSize: 13, fontWeight: 800, flexShrink: 0 }}>{s.logoUrl ? <img src={/^https?:/.test(s.logoUrl) ? s.logoUrl : `${API_BASE_URL}${s.logoUrl}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 12 }} /> : initialsOf(s.name)}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ ...body, fontSize: 14.5, fontWeight: 800, color: "#fff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
          <div style={{ ...body, fontSize: 12, color: soft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.country && <><CountryFlag country={s.country} />{" "}</>}{[s.country, s.contactEmail || "no contact email"].filter(Boolean).join(" · ")}</div>
          {s.verification && ((s.verification.trust && s.verification.trust.level !== "none") || (s.verification.license && s.verification.license.status !== "none") || s.verification.pendingChanges > 0 || s.waitingChange) && (      /* patch-license-expiry: the license chip beside the trust badge */
            <div style={{ marginTop: 5, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {s.verification.trust && s.verification.trust.level !== "none" && <TrustBadge trust={s.verification.trust} small />}
              <LicenseChip L={s.verification.license} />
              {s.waitingChange && <WaitingChips w={s.waitingChange} />}      {/* patch-admin-changes-waiting: what is waiting and for how long */}
              {!s.waitingChange && s.verification.pendingChanges > 0 && <span data-testid="changes-chip" title="Documents or payout account change waiting for your approval (open the supplier)" style={{ ...body, display: "inline-flex", alignItems: "center", fontSize: 10.5, fontWeight: 800, color: "#8A5A00", background: "#FFF1D6", border: "1px solid #F0D9A8", borderRadius: 999, padding: "3px 9px", whiteSpace: "nowrap" }}>✎ {s.verification.pendingChanges} change{s.verification.pendingChanges === 1 ? "" : "s"} to approve</span>}      {/* patch-supplier-lock */}
            </div>
          )}
        </div>
        {frozen ? <Badge label="❄ Frozen" color="#1F5574" bg="#DFF3FF" /> : verified ? <Badge label="Verified" color={C.gauge} bg={C.gaugeBg} /> : null}
        {s.verificationStatus === "rejected" && <Badge label="Rejected" color={C.red} bg={C.redBg} />}
        <Menu s={s} onAction={(kind) => (kind === "open" ? onOpen() : onAction(kind))} />
      </div>
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", borderTop: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.14)", borderRadius: frozen ? 0 : "0 0 14px 14px" }}>
        {stat((s.orderCount || 0).toLocaleString(), s.orderCount === 1 ? "order" : "orders")}
        {stat((s.listingCount || 0).toLocaleString(), s.listingCount === 1 ? "product" : "products")}
        {stat(ago(s.lastOrderAt), "last order")}
        {stat(new Date(s.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }), "joined", verified ? `Payment terms: ${s.paymentTermText || "—"}` : "Payment terms are set after verification")}
      </div>
      {frozen && (
        <div style={{ ...body, position: "relative", fontSize: 12, fontWeight: 600, color: "#EAF7FF", background: "rgba(223,243,255,0.16)", border: "1px solid rgba(223,243,255,0.35)", margin: "10px 12px 12px", borderRadius: 8, padding: "7px 10px" }}>
          Frozen {new Date(s.frozenAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{s.frozenReason ? `: “${s.frozenReason}”` : ""}. Products hidden, no new orders.
        </div>
      )}
    </div>
  );
}

// patch-license-expiry: where the supplier's business license stands, as a small chip (Suppliers cards). L = s.verification.license
export function LicenseChip({ L }) {
  if (!L || L.status === "none") return null;
  const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const [text, fg, bg, title] = L.status === "valid" ? [`License ✓ · ${L.daysLeft} days`, "#0F6B47", "#DDF5EA", `Valid until ${day(L.expiresOn)}`]
    : L.status === "no_expiry" ? ["License ✓ · no expiry", "#0F6B47", "#DDF5EA", "The supplier says the license has no expiry date"]
    : L.status === "soon" ? [L.daysLeft === 0 ? "License expires today" : `License expires in ${L.daysLeft} days`, "#8A5A00", "#FFF1D6", `Expires ${day(L.expiresOn)}. The supplier was reminded.`]
    : L.status === "frozen" ? ["❄ Frozen · license expired", "#B42318", "#FDE4E1", `Expired ${day(L.expiresOn)}; frozen automatically. Unfreeze at any time.`]
    : L.status === "no_date" ? ["License: expiry date missing", "#475467", "#EEF0F3", "A supplier from before the expiry date was asked for: they are asked to add it"]
    : L.overdue ? ["License expired", "#B42318", "#FDE4E1", `Expired ${day(L.expiresOn)}`]
    : [`License expired · freezes in ${Math.max(0, 10 + L.daysLeft)} days`, "#B42318", "#FDE4E1", `Expired ${day(L.expiresOn)}; frozen automatically on ${day(L.freezeOn)} unless a new license is uploaded`];
  return <span data-testid="license-chip" data-state={L.status} title={title} style={{ ...body, display: "inline-flex", alignItems: "center", fontSize: 10.5, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "3px 9px", whiteSpace: "nowrap" }}>{text}{L.review ? " · new one waiting" : ""}</span>;      {/* patch-supplier-lock */}
}

/** Freeze / Unfreeze / Delete, as a dialog. action = { kind: 'freeze' | 'unfreeze' | 'delete', s: supplier }. */
export function SupplierActionDialog({ action, onClose, onDone, onSessionExpired }) {
  const { kind, s } = action;
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (kind !== "delete") return;
    call("GET", `/${encodeURIComponent(s.id)}/delete-check`).then(setCheck).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  }, [kind, s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (method, path, payload, result) => {
    setBusy(true); setError(null);
    try { const data = await call(method, path, payload); onDone(result(data)); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); }
    finally { setBusy(false); }
  };
  const btn = (label, bg, color, onClick, disabled, testId, border = "none") => (
    <button type="button" data-testid={testId} disabled={busy || disabled} onClick={onClick}
      style={{ ...body, height: 38, padding: "0 16px", borderRadius: 9, border, background: busy || disabled ? "#E5E7EB" : bg, color: busy || disabled ? C.muted : color, fontSize: 13, fontWeight: 800, cursor: busy || disabled ? "default" : "pointer" }}>{label}</button>
  );
  const cancel = btn("Cancel", "#fff", C.ink, onClose, false, "supplier-action-cancel", `1px solid ${C.lineStrong}`);
  let content;
  if (kind === "freeze") {
    content = (<>
      <h3 style={{ margin: "0 0 8px", fontSize: 17, color: "#1D4E89" }}>❄ Freeze {s.name}?</h3>
      <div>While frozen:</div>
      <ul style={{ margin: "4px 0 10px", paddingLeft: 20 }}>
        <li>their products are hidden from the store and the app</li>
        <li>no new order can include them</li>
        <li>they can still sign in, finish orders already sent to them, answer returns and see payouts</li>
      </ul>
      <div style={{ color: C.muted }}>You can unfreeze at any time; the hidden products then come back.</div>
      <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} placeholder="Reason (the supplier reads it)…" data-testid="freeze-reason"
        style={{ ...body, width: "100%", boxSizing: "border-box", margin: "12px 0", border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "8px 10px", fontSize: 13, resize: "vertical" }} />
      <div style={{ display: "flex", gap: 8 }}>{btn(busy ? "Freezing…" : "Freeze supplier", "#1D4E89", "#fff", () => run("POST", `/${encodeURIComponent(s.id)}/freeze`, { reason }, (d) => ({ frozenAt: d.frozenAt, frozenReason: d.frozenReason })), !reason.trim(), "freeze-confirm")}{cancel}</div>
    </>);
  } else if (kind === "unfreeze") {
    content = (<>
      <h3 style={{ margin: "0 0 8px", fontSize: 17, color: C.gaugeInk || C.gauge }}>☀ Unfreeze {s.name}?</h3>
      <div>The products the freeze hid go back on sale{s.verificationStatus === "verified" ? "" : " once the supplier is verified"}, and new orders can include them again. The supplier is told.</div>
      {s.frozenReason && <div style={{ color: C.muted, marginTop: 8 }}>Frozen because: “{s.frozenReason}”</div>}
      {s.verification && s.verification.license && s.verification.license.status === "frozen" && (      /* patch-license-expiry */
        <div data-testid="unfreeze-license-note" style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "#FFF1D6", color: "#8A5A00", fontSize: 12.5 }}>
          Frozen automatically because the business license expired. Once you unfreeze, it is not frozen again for this same expired license; the supplier keeps seeing the banner until they upload a new one.
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>{btn(busy ? "Unfreezing…" : "Unfreeze supplier", C.gauge, "#fff", () => run("POST", `/${encodeURIComponent(s.id)}/unfreeze`, {}, () => ({ frozenAt: null, frozenReason: null })), false, "unfreeze-confirm")}{cancel}</div>
    </>);
  } else {
    const blocked = check && !check.canDelete;
    content = (<>
      <h3 style={{ margin: "0 0 8px", fontSize: 17, color: C.red }}>🗑 Delete {s.name}?</h3>
      {!check && !error && <div style={{ color: C.muted }}>Checking…</div>}
      {check && check.orderCount > 0 && <div>This supplier has <b>{check.orderCount} order{check.orderCount === 1 ? "" : "s"}</b>, so it cannot be deleted: orders, payouts and returns must keep their history. <b>Freeze it instead.</b></div>}
      {check && check.orderCount === 0 && check.blockers.length > 0 && <div>It is still used by <b>{check.blockers.join(", ")}</b>, so it cannot be deleted. <b>Freeze it instead.</b></div>}
      {check && check.canDelete && (<>
        <div>Removed for good: the supplier, its <b>{check.productCount}</b> product{check.productCount === 1 ? "" : "s"}, <b>{check.loginCount}</b> login{check.loginCount === 1 ? "" : "s"}, its messages and settings. This cannot be undone.</div>
        <div style={{ marginTop: 10, color: C.muted }}>Type the supplier name to confirm: <b style={{ color: C.ink }}>{s.name}</b></div>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} data-testid="delete-confirm-name"
          style={{ ...body, width: "100%", boxSizing: "border-box", margin: "8px 0 12px", border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "8px 10px", fontSize: 13 }} />
      </>)}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {blocked && !s.frozenAt && btn("Freeze instead", "#1D4E89", "#fff", () => onDone({ switchTo: "freeze" }), false, "delete-freeze-instead")}
        {check && check.canDelete && btn(busy ? "Deleting…" : "Delete for good", C.red, "#fff", () => run("DELETE", `/${encodeURIComponent(s.id)}`, { confirmName: typed }, () => ({ deleted: true })), typed.trim().toLowerCase() !== String(s.name).trim().toLowerCase(), "delete-confirm")}
        {cancel}
      </div>
    </>);
  }
  return (
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(11,23,36,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...body, width: 460, maxWidth: "100%", background: "#fff", borderRadius: 14, boxShadow: "0 20px 50px rgba(11,49,70,0.3)", padding: 20, fontSize: 13.5, lineHeight: 1.55, color: C.ink }}>
        {content}
        {error && <div role="alert" style={{ marginTop: 10, color: C.red, fontSize: 12.5 }}>{error}</div>}
      </div>
    </div>
  );
}

/** The supplier's own page: the Frozen note and the Freeze / Unfreeze / Delete buttons, in the header. */
export function SupplierDetailActions({ supplier, onChanged, onDeleted, onSessionExpired }) {
  const [action, setAction] = useState(null);
  const pill = (label, color, kind, testId) => (
    <button type="button" data-testid={testId} onClick={() => setAction({ kind, s: supplier })}
      style={{ ...body, height: 32, padding: "0 12px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)", color, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>{label}</button>
  );
  return (
    <>
      {supplier.frozenAt && <Badge label="❄ Frozen" color="#1D4E89" bg="#E8EEF7" />}
      {supplier.frozenAt ? pill("☀ Unfreeze", "#B7F0D2", "unfreeze", "detail-unfreeze") : pill("❄ Freeze", "#CFE0FA", "freeze", "detail-freeze")}
      {pill("🗑 Delete", "#FFC9C2", "delete", "detail-delete")}
      {supplier.frozenAt && supplier.frozenReason && <span style={{ ...body, fontSize: 12, color: "#CFE0FA" }}>“{supplier.frozenReason}”</span>}
      {action && <SupplierActionDialog action={action} onClose={() => setAction(null)} onSessionExpired={onSessionExpired}
        onDone={(r) => { if (r && r.switchTo) return setAction({ kind: r.switchTo, s: supplier }); setAction(null); if (r && r.deleted) onDeleted(); else onChanged(r || {}); }} />}
    </>
  );
}
