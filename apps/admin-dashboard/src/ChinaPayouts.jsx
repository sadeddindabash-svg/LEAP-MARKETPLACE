import React, { useEffect, useMemo, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError, uploadImage } from "./auth";

// patch-china-payouts (migration 178): Payouts > 🇨🇳 China transfers. Suppliers paid in yuan are paid from Leap's Chinese account in a batch:
// one admin prepares it, ANOTHER approves it, bank lines go out in one bank file (Excel for the bank's bulk transfer), Alipay lines are paid by
// hand by scanning the supplier's payment code, and each line is marked paid with the bank / Alipay reference and a receipt photo.
async function api(method, path, payload) {
  const r = await fetch(`${API_BASE_URL}/china-payouts${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const fileUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
const yuan = (n) => `¥ ${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (at) => (at ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const navyGrad = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`;
const card = { background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", overflow: "hidden" };
const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "8px 10px", background: "#F7F8FA", whiteSpace: "nowrap" };
const td = { ...body, fontSize: 13, padding: "9px 10px", borderTop: `1px solid ${C.line}`, verticalAlign: "middle" };
const mono = { fontFamily: "'JetBrains Mono', monospace" };
const btn = (kind = "gold") => ({ ...body, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, height: 34, padding: "0 13px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
  border: `1px solid ${kind === "gold" ? C.signalDark : kind === "navy" ? C.navy : kind === "red" ? C.red : C.line}`, background: kind === "gold" ? C.signal : kind === "navy" ? C.navy : "#fff", color: kind === "gold" ? C.onSignal : kind === "navy" ? "#fff" : kind === "red" ? C.redInk : C.navy });
const pill = (bg, fg) => ({ ...body, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color: fg, whiteSpace: "nowrap" });
const LEVEL = { block: [C.redBg, C.redInk], warn: [C.amberBg, C.amberInk], info: [C.torqueBg, C.torqueInk] };
const AliTag = () => <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 800, color: "#1677FF" }}><i style={{ width: 18, height: 18, borderRadius: 5, background: "#1677FF", color: "#fff", display: "grid", placeItems: "center", fontStyle: "normal", fontSize: 11 }}>支</i>Alipay</span>;
const BankTag = () => <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.navy }}>🏦 Bank</span>;

export default function ChinaPayouts({ onSessionExpired, onChanged }) {
  const [open, setOpen] = useState(false);
  const [cand, setCand] = useState(null);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState(null);
  const [view, setView] = useState({ kind: "new" });      // { kind: "new" } | { kind: "batch", id }
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const loadAll = () => Promise.all([api("GET", "/candidates"), api("GET", "/batches")]).then(([c, b]) => { setCand(c); setBatches(b); setError(null); }).catch(fail);
  useEffect(() => { loadAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openBatches = batches.filter((b) => b.status === "prepared" || b.status === "approved");
  const free = cand ? cand.suppliers.filter((s) => !s.inBatch) : [];

  if (!open) {
    return (
      <div data-china="" data-testid="china-payouts-strip" style={{ ...body, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "14px 18px", borderRadius: 14, background: navyGrad, color: "#fff", marginBottom: 20 }}>
        <div style={{ flex: "1 1 320px" }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>🇨🇳 China transfers</div>
          <div style={{ ...disp, fontSize: 16, fontWeight: 800 }}>Pay suppliers in yuan by bank transfer or Alipay</div>
          <div style={{ fontSize: 12.5, color: "#9FB4C3" }}>
            {cand ? `${free.length} supplier${free.length === 1 ? "" : "s"} owed now · ${yuan(free.reduce((s, x) => s + x.payNow, 0))}` : "Loading…"}
            {openBatches.length > 0 && ` · ${openBatches.length} batch${openBatches.length === 1 ? "" : "es"} not finished`}
          </div>
        </div>
        <button type="button" data-testid="china-open" onClick={() => { setOpen(true); setView(openBatches[0] ? { kind: "batch", id: openBatches[0].id } : { kind: "new" }); }} style={btn("gold")}>Open China transfers</button>
      </div>
    );
  }

  const back = () => { setOpen(false); loadAll(); if (onChanged) onChanged(); };
  return (
    <div data-china="" data-testid="china-payouts" style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 20 }}>
      <style>{"[data-payouts-body] > :not([data-china]) { display: none !important; }"}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={back} style={btn("line")}>‹ Back to payouts</button>
        <span style={{ ...disp, fontSize: 18, fontWeight: 800 }}>🇨🇳 China transfers</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" onClick={() => { setView({ kind: "new" }); loadAll(); }} style={btn(view.kind === "new" ? "navy" : "line")}>New batch</button>
          {batches.slice(0, 6).map((b) => (
            <button key={b.id} type="button" onClick={() => setView({ kind: "batch", id: b.id })} style={btn(view.kind === "batch" && view.id === b.id ? "navy" : "line")}>
              #{b.id} · {b.status === "done" ? "✓" : b.status === "cancelled" ? "✕" : b.status === "approved" ? "▶" : "⏳"} {yuan(b.total)}
            </button>
          ))}
        </span>
      </div>
      {error && <div style={{ ...body, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: 12 }}>{error}</div>}
      {view.kind === "new"
        ? <NewBatch cand={cand} onSessionExpired={onSessionExpired} onPrepared={(b) => { loadAll(); setView({ kind: "batch", id: b.id }); }} />
        : <Batch key={view.id} id={view.id} onSessionExpired={onSessionExpired} onChanged={() => { loadAll(); if (onChanged) onChanged(); }} />}
      <div style={{ ...body, fontSize: 12.5, borderRadius: 10, padding: "10px 12px", background: C.torqueBg, color: C.torqueInk }}>
        🔒 The admin who prepares a batch cannot approve it · full account numbers and Alipay payment codes show only after approval · a supplier in a batch that is not finished cannot be paid with "Record payout" ·
        each line records exactly the orders it was prepared with · Alipay usually allows up to {yuan(cand ? cand.alipayLimit : 50000)} in one transfer to a personal account: bigger amounts go by bank.
      </div>
    </div>
  );
}

function NewBatch({ cand, onSessionExpired, onPrepared }) {
  const [pick, setPick] = useState({});      // supplierId -> 'bank' | 'alipay'
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const rows = cand ? cand.suppliers : [];
  useEffect(() => {      // tick the suppliers that can be paid, with the suggested way
    const p = {};
    rows.forEach((s) => { if (!s.inBatch && s.suggested && !s.checks.some((c) => c.level === "block")) p[s.supplierId] = s.suggested; });
    setPick(p);
  }, [cand]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = useMemo(() => rows.filter((s) => pick[s.supplierId]).reduce((t, s) => t + s.payNow, 0), [rows, pick]);
  const n = Object.keys(pick).length;
  const prepare = async () => {
    setBusy(true); setError(null);
    try { onPrepared(await api("POST", "/batches", { items: Object.entries(pick).map(([supplierId, method]) => ({ supplierId, method })), note: note.trim() || undefined })); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); } finally { setBusy(false); }
  };
  if (!cand) return <div style={{ ...body, color: C.muted }}>Loading…</div>;
  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: navyGrad, color: "#fff", flexWrap: "wrap" }}>
        <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>Step 1</span>
        <b style={{ ...disp, fontSize: 14 }}>Choose who to pay, and how</b>
        <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: "#9FB4C3" }}>What is owed now, the same as "Record payout"</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}></th><th style={th}>Supplier</th><th style={{ ...th, textAlign: "right" }}>Owed now</th><th style={{ ...th, textAlign: "right" }}>To take back</th><th style={{ ...th, textAlign: "right" }}>Pays</th><th style={th}>Pay by</th><th style={th}>Account</th><th style={th}>Checks</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} style={{ ...td, color: C.muted }}>No supplier paid in yuan is owed anything right now.</td></tr>}
            {rows.map((s) => {
              const blocked = s.checks.some((c) => c.level === "block") || s.inBatch;
              const m = pick[s.supplierId];
              const setM = (method) => setPick((p) => ({ ...p, [s.supplierId]: method }));
              return (
                <tr key={s.supplierId} data-testid="china-candidate" style={{ background: blocked ? "#FCFCFD" : "#fff" }}>
                  <td style={td}><input type="checkbox" aria-label={`Pay ${s.supplierName}`} checked={Boolean(m)} disabled={blocked} onChange={(e) => setPick((p) => { const x = { ...p }; if (e.target.checked) x[s.supplierId] = s.suggested || (s.bank ? "bank" : "alipay"); else delete x[s.supplierId]; return x; })} /></td>
                  <td style={td}><b>{s.supplierName}</b><div style={{ fontSize: 11.5, color: C.muted }}>{s.orders} order{s.orders === 1 ? "" : "s"}{s.inBatch ? ` · in batch #${s.inBatch}` : ""}</div></td>
                  <td style={{ ...td, ...mono, textAlign: "right", whiteSpace: "nowrap" }}>{yuan(s.owed)}</td>
                  <td style={{ ...td, ...mono, textAlign: "right", whiteSpace: "nowrap", color: s.toRecover ? C.redInk : C.muted }}>{s.toRecover ? `− ${yuan(s.toRecover)}` : "—"}</td>
                  <td style={{ ...td, ...mono, textAlign: "right", whiteSpace: "nowrap", fontWeight: 800 }}>{yuan(s.payNow)}</td>
                  <td style={td}>
                    <div style={{ display: "inline-flex", border: `1px solid ${C.line}`, borderRadius: 8, overflow: "hidden" }}>
                      {[["bank", "🏦 Bank", Boolean(s.bank)], ["alipay", "支 Alipay", Boolean(s.alipay)]].map(([k, label, can]) => (
                        <button key={k} type="button" disabled={!can || blocked} onClick={() => setM(k)} title={can ? "" : k === "bank" ? "No bank account on file" : "No Alipay on file"}
                          style={{ ...body, height: 30, padding: "0 10px", border: 0, fontSize: 12, fontWeight: 800, cursor: can && !blocked ? "pointer" : "not-allowed", opacity: can ? 1 : 0.4,
                            background: m === k ? (k === "alipay" ? "#1677FF" : C.navy) : "#fff", color: m === k ? "#fff" : k === "alipay" ? "#1677FF" : C.navy }}>{label}</button>
                      ))}
                    </div>
                    {m === "alipay" && s.payNow > cand.alipayLimit && <div style={{ fontSize: 11, color: C.amberInk, marginTop: 4 }}>Over {yuan(cand.alipayLimit)}: may not fit one Alipay transfer</div>}
                  </td>
                  <td style={{ ...td, fontSize: 12 }}>
                    {(m || s.suggested) === "alipay" && s.alipay
                      ? <><AliTag /> <span style={mono}>{s.alipay.account}</span><div style={{ color: C.muted }}>{s.alipay.name}{s.alipay.hasCode ? " · payment code ✓" : ""}</div></>
                      : s.bank ? <><span style={mono}>{s.bank.bankName} ···{s.bank.accountLast4}</span><div style={{ color: C.muted }}>{s.bank.holder} · {s.bank.accountType === "personal" ? "personal" : s.bank.accountType === "company" ? "company" : "type not set"}</div></> : <span style={{ color: C.muted }}>—</span>}
                  </td>
                  <td style={td}><div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{s.checks.length ? s.checks.map((c, i) => <span key={i} style={pill(...LEVEL[c.level])}>{c.level === "block" ? "✕ " : c.level === "warn" ? "⚠ " : ""}{c.text}</span>) : <span style={pill(C.gaugeBg, C.gaugeInk)}>✓ Ready</span>}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "12px 16px", borderTop: `1px solid ${C.line}`, background: "#FAFBFC" }}>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Note (optional), e.g. week 49" style={{ ...body, height: 34, border: `1px solid ${C.line}`, borderRadius: 8, padding: "0 10px", fontSize: 13, minWidth: 220 }} />
        {error && <span style={{ ...body, fontSize: 12.5, color: C.redInk }}>{error}</span>}
        <button type="button" data-testid="china-prepare" disabled={!n || busy} onClick={prepare} style={{ ...btn("gold"), marginLeft: "auto", opacity: !n || busy ? 0.5 : 1 }}>{busy ? "Preparing…" : `Prepare batch · ${n} supplier${n === 1 ? "" : "s"} · ${yuan(total)}`}</button>
      </div>
    </div>
  );
}

