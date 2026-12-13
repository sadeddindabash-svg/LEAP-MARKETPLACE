import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-gulf-courier: on the order page, under a part's photo check, for a part going to a Gulf buyer (Saudi → Gulf). LEAP's courier collects
// the parcel and LEAP pays it: book the pickup on the courier's website with LEAP's account, then type it here. The supplier is told at once, and
// the courier's cost goes into Shipping costs (and Profits) next to what the buyer paid for shipping. Shows nothing for any other part.

async function call(method, path, payload) {
  const res = await fetch(`${API_BASE_URL}/local-sales/gulf/parts${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const field = { ...body, height: 36, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 10px", background: "#fff", fontSize: 13.5, fontWeight: 600, color: C.ink, width: "100%" };
const lbl = { ...body, display: "grid", gap: 4, fontSize: 11.5, fontWeight: 700, color: C.muted };

export default function GulfCourierBox({ subOrderId, onChanged, onSessionExpired }) {
  const [g, setG] = useState(undefined);
  const [f, setF] = useState({ courier: "Aramex", trackingNumber: "", pickupOn: "", costSar: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const fill = (gulf) => {
    setG(gulf);
    if (gulf && gulf.booking) setF({ courier: gulf.booking.courier, trackingNumber: gulf.booking.trackingNumber, pickupOn: gulf.booking.pickupOn || "", costSar: gulf.booking.costSar == null ? "" : String(gulf.booking.costSar) });
  };
  useEffect(() => {
    call("GET", `/${subOrderId}`).then((d) => fill(d.gulf)).catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setG(null); });
  }, [subOrderId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return null;

  const cur = g.currency;
  const set = (k, v) => { setF({ ...f, [k]: v }); setNote(null); };
  const cost = f.costSar === "" ? null : Number(f.costSar);
  const diff = cost != null && Number.isFinite(cost) && g.shippingPaid != null ? g.shippingPaid - cost : null;
  const shipped = ["shipped_to_buyer", "delivered"].includes(g.shipmentStatus);
  const [badge, color, bg] = !g.photosApproved ? ["Waiting for the photo check", C.muted, "#EEEFF1"]
    : shipped ? ["Collected by the courier", C.gaugeInk, C.gaugeBg]
      : g.booking ? ["Booked · supplier told", C.gaugeInk, C.gaugeBg] : ["Book the pickup", C.amberInk || "#8A5A12", C.amberBg];
  const ready = g.photosApproved && f.trackingNumber.replace(/\s/g, "").length >= 4 && /^\d{4}-\d{2}-\d{2}$/.test(f.pickupOn);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const d = await call("PUT", `/${subOrderId}`, { courier: f.courier, trackingNumber: f.trackingNumber, pickupOn: f.pickupOn, costSar: f.costSar === "" ? null : Number(f.costSar) });
      fill(d.gulf); setNote(g.booking ? "Saved · the supplier is told about the change" : "Saved · the supplier is told"); if (onChanged) onChanged();
    } catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); }
    setBusy(false);
  };

  return (
    <div data-testid="gulf-courier-box" style={{ margin: "8px 0 0", padding: 12, background: "#fff", border: `1.5px solid ${g.booking ? C.line : C.signal}`, borderRadius: 10, display: "grid", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "space-between" }}>
        <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, letterSpacing: "0.04em" }}>GULF COURIER · LEAP PAYS · TO {String(g.toCountry).toUpperCase()}</span>
        <span data-testid="gulf-courier-state" style={{ ...body, fontSize: 12, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "3px 10px" }}>{badge}</span>
      </div>
      <div style={{ ...body, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>
        {g.photosApproved
          ? <>Book the pickup from <b style={{ color: C.ink }}>{g.supplierName}</b> with LEAP's courier account on the courier's website, then type it here. The supplier hands the parcel over and presses "Mark as shipped"; nothing is taken from their payout.</>
          : <>When the photos are approved, book the pickup from <b style={{ color: C.ink }}>{g.supplierName}</b> with LEAP's courier account and type it here.</>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <label style={lbl}>Courier<select aria-label="Courier" value={f.courier} disabled={!g.photosApproved} onChange={(e) => set("courier", e.target.value)} style={field}>{(g.couriers || []).map((c) => <option key={c}>{c}</option>)}</select></label>
        <label style={lbl}>Tracking number<input aria-label="Tracking number" value={f.trackingNumber} disabled={!g.photosApproved} onChange={(e) => set("trackingNumber", e.target.value)} placeholder="from the courier" style={field} /></label>
        <label style={lbl}>Pickup day<input aria-label="Pickup day" type="date" value={f.pickupOn} disabled={!g.photosApproved} onChange={(e) => set("pickupOn", e.target.value)} style={field} /></label>
        <label style={lbl}>Courier's cost ({cur})<input aria-label="Courier's cost" type="number" min="0" step="0.01" value={f.costSar} disabled={!g.photosApproved} onChange={(e) => set("costSar", e.target.value)} placeholder="when you know it" style={field} /></label>
      </div>
      <div style={{ ...body, fontSize: 12.5, color: C.muted }}>
        Buyer paid for shipping and clearing: <b style={{ color: C.ink }}>{g.shippingPaid == null ? "–" : `${cur} ${g.shippingPaid.toFixed(2)}`}</b>
        {diff != null && <> · difference <b data-testid="gulf-courier-diff" style={{ color: diff >= 0 ? C.gauge : C.red }}>{diff >= 0 ? "+" : "−"} {cur} {Math.abs(diff).toFixed(2)}</b></>}
        {cost == null && g.photosApproved && <> · the cost can be added later (Shipping costs and Profits use it)</>}
      </div>
      {error && <div role="alert" style={{ ...body, color: C.red, background: C.redBg, borderRadius: 8, padding: 8, fontSize: 12.5 }}>{error}</div>}
      {g.photosApproved && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button type="button" data-testid="gulf-courier-save" disabled={!ready || busy} onClick={save}
            style={{ ...body, minHeight: 38, border: "none", borderRadius: 9, padding: "0 16px", background: ready && !busy ? C.signal : "#EEF2F6", color: ready && !busy ? C.onSignal : C.muted, fontWeight: 900, cursor: ready && !busy ? "pointer" : "default" }}>
            {busy ? "Saving…" : g.booking ? "Save the change and tell the supplier" : "Save and tell the supplier"}
          </button>
          {note && <span style={{ ...body, fontSize: 12.5, color: C.gauge, fontWeight: 700 }}>{note}</span>}
          {g.booking && !note && <span style={{ ...body, fontSize: 12, color: C.muted }}>Booked {new Date(g.booking.bookedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{g.booking.bookedByName ? ` by ${g.booking.bookedByName}` : ""}</span>}
        </div>
      )}
    </div>
  );
}
