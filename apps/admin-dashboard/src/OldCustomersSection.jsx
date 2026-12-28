// patch-old-customers: Settings > Old LEAP customers (the owner only; design confirmed with the person via mockup). The old website's contact export
// (.xlsx) is checked first (nothing saved), then imported: only people with email, phone, name and an address; each becomes a buyer account with NO
// password and up to 3 addresses marked "From old LEAP". Nobody is emailed: a customer who signs in with the same email gets a link to set a password.
import React, { useEffect, useRef, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";

const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", gold: "#F9B317", green: "#0E5C40", red: "#C0362C" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };
const btn = (kind) => ({ ...font, minHeight: 38, padding: "0 16px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer",
  border: kind === "ghost" ? `1px solid ${K.line}` : "none", background: kind === "go" ? "#1F9D63" : kind === "ink" ? K.navy : "#fff", color: kind === "ghost" ? K.ink : "#fff" });
const num = (n) => Number(n || 0).toLocaleString("en-US");
const REASONS = [["bot", "Google test shopper (…joonix.net)"], ["noEmail", "No email"], ["noPhone", "No phone"], ["noAddress", "No address (no street and no city)"], ["notValid", "Email or phone not valid"], ["noName", "No name"]];

async function post(path, file, extra, onSessionExpired) {
  const fd = new FormData(); fd.append("file", file);
  Object.entries(extra || {}).forEach(([k, v]) => fd.append(k, v));
  const r = await fetch(`${API_BASE_URL}${path}`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}` }, body: fd });
  if (r.status === 401) { onSessionExpired && onSessionExpired(); throw new Error("Your session has ended."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
  return d;
}
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export default function OldCustomersSection({ onSessionExpired }) {
  const [file, setFile] = useState(null);
  const [prev, setPrev] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState(null);
  const [status, setStatus] = useState(null);
  const [copied, setCopied] = useState(false);
  const input = useRef(null);
  const loadStatus = () => fetch(`${API_BASE_URL}/admin/old-customers/status`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
    .then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => setStatus(null));
  useEffect(() => { loadStatus(); }, []);
  const choose = async (f) => {
    if (!f) return;
    setFile(f); setPrev(null); setDone(null); setErr(null); setAgree(false); setBusy("Checking the file…");
    try { setPrev(await post("/admin/old-customers/preview", f, null, onSessionExpired)); } catch (e) { setErr(e.message); } finally { setBusy(null); }
  };
  const doImport = async () => {
    setBusy("Importing…"); setErr(null);
    try { setDone(await post("/admin/old-customers/import", file, { confirm: "yes" }, onSessionExpired)); loadStatus(); } catch (e) { setErr(e.message); } finally { setBusy(null); }
  };
  const copyLeftOut = async () => {
    const rows = [["Row", "Why", "Name", "Email", "Phone"], ...prev.leftOut.map((x) => [x.row, x.why, x.name, x.email, x.phone])];
    try { await navigator.clipboard.writeText(rows.map((r) => r.map(csvCell).join(",")).join("\n")); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setErr("Could not copy: your browser blocked it."); }
  };
  const s = prev && prev.summary;
  const tile = (n, l, big) => (
    <div style={{ borderRadius: 12, padding: 12, border: `1px solid ${big ? K.navy : K.line}`, background: big ? K.navy : "#fff" }}>
      <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1, color: big ? K.gold : K.ink }}>{n}</div>
      <div style={{ fontSize: 12, color: big ? "#B9C8D3" : K.muted }}>{l}</div>
    </div>
  );
  const bar = (label, n, of, green) => (
    <div key={label} style={{ display: "grid", gridTemplateColumns: "minmax(0,230px) minmax(0,1fr) 60px", gap: 10, alignItems: "center", fontSize: 12.5 }}>
      <span>{label}</span>
      <span style={{ height: 12, borderRadius: 999, background: "#EEF1F5", overflow: "hidden" }}><i style={{ display: "block", height: "100%", width: `${of ? Math.max(1, (n / of) * 100) : 0}%`, background: green ? "#7BC79E" : "#E0A9A3", borderRadius: 999 }} /></span>
      <b style={{ textAlign: "end" }}>{num(n)}</b>
    </div>
  );
  const h3 = { fontSize: 15, margin: "18px 0 8px" };
  const countries = s ? Object.entries(s.byCountry).sort((a, b) => b[1] - a[1]) : [];
  const top = countries.slice(0, 7); const other = countries.slice(7).reduce((t, [, n]) => t + n, 0);
  return (
    <div data-testid="old-customers" style={{ ...font, width: "100%", background: "#fff", borderRadius: 16, padding: 18, border: `1px solid ${K.line}` }}>
      {status && status.imported > 0 && (
        <div data-testid="old-customers-status" style={{ marginBottom: 12, padding: "10px 12px", borderRadius: 10, background: "#F4F8FD", border: "1px solid #BFD3EA", fontSize: 13 }}>
          <b>{num(status.imported)}</b> old customers in LEAP · <b>{num(status.setPassword)}</b> came back and set a password · <b>{num(status.confirmedAddress)}</b> confirmed their address
        </div>
      )}
      <div style={{ fontSize: 13, color: K.muted, maxWidth: 760 }}>
        Upload the contact export of the old website (Odoo <b>Contact (res.partner)</b>, .xlsx). Only customers with <b>email, phone, name and an address</b> are kept.
        No orders, no garage and no passwords: a customer who signs in with the same email gets a link to set a new password. Nobody is emailed by the import.
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", border: `1px solid ${K.line}`, borderRadius: 12, padding: 12, marginTop: 12, background: "#FAFBFC" }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: "#E7F5EC", color: "#1F8A4C", display: "grid", placeItems: "center", fontWeight: 800 }}>XLS</div>
        <div style={{ minWidth: 0 }}><b>{file ? file.name : "No file chosen"}</b>{s && <div style={{ fontSize: 12, color: K.muted }}>{num(s.rows)} rows</div>}</div>
        <input ref={input} type="file" accept=".xlsx" hidden data-testid="old-customers-file" onChange={(e) => { choose(e.target.files && e.target.files[0]); e.target.value = ""; }} />
        <button type="button" style={{ ...btn(file ? "ghost" : "ink"), marginLeft: "auto" }} disabled={Boolean(busy)} onClick={() => input.current && input.current.click()}>{file ? "Choose another file" : "Choose the .xlsx file"}</button>
      </div>
      {busy && <div role="status" style={{ marginTop: 10, fontSize: 13, color: K.muted }}>{busy}</div>}
      {err && <div role="alert" style={{ marginTop: 10, fontSize: 13, color: K.red, fontWeight: 700 }}>{err}</div>}
      {s && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginTop: 14 }}>
            {tile(num(s.rows), "rows in the file")}
            {tile(num(s.rowsWithAll4), "rows with all 4: email, phone, name, address")}
            {tile(`−${num(s.merged)}`, `the same email again: merged into one customer (${num(s.withSeveralAddresses)} people get 2 or 3 addresses)`)}
            {s.alreadyHere > 0 && tile(`−${num(s.alreadyHere)}`, "already have an account in the new LEAP: left as they are")}
            {tile(num(s.toImport), "customers to import", true)}
          </div>
          <h3 style={h3}>Left out (each row counted once)</h3>
          <div style={{ display: "grid", gap: 6 }}>{REASONS.filter(([k]) => s.leftOut[k]).map(([k, l]) => bar(l, s.leftOut[k], s.rows))}</div>
          <h3 style={h3}>Where they are</h3>
          <div style={{ display: "grid", gap: 6 }}>{top.map(([c, n]) => bar(c, n, s.customers, true))}{other > 0 && bar("Other countries", other, s.customers, true)}</div>
          <h3 style={h3}>How each customer is saved</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "#2b3440", display: "grid", gap: 3 }}>
            <li><b>Phone</b> made international: the address's country gives the code ({num(s.phoneCodeAdded)} had none, e.g. 05… in Saudi Arabia → +9665…).</li>
            <li><b>Name</b> as written; "Company, Person" → the person, the company kept as a note ({num(s.withCompany)}).</li>
            <li><b>Address</b> into the address book, marked "From old LEAP · please check"; the first is the main one. The address book holds 3{s.addressesCut ? ` (${num(s.addressesCut)} people had more: the first 3 are kept)` : ""}.</li>
            {s.checkEmail > 0 && <li><b>{num(s.checkEmail)}</b> email(s) look like typos (…@gmail.con): kept, marked "check email"; a link can't reach them.</li>}
            <li><b>No password</b>: the account opens only when its owner proves the email with the emailed link and sets a new one.</li>
          </ul>
          <h3 style={h3}>Preview (the first {prev.sample.length})</h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead><tr>{["Name", "Email", "Phone", "Address", "Note"].map((h) => <th key={h} style={{ textAlign: "start", padding: "8px 10px", background: "#F7F9FB", color: K.muted, fontSize: 11.5, borderBottom: `1px solid ${K.line}` }}>{h}</th>)}</tr></thead>
              <tbody>{prev.sample.map((c) => (
                <tr key={c.email}>
                  <td style={{ padding: "8px 10px", borderBottom: `1px solid ${K.line}` }}>{c.name}{c.company && <div style={{ fontSize: 11.5, color: K.muted }}>{c.company}</div>}</td>
                  <td style={{ padding: "8px 10px", borderBottom: `1px solid ${K.line}` }}>{c.email}</td>
                  <td style={{ padding: "8px 10px", borderBottom: `1px solid ${K.line}`, whiteSpace: "nowrap" }} dir="ltr">{c.phone}</td>
                  <td style={{ padding: "8px 10px", borderBottom: `1px solid ${K.line}` }}>{[c.address.street, c.address.city, c.address.state, c.address.country].filter(Boolean).join(", ")}{c.addresses > 1 && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: "#4B5563", background: "#EEF1F5", borderRadius: 999, padding: "1px 8px" }}>+{c.addresses - 1} more</span>}</td>
                  <td style={{ padding: "8px 10px", borderBottom: `1px solid ${K.line}` }}>{c.checkEmail ? <span style={{ fontSize: 11, fontWeight: 800, color: "#8A5A00", background: "#FEF1D6", borderRadius: 999, padding: "1px 8px" }}>check email</span> : c.mergedRows > 1 ? <span style={{ fontSize: 11, fontWeight: 800, color: "#1F4E9A", background: "#E3ECFB", borderRadius: 999, padding: "1px 8px" }}>{c.mergedRows} rows merged</span> : null}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {!done && (
            <>
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, marginTop: 12 }}>
                <input type="checkbox" data-testid="old-customers-agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2 }} />
                I confirm LEAP may move these customers' details to the new platform for their accounts, and the privacy policy says so.
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <button type="button" style={btn("ghost")} onClick={copyLeftOut} disabled={!prev.leftOut.length}>{copied ? "✓ Copied" : `Copy the ${num(prev.leftOut.length)} left-out rows (CSV)`}</button>
                <button type="button" data-testid="old-customers-import" style={{ ...btn("go"), marginLeft: "auto", opacity: !agree || busy || !s.toImport ? 0.45 : 1 }} disabled={!agree || Boolean(busy) || !s.toImport} onClick={doImport}>Import {num(s.toImport)} customers</button>
              </div>
            </>
          )}
          {done && (
            <div data-testid="old-customers-done" style={{ marginTop: 12, borderRadius: 12, background: "#F1FBF5", border: "1px solid #B7E3CC", padding: 12, color: K.green, fontWeight: 700 }}>
              ✓ {num(done.created)} customers imported with {num(done.addresses)} addresses{done.alreadyHere ? ` (${num(done.alreadyHere)} already had an account and were left as they are)` : ""}. Nobody was emailed.
            </div>
          )}
        </>
      )}
    </div>
  );
}
