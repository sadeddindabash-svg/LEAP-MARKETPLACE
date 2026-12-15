// patch-admin-quotations: Admin > Orders > Quotations (confirmed with the person via mockup). Every quotation a buyer made: who it is for, who pays
// what, its state, how often the link was opened, and the order it became. Read-only: prices come from the catalogue and nothing waits for Leap.
import React, { useState, useEffect } from "react";
import { C, body, mono } from "./theme";
import { Card } from "./components/ui";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function call(path) {
  const response = await fetch(`${API_BASE_URL}/quotations${path}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
const usd = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const local = (n, cur) => (cur && cur.code && cur.code !== "USD" && cur.rate ? `${cur.code} ${Math.round(Number(n) * cur.rate).toLocaleString("en-US")}` : null);
const day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const STATE = { open: ["Open", "#1F55C4", "#E9EFFF"], ordered: ["✓ Ordered", C.gauge, C.gaugeBg], expired: ["Expired", C.muted, "#EEF0F3"], cancelled: ["Cancelled", C.red, C.redBg] };
const PARTY = { insurance: "Insurer", repair_shop: "Repair shop", other_party: "The other party (at fault)", employer: "Employer / company", other: "Other" };
const payerName = (s, q) => (s.payer === "party" ? q.partyName || (q.party && q.party.name) : "Buyer");
const pill = (state) => { const [label, color, bg] = STATE[state] || STATE.open; return <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>{label}</span>; };

function SplitBar({ shares, q }) {
  return (
    <div>
      <div style={{ display: "flex", width: 90, height: 8, borderRadius: 9, overflow: "hidden", background: C.line }}>
        {shares.map((s, i) => <i key={i} style={{ display: "block", width: `${s.percent}%`, background: s.payer === "buyer" ? C.signal : C.navy }} />)}
      </div>
      <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 3 }}>{shares.map((s) => `${payerName(s, q)} ${s.percent}%`).join(" · ")}</div>
    </div>
  );
}

function QuotationPanel({ id, onClose, onOpenOrder, onSessionExpired }) {
  const [q, setQ] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setQ(null); setError(null); setCopied(false);
    call(`/admin/${encodeURIComponent(id)}`).then(setQ).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const esc = (e) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, [onClose]);
  const sec = (title, children) => (
    <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 14, paddingTop: 12 }}>
      <div style={{ ...body, fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: C.muted, marginBottom: 6 }}>{title}</div>{children}
    </div>
  );
  const li = (a, b, key) => <div key={key} style={{ ...body, display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13.5, padding: "3px 0" }}>{a}{b}</div>;
  const btn = (label, onClick, primary, testId) => (
    <button type="button" data-testid={testId} onClick={onClick} style={{ ...body, height: 36, padding: "0 14px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: `1px solid ${C.navy}`, background: primary ? C.navy : "#fff", color: primary ? "#fff" : C.navy }}>{label}</button>
  );
  const v = q && q.vehicle ? [q.vehicle.brand || q.vehicle.make, q.vehicle.model, q.vehicle.year].filter(Boolean).join(" ") : "";
  return (
    <div role="dialog" aria-label="Quotation" data-testid="quotation-panel" style={{ position: "fixed", top: 0, right: 0, width: "min(460px, 100%)", height: "100vh", background: "#fff", boxShadow: "-12px 0 40px rgba(11,27,51,.2)", padding: 20, overflow: "auto", zIndex: 50 }}>
      <button type="button" aria-label="Close" onClick={onClose} style={{ position: "absolute", top: 14, right: 14, width: 36, height: 36, borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer" }}>✕</button>
      {error && <div role="alert" style={{ ...body, color: C.red, fontSize: 13 }}>{error}</div>}
      {!q && !error && <div style={{ ...body, color: C.muted, fontSize: 13 }}>Loading…</div>}
      {q && <>
        {pill(q.state)} {q.state === "open" && <span style={{ ...body, fontSize: 12, color: C.muted }}>valid until {day(q.expiresAt)}</span>}
        <div style={{ ...mono, fontSize: 22, fontWeight: 700, color: C.ink, marginTop: 8 }}>{q.id}</div>
        <div style={{ ...body, fontSize: 12.5, color: C.muted }}>{day(q.createdAt)}{v ? ` · ${v}` : ""} · link opened {q.openCount ?? 0} {q.openCount === 1 ? "time" : "times"}</div>
        {sec("BUYER", li(<span>{q.buyer && q.buyer.name ? q.buyer.name : "—"}</span>, <span style={{ color: C.muted }}>{q.buyer && q.buyer.email}</span>))}
        {sec("FOR", <>
          {li(<span>{q.party.name}</span>, <span style={{ color: C.muted }}>{PARTY[q.party.type] || q.party.type}</span>)}
          {q.party.policyNumber && li(<span style={{ color: C.muted }}>Policy</span>, <span style={mono}>{q.party.policyNumber}</span>)}
          {q.party.reportNumber && li(<span style={{ color: C.muted }}>Accident report</span>, <span style={mono}>{q.party.reportNumber}</span>)}
        </>)}
        {sec("PARTS (CATALOGUE PRICES)", <>
          {q.items.map((i, k) => li(<span>{i.name} × {i.quantity}{i.oemNumber ? <span style={{ ...mono, color: C.muted, fontSize: 11.5 }}> · {i.oemNumber}</span> : null}</span>, <span style={mono}>{usd(i.totalUsd)}</span>, k))}
          {Number(q.shippingUsd) > 0 && li(<span>Shipping</span>, <span style={mono}>{usd(q.shippingUsd)}</span>, "ship")}
          <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 4, paddingTop: 6 }}>{li(<b>Total</b>, <b style={mono}>{usd(q.totalUsd)}{local(q.totalUsd, q.currency) ? <span style={{ color: C.muted, fontWeight: 600 }}> · {local(q.totalUsd, q.currency)}</span> : null}</b>)}</div>
        </>)}
        {sec("WHO PAYS", q.shares.map((s) => li(
          <span><b>{payerName(s, q)}</b> {s.percent}%<div style={{ fontSize: 11.5, color: s.confirmed ? C.gauge : C.muted }}>{s.confirmed ? `✓ Confirmed${s.payerName ? ` · ${s.payerName}` : ""}${s.paymentMethod ? ` · ${s.paymentMethod}` : ""}` : "Waiting for confirmation"}</div></span>,
          <span style={mono}>{usd(s.amountUsd)}</span>, s.id)))}
        <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 14, paddingTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {q.orderId && onOpenOrder && btn(`Open order ${q.orderId}`, () => onOpenOrder(q.orderId), true, "quotation-open-order")}
          {q.link && <a href={q.link} target="_blank" rel="noreferrer" style={{ ...body, display: "inline-flex", alignItems: "center", height: 36, padding: "0 14px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.navy}`, color: C.navy, textDecoration: "none" }}>Open the quotation (PDF)</a>}
          {q.link && btn(copied ? "Copied ✓" : "Copy the link", async () => { try { await navigator.clipboard.writeText(q.link); setCopied(true); } catch { /* not allowed */ } }, false, "quotation-copy")}
        </div>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 10 }}>Read-only. Prices come from the catalogue on the day it was made.</div>
      </>}
    </div>
  );
}

