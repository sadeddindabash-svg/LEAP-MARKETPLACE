import React, { useEffect, useMemo, useRef, useState } from "react";      // patch-admin-supply-offers: + useRef
import { C, body, disp, mono } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-supplier-gaps (migration 175): Suppliers > Coverage gaps. Every car model (Vehicle data) with its live parts per core category, how
// many suppliers sell them and the demand (garages, searches 30 days, quote requests 90 days); Leap's "hiring" mark per model (priority,
// categories, a note suppliers read), shown to the suppliers whose Main brands include it; and the suppliers' "I can supply this" leads.
async function api(method, path, payload) {
  const r = await fetch(`${API_BASE_URL}/supplier-gaps${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const navyGrad = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`;
const panel = { background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", overflow: "hidden", minWidth: 0 };
const head = (label, title, right) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", background: navyGrad, color: "#fff", flexWrap: "wrap" }}>
    <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{label}</span>
    <span style={{ ...disp, fontSize: 13.5, fontWeight: 800 }}>{title}</span>
    {right && <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: C.onNavyMuted }}>{right}</span>}
  </div>
);
const KIND = { none: ["No supplier", C.redInk, C.redBg], few: ["Few parts", C.amberInk, C.amberBg], cat: ["Missing categories", C.torqueInk, C.torqueBg], ok: ["Covered", C.gaugeInk, C.gaugeBg] };
const PRIORITY = { urgent: "Urgent", high: "High", normal: "Normal" };
const when = (at) => (at ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "8px 10px", background: "#F7F8FA", whiteSpace: "nowrap", position: "sticky", top: 0 };
const td = { ...body, fontSize: 13, padding: "7px 10px", borderTop: `1px solid ${C.line}`, verticalAlign: "middle" };

// patch-admin-supply-offers: how long an offer has waited
const leadAge = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };

// patch-admin-remove-leads: the "I can supply this" Leads box is removed (suppliers no longer send offers: patch-remove-supply-offer)
const SHOW_LEADS = false;

