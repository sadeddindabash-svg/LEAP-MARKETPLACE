import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";

// patch-products-go-live: Moderation -> "⚙ Rules": how a new product goes live (the LEAP rules-flow layout), and the small labels on the
// review cards (texts filled in automatically, what the checks found, spot checks).
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", gold: "#F9B317", red: "#C0362C", redBg: "#FBE1DE", green: "#0E5C40", greenBg: "#DDF3E8", amber: "#8A5A00", amberBg: "#FEF3D0", blue: "#1D4ED8", blueBg: "#E0EAFF", canvas: "#F5F6F8" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };

async function call(method, path, body, onSessionExpired) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && onSessionExpired) { onSessionExpired(); throw new Error("Your session has ended."); }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const pill = (bg, color) => ({ ...font, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color, whiteSpace: "nowrap" });

/** The labels above a review card. */
export function FlowBadges({ m }) {
  const problems = m.autoProblems || [];
  if (!m.textsAuto && !problems.length && !m.spotCheck) return null;
  return (
    <div data-testid="flow-badges" style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
      {m.spotCheck && <span style={pill(K.navy, "#fff")} title="It went live by the rules: look at it now">● Spot check · already live</span>}
      {m.textsAuto && <span style={pill(K.blueBg, K.blue)} title="English and Arabic texts filled in by machine translation">auto · check</span>}
      {problems.slice(0, 2).map((p) => <span key={p} style={pill(K.amberBg, K.amber)} title={p}>⚠ {p.length > 42 ? `${p.slice(0, 40)}…` : p}</span>)}
      {problems.length > 2 && <span style={pill(K.amberBg, K.amber)} title={problems.slice(2).join("\n")}>+{problems.length - 2}</span>}
    </div>
  );
}

const LIMITS = { priceBandPct: [10, 300], minApproved: [0, 500], maxRejectedPct: [0, 50], spotOneIn: [1, 200], summaryHour: [0, 23] };

