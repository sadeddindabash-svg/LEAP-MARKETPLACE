import React, { useEffect, useMemo, useState } from "react";
import { C, body } from "./theme";
import { decideFlag, fetchFlagRules, saveFlagRules, SessionExpiredError, getStoredToken } from "./auth";

/**
 * patch-flags-simple: the admin's side of a hub flag.
 *   FlagDecisionCard  one decision, filled in from the supplier's answer: verdict, what the buyer gets, the part, who pays (a note for the
 *                     supplier when Leap decides differently). The rest follows by itself (see services/api/src/modules/faultCases/decide.js).
 *   FlagRulesCard     Flagged > Rules: how long the supplier has, what happens without an answer, whether a "yes" is carried out at once,
 *                     cheap parts discarded at the hub, what the admin is told (the "rules as a flow" layout of Orders > Rules).
 */
const usd = (n) => `$${Number(n || 0).toFixed(2)}`;
const chip = (on, tone) => ({
  ...body, minHeight: 36, padding: "0 13px", borderRadius: 999, fontSize: 12.5, fontWeight: 800, cursor: "pointer",
  border: `1px solid ${on ? (tone === "red" ? C.red : tone === "green" ? C.gauge : C.ink) : "#CFD4DB"}`,
  background: on ? (tone === "red" ? C.red : tone === "green" ? C.gauge : C.ink) : "#fff", color: on ? "#fff" : C.ink,
});
const field = { ...body, minHeight: 38, border: "1px solid #CFD4DB", borderRadius: 8, padding: "0 10px", fontSize: 13.5, boxSizing: "border-box" };
const label = { ...body, width: 120, fontSize: 12, fontWeight: 800, color: C.muted, flexShrink: 0 };
const PART = { back: "Back to supplier", discard: "Discard at hub", keep: "Keep at hub" };

/** What the supplier said, in words. */
export function supplierSaid(s) {
  if (!s.supplierAnswer) return null;
  if (s.supplierAnswer === "decline") return { tone: "red", text: `Not a fault${s.supplierAnswerNote ? `: “${s.supplierAnswerNote}”` : ""}` };
  const c = s.supplierChoice;
  if (!c) return { tone: "green", text: "Accepts the return" };
  return { tone: "green", text: `Yes, a fault · ${c.part === "back" ? "send it back to them" : "discard at the hub"} · ${c.buyer === "replace" ? `a replacement by ${c.eta}` : "refund the buyer"}` };
}

