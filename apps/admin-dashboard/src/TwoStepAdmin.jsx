import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";

// patch-two-step-help: Leap admins reset two-step sign-in for someone who lost their phone (mockup "Two-step sign-in for China").
//   TwoStepPill          On / Not set up yet
//   ResetTwoStepButton   the button and its confirm box: why (audit log) + "I checked it is really them"
//   SignInHelpSection    Settings -> Sign-in help: the "Lost my phone" requests, and finding any business account to reset
// Nobody can reset their own two-step sign-in (the server refuses): another admin must.
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", gold: "#F9B317", red: "#C0362C", redBg: "#FBE1DE", green: "#0E5C40", greenBg: "#DDF3E8", amberInk: "#8A5A00", amberBg: "#FEF3D0", canvas: "#F5F6F8" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };
const btn = { ...font, minHeight: 34, padding: "0 12px", borderRadius: 8, border: `1px solid #CFD4DB`, background: "#fff", color: K.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer" };
const ROLE = { hub_staff: "hub staff", supplier: "supplier", admin: "admin" };
const REASON = { lost: "Lost phone", new_phone: "New phone", app_deleted: "Deleted the app" };

async function call(method, path, body, onSessionExpired) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401 && onSessionExpired) { onSessionExpired(); throw new Error("Your session has ended."); }
  let data = {};
  try { data = await response.json(); } catch { /* empty */ }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
const when = (v) => (v ? new Date(v).toLocaleString() : "");

export function TwoStepPill({ on }) {
  return (
    <span data-testid="two-step-pill" style={{ ...font, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap", background: on ? K.greenBg : K.amberBg, color: on ? K.green : K.amberInk }}>
      {on ? "● On" : "○ Not set up yet"}
    </span>
  );
}

function ResetDialog({ account, onClose, onDone, onSessionExpired }) {
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const who = account.name || account.email;
  const save = async () => {
    if (note.trim().length < 3) { setError("Write why: it is saved in the audit log."); return; }
    if (!checked) { setError("Tick that you checked it is really them."); return; }
    setBusy(true); setError(null);
    try { await call("POST", `/two-step/reset/${encodeURIComponent(account.id)}`, { note: note.trim(), confirmed: true }, onSessionExpired); onDone(); } catch (err) { setBusy(false); setError(err.message); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`Reset two-step sign-in for ${who}`} style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
      <div data-testid="two-step-reset-dialog" style={{ ...font, textAlign: "left", background: "#fff", borderRadius: 14, padding: 20, width: 460, maxWidth: "100%", boxShadow: "0 16px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ fontSize: 17, fontWeight: 800, color: K.navy, marginBottom: 6 }}>Reset two-step sign-in for {who}?</div>
        <p style={{ fontSize: 13, color: "#3D4450", margin: "0 0 8px", lineHeight: 1.55 }}>Use this when {who} lost or changed their phone. The old codes and backup codes stop working at once, and {who} is signed out everywhere.</p>
        <p style={{ fontSize: 13, color: "#3D4450", margin: "0 0 8px", lineHeight: 1.55 }}>At the next sign-in, after the password, {who} scans a new QR code with the new phone and gets new backup codes. {who} is emailed.</p>
        {account.phoneOnFile && <p style={{ fontSize: 12.5, color: K.ink, margin: "0 0 8px" }}>Number on the account: <b>{account.phoneOnFile}</b></p>}
        <label htmlFor="two-step-reset-why" style={{ display: "block", fontSize: 12, fontWeight: 700, color: K.muted, margin: "10px 0 4px" }}>Why (saved in the audit log)</label>
        <textarea id="two-step-reset-why" value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} style={{ ...font, width: "100%", boxSizing: "border-box", minHeight: 60, border: "1px solid #CFD4DB", borderRadius: 9, padding: 8, fontSize: 13 }} placeholder="e.g. Lost phone, called them back on the number on the account." />
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, marginTop: 8, cursor: "pointer" }}>
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-testid="two-step-reset-checked" />
          <span>I checked it is really {who} asking (by phone on the number already on the account, or in person; not only by email or WeChat).</span>
        </label>
        {error && <div role="alert" style={{ fontSize: 12.5, color: K.red, background: K.redBg, borderRadius: 8, padding: "8px 10px", marginTop: 10 }}>{error}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14, flexWrap: "wrap" }}>
          <button type="button" onClick={onClose} style={btn}>Cancel</button>
          <button type="button" onClick={save} disabled={busy} style={{ ...btn, background: K.red, borderColor: K.red, color: "#fff" }} data-testid="two-step-reset-confirm">{busy ? "Resetting…" : "Reset two-step sign-in"}</button>
        </div>
      </div>
    </div>
  );
}