export function QuotationsSection({ onOpenOrder, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("all");
  const [term, setTerm] = useState("");
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    call("/admin").then(setData).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <Card><div role="alert" style={{ padding: 24, ...body, color: C.red, fontSize: 13 }}>Couldn't load the quotations: {error}</div></Card>;
  if (!data) return <Card><div style={{ padding: 24, ...body, color: C.muted, fontSize: 13, textAlign: "center" }}>Loading quotations…</div></Card>;
  const list = data.quotations || [];
  const m = data.month || {};
  const count = (f) => (f === "all" ? list.length : list.filter((q) => q.state === f).length);
  const t = term.trim().toLowerCase();
  const shown = list.filter((q) => (filter === "all" || q.state === filter) && (!t || [q.id, q.buyer && q.buyer.name, q.buyer && q.buyer.email, q.partyName, q.orderId].filter(Boolean).join(" ").toLowerCase().includes(t)));
  const kpi = (label, value, note, extra) => (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", minWidth: 0 }}>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>{label}</div>
      <div style={{ ...mono, fontSize: 22, fontWeight: 700, color: C.ink }}>{value}</div>
      {note && <div style={{ ...body, fontSize: 12, color: C.muted }}>{note}</div>}{extra}
    </div>
  );
  return (
    <div data-testid="quotations-section" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
        {kpi("Quotations this month", m.count ?? 0, `${m.open ?? 0} still open`)}
        {kpi("Became orders", `${m.conversionPercent ?? 0}%`, `${m.ordered ?? 0} of ${m.count ?? 0}`, <div style={{ height: 6, borderRadius: 9, background: C.line, marginTop: 6, overflow: "hidden" }}><i style={{ display: "block", height: "100%", width: `${m.conversionPercent ?? 0}%`, background: C.signal }} /></div>)}
        {kpi("Value ordered", usd(m.orderedValueUsd), "from this month's quotations")}
        {kpi("Top insurers & companies", null, null, (m.topParties || []).length === 0 ? <div style={{ ...body, fontSize: 12.5, color: C.muted }}>None yet this month</div> : (m.topParties || []).map((p) => (
          <div key={p.name} style={{ ...body, display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{p.name}</span><b style={mono}>{p.count}</b></div>)))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {[["all", "All"], ["open", "Open"], ["ordered", "Ordered"], ["expired", "Expired"]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} data-testid={`quotes-filter-${id}`} onClick={() => setFilter(id)}
            style={{ ...body, height: 34, padding: "0 13px", borderRadius: 999, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: `1px solid ${filter === id ? C.navy : C.line}`, background: filter === id ? C.navy : "#fff", color: filter === id ? "#fff" : C.ink }}>
            {label} <span style={{ opacity: 0.7 }}>{count(id)}</span>
          </button>
        ))}
        <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search number, buyer, insurer, company or order" aria-label="Search quotations"
          style={{ ...body, flex: 1, minWidth: 220, height: 36, borderRadius: 9, border: `1px solid ${C.lineStrong}`, padding: "0 12px", fontSize: 13.5 }} />
      </div>
      <Card>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820, ...body, fontSize: 13.5 }}>
            <thead><tr>{["Date", "Quotation", "Buyer", "For", "Who pays", "Total", "State", "Link opened"].map((h) => <th key={h} style={{ textAlign: h === "Total" ? "right" : "left", fontSize: 11.5, color: C.muted, fontWeight: 800, padding: "10px 12px", borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={8} style={{ padding: 20, color: C.muted, textAlign: "center" }}>{list.length === 0 ? "No quotation yet." : "No quotation matches."}</td></tr>}
              {shown.map((q) => (
                <tr key={q.id} data-testid={`quote-row-${q.id}`} tabIndex={0} onClick={() => setOpenId(q.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpenId(q.id); }}
                  style={{ cursor: "pointer", background: openId === q.id ? C.goldTint : undefined }}>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" }}>{day(q.createdAt)}</td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}`, ...mono, fontWeight: 700 }}>{q.id}</td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}` }}>{(q.buyer && q.buyer.name) || "—"}</td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}` }}>{q.partyName}<div style={{ fontSize: 11.5, color: C.muted }}>{PARTY[q.partyType] || q.partyType}</div></td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}` }}><SplitBar shares={q.shares || []} q={q} /></td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}`, textAlign: "right", ...mono, fontWeight: 700 }}>{usd(q.totalUsd)}{local(q.totalUsd, q.currency) && <div style={{ ...body, fontSize: 11.5, color: C.muted, fontWeight: 600 }}>{local(q.totalUsd, q.currency)}</div>}</td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}` }}>{pill(q.state)}{q.orderId && <div style={{ ...mono, fontSize: 11.5, color: C.muted, marginTop: 2 }}>{q.orderId}</div>}</td>
                  <td style={{ padding: "10px 12px", borderBottom: `1px solid ${C.line}` }}>{q.openCount} {q.openCount === 1 ? "time" : "times"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {openId && <QuotationPanel id={openId} onClose={() => setOpenId(null)} onOpenOrder={onOpenOrder} onSessionExpired={onSessionExpired} />}
    </div>
  );
}