export function FlagDecisionCard({ shipment: s, onDone, onSessionExpired }) {
  const said = supplierSaid(s);
  const ch = s.supplierChoice;
  const cheap = s.cheapDiscardUsd > 0 && s.partValue > 0 && s.partValue < s.cheapDiscardUsd;
  const start = useMemo(() => ({
    verdict: "fault",
    buyer: ch && ch.buyer === "replace" ? "replace" : "refund",
    part: ch ? ch.part : cheap ? "discard" : "back",
    pays: "supplier",
  }), [s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [d, setD] = useState(start);
  const [amount, setAmount] = useState(String(s.partValue || ""));
  const [eta, setEta] = useState(ch && ch.eta ? ch.eta : "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const fault = d.verdict === "fault";
  const differs = s.supplierAnswer === "decline" ? fault
    : s.supplierAnswer === "accept" ? (!fault || (ch && (ch.buyer !== (d.buyer === "replace" ? "replace" : "refund") || ch.part !== d.part)))
    : false;
  const noteMissing = differs && note.trim().length < 3;
  const etaMissing = fault && d.buyer === "replace" && !/^\d{4}-\d{2}-\d{2}$/.test(eta);
  const amountBad = fault && d.buyer === "part" && !(Number(amount) > 0);
  const then = !fault
    ? ["The hub carries on from where it stopped", "The buyer is told no problem was found", "The supplier is told"]
    : [
      d.part === "back" ? "The hub is told to send the part back to the supplier" : d.part === "discard" ? "The hub is told to discard the part (with a photo)" : "The part stays at the hub: nothing to send",
      d.buyer === "replace" ? `A free replacement order is made; the supplier ships it by ${eta || "the date"}` : d.buyer === "refund" ? `The refund (${usd(s.partValue)}, less any discount) goes to Financial › Refunds` : `${usd(amount)} goes to Financial › Refunds`,
      d.pays === "leap" ? "The supplier is paid for the original order in their next payout" : "The supplier is not paid for these parts",
      "The case closes by itself when the part is handled and the buyer is settled",
    ];
  const submit = async () => {
    setSaving(true); setError(null);
    try {
      const res = await decideFlag(getStoredToken(), s.id, fault
        ? { verdict: "fault", buyer: d.buyer, part: d.part, pays: d.pays, eta: d.buyer === "replace" ? eta : undefined, refundAmount: d.buyer === "part" ? Number(amount) : undefined, note: note.trim() || undefined }
        : { verdict: "ok", note: note.trim() || undefined });
      onDone(fault ? `Decided: ${s.orderId} is a fault.${res.replacementOrderId ? ` Replacement order ${res.replacementOrderId} created.` : " The refund is in Financial › Refunds."} The hub and the supplier have been told.` : `Decided: no fault. ${s.orderId} goes back to the hub's normal steps.`);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  const row = (name, content) => <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: "9px 0", borderTop: "1px dashed #E4E6EA" }}><span style={label}>{name}</span>{content}</div>;
  return (
    <div data-testid="flag-decision" style={{ marginTop: 12, padding: 14, borderRadius: 12, border: `1px solid ${C.line}`, background: "#FCFCFD" }}>
      {said ? (
        <div style={{ ...body, fontSize: 13, borderRadius: 10, padding: "9px 12px", marginBottom: 6, background: said.tone === "red" ? C.redBg : C.gaugeBg, color: said.tone === "red" ? C.redInk : C.gaugeInk }}><b>Supplier's answer:</b> {said.text}</div>
      ) : (
        <div style={{ ...body, fontSize: 12.5, color: C.amberInk, background: C.amberBg, borderRadius: 10, padding: "9px 12px", marginBottom: 6 }}>
          The supplier has not answered yet{s.answerDueAt ? ` (time is up ${new Date(s.answerDueAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})` : ""}. You can decide now, or wait.
        </div>
      )}
      {row("Verdict", <><button type="button" aria-pressed={fault} onClick={() => set("verdict", "fault")} style={chip(fault, "red")}>Fault</button><button type="button" aria-pressed={!fault} onClick={() => set("verdict", "ok")} style={chip(!fault, "green")}>No fault · carry on</button></>)}
      {fault && row("The buyer gets", <>
        {[["replace", "Replacement"], ["refund", "Full refund"], ["part", "Part refund"]].map(([v, t]) => <button key={v} type="button" aria-pressed={d.buyer === v} onClick={() => set("buyer", v)} style={chip(d.buyer === v)}>{t}</button>)}
        {d.buyer === "replace" && <label style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700 }}>Ship by <input type="date" value={eta} onChange={(e) => setEta(e.target.value)} style={field} /></label>}
        {d.buyer === "part" && <label style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700 }}>$ <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ ...field, width: 110 }} /></label>}
      </>)}
      {fault && row("The part", <>
        {Object.entries(PART).map(([v, t]) => <button key={v} type="button" aria-pressed={d.part === v} onClick={() => set("part", v)} style={chip(d.part === v)}>{t}</button>)}
        {cheap && <span style={{ ...body, fontSize: 11.5, color: C.muted }}>worth {usd(s.partValue)}, under your {usd(s.cheapDiscardUsd)} limit</span>}
      </>)}
      {fault && row("Who pays", <>{[["supplier", "Supplier"], ["leap", "Leap"]].map(([v, t]) => <button key={v} type="button" aria-pressed={d.pays === v} onClick={() => set("pays", v)} style={chip(d.pays === v)}>{t}</button>)}</>)}
      {differs && row("Note to supplier", <input aria-label="Note to supplier" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Why you decided differently (required: the supplier sees it)" style={{ ...field, flex: 1, minWidth: 220 }} />)}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
        <button type="button" disabled={saving || noteMissing || etaMissing || amountBad} onClick={submit}
          style={{ ...body, minHeight: 42, padding: "0 18px", borderRadius: 10, border: "none", fontSize: 13.5, fontWeight: 800, cursor: saving || noteMissing || etaMissing || amountBad ? "default" : "pointer", background: saving || noteMissing || etaMissing || amountBad ? "#D1D5DB" : C.signal, color: C.onSignal }}>
          {saving ? "Saving…" : "Confirm decision"}
        </button>
        <span style={{ ...body, fontSize: 12, color: differs ? C.amberInk : C.muted, fontWeight: differs ? 800 : 500 }}>{!s.supplierAnswer ? "" : differs ? "Different from the supplier's answer" : "Same as the supplier's answer"}</span>
      </div>
      <div style={{ ...body, fontSize: 12.5, marginTop: 10 }}><b>Then, by itself:</b>
        <ul style={{ margin: "4px 0 0", paddingLeft: 18, color: C.muted }}>{then.map((t) => <li key={t}>{t}</li>)}</ul>
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 8, padding: "8px 10px", marginTop: 10 }}>{error}</div>}
    </div>
  );
}