export default function CoverageGaps({ onClose, onOpenSupplier, onSessionExpired, focusLeads = false, onLeadsChanged }) {
  const [leadView, setLeadView] = useState("open");      // patch-admin-supply-offers: open | all
  const leadsRef = useRef(null);
  const [data, setData] = useState(null);
  const [leads, setLeads] = useState(null);
  const [error, setError] = useState(null);
  const [brand, setBrand] = useState("");
  const [only, setOnly] = useState("gaps");      // gaps | hiring | all
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(null);      // the model being edited
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const load = () => { api("GET", "/coverage").then(setData).catch(fail); if (SHOW_LEADS) api("GET", "/leads").then(setLeads).catch(fail); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    if (!data) return [];
    const ql = q.trim().toLowerCase();
    return data.models.filter((m) => (!brand || m.brand.id === brand) && (only === "all" || (only === "hiring" ? m.hiring : m.kind !== "ok" || m.hiring))
      && (!ql || `${m.brand.name} ${m.name}`.toLowerCase().includes(ql)));
  }, [data, brand, only, q]);
  const pick = (m) => { setSel(m); setForm({ hiring: Boolean(m.hiring), priority: m.hiring ? m.hiring.priority : "high", categories: m.hiring ? m.hiring.categories : [], note: m.hiring && m.hiring.note ? m.hiring.note : "",
    bonusEnabled: Boolean(m.hiring && m.hiring.bonusEnabled), bonusDays: m.hiring && m.hiring.bonusDays ? m.hiring.bonusDays : 90 }); };      // patch-supplier-gaps-2: + the first supplier bonus
  const save = async () => {
    setSaving(true); setError(null);
    try { await api("PUT", `/hiring/${encodeURIComponent(sel.id)}`, { ...form, bonusDays: Number(form.bonusDays) }); setSel(null); load(); } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const handled = async (id) => { try { await api("POST", `/leads/${id}/handled`, {}); load(); if (onLeadsChanged) onLeadsChanged(); } catch (e) { fail(e); } };
  // patch-admin-supply-offers: opened from "Offers to supply": scroll to the Leads once they are loaded
  useEffect(() => { if (focusLeads && leads && leadsRef.current) leadsRef.current.scrollIntoView({ behavior: "smooth", block: "start" }); }, [focusLeads, Boolean(leads)]); // eslint-disable-line react-hooks/exhaustive-deps
  const heat = (n) => <span style={{ ...mono, display: "inline-block", minWidth: 30, textAlign: "center", borderRadius: 6, padding: "1px 6px", fontSize: 12, fontWeight: 700, background: n === 0 ? C.redBg : n < 5 ? C.amberBg : C.gaugeBg, color: n === 0 ? C.redInk : n < 5 ? C.amberInk : C.gaugeInk }}>{n}</span>;
  const openLeads = leads ? leads.filter((l) => !l.handledAt) : [];
  const counts = data ? { none: data.models.filter((m) => m.kind === "none").length, few: data.models.filter((m) => m.kind === "few").length, cat: data.models.filter((m) => m.kind === "cat").length, hiring: data.models.filter((m) => m.hiring).length } : null;

  return (
    <div data-testid="coverage-gaps" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={onClose} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>‹ Back to suppliers</button>
        <span style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>Coverage gaps · Leap is hiring</span>
        {counts && <span style={{ ...body, fontSize: 12.5, color: C.muted }}>{counts.none} models with no supplier · {counts.few} with few parts · {counts.cat} missing categories · {counts.hiring} hiring</span>}
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, padding: "9px 14px", borderRadius: 10 }}>{error}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 360px)", gap: 16, alignItems: "start" }} className="leap-gaps-cols">
        <style>{"@media (max-width: 1100px) { .leap-gaps-cols { grid-template-columns: minmax(0, 1fr) !important; } }"}</style>
        <div style={panel}>
          {head("Catalogue", "Live parts per model", data ? `core categories: the ${data.categories.length} biggest · few = under ${data.fewParts} parts` : null)}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", padding: "12px 16px", borderBottom: `1px solid ${C.line}` }}>
            {[["gaps", "Gaps and hiring"], ["hiring", "Hiring only"], ["all", "All models"]].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(id)} style={{ ...body, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${only === id ? C.navy : C.line}`, background: only === id ? C.navy : "#fff", color: only === id ? "#fff" : C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{label}</button>
            ))}
            <select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Brand" style={{ ...body, height: 30, borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5, padding: "0 8px" }}>
              <option value="">All brands</option>{(data ? data.brands : []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a model" aria-label="Search a model" style={{ ...body, marginLeft: "auto", height: 30, width: 200, borderRadius: 8, border: `1px solid ${C.line}`, padding: "0 10px", fontSize: 13 }} />
          </div>
          {!data ? <div style={{ ...body, padding: 28, textAlign: "center", color: C.muted }}>Loading…</div> : rows.length === 0 ? <div style={{ ...body, padding: 28, textAlign: "center", color: C.muted }}>No models here.</div> : (
            <div style={{ overflow: "auto", maxHeight: 640 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Model</th><th style={th}>State</th><th style={{ ...th, textAlign: "right" }}>Parts</th><th style={{ ...th, textAlign: "right" }}>Suppliers</th>
                  {data.categories.map((c) => <th key={c.id} style={th}>{c.nameEn}</th>)}
                  <th style={{ ...th, textAlign: "right" }} title="garages · searches 30 d · quotes 90 d">Demand</th><th style={th}>Hiring</th></tr></thead>
                <tbody>
                  {rows.slice(0, 400).map((m) => { const [k, fg, bg] = KIND[m.kind]; return (
                    <tr key={m.id} onClick={() => pick(m)} style={{ cursor: "pointer", background: sel && sel.id === m.id ? "#FFFBF0" : undefined }}>
                      <td style={td}><b>{m.brand.name} {m.name}</b><div style={{ fontSize: 11.5, color: C.muted }}>{m.years}</div></td>
                      <td style={td}><span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", color: fg, background: bg, whiteSpace: "nowrap" }}>{k}</span></td>
                      <td style={{ ...td, ...mono, textAlign: "right", fontWeight: 700 }}>{m.parts}</td>
                      <td style={{ ...td, ...mono, textAlign: "right" }}>{m.suppliers}</td>
                      {m.categories.map((c) => <td key={c.id} style={td}>{heat(c.n)}</td>)}
                      <td style={{ ...td, ...mono, textAlign: "right", whiteSpace: "nowrap" }} title={`${m.demand.garage} in garages · ${m.demand.searches} searches (${m.demand.emptySearches || 0} found nothing) · ${m.demand.quotes} quotes`}>{m.demand.garage} · {m.demand.searches} · {m.demand.quotes}</td>
                      <td style={td}>{m.hiring ? <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: C.signal, color: C.onSignal, whiteSpace: "nowrap" }}>★ {PRIORITY[m.hiring.priority]}{m.hiring.bonusEnabled ? " · ⭐" : ""}</span> : <span style={{ ...body, fontSize: 12, color: C.torque, fontWeight: 700 }}>Set…</span>}
                        {m.bonusWon && m.bonusWon.active && <div style={{ ...body, fontSize: 11, color: C.gaugeInk, fontWeight: 700, marginTop: 2, whiteSpace: "nowrap" }}>🏆 {m.bonusWon.supplierName}</div>}</td>
                    </tr>
                  ); })}
                </tbody>
              </table>
              {rows.length > 400 && <div style={{ ...body, fontSize: 12, color: C.muted, padding: "8px 16px" }}>The first 400 of {rows.length}: pick a brand or search to narrow it.</div>}
            </div>
          )}
          <div style={{ ...body, fontSize: 11.5, color: C.muted, padding: "8px 16px 12px" }}>Numbers in the category columns = live parts. Demand = buyers with the car in their garage · searches naming the model (30 days) · quote requests (90 days). Click a row to set “Leap is hiring”.</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div style={panel} data-testid="hiring-editor">
            {head("Hiring", sel ? `${sel.brand.name} ${sel.name}` : "Pick a model")}
            {!sel ? <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>Click a model in the table to mark it “Leap is hiring”. Suppliers whose main brands include it see it first, in gold, with your note.</div> : (
              <div style={{ ...body, padding: 16, display: "flex", flexDirection: "column", gap: 12, fontSize: 13 }}>
                <label style={{ display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
                  <input type="checkbox" checked={form.hiring} onChange={(e) => setForm({ ...form, hiring: e.target.checked })} style={{ width: 18, height: 18, accentColor: C.gauge }} />
                  <b>Leap is hiring</b> for this model
                </label>
                {form.hiring && (
                  <>
                    <label>Priority<br /><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} style={{ ...body, width: "100%", height: 34, borderRadius: 8, border: `1px solid ${C.line}`, marginTop: 4 }}>{Object.entries(PRIORITY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                    <div>Only these categories <span style={{ color: C.muted }}>(none ticked = all)</span>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                        {data.categories.map((c) => { const on = form.categories.includes(c.id); return (
                          <button key={c.id} type="button" aria-pressed={on} onClick={() => setForm({ ...form, categories: on ? form.categories.filter((x) => x !== c.id) : [...form.categories, c.id] })}
                            style={{ ...body, height: 28, padding: "0 10px", borderRadius: 999, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : "#fff", color: on ? "#fff" : C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{c.nameEn}</button>
                        ); })}
                      </div>
                    </div>
                    {/* patch-supplier-gaps-2: the first supplier bonus */}
                    <div style={{ borderTop: `1px dashed ${C.line}`, paddingTop: 10 }}>
                      <label style={{ display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
                        <input type="checkbox" checked={form.bonusEnabled} onChange={(e) => setForm({ ...form, bonusEnabled: e.target.checked })} style={{ width: 18, height: 18, accentColor: C.gauge }} />
                        <b>⭐ First supplier bonus</b>
                      </label>
                      {form.bonusEnabled && (
                        <label style={{ display: "block", marginTop: 8 }}>Featured for (days)<br /><input type="number" min={1} max={365} value={form.bonusDays} onChange={(e) => setForm({ ...form, bonusDays: e.target.value })} style={{ ...body, width: 110, height: 34, borderRadius: 8, border: `1px solid ${C.line}`, padding: "0 10px", marginTop: 4 }} /></label>
                      )}
                      <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4 }}>The first supplier whose part goes live for this model (when nobody else sells one) gets its parts for it shown first in searches and the car's lists. One winner per model.</div>
                      {sel.bonusWon && <div style={{ fontSize: 12.5, fontWeight: 700, color: C.gaugeInk, marginTop: 6 }}>🏆 Won by {sel.bonusWon.supplierName || sel.bonusWon.supplierId} · {sel.bonusWon.active ? "until" : "ended"} {new Date(sel.bonusWon.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</div>}
                    </div>
                    <label>Note shown to suppliers<br /><input value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Most-searched pickup: brake pads and shocks wanted." style={{ ...body, width: "100%", boxSizing: "border-box", height: 34, borderRadius: 8, border: `1px solid ${C.line}`, padding: "0 10px", marginTop: 4 }} /></label>
                  </>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" disabled={saving} onClick={save} style={{ ...body, height: 34, padding: "0 16px", borderRadius: 9, border: "none", background: C.navy, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>{saving ? "Saving…" : "Save"}</button>
                  <button type="button" onClick={() => setSel(null)} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Close</button>
                </div>
              </div>
            )}
          </div>

          {SHOW_LEADS && <div ref={leadsRef} style={{ ...panel, ...(focusLeads ? { boxShadow: `0 0 0 2px ${C.signal}, 0 4px 12px rgba(11,49,70,0.08)` } : {}) }} data-testid="supply-leads">
            {head("Leads", "“I can supply this”", leads ? `${openLeads.length} open` : null)}
            {leads && leads.length > 0 && (      /* patch-admin-supply-offers: Open (default) / All */
              <div style={{ display: "flex", gap: 6, padding: "10px 14px", borderBottom: `1px solid ${C.line}` }}>
                {[["open", `Open (${openLeads.length})`], ["all", `All (${leads.length})`]].map(([id, label]) => (
                  <button key={id} type="button" data-testid={`leads-${id}`} aria-pressed={leadView === id} onClick={() => setLeadView(id)} style={{ ...body, height: 28, padding: "0 11px", borderRadius: 999, border: `1px solid ${leadView === id ? C.navy : C.line}`, background: leadView === id ? C.navy : "#fff", color: leadView === id ? "#fff" : C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{label}</button>
                ))}
              </div>
            )}
            {!leads ? <div style={{ ...body, padding: 16, color: C.muted }}>Loading…</div> : leads.length === 0 ? <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>No supplier has offered yet.</div> : leadView === "open" && openLeads.length === 0 ? <div style={{ ...body, padding: 16, fontSize: 13, color: C.muted }}>No open offers. <button type="button" onClick={() => setLeadView("all")} style={{ ...body, border: "none", background: "none", padding: 0, color: C.torque, fontWeight: 700, cursor: "pointer", fontSize: 13 }}>See all</button></div> : (
              <div>
                {(leadView === "open" ? openLeads : leads).slice(0, 40).map((l) => (
                  <div key={l.id} style={{ ...body, display: "flex", gap: 10, padding: "10px 14px", borderTop: `1px solid ${C.line}`, fontSize: 12.5, opacity: l.handledAt ? 0.7 : 1 }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", marginTop: 6, flexShrink: 0, background: l.handledAt ? "#C9CED6" : C.signal }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b>{l.supplierName}</b> · {l.model}{!l.handledAt && <span data-testid="lead-age" title={`Sent ${when(l.createdAt)}`} style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 6, padding: "1px 6px" }}>{leadAge(l.createdAt)}</span>}
                      <div style={{ color: C.muted }}>{l.message ? `“${l.message}”` : "no message"} · {when(l.updatedAt)}{l.listedParts ? ` · ${l.listedParts} part${l.listedParts === 1 ? "" : "s"} listed since` : ""}</div>
                      {l.handledAt ? <div style={{ color: C.gaugeInk, fontWeight: 700, marginTop: 2 }}>handled {when(l.handledAt)}{l.handledBy ? ` · ${l.handledBy}` : ""}</div> : (
                        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                          <button type="button" onClick={() => onOpenSupplier && onOpenSupplier(l.supplierId)} style={{ ...body, height: 28, padding: "0 10px", borderRadius: 7, border: "none", background: C.navy, color: "#fff", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>Open supplier</button>
                          <button type="button" onClick={() => handled(l.id)} style={{ ...body, height: 28, padding: "0 10px", borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>Mark handled</button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>}
        </div>
      </div>
    </div>
  );
}