const STEPS = ["Prepared", "Approved by a 2nd admin", "Pay (bank file / Alipay)", "Done"];
function Batch({ id, onSessionExpired, onChanged }) {
  const [b, setB] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [qr, setQr] = useState(null);      // the line whose Alipay code is shown
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const load = () => api("GET", `/batches/${id}`).then((x) => { setB(x); setError(null); }).catch(fail);
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (key, fn) => { setBusy(key); setError(null); try { const x = await fn(); setB(x); onChanged(); } catch (e) { fail(e); } finally { setBusy(null); } };
  const bankFile = async () => {
    setBusy("file"); setError(null);
    try {
      const r = await fetch(`${API_BASE_URL}/china-payouts/batches/${id}/bank-file`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
      if (r.status === 401) return onSessionExpired();
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || `Error ${r.status}`); }
      const blob = await r.blob();
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `leap-china-batch-${id}-bank.xlsx`; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  if (!b) return <div style={{ ...body, color: error ? C.redInk : C.muted }}>{error || "Loading…"}</div>;
  const step = b.status === "prepared" ? 0 : b.status === "approved" ? 2 : 3;
  const bankWaiting = b.items.filter((x) => x.method === "bank" && x.status === "waiting");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {b.status !== "cancelled" && (
        <div style={{ display: "flex", borderRadius: 12, overflow: "hidden", background: navyGrad, flexWrap: "wrap" }}>
          {STEPS.map((t, i) => (
            <div key={t} style={{ flex: "1 1 160px", display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", color: "#fff", background: i === step && step < 3 ? "rgba(249,179,23,0.14)" : "transparent", boxShadow: i === step && step < 3 ? `inset 0 -3px 0 ${C.signal}` : "none" }}>
              <i style={{ width: 24, height: 24, borderRadius: "50%", display: "grid", placeItems: "center", fontStyle: "normal", fontSize: 12, fontWeight: 800, flex: "none",
                background: i < step || step === 3 ? C.gauge : i === step ? C.signal : "transparent", color: i === step && step < 3 ? C.navy : "#fff", border: "1px solid rgba(255,255,255,0.3)" }}>{i < step || step === 3 ? "✓" : i + 1}</i>
              <span style={{ ...body, fontSize: 12.5, fontWeight: 700 }}>{t}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
        {[[yuan(b.total), `batch #${b.id} · ${b.status}`], [yuan(b.bankTotal), "by bank transfer"], [yuan(b.alipayTotal), "by Alipay"], [yuan(b.paidTotal), "paid so far"]].map(([v, l]) => (
          <div key={l} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 12px" }}><div style={{ ...mono, fontSize: 19, fontWeight: 700, color: C.navy }}>{v}</div><div style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{l}</div></div>
        ))}
      </div>
      {error && <div style={{ ...body, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: 12 }}>{error}</div>}
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: navyGrad, color: "#fff", flexWrap: "wrap" }}>
          <b style={{ ...disp, fontSize: 14 }}>Batch #{b.id}{b.note ? ` · ${b.note}` : ""}</b>
          <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: "#9FB4C3" }}>Prepared by {b.preparedByEmail || "an admin"} · {when(b.createdAt)}{b.approvedByEmail ? ` · approved by ${b.approvedByEmail} · ${when(b.approvedAt)}` : ""}</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Supplier</th><th style={{ ...th, textAlign: "right" }}>Amount</th><th style={th}>Pay by</th><th style={th}>Account</th><th style={th}>{b.status === "approved" ? "Reference · receipt" : "Status"}</th></tr></thead>
            <tbody>
              {b.items.map((x) => (
                <Line key={x.id} x={x} batch={b} busy={busy} onQr={() => setQr(x)} onSessionExpired={onSessionExpired}
                  onPaid={(ref, receiptUrl) => act(`paid${x.id}`, () => api("POST", `/batches/${b.id}/items/${x.id}/paid`, { reference: ref, receiptUrl }))}
                  onSkip={(reason) => act(`skip${x.id}`, () => api("POST", `/batches/${b.id}/items/${x.id}/skip`, { reason }))} />
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "12px 16px", borderTop: `1px solid ${C.line}`, background: "#FAFBFC" }}>
          {b.status === "prepared" && <>
            <span style={pill(C.amberBg, C.amberInk)}>⏳ Waiting for a second admin</span>
            <span style={{ ...body, fontSize: 12.5, color: C.muted }}>The admin who prepared it cannot approve it.</span>
            <button type="button" data-testid="china-approve" disabled={busy === "approve"} onClick={() => act("approve", () => api("POST", `/batches/${b.id}/approve`))} style={{ ...btn("navy"), marginLeft: "auto" }}>{busy === "approve" ? "…" : "Approve batch"}</button>
            <button type="button" disabled={busy === "cancel"} onClick={() => act("cancel", () => api("POST", `/batches/${b.id}/cancel`))} style={btn("red")}>Cancel batch</button>
          </>}
          {b.status === "approved" && <>
            <span style={pill(C.gaugeBg, C.gaugeInk)}>✓ Approved</span>
            <span style={{ ...body, fontSize: 12.5, color: C.muted }}>
              {bankWaiting.length ? `Bank: download the file and upload it in Leap's online banking (批量转账), then type each reference. ` : ""}Alipay: open the payment code, pay with Leap's Alipay, then type the Alipay transfer number.
            </span>
            {bankWaiting.length > 0 && <button type="button" data-testid="china-bank-file" disabled={busy === "file"} onClick={bankFile} style={{ ...btn("gold"), marginLeft: "auto" }}>{busy === "file" ? "…" : `⬇ Bank file · ${bankWaiting.length} transfer${bankWaiting.length === 1 ? "" : "s"} (.xlsx)`}</button>}
            {b.paidTotal === 0 && <button type="button" disabled={busy === "cancel"} onClick={() => act("cancel", () => api("POST", `/batches/${b.id}/cancel`))} style={{ ...btn("red"), marginLeft: bankWaiting.length ? 0 : "auto" }}>Cancel batch</button>}
          </>}
          {b.status === "done" && <span style={pill(C.gaugeBg, C.gaugeInk)}>✓ Finished {when(b.closedAt)} · paid {yuan(b.paidTotal)} · suppliers were emailed and told in the bell</span>}
          {b.status === "cancelled" && <span style={pill(C.redBg, C.redInk)}>✕ Cancelled: nothing was paid</span>}
        </div>
      </div>
      {qr && <QrDialog x={qr} batchId={b.id} onClose={() => setQr(null)} />}
    </div>
  );
}

function Line({ x, batch, busy, onQr, onPaid, onSkip, onSessionExpired }) {
  const [ref, setRef] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [up, setUp] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState(null);
  const a = x.account || {};
  const approved = batch.status === "approved";
  const upload = async (file) => {
    if (!file) return;
    setUp(true); setErr(null);
    try { const r = await uploadImage(getStoredToken(), file); setReceipt(r.url); } catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setErr(e.message); } finally { setUp(false); }
  };
  return (
    <tr data-testid="china-line" style={{ background: x.status === "paid" ? "#F6FBF8" : x.status === "skipped" ? "#FCFCFD" : "#fff" }}>
      <td style={td}><b>{x.supplierName}</b><div style={{ fontSize: 11.5, color: C.muted }}>{x.orders} order{x.orders === 1 ? "" : "s"}{x.recovered ? ` · ${yuan(x.recovered)} taken back` : ""}</div></td>
      <td style={{ ...td, ...mono, textAlign: "right", fontWeight: 800, whiteSpace: "nowrap" }}>{yuan(x.amount)}</td>
      <td style={td}>{x.method === "alipay" ? <AliTag /> : <BankTag />}</td>
      <td style={{ ...td, fontSize: 12 }}>
        {x.method === "bank"
          ? <><span style={mono}>{a.accountNumber || `···${a.accountLast4}`}</span><div style={{ color: C.muted }}>{a.holder} · {a.bankName}{a.branchName ? ` ${a.branchName}` : ""}{a.bankCode ? ` · 联行号 ${a.bankCode}` : ""}</div></>
          : <><span style={mono}>{a.alipayAccount}</span><div style={{ color: C.muted }}>{a.alipayName}</div>
              {approved && x.status === "waiting" && (a.alipayQrUrl
                ? <button type="button" data-testid="china-show-qr" onClick={onQr} style={{ ...btn("line"), height: 28, fontSize: 11.5, marginTop: 4, color: "#1677FF", borderColor: "#B7D4FF" }}>Show payment code (收款码)</button>
                : <div style={{ color: C.amberInk, marginTop: 4 }}>No payment code: transfer to the account above in Alipay</div>)}</>}
      </td>
      <td style={td}>
        {x.status === "paid" && <div><span style={pill(C.gaugeBg, C.gaugeInk)}>✓ Paid</span> <span style={{ ...mono, fontSize: 11.5 }}>{x.reference}</span>
          <div style={{ fontSize: 11.5, color: C.muted }}>{when(x.paidAt)}{x.paidByEmail ? ` · ${x.paidByEmail}` : ""}{x.receiptUrl && <> · <a href={fileUrl(x.receiptUrl)} target="_blank" rel="noreferrer">receipt</a></>}</div></div>}
        {x.status === "skipped" && <div><span style={pill(C.redBg, C.redInk)}>Skipped</span> <span style={{ fontSize: 11.5, color: C.muted }}>{x.skippedReason}</span></div>}
        {x.status === "waiting" && !approved && <span style={pill(C.amberBg, C.amberInk)}>Waiting for approval</span>}
        {x.status === "waiting" && approved && !skipping && (
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <input value={ref} onChange={(e) => setRef(e.target.value.trim())} placeholder={x.method === "bank" ? "Bank reference (流水号)" : "Alipay transfer number"} maxLength={64}
              style={{ ...body, ...mono, height: 30, width: 190, border: `1px solid ${C.line}`, borderRadius: 7, padding: "0 8px", fontSize: 12 }} />
            <label style={{ ...btn("line"), height: 30, fontSize: 11.5, cursor: up ? "default" : "pointer" }}>{up ? "…" : receipt ? "✓ Receipt" : "⬆ Receipt photo"}<input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files && e.target.files[0])} /></label>
            <button type="button" data-testid="china-mark-paid" disabled={ref.length < 6 || busy === `paid${x.id}`} onClick={() => onPaid(ref, receipt)} style={{ ...btn("gold"), height: 30, fontSize: 12, opacity: ref.length < 6 ? 0.5 : 1 }}>{busy === `paid${x.id}` ? "…" : "Mark paid"}</button>
            <button type="button" onClick={() => setSkipping(true)} style={{ ...btn("line"), height: 30, fontSize: 11.5 }}>Skip</button>
            {err && <span style={{ fontSize: 11.5, color: C.redInk }}>{err}</span>}
          </div>
        )}
        {x.status === "waiting" && approved && skipping && (
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is it not paid? (the supplier stays owed)" maxLength={300} style={{ ...body, height: 30, width: 260, border: `1px solid ${C.line}`, borderRadius: 7, padding: "0 8px", fontSize: 12 }} />
            <button type="button" disabled={!reason.trim() || busy === `skip${x.id}`} onClick={() => onSkip(reason.trim())} style={{ ...btn("red"), height: 30, fontSize: 12 }}>Skip this line</button>
            <button type="button" onClick={() => setSkipping(false)} style={{ ...btn("line"), height: 30, fontSize: 11.5 }}>Back</button>
          </div>
        )}
      </td>
    </tr>
  );
}

function QrDialog({ x, batchId, onClose }) {
  const a = x.account || {};
  useEffect(() => { const k = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" data-testid="china-qr" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 3000, background: "rgba(7,32,47,0.55)", display: "grid", placeItems: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...body, width: 420, maxWidth: "100%", background: "#fff", borderRadius: 18, overflow: "hidden", boxShadow: "0 24px 60px rgba(7,32,47,0.45)" }}>
        <div style={{ background: "#1677FF", color: "#fff", padding: "14px 18px", display: "flex", alignItems: "center", gap: 10 }}>
          <b style={{ fontSize: 16 }}>支付宝 · Pay {x.supplierName}</b>
          <button type="button" onClick={onClose} aria-label="Close" style={{ marginLeft: "auto", border: 0, background: "none", color: "#fff", fontSize: 22, cursor: "pointer" }}>×</button>
        </div>
        <div style={{ padding: 18, textAlign: "center" }}>
          <div style={{ ...mono, fontSize: 28, fontWeight: 700, color: C.navy }}>{yuan(x.amount)}</div>
          <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 12 }}>Pay exactly this amount</div>
          <img src={fileUrl(a.alipayQrUrl)} alt="Alipay payment code" style={{ width: 300, height: 300, maxWidth: "100%", objectFit: "contain", border: `1px solid ${C.line}`, borderRadius: 12, background: "#fff" }} />
          <div style={{ marginTop: 10, fontSize: 13 }}>Real name: <b>{a.alipayName}</b> · <span style={mono}>{a.alipayAccount}</span></div>
          <ol style={{ textAlign: "left", fontSize: 12.5, color: "#333", margin: "12px 0 0", paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Open Leap's Alipay app › 扫一扫 (Scan) and scan this code.</li>
            <li>Check the name Alipay shows is <b>{a.alipayName}</b>, enter <b>{yuan(x.amount)}</b>, add the note <span style={mono}>LEAP B{batchId}-{x.id}</span>, pay.</li>
            <li>Copy the transfer number from Alipay › 账单, take a screenshot, then come back and mark this line paid.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
