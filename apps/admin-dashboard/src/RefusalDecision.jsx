import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { getStoredToken, SessionExpiredError, decideRefusal, fetchRefusalStaff, fetchResponseAlternatives, fetchOrderRefusals } from "./auth";

/**
 * patch-refusal-requests: Leap's decision on a supplier's refusal (mockup "Refused orders: requests, decisions and refunds").
 * A request (price changed / can't ship in time / other): Confirm, Refuse request, Another supplier, Leap staff, Cancel and refund.
 * A refused part (already cancelled): another supplier, Leap staff, Cancel and refund (in Refused orders, moving it stays the "Reassign" there). Used in Orders > Refused orders
 * and at the top of the order page (OrderRefusalAlert).
 */
const MAX_UP = 0.10;
const LABEL = { confirm: "✓ Confirm", refuse: "✕ Refuse request", move: "⇄ Another supplier", staff: "👤 Leap staff", cancel: "Cancel and refund" };
const money = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const input = { ...body, padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5, width: "100%", boxSizing: "border-box" };
const btn = (bg, color = "#fff") => ({ ...body, padding: "9px 14px", borderRadius: 8, border: "none", background: bg, color, fontSize: 12.5, fontWeight: 800, cursor: "pointer" });

export function requestText(row) {
  const rq = row.request || {};
  if (row.reason === "price_changed" && Array.isArray(rq.prices)) return rq.prices.map((p) => `${p.was == null ? "?" : money(p.was)} → ${money(p.asked)}`).join(", ");
  if (row.reason === "cannot_ship_in_time" && rq.days) return `${rq.days} days to ship`;
  return row.note || "";
}

