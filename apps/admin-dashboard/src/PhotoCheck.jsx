// patch-direct-inspection: Admin > Orders > "📷 Photo check" and the part's photo check on the Order page.
// A supplier outside China ships straight to the buyer once Leap has approved its 6 photos (services/api/src/modules/directInspection).
import React, { useState, useEffect } from "react";
import { C, body, mono } from "./theme";
import { PlateChip, EnlargeablePhoto } from "./components/ui";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function call(method, path, payload) {
  const response = await fetch(`${API_BASE_URL}/direct-inspection${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
const src = (u) => (/^(https?:|data:|blob:)/.test(u) ? u : `${API_BASE_URL}${u.startsWith("/") ? "" : "/"}${u}`);
const ago = (t) => {
  if (!t) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
const STATUS = {
  draft: ["The supplier is adding photos", C.muted, "#EEEFF1"], submitted: ["Photos to check", C.amber, C.amberBg], redo: ["New photos asked for", C.amber, C.amberBg],
  approved: ["Approved: the supplier may ship", C.gauge, C.gaugeBg], rejected: ["Rejected: do not ship", C.red, C.redBg],
};

/** How many parts wait for Leap's check (the number on the tab). */
export function usePhotoCheckCount(enabled, onSessionExpired) {
  const [count, setCount] = useState(0);
  const load = () => call("GET", "/admin/queue").then((list) => setCount(Array.isArray(list) ? list.length : 0)).catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });
  useEffect(() => {
    if (!enabled) return undefined;
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return [count, load];
}

// patch-photo-reject-next: a reject note that talks about the photos themselves (blurry, unclear, take again) is usually a "take again"
const PHOTO_WORDS = /photo|picture|pic\b|image|blur|unclear|clear|dark|retake|take again|again|صور|صورة|واضح|照片|图片|拍|模糊/i;

function Decision({ part, onDone, onSessionExpired }) {
  const [mode, setMode] = useState(null);      // null | "redo" | "reject"
  const [note, setNote] = useState("");
  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const send = async (decision) => {
    setBusy(true); setError(null);
    try { onDone(await call("POST", `/admin/${part.subOrderId}/${decision}`, { note, slots })); setMode(null); setNote(""); setSlots([]); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); }
    finally { setBusy(false); }
  };
  const btn = (label, bg, color, onClick, disabled, testId, border = "none") => (
    <button type="button" data-testid={testId} disabled={busy || disabled} onClick={onClick}
      style={{ ...body, height: 36, padding: "0 14px", borderRadius: 9, border, background: busy || disabled ? "#E5E7EB" : bg, color: busy || disabled ? C.muted : color, fontSize: 12.5, fontWeight: 800, cursor: busy || disabled ? "default" : "pointer" }}>{label}</button>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {mode === "redo" && (
        <div style={{ background: C.amberBg, borderRadius: 10, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          <b style={{ ...body, fontSize: 12.5, color: C.ink }}>Which photos must the supplier take again?</b>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {part.slots.map((s) => {
              const on = slots.includes(s.key);
              return <button key={s.key} type="button" onClick={() => setSlots((cur) => (on ? cur.filter((k) => k !== s.key) : [...cur, s.key]))}
                style={{ ...body, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", border: `1px solid ${on ? C.ink : C.lineStrong}`, background: on ? C.ink : "#fff", color: on ? "#fff" : C.ink }}>{s.name}</button>;
            })}
          </div>
        </div>
      )}
      {mode && <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={mode === "reject" ? "Why can the part not be accepted? (the supplier reads this)" : "What is wrong with them? (optional, the supplier reads this)"}
        style={{ ...body, border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "8px 10px", fontSize: 12.5, resize: "vertical" }} />}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {mode === null && <>
          {btn("Approve: the supplier may ship", C.signal, C.onSignal, () => send("approve"), false, `photo-approve-${part.subOrderId}`)}
          {btn("Ask for new photos", "#fff", C.ink, () => setMode("redo"), false, `photo-redo-${part.subOrderId}`, `1px solid ${C.lineStrong}`)}
          {btn("Reject", "#fff", C.red, () => setMode("reject"), false, `photo-reject-${part.subOrderId}`, `1px solid ${C.red}`)}
        </>}
        {mode === "redo" && <>{btn(`Send back (${slots.length} photo${slots.length === 1 ? "" : "s"})`, C.navy, "#fff", () => send("redo"), slots.length === 0, "photo-redo-send")}{btn("Back", "#fff", C.ink, () => setMode(null), false, "photo-redo-back", `1px solid ${C.lineStrong}`)}</>}
        {mode === "reject" && <>{btn("Reject the part", C.red, "#fff", () => send("reject"), !note.trim(), "photo-reject-send")}{btn("Back", "#fff", C.ink, () => setMode(null), false, "photo-reject-back", `1px solid ${C.lineStrong}`)}</>}
      </div>
      {mode === "reject" && PHOTO_WORDS.test(note) && (
        <div data-testid="photo-reject-hint" style={{ ...body, background: C.amberBg, borderRadius: 10, padding: "8px 10px", fontSize: 12, color: C.ink, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span>This sounds like the <b>photos</b> need taking again. Reject is for a wrong or damaged part.</span>
          {btn("Ask for new photos instead", "#fff", C.ink, () => setMode("redo"), false, "photo-reject-hint-redo", `1px solid ${C.lineStrong}`)}
        </div>
      )}
      {mode === "reject" && <div style={{ ...body, fontSize: 11.5, color: C.muted }}>After rejecting, you can still ask for photos again, give the part to another supplier, or cancel it (on the Order page).</div>}
      {error && <div role="alert" style={{ ...body, fontSize: 12, color: C.red }}>{error}</div>}
    </div>
  );
}

function PhotoGrid({ part, size = 92 }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))`, gap: 8 }}>
      {part.slots.map((s) => {
        const url = (part.photos || {})[s.key];
        return (
          <div key={s.key} style={{ textAlign: "center" }}>
            {url ? <EnlargeablePhoto src={src(url)} style={{ width: "100%", height: size, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />
              : <div style={{ height: size, borderRadius: 8, border: `1.5px dashed ${C.lineStrong}`, display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 11 }}>missing</div>}
            <div style={{ ...body, fontSize: 10.5, color: C.muted, marginTop: 4, lineHeight: 1.3 }}>{s.name}</div>
          </div>
        );
      })}
    </div>
  );
}

