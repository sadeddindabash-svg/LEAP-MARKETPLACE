import React, { useEffect, useMemo, useState } from "react";
import { C, body } from "./theme";
import { getStoredToken, SessionExpiredError, fetchRefunds, refundsAction, saveRefundSettings, downloadRefundsFile } from "./auth";

/**
 * patch-refusal-requests: Financial > Refunds. Every refund (cancelled parts, returns, fault cases) in one list. Once a day: download the
 * bank's refund file (the columns of Refund_Sample.xlsx) for the selected refunds, send it to the payment provider, mark them sent; when the
 * provider has paid, mark them refunded (the buyer is told) or failed (back to "To send" when you are ready).
 */
const TABS = [["to_send", "To send"], ["sent", "Sent to provider"], ["refunded", "Refunded"], ["failed", "Failed"], ["all", "All"]];
const PILL = { to_send: ["To send", "#7A5300", "#FFF6E0"], sent: ["Sent", "#1F5574", "#EAF2FB"], refunded: ["Refunded ✓", "#14532D", "#E4F5EC"], failed: ["Failed", "#C0362C", "#FBE7E5"] };
const money = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (v) => (v ? new Date(v).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const field = { ...body, padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5 };
const btn = (bg, color = "#fff", off = false) => ({ ...body, padding: "9px 14px", borderRadius: 8, border: bg === "#fff" ? `1.5px solid ${C.navy}` : "none", background: bg, color, fontSize: 12.5, fontWeight: 800, cursor: off ? "default" : "pointer", opacity: off ? 0.5 : 1 });

export default function RefundsPanel({ onSessionExpired, onOpenOrder }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("to_send");
  const [sel, setSel] = useState({});
  const [text, setText] = useState("");
  const [merchant, setMerchant] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); };
  const load = () => fetchRefunds(getStoredToken()).then((d) => { setData(d); setMerchant(d.settings?.merchantId || ""); setError(null); }).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel({}); setText(""); }, [tab]);

  const all = data ? data.refunds : [];
  const list = useMemo(() => all.filter((r) => tab === "all" || r.status === tab), [all, tab]);
  const count = (k) => (k === "all" ? all.length : all.filter((r) => r.status === k).length);
  useEffect(() => { if (tab === "to_send" || tab === "sent" || tab === "failed") setSel(Object.fromEntries(list.map((r) => [r.key, true]))); }, [list.length, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = list.filter((r) => sel[r.key]).map((r) => r.key);
  const totals = {}; list.forEach((r) => { const cur = r.refundAmount != null ? r.refundCurrency : "USD"; totals[cur] = (totals[cur] || 0) + Number(r.refundAmount != null ? r.refundAmount : r.amountUsd); });
  const selectable = tab === "to_send" || tab === "sent" || tab === "failed";

  const run = async (call, done) => {
    setBusy(true); setError(null); setMessage(null);
    try { const r = await call(); setMessage(typeof done === "function" ? done(r) : done); setText(""); await load(); } catch (err) { fail(err); } finally { setBusy(false); }
  };
  const download = () => run(async () => {
    const f = await downloadRefundsFile(getStoredToken(), chosen);
    const url = URL.createObjectURL(f.blob); const a = document.createElement("a"); a.href = url; a.download = f.filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    return f;
  }, (f) => `Downloaded ${f.filename}: ${f.rows} refund${f.rows === 1 ? "" : "s"}${f.skipped ? ` (${f.skipped} without a card payment are not in the file: refund those another way)` : ""}. Send it to the provider, then mark them as sent.`);

  return (
    <div style={{ padding: 20 }}>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} data-testid={`refunds-tab-${k}`} onClick={() => setTab(k)}
                style={{ ...body, padding: "6px 12px", borderRadius: 999, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: tab === k ? `1px solid ${C.ink}` : `1px solid ${C.line}`, background: tab === k ? C.ink : "#fff", color: tab === k ? "#fff" : (k === "failed" && count(k) > 0 ? C.red : C.ink) }}>{label} ({count(k)})</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <label htmlFor="refund-mid" style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted }}>Merchant ID (bank file)</label>
            <input id="refund-mid" data-testid="refund-merchant-id" value={merchant} onChange={(e) => setMerchant(e.target.value)} maxLength={40} style={{ ...field, width: 150 }} />
            <button type="button" disabled={busy || merchant === (data?.settings?.merchantId || "")} onClick={() => run(() => saveRefundSettings(getStoredToken(), { merchantId: merchant }), "Merchant ID saved.")} style={btn(C.navy, "#fff", busy || merchant === (data?.settings?.merchantId || ""))}>Save</button>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", background: C.navy, color: "#fff", borderRadius: 12, padding: "12px 14px", marginBottom: 10, ...body }}>
          <span style={{ fontSize: 13 }}>{TABS.find((t) => t[0] === tab)[1]} · {list.length} refund{list.length === 1 ? "" : "s"}</span>
          <b style={{ color: C.signal, fontSize: 18 }}>{Object.entries(totals).map(([c, v]) => `${c} ${money(v)}`).join(" + ") || "—"}</b>
        </div>
        {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 8 }}>{error}</div>}
        {message && <div role="status" style={{ ...body, fontSize: 12.5, color: C.gauge, marginBottom: 8 }}>{message}</div>}
        {!data && !error && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {data && list.length === 0 && <div data-testid="refunds-empty" style={{ ...body, fontSize: 12.5, color: C.muted, padding: 10 }}>{tab === "to_send" ? "Nothing to send today." : "Nothing here."}</div>}
        {list.length > 0 && (
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", ...body, fontSize: 12.5 }}>
              <thead><tr style={{ background: C.navy, color: "#fff", textAlign: "left" }}>
                {selectable && <th style={{ padding: 8 }}><input type="checkbox" aria-label="Select all" checked={chosen.length === list.length} onChange={(e) => setSel(e.target.checked ? Object.fromEntries(list.map((r) => [r.key, true])) : {})} /></th>}
                {["Created", "Order", "Why", "Buyer", "Paid with", "Payment ID", "Refund", "Status"].map((h) => <th key={h} style={{ padding: 8, fontSize: 11.5, whiteSpace: "nowrap", textAlign: h === "Refund" ? "right" : "left" }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {list.map((r) => {
                  const [pl, pc, pb] = PILL[r.status];
                  return (
                    <tr key={r.key} data-testid={`refund-row-${r.key}`} style={{ borderTop: `1px solid ${C.line}`, verticalAlign: "top" }}>
                      {selectable && <td style={{ padding: 8 }}><input type="checkbox" aria-label={`Select ${r.orderId}`} checked={Boolean(sel[r.key])} onChange={(e) => setSel((c) => ({ ...c, [r.key]: e.target.checked }))} /></td>}
                      <td style={{ padding: 8, whiteSpace: "nowrap" }}>{when(r.createdAt)}</td>
                      <td style={{ padding: 8 }}><button type="button" onClick={() => onOpenOrder && onOpenOrder(r.orderId)} style={{ ...body, background: "none", border: "none", padding: 0, fontWeight: 800, color: C.navy, cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap" }}>{r.orderId}</button></td>
                      <td style={{ padding: 8 }}>{r.why}{r.gatewayError ? <div style={{ fontSize: 11, color: C.muted }}>earlier automatic try: {r.gatewayError}</div> : null}</td>
                      <td style={{ padding: 8 }}>{r.buyer || "—"}</td>
                      <td style={{ padding: 8 }}>{r.payment ? `${r.payment.method || r.payment.provider}${r.payment.cardMask ? ` · •••• ${String(r.payment.cardMask).slice(-4)}` : ""}` : <span style={{ color: C.red }}>No card payment: refund another way</span>}</td>
                      <td style={{ padding: 8, fontFamily: "monospace" }}>{r.payment ? r.payment.transactionId || "—" : "—"}</td>
                      <td style={{ padding: 8, textAlign: "right", fontWeight: 800, whiteSpace: "nowrap" }}>{r.refundAmount != null ? `${r.refundCurrency} ${money(r.refundAmount)}` : `$${money(r.amountUsd)}`}{r.refundAmount != null && <div style={{ fontSize: 11, fontWeight: 500, color: C.muted }}>${money(r.amountUsd)}</div>}</td>
                      <td style={{ padding: 8 }}>
                        <span style={{ display: "inline-block", borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 800, color: pc, background: pb, whiteSpace: "nowrap" }}>{pl}</span>
                        <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{r.status === "sent" ? when(r.sentAt) : r.status === "failed" ? r.failedReason : r.status === "refunded" ? r.reference : ""}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {selectable && list.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
            {tab === "to_send" && <>
              <button type="button" data-testid="refunds-download" disabled={busy || chosen.length === 0} onClick={download} style={btn(C.signal, C.onSignal, busy || chosen.length === 0)}>⬇ Download bank file (Excel)</button>
              <button type="button" data-testid="refunds-mark-sent" disabled={busy || chosen.length === 0} onClick={() => run(() => refundsAction(getStoredToken(), "mark-sent", { keys: chosen }), (r) => `${r.marked} marked as sent to the provider.`)} style={btn(C.navy, "#fff", busy || chosen.length === 0)}>Mark selected as sent</button>
            </>}
            {(tab === "sent" || tab === "failed") && <>
              <input aria-label="Reference or reason" data-testid="refunds-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={tab === "sent" ? "Provider's reference (refunded) or the reason (failed)" : "Reference, if refunded another way"} style={{ ...field, flex: 1, minWidth: 240 }} />
              <button type="button" data-testid="refunds-mark-refunded" disabled={busy || chosen.length === 0 || text.trim().length < 3} onClick={() => run(() => refundsAction(getStoredToken(), "mark-refunded", { keys: chosen, reference: text }), (r) => `${r.refunded} marked refunded: the buyers have been told.${r.failed.length ? ` ${r.failed.length} could not be marked: ${r.failed.map((f) => f.error).join("; ")}` : ""}`)} style={btn(C.gauge, "#fff", busy || chosen.length === 0 || text.trim().length < 3)}>✓ Mark refunded</button>
              {tab === "sent" && <button type="button" data-testid="refunds-mark-failed" disabled={busy || chosen.length === 0 || text.trim().length < 3} onClick={() => run(() => refundsAction(getStoredToken(), "mark-failed", { keys: chosen, reason: text }), (r) => `${r.marked} marked as failed.`)} style={btn(C.red, "#fff", busy || chosen.length === 0 || text.trim().length < 3)}>Mark failed</button>}
              <button type="button" data-testid="refunds-put-back" disabled={busy || chosen.length === 0} onClick={() => run(() => refundsAction(getStoredToken(), "put-back", { keys: chosen }), (r) => `${r.marked} back in "To send".`)} style={btn("#fff", C.navy, busy || chosen.length === 0)}>Put back in To send</button>
            </>}
          </div>
        )}
        <p style={{ ...body, fontSize: 12, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>
          {tab === "to_send" ? "Every refund not sent yet. Download the bank file for the selected ones, send it to the payment provider, then mark them as sent. A bell reminds you at 10:00 each day while anything waits here."
            : tab === "sent" ? "When the provider has paid them, mark them refunded with its reference (the buyers are told). If it could not pay one, mark it failed with the reason."
            : tab === "failed" ? "A refund the provider could not pay: put it back in To send for the next file, or mark it refunded if you paid it another way."
            : "Every refund, with what happened to it."}
        </p>
      </div>
    </div>
  );
}
