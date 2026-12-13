import React, { useEffect, useState } from "react";
import { C, disp, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-investors (migration 198): Admin > Suppliers > a supplier > "Investors". OFF for every supplier, as installed: while off, the supplier
// portal shows nothing about investors and investors cannot sign in. On: the terms (shares, share value, shares each, investors' part of the
// net profit, the term); the investors (change shares with the written agreement, stop or give back access); the reports the supplier sends
// (publish or send back with a note; a half-year close can then be marked paid); the change log. No money moves here.

async function call(method, path, payload) {
  const res = await fetch(`${API_BASE_URL}/investors/admin${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
const fmt = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const KIND = { monthly: "Monthly report", stock: "Stock count", purchases: "Purchases", half_year: "Half-year close" };
const field = { ...body, height: 36, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 10px", background: "#fff", fontSize: 13.5 };
const hint = { ...body, fontSize: 12.5, color: C.muted };
const btn = (primary) => ({ ...body, minHeight: 34, borderRadius: 9, padding: "0 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: primary ? "none" : `1.5px solid ${C.line}`, background: primary ? C.signal : "#fff", color: primary ? C.onSignal : C.ink });
const pill = (bg, fg) => ({ ...body, display: "inline-block", fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color: fg, whiteSpace: "nowrap" });
const STATUS = { invited: ["Invited", C.amberBg, C.amberInk || "#8A5A12"], active: ["Signed in", C.gaugeBg, C.gaugeInk], stopped: ["Stopped", "#EEEFF1", C.muted], paused: ["Paused", "#E8F0FB", "#1D4E89"],      // patch-investor-manage
  submitted: ["To approve", C.amberBg, C.amberInk || "#8A5A12"], published: ["Published", C.gaugeBg, C.gaugeInk], rejected: ["Sent back", C.redBg, C.red] };

export function PublicationBody({ p }) {
  const d = p.data || {};
  const row = (a, v, bold) => <div key={a} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "3px 0", borderBottom: `1px dashed ${C.line}`, ...body, fontSize: 13, fontWeight: bold ? 800 : 500 }}><span>{a}</span><span>{v}</span></div>;
  // patch-investor-sales-profit: sales counted by LEAP from orders; estimated profit = sales × the %; actual = estimated − costs (old reports keep their own lines)
  if (p.kind === "monthly" && d.estimated != null) return <div>{[["Sales (from LEAP orders)", d.sales], [`Estimated profit (${d.profitPct}% of sales)`, d.estimated, 1], ["Rent", -d.rent], ["Salaries (total)", -d.salaries], ["Operations", -d.operations], ["Equipment wear", -d.equipment], ["Other costs", -d.other], ["Actual profit", d.net, 1], [`Investors' part ${d.investorProfitPct}%`, d.investorsPart], ["Per share", d.perShare]].map(([a, v, b]) => row(a, fmt(v), b))}
    {d.salesDetail && <div style={{ ...hint, marginTop: 6 }}>{d.salesDetail.orders} orders delivered: {fmt(d.salesDetail.delivered)} − returns {fmt(d.salesDetail.returns)} ({d.salesDetail.returnsCount}){d.salesDetail.otherCurrencyOrders ? ` · ${d.salesDetail.otherCurrencyOrders} in another currency not counted` : ""}</div>}{d.note && <div style={{ ...hint, marginTop: 6 }}>{d.note}</div>}</div>;
  if (p.kind === "half_year" && d.estimated != null) return <div>{[["Sales", d.sales], ["Estimated profit", d.estimated], ["Warehouse costs", -d.costs], ["Actual profit", d.net, 1], ["Investors' part", d.investorsPart, 1], ["Per share", d.perShare]].map(([a, v, b]) => row(a, fmt(v), b))}
    <div style={{ ...hint, marginTop: 6 }}>From {(d.months || []).length} published month(s): {(d.months || []).map((m) => m.periodLabel).join(", ")}</div>{d.note && <div style={{ ...hint, marginTop: 6 }}>{d.note}</div>}</div>;
  if (p.kind === "monthly") return <div>{[["Sales", d.sales], ["Cost of parts sold", -d.cogs], ["Gross profit", d.gross, 1], ["Rent", -d.rent], ["Salaries (total)", -d.salaries], ["Operations", -d.operations], ["Equipment wear", -d.equipment], ["Other costs", -d.other], ["Net result", d.net, 1]].map(([a, v, b]) => row(a, fmt(v), b))}{d.note && <div style={{ ...hint, marginTop: 6 }}>{d.note}</div>}</div>;
  if (p.kind === "half_year") return <div>{[["Cost of parts sold", d.cogs], ["Gross profit", d.gross], ["Warehouse costs", -d.costs], ["Net profit", d.net, 1], ["Investors' part", d.investorsPart, 1], ["Per share", d.perShare]].map(([a, v, b]) => row(a, fmt(v), b))}{d.note && <div style={{ ...hint, marginTop: 6 }}>{d.note}</div>}</div>;
  const rows = d.rows || [];
  const cols = p.kind === "stock" ? [["part", "Part"], ["available", "Available"], ["reserved", "Reserved"], ["sold", "Sold"], ["returned", "Returned"], ["damaged", "Damaged"], ["value", "Value"], ["ageDays", "Age (days)"]]
    : [["date", "Date"], ["part", "Part"], ["qty", "Qty"], ["invoice", "Invoice"], ["freight", "Freight and clearing"], ["landedEach", "Landed each"]];
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 520 }}>
        <thead><tr>{cols.map(([k, l]) => <th key={k} style={{ ...body, fontSize: 11.5, color: C.muted, textAlign: "left", padding: "4px 6px", borderBottom: `1px solid ${C.line}` }}>{l}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 50).map((r, i) => <tr key={i}>{cols.map(([k]) => <td key={k} style={{ ...body, fontSize: 12.5, padding: "4px 6px", borderBottom: `1px solid ${C.line}` }}>{typeof r[k] === "number" ? fmt(r[k]) : r[k]}</td>)}</tr>)}</tbody>
      </table>
      {rows.length > 50 && <div style={hint}>… and {rows.length - 50} more lines</div>}
      <div style={{ ...body, fontSize: 13, fontWeight: 800, marginTop: 6 }}>Total {fmt(d.total)}</div>
    </div>
  );
}

