import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError, uploadImage } from "./auth";

// patch-shippers (migration 206; confirmed with the person via mockup): Payouts > 🚚 Shippers.
//   Shippers: registered per country: an inspection hub (Leap pays it back what it entered for each parcel) or a local delivery company
//   (paid per delivered parcel by a weight price list, plus failed tries if a fee is set); each paid daily, weekly (Sat-Fri) or monthly.
//   Statements are made by themselves at the end of each period; before paying a line can be removed (it goes to the next statement) or a
//   parcel's weight corrected; one admin prepares, ANOTHER approves, then it is marked paid with the reference (and a receipt).
async function api(method, path, payload) {
  const r = await fetch(`${API_BASE_URL}/shippers${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const FLAG = { China: "🇨🇳", "Saudi Arabia": "🇸🇦", Jordan: "🇯🇴", UAE: "🇦🇪", Kuwait: "🇰🇼", Qatar: "🇶🇦", Bahrain: "🇧🇭", Oman: "🇴🇲", Egypt: "🇪🇬", Turkey: "🇹🇷" };
const SCH = { daily: "Daily", weekly: "Weekly (Sat–Fri)", monthly: "Monthly" };
const KIND = { parcel_cost: "Parcel shipping", delivery: "Delivered", failed_try: "Failed try" };
const STATUS = { open: ["To pay", C.amberBg, C.amberInk], prepared: ["Prepared", C.torqueBg, C.torqueInk], approved: ["Approved", C.torqueBg, C.torqueInk], paid: ["Paid", C.gaugeBg, C.gauge] };
const money = (n, c) => `${c} ${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (t) => (t ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const card = { background: "#fff", borderRadius: 14, border: `1px solid ${C.line}`, padding: 16, marginBottom: 12 };
const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "8px 10px", background: "#F7F8FA", whiteSpace: "nowrap" };
const td = { ...body, fontSize: 13, padding: "9px 10px", borderTop: `1px solid ${C.line}`, verticalAlign: "middle" };
const btn = (kind = "plain") => ({ ...body, height: 34, padding: "0 13px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: "pointer",
  border: `1px solid ${kind === "gold" ? C.signalDark : kind === "navy" ? C.navy : kind === "red" ? C.red : C.line}`, background: kind === "gold" ? C.signal : kind === "navy" ? C.navy : "#fff",
  color: kind === "gold" ? C.ink : kind === "navy" ? "#fff" : kind === "red" ? C.red : C.ink });
const chip = (on) => ({ ...body, height: 32, padding: "0 12px", borderRadius: 999, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: `1px solid ${on ? C.ink : C.line}`, background: on ? C.ink : "#fff", color: on ? "#fff" : C.ink });
const pill = (bg, fg) => ({ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color: fg, whiteSpace: "nowrap" });
const input = { ...body, height: 38, borderRadius: 9, border: `1px solid ${C.line}`, padding: "0 10px", fontSize: 14, width: "100%", boxSizing: "border-box", background: "#fff" };
const lab = { ...body, display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 800, color: C.muted };

const EMPTY = { kind: "local", name: "", country: "Saudi Arabia", schedule: "weekly", hubId: "", driverCompany: "", contactName: "", email: "", bankName: "", account: "", weightBands: [[2, 18], [5, 25], [10, 35]], extraPerKg: 3, failedTryFee: 0, payFrom: "" };
function priceFor(kg, bands, extra) {
  const b = bands.find(([w]) => kg <= Number(w));
  if (b) return Number(b[1]);
  const [lw, lp] = bands[bands.length - 1];
  return Number(lp) + Math.ceil(kg - Number(lw)) * Number(extra || 0);
}

function ShipperForm({ options, initial, onSaved, onCancel, fail }) {
  const [f, setF] = useState(initial || EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const cur = (options.countries.find((c) => c.name === f.country) || {}).currency || "";
  const editing = Boolean(initial && initial.id);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const payload = { ...f, weightBands: f.weightBands.map(([a, b]) => [Number(a), Number(b)]), extraPerKg: Number(f.extraPerKg) || 0, failedTryFee: Number(f.failedTryFee) || 0, payFrom: f.payFrom || undefined };
      if (editing && payload.account && payload.account.startsWith("····")) delete payload.account;      // unchanged: the server keeps the full one
      const s = editing ? await api("PATCH", `/${initial.id}`, payload) : await api("POST", "", payload);
      onSaved(s);
    } catch (e) { if (e instanceof SessionExpiredError) return fail(e); setErr(e.message); } finally { setBusy(false); }
  };
  const bands = f.weightBands;
  return (
    <div data-testid="shipper-form" style={card}>
      <div style={{ ...body, fontSize: 16, fontWeight: 900 }}>{editing ? `Edit ${initial.name}` : "Register a shipper"}</div>
      <div style={{ ...body, fontSize: 12.5, color: C.muted }}>One shipper per company and country. A company in two countries is registered twice (each has its own currency and prices).</div>
      {!editing && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginTop: 12 }}>
          {[["hub", "🏭 Inspection hub", "It pays the carriers itself. Leap pays it back what it entered for each parcel, once cleared or approved and shipped."], ["local", "🛵 Local delivery company", "Its drivers deliver with the courier page. Leap pays per parcel delivered, by weight."]].map(([k, t, d]) => (
            <button key={k} type="button" data-testid={`kind-${k}`} onClick={() => set("kind", k)} style={{ ...body, textAlign: "left", borderRadius: 12, padding: 12, cursor: "pointer", border: `2px solid ${f.kind === k ? C.navy : C.line}`, background: f.kind === k ? "#F6F8FB" : "#fff" }}>
              <b style={{ display: "block", fontSize: 14 }}>{t}</b><span style={{ fontSize: 12, color: C.muted }}>{d}</span>
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px 14px", marginTop: 12 }}>
        <label style={lab}>COUNTRY<select aria-label="Country" value={f.country} onChange={(e) => set("country", e.target.value)} style={input}>{options.countries.map((c) => <option key={c.name} value={c.name}>{FLAG[c.name] || ""} {c.name}</option>)}</select></label>
        <label style={lab}>PAID IN<input value={cur} disabled style={{ ...input, background: "#F7F8FA" }} /></label>
        <label style={lab}>NAME<input aria-label="Name" value={f.name} onChange={(e) => set("name", e.target.value)} style={input} /></label>
        {f.kind === "hub" ? (
          <label style={lab}>LINKED HUB<select aria-label="Linked hub" value={f.hubId || ""} onChange={(e) => set("hubId", e.target.value)} style={input}>
            <option value="">Choose…</option>{options.hubs.map((h) => <option key={h.id} value={h.id} disabled={h.taken && h.id !== (initial && initial.hubId)}>{h.name}{h.taken && h.id !== (initial && initial.hubId) ? " (has a shipper)" : ""}</option>)}</select></label>
        ) : (
          <label style={lab}>DRIVERS' COMPANY (COURIER PAGE)<input aria-label="Drivers' company" list="shipper-companies" value={f.driverCompany || ""} onChange={(e) => set("driverCompany", e.target.value)} style={input} placeholder="as in Hubs › Delivery drivers" />
            <datalist id="shipper-companies">{options.driverCompanies.map((c) => <option key={c.name} value={c.name}>{c.drivers} drivers</option>)}</datalist></label>
        )}
        <label style={lab}>CONTACT PERSON<input aria-label="Contact person" value={f.contactName || ""} onChange={(e) => set("contactName", e.target.value)} style={input} /></label>
        <label style={lab}>EMAIL FOR STATEMENTS<input aria-label="Email for statements" type="email" value={f.email || ""} onChange={(e) => set("email", e.target.value)} style={input} /></label>
        <label style={lab}>BANK / ALIPAY<input aria-label="Bank" value={f.bankName || ""} onChange={(e) => set("bankName", e.target.value)} style={input} /></label>
        <label style={lab}>ACCOUNT / IBAN<input aria-label="Account" value={f.account || ""} onChange={(e) => set("account", e.target.value)} style={input} placeholder={editing ? "leave as is to keep it" : ""} /></label>
        <label style={lab}>PAY FROM (OPTIONAL)<input aria-label="Pay from" type="date" value={f.payFrom || ""} onChange={(e) => set("payFrom", e.target.value)} style={input} /></label>
      </div>
      <div style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, margin: "12px 0 6px" }}>HOW OFTEN IT IS PAID</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{Object.entries(SCH).map(([k, l]) => <button key={k} type="button" data-testid={`sched-${k}`} onClick={() => set("schedule", k)} style={chip(f.schedule === k)}>{l}</button>)}</div>
      {f.kind === "local" && (
        <div style={{ background: "#FAFBFC", border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, marginTop: 12 }}>
          <b style={{ ...body, fontSize: 13.5 }}>Price list by weight ({cur})</b>
          <div style={{ ...body, fontSize: 12, color: C.muted }}>The parcel's weight from the products on the order; you can correct a line's weight before paying.</div>
          {bands.map(([w, p], i) => (
            <div key={i} style={{ ...body, display: "flex", gap: 8, alignItems: "center", marginTop: 6, fontSize: 13 }}>
              <span style={{ minWidth: 40 }}>{i ? bands[i - 1][0] : 0} –</span>
              <input aria-label={`Band ${i + 1} up to kg`} type="number" step="0.5" value={w} onChange={(e) => set("weightBands", bands.map((b, k) => (k === i ? [e.target.value, b[1]] : b)))} style={{ ...input, width: 80 }} /> kg
              <input aria-label={`Band ${i + 1} price`} type="number" step="0.5" value={p} onChange={(e) => set("weightBands", bands.map((b, k) => (k === i ? [b[0], e.target.value] : b)))} style={{ ...input, width: 90 }} /> {cur}
              {bands.length > 1 && <button type="button" onClick={() => set("weightBands", bands.filter((_, k) => k !== i))} style={btn("red")}>✕</button>}
            </div>
          ))}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginTop: 8, ...body, fontSize: 13 }}>
            <button type="button" onClick={() => { const l = bands[bands.length - 1]; set("weightBands", [...bands, [Number(l[0]) + 5, Number(l[1]) + 10]]); }} style={btn()}>＋ Add a band</button>
            <span>Above {bands[bands.length - 1][0]} kg: + <input aria-label="Per extra kg" type="number" step="0.5" value={f.extraPerKg} onChange={(e) => set("extraPerKg", e.target.value)} style={{ ...input, width: 80, display: "inline-block" }} /> per kg</span>
            <span>Failed delivery try: <input aria-label="Failed try fee" type="number" step="0.5" value={f.failedTryFee} onChange={(e) => set("failedTryFee", e.target.value)} style={{ ...input, width: 80, display: "inline-block" }} /> (0 = not paid)</span>
          </div>
          <div data-testid="band-examples" style={{ ...body, fontSize: 12.5, marginTop: 8, background: C.amberBg, color: C.amberInk, borderRadius: 8, padding: "6px 10px" }}>
            Examples: {[1.4, 3.2, 7.5, 12].map((kg) => `${kg} kg → ${cur} ${priceFor(kg, bands, f.extraPerKg).toFixed(2)}`).join(" · ")}
          </div>
        </div>
      )}
      {err && <div role="alert" style={{ ...body, color: C.red, fontSize: 12.5, marginTop: 10 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button type="button" data-testid="shipper-save" disabled={busy} onClick={save} style={btn("navy")}>{busy ? "Saving…" : editing ? "Save" : "Register"}</button>
        {onCancel && <button type="button" onClick={onCancel} style={btn()}>Cancel</button>}
        <span style={{ ...body, fontSize: 11.5, color: C.muted, alignSelf: "center" }}>The full account number is shown only once a second admin approves a payment.</span>
      </div>
    </div>
  );
}

function StatementView({ id, onBack, onChanged, fail }) {
  const [st, setSt] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [reason, setReason] = useState("");
  const load = () => api("GET", `/statements/${id}`).then(setSt).catch((e) => (e instanceof SessionExpiredError ? fail(e) : setErr(e.message)));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (method, path, payload) => {
    setBusy(true); setErr(null);
    try { setSt(await api(method, `/statements/${id}${path}`, payload)); onChanged(); setRemoving(null); setReason(""); }
    catch (e) { if (e instanceof SessionExpiredError) return fail(e); setErr(e.message); } finally { setBusy(false); }
  };
  const download = async (ext) => {
    try {
      const r = await fetch(`${API_BASE_URL}/shippers/statements/${id}/file.${ext}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
      if (!r.ok) throw new Error(`Error ${r.status}`);
      const url = URL.createObjectURL(await r.blob()); const a = document.createElement("a"); a.href = url; a.download = `statement-${id}.${ext}`; a.click(); URL.revokeObjectURL(url);
    } catch (e) { setErr(e.message); }
  };
  if (!st) return <div style={card}>{err ? <span role="alert" style={{ color: C.red }}>{err}</span> : "Loading…"}</div>;
  const [sl, sbg, sfg] = STATUS[st.status] || STATUS.open;
  const steps = ["To pay", "Prepared", "Approved", "Paid"]; const at = ["open", "prepared", "approved", "paid"].indexOf(st.status);
  const live = st.lines.filter((l) => !l.removed);
  return (
    <div data-testid="statement-view" style={card}>
      <button type="button" onClick={onBack} style={btn()}>‹ All statements</button>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        <div style={{ ...body, fontSize: 16, fontWeight: 900 }}>{FLAG[st.country] || ""} {st.shipperName} · {st.label}</div><span style={pill(sbg, sfg)}>{sl}</span>
      </div>
      <div style={{ ...body, fontSize: 12.5, color: C.muted }}>{st.shipperKind === "hub" ? "Shipping the hub paid for parcels shipped with a cleared or approved cost (as the hub entered it)." : "Parcels delivered with the buyer's code, priced by weight, and failed tries."}</div>
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}>
          <thead><tr><th style={th}>Order</th><th style={th}>Date</th><th style={th}>What</th><th style={th}>Weight</th><th style={{ ...th, textAlign: "right" }}>Amount</th><th style={th}></th></tr></thead>
          <tbody>
            {st.lines.map((l) => (
              <tr key={l.id} data-testid={`line-${l.id}`} style={{ opacity: l.removed ? 0.5 : 1 }}>
                <td style={{ ...td, fontFamily: "'JetBrains Mono', monospace" }}>{l.orderId}</td><td style={td}>{day(l.at)}</td>
                <td style={td}>{KIND[l.kind] || l.kind}{l.detail ? <span style={{ color: C.muted }}> · {l.detail}</span> : null}{l.removed && <div style={{ fontSize: 11.5, color: C.red }}>Removed: {l.removeReason} (goes to the next statement)</div>}</td>
                <td style={td}>{l.kind === "delivery" ? (st.status === "open" && !l.removed
                  ? <input aria-label={`Weight of ${l.orderId}`} type="number" step="0.1" defaultValue={l.weightKg} onBlur={(e) => { if (Number(e.target.value) !== l.weightKg) act("PATCH", `/lines/${l.id}`, { weightKg: Number(e.target.value) }); }} style={{ ...input, width: 80, height: 32 }} />
                  : `${l.weightKg} kg`) : "—"}{l.weightCorrected && <div style={{ fontSize: 11, color: C.muted }}>corrected</div>}</td>
                <td style={{ ...td, textAlign: "right", fontFamily: "'JetBrains Mono', monospace" }}>{money(l.amount, st.currency)}</td>
                <td style={td}>{st.status === "open" && !l.removed && (removing === l.id
                  ? <span style={{ display: "flex", gap: 6 }}><input aria-label="Why remove" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why?" style={{ ...input, height: 32, width: 160 }} /><button type="button" disabled={busy} onClick={() => act("POST", `/lines/${l.id}/remove`, { reason })} style={btn("red")}>Remove</button></span>
                  : <button type="button" data-testid={`remove-${l.id}`} onClick={() => { setRemoving(l.id); setReason(""); }} style={btn()}>Remove…</button>)}</td>
              </tr>
            ))}
            <tr><td style={td} colSpan={4}><b>Total · {live.length} line{live.length === 1 ? "" : "s"}</b></td><td style={{ ...td, textAlign: "right", fontFamily: "'JetBrains Mono', monospace" }}><b data-testid="statement-total">{money(st.total, st.currency)}</b></td><td style={td}></td></tr>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "12px 0 8px" }}>{steps.map((s, k) => <span key={s} style={pill(k < at ? C.gaugeBg : k === at ? C.signal : "#EEF0F3", k < at ? C.gauge : C.ink)}>{s}</span>)}</div>
      {st.status === "open" && <button type="button" data-testid="prepare" disabled={busy || !(st.total > 0)} onClick={() => act("POST", "/prepare")} style={btn("navy")}>Prepare the payment</button>}
      {st.status === "prepared" && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ ...body, fontSize: 13, background: C.amberBg, color: C.amberInk, borderRadius: 8, padding: "6px 10px" }}>Prepared by {st.preparedBy}. Another admin must approve it.</span>
        <button type="button" data-testid="approve" disabled={busy} onClick={() => act("POST", "/approve")} style={btn("navy")}>Approve</button><button type="button" disabled={busy} onClick={() => act("POST", "/cancel")} style={btn("red")}>Cancel</button></div>}
      {st.status === "approved" && <div>
        <div style={{ ...body, fontSize: 13, background: C.amberBg, color: C.amberInk, borderRadius: 8, padding: "8px 10px" }}>Approved by {st.approvedBy}. Pay <b>{money(st.total, st.currency)}</b> to {st.shipper.bankName}, account <b style={{ fontFamily: "'JetBrains Mono', monospace" }}>{st.shipper.account}</b>, then record it.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
          <input aria-label="Bank reference" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Bank / Alipay reference" style={{ ...input, width: 220 }} />
          <label style={{ ...btn(), display: "inline-flex", alignItems: "center" }}>{receipt ? "✓ Receipt" : "＋ Receipt"}<input type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={async (e) => { const file = e.target.files && e.target.files[0]; if (!file) return; try { const r = await uploadImage(getStoredToken(), file); setReceipt(r.url); } catch (x) { setErr(x.message); } }} /></label>
          <button type="button" data-testid="paid" disabled={busy || !ref.trim()} onClick={() => act("POST", "/paid", { reference: ref.trim(), receiptUrl: receipt || undefined })} style={btn("gold")}>Mark paid</button>
          <button type="button" disabled={busy} onClick={() => act("POST", "/cancel")} style={btn("red")}>Cancel</button>
        </div></div>}
      {st.status === "paid" && <div style={{ ...body, fontSize: 13, background: C.gaugeBg, color: C.gauge, borderRadius: 8, padding: "8px 10px" }}>✓ Paid {day(st.paidAt)} · reference {st.reference}{st.emailedAt ? " · statement emailed (PDF and Excel)" : ""}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}><button type="button" onClick={() => download("pdf")} style={btn()}>📄 PDF</button><button type="button" onClick={() => download("xlsx")} style={btn()}>📊 Excel</button></div>
      {err && <div role="alert" style={{ ...body, color: C.red, fontSize: 12.5, marginTop: 8 }}>{err}</div>}
    </div>
  );
}

export default function ShipperPayouts({ onSessionExpired }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("list");
  const [shippers, setShippers] = useState(null);
  const [options, setOptions] = useState(null);
  const [statements, setStatements] = useState([]);
  const [country, setCountry] = useState("all");
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(null);
  const [stId, setStId] = useState(null);
  const [error, setError] = useState(null);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const load = () => Promise.all([api("GET", ""), api("GET", "/options"), api("GET", "/statements")]).then(([s, o, st]) => { setShippers(s); setOptions(o); setStatements(st); setError(null); }).catch(fail);
  useEffect(() => { if (open && !shippers) load(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const owedBy = {}; (shippers || []).forEach((s) => { if (s.owed > 0) owedBy[s.currency] = (owedBy[s.currency] || 0) + s.owed; });
  const toPay = statements.filter((s) => s.status !== "paid").length;
  return (
    <div data-testid="shipper-payouts" style={{ ...card, padding: 0, overflow: "hidden" }}>
      <button type="button" onClick={() => setOpen((o) => !o)} style={{ ...body, width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", background: C.navy, color: "#fff", border: "none", cursor: "pointer", fontSize: 15, fontWeight: 900 }}>
        <span>🚚 Shippers <span style={{ fontWeight: 600, fontSize: 12.5, opacity: 0.8 }}>· hubs paid back, local delivery companies paid by weight</span></span>
        <span>{toPay > 0 && <span style={{ ...pill(C.signal, C.ink), marginRight: 8 }}>{toPay} to pay</span>}{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div style={{ padding: 16, background: "#F7F8FA" }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            {[["list", "Shippers"], ["add", "＋ Register a shipper"], ["statements", `Statements & payments${toPay ? ` (${toPay})` : ""}`]].map(([k, l]) => (
              <button key={k} type="button" data-testid={`shippers-tab-${k}`} onClick={() => { setTab(k); setEditing(null); setStId(null); }} style={chip(tab === k)}>{l}</button>))}
          </div>
          {error && <div role="alert" style={{ ...body, color: C.red, fontSize: 12.5, marginBottom: 8 }}>{error}</div>}
          {!shippers || !options ? <div style={card}>Loading…</div> : tab === "add" ? (
            <ShipperForm options={options} onSaved={(s) => { setTab("list"); setCountry(s.country); setSel(s.id); load(); }} fail={fail} />
          ) : tab === "list" ? (editing ? (
            <ShipperForm options={options} initial={editing} onSaved={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} fail={fail} />
          ) : (
            <div style={card}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {["all", ...new Set(shippers.map((s) => s.country))].map((c) => (
                  <button key={c} type="button" data-testid={`country-${c}`} onClick={() => setCountry(c)} style={chip(country === c)}>{c === "all" ? "All countries" : `${FLAG[c] || ""} ${c}`} <span style={{ opacity: 0.65 }}>{c === "all" ? shippers.length : shippers.filter((s) => s.country === c).length}</span></button>))}
              </div>
              {shippers.length === 0 ? <div style={{ ...body, color: C.muted, fontSize: 13 }}>No shipper yet. Register the first one.</div> : (
                <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 780 }}>
                  <thead><tr><th style={th}>Shipper</th><th style={th}>Country</th><th style={th}>Kind</th><th style={th}>Paid</th><th style={th}>Priced</th><th style={{ ...th, textAlign: "right" }}>Owed now</th><th style={th}>State</th></tr></thead>
                  <tbody>{shippers.filter((s) => country === "all" || s.country === country).map((s) => (
                    <React.Fragment key={s.id}>
                      <tr data-testid={`shipper-${s.id}`} onClick={() => setSel(sel === s.id ? null : s.id)} style={{ cursor: "pointer" }}>
                        <td style={td}><b>{s.name}</b><div style={{ fontSize: 11.5, color: C.muted }}>{s.bankName} {s.account}</div></td>
                        <td style={td}>{FLAG[s.country] || ""} {s.country}</td>
                        <td style={td}><span style={pill(s.kind === "hub" ? C.torqueBg : C.amberBg, s.kind === "hub" ? C.torqueInk : C.amberInk)}>{s.kind === "hub" ? "Inspection hub" : "Delivery company"}</span></td>
                        <td style={td}>{SCH[s.schedule]}<div style={{ fontSize: 11.5, color: C.muted }}>{s.currency}</div></td>
                        <td style={{ ...td, fontSize: 12 }}>{s.kind === "hub" ? `Paid back what ${s.hubName || s.hubId} entered` : `${s.weightBands.map(([w, p], i) => `${i ? s.weightBands[i - 1][0] : 0}–${w} kg ${p}`).join(" · ")} · +${s.extraPerKg}/kg${s.failedTryFee ? ` · failed try ${s.failedTryFee}` : ""} · ${s.drivers || 0} drivers`}</td>
                        <td style={{ ...td, textAlign: "right", fontFamily: "'JetBrains Mono', monospace" }}><b>{s.owed ? money(s.owed, s.currency) : "—"}</b></td>
                        <td style={td}><span style={pill(s.active ? C.gaugeBg : "#EEF0F3", s.active ? C.gauge : C.muted)}>{s.active ? "Active" : "Paused"}</span></td>
                      </tr>
                      {sel === s.id && (
                        <tr><td colSpan={7} style={{ ...td, background: "#FAFBFC" }}>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            <span style={{ ...body, fontSize: 12.5, color: C.muted }}>{s.kind === "hub" ? `Linked hub: ${s.hubName || s.hubId}` : `Drivers' company: “${s.driverCompany}” (${s.drivers || 0} drivers)`} · pays from {s.payFrom}{s.email ? ` · statements to ${s.email}` : ""}</span>
                            <button type="button" onClick={() => setEditing({ ...s })} style={btn()}>Edit</button>
                            <button type="button" data-testid={`active-${s.id}`} onClick={() => api("POST", `/${s.id}/active`, { active: !s.active }).then(load).catch(fail)} style={btn(s.active ? "red" : "navy")}>{s.active ? "Pause" : "Activate"}</button>
                          </div>
                          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 4 }}>Paused: no new statements; what is already owed can still be paid.</div>
                        </td></tr>
                      )}
                    </React.Fragment>))}
                  </tbody></table></div>)}
            </div>
          )) : stId ? <StatementView id={stId} onBack={() => setStId(null)} onChanged={load} fail={fail} /> : (
            <div style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
                <span style={{ ...body, fontSize: 13 }}>Owed now: <b>{Object.entries(owedBy).map(([c, n]) => money(n, c)).join(" · ") || "nothing"}</b></span>
                <button type="button" data-testid="make-statements" onClick={() => api("POST", "/statements/make").then(load).catch(fail)} style={btn()}>Make the statements of ended periods now</button>
              </div>
              <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>Made by themselves every hour for each shipper's ended period (Riyadh time).</div>
              {statements.length === 0 ? <div style={{ ...body, color: C.muted, fontSize: 13 }}>No statement yet.</div> : (
                <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
                  <thead><tr><th style={th}>Shipper</th><th style={th}>Period</th><th style={th}>Lines</th><th style={{ ...th, textAlign: "right" }}>Total</th><th style={th}>State</th></tr></thead>
                  <tbody>{statements.map((s) => { const [l, bg, fg] = STATUS[s.status] || STATUS.open; return (
                    <tr key={s.id} data-testid={`statement-${s.id}`} onClick={() => setStId(s.id)} style={{ cursor: "pointer" }}>
                      <td style={td}><b>{FLAG[s.country] || ""} {s.shipperName}</b></td><td style={td}>{s.label}</td><td style={td}>{s.lineCount}</td>
                      <td style={{ ...td, textAlign: "right", fontFamily: "'JetBrains Mono', monospace" }}>{money(s.total, s.currency)}</td>
                      <td style={td}><span style={pill(bg, fg)}>{l}</span>{s.reference && <div style={{ fontSize: 11.5, color: C.muted }}>ref {s.reference}</div>}</td>
                    </tr>); })}</tbody></table></div>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
