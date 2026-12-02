// patch-admin-pay-panel: Payouts > Amount owed > "Pay…" for a supplier paid in yuan. A side panel: choose bank transfer or Alipay, copy the
// details or scan the Alipay payment code, pay in the bank / Alipay app, then attach the reference and/or the receipt and "Mark as paid".
// The server records the payout for exactly the orders owed when the panel opened (it refuses if that changed) and tells the supplier,
// who sees the method, the reference and the receipt in Finance (the same as a China transfer batch line).
import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError, uploadImage } from "./auth";

async function api(method, path, payload) {
  const r = await fetch(`${API_BASE_URL}/china-payouts${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (r.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}
const fileUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
const yuan = (n) => `¥ ${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mono = { fontFamily: "'JetBrains Mono', ui-monospace, monospace" };
const LEVEL = { block: [C.redBg, C.redInk], warn: [C.amberBg, C.amberInk], info: [C.torqueBg, C.torqueInk] };
const ALI = "#1677FF";

function CopyButton({ text, label = "Copy", testId }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(String(text)); }
    catch { const t = document.createElement("textarea"); t.value = String(text); document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch { /* */ } t.remove(); }
    setOk(true); setTimeout(() => setOk(false), 1200);
  };
  return (
    <button type="button" data-testid={testId} onClick={copy}
      style={{ ...body, flex: "none", border: `1px solid ${ok ? "#A7E0C2" : C.line}`, background: ok ? C.gaugeBg : "#fff", color: ok ? C.gaugeInk : C.navySoft, borderRadius: 7, padding: "4px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>
      {ok ? "✓ Copied" : label}
    </button>
  );
}

const Row = ({ k, v, copy = true, isMono = false }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: `1px dashed ${C.line}` }}>
    <span style={{ width: 118, flex: "none", color: C.muted, fontSize: 12.5 }}>{k}</span>
    <span style={{ flex: 1, fontWeight: 700, color: C.navy, wordBreak: "break-all", ...(isMono ? mono : {}) }}>{v}</span>
    {copy && v ? <CopyButton text={v} /> : null}
  </div>
);

function Step({ n, title, children }) {
  return (
    <div style={{ flex: "none", border: `1px solid ${C.line}`, borderRadius: 12, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "#F8FAFB", fontWeight: 800, color: C.navy, borderBottom: `1px solid ${C.line}` }}>
        <span style={{ width: 22, height: 22, borderRadius: "50%", background: C.navy, color: C.signal, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12 }}>{n}</span>{title}
      </div>
      <div style={{ padding: "12px 14px" }}>{children}</div>
    </div>
  );
}

export default function PayPanel({ supplierId, onClose, onPaid, onSessionExpired }) {
  const [v, setV] = useState(null);
  const [err, setErr] = useState(null);
  const [method, setMethod] = useState(null);
  const [ref, setRef] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setErr(e.message); };

  useEffect(() => {
    api("GET", `/pay-one/${encodeURIComponent(supplierId)}`).then((d) => {
      setV(d);
      const remembered = d.lastMethod && d[d.lastMethod === "alipay" ? "alipay" : "bank"] ? d.lastMethod : null;
      setMethod(remembered || d.suggested || (d.bank ? "bank" : d.alipay ? "alipay" : null));
    }).catch(fail);
  }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (file) => {
    if (!file) return;
    setUploading(true); setErr(null);
    try { const r = await uploadImage(getStoredToken(), file); setReceipt({ url: r.url, name: file.name, size: file.size }); } catch (e) { fail(e); } finally { setUploading(false); }
  };
  const refOk = /^[0-9A-Za-z\-_/.]{4,64}$/.test(ref.trim());
  const canPay = Boolean(v && method && v.pay > 0 && !v.inBatch && (ref.trim() ? refOk : receipt) && !busy && !uploading);
  const pay = async () => {
    setBusy(true); setErr(null);
    try {
      await api("POST", `/pay-one/${encodeURIComponent(supplierId)}`, { method, reference: ref.trim() || null, receiptUrl: receipt ? receipt.url : null, expectedAmount: v.pay });
      onPaid({ supplierName: v.supplierName, amount: v.pay, method });
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const b = v && v.bank; const a = v && v.alipay;
  const allBank = b ? [`Account holder: ${b.holder}`, `Account number: ${b.accountNumber}`, `Bank: ${b.bankName}`, b.branchName ? `Branch: ${b.branchName}` : "", b.bankCode ? `Bank code: ${b.bankCode}` : "", `Amount: ${v.pay.toFixed(2)} CNY`].filter(Boolean).join("\n") : "";
  const opt = (id, icon, bg, title, sub, enabled) => (
    <button type="button" data-testid={`pay-method-${id}`} disabled={!enabled} onClick={() => setMethod(id)} aria-pressed={method === id}
      style={{ ...body, textAlign: "left", border: `2px solid ${method === id ? C.navy : C.line}`, boxShadow: method === id ? "0 0 0 3px rgba(11,49,70,.08)" : "none", borderRadius: 12, padding: "10px 12px", cursor: enabled ? "pointer" : "not-allowed", display: "flex", gap: 10, alignItems: "center", background: "#fff", opacity: enabled ? 1 : 0.45 }}>
      <span style={{ width: 34, height: 34, borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, color: "#fff", background: bg, flex: "none" }}>{icon}</span>
      <span><b style={{ color: C.ink, fontSize: 13.5 }}>{title}</b><small style={{ display: "block", color: C.muted, fontSize: 11.5 }}>{sub}</small></span>
    </button>
  );

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(7,23,36,.45)", zIndex: 90 }} />
      <aside role="dialog" aria-modal="true" aria-label="Pay supplier" data-testid="pay-panel"
        style={{ ...body, position: "fixed", top: 0, right: 0, bottom: 0, width: 560, maxWidth: "100%", background: "#fff", zIndex: 91, display: "flex", flexDirection: "column", boxShadow: "-10px 0 30px rgba(11,49,70,.2)", color: C.ink, fontSize: 13.5 }}>
        <div style={{ padding: "16px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>{v ? v.supplierName : "Loading…"}</div>
            <div style={{ fontSize: 12, color: C.onNavyMuted }}>Pay in yuan · bank transfer or Alipay</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ marginLeft: "auto", background: "rgba(255,255,255,.12)", border: 0, color: "#fff", width: 32, height: 32, borderRadius: 8, fontSize: 16, cursor: "pointer" }}>✕</button>
        </div>

        <div style={{ flex: 1, overflow: "auto", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
          {!v && !err && <div style={{ color: C.muted }}>Loading…</div>}
          {v && (<>
            <div style={{ flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#FFF8E6", border: "1px solid #F3D48A", borderRadius: 12, padding: "12px 14px" }}>
              <div>
                <small style={{ display: "block", color: C.muted, fontSize: 12 }}>Amount to pay</small>
                <b data-testid="pay-amount" style={{ ...mono, fontSize: 24, color: C.navy }}>{yuan(v.pay)}</b>
                <small style={{ display: "block", color: C.muted, fontSize: 12 }}>{v.orders} order{v.orders === 1 ? "" : "s"}{v.toRecover > 0 ? ` · ${yuan(v.toRecover)} taken back` : ""}</small>
              </div>
              <CopyButton text={v.pay.toFixed(2)} label="Copy amount" testId="copy-amount" />
            </div>
            {v.inBatch && <div style={{ background: C.redBg, color: C.redInk, borderRadius: 10, padding: "9px 12px", fontSize: 12.5, fontWeight: 700 }}>This supplier is in China transfer batch #{v.inBatch}, which is not finished. Pay it there (or cancel or skip that line first).</div>}
            {(v.checks || []).map((c, i) => <div key={i} style={{ background: LEVEL[c.level][0], color: LEVEL[c.level][1], borderRadius: 10, padding: "8px 12px", fontSize: 12.5, fontWeight: 700 }}>{c.level === "info" ? "ℹ" : "⚠"} {c.text}</div>)}

            <Step n={1} title="How do you pay?">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {opt("bank", "🏦", C.navy, "Bank transfer", b ? `${b.bankName} •••• ${String(b.accountNumber).replace(/\s+/g, "").slice(-4)}` : "Not given", Boolean(b))}
                {opt("alipay", "支", ALI, "Alipay", a ? a.account : "Not given", Boolean(a))}
              </div>
              {v.lastMethod && <div style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>Last time this supplier was paid by {v.lastMethod === "alipay" ? "Alipay" : "bank transfer"}.</div>}
            </Step>

            {method === "bank" && b && (
              <Step n={2} title="Pay to this bank account">
                <Row k="Account holder" v={b.holder} />
                <Row k="Account number" v={b.accountNumber} isMono />
                <Row k="Bank" v={b.bankName} />
                {b.branchName && <Row k="Branch (开户支行)" v={b.branchName} />}
                {b.bankCode && <Row k="Bank code (联行号)" v={b.bankCode} isMono />}
                {b.accountType && <Row k="Account type" v={b.accountType === "personal" ? "Personal account" : "Company account"} copy={false} />}
                <div style={{ marginTop: 8 }}><CopyButton text={allBank} label="Copy all details" testId="copy-all-bank" /></div>
              </Step>
            )}
            {method === "alipay" && a && (
              <Step n={2} title="Pay with Alipay">
                <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
                  {a.qrUrl
                    ? <img data-testid="pay-qr" src={fileUrl(a.qrUrl)} alt="Alipay payment code" onClick={() => setZoom(true)} title="Click to make it bigger"
                        style={{ width: 190, height: 190, objectFit: "contain", borderRadius: 12, border: `1px solid ${C.line}`, background: "#fff", padding: 6, cursor: "zoom-in", flex: "none" }} />
                    : <div style={{ width: 190, height: 120, borderRadius: 12, border: `1px dashed ${C.lineStrong}`, display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 12, textAlign: "center", padding: 10 }}>No payment code: pay to the Alipay account</div>}
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5, marginBottom: 6 }}><b style={{ color: C.navy }}>Scan</b> the payment code with the Alipay app{a.qrUrl ? " (click it to make it bigger)" : ""}, <b style={{ color: C.navy }}>or</b> transfer to the account:</div>
                    <Row k="Alipay account" v={a.account} isMono />
                    <Row k="Real name" v={a.name} />
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>Check that the name Alipay shows is <b>{a.name}</b> before paying.</div>
                    {a.qrUrl && <a href={fileUrl(a.qrUrl)} download={`alipay-${v.supplierName}.png`} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 8, fontSize: 12, fontWeight: 800, color: C.navySoft }}>⬇ Download the code</a>}
                  </div>
                </div>
              </Step>
            )}

            <Step n={3} title="Proof of payment">
              <label style={{ display: "block", fontSize: 12, fontWeight: 800, color: C.navy, marginBottom: 6 }}>Payment reference <span style={{ color: C.muted, fontWeight: 600 }}>{method === "alipay" ? "(Alipay transaction number, 交易号)" : "(bank transfer number)"}</span></label>
              <input data-testid="pay-reference" value={ref} onChange={(e) => setRef(e.target.value)} placeholder={method === "alipay" ? "e.g. 2026120222001234567890" : "e.g. FT2612021234567"}
                style={{ ...body, width: "100%", boxSizing: "border-box", height: 38, border: `1px solid ${ref.trim() && !refOk ? C.red : C.line}`, borderRadius: 9, padding: "0 12px", fontSize: 13 }} />
              {ref.trim() && !refOk && <div style={{ fontSize: 11.5, color: C.redInk, marginTop: 4 }}>4 to 64 letters and digits (- _ / . allowed).</div>}
              <label style={{ display: "block", fontSize: 12, fontWeight: 800, color: C.navy, margin: "12px 0 6px" }}>Receipt photo or screenshot</label>
              <label data-testid="pay-receipt" style={{ display: "block", border: `2px ${receipt ? "solid" : "dashed"} ${receipt ? "#A7E0C2" : "#C9D3DC"}`, background: receipt ? "#F3FBF7" : "#FAFBFC", color: receipt ? C.gaugeInk : C.muted, borderRadius: 12, padding: 14, textAlign: "center", fontSize: 12.5, fontWeight: receipt ? 700 : 500, cursor: uploading ? "default" : "pointer" }}>
                {uploading ? "Uploading…" : receipt ? <>🧾 {receipt.name} · {Math.max(1, Math.round(receipt.size / 1024))} KB <span style={{ color: C.muted, fontWeight: 600 }}>(click to change)</span></> : "📎 Click to attach the receipt (a photo or a screenshot)"}
                <input type="file" accept="image/*" disabled={uploading} onChange={(e) => upload(e.target.files && e.target.files[0])} style={{ display: "none" }} />
              </label>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>Needed: the reference <b>or</b> the receipt (both is best). The supplier sees them in Finance.</div>
            </Step>
          </>)}
          {err && <div role="alert" style={{ background: C.redBg, color: C.redInk, borderRadius: 10, padding: "9px 12px", fontSize: 12.5, fontWeight: 700 }}>{err}</div>}
        </div>

        <div style={{ padding: "12px 18px", borderTop: `1px solid ${C.line}`, display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ flex: 1, fontSize: 12, color: C.muted }}>{canPay ? `Paid by ${method === "alipay" ? "Alipay" : "bank transfer"} · ${[ref.trim() ? "reference" : "", receipt ? "receipt" : ""].filter(Boolean).join(" + ")}` : v && !v.inBatch ? "Add the reference or the receipt to continue" : ""}</span>
          <button type="button" onClick={onClose} style={{ ...body, height: 36, padding: "0 14px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", color: C.navy, fontWeight: 800, cursor: "pointer" }}>Cancel</button>
          <button type="button" data-testid="pay-mark-paid" disabled={!canPay} onClick={pay}
            style={{ ...body, height: 36, padding: "0 16px", borderRadius: 9, border: 0, background: canPay ? C.gauge : "#E5E7EB", color: canPay ? "#fff" : "#9CA3AF", fontWeight: 800, cursor: canPay ? "pointer" : "default" }}>{busy ? "Saving…" : "✓ Mark as paid"}</button>
        </div>
      </aside>
      {zoom && a && a.qrUrl && (
        <div onClick={() => setZoom(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.82)", zIndex: 95, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, color: "#fff", cursor: "zoom-out" }}>
          <img src={fileUrl(a.qrUrl)} alt="Alipay payment code" style={{ width: "min(80vw, 440px)", height: "min(80vw, 440px)", objectFit: "contain", background: "#fff", borderRadius: 14, padding: 10 }} />
          <div style={{ ...body, fontSize: 13 }}>Scan with the Alipay app · click anywhere to close</div>
        </div>
      )}
    </>
  );
}
