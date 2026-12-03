// patch-return-limits: Admin > Returns > ⚙ Rules ("How a return request works", the leap-rules-flow layout) and, on a return case, the buyer's
// returns so far with "Lift for this buyer" / "Block returns". The API: GET/PUT /returns/rules, POST /returns/:id/buyer-limit.
import React, { useEffect, useState } from "react";
import { C, body, disp } from "./theme";
import { Card } from "./components/ui";
import { getStoredToken, API_BASE_URL, SessionExpiredError } from "./auth";

async function call(path, method = "GET", data) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(data ? { "Content-Type": "application/json" } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}),
  });
  if (res.status === 401) throw new SessionExpiredError("Session expired");
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || `Request failed (${res.status})`);
  return out;
}
export const fetchReturnLimitRules = () => call("/returns/rules");
export const saveReturnLimitRules = (rules) => call("/returns/rules", "PUT", rules);
export const setReturnBuyerLimit = (caseId, mode) => call(`/returns/${encodeURIComponent(caseId)}/buyer-limit`, "POST", { mode });

const KEYS = ["askAgain", "cancelLimit", "cancelDays", "countMode", "period", "warnAt", "afterMode", "notifyMode", "summaryHour"];
const NUMS = ["askAgain", "cancelLimit", "cancelDays", "warnAt", "summaryHour"];

