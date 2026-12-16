import React, { useEffect, useState } from "react";
import { C, disp, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-card-payment-test: Admin > Payment providers > Amazon Payment Services > "Who can pay by card".
// Off: nobody. Test buyers only: the buyer accounts listed here see "Visa / Mastercard" at checkout (website and app), to test with
// Amazon's test cards while every other buyer checks out as before. Everyone (live): every buyer, and only while LEAP has PAYMENTS_ONLINE=on
// on the server as well. The last card payments show here, so you see at once that Amazon answered.

async function call(method, payload) {
  const res = await fetch(`${API_BASE_URL}/payment/aps/mode`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
const MODES = [["off", "Off"], ["test", "Test buyers only"], ["live", "Everyone (live)"]];
const TX = { paid: ["Paid", C.gaugeBg, C.gaugeInk], captured: ["Paid", C.gaugeBg, C.gaugeInk], succeeded: ["Paid", C.gaugeBg, C.gaugeInk], failed: ["Failed", C.redBg, C.redInk], declined: ["Declined", C.redBg, C.redInk], pending: ["Waiting", C.amberBg, C.amberInk], refunded: ["Refunded", "#E8F0FB", "#1D4E89"] };
const pill = (bg, fg) => ({ ...body, display: "inline-block", fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color: fg, whiteSpace: "nowrap" });
const chip = (on, red) => ({ ...body, minHeight: 36, borderRadius: 999, padding: "0 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", border: `1.5px solid ${on ? (red ? C.red : C.ink) : C.line}`, background: on ? (red ? C.red : C.ink) : "#fff", color: on ? "#fff" : C.ink });
const row = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 0", borderBottom: `1px dashed ${C.line}` };
const hint = { ...body, fontSize: 12.5, color: C.muted };

export default function CardPaymentMode({ onSessionExpired }) {
  const [v, setV] = useState(null);
  const [mode, setMode] = useState("off");
  const [emails, setEmails] = useState([]);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const take = (d) => { setV(d); setMode(d.mode); setEmails(d.testEmails || []); };
  const run = async (fn) => {
    setBusy(true); setErr(null);
    try { const d = await fn(); take(d); return d; } catch (e) { if (e instanceof SessionExpiredError) { onSessionExpired && onSessionExpired(); return null; } setErr(e.message); return null; } finally { setBusy(false); }
  };
  useEffect(() => { run(() => call("GET")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return <div style={{ ...hint, marginTop: 18 }} data-testid="card-mode">{err || "Loading who can pay by card…"}</div>;
  const changed = mode !== v.mode || emails.join("|") !== (v.testEmails || []).join("|");
  const add = () => { const e = draft.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { setErr("Write a valid email."); return; } if (!emails.includes(e)) setEmails([...emails, e]); setDraft(""); setErr(null); };
  const known = Object.fromEntries((v.testBuyers || []).map((b) => [b.email, b.hasAccount]));
  const save = async () => { const d = await run(() => call("PUT", { mode, testEmails: emails })); if (d) setSavedAt(new Date()); };
  return (
    <div data-testid="card-mode" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, marginTop: 18, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff" }}>
        <span aria-hidden="true" style={{ width: 4, height: 18, borderRadius: 4, background: C.signal }} />
        <span style={{ ...disp, fontSize: 16, fontWeight: 800, flex: 1 }}>Who can pay by card</span>
        <span style={pill(v.mode === "off" ? "rgba(255,255,255,.14)" : v.mode === "test" ? C.amberBg : C.gaugeBg, v.mode === "off" ? "#fff" : v.mode === "test" ? C.amberInk : C.gaugeInk)}>{v.mode === "off" ? "Off" : v.mode === "test" ? "Test mode" : v.serverOnline ? "Live" : "Live (waiting for the server switch)"}</span>
      </div>
      <div style={{ padding: "4px 18px 16px" }}>
        <div style={row}>
          <div><div style={{ ...body, fontWeight: 800 }}>The "Visa / Mastercard" choice at checkout</div><div style={hint}>On the website and in the buyer app, for the countries set in Payment methods</div></div>
          <div role="radiogroup" aria-label="Who can pay by card" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {MODES.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={mode === k} data-testid={`card-mode-${k}`} onClick={() => setMode(k)} style={chip(mode === k, k === "live")}>{l}</button>)}
          </div>
        </div>
        {mode === "live" && <div style={{ ...hint, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "8px 12px", marginTop: 10 }}>Live charges real cards. It needs the production keys (Environment = production) and LEAP turning online payment on in the server settings{v.serverOnline ? " (it is on)" : "; until then nobody sees card payment"}.</div>}
        <div style={{ ...row, display: "block" }}>
          <div style={{ ...body, fontWeight: 800 }}>Test buyers <span style={{ ...hint, fontWeight: 400 }}>· the email of their buyer account. Only they see card payment in test mode.</span></div>
          {emails.length === 0 ? <div style={{ ...hint, marginTop: 6 }}>No test buyers yet.</div> : emails.map((e) => (
            <div key={e} data-testid="test-buyer" style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: `1px solid ${C.line}`, ...body, fontSize: 13.5 }}>
              <span>👤 {e}</span>{known[e] === false && <span style={pill(C.amberBg, C.amberInk)}>no buyer account with this email</span>}
              <button type="button" onClick={() => setEmails(emails.filter((x) => x !== e))} style={{ ...body, marginLeft: "auto", border: 0, background: "none", color: C.redInk, fontWeight: 700, cursor: "pointer" }}>Remove</button>
            </div>))}
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <input type="email" aria-label="Test buyer email" placeholder="buyer@email.com" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} style={{ ...body, flex: "1 1 220px", height: 38, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 10px", fontSize: 16 }} />
            <button type="button" data-testid="add-test-buyer" onClick={add} style={{ ...body, minHeight: 38, borderRadius: 9, padding: "0 14px", fontWeight: 800, border: "none", background: C.navy, color: "#fff", cursor: "pointer" }}>Add</button>
          </div>
        </div>
        <div style={row}><div><div style={{ ...body, fontWeight: 800 }}>Time to pay</div><div style={hint}>The order holds the parts; not paid in time, it is cancelled and the parts and promo code go back</div></div><b style={body}>{v.minutes} minutes</b></div>
        <div style={{ ...row, display: "block", borderBottom: 0 }}>
          <div style={{ ...body, fontWeight: 800, marginBottom: 4 }}>Last card payments</div>
          {(v.last || []).length === 0 ? <div style={hint}>None yet.</div> : v.last.map((t, i) => { const [l, bg, fg] = TX[t.status] || [t.status, "#EEF0F3", C.muted]; return (
            <div key={i} data-testid="card-tx" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "5px 0", ...body, fontSize: 13 }}>
              <b>{t.orderId}</b><span>{t.currency} {Number(t.amount).toFixed(2)}</span>{t.card && <span style={hint}>{t.card}</span>}<span style={pill(bg, fg)}>{l}</span>
              {t.message && t.status !== "paid" && <span style={hint}>{t.message}</span>}<span style={{ ...hint, marginLeft: "auto" }}>{new Date(t.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            </div>); })}
        </div>
        {err && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "8px 12px", marginTop: 8 }}>{err}</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "flex-end", marginTop: 12 }}>
          <span style={hint}>{changed ? "Not saved yet" : savedAt ? "Saved" : ""}</span>
          <button type="button" data-testid="save-card-mode" disabled={busy || !changed} onClick={save} style={{ ...body, minHeight: 40, borderRadius: 10, padding: "0 18px", fontWeight: 800, border: "none", background: changed ? C.signal : "#E4E6EA", color: C.navy, cursor: changed ? "pointer" : "default" }}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}
