import React, { useEffect, useRef, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";

// patch-sell-rules: Delivery Rules > Where suppliers sell (confirmed with the person via mockup): one rule per supplier country, a dropdown,
// and the buyer countries chosen in a list with tick boxes. A buyer in another country: the product is not shown, its page says
// "Not delivered to ...", and in the basket it stays greyed. A supplier country with no rule sells as before.
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", red: "#C0362C", redBg: "#FBE1DE", blue: "#1F4E9A", blueBg: "#E3ECFB", green: "#1E9D6B" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };

async function call(method, path, body, onSessionExpired) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && onSessionExpired) { onSessionExpired(); throw new Error("Your session has ended."); }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function sellRuleProblems(rules) {
  const out = [];
  const seen = new Set();
  rules.forEach((r, i) => {
    if (!r.fromCountry) out.push(`Rule ${i + 1}: choose the supplier country.`);
    else if (seen.has(r.fromCountry)) out.push(`Rule ${i + 1}: ${r.fromCountry} already has a rule.`);
    else if (!r.toIsos.length) out.push(`Rule ${i + 1}: choose at least one buyer country.`);
    if (r.fromCountry) seen.add(r.fromCountry);
  });
  return out;
}

function BuyerPicker({ value, onChange, countries, label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);
  const name = (iso) => (countries.find((c) => c.isoCode === iso) || {}).name || iso;
  const all = value.length === countries.length && countries.length > 0;
  const flip = (iso) => onChange(value.includes(iso) ? value.filter((x) => x !== iso) : countries.map((c) => c.isoCode).filter((c) => value.includes(c) || c === iso));
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <div role="button" tabIndex={0} aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((o) => !o); } }}
        style={{ ...font, minHeight: 42, border: `1px solid ${K.line}`, borderRadius: 10, padding: "6px 34px 6px 8px", display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center", cursor: "pointer", background: "#fff", position: "relative" }}>
        {value.length ? value.map((iso) => (
          <span key={iso} style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 12.5, fontWeight: 700, background: K.blueBg, color: K.blue, borderRadius: 999, padding: "3px 4px 3px 10px" }}>
            {name(iso)}
            <button type="button" aria-label={`Remove ${name(iso)}`} onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== iso)); }}
              style={{ border: "none", background: "none", color: K.blue, cursor: "pointer", fontSize: 14, lineHeight: 1, padding: "0 3px" }}>×</button>
          </span>
        )) : <span style={{ color: "#9AA1AB", fontSize: 14, paddingLeft: 4 }}>Choose countries…</span>}
        <span aria-hidden style={{ position: "absolute", right: 12, top: 11, color: K.muted }}>▾</span>
      </div>
      {open && (
        <div role="listbox" aria-multiselectable="true" style={{ position: "absolute", top: 46, left: 0, right: 0, zIndex: 20, background: "#fff", border: `1px solid ${K.line}`, borderRadius: 10, boxShadow: "0 12px 30px rgba(7,32,47,.18)", padding: 6, maxHeight: 280, overflow: "auto" }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 8px", fontSize: 13.5, fontWeight: 800, borderBottom: `1px solid ${K.line}`, cursor: "pointer" }}>
            <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : countries.map((c) => c.isoCode))} /> All countries
          </label>
          {countries.map((c) => (
            <label key={c.isoCode} style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 8px", fontSize: 13.5, cursor: "pointer" }}>
              <input type="checkbox" checked={value.includes(c.isoCode)} onChange={() => flip(c.isoCode)} /> {c.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function SellRulesCard({ countries = [], warehouseCountries = [], onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState(null);
  const [state, setState] = useState("");
  useEffect(() => {
    call("GET", "/delivery-rules/sell-rules", null, onSessionExpired)
      .then((d) => { const r = (d.rules || []).map(({ fromCountry, toIsos }) => ({ fromCountry, toIsos })); setRules(r); setSaved(JSON.stringify(r)); })
      .catch((e) => setErr(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rules) return err ? <div role="alert" style={{ ...font, color: K.red }}>{err}</div> : <div style={{ ...font, color: K.muted }}>Loading…</div>;
  // the supplier countries first (the countries your suppliers are in), then every other country
  const names = [...new Set([...warehouseCountries, ...countries.map((c) => c.name)])];
  const problems = sellRuleProblems(rules);
  const dirty = JSON.stringify(rules) !== saved;
  const set = (i, patch) => setRules((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const save = async () => {
    setState("Saving…"); setErr(null);
    try {
      const d = await call("PUT", "/delivery-rules/sell-rules", { rules }, onSessionExpired);
      const r = (d.rules || []).map(({ fromCountry, toIsos }) => ({ fromCountry, toIsos }));
      setRules(r); setSaved(JSON.stringify(r)); setState("Saved. Buyers see it within a minute.");
    } catch (e) { setErr(e.message); setState(""); }
  };
  return (
    <div style={{ ...font, maxWidth: 900, background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: "18px 20px" }}>
      <div style={{ fontSize: 18, fontWeight: 800, color: K.navy }}>Where suppliers sell</div>
      <div style={{ color: K.muted, fontSize: 13, margin: "4px 0 16px" }}>For each supplier country, choose the buyer countries. A supplier's products are shown and sold only to those countries. A supplier country with no rule sells as before.</div>
      {rules.length === 0 && <div style={{ fontSize: 13, color: K.muted, padding: "10px 0 14px" }}>No rules yet: every supplier sells as before.</div>}
      {rules.map((r, i) => (
        <div key={i} data-testid="sell-rule" style={{ border: `1px solid ${K.line}`, borderRadius: 12, padding: 14, marginBottom: 12, display: "grid", gridTemplateColumns: "minmax(180px, 240px) minmax(0, 1fr) 32px", gap: 14, alignItems: "start" }}>
          <div>
            <label htmlFor={`sell-from-${i}`} style={{ display: "block", fontSize: 11, fontWeight: 800, color: K.muted, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 6 }}>Supplier in</label>
            <select id={`sell-from-${i}`} value={r.fromCountry} onChange={(e) => set(i, { fromCountry: e.target.value })}
              style={{ ...font, width: "100%", minHeight: 42, border: `1px solid ${K.line}`, borderRadius: 10, padding: "0 10px", fontSize: 14, background: "#fff" }}>
              <option value="">Choose…</option>
              {names.map((n) => <option key={n} value={n} disabled={n !== r.fromCountry && rules.some((x) => x.fromCountry === n)}>{n}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: K.muted, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 6 }}>Sells to buyers in</div>
            <BuyerPicker value={r.toIsos} onChange={(toIsos) => set(i, { toIsos })} countries={countries} label={`Rule ${i + 1}: buyer countries`} />
          </div>
          <button type="button" aria-label={`Delete rule ${i + 1}`} onClick={() => setRules((rs) => rs.filter((_, k) => k !== i))}
            style={{ border: "none", background: "none", color: K.red, fontSize: 22, cursor: "pointer", marginTop: 22 }}>×</button>
        </div>
      ))}
      {dirty && problems.map((p) => <div key={p} role="alert" style={{ fontSize: 12.5, borderRadius: 9, padding: "8px 11px", marginBottom: 8, background: K.redBg, color: K.red }}>{p}</div>)}
      {err && <div role="alert" style={{ fontSize: 12.5, borderRadius: 9, padding: "8px 11px", marginBottom: 8, background: K.redBg, color: K.red }}>{err}</div>}
      <button type="button" data-testid="sell-add" onClick={() => setRules((rs) => [...rs, { fromCountry: "", toIsos: [] }])}
        style={{ ...font, border: `1px dashed ${K.blue}`, background: "#fff", color: K.blue, borderRadius: 10, padding: "9px 14px", fontWeight: 800, fontSize: 13.5, cursor: "pointer" }}>＋ Add rule</button>
      <button type="button" data-testid="sell-save" disabled={!dirty || problems.length > 0} onClick={save}
        style={{ ...font, display: "block", marginTop: 16, width: "100%", minHeight: 44, border: "none", borderRadius: 11, background: dirty && !problems.length ? K.green : "#D1D5DB", color: "#fff", fontWeight: 800, fontSize: 14, cursor: dirty && !problems.length ? "pointer" : "default" }}>Save</button>
      {state && <div style={{ fontSize: 12, color: K.muted, textAlign: "center", marginTop: 6 }}>{state}</div>}
      <div style={{ marginTop: 16, fontSize: 12.5, color: K.muted, lineHeight: 1.6, background: "#F7F8FA", borderRadius: 10, padding: "10px 12px" }}>
        <b style={{ color: K.ink }}>A buyer in a country that is not chosen:</b> the product is not shown to them, its page says "Not delivered to …", and an item already in their basket stays there greyed (change the address or remove it) instead of disappearing.<br />
        <b style={{ color: K.ink }}>The price</b> is worked out as before: a Chinese supplier with the China fees and shipping prices; a supplier selling in its own country with Local sales; a Saudi supplier to another country with Saudi → Gulf. A chosen country with no price set yet on its route shows "Not delivered" until its prices are set.
      </div>
    </div>
  );
}