export function ReturnRulesCard({ onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(null);
  useEffect(() => {
    fetchReturnLimitRules().then((r) => { setRules(r); setDraft(r); })
      .catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return state ? <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red }}>{state}</div> : <Card><div style={{ padding: 24, ...body, fontSize: 13, color: C.muted }}>Loading the rules…</div></Card>;

  const changed = KEYS.some((k) => String(draft[k]) !== String(rules[k]));
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setState(null); };
  const chip = (k, v, label, red) => (
    <button key={String(v)} type="button" aria-pressed={draft[k] === v} onClick={() => set(k, v)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: draft[k] === v ? "#fff" : C.ink, background: draft[k] === v ? (red ? C.red : C.ink) : "#fff", border: `1px solid ${draft[k] === v ? (red ? C.red : C.ink) : C.line}` }}>{label}</button>
  );
  const num = (k, min, max) => <input type="number" aria-label={k} min={min} max={max} value={draft[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} style={{ ...body, width: 60, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 7, padding: "4px 6px" }} />;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const ctl = (label, content, isNew) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5, ...(isNew ? { outline: "1.5px dashed #9ed9b7", outlineOffset: 2, borderRadius: 8 } : {}) }}>
      <b style={{ minWidth: 230 }}>{label}</b>{content}
    </div>
  );
  const branch = (tone, title, content) => {
    const t = { g: ["#9ed9b7", "#f3fbf6"], r: ["#f2b8b2", "#fff6f5"], y: ["#f6d58c", "#fffaf0"] }[tone];
    return <div style={{ border: `1.5px solid ${t[0]}`, background: t[1], borderRadius: 10, padding: "8px 10px", ...body, fontSize: 12 }}><b style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>{title}</b>{content}</div>;
  };
  const tagEnd = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: "#fff", background: C.gauge, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const step = (n, title, desc, children, last) => (
    <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: C.navy, color: C.signal, fontWeight: 900, display: "grid", placeItems: "center", ...body }}>{n}</div>
        {!last && <div style={{ width: 3, flex: 1, background: C.line, margin: "4px 0" }} />}
      </div>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ ...body, fontSize: 14.5, fontWeight: 800 }}>{title}</div>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>{desc}</div>
        {children}
      </div>
    </div>
  );

  const cn = Number(draft.cancelLimit) || 0; const cd = Number(draft.cancelDays) || 7; const wn = Number(draft.warnAt) || 5;
  const counting = `${draft.countMode === "choice" ? "returns by the buyer's choice" : "every return"} ${draft.period === "12m" ? "in the last 12 months" : "ever"}`;
  const plain = [
    <>After a return is cancelled, the part can be asked for again <b>{["never", "once", "twice"][Number(draft.askAgain)] || draft.askAgain}</b>.</>,
    cn === 0 ? <>Buyers <b>cannot cancel</b> a return.</> : <>A buyer can cancel <b>{cn} return{cn > 1 ? "s" : ""} every {cd} days</b> (any order), while Leap has not decided.</>,
    <>Counting {counting}: the buyer is <b>warned at return {wn}</b>.</>,
    draft.afterMode === "check" ? <>From return <b>{wn + 1}</b>, Leap checks each one before it is accepted (the case is tagged).</> : <>From return <b>{wn + 1}</b>, the buyer <b>cannot ask</b> for returns (a wrong or damaged part still can, and you check it).</>,
    draft.notifyMode === "each" ? <>You are told every time.</> : draft.notifyMode === "daily" ? <>One summary a day at <b>{String(draft.summaryHour).padStart(2, "0")}:00</b> (Riyadh time).</> : <>No bell for this: you see the tags in Returns.</>,
  ];
  const save = async () => {
    setState("Saving…");
    try {
      const payload = Object.fromEntries(KEYS.map((k) => [k, NUMS.includes(k) ? Number(draft[k]) : draft[k]]));
      const r = await saveReturnLimitRules(payload); setRules(r); setDraft(r); setState("Saved.");
    } catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }
  };
  return (
    <div data-testid="return-rules" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 18, alignItems: "start" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ ...disp, fontSize: 17, fontWeight: 800 }}>How a return request works</span>
          <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: "#e3f6ea", borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
        </div>
        {step(1, "The buyer asks for a return", "From the order page, within the return window after delivery. One open return per part.",
          ctl("Ask again for the same part after a cancel", <>{chip("askAgain", 0, "Never")}{chip("askAgain", 1, "Once")}{chip("askAgain", 2, "Twice")}</>, true))}
        {step(2, "The buyer cancels the return", "Only while Leap has not decided (waiting or in progress). The supplier is told.",
          ctl("Cancelled returns allowed", <>{num("cancelLimit", 0, 5)} per {num("cancelDays", 1, 60)} days {hint("(0 to 5 per 1 to 60 days · 0 = buyers cannot cancel)")}</>, true))}
        {step(3, "Buyers who return a lot", "Approved or completed returns are counted. Which ones, when to warn, what happens next.", <>
          {ctl("Count", <>{chip("countMode", "choice", "Buyer's choice only")}{chip("countMode", "all", "Every return")} {hint("“Buyer's choice” = doesn't fit, other; a wrong, damaged or not-as-described part never counts")}</>, true)}
          {ctl("In", <>{chip("period", "12m", "Last 12 months")}{chip("period", "life", "Lifetime")}</>, true)}
          {ctl("Warn the buyer at return number", <>{num("warnAt", 1, 50)} {hint("(1 to 50) · shown before they ask")}</>, true)}
          {ctl("After that", <>{chip("afterMode", "check", "Leap checks first")}{chip("afterMode", "block", "Block returns", true)}</>, true)}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 8 }}>
            {branch("g", `Under ${wn}`, tagEnd("Normal return ✓"))}
            {branch("y", `Return ${wn}`, "A warning on the order page before they ask.")}
            {branch("r", `From return ${wn + 1}`, draft.afterMode === "check" ? "They can ask; the case is tagged “Check the buyer first” and waits for you." : "They cannot ask, except for a wrong or damaged part (tagged for you).")}
          </div>
          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>On a case you can also block a buyer by hand, or lift the limit for one buyer. Please check consumer law before blocking returns completely.</div>
        </>)}
        {step(4, "What you are told", "Buyers and suppliers are always told (the buyer in English and Arabic).", <>
          {ctl("Tell me", <>{chip("notifyMode", "each", "Every time")}{chip("notifyMode", "daily", "Once a day (summary)")}{chip("notifyMode", "failures", "Only when something fails")}</>)}
          {draft.notifyMode === "daily" && ctl("Daily summary at", <>{num("summaryHour", 0, 23)}:00 {hint("(Riyadh time)")}</>)}
        </>, true)}
      </div>
      <div style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14 }}>
        <div style={{ ...body, fontSize: 14, fontWeight: 800, marginBottom: 8 }}>In plain words</div>
        <ol data-testid="return-rules-plain" style={{ paddingLeft: 18, margin: 0, ...body, fontSize: 12.5, lineHeight: 1.6 }}>{plain.map((p, i) => <li key={i}>{p}</li>)}</ol>
        <div style={{ marginTop: 10, ...body, fontSize: 12.5, background: "#f4f6f9", borderRadius: 8, padding: "8px 10px" }}>
          <b>Longest a buyer waits to cancel again:</b> {cn === 0 ? "cannot cancel" : `${cd} days`}
        </div>
        <button type="button" data-testid="return-rules-save" disabled={!changed} onClick={save} style={{ display: "block", width: "100%", marginTop: 12, ...body, fontSize: 13, fontWeight: 800, color: "#fff", background: changed ? C.signal : "#D1D5DB", border: "none", borderRadius: 8, padding: 10, cursor: changed ? "pointer" : "default" }}>Save</button>
        <div style={{ marginTop: 6 }}>{hint(state || (rules.updatedAt ? `Last saved ${new Date(rules.updatedAt).toLocaleString()}` : "Last saved: never (the defaults are in use)"))}</div>
      </div>
    </div>
  );
}

