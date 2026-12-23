import React, { useState } from "react";

// patch-fee-by-country (confirmed with the person via mockup): under a fee, "＋ Different for a supplier country" gives that country's suppliers
// their own value (e.g. Leap Platform Fee 30% for everyone, 40% for Saudi suppliers). Each country is a chip with its value and ×. Every other
// supplier country uses the fee's main value. Only percentage and flat fees (shipping depends on the supplier's country through Delivery Rules).
const K = { blue: "#1F4E9A", blueBg: "#E3ECFB", green: "#1E9D6B", greenBg: "#F1FBF6", muted: "#636B78", line: "#BFD0EE", red: "#C0362C" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };

export function FeeByCountry({ fee, countries = [], onSave }) {
  const [err, setErr] = useState(null);
  if (fee.type !== "percentage" && fee.type !== "flat") return null;
  const by = fee.byCountry || {};
  const keys = Object.keys(by);
  const unit = fee.type === "percentage" ? "%" : "¥";
  const name = (iso) => (countries.find((c) => c.isoCode === iso) || {}).name || iso;
  const free = countries.filter((c) => !keys.includes(c.isoCode));
  const save = async (next) => {
    setErr(null);
    try { await onSave(next); } catch (e) { setErr(e.message); }
  };
  const setOne = (iso, raw) => {
    const n = Number(raw);
    if (raw === "" || !Number.isFinite(n) || n < 0 || (fee.type === "percentage" && n > 100)) { setErr(`${name(iso)}: ${fee.type === "percentage" ? "between 0 and 100" : "0 or more"}`); return; }
    if (n !== by[iso]) save({ ...by, [iso]: n });
  };
  return (
    <div data-testid="fee-by-country" style={{ ...font, flexBasis: "100%", marginLeft: 52, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
      {keys.map((iso) => (
        <span key={iso} data-testid="fee-country-chip" style={{ display: "inline-flex", alignItems: "center", gap: 6, background: K.blueBg, color: K.blue, borderRadius: 999, padding: "3px 4px 3px 11px", fontWeight: 700, fontSize: 12 }}>
          {name(iso)}
          <input type="number" step="0.01" aria-label={`${fee.name} for ${name(iso)} suppliers`} defaultValue={by[iso]} key={`${iso}-${by[iso]}`}
            onBlur={(e) => setOne(iso, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            style={{ ...font, width: 62, border: `1px solid ${K.line}`, borderRadius: 7, padding: "3px 6px", fontSize: 12 }} />
          {unit}
          <button type="button" aria-label={`Remove ${name(iso)} from ${fee.name}`} onClick={() => { const n = { ...by }; delete n[iso]; save(n); }}
            style={{ border: "none", background: "none", color: K.blue, cursor: "pointer", fontSize: 15, padding: "0 4px" }}>×</button>
        </span>
      ))}
      {free.length > 0 && (
        <label style={{ display: "inline-flex", alignItems: "center", gap: 5, border: `1px dashed ${K.blue}`, color: K.blue, background: "#fff", borderRadius: 999, padding: "3px 10px", fontWeight: 800, fontSize: 12 }}>
          ＋ Different for
          <select aria-label={`${fee.name}: different for a supplier country`} value="" onChange={(e) => { if (e.target.value) save({ ...by, [e.target.value]: fee.value }); }}
            style={{ ...font, fontSize: 12, border: "1px solid #E4E6EA", borderRadius: 7, padding: "2px 4px" }}>
            <option value="">a supplier country…</option>
            {free.map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}
          </select>
        </label>
      )}
      {keys.length > 0 && <span style={{ fontSize: 11.5, color: K.muted }}>· every other supplier country: {fee.value} {unit}</span>}
      {err && <span role="alert" style={{ fontSize: 11.5, color: K.red, fontWeight: 700 }}>{err}</span>}
    </div>
  );
}