export default function RefusalDecision({ row, only, onDone, onSessionExpired }) {
  const isRequest = row.kind === "request";
  // patch-leap-decides-share: out of stock, discontinued and a second refusal also wait for you now: there is nothing to confirm or refuse, only where the part goes
  const options = only || (isRequest ? (row.reason === "out_of_stock" || row.reason === "discontinued" || row.noRequest ? ["move", "staff", "cancel"] : ["confirm", "refuse", "move", "staff", "cancel"]) : ["move", "staff", "cancel"]);
  const [pick, setPick] = useState(null);
  const [note, setNote] = useState("");
  const [staff, setStaff] = useState(null);
  const [staffId, setStaffId] = useState("");
  const [alts, setAlts] = useState(null);
  const [picks, setPicks] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); };
  useEffect(() => {
    if (pick === "staff" && !staff) fetchRefusalStaff(getStoredToken()).then((s) => { setStaff(s); if (s[0]) setStaffId(s[0].id); }).catch(fail);
    if (pick === "move" && !alts) fetchResponseAlternatives(getStoredToken(), row.subOrderId).then(setAlts).catch(fail);
  }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps

  const prices = (row.request && Array.isArray(row.request.prices)) ? row.request.prices : [];
  const itemName = (productId) => (row.items.find((i) => i.productId === productId) || {}).name || productId;
  const overLimit = row.reason === "price_changed" && prices.some((p) => p.was != null && Number(p.asked) > Number(p.was) * (1 + MAX_UP) + 0.005);
  const refund = row.items.reduce((s, i) => s + Number(i.buyerUnitPriceUsd) * i.quantity, 0);
  const canMove = alts && row.items.every((i) => picks[i.productId]);
  const send = async (decision, extra = {}) => {
    setBusy(true); setError(null);
    try { await decideRefusal(getStoredToken(), row.subOrderId, { decision, note, ...extra }); setPick(null); setNote(""); if (onDone) onDone(decision); }
    catch (err) { fail(err); } finally { setBusy(false); }
  };

  return (
    <div data-testid={`refusal-decision-${row.subOrderId}`} style={{ marginTop: 10 }}>
      {isRequest && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8, marginBottom: 10 }}>
          {row.reason === "price_changed" && prices.map((p) => {
            const pct = p.was ? Math.round(((Number(p.asked) - Number(p.was)) / Number(p.was)) * 1000) / 10 : null;
            return (
              <div key={p.productId} style={{ background: "#F5F6F8", borderRadius: 9, padding: "8px 10px" }}>
                <div style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.muted, textTransform: "uppercase" }}>{itemName(p.productId)}</div>
                <div style={{ ...body, fontSize: 14, fontWeight: 800 }}>{p.was == null ? "?" : money(p.was)} → {money(p.asked)} <span style={{ fontSize: 11.5, color: pct != null && pct > MAX_UP * 100 ? C.red : C.gauge }}>{pct == null ? "" : `${pct > 0 ? "+" : ""}${pct}%`}</span></div>
              </div>
            );
          })}
          {row.reason === "cannot_ship_in_time" && <div style={{ background: "#F5F6F8", borderRadius: 9, padding: "8px 10px" }}><div style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.muted }}>ASKS FOR</div><div style={{ ...body, fontSize: 14, fontWeight: 800 }}>{row.request.days} days to ship</div></div>}
          {row.reason === "other" && <div style={{ background: "#F5F6F8", borderRadius: 9, padding: "8px 10px", gridColumn: "1 / -1" }}><div style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.muted }}>SUPPLIER'S NOTE</div><div style={{ ...body, fontSize: 13.5, fontWeight: 700 }}>{row.note}</div></div>}
        </div>
      )}
      {row.request && row.request.status === "staff" && <div role="status" style={{ ...body, fontSize: 12.5, background: "#EAF2FB", color: "#1F5574", borderRadius: 8, padding: "8px 10px", marginBottom: 8 }}>👤 With <b>{row.request.staffName || "a staff member"}</b>{row.request.staffNote ? `: ${row.request.staffNote}` : ""}</div>}
      <div style={{ ...body, fontSize: 11, fontWeight: 800, color: C.muted, marginBottom: 6 }}>YOUR DECISION</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {options.map((o) => (
          <button key={o} type="button" data-testid={`decide-${o}-${row.subOrderId}`} aria-pressed={pick === o} onClick={() => { setPick(o); setError(null); }}
            style={{ ...body, padding: "7px 12px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: pick === o ? `2px solid ${C.navy}` : `1.5px solid ${C.line}`, background: pick === o ? "#F4F8FB" : "#fff", color: o === "cancel" ? C.red : C.ink }}>{LABEL[o]}</button>
        ))}
      </div>
      {pick && (
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          {pick === "confirm" && (
            overLimit
              ? <div role="alert" style={{ ...body, fontSize: 12.5, background: C.redBg, color: C.red, borderRadius: 8, padding: "9px 11px" }}>A new price can be confirmed only up to 10% above the old one. Choose another decision.</div>
              : <div style={{ ...body, fontSize: 12.5, background: "#E4F5EC", color: "#14532D", borderRadius: 8, padding: "9px 11px" }}>
                  {row.reason === "price_changed" ? "The new price goes on the product and on this order, and the order goes back to the supplier already accepted. The buyer pays nothing more." : row.reason === "cannot_ship_in_time" ? `The order goes back to the supplier, accepted, to ship within ${row.request.days} days. The buyer is told it comes later.` : "The order goes back to the supplier, accepted, with your note."}
                </div>
          )}
          {pick === "refuse" && <div style={{ ...body, fontSize: 12.5, background: "#EAF2FB", color: "#1F5574", borderRadius: 8, padding: "9px 11px" }}>The order goes back to the supplier on the original terms, with the answer time again. If they refuse again, it comes back here with no request.</div>}
          {pick === "move" && (
            <div>
              {!alts && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading the other suppliers…</div>}
              {alts && alts.map((it) => (
                <div key={it.productId} style={{ marginBottom: 6 }}>
                  <div style={{ ...body, fontSize: 12, fontWeight: 800 }}>{it.name} × {it.quantity}</div>
                  {it.alternatives.length === 0 && <div style={{ ...body, fontSize: 12, color: C.muted }}>No other supplier has this part (same OEM number) in stock.</div>}
                  {it.alternatives.map((a) => (
                    <label key={a.productId} style={{ display: "flex", gap: 8, alignItems: "center", ...body, fontSize: 12.5, padding: "4px 8px", marginTop: 4, borderRadius: 8, cursor: "pointer", border: picks[it.productId] === a.productId ? `2px solid ${C.signal}` : `1px solid ${C.line}` }}>
                      <input type="radio" name={`dmove-${row.subOrderId}-${it.productId}`} checked={picks[it.productId] === a.productId} onChange={() => setPicks((c) => ({ ...c, [it.productId]: a.productId }))} />
                      <span style={{ flex: 1 }}>{a.supplierName}</span><span style={{ color: C.muted }}>stock {a.stockQuantity} · {a.supplierPrice == null ? "—" : `${a.currencyCode || ""} ${money(a.supplierPrice)}`}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
          {pick === "staff" && (
            <select aria-label="Staff member" value={staffId} onChange={(e) => setStaffId(e.target.value)} style={input}>
              {(staff || []).map((s) => <option key={s.id} value={s.id}>{s.name}{s.email && s.email !== s.name ? ` (${s.email})` : ""}</option>)}
            </select>
          )}
          {pick === "cancel" && <div style={{ ...body, fontSize: 12.5, background: C.redBg, color: C.red, borderRadius: 8, padding: "9px 11px" }}>The part is cancelled and <b>${money(refund)}</b> goes into Financial › Refunds, to be sent to the payment provider with the daily list. The buyer is told.</div>}
          <input aria-label="Note" data-testid={`decide-note-${row.subOrderId}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300}
            placeholder={pick === "staff" ? "What should they do? (required)" : pick === "refuse" ? "Why (sent to the supplier)" : "Note (optional)"} style={input} />
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red }}>{error}</div>}
          <div>
            <button type="button" data-testid={`decide-send-${row.subOrderId}`}
              disabled={busy || (pick === "confirm" && overLimit) || (pick === "move" && !canMove) || (pick === "staff" && (!staffId || note.trim().length < 3))}
              onClick={() => send(pick, pick === "staff" ? { staffId } : pick === "move" ? { items: row.items.map((i) => ({ productId: i.productId, alternativeProductId: picks[i.productId] })) } : {})}
              style={{ ...btn(pick === "cancel" ? C.red : pick === "confirm" ? C.gauge : C.navy), opacity: busy || (pick === "confirm" && overLimit) || (pick === "move" && !canMove) || (pick === "staff" && (!staffId || note.trim().length < 3)) ? 0.5 : 1 }}>
              {busy ? "Saving…" : pick === "cancel" ? `Cancel and refund $${money(refund)}` : pick === "confirm" ? "Confirm" : pick === "refuse" ? "Refuse request" : pick === "move" ? "Give to the chosen supplier" : "Send to staff"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// The order page: a refusal of this order waiting for Leap (a request, or a refused part not decided yet), with the decision right there.
export function OrderRefusalAlert({ orderId, onSessionExpired, onChanged }) {
  const [rows, setRows] = useState([]);
  const load = () => fetchOrderRefusals(getStoredToken(), orderId).then((d) => setRows(Array.isArray(d) ? d : [])).catch((err) => { if (err instanceof SessionExpiredError && onSessionExpired) onSessionExpired(); });
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 30000); return () => clearInterval(t); }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (rows.length === 0) return null;
  return (
    <div style={{ padding: "16px 20px 0" }}>
      {rows.map((r) => (
        <div key={r.subOrderId} data-testid="order-refusal-alert" style={{ ...body, background: "#FFF6E0", border: `1.5px solid ${C.signal}`, borderRadius: 12, padding: "12px 14px", marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: "#7A5300" }}>⚠ {r.supplierName} refused · {r.reasonText}{requestText(r) ? ` · ${requestText(r)}` : ""}</div>
          <div style={{ fontSize: 12, color: "#5C4306", marginTop: 2 }}>{r.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}{r.kind === "request" ? " · waiting for your decision (the supplier is waiting too)" : " · cancelled, not decided yet"}</div>
          <RefusalDecision row={r} onSessionExpired={onSessionExpired} onDone={() => { load(); if (onChanged) onChanged(); }} />
        </div>
      ))}
    </div>
  );
}
