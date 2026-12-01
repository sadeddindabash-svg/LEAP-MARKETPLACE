import React, { useEffect, useMemo, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-supplier-devices (migration 177): Suppliers > Devices. Which device suppliers use the portal on (each browser session counts once):
// the share on a computer, a phone and a tablet, the suppliers who only use a phone or tablet, the "Send me the link" emails, and a button to send
// a supplier "use your PC" tips (a bell and an email in their language, once a week).
async function api(method, path) {
  const r = await fetch(`${API_BASE_URL}/supplier-devices${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}` } });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const navyGrad = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`;
const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "8px 10px", background: "#F7F8FA", whiteSpace: "nowrap" };
const td = { ...body, fontSize: 13, padding: "8px 10px", borderTop: `1px solid ${C.line}`, verticalAlign: "middle" };
const KIND = { phone: ["📱", "Phone", C.red], tablet: ["📟", "Tablet", C.amber], computer: ["💻", "Computer", C.gauge] };
const when = (at) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export default function SupplierDevices({ onClose, onOpenSupplier, onSessionExpired }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [group, setGroup] = useState("all");
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const load = () => api("GET", `/summary?days=${days}`).then((d) => { setData(d); setError(null); }).catch(fail);
  useEffect(() => { setData(null); load(); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (data ? data.suppliers.filter((s) => group === "all" || s.group === group) : []), [data, group]);
  const tips = async (s) => {
    setBusy(s.id); setNote(null);
    try { await api("POST", `/${encodeURIComponent(s.id)}/tips`); setNote({ ok: true, text: `Tips sent to ${s.name} (bell + email in their language).` }); load(); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setNote({ ok: false, text: e.message }); }
    finally { setBusy(null); }
  };
  const chip = (id, label, n) => (
    <button key={id} type="button" data-testid={`devices-${id}`} onClick={() => setGroup(id)} style={{ ...body, height: 30, padding: "0 12px", borderRadius: 999, border: `1px solid ${group === id ? C.ink : C.line}`, background: group === id ? C.ink : "#fff", color: group === id ? "#fff" : C.ink, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{label} {n}</button>
  );
  const kpi = (value, label, alert) => (
    <div style={{ border: `1px solid ${alert ? "#F2C4BF" : C.line}`, background: alert ? C.redBg : "#fff", borderRadius: 12, padding: 12, minWidth: 0 }}>
      <div style={{ ...disp, fontSize: 26, fontWeight: 800, color: alert ? C.redInk : C.navy }}>{value}</div>
      <div style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{label}</div>
    </div>
  );
  return (
    <div data-testid="supplier-devices" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button type="button" onClick={onClose} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>‹ Back to suppliers</button>
        <span style={{ ...disp, fontSize: 18, fontWeight: 800 }}>Devices · who uses what</span>
        <span style={{ ...body, fontSize: 12.5, color: C.muted }}>Each portal session counts once: phone, tablet or computer.</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" onClick={() => setDays(d)} style={{ ...body, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${days === d ? C.navy : C.line}`, background: days === d ? C.navy : "#fff", color: days === d ? "#fff" : C.ink, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{d} days</button>
          ))}
        </span>
      </div>
      {error && <div style={{ ...body, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: 12 }}>{error}</div>}
      <div style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", background: navyGrad, color: "#fff" }}>
          <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>Suppliers</span>
          <span style={{ ...disp, fontSize: 13.5, fontWeight: 800 }}>Devices · last {days} days</span>
        </div>
        {!data && !error && <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>Loading…</div>}
        {data && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, padding: 16 }}>
              {kpi(`${data.share.computer}%`, "of supplier sessions on a computer")}
              {kpi(`${data.share.phone}%`, "on a phone")}
              {kpi(`${data.share.tablet}%`, "on a tablet")}
              {kpi(data.counts.phone, "suppliers only on a phone or tablet", data.counts.phone > 0)}
              {kpi(data.linkSends, "“Send me the link” emails")}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", padding: "0 16px 12px" }}>
              {chip("all", "All", data.counts.all)}{chip("phone", "📱 Phone or tablet only", data.counts.phone)}{chip("mixed", "Mixed", data.counts.mixed)}{chip("computer", "💻 Computer only", data.counts.computer)}
            </div>
            {note && <div style={{ ...body, margin: "0 16px 12px", fontSize: 12.5, fontWeight: 700, borderRadius: 10, padding: "8px 12px", color: note.ok ? C.gaugeInk : C.redInk, background: note.ok ? C.gaugeBg : C.redBg }}>{note.text}</div>}
            <div style={{ overflowX: "auto", padding: "0 16px 16px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Supplier</th><th style={th}>Country</th><th style={{ ...th, textAlign: "right" }}>Sessions</th><th style={th}>Phone · tablet · computer</th><th style={{ ...th, textAlign: "right" }}>Products added</th><th style={th}>Last seen on</th><th style={th}></th></tr></thead>
                <tbody>
                  {rows.length === 0 && <tr><td colSpan={7} style={{ ...td, color: C.muted }}>{data.suppliers.length ? "No supplier in this group." : "No supplier sessions yet. They are counted from now on."}</td></tr>}
                  {rows.map((s) => {
                    const t = s.sessions.total || 1;
                    const last = KIND[s.lastKind];
                    return (
                      <tr key={s.id} data-testid="device-row">
                        <td style={td}><button type="button" onClick={() => onOpenSupplier && onOpenSupplier(s.id)} style={{ ...body, border: "none", background: "none", padding: 0, fontSize: 13, fontWeight: 800, color: C.navy, cursor: "pointer", textAlign: "left" }}>{s.name}</button></td>
                        <td style={td}>{s.country || ""}</td>
                        <td style={{ ...td, textAlign: "right" }}>{s.sessions.total}</td>
                        <td style={td}>
                          <div title={`Phone ${s.sessions.phone} · Tablet ${s.sessions.tablet} · Computer ${s.sessions.computer}`} style={{ display: "flex", width: 160, height: 12, borderRadius: 999, overflow: "hidden", background: "#EEF0F3" }}>
                            {["phone", "tablet", "computer"].map((k) => (s.sessions[k] ? <span key={k} style={{ width: `${(s.sessions[k] * 100) / t}%`, background: KIND[k][2] }} /> : null))}
                          </div>
                        </td>
                        <td style={{ ...td, textAlign: "right" }}>{s.productsAdded}</td>
                        <td style={td}>{last ? `${last[0]} ${last[1]}` : ""} <span style={{ color: C.muted, fontSize: 12 }}>{when(s.lastAt)}</span></td>
                        <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                          {s.group !== "computer" && (
                            s.tipsAt && Date.now() - new Date(s.tipsAt).getTime() < 7 * 86400000
                              ? <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.gaugeInk }}>✓ Tips sent {when(s.tipsAt)}</span>
                              : <button type="button" data-testid="device-tips" disabled={busy === s.id} onClick={() => tips(s)} style={{ ...body, height: 30, padding: "0 11px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.navy, fontSize: 12, fontWeight: 800, cursor: busy === s.id ? "default" : "pointer" }}>{busy === s.id ? "Sending…" : "Send “use your PC” tips"}</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 10 }}>Red = phone · amber = tablet · green = computer. The tips go to the supplier's bell and email in their language (once a week at most).</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
