// patch-category-from-name: Admin › Products › Category words
// The words Leap learned from the categories chosen in "Add from a file" (delete a wrong one, or add one), and the built-in words whose
// part Leap's parts list doesn't have yet (add the part in Categories, and those words start working).
import React, { useEffect, useState } from "react";
import { body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function call(path, opts = {}) {
  const r = await fetch(`${API_BASE_URL}/supplier/admin/category-words${path}`, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}`, ...(opts.headers || {}) } });
  if (r.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

const cell = { padding: "9px 12px", borderBottom: "1px solid #E3E7EC", fontSize: 13, textAlign: "start", verticalAlign: "top" };
const head = { ...cell, fontSize: 11.5, color: "#6B7785", background: "#FAFBFC", textTransform: "uppercase", letterSpacing: ".04em" };

export default function CategoryWords({ onSessionExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [add, setAdd] = useState({ words: "", category: "", part: "" });
  const [busy, setBusy] = useState(false);
  const fail = (e) => { if (e instanceof SessionExpiredError) onSessionExpired && onSessionExpired(); else setError(e.message); };
  const load = () => call("").then(setData).catch(fail);
  useEffect(() => { load(); }, []);
  const cats = (data && data.catalog) || [];
  const del = async (w) => {
    setError(null);
    try { await call(`/${w.id}`, { method: "DELETE" }); setData((d) => ({ ...d, learned: d.learned.filter((x) => x.id !== w.id) })); } catch (e) { fail(e); }
  };
  const save = async () => {
    setError(null); setBusy(true);
    try { await call("", { method: "POST", body: JSON.stringify(add) }); setAdd({ words: "", category: "", part: "" }); await load(); } catch (e) { fail(e); }
    setBusy(false);
  };
  const shown = (data ? data.learned : []).filter((w) => !q.trim() || `${w.words} ${w.categoryName} ${w.part} ${w.by}`.toLowerCase().includes(q.trim().toLowerCase()));
  const catParts = (cats.find((c) => c.id === add.category) || {}).parts || [];
  const inp = { ...body, fontSize: 13, border: "1px solid #D5DBE2", borderRadius: 8, padding: "6px 8px" };

  return (
    <div style={{ padding: 24, display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 18, alignItems: "start", ...body }}>
      <div style={{ background: "#fff", border: "1px solid #E3E7EC", borderRadius: 14, overflow: "hidden" }}>
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #E3E7EC", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <b style={{ fontSize: 15 }}>Words Leap learned {data ? `(${data.learned.length})` : ""}</b>
          <span style={{ fontSize: 12.5, color: "#6B7785", flex: "1 1 240px" }}>From the categories chosen in "Add from a file". Used for the next files of every supplier. Delete a wrong one and it's no longer used.</span>
          <input aria-label="Search words" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...inp, width: 180 }} />
        </div>
        {error && <div role="alert" style={{ margin: 12, padding: "8px 12px", borderRadius: 10, background: "#FDECEC", color: "#A33", fontSize: 13 }}>{error}</div>}
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={head}>Words in the name</th><th style={head}>Category · Part</th><th style={head}>Learned from</th><th style={{ ...head, width: 80 }} /></tr></thead>
          <tbody>
            {!data && !error && <tr><td colSpan={4} style={{ ...cell, color: "#6B7785" }}>Loading…</td></tr>}
            {data && shown.length === 0 && <tr><td colSpan={4} style={{ ...cell, color: "#6B7785" }}>No learned words yet.</td></tr>}
            {shown.map((w) => (
              <tr key={w.id} data-testid="cw-row">
                <td style={{ ...cell, fontWeight: 700 }}>{w.words}</td>
                <td style={cell}>{w.categoryName} · {w.part}{!w.partExists && <div style={{ fontSize: 11.5, color: "#A33" }}>This part is no longer in Leap's list: not used</div>}</td>
                <td style={{ ...cell, color: "#6B7785" }}>{w.by}{w.updatedAt ? ` · ${new Date(w.updatedAt).toLocaleDateString()}` : ""}</td>
                <td style={cell}><button type="button" data-testid="cw-delete" onClick={() => del(w)} style={{ ...body, border: 0, background: "none", color: "#A33", cursor: "pointer", fontSize: 13 }}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: "grid", gap: 14 }}>
        <div style={{ background: "#fff", border: "1px dashed #2FA865", borderRadius: 14, padding: 14 }}>
          <b style={{ fontSize: 14 }}>Add a word</b>
          <div style={{ fontSize: 12.5, color: "#6B7785", margin: "4px 0 10px" }}>An admin's word is never changed by a supplier's choice.</div>
          <div style={{ display: "grid", gap: 8 }}>
            <input aria-label="Words" placeholder="e.g. 日行灯饰条" value={add.words} onChange={(e) => setAdd({ ...add, words: e.target.value })} style={inp} />
            <select aria-label="Category" value={add.category} onChange={(e) => setAdd({ ...add, category: e.target.value, part: "" })} style={inp}>
              <option value="">— category —</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
            </select>
            <select aria-label="Part" value={add.part} disabled={!add.category} onChange={(e) => setAdd({ ...add, part: e.target.value })} style={inp}>
              <option value="">— part —</option>
              {catParts.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <button type="button" disabled={busy || add.words.trim().length < 2 || !add.part} onClick={save}
              style={{ ...body, fontWeight: 800, border: 0, borderRadius: 10, padding: "8px 14px", background: "#F9B317", color: "#14202B", cursor: "pointer", opacity: busy || add.words.trim().length < 2 || !add.part ? 0.5 : 1 }}>Save</button>
          </div>
        </div>
        <div style={{ background: "#fff", border: "1px solid #E3E7EC", borderRadius: 14, padding: 14 }}>
          <b style={{ fontSize: 14 }}>Parts not in Leap yet {data ? `(${data.missingParts.length})` : ""}</b>
          <div style={{ fontSize: 12.5, color: "#6B7785", margin: "4px 0 8px" }}>Leap's built-in Chinese words point to these parts, but your parts list doesn't have them, so the words aren't used. Add the part in Categories to use them.</div>
          <div style={{ display: "grid", gap: 6, maxHeight: 360, overflow: "auto" }}>
            {data && data.missingParts.length === 0 && <span style={{ fontSize: 12.5, color: "#1F8A4C" }}>✓ Every word's part is in Leap's list.</span>}
            {data && data.missingParts.map((m) => <div key={m.part} data-testid="cw-missing" style={{ fontSize: 12.5 }}><b>{m.part}</b> <span style={{ color: "#6B7785" }}>· {m.words.join(", ")}</span></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