/** The red "Reset two-step" button with its confirm box. account: { id, name, email, role, phoneOnFile? }. Not shown for yourself. */
export function ResetTwoStepButton({ account, currentUser = null, onDone, onSessionExpired, style = null }) {
  const [open, setOpen] = useState(false);
  if (!account || (currentUser && String(currentUser.id) === String(account.id))) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={{ ...btn, color: K.red, borderColor: "#E7B4AE", ...(style || {}) }} data-testid="two-step-reset">Reset two-step</button>
      {open && <ResetDialog account={account} onClose={() => setOpen(false)} onSessionExpired={onSessionExpired} onDone={() => { setOpen(false); if (onDone) onDone(); }} />}
    </>
  );
}

function RefuseBox({ request, onDone, onSessionExpired }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} style={btn}>Refuse</button>;
  const save = async () => {
    if (note.trim().length < 3) { setError("Write why."); return; }
    setBusy(true); setError(null);
    try { await call("POST", `/two-step/requests/${request.id}/refuse`, { note: note.trim() }, onSessionExpired); onDone(); } catch (err) { setBusy(false); setError(err.message); }
  };
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 220 }}>
      <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} placeholder="Why (e.g. could not reach them)" aria-label="Why refuse" style={{ ...font, border: "1px solid #CFD4DB", borderRadius: 8, padding: "7px 9px", fontSize: 12.5 }} />
      {error && <span style={{ fontSize: 12, color: K.red }}>{error}</span>}
      <span style={{ display: "flex", gap: 6 }}>
        <button type="button" onClick={save} disabled={busy} style={btn}>{busy ? "Saving…" : "Refuse request"}</button>
        <button type="button" onClick={() => setOpen(false)} style={btn}>Cancel</button>
      </span>
    </span>
  );
}

function PersonCell({ a }) {
  if (!a) return <span style={{ color: K.muted }}>Account removed</span>;
  return (
    <span>
      <b style={{ display: "block" }}>{a.name || a.email}</b>
      <span style={{ fontSize: 11.5, color: K.muted }}>{ROLE[a.role] || a.role}{a.company ? ` · ${a.company}` : ""} · {a.email}</span>
    </span>
  );
}

const cell = { padding: "11px 12px", borderBottom: `1px solid ${K.line}`, fontSize: 12.5, verticalAlign: "top" };
const head = { ...cell, fontSize: 11, color: K.muted, textTransform: "uppercase", letterSpacing: "0.06em", background: "#FAFBFC", textAlign: "left", verticalAlign: "middle" };