function PartCard({ part, onOpenOrder, onDone, onSessionExpired }) {
  return (
    <div data-testid={`photo-check-${part.subOrderId}`} style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={() => onOpenOrder(part.orderId)} title="Open the order" style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer" }}><PlateChip small>{part.orderId}</PlateChip></button>
        <span style={{ ...body, fontSize: 13, color: C.ink }}><b>{part.supplierName}</b> ({part.supplierCountry || "?"}) → buyer in <b>{part.buyerCountry || "?"}</b></span>
        <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: C.muted }}>sent {ago(part.submittedAt)}{part.rounds > 1 ? ` · round ${part.rounds}` : ""}</span>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {part.items.map((it) => (
          <div key={it.productId} style={{ display: "flex", alignItems: "center", gap: 8, background: C.surfaceHigh, borderRadius: 10, padding: "6px 10px" }}>
            {it.photo ? <img src={src(it.photo)} alt="" style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6 }} /> : null}
            <span style={{ ...body, fontSize: 12.5, color: C.ink }}>{it.name} <span style={{ ...mono, color: C.muted }}>× {it.quantity}</span></span>
            <span style={{ ...body, fontSize: 10.5, color: C.muted }}>(listing photo)</span>
          </div>
        ))}
      </div>
      <PhotoGrid part={part} />
      {part.supplierNote && <div style={{ ...body, fontSize: 12.5, color: C.ink }}><b>Supplier's note:</b> {part.supplierNote}</div>}
      <div style={{ ...body, fontSize: 12, color: C.muted }}>Check: the same part as listed · the part number matches · no damage · packed safely · the order number on the box.</div>
      <Decision part={part} onDone={onDone} onSessionExpired={onSessionExpired} />
    </div>
  );
}