function step(n, title, desc, children, isNew) {
  return (
    <div style={{ position: "relative", background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14, ...(isNew ? {} : {}) }}>
      <span style={{ position: "absolute", left: -46, top: 12, width: 34, height: 34, borderRadius: "50%", background: K.navy, color: K.gold, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</span>
      <div style={{ fontSize: 15, fontWeight: 800, color: K.navy }}>{title}</div>
      <div style={{ fontSize: 12.5, color: K.muted, marginBottom: 8 }}>{desc}</div>
      {children}
    </div>
  );
}
const ctl = (label, control) => (
  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderTop: `1px dashed ${K.line}`, fontSize: 13 }}>
    <span style={{ fontWeight: 700, minWidth: 200 }}>{label}</span>{control}
  </div>
);
const chip = (on, label, onClick, danger) => (
  <button type="button" onClick={onClick} aria-pressed={on} style={{ ...font, minHeight: 32, padding: "0 12px", borderRadius: 999, border: `1px solid ${on ? (danger ? K.red : K.ink) : "#CFD4DB"}`, background: on ? (danger ? K.red : K.ink) : "#fff", color: on ? "#fff" : K.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{label}</button>
);
const branch = (kind, title, text, tag) => {
  const bg = { g: K.greenBg, r: K.redBg, y: K.amberBg }[kind];
  return (
    <div style={{ background: bg, borderRadius: 10, padding: 10, fontSize: 12.5 }}>
      <b style={{ display: "block", marginBottom: 4 }}>{title}</b>{text}
      {tag && <div><span style={{ display: "inline-block", marginTop: 6, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: kind === "g" ? "#15805A" : K.gold, color: kind === "g" ? "#fff" : K.navy }}>{tag}</span></div>}
    </div>
  );
};

/** Moderation -> Rules. */
export function ProductRulesCard({ onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ran, setRan] = useState(null);
  useEffect(() => { call("GET", "/product-rules", null, onSessionExpired).then((r) => { setSaved(r); setForm(r); }).catch((e) => setError(e.message)); }, []);      // eslint-disable-line react-hooks/exhaustive-deps
  if (!form) return <div style={{ ...font, padding: 20, color: error ? K.red : K.muted }}>{error || "Loading…"}</div>;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const num = (k) => {
    const [lo, hi] = LIMITS[k];
    return (
      <>
        <input type="number" min={lo} max={hi} value={form[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} aria-label={k}
          style={{ ...font, width: 72, border: "1px solid #CFD4DB", borderRadius: 8, padding: "6px 8px", fontSize: 13, fontWeight: 700 }} />
        <span style={{ fontSize: 12, color: K.muted }}>({lo} to {hi})</span>
      </>
    );
  };
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  const bad = Object.keys(LIMITS).find((k) => !(Number(form[k]) >= LIMITS[k][0] && Number(form[k]) <= LIMITS[k][1]));
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { enabled: form.enabled, onSpotReject: form.onSpotReject, tell: form.tell };
      Object.keys(LIMITS).forEach((k) => { body[k] = Number(form[k]); });
      const r = await call("PUT", "/product-rules", body, onSessionExpired); setSaved(r); setForm(r);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const runNow = async () => { setRan("…"); try { const r = await call("POST", "/product-rules/run", {}, onSessionExpired); setRan(`${r.checked || 0} checked · ${r.live || 0} went live · ${r.texts || 0} translated`); } catch (e) { setRan(e.message); } };
  const words = [
    `Every new product is checked at once: at least the photos asked for, translated names and descriptions, a part and a car, a price within ${form.priceBandPct}% of the same part's other prices, no OE number already on sale for the same car.`,
    form.enabled ? `From a verified supplier with ${form.minApproved}+ products approved by a person and at most ${form.maxRejectedPct}% rejected in 30 days, a product that passes goes live at once.` : "The rules are off: every product waits for a person (with its texts filled in).",
    "Anything else waits in the review list, with what the checks found.",
    form.enabled ? `1 in ${form.spotOneIn} products that went live by themselves is shown to a person afterwards; a rejected spot check ${form.onSpotReject === "distrust" ? "hides it and stops trusting the supplier" : "hides it"}.` : null,
    form.tell === "daily" ? `You get one summary a day at ${String(form.summaryHour).padStart(2, "0")}:00 (Riyadh).` : form.tell === "every" ? "You are told every time products go live by the rules." : "You are told only when products are waiting.",
  ].filter(Boolean);
  return (
    <div data-testid="product-rules" style={{ ...font, color: K.ink }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <b style={{ fontSize: 17, color: K.navy }}>How a new product goes live</b>
        <span style={pill(form.enabled ? K.greenBg : "#EEF0F3", form.enabled ? K.green : K.muted)}>{form.enabled ? "● Fully automatic for trusted suppliers" : "○ Off: a person approves every product"}</span>
        {!saved.translationReady && <span style={pill(K.redBg, K.red)}>⚠ No translation key (DeepL or Google): texts are not filled in</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 18, alignItems: "start" }}>
        <div style={{ position: "relative", paddingLeft: 46 }}>
          <div style={{ position: "absolute", left: 16, top: 10, bottom: 10, width: 2, background: "#D9DEE4" }} />
          {step(1, "Texts and automatic checks (every product)", "Done the moment a product is submitted (and every 15 minutes for any missed).", (
            <>
              {ctl("English and Arabic texts", <span style={{ fontSize: 12.5 }}>filled in by machine translation, marked <span style={pill(K.blueBg, K.blue)}>auto · check</span></span>)}
              {ctl("Photos, names, part, car", <span style={{ fontSize: 12.5 }}>as in Product requirements (photos, name lengths); descriptions 100 to 150 characters</span>)}
              {ctl("Price", <>{"within "}{num("priceBandPct")}<span style={{ fontSize: 12.5 }}>% of the same part's other prices (only with 3+ others)</span></>)}
              {ctl("Same OE number", <span style={{ fontSize: 12.5 }}>not already on sale from this supplier for the same car</span>)}
              <div style={{ marginTop: 6 }}><button type="button" onClick={runNow} style={{ ...font, minHeight: 32, padding: "0 12px", borderRadius: 8, border: "1px solid #CFD4DB", background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Run the checks now</button> <span style={{ fontSize: 12, color: K.muted }}>{ran}</span></div>
            </>
          ))}
          {step(2, "Which suppliers are trusted", "Shown on their products in the review list. Nothing goes live without an admin.", (      // patch-moderation-everything
            <>
              {/* patch-moderation-everything: always off: every product is approved by an admin in Moderation */}
              {ctl("Go live by the rules", <><span data-testid="go-live-off" style={pill(K.redBg, K.red)}>Off</span><span style={{ fontSize: 12.5, color: K.muted }}>every product waits for an admin's Approve</span></>)}
              {ctl("Verified supplier", <span style={{ fontSize: 12.5 }}>required (and not frozen)</span>)}
              {ctl("Already approved by a person", <>{"at least "}{num("minApproved")}<span style={{ fontSize: 12.5 }}>products</span></>)}
              {ctl("Rejected lately", <>{"at most "}{num("maxRejectedPct")}<span style={{ fontSize: 12.5 }}>% in the last 30 days</span></>)}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8, marginTop: 8 }}>
                {branch("g", "Trusted and passes", "Waits for an admin, first in the list.", "Review list ↑")}      {/* patch-moderation-everything */}
                {branch("r", "Fails a check", "Waits in the review list with the reason (e.g. the price).")}
                {branch("y", "Not trusted yet", "Waits in the review list, texts filled in.", "Review list ↑")}
              </div>
            </>
          ))}
          {step(3, "Spot checks", "Some products that went live by themselves are shown to a person afterwards (first in the review list).", (
            <>
              {ctl("Check after going live", <>{"1 in "}{num("spotOneIn")}<span style={{ fontSize: 12.5 }}>products</span></>)}
              {ctl("A spot check is rejected", <>{chip(form.onSpotReject === "distrust", "Hide it and stop trusting the supplier", () => set("onSpotReject", "distrust"), true)}{chip(form.onSpotReject === "hide", "Hide it only", () => set("onSpotReject", "hide"))}</>)}
            </>
          ))}
          {step(4, "What you are told", "In the admin notifications.", (
            ctl("Summary", <>{chip(form.tell === "every", "Every time", () => set("tell", "every"))}{chip(form.tell === "daily", "Once a day at", () => set("tell", "daily"))}{num("summaryHour")}<span style={{ fontSize: 12.5 }}>:00 Riyadh</span>{chip(form.tell === "fail", "Only when products wait", () => set("tell", "fail"))}</>)
          ))}
        </div>
        <div style={{ position: "sticky", top: 16, background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: 14 }}>
          <div style={{ fontWeight: 800, color: K.navy, marginBottom: 8 }}>In plain words</div>
          <ol style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: 12.5 }}>{words.map((w) => <li key={w} style={{ marginBottom: 5 }}>{w}</li>)}</ol>
          <div style={{ fontSize: 12, color: K.muted, marginBottom: 10 }}>Every automatic step is written in the product's history. Suppliers get their own news once a day at 12:00 China time.</div>
          {error && <div role="alert" style={{ fontSize: 12.5, color: K.red, background: K.redBg, borderRadius: 8, padding: 8, marginBottom: 8 }}>{error}</div>}
          {bad && <div style={{ fontSize: 12, color: K.red, marginBottom: 6 }}>{bad} is out of range.</div>}
          <button type="button" onClick={save} disabled={!changed || busy || Boolean(bad)} style={{ ...font, width: "100%", minHeight: 40, borderRadius: 10, border: "none", background: !changed || bad ? "#D1D5DB" : K.gold, color: K.navy, fontWeight: 800, cursor: !changed || bad ? "default" : "pointer" }}>{busy ? "Saving…" : "Save"}</button>
          <div style={{ fontSize: 12, color: K.muted, marginTop: 6 }}>Last saved: {saved.updatedAt ? new Date(saved.updatedAt).toLocaleString() : "never (off)"}</div>
        </div>
      </div>
    </div>
  );
}