/** Settings -> Sign-in help. */
export function SignInHelpSection({ currentUser, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const load = () => call("GET", "/two-step/requests", null, onSessionExpired).then((d) => { setData(d); setError(null); }).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);      // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (q.trim().length < 2) { setFound(null); return undefined; }
    const t = setTimeout(() => {
      call("GET", `/two-step/accounts?q=${encodeURIComponent(q.trim())}`, null, onSessionExpired).then(setFound).catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);      // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = () => { load(); if (q.trim().length >= 2) call("GET", `/two-step/accounts?q=${encodeURIComponent(q.trim())}`, null, onSessionExpired).then(setFound).catch(() => {}); };
  const waiting = data ? data.waiting : [];
  return (
    <div style={{ ...font, display: "flex", flexDirection: "column", gap: 16 }} data-testid="sign-in-help">
      <div style={{ fontSize: 13, color: K.muted, lineHeight: 1.6 }}>
        Someone who lost their phone and has no backup codes presses “Lost your phone?” on the sign-in page (only after the right password).
        <b style={{ color: K.ink }}> Call them back on the number already on their account</b> (a supplier's contact phone; for hub staff, their hub manager), not on the contact in the request, then reset or refuse. They are emailed either way.
      </div>
      {error && <div role="alert" style={{ fontSize: 12.5, color: K.red, background: K.redBg, borderRadius: 8, padding: 10 }}>{error}</div>}
      <div style={{ border: `1px solid ${K.line}`, borderRadius: 12, overflow: "hidden", background: "#fff" }}>
        <div style={{ padding: "10px 12px", fontWeight: 800, color: K.navy, borderBottom: `1px solid ${K.line}`, display: "flex", gap: 8, alignItems: "center" }}>
          Waiting <span style={{ fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "1px 9px", background: waiting.length ? K.red : "#EEEFF1", color: waiting.length ? "#fff" : K.muted }}>{waiting.length}</span>
        </div>
        {!data && !error && <div style={{ padding: 14, fontSize: 12.5, color: K.muted }}>Loading…</div>}
        {data && waiting.length === 0 && <div style={{ padding: 14, fontSize: 12.5, color: K.muted }}>Nobody is waiting.</div>}
        {waiting.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={head}>Who</th><th style={head}>Reason</th><th style={head}>Contact given</th><th style={{ ...head, textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {waiting.map((r) => (
                  <tr key={r.id} data-testid="sign-in-help-request">
                    <td style={cell}><PersonCell a={r.account} /></td>
                    <td style={cell}><b>{REASON[r.reason] || r.reason}</b><div style={{ fontSize: 11.5, color: K.muted }}>{when(r.createdAt)}{r.ip ? ` · ${r.ip}` : ""}</div></td>
                    <td style={cell}>
                      {r.contact || <span style={{ color: K.muted }}>none</span>}
                      <div style={{ fontSize: 11.5, color: K.muted }}>Number on account: {r.account && r.account.phoneOnFile ? r.account.phoneOnFile : (r.account && r.account.role === "hub_staff" ? "call their hub manager" : "none: call a number you already know")}</div>
                      {r.contactDiffers && <div style={{ fontSize: 11.5, fontWeight: 800, color: K.amberInk }}>⚠ Not the number on the account: don't call it</div>}
                    </td>
                    <td style={{ ...cell, textAlign: "right" }}>
                      <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                        {r.account && <ResetTwoStepButton account={r.account} currentUser={currentUser} onDone={refresh} onSessionExpired={onSessionExpired} />}
                        <RefuseBox request={r} onDone={refresh} onSessionExpired={onSessionExpired} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ border: `1px solid ${K.line}`, borderRadius: 12, background: "#fff", padding: 12 }}>
        <div style={{ fontWeight: 800, color: K.navy, marginBottom: 6 }}>Find an account</div>
        <div style={{ fontSize: 12.5, color: K.muted, marginBottom: 8 }}>A supplier, hub staff member or admin who called you: search by name, email, company or hub.</div>
        <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} placeholder="🔎 Name, email, company or hub…" aria-label="Find an account" style={{ ...font, width: 320, maxWidth: "100%", border: "1px solid #CFD4DB", borderRadius: 9, padding: "8px 10px", fontSize: 13 }} />
        {found && found.length === 0 && <div style={{ fontSize: 12.5, color: K.muted, marginTop: 8 }}>Nobody matches.</div>}
        {found && found.length > 0 && (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            {found.map((a) => (
              <div key={a.id} data-testid="sign-in-help-account" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", border: `1px solid ${K.line}`, borderRadius: 10, padding: "8px 10px" }}>
                <span style={{ flex: "1 1 240px", minWidth: 0 }}><PersonCell a={a} /></span>
                <TwoStepPill on={a.twoFactorEnabled} />
                {a.twoFactorEnabled && <span style={{ fontSize: 11.5, color: K.muted }}>{a.backupLeft} backup code{a.backupLeft === 1 ? "" : "s"} left</span>}
                {a.twoFactorEnabled && <ResetTwoStepButton account={a} currentUser={currentUser} onDone={refresh} onSessionExpired={onSessionExpired} />}
              </div>
            ))}
          </div>
        )}
      </div>

      {data && data.done.length > 0 && (
        <div style={{ border: `1px solid ${K.line}`, borderRadius: 12, overflow: "hidden", background: "#fff" }}>
          <div style={{ padding: "10px 12px", fontWeight: 800, color: K.navy, borderBottom: `1px solid ${K.line}` }}>Done</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={head}>Who</th><th style={head}>Result</th><th style={head}>Handled by</th><th style={head}>Why</th></tr></thead>
              <tbody>
                {data.done.map((r) => (
                  <tr key={r.id}>
                    <td style={cell}><PersonCell a={r.account} /></td>
                    <td style={cell}><span style={{ fontWeight: 800, color: r.status === "reset" ? K.green : K.red }}>{r.status === "reset" ? "Reset" : "Refused"}</span><div style={{ fontSize: 11.5, color: K.muted }}>{when(r.handledAt)}</div></td>
                    <td style={cell}>{r.handledBy || "—"}</td>
                    <td style={cell}>{r.handledNote || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
