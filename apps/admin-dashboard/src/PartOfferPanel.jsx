// patch-part-offers: Orders > Refused > a part > "Offer to a supplier who doesn't list it" (confirmed with the person via mockup).
// Only suppliers in the same country as the first supplier; the supplier never sees a target price. When they accept within the price limit
// the order moves to them and the part is added to their products (live); above the limit it comes back here as a price check.
import React, { useState } from "react";
import { C, body } from "./theme";
import { getStoredToken, SessionExpiredError, fetchOfferSuppliers, createPartOffer, withdrawPartOffer, decidePartOfferPrice } from "./auth";

const SYM = { CNY: "¥", SAR: "SAR ", TRY: "₺" };
const left = (iso) => { const ms = new Date(iso).getTime() - Date.now(); if (!(ms > 0)) return "time is up"; const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); return `${h} h ${m} min left`; };
const btn = (bg, color, border) => ({ ...body, padding: "8px 14px", borderRadius: 8, border: border || "none", background: bg, color, fontSize: 12.5, fontWeight: 700, cursor: "pointer" });
const STATUS_TEXT = { declined: "declined", expired: "did not answer in time", withdrawn: "offer withdrawn", accepted: "accepted" };

export default function PartOfferPanel({ row, onSessionExpired, onDone }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); };
  const offer = row.offer;
  const run = async (call, text) => { setBusy(true); setError(null); try { await call(); if (onDone) onDone(text); } catch (err) { fail(err); } finally { setBusy(false); } };
  const show = async () => {
    setOpen(true); setError(null);
    if (list) return;
    try { const d = await fetchOfferSuppliers(getStoredToken(), row.subOrderId); setList(d); } catch (err) { fail(err); }
  };

  if (offer && offer.status === "open") {
    return (
      <div data-testid={`offer-open-${row.subOrderId}`} style={{ ...body, fontSize: 12.5, marginTop: 10, padding: "9px 12px", borderRadius: 10, background: "#FFF4D6", color: "#5b3c00", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ flex: 1 }}>Offered to <b>{offer.supplierName}</b> · waiting for an answer ({left(offer.respondBy)})</span>
        <button data-testid={`offer-withdraw-${row.subOrderId}`} disabled={busy} onClick={() => run(() => withdrawPartOffer(getStoredToken(), offer.id), `Offer to ${offer.supplierName} withdrawn.`)} style={btn("#fff", C.ink, `1px solid ${C.line}`)}>Withdraw</button>
        {error && <div role="alert" style={{ width: "100%", color: C.red }}>{error}</div>}
      </div>
    );
  }
  if (offer && offer.status === "price_check") {
    const prices = (offer.prices || []).map((p) => `${SYM[p.currency] || ""}${Number(p.price).toFixed(2)}`).join(", ");
    return (
      <div data-testid={`offer-price-check-${row.subOrderId}`} style={{ ...body, fontSize: 12.5, marginTop: 10, padding: "10px 12px", borderRadius: 10, background: "#FDEEEC", color: "#7a2018" }}>
        <div><b>Price check:</b> {offer.supplierName} can supply it at <b>{prices}</b>{offer.increasePct != null ? <> (<b>+{offer.increasePct}%</b> above the first supplier, over your limit)</> : " (no first price to compare with)"} · ships in {offer.shipDays} days. The buyer pays nothing more.</div>
        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <button data-testid={`offer-accept-price-${row.subOrderId}`} disabled={busy} onClick={() => run(() => decidePartOfferPrice(getStoredToken(), offer.id, true), `Accepted: the order moved to ${offer.supplierName} and the part was added to their products.`)} style={btn(C.navy, "#fff")}>Accept this price</button>
          <button data-testid={`offer-decline-price-${row.subOrderId}`} disabled={busy} onClick={() => run(() => decidePartOfferPrice(getStoredToken(), offer.id, false), "Price declined: choose another supplier or cancel and refund.")} style={btn("#fff", C.ink, `1px solid ${C.line}`)}>Decline (offer to someone else)</button>
        </div>
        {error && <div role="alert" style={{ marginTop: 6, color: C.red }}>{error}</div>}
      </div>
    );
  }

  const shown = (list ? list.suppliers : []).filter((s) => !search.trim() || s.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (Number(b.sameBrand) + Number(b.sameCategory)) - (Number(a.sameBrand) + Number(a.sameCategory)) || b.liveParts - a.liveParts);
  const chosen = list && list.suppliers.find((s) => s.id === pick);
  const tag = (text, grey) => <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "2px 7px", background: grey ? "#EEF0F3" : "#E9F7F0", color: grey ? "#5b6470" : "#0f6b49" }}>{text}</span>;
  return (
    <div data-testid={`offer-panel-${row.subOrderId}`} style={{ marginTop: 10 }}>
      {row.pickBy && <div data-testid={`offer-pick-by-${row.subOrderId}`} style={{ ...body, fontSize: 12.5, padding: "8px 12px", borderRadius: 10, background: "#FDEEEC", color: "#7a2018", marginBottom: 8 }}>Nobody in the same country lists this part. Offer it to a supplier: <b>{left(row.pickBy)}</b>, then it is cancelled and refunded.</div>}
      {offer && STATUS_TEXT[offer.status] && offer.status !== "accepted" && <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 6 }}>Last offer: {offer.supplierName} · {STATUS_TEXT[offer.status]}</div>}
      {!open && <button data-testid={`offer-show-${row.subOrderId}`} onClick={show} style={btn("#fff", C.navy, `1px dashed ${C.navy}`)}>Offer to a supplier who doesn't list it</button>}
      {open && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 10 }}>
          <div style={{ ...body, fontSize: 12.5, fontWeight: 800, marginBottom: 6 }}>Offer to a supplier who doesn't list it</div>
          {!list && !error && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading suppliers…</div>}
          {list && (
            <>
              <div style={{ ...body, fontSize: 12, padding: "7px 10px", borderRadius: 8, background: "#E8EEF7", color: "#1D3F73", marginBottom: 8 }}>Only suppliers in <b>{list.country || "the same country"}</b>, the same country as {row.supplierName}. They see the part, never a target price.</div>
              <input data-testid={`offer-search-${row.subOrderId}`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search suppliers by name…" style={{ ...body, width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5, marginBottom: 4 }} />
              {shown.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "6px 0" }}>No other active supplier in this country.</div>}
              <div style={{ maxHeight: 260, overflowY: "auto" }}>
                {shown.map((s) => (
                  <label key={s.id} data-testid={`offer-supplier-${s.id}`} style={{ display: "flex", alignItems: "center", gap: 8, ...body, fontSize: 12.5, padding: "7px 10px", marginTop: 5, borderRadius: 8, cursor: "pointer", border: pick === s.id ? `2px solid ${C.signal}` : `1px solid ${C.line}`, background: pick === s.id ? "#FFFBEF" : "#fff" }}>
                    <input type="radio" name={`offer-${row.subOrderId}`} checked={pick === s.id} onChange={() => setPick(s.id)} />
                    <span style={{ flex: 1 }}><b>{s.name}</b> <span style={{ color: C.muted }}>· {s.country} · {s.liveParts} live parts</span></span>
                    {s.listsOem && tag("Already has this OEM number", true)}
                    {s.sameBrand && tag("Sells this brand")}
                    {s.sameCategory && tag("Sells this category")}
                  </label>
                ))}
              </div>
            </>
          )}
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginTop: 6 }}>{error}</div>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
            <button onClick={() => { setOpen(false); setPick(null); }} style={btn("#fff", C.ink, `1px solid ${C.line}`)}>Cancel</button>
            <button data-testid={`offer-send-${row.subOrderId}`} disabled={busy || !chosen} onClick={() => run(() => createPartOffer(getStoredToken(), row.subOrderId, chosen.id), `Offer sent to ${chosen.name}: they have the answer time to accept or decline.`)} style={btn(C.signal, C.onSignal)}>{chosen ? `Send the offer to ${chosen.name}` : "Choose a supplier"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
