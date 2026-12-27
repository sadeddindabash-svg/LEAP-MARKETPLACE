// patch-fast-delivery: Delivery Rules › "⚡ Faster delivery for heavy parts" (design C, confirmed with the person via mockup).
// Parts whose fee weight is from_kg to to_kg can choose the rule of a lighter weight band (its price per kg × the part's weight, and its days).
// The buyer pays only the shipping difference. The band is stored as a weight inside it (asKg, its middle).
import React, { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { C, body } from "./theme";
import { getStoredToken, SessionExpiredError, fetchFastDeliverySettings, saveFastDeliverySettings } from "./auth";

export default function FastDeliveryCard({ rules, onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    fetchFastDeliverySettings(getStoredToken()).then((s) => { setSaved(s); setDraft(s); })
      .catch((err) => { if (err instanceof SessionExpiredError && onSessionExpired) onSessionExpired(); else setMsg({ bad: true, text: err.message }); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return null;
  // the weight bands lighter than the parts it is offered for (each band once)
  const bands = [];
  for (const r of rules || []) {
    if (r.maxWeightKg == null || r.maxWeightKg > Number(draft.fromKg)) continue;
    const lo = r.minWeightKg == null ? 0 : Number(r.minWeightKg);
    const key = `${lo}-${r.maxWeightKg}`;
    if (!bands.some((b) => b.key === key)) bands.push({ key, lo, hi: Number(r.maxWeightKg), mid: Math.round(((lo + Number(r.maxWeightKg)) / 2) * 100) / 100, method: r.methodName });
  }
  bands.sort((a, b) => b.hi - a.hi);
  const chosen = bands.find((b) => draft.asKg > b.lo && draft.asKg <= b.hi);
  const changed = JSON.stringify([draft.enabled, Number(draft.fromKg), Number(draft.toKg), Number(draft.asKg)]) !== JSON.stringify([saved.enabled, Number(saved.fromKg), Number(saved.toKg), Number(saved.asKg)]);
  const save = async () => {
    setBusy(true); setMsg(null);
    try { const s = await saveFastDeliverySettings(getStoredToken(), { enabled: draft.enabled, fromKg: Number(draft.fromKg), toKg: Number(draft.toKg), asKg: Number(draft.asKg) }); setSaved(s); setDraft(s); setMsg({ text: "Saved." }); }
    catch (err) { if (err instanceof SessionExpiredError && onSessionExpired) return onSessionExpired(); setMsg({ bad: true, text: err.message }); }
    finally { setBusy(false); }
  };
  const chip = (on, label, onClick, key) => (
    <button key={key} type="button" aria-pressed={on} onClick={onClick} style={{ ...body, fontSize: 12.5, fontWeight: 800, borderRadius: 999, padding: "6px 13px", cursor: "pointer", border: `1px solid ${on ? C.navy : C.lineStrong}`, background: on ? C.navy : "#fff", color: on ? "#fff" : C.ink }}>{label}</button>
  );
  const num = (k) => <input type="number" min={1} step="0.5" aria-label={`Faster delivery ${k}`} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} style={{ ...body, width: 66, height: 34, boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "0 9px", fontWeight: 800, fontSize: 13 }} />;
  const row = (label, content) => (
    <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 12, alignItems: "center", padding: "10px 0", borderTop: `1px dashed ${C.line}` }}>
      <span style={{ ...body, fontSize: 13, fontWeight: 800, color: C.ink }}>{label}</span><div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{content}</div>
    </div>
  );
  return (
    <div data-testid="fast-delivery-card" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14, boxShadow: "0 2px 8px rgba(11,49,70,0.06)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: C.goldTint, display: "grid", placeItems: "center" }}><Zap size={16} color={C.amberInk} /></span>
        <b style={{ ...body, fontSize: 15, color: C.navy }}>Faster delivery for heavy parts</b>
        <span style={{ ...body, fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: saved.enabled ? C.gaugeBg : C.surfaceHigh, color: saved.enabled ? C.gaugeInk : C.muted }}>{saved.enabled ? "● On" : "Off"}</span>
      </div>
      <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 6 }}>On the product page and in the basket, heavy parts get a "⚡ Faster delivery" switch. The buyer pays only the shipping difference; the hub sees the faster rule's shipping method.</div>
      {row("Offer it", [chip(draft.enabled, "On", () => setDraft({ ...draft, enabled: true }), "on"), chip(!draft.enabled, "Off", () => setDraft({ ...draft, enabled: false }), "off")])}
      {row("For parts weighing", <>{num("fromKg")} to {num("toKg")} kg <span style={{ ...body, fontSize: 12, color: C.muted }}>fee weight</span></>)}
      {row("Use the rule of", bands.length === 0
        ? <span style={{ ...body, fontSize: 12.5, color: C.red }}>No rule for a lighter weight band yet (add one, e.g. 10–20 kg).</span>
        : <>{bands.map((b) => chip(chosen && chosen.key === b.key, `${b.lo}–${b.hi} kg${b.method ? ` · ${b.method}` : ""}`, () => setDraft({ ...draft, asKg: b.mid }), b.key))}<span style={{ ...body, fontSize: 12, color: C.muted }}>its price per kg × the part's weight, and its days, for the buyer's country</span></>)}
      {row("The buyer pays", <span style={{ ...body, fontSize: 13 }}>only the shipping difference <span style={{ color: C.muted, fontSize: 12 }}>(no platform fee on it). Not shown when that rule is not faster or has no price.</span></span>)}
      <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-end", marginTop: 8 }}>
        {msg && <span role={msg.bad ? "alert" : "status"} style={{ ...body, fontSize: 12.5, color: msg.bad ? C.red : C.gaugeInk, marginInlineEnd: "auto" }}>{msg.text}</span>}
        <button type="button" data-testid="fast-delivery-save" disabled={!changed || busy} onClick={save} style={{ ...body, fontSize: 13, fontWeight: 800, border: "none", borderRadius: 10, padding: "9px 16px", background: changed ? C.signal : C.surfaceHigh, color: changed ? C.onSignal : C.muted, cursor: changed ? "pointer" : "default" }}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}
