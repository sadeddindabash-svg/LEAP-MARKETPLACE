import React, { useEffect, useMemo, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-supplier-holidays (migration 190): Suppliers > Holidays. Every supplier's current and upcoming holidays (China days), with the orders waiting
// for the supplier to come back. Leap can add, change or delete any holiday: no 3-day rule here, up to 90 days. Buyers can still order from a
// supplier on holiday: the delivery time includes the holiday, and orders that arrive during it wait (the time to accept starts when it ends).
async function api(method, path, payload) {
  const r = await fetch(`${API_BASE_URL}/supplier-holidays${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "8px 10px", background: "#F7F8FA", whiteSpace: "nowrap" };
const td = { ...body, fontSize: 13, padding: "8px 10px", borderTop: `1px solid ${C.line}`, verticalAlign: "middle" };
const inp = { ...body, height: 34, border: `1px solid ${C.line}`, borderRadius: 8, padding: "0 10px", fontSize: 13, background: "#fff", boxSizing: "border-box" };
const btn = (kind, disabled) => ({ ...body, height: 32, padding: "0 12px", borderRadius: 8, border: kind === "gold" ? "none" : `1px solid ${kind === "red" ? "#F2C4BF" : C.line}`, background: disabled ? "#E5E7EB" : kind === "gold" ? C.signal : "#fff", color: kind === "gold" ? C.onSignal : kind === "red" ? C.redInk : C.navy, fontSize: 12.5, fontWeight: 800, cursor: disabled ? "default" : "pointer", whiteSpace: "nowrap" });
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const STATUS = { active: ["On holiday now", C.redBg, C.redInk], upcoming: ["Upcoming", C.amberBg, C.amberInk], ended: ["Ended", "#EEF0F3", C.muted] };

export default function SupplierHolidaysAdmin({ suppliers = [], onClose, onOpenSupplier, onSessionExpired }) {
  const [scope, setScope] = useState("current");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [form, setForm] = useState({ supplierId: "", firstDay: "", lastDay: "", note: "" });
  const [edit, setEdit] = useState(null);      // { id, firstDay, lastDay, note }
  const [asking, setAsking] = useState(null);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const load = () => api("GET", `/?scope=${scope}`).then((d) => { setData(d); setError(null); }).catch(fail);
  useEffect(() => { setData(null); load(); }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const choosable = useMemo(() => [...suppliers].filter((s) => s.verificationStatus === "verified").sort((a, b) => String(a.name).localeCompare(String(b.name))), [suppliers]);
  const run = async (key, fn) => {
    setBusy(key); setError(null);
    try { const d = await fn(); if (scope === "current") setData(d); else load(); return true; } catch (e) { fail(e); return false; } finally { setBusy(null); }
  };
  const add = async () => { if (await run("add", () => api("POST", "/", form))) setForm({ supplierId: "", firstDay: "", lastDay: "", note: "" }); };
  const save = async () => { if (await run(edit.id, () => api("PUT", `/${edit.id}`, edit))) setEdit(null); };
  const remove = async (h) => { setAsking(null); await run(h.id, () => api("DELETE", `/${h.id}`)); };
  const rows = data ? data.holidays : [];
  const now = rows.filter((h) => h.status === "active").length;
  const waiting = rows.reduce((n, h) => n + (h.waitingOrders || 0), 0);

  return (
    <div data-testid="supplier-holidays-admin" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button type="button" onClick={onClose} style={btn("plain", false)}>← Suppliers</button>
        <span style={{ ...disp, fontSize: 18, fontWeight: 800 }}>Holidays</span>
        <span style={{ ...body, fontSize: 12.5, color: C.muted }}>China days. Buyers can still order: delivery includes the holiday, and new orders wait until the supplier is back.</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
          {[["current", "Current and upcoming"], ["past", "Ended (120 days)"]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setScope(id)} style={{ ...btn("plain", false), borderColor: scope === id ? C.navy : C.line, background: scope === id ? C.navy : "#fff", color: scope === id ? "#fff" : C.navy }}>{label}</button>
          ))}
        </span>
      </div>
      {scope === "current" && data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
          {[[now, "on holiday now", now > 0], [rows.length - now, "upcoming", false], [waiting, "orders waiting for them", waiting > 0]].map(([v, l, alert]) => (
            <div key={l} style={{ border: `1px solid ${alert ? "#F2C4BF" : C.line}`, background: alert ? C.redBg : "#fff", borderRadius: 12, padding: 12 }}>
              <div style={{ ...disp, fontSize: 24, fontWeight: 800, color: alert ? C.redInk : C.navy }}>{v}</div>
              <div style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{l}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ background: "#fff", borderRadius: 14, padding: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
        <label style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, display: "flex", flexDirection: "column", gap: 5 }}>Supplier
          <select data-testid="admin-holiday-supplier" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} style={{ ...inp, minWidth: 220 }}>
            <option value="">Choose a supplier…</option>
            {choosable.map((s) => <option key={s.id} value={s.id}>{s.name}{s.country ? ` · ${s.country}` : ""}</option>)}
          </select>
        </label>
        <label style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, display: "flex", flexDirection: "column", gap: 5 }}>First day
          <input type="date" data-testid="admin-holiday-first" value={form.firstDay} onChange={(e) => setForm({ ...form, firstDay: e.target.value })} style={inp} />
        </label>
        <label style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, display: "flex", flexDirection: "column", gap: 5 }}>Last day
          <input type="date" data-testid="admin-holiday-last" value={form.lastDay} min={form.firstDay || undefined} onChange={(e) => setForm({ ...form, lastDay: e.target.value })} style={inp} />
        </label>
        <label style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, display: "flex", flexDirection: "column", gap: 5, flex: 1, minWidth: 160 }}>Note
          <input value={form.note} maxLength={200} placeholder="e.g. Chinese New Year" onChange={(e) => setForm({ ...form, note: e.target.value })} style={{ ...inp, width: "100%" }} />
        </label>
        <button type="button" data-testid="admin-holiday-add" disabled={!form.supplierId || !form.firstDay || !form.lastDay || busy === "add"} onClick={add} style={{ ...btn("gold", !form.supplierId || !form.firstDay || !form.lastDay || busy === "add"), height: 34 }}>{busy === "add" ? "Adding…" : "Add holiday"}</button>
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: 12 }}>{error}</div>}
      <div style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Supplier</th><th style={th}>Status</th><th style={th}>Days</th><th style={th}>Back on</th><th style={th}>Orders waiting</th><th style={th}>Note</th><th style={th} /></tr></thead>
          <tbody>
            {!data && <tr><td style={{ ...td, color: C.muted, textAlign: "center" }} colSpan={7}>Loading…</td></tr>}
            {data && rows.length === 0 && <tr><td style={{ ...td, color: C.muted, textAlign: "center", padding: 24 }} colSpan={7}>{scope === "current" ? "No supplier has a current or upcoming holiday." : "No holidays ended in the last 120 days."}</td></tr>}
            {rows.map((h) => {
              const [word, bg, ink] = STATUS[h.status];
              const editing = edit && edit.id === h.id;
              return (
                <tr key={h.id} data-testid={`admin-holiday-${h.id}`}>
                  <td style={td}><button type="button" onClick={() => onOpenSupplier && onOpenSupplier(h.supplierId)} style={{ ...body, border: "none", background: "none", padding: 0, fontSize: 13, fontWeight: 800, color: C.navy, cursor: "pointer", textAlign: "left" }}>{h.supplierName}</button><div style={{ ...body, fontSize: 11.5, color: C.muted }}>{h.supplierCountry}{h.byLeap ? " · set by Leap" : ""}</div></td>
                  <td style={td}><span style={{ ...body, fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 999, background: bg, color: ink, whiteSpace: "nowrap" }}>{word}</span></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>
                    {editing ? (
                      <span style={{ display: "flex", gap: 6 }}>
                        <input type="date" value={edit.firstDay} onChange={(e) => setEdit({ ...edit, firstDay: e.target.value })} style={inp} />
                        <input type="date" value={edit.lastDay} min={edit.firstDay} onChange={(e) => setEdit({ ...edit, lastDay: e.target.value })} style={inp} />
                      </span>
                    ) : <>{day(h.firstDay)} – {day(h.lastDay)} <span style={{ color: C.muted }}>· {h.days} {h.days === 1 ? "day" : "days"}</span></>}
                  </td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{day(h.reopensOn)}{h.status === "upcoming" && <div style={{ ...body, fontSize: 11.5, color: C.muted }}>starts in {h.startsIn} {h.startsIn === 1 ? "day" : "days"}{h.remindedAt ? " · reminded" : ""}</div>}</td>
                  <td style={{ ...td, fontWeight: 800, color: h.waitingOrders > 0 ? C.redInk : C.muted }}>{h.status === "ended" ? "" : h.waitingOrders || 0}</td>
                  <td style={td}>{editing ? <input value={edit.note} maxLength={200} onChange={(e) => setEdit({ ...edit, note: e.target.value })} style={{ ...inp, width: "100%" }} /> : h.note}</td>
                  <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                    {h.status !== "ended" && !editing && asking !== h.id && <span style={{ display: "inline-flex", gap: 6 }}>
                      <button type="button" data-testid={`admin-holiday-edit-${h.id}`} disabled={busy === h.id} onClick={() => setEdit({ id: h.id, firstDay: h.firstDay, lastDay: h.lastDay, note: h.note || "" })} style={btn("plain", busy === h.id)}>Change</button>
                      <button type="button" data-testid={`admin-holiday-delete-${h.id}`} disabled={busy === h.id} onClick={() => setAsking(h.id)} style={btn("red", busy === h.id)}>Delete</button>
                    </span>}
                    {editing && <span style={{ display: "inline-flex", gap: 6 }}><button type="button" onClick={save} disabled={busy === h.id} style={btn("gold", busy === h.id)}>Save</button><button type="button" onClick={() => setEdit(null)} style={btn("plain", false)}>Cancel</button></span>}
                    {asking === h.id && <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><span style={{ ...body, fontSize: 12, fontWeight: 700 }}>Delete this holiday?</span><button type="button" data-testid={`admin-holiday-confirm-${h.id}`} onClick={() => remove(h)} style={btn("red", false)}>Delete</button><button type="button" onClick={() => setAsking(null)} style={btn("plain", false)}>Keep</button></span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ ...body, fontSize: 12, color: C.muted }}>Deleting or shortening a holiday does not move answer times already set: orders that arrived during it keep the time they were given.</div>
    </div>
  );
}
