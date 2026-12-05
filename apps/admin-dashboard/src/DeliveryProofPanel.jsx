import React from "react";
import { C, body, mono } from "./theme";
import { EnlargeablePhoto } from "./components/ui";

/**
 * PROOF OF DELIVERY inside the navy hub box on the admin order page (patch-order-hub-passport, view B).
 * The same facts as DeliveryProofCard.jsx (migrations 096 + 120): confirmed with the buyer's code or "not verified", the photos,
 * the driver (or courier), who received it, any note, the map link, when; below it every "couldn't deliver".
 * With nothing yet, a dashed place says where the proof will appear.
 */
const RECEIVED_BY = { buyer: "Buyer", family: "Family member", reception: "Guard / reception", door: "Left at the door" };
const mapUrl = (loc) => `https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`;
const when = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const GLASS = { borderRadius: 12, padding: 12, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)" };
const LBL = { ...body, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal };

export default function DeliveryProofPanel({ proof, attempts, apiBase, delivered = false }) {
  const list = Array.isArray(attempts) ? attempts : [];
  const photos = proof && Array.isArray(proof.photos) ? proof.photos : [];
  const couriers = [...new Set(photos.map((p) => p.courierName).filter(Boolean))];
  const notes = [...new Set(photos.map((p) => p.note).filter(Boolean))];
  const fact = (label, value, wide) => (
    <div style={{ gridColumn: wide ? "1 / -1" : undefined, minWidth: 0 }}>
      <div style={LBL}>{label}</div>
      <div style={{ ...body, fontSize: 12, color: "#fff", marginTop: 1, overflowWrap: "anywhere" }}>{value}</div>
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      {proof ? (
        <div data-testid="delivery-proof" style={GLASS}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 13,
              background: proof.verified ? C.gauge : C.signal, color: proof.verified ? "#fff" : C.onSignal }}>{proof.verified ? "✓" : "!"}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ ...LBL, color: proof.verified ? "#6FD39A" : C.signal }}>Proof of delivery</div>
              <div style={{ ...body, fontSize: 13, fontWeight: 800, color: "#fff" }}>{proof.verified ? "Buyer's code confirmed" : "Sent through the courier's link, not verified"}</div>
            </div>
          </div>
          {/* patch-hub-checkout-fixes: square photos (the whole doorstep shows, not a strip), the facts beside them */}
          <div style={{ display: "flex", gap: 12, marginTop: 10, alignItems: "flex-start" }}>
          {photos.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: photos.length === 1 ? "120px" : "repeat(2, 64px)", gap: 6, flex: "none" }}>
              {photos.map((p, i) => (
                <EnlargeablePhoto key={p.url || i} src={`${apiBase}${p.url}`}
                  style={{ width: photos.length === 1 ? 120 : 64, height: photos.length === 1 ? 120 : 64, objectFit: "cover", borderRadius: 9, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(255,255,255,0.06)" }} />
              ))}
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, flex: 1, minWidth: 0 }}>
            {proof.receivedBy && fact("Received by", RECEIVED_BY[proof.receivedBy] || proof.receivedBy)}
            {photos[0]?.submittedAt && fact("Delivered", when(photos[0].submittedAt))}
            {proof.driver
              ? fact("Driver", [proof.driver.name, proof.driver.company, proof.driver.phone].filter(Boolean).join(" · "), true)
              : couriers.length > 0 && fact("Courier", couriers.join(", "), true)}
            {proof.location
              ? fact("Location", <><a href={mapUrl(proof.location)} target="_blank" rel="noreferrer" style={{ color: C.signal, fontWeight: 800 }}>Open on the map</a>{proof.location.accuracyM ? <span style={{ color: C.onNavyMuted }}> (± {Math.round(proof.location.accuracyM)} m)</span> : null}</>, true)
              : proof.verified && fact("Location", <span style={{ color: C.onNavyMuted }}>not shared by the driver's phone</span>, true)}
            {notes.map((n) => <React.Fragment key={n}>{fact("Note", n, true)}</React.Fragment>)}
          </div>
          </div>
        </div>
      ) : (
        <div data-testid="delivery-proof-waiting" style={{ ...GLASS, background: "rgba(255,255,255,0.04)", border: "1px dashed rgba(255,255,255,0.24)", minHeight: 120, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 4 }}>
          <span aria-hidden="true" style={{ fontSize: 20, opacity: 0.75 }}>📦</span>
          <div style={{ ...body, fontSize: 13, fontWeight: 800, color: "#fff" }}>Proof of delivery</div>
          <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted, lineHeight: 1.45 }}>{delivered ? "No proof was sent for this delivery." : <>Shows here when the driver delivers it:<br />photo, who received it, where and when.</>}</div>
        </div>
      )}
      {list.length > 0 && (
        <div data-testid="delivery-attempts" style={{ ...GLASS, background: "rgba(192,57,43,0.16)", border: "1px solid rgba(255,138,122,0.45)" }}>
          <div style={{ ...LBL, color: "#FF8A7A" }}>Couldn't deliver ({list.length})</div>
          {list.map((a, i) => (
            <div key={i} style={{ ...body, fontSize: 11.5, color: "#fff", marginTop: 5, lineHeight: 1.45 }}>
              <b>{a.reasonText}</b>{a.note ? `: ${a.note}` : ""}
              <span style={{ color: C.onNavyMuted }}> · {when(a.createdAt)}{a.driver ? ` · ${[a.driver.name, a.driver.company].filter(Boolean).join(", ")}` : ""}</span>
              {a.location && <> · <a href={mapUrl(a.location)} target="_blank" rel="noreferrer" style={{ color: C.signal, fontWeight: 700 }}>map</a></>}
              {a.photoUrl && <> · <a href={`${apiBase}${a.photoUrl}`} target="_blank" rel="noreferrer" style={{ color: C.signal, fontWeight: 700 }}>photo</a></>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