const LEVEL = {
  normal: ["Normal", C.gauge, C.gaugeBg],
  warn: ["At the limit (warned)", C.amber, C.amberBg],
  check: ["Leap checks first", C.amber, C.amberBg],
  blocked_auto: ["Over the limit: returns blocked", C.red, C.redBg],
  blocked: ["Returns blocked by an admin", C.red, C.redBg],
};

/** On a return case: the buyer's returns so far, and Lift / Block. */
export function BuyerLimitsCard({ caseId, rc, onChanged, onSessionExpired }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const b = rc.buyerLimits;
  if (!b) return null;
  const lv = LEVEL[b.level] || LEVEL.normal;
  const run = async (mode) => {
    setBusy(true); setErr(null);
    try { await setReturnBuyerLimit(caseId, mode); onChanged(); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setErr(e.message); }
    finally { setBusy(false); }
  };
  const btn = (tone) => ({ ...body, height: 34, padding: "0 12px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1,
    ...(tone === "red" ? { border: `1.5px solid ${C.red}`, background: "#fff", color: C.red } : { border: `1.5px solid ${C.navy}`, background: "#fff", color: C.navy }) });
  return (
    <Card title="The buyer's returns">
      <div data-testid="buyer-limits" style={{ padding: 16, ...body, fontSize: 13, lineHeight: 1.5, display: "flex", flexDirection: "column", gap: 8 }}>
        <div><b>{b.counted}</b> return{b.counted === 1 ? "" : "s"}{b.countMode === "choice" ? " by choice" : ""}{b.period === "12m" ? " in 12 months" : ""} · <b>{b.cancelledTotal}</b> cancelled</div>
        <div><span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: lv[1], background: lv[2], borderRadius: 999, padding: "3px 10px" }}>{lv[0]}</span>{b.flag === "lifted" && <span style={{ marginLeft: 6, fontSize: 11.5, color: C.muted }}>limit lifted for this buyer</span>}</div>
        {rc.needsCheck && ["awaiting", "in_progress"].includes(rc.status) && <div style={{ fontSize: 12.5, color: C.amberInk || C.amber }}>Leap checks first: this return waits for you even if the supplier accepts.</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {b.flag !== "lifted" && b.flag !== "blocked" && b.level !== "normal" && <button type="button" disabled={busy} onClick={() => run("lifted")} style={btn()}>Lift for this buyer</button>}
          {b.flag === "lifted" && <button type="button" disabled={busy} onClick={() => run("normal")} style={btn()}>Back to the rules</button>}
          {b.flag === "blocked" ? <button type="button" disabled={busy} onClick={() => run("normal")} style={btn()}>Unblock</button>
            : <button type="button" disabled={busy} onClick={() => run("blocked")} style={btn("red")}>Block returns</button>}
        </div>
        {err && <div role="alert" style={{ fontSize: 12.5, color: C.red }}>{err}</div>}
      </div>
    </Card>
  );
}