const RULE_TEXT = {
  noans: { ask: "No answer: the flag waits for you.", fault_refund: "No answer: it counts as a fault, the supplier pays and the buyer is refunded." },
  agree: { auto: "The supplier agrees: their choice is carried out at once, without you.", ask: "The supplier agrees: you confirm first." },
  tell: { every: "You are told about every automatic decision.", daily: "A summary every day at 10:00 (Riyadh); failures at once.", fail: "Only failures are sent to you." },
};

export function FlagRulesCard({ onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [r, setR] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetchFlagRules(getStoredToken()).then((x) => { setSaved(x); setR(x); }).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <div style={{ ...body, padding: 24, color: error ? C.red : C.muted, fontSize: 13 }}>{error || "Loading…"}</div>;
  const set = (k, v) => setR((x) => ({ ...x, [k]: v }));
  const changed = JSON.stringify({ ...r, updatedAt: null }) !== JSON.stringify({ ...saved, updatedAt: null });
  const save = async () => {
    setSaving(true); setError(null);
    try { const x = await saveFlagRules(getStoredToken(), { answerHours: Number(r.answerHours), onNoAnswer: r.onNoAnswer, onAgree: r.onAgree, cheapDiscardUsd: Number(r.cheapDiscardUsd), tell: r.tell }); setSaved(x); setR(x); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); }
    finally { setSaving(false); }
  };
  const step = (n, title, sub, children) => (
    <div style={{ display: "flex", gap: 12 }}>
      <span style={{ width: 28, height: 28, borderRadius: "50%", background: C.navy, color: C.signal, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12.5, fontWeight: 800, flexShrink: 0, ...body }}>{n}</span>
      <div style={{ flex: 1, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "12px 14px" }}>
        <div style={{ ...body, fontWeight: 800, fontSize: 14, color: C.ink }}>{title}</div>
        <div style={{ ...body, fontSize: 12.5, color: C.muted, margin: "2px 0 6px" }}>{sub}</div>
        {children}
      </div>
    </div>
  );
  const ctl = (name, content) => <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", padding: "7px 0", borderTop: "1px dashed #E4E6EA", ...body, fontSize: 13 }}><span style={{ width: 210, fontWeight: 700 }}>{name}</span>{content}</div>;
  const pick = (k, v, t, tone) => <button key={v} type="button" aria-pressed={r[k] === v} onClick={() => set(k, v)} style={chip(r[k] === v, tone)}>{t}</button>;
  const hours = Math.max(4, Math.min(72, Number(r.answerHours) || 24));
  const plain = [
    `The supplier has ${hours} hours to answer, with a reminder after ${Math.max(2, Math.round(hours / 2))} hours.`,
    RULE_TEXT.noans[r.onNoAnswer], RULE_TEXT.agree[r.onAgree], "The supplier disagrees: you decide.",
    Number(r.cheapDiscardUsd) > 0 ? `When the rules decide, parts under $${Number(r.cheapDiscardUsd)} are discarded at the hub instead of sent back.` : "Parts are never discarded automatically.",
    RULE_TEXT.tell[r.tell],
  ];
  return (
    <div data-testid="flag-rules" style={{ padding: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <span style={{ ...body, fontSize: 18, fontWeight: 800, color: C.ink }}>How a flag works</span>
        <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "3px 10px" }}>● {r.onAgree === "auto" && r.onNoAnswer === "fault_refund" ? "Fully automatic" : "Automatic when the supplier agrees"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {step(1, "The supplier answers", "Asked in Chinese and English as soon as the hub flags the parcel.", <>
            {ctl("Time to answer", <><input type="number" min="4" max="72" value={r.answerHours} onChange={(e) => set("answerHours", e.target.value)} style={{ ...field, width: 72, fontFamily: "'JetBrains Mono', monospace" }} /><span style={{ color: C.muted }}>hours (4 to 72) · a reminder halfway</span></>)}
            {ctl("No answer in time", <>{pick("onNoAnswer", "ask", "Ask me")}{pick("onNoAnswer", "fault_refund", "Fault, supplier pays, refund", "red")}</>)}
          </>)}
          {step(2, "The supplier agrees it's a fault", "Their choice for the part and for the buyer. The supplier pays.", ctl("Then", <>{pick("onAgree", "auto", "Do what they chose, automatically")}{pick("onAgree", "ask", "Ask me first")}</>))}
          {step(3, "The supplier says it's not a fault", "The hub and the supplier disagree: always your call.", ctl("Then", <button type="button" aria-pressed="true" style={chip(true)}>Ask me</button>))}
          {step(4, "Cheap parts", "Shipping a cheap part back can cost more than the part.", ctl("Discard at the hub when under", <>$<input type="number" min="0" max="200" step="1" value={r.cheapDiscardUsd} onChange={(e) => set("cheapDiscardUsd", e.target.value)} style={{ ...field, width: 72, fontFamily: "'JetBrains Mono', monospace" }} /><span style={{ color: C.muted }}>(0 = never) · when the rules decide</span></>))}
          {step(5, "What you are told", "Failures always reach you at once.", ctl("Tell me", <>{pick("tell", "every", "Every time")}{pick("tell", "daily", "Once a day at 10:00")}{pick("tell", "fail", "Only when something fails")}</>))}
        </div>
        <aside style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
          <div style={{ ...body, fontWeight: 800, fontSize: 14 }}>In plain words</div>
          <ol style={{ ...body, paddingLeft: 18, margin: "6px 0", fontSize: 13 }}>{plain.map((t, i) => <li key={i} style={{ margin: "4px 0" }}>{t}</li>)}{/* patch-admin-launch-ready */}</ol>
          <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Longest wait before a decision: <b style={{ color: C.ink }}>{r.onNoAnswer === "ask" ? "until you decide" : `${hours} hours`}</b></div>
          <button type="button" disabled={!changed || saving} onClick={save} style={{ ...body, width: "100%", marginTop: 10, minHeight: 42, borderRadius: 10, border: "none", fontWeight: 800, fontSize: 13.5, cursor: changed && !saving ? "pointer" : "default", background: changed && !saving ? C.signal : "#E4E6EA", color: changed && !saving ? C.onSignal : C.muted }}>{saving ? "Saving…" : "Save"}</button>
          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>{saved.updatedAt ? `Last saved ${new Date(saved.updatedAt).toLocaleString("en-GB")}` : "Not changed yet (defaults)"}</div>
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 8, padding: "8px 10px", marginTop: 8 }}>{error}</div>}
        </aside>
      </div>
    </div>
  );
}
