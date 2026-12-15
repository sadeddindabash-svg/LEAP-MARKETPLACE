// patch-admin-quotations: Admin > Orders > Quotations (confirmed with the person via mockup). Every quotation a buyer made: who it is for, who pays
// what, its state, how often the link was opened, and the order it became. Read-only: prices come from the catalogue and nothing waits for Leap.
import React, { useState, useEffect } from "react";
import { C, body, mono } from "./theme";
import { Card } from "./components/ui";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function call(path, method = "GET", payload) {      // patch-quote-split-rules: PUT for the rules
  const response = await fetch(`${API_BASE_URL}/quotations${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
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
          <span><b>{payerName(s, q)}</b> {s.percent}%<div style={{ fontSize: 11.5, color: s.confirmed ? C.gauge : C.muted }}>{s.confirmed ? `✓ Confirmed${s.confirmedEarlier ? " earlier (kept from the renewed quotation)" : ""}${s.payerName ? ` · ${s.payerName}` : ""}${s.paymentMethod ? ` · ${s.paymentMethod}` : ""}` : "Waiting for confirmation"}</div></span>,
          <span style={mono}>{usd(s.amountUsd)}</span>, s.id)))}
        {Array.isArray(q.history) && q.history.length > 0 && sec("HISTORY (AUTOMATIC STEPS)", q.history.map((e, k) => (      // patch-quote-split-rules
          <div key={k} data-testid="quotation-history" style={{ ...body, fontSize: 12.5, padding: "4px 0 4px 10px", borderLeft: `2px solid ${e.failed ? C.red : C.signal}`, margin: "4px 0", color: e.failed ? C.red : C.ink }}>
            <span style={{ color: C.muted, fontSize: 11.5 }}>{new Date(e.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span> · {e.failed ? "⚠ " : ""}{e.detail}
          </div>)))}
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

// patch-quote-split-rules: List | ⚙ Rules
export function QuotationsSection({ onOpenOrder, onSessionExpired }) {
  const [tab, setTab] = useState("list");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div role="tablist" style={{ display: "flex", gap: 6 }}>
        {[["list", "List"], ["rules", "⚙ Rules"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`quotes-tab-${id}`} onClick={() => setTab(id)}
            style={{ ...body, height: 34, padding: "0 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: `1px solid ${tab === id ? C.ink : C.line}`, background: tab === id ? C.ink : "#fff", color: tab === id ? "#fff" : C.ink }}>{label}</button>
        ))}
      </div>
      {tab === "list" ? <QuotationsList onOpenOrder={onOpenOrder} onSessionExpired={onSessionExpired} /> : <QuotationRulesCard onSessionExpired={onSessionExpired} />}
    </div>
  );
}

const RULE_KEYS = ["tellBuyerEachShare", "remindOn", "remindAfterDays", "remindBeforeDays", "expiredTellBuyer", "expiredTellPayer", "expiredTellAdmin", "expiredNoneTellBuyer", "carryMode", "carryPercent", "reportMode", "reportHour"];

/** Orders > Quotations > ⚙ Rules: "How a split quotation works" (confirmed with the person via mockup), laid out like Orders > Rules. */
export function QuotationRulesCard({ onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call("/admin/rules").then((r) => { setRules(r); setDraft(r); }).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return state ? <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red }}>{state}</div> : <Card><div style={{ padding: 24, ...body, fontSize: 13, color: C.muted }}>Loading the rules…</div></Card>;
  const changed = RULE_KEYS.some((k) => String(draft[k]) !== String(rules[k]));
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setState(null); };
  const chip = (k, v, label) => (
    <button key={String(v)} type="button" data-testid={`qr-${k}-${String(v)}`} onClick={() => set(k, v)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: draft[k] === v ? "#fff" : C.ink, background: draft[k] === v ? C.navy : "#fff", border: `1px solid ${draft[k] === v ? C.navy : C.line}` }}>{label}</button>
  );
  const toggle = (k, label) => (
    <button key={k} type="button" data-testid={`qr-${k}`} aria-pressed={draft[k]} onClick={() => set(k, !draft[k])} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: draft[k] ? "#fff" : C.ink, background: draft[k] ? C.navy : "#fff", border: `1px solid ${draft[k] ? C.navy : C.line}` }}>{draft[k] ? "✓ " : ""}{label}</button>
  );
  const num = (k, min, max) => <input type="number" data-testid={`qr-${k}`} aria-label={k} min={min} max={max} value={draft[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} style={{ ...body, width: 60, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", textAlign: "center" }} />;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const ctl = (label, content) => <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5 }}><b style={{ minWidth: 230 }}>{label}</b>{content}</div>;
  const branch = (tone, title, content) => {
    const t = { g: ["#9ed9b7", "#f3fbf6"], r: ["#f2b8b2", "#fff6f5"], y: ["#f6d58c", "#fffaf0"] }[tone];
    return <div style={{ border: `1.5px solid ${t[0]}`, background: t[1], borderRadius: 10, padding: "8px 10px", ...body, fontSize: 12 }}><b style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>{title}</b>{content}</div>;
  };
  const tagGo = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: C.ink, background: C.signal, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const tagEnd = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: "#fff", background: C.gauge, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const step = (n, title, desc, children, last) => (
    <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: C.navy, color: C.signal, fontWeight: 900, display: "grid", placeItems: "center", ...body }}>{n}</div>
        {!last && <div style={{ width: 3, flex: 1, background: C.line, margin: "4px 0" }} />}
      </div>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ ...body, fontSize: 14.5, fontWeight: 800 }}>{title}</div>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>{desc}</div>
        {children}
      </div>
    </div>
  );
  const v = 7;
  const after = Math.min(6, Math.max(1, Number(draft.remindAfterDays) || 1));
  const before = Math.min(3, Math.max(0, Number(draft.remindBeforeDays) || 0));
  const ticks = [[0, "Day 0", "made", C.navy], [0.4, "1st share", "confirmed", C.gauge]];
  if (draft.remindOn) { ticks.push([after, `Day ${after}`, "reminder", C.signal]); if (before > 0 && v - before > after) ticks.push([v - before, `Day ${v - before}`, "last call", C.signal]); }
  ticks.push([v, `Day ${v}`, "time is up", C.red]);
  const who = [draft.expiredTellBuyer && "the buyer", draft.expiredTellPayer && "the payer who confirmed", draft.expiredTellAdmin && "Leap"].filter(Boolean);
  const plain = [
    draft.tellBuyerEachShare ? "The buyer is told each time a share is confirmed." : "The buyer is told only when the order is placed.",
    draft.remindOn ? `${after} day${after === 1 ? "" : "s"} after the first confirmation, the buyer is asked to chase the waiting payer${before ? `; again ${before} day${before === 1 ? "" : "s"} before it expires` : ""}.` : "No reminders: the buyer chases by hand.",
    `Expired with only some shares confirmed: no order${who.length ? `; ${who.length > 1 ? `${who.slice(0, -1).join(", ")} and ${who[who.length - 1]}` : who[0]} ${who.length > 1 ? "are" : "is"} told nothing is owed` : ""}.`,
    draft.expiredNoneTellBuyer ? "Expired with no share confirmed: the buyer is told it expired." : "Expired with no share confirmed: nobody is told.",
    draft.carryMode === "never" ? "On renewal every share is confirmed again." : draft.carryMode === "same" ? "On renewal a confirmed share is kept if its amount did not change." : `On renewal a confirmed share is kept if its amount changed by ${draft.carryPercent}% or less.`,
    draft.reportMode === "every" ? "You get a message every time." : draft.reportMode === "daily" ? `You get one summary a day at ${String(draft.reportHour).padStart(2, "0")}:00 (Riyadh).` : "You hear only when something fails.",
  ];
  const save = async () => {
    setBusy(true); setState(null);
    try { const r = await call("/admin/rules", "PUT", Object.fromEntries(RULE_KEYS.map((k) => [k, draft[k]]))); setRules(r); setDraft(r); setState("saved"); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }
    finally { setBusy(false); }
  };
  return (
    <div data-testid="quotation-rules">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ ...body, fontSize: 18, fontWeight: 900 }}>How a split quotation works</div>
        <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: C.gaugeBg, borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 16, alignItems: "start" }}>
        <div>
          {step(1, "A payer confirms their share", "Name, email and how they will pay. Nothing is taken online. The last share confirmed places the order at the quoted prices.",
            ctl("Tell the buyer each time", <>{chip("tellBuyerEachShare", true, "Yes")}{chip("tellBuyerEachShare", false, "No")}</>))}
          {step(2, "Chase the share still waiting", "The other payer's email is not known until they confirm, so the buyer is asked to chase them (with the link). If the buyer's own share is the one waiting, the buyer is asked to confirm it.", <>
            {ctl("Reminders", <>{chip("remindOn", true, "On")}{chip("remindOn", false, "Off")}</>)}
            {draft.remindOn && ctl("First reminder", <>{num("remindAfterDays", 1, 6)}{hint("days after the first share is confirmed (1 to 6)")}</>)}
            {draft.remindOn && ctl("Last call", <>{num("remindBeforeDays", 0, 3)}{hint("days before it expires (0 to 3; 0 = none)")}</>)}
            <div style={{ position: "relative", height: 54, margin: "12px 8px 4px" }} aria-label="Timeline for a quotation valid 7 days">
              <div style={{ position: "absolute", left: 0, right: 0, top: 14, height: 3, background: C.line, borderRadius: 3 }} />
              {ticks.map(([d, a, b, color], i) => (
                <div key={i} style={{ position: "absolute", left: `${(d / v) * 100}%`, top: 8, transform: "translateX(-50%)", textAlign: "center", ...body, fontSize: 10.5, whiteSpace: "nowrap" }}>
                  <i style={{ display: "block", width: 11, height: 11, borderRadius: 99, background: color, margin: "0 auto 4px" }} />{a}<br />{b}
                </div>
              ))}
            </div>
            {hint("Example: a quotation valid 7 days (the default; each seller can set its own).")}
          </>)}
          {step(3, "When time is up", "The quotation expires on the earliest \"valid until\" of its parts.", (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
              {branch("g", "Every share confirmed", <>The order was placed already.<br />{tagEnd("Normal order ✓")}</>)}
              {branch("r", "Some confirmed, some not", <>No order. Tell that nothing is owed:<div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>{toggle("expiredTellBuyer", "the buyer")}{toggle("expiredTellPayer", "the payer who confirmed (email)")}{toggle("expiredTellAdmin", "Leap")}</div></>)}
              {branch("y", "Nothing confirmed", <>Just expires.<div style={{ marginTop: 6 }}>{toggle("expiredNoneTellBuyer", "tell the buyer")}</div>{tagGo("Go to step 4 ↓")}</>)}
            </div>
          ))}
          {step(4, "The buyer renews it", "\"Get a new one\": the same parts and split at today's prices. Never every share is kept: the last one confirmed places the order.",
            ctl("Keep the shares already confirmed", <>{chip("carryMode", "same", "If the amount is the same")}{chip("carryMode", "pct", "If it changed by up to")}{draft.carryMode === "pct" && <>{num("carryPercent", 1, 20)}{hint("% (1 to 20)")}</>}{chip("carryMode", "never", "Never (confirm again)")}</>))}
          {step(5, "What you are told", "Failures (a reminder or an email that could not be sent) always come to you straight away.",
            ctl("Tell me", <>{chip("reportMode", "every", "Every time")}{chip("reportMode", "daily", "Once a day (summary)")}{draft.reportMode === "daily" && <>{hint("at")}{num("reportHour", 0, 23)}{hint(":00 Riyadh time")}</>}{chip("reportMode", "fail", "Only when something fails")}</>), true)}
        </div>
        <div style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14 }}>
          <div style={{ ...body, fontSize: 13.5, fontWeight: 800 }}>In plain words</div>
          <ol data-testid="quotation-rules-plain" style={{ ...body, fontSize: 12.5, paddingLeft: 18, margin: "8px 0" }}>{plain.map((t, i) => <li key={i} style={{ margin: "4px 0" }}>{t}</li>)}</ol>
          <div style={{ ...body, fontSize: 12, color: C.muted }}>Longest a confirmed share waits</div>
          <div style={{ ...mono, fontSize: 20, fontWeight: 700 }}>7 days</div>
          {hint("until the quotation's own expiry (seller setting, default 7)")}
          <button type="button" data-testid="quotation-rules-save" disabled={!changed || busy} onClick={save}
            style={{ ...body, display: "block", width: "100%", height: 40, marginTop: 12, borderRadius: 10, border: "none", fontWeight: 800, cursor: changed && !busy ? "pointer" : "default", background: changed && !busy ? C.signal : "#E5E7EB", color: changed && !busy ? C.onSignal : C.muted }}>{busy ? "Saving…" : "Save"}</button>
          {state === "saved" ? <div role="status" style={{ ...body, fontSize: 12, color: C.gauge, marginTop: 6 }}>Saved ✓</div> : state && <div role="alert" style={{ ...body, fontSize: 12, color: C.red, marginTop: 6 }}>{state}</div>}
          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>Last saved: {rules.updatedAt ? new Date(rules.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never (the defaults)"}</div>
        </div>
      </div>
    </div>
  );
}

function QuotationsList({ onOpenOrder, onSessionExpired }) {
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