/** Admin > Orders > Photo check: every part whose photos wait for Leap, oldest first. */
export function PhotoCheckSection({ onOpenOrder, onSessionExpired, onChanged }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const load = () => call("GET", "/admin/queue").then((l) => { setList(Array.isArray(l) ? l : []); setError(null); })
    .catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  useEffect(() => { load(); const id = setInterval(load, 60000); return () => clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => { load(); if (onChanged) onChanged(); };
  if (error) return <div style={{ ...body, padding: 24, color: C.red, fontSize: 13 }}>Couldn't load the photo checks: {error}</div>;
  if (list === null) return <div style={{ ...body, padding: 24, color: C.muted, fontSize: 13 }}>Loading…</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Suppliers outside China ship straight to the buyer. They can print the buyer's delivery label only after you approve their 6 photos.</div>
      {list.length === 0 && <div style={{ ...body, background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 32, textAlign: "center", color: C.muted, fontSize: 13 }}>No photos waiting. ✓</div>}
      {list.map((p) => <PartCard key={p.subOrderId} part={p} onOpenOrder={onOpenOrder} onDone={done} onSessionExpired={onSessionExpired} />)}
    </div>
  );
}

// patch-photo-reject-next: a part whose photos Leap rejected is still open (not shipped, not cancelled). Three ways on:
// take some photos again (undo the rejection), give it to another supplier with the same OEM number, or cancel it (the buyer is refunded).
// "Put the unit back on sale" is off by default: the photos showed a problem with that unit.
function RejectedActions({ part, onReopened, onClosed, onSessionExpired }) {
  const [mode, setMode] = useState(null);      // null | "redo" | "move" | "cancel"
  const [slots, setSlots] = useState([]);
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState(false);
  const [alts, setAlts] = useState(null);
  const [pick, setPick] = useState(null);      // supplierId
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const open = (m) => { setMode(m); setError(null); setRestock(false); setNote(""); };
  useEffect(() => {
    if (mode !== "move" || alts) return;
    call("GET", `/admin/${part.subOrderId}/alternatives`).then((l) => setAlts(Array.isArray(l) ? l : []))
      .catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // the suppliers that have EVERY item of the part (one new order), cheapest first
  const options = (() => {
    if (!alts || alts.length === 0) return [];
    const bySupplier = {};
    alts.forEach((it, i) => (it.alternatives || []).forEach((a) => {
      const o = bySupplier[a.supplierId] || (bySupplier[a.supplierId] = { supplierId: a.supplierId, supplierName: a.supplierName, picks: [], cny: 0 });
      if (!o.picks[i]) { o.picks[i] = a; o.cny += (a.supplierPriceCny ?? Infinity) * (it.quantity || 1); }
    }));
    return Object.values(bySupplier).filter((o) => alts.every((_, i) => o.picks[i])).sort((x, y) => x.cny - y.cny);
  })();
  const send = async (path, payload, after) => {
    setBusy(true); setError(null);
    try { after(await call("POST", `/admin/${part.subOrderId}/${path}`, payload)); setMode(null); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); }
    finally { setBusy(false); }
  };
  const btn = (label, bg, color, onClick, disabled, testId, border = "none") => (
    <button type="button" data-testid={testId} disabled={busy || disabled} onClick={onClick}
      style={{ ...body, height: 36, padding: "0 14px", borderRadius: 9, border, background: busy || disabled ? "#E5E7EB" : bg, color: busy || disabled ? C.muted : color, fontSize: 12.5, fontWeight: 800, cursor: busy || disabled ? "default" : "pointer" }}>{label}</button>
  );
  const box = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 10, display: "flex", flexDirection: "column", gap: 8 };
  const restockBox = (
    <label style={{ ...body, display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: C.ink, cursor: "pointer" }}>
      <input type="checkbox" data-testid="reject-restock" checked={restock} onChange={(e) => setRestock(e.target.checked)} style={{ width: 16, height: 16, marginTop: 1 }} />
      <span>Put {part.supplierName}'s unit back on sale<br /><span style={{ color: C.muted, fontSize: 11.5 }}>Leave this off if the part itself is bad.</span></span>
    </label>
  );
  const ta = (placeholder) => <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={placeholder}
    style={{ ...body, border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "8px 10px", fontSize: 12.5, resize: "vertical" }} />;
  return (
    <div data-testid="rejected-actions" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ ...body, fontSize: 12, color: C.muted }}>The part is not shipped and its stock is still held. Choose what happens next:</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {btn("↺ Ask for photos again", mode === "redo" ? C.ink : C.navy, "#fff", () => open("redo"), false, "reject-reopen")}
        {btn("⇄ Give to another supplier", "#fff", C.ink, () => open("move"), false, "reject-move", `1px solid ${C.lineStrong}`)}
        {btn("Cancel this part", "#fff", C.red, () => open("cancel"), false, "reject-cancel", `1px solid ${C.red}`)}
      </div>
      {mode === "redo" && (
        <div style={box}>
          <b style={{ ...body, fontSize: 12.5, color: C.ink }}>Undo the rejection: which photos must the supplier take again?</b>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {part.slots.map((s) => {
              const on = slots.includes(s.key);
              return <button key={s.key} type="button" data-testid={`reopen-slot-${s.key}`} onClick={() => setSlots((cur) => (on ? cur.filter((k) => k !== s.key) : [...cur, s.key]))}
                style={{ ...body, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", border: `1px solid ${on ? C.ink : C.lineStrong}`, background: on ? C.ink : "#fff", color: on ? "#fff" : C.ink }}>{s.name}</button>;
            })}
          </div>
          {ta("What is wrong with them? (the supplier reads this, in their language)")}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {btn(`Send back to the supplier (${slots.length} photo${slots.length === 1 ? "" : "s"})`, C.navy, "#fff", () => send("reopen", { slots, note }, (p) => { setSlots([]); onReopened(p); }), slots.length === 0, "reopen-send")}
            {btn("Close", "#fff", C.ink, () => setMode(null), false, "reject-close", `1px solid ${C.lineStrong}`)}
          </div>
        </div>
      )}
      {mode === "move" && (
        <div style={box}>
          <b style={{ ...body, fontSize: 12.5, color: C.ink }}>Give this part to another supplier (same OEM number)</b>
          <div style={{ ...body, fontSize: 11.5, color: C.muted }}>The buyer pays nothing more. The new part then waits for you to choose its route (hub or straight to the buyer), like every new part.</div>
          {alts === null && !error && <div style={{ ...body, fontSize: 12, color: C.muted }}>Loading…</div>}
          {alts !== null && options.length === 0 && <div data-testid="move-none" style={{ ...body, fontSize: 12, color: C.muted }}>No other supplier has this OEM number in stock. Ask for photos again or cancel the part.</div>}
          {options.map((o) => (
            <label key={o.supplierId} data-testid={`move-option-${o.supplierId}`} style={{ ...body, display: "flex", gap: 10, alignItems: "center", border: `1px solid ${pick === o.supplierId ? C.ink : C.line}`, borderRadius: 9, padding: "8px 10px", cursor: "pointer", fontSize: 12.5 }}>
              <input type="radio" name={`move-${part.subOrderId}`} checked={pick === o.supplierId} onChange={() => setPick(o.supplierId)} />
              <span style={{ flex: 1 }}><b>{o.supplierName}</b><br /><span style={{ color: C.muted, fontSize: 11.5 }}>{o.picks.map((a) => `${a.name} · stock ${a.stockQuantity}`).join(" | ")}</span></span>
              <span style={{ ...mono, fontSize: 12 }}>{o.picks.map((a) => (a.supplierPrice == null ? "?" : `${a.currencyCode} ${Number(a.supplierPrice).toFixed(2)}`)).join(" + ")}</span>
            </label>
          ))}
          {options.length > 0 && restockBox}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {options.length > 0 && btn(pick ? `Give to ${(options.find((o) => o.supplierId === pick) || {}).supplierName || ""}` : "Choose a supplier", C.navy, "#fff", () => {
              const o = options.find((x) => x.supplierId === pick);
              send("move", { items: alts.map((it, i) => ({ productId: it.productId, alternativeProductId: o.picks[i].productId })), restock }, onClosed);
            }, !pick, "move-send")}
            {btn("Close", "#fff", C.ink, () => setMode(null), false, "reject-close", `1px solid ${C.lineStrong}`)}
          </div>
        </div>
      )}
      {mode === "cancel" && (
        <div style={box}>
          <b style={{ ...body, fontSize: 12.5, color: C.ink }}>Cancel this part</b>
          <div style={{ ...body, fontSize: 11.5, color: C.muted }}>The buyer and the supplier are told; the buyer is refunded as set in Orders › Rules.</div>
          {ta("Reason for the buyer (optional)")}
          {restockBox}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {btn("Cancel and refund", C.red, "#fff", () => send("cancel", { reason: note, restock }, onClosed), false, "cancel-send")}
            {btn("Close", "#fff", C.ink, () => setMode(null), false, "reject-close", `1px solid ${C.lineStrong}`)}
          </div>
        </div>
      )}
      {error && <div role="alert" style={{ ...body, fontSize: 12, color: C.red }}>{error}</div>}
    </div>
  );
}

/** On the Order page, in place of the hub panel: a part that ships straight to the buyer. */
export function DirectPartPanel({ subOrder, onChanged, onSessionExpired }) {
  const [part, setPart] = useState(null);
  const [error, setError] = useState(null);
  const load = () => call("GET", `/admin/${subOrder.subOrderId}`).then(setPart).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  useEffect(() => { load(); }, [subOrder.subOrderId, subOrder.status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <div style={{ ...body, fontSize: 12, color: C.red }}>{error}</div>;
  if (!part) return null;
  const shipped = part.shipmentStatus && part.shipmentStatus !== "inspected";
  const [label, color, bg] = shipped ? ["Shipped straight to the buyer", C.gauge, C.gaugeBg] : subOrder.status === "pending" ? ["Waiting for the supplier to accept", C.muted, "#EEEFF1"] : STATUS[part.status] || STATUS.draft;
  return (
    <div data-testid="direct-part-panel" style={{ margin: "8px 0 0", padding: 12, background: C.surfaceHigh, borderRadius: 10, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, letterSpacing: "0.04em" }}>STRAIGHT TO THE BUYER · PHOTO CHECK</span>
        <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "3px 10px" }}>{label}</span>
        {part.rounds > 1 && <span style={{ ...body, fontSize: 11.5, color: C.muted }}>round {part.rounds}</span>}
      </div>
      {Object.keys(part.photos || {}).length > 0 && <PhotoGrid part={part} size={64} />}
      {part.supplierNote && <div style={{ ...body, fontSize: 12, color: C.ink }}><b>Supplier's note:</b> {part.supplierNote}</div>}
      {part.adminNote && <div style={{ ...body, fontSize: 12, color: C.ink }}><b>Leap's note:</b> {part.adminNote}</div>}
      {part.status === "submitted" && subOrder.status === "preparing" && <Decision part={part} onDone={(p) => { setPart(p); if (onChanged) onChanged(); }} onSessionExpired={onSessionExpired} />}
      {part.status === "rejected" && subOrder.status === "preparing" && !part.shipmentStatus && (      // patch-photo-reject-next
        <RejectedActions part={part} onReopened={(p) => { setPart(p); if (onChanged) onChanged(); }} onClosed={() => { if (onChanged) onChanged(); }} onSessionExpired={onSessionExpired} />
      )}
    </div>
  );
}