function Manage({ supplierId, view, setView, onClose, onSessionExpired }) {
  const [f, setF] = useState(() => ({ ...view.program }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [notes, setNotes] = useState({});
  const [paid, setPaid] = useState({});
  const [shares, setShares] = useState({});
  const run = async (fn) => {
    setBusy(true); setError(null);
    try { const v = await fn(); setView(v); return v; } catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); } finally { setBusy(false); }
    return null;
  };
  const saveProgram = (patch = {}) => run(async () => { const v = await call("PUT", `/${supplierId}`, { ...f, ...patch }); setF({ ...v.program }); return v; });
  const changed = JSON.stringify({ ...f, updatedAt: null }) !== JSON.stringify({ ...view.program, updatedAt: null });
  const set = (k, v) => setF({ ...f, [k]: v });
  const p = view.program;
  const waiting = view.publications.filter((x) => x.status === "submitted");
  const row = (label, children) => <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 10px", padding: "10px 0", borderTop: `1px dashed ${C.line}` }}><span style={{ ...body, fontWeight: 700, fontSize: 13.5, minWidth: 210 }}>{label}</span>{children}</div>;

  return (
    <div role="dialog" aria-modal="true" aria-label="Investors" style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.45)", zIndex: 60, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: "40px 16px" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: C.page || "#F4F6F8", borderRadius: 16, width: "min(1000px, 100%)", padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <div><div style={{ ...disp, fontSize: 19, fontWeight: 800 }}>Investors · {view.supplierName}</div><div style={hint}>Investors see the warehouse's published numbers in the supplier portal, read only. No money moves here.</div></div>
          <button type="button" onClick={onClose} style={btn(false)}>Close</button>
        </div>
        {error && <div role="alert" style={{ ...body, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, fontSize: 13, marginBottom: 10 }}>{error}</div>}

        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ ...disp, fontSize: 16, fontWeight: 800 }}>Terms</div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, ...body, fontWeight: 800, cursor: "pointer" }}>
              <input type="checkbox" data-testid="investors-switch" checked={f.enabled} onChange={(e) => set("enabled", e.target.checked)} style={{ width: 18, height: 18 }} />{f.enabled ? "On" : "Off"}
            </label>
          </div>
          {!f.enabled && <div style={{ ...hint, marginTop: 6 }}>Off: the supplier portal shows nothing about investors, and investors cannot sign in. Their accounts and the published reports are kept.</div>}
          {row("Project", <input aria-label="Project" value={f.projectName} onChange={(e) => set("projectName", e.target.value)} style={{ ...field, width: 340 }} placeholder="Leap warehouse in Saudi Arabia, 2027" />)}
          {row("Project (Arabic)", <><input aria-label="Project (Arabic)" dir="rtl" value={f.projectNameAr || ""} onChange={(e) => set("projectNameAr", e.target.value)} style={{ ...field, width: 340 }} placeholder="مستودع ليب في السعودية 2027" /><span style={hint}>shown to investors in Arabic (patch-investor-arabic)</span></>)}
          {row("Shares", <><input aria-label="Shares" type="number" value={f.totalShares} onChange={(e) => set("totalShares", e.target.value)} style={{ ...field, width: 90 }} /> <span style={hint}>shares of</span> <input aria-label="Share value" type="number" value={f.shareValue} onChange={(e) => set("shareValue", e.target.value)} style={{ ...field, width: 100 }} /> <input aria-label="Currency" value={f.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())} style={{ ...field, width: 64 }} /> <span style={hint}>= target {fmt(Number(f.totalShares) * Number(f.shareValue))} {f.currency}</span></>)}
          {row("Each investor", <><span style={hint}>from</span><input aria-label="Least shares" type="number" value={f.minShares} onChange={(e) => set("minShares", e.target.value)} style={{ ...field, width: 70 }} /><span style={hint}>to</span><input aria-label="Most shares" type="number" value={f.maxShares} onChange={(e) => set("maxShares", e.target.value)} style={{ ...field, width: 70 }} /><span style={hint}>shares</span></>)}
          {row("Profit on sales", <><input aria-label="Profit on sales" type="number" min="1" max="90" value={f.profitOnSalesPct ?? 30} onChange={(e) => set("profitOnSalesPct", e.target.value)} style={{ ...field, width: 80 }} /> % <span style={hint}>estimated profit = sales × this; actual profit = estimated − the warehouse's costs (no product costs)</span></>)}{/* patch-investor-sales-profit */}
          {row("Investors' part of the net profit", <><input aria-label="Investors' part" type="number" value={f.investorProfitPct} onChange={(e) => set("investorProfitPct", e.target.value)} style={{ ...field, width: 80 }} /> % <span style={hint}>one share = {fmt(Number(f.investorProfitPct) / Number(f.totalShares || 1))}% of the net profit</span></>)}
          {row("Term", <><input aria-label="Starts" type="date" value={f.startsOn || ""} onChange={(e) => set("startsOn", e.target.value)} style={field} /><span style={hint}>to</span><input aria-label="Ends" type="date" value={f.endsOn || ""} onChange={(e) => set("endsOn", e.target.value)} style={field} /><span style={hint}>a distribution every six months</span></>)}
          <div style={{ ...body, background: C.amberBg, color: C.amberInk || "#8A5A12", borderRadius: 10, padding: "8px 12px", fontSize: 12.5, margin: "8px 0" }}>Before real money: the plan says a Saudi lawyer and accountant must review the structure (mudaraba, the sale to LEAP, licensing).</div>
          <button type="button" data-testid="investors-save" disabled={!changed || busy} onClick={() => saveProgram()} style={{ ...btn(true), opacity: !changed || busy ? 0.5 : 1 }}>{busy ? "Saving…" : "Save"}</button>
        </div>

        {(p.enabled || view.investors.length > 0) && (
          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
            <div style={{ ...disp, fontSize: 16, fontWeight: 800 }}>Investors <span style={{ ...hint, fontWeight: 600 }}>· {view.sharesTaken} of {p.totalShares} shares taken</span></div>
            <div style={{ ...hint, marginBottom: 6 }}>The supplier invites them. Change shares only with the written agreement: every change is logged.</div>
            {view.investors.length === 0 ? <div style={hint}>No investors yet.</div> : (
              <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 640 }}>
                <thead><tr>{["Investor", "Email", "Shares", "Capital", "Status", ""].map((h) => <th key={h} style={{ ...body, fontSize: 11.5, color: C.muted, textAlign: "left", padding: "6px", borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
                <tbody>{view.investors.map((x) => { const [l, bg, fg] = STATUS[x.status] || [x.status, "#eee", C.ink]; return (
                  <tr key={x.id}>
                    <td style={{ ...body, fontSize: 13, fontWeight: 700, padding: 6, borderBottom: `1px solid ${C.line}` }}>{x.name}</td>
                    <td style={{ ...body, fontSize: 12.5, padding: 6, borderBottom: `1px solid ${C.line}` }}>{x.email}</td>
                    <td style={{ padding: 6, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" }}><input aria-label={`${x.name} shares`} type="number" value={shares[x.id] ?? x.shares} onChange={(e) => setShares({ ...shares, [x.id]: e.target.value })} style={{ ...field, width: 70, height: 32 }} />{String(shares[x.id] ?? x.shares) !== String(x.shares) && <button type="button" style={{ ...btn(true), marginLeft: 6 }} onClick={() => run(() => call("POST", `/${supplierId}/investors/${x.id}`, { action: "shares", shares: Number(shares[x.id]) }))}>Save</button>}</td>
                    <td style={{ ...body, fontSize: 12.5, padding: 6, borderBottom: `1px solid ${C.line}` }}>{fmt(x.shares * p.shareValue)} {p.currency}</td>
                    <td style={{ padding: 6, borderBottom: `1px solid ${C.line}` }}><span style={pill(bg, fg)}>{l}</span>
                      {x.sharesRequest && <div data-testid={`shares-request-${x.id}`} style={{ marginTop: 6, background: C.amberBg, borderRadius: 8, padding: "6px 8px", ...body, fontSize: 12 }}>
                        <b>Supplier asks: {x.shares} → {x.sharesRequest.shares} shares</b>{x.sharesRequest.reason && <div>{x.sharesRequest.reason}</div>}
                        <div style={{ display: "flex", gap: 6, marginTop: 6 }}><button type="button" data-testid={`approve-shares-${x.id}`} style={btn(true)} onClick={() => run(() => call("POST", `/${supplierId}/investors/${x.id}`, { action: "approve_shares" }))}>Approve</button>
                          <button type="button" style={btn(false)} onClick={() => { const note = window.prompt("Why not? (the supplier reads this)") || ""; run(() => call("POST", `/${supplierId}/investors/${x.id}`, { action: "reject_shares", note })); }}>Not approved</button></div></div>}</td>
                    <td style={{ padding: 6, borderBottom: `1px solid ${C.line}`, textAlign: "right" }}>
                      {x.status === "paused" && <button type="button" style={{ ...btn(false), marginRight: 6 }} onClick={() => run(() => call("POST", `/${supplierId}/investors/${x.id}`, { action: "resume" }))}>Resume</button>}
                      {["invited", "active", "paused"].includes(x.status) && <button type="button" style={btn(false)} onClick={() => run(() => call("POST", `/${supplierId}/investors/${x.id}`, { action: "stop" }))}>Stop access</button>}
                      {x.status === "stopped" && x.acceptedAt && <button type="button" style={btn(false)} onClick={() => run(() => call("POST", `/${supplierId}/investors/${x.id}`, { action: "restore" }))}>Give access again</button>}
                    </td>
                  </tr>); })}</tbody>
              </table></div>
            )}
          </div>
        )}

        {view.publications.length > 0 && (
          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
            <div style={{ ...disp, fontSize: 16, fontWeight: 800 }}>Reports {waiting.length > 0 && <span style={pill(C.amberBg, C.amberInk || "#8A5A12")}>{waiting.length} to approve</span>}</div>
            <div style={{ ...hint, marginBottom: 6 }}>Investors see a report only once you publish it. Send it back with a note to have the supplier fix it.</div>
            {view.publications.map((x) => { const [l, bg, fg] = STATUS[x.status] || [x.status, "#eee", C.ink]; return (
              <div key={x.id} data-testid="investor-publication" style={{ borderTop: `1px solid ${C.line}`, padding: "10px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <button type="button" onClick={() => setOpen(open === x.id ? null : x.id)} style={{ ...body, background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}>
                    <b style={{ fontSize: 13.5 }}>{KIND[x.kind]} · {x.periodLabel}</b> <span style={hint}>{open === x.id ? "▲" : "▼"}</span>
                  </button>
                  <span style={{ display: "flex", gap: 6, alignItems: "center" }}><span style={pill(bg, fg)}>{l}</span>{x.kind === "half_year" && x.paidOn && <span style={pill(C.gaugeBg, C.gaugeInk)}>Paid {x.paidOn}</span>}</span>
                </div>
                {(open === x.id || x.status === "submitted") && <div style={{ marginTop: 8 }}><PublicationBody p={x} /></div>}
                {x.adminNote && <div style={{ ...hint, marginTop: 4 }}>Note: {x.adminNote}</div>}
                {x.status === "submitted" && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
                    <button type="button" data-testid="publish" disabled={busy} style={btn(true)} onClick={() => run(() => call("POST", `/${supplierId}/publications/${x.id}`, { decision: "publish" }))}>Publish to investors</button>
                    <input aria-label="Note for the supplier" value={notes[x.id] || ""} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} placeholder="What to fix (to send it back)" style={{ ...field, flex: "1 1 220px" }} />
                    <button type="button" disabled={busy || !(notes[x.id] || "").trim()} style={{ ...btn(false), opacity: (notes[x.id] || "").trim() ? 1 : 0.5 }} onClick={() => run(() => call("POST", `/${supplierId}/publications/${x.id}`, { decision: "reject", note: notes[x.id] }))}>Send back</button>
                  </div>
                )}
                {x.kind === "half_year" && x.status === "published" && !x.paidOn && (
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
                    <span style={hint}>Distribution paid on</span><input aria-label="Paid on" type="date" value={paid[x.id] || ""} onChange={(e) => setPaid({ ...paid, [x.id]: e.target.value })} style={field} />
                    <button type="button" disabled={busy || !paid[x.id]} style={{ ...btn(true), opacity: paid[x.id] ? 1 : 0.5 }} onClick={() => run(() => call("POST", `/${supplierId}/publications/${x.id}`, { decision: "paid", paidOn: paid[x.id] }))}>Mark paid</button>
                  </div>
                )}
              </div>); })}
          </div>
        )}

        {view.events.length > 0 && (
          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px" }}>
            <div style={{ ...disp, fontSize: 16, fontWeight: 800, marginBottom: 6 }}>Change log</div>
            {view.events.map((e, i) => <div key={i} style={{ display: "flex", gap: 10, ...body, fontSize: 12.5, padding: "4px 0", borderBottom: `1px dashed ${C.line}` }}><span style={{ color: C.muted, whiteSpace: "nowrap" }}>{new Date(e.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span><span>{e.detail}</span>{e.by && <span style={{ color: C.muted, marginLeft: "auto", whiteSpace: "nowrap" }}>{e.by}</span>}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SupplierInvestorsCard({ supplierId, onSessionExpired }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    call("GET", `/${supplierId}`).then(setView).catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); });
  }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = view && view.program;
  const waiting = view ? view.publications.filter((x) => x.status === "submitted").length + view.investors.filter((x) => x.sharesRequest).length : 0;      // patch-investor-manage: share changes to approve count too
  return (
    <div data-testid="supplier-investors-card" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div><div style={{ ...body, fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: C.muted, textTransform: "uppercase" }}>Warehouse</div><div style={{ ...disp, fontSize: 15.5, fontWeight: 800 }}>Investors</div></div>
        {view && <span data-testid="investors-state" style={pill(p.enabled ? C.gaugeBg : "#EEEFF1", p.enabled ? C.gaugeInk : C.muted)}>{p.enabled ? "On" : "Off"}</span>}
      </div>
      {error && <div style={{ ...hint, color: C.red, marginTop: 6 }}>{error}</div>}
      {view && <div style={{ ...hint, margin: "6px 0 10px" }}>{p.enabled ? `${view.investors.filter((x) => x.status !== "stopped").length} investors · ${view.sharesTaken} of ${p.totalShares} shares${waiting ? ` · ${waiting} to approve` : ""}` : "Off: nothing about investors in this supplier's portal."}</div>}
      {view && <button type="button" data-testid="manage-investors" onClick={() => setOpen(true)} style={btn(waiting > 0)}>{p.enabled ? "Manage" : "Set up"}</button>}
      {open && view && <Manage supplierId={supplierId} view={view} setView={setView} onClose={() => setOpen(false)} onSessionExpired={onSessionExpired} />}
    </div>
  );
}
