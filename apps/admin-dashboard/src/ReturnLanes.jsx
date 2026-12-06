import React, { useState } from "react";
import { C, body } from "./theme";
import StaffChip from "./StaffChip";      // patch-flags-simple

/**
 * patch-return-lanes: a return's conversations in one view (design C, "Return messages: buyer, Leap and supplier side by side"):
 * four lanes, Buyer | Leap (you) | Supplier | Hub, one message per row in time order, a dashed arrow from the writer to the reader.
 * The admin reads the buyer's, supplier's and hub's words in English with the original under it, and each Leap message with what the reader
 * actually got ("Sent as", in their language). Replies are written in English at the bottom, under the lane they go to.
 */
const LANG = { en: "English", ar: "Arabic", zh: "Chinese", tr: "Turkish", fr: "French", es: "Spanish", de: "German", ru: "Russian", ur: "Urdu", hi: "Hindi", fa: "Persian" };
const RTL = ["ar", "ur", "fa", "he"];
const LANES = [
  { key: "B", title: "👤 Buyer", bg: "#EAF2FB", fg: "#1F5574", bubble: "#EAF2FB", ink: "#0f2d40" },
  { key: "L", title: "◆ Leap (you)", bg: "#0B3146", fg: "#F9B317", bubble: "#0B3146", ink: "#fff" },
  { key: "S", title: "🏭 Supplier", bg: "#FFF4E0", fg: "#7A5300", bubble: "#FFF4E0", ink: "#3d2a00" },
  { key: "H", title: "🏬 Hub", bg: "#EEF7F1", fg: "#14532D", bubble: "#EEF7F1", ink: "#14532D" },
];
const TO_TEXT = { B: "← to the buyer", S: "to the supplier →", H: "to the hub →" };

export function laneMessages(rc) {
  const out = [];
  for (const m of rc.buyerMessages || []) out.push({ ...m, from: m.senderRole === "admin" ? "L" : "B", to: m.senderRole === "admin" ? "B" : "L" });
  for (const m of rc.supplierMessages || []) {
    if (m.senderRole === "admin") out.push({ ...m, from: "L", to: "S" });
    else if (m.senderRole === "buyer") out.push({ ...m, from: "L", to: "S", forwarded: true });      // the buyer's request, passed on to the supplier without who they are
    else out.push({ ...m, from: "S", to: "L" });
  }
  for (const m of rc.hubMessages || []) out.push({ ...m, from: m.senderRole === "admin" ? "L" : "H", to: m.senderRole === "admin" ? "H" : "L" });
  return out.map((m, i) => ({ ...m, i })).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || a.i - b.i);
}

export default function ReturnLanes({ rc, replies, isSending }) {
  const [showOriginal, setShowOriginal] = useState(true);
  const [showHub, setShowHub] = useState(true);
  const hasHubThread = rc.source === "hub" || (rc.hubMessages || []).length > 0;
  const lanes = LANES.filter((l) => l.key !== "H" || showHub);
  const col = (k) => lanes.findIndex((l) => l.key === k);
  const n = lanes.length;
  const grid = n === 4 ? "1fr 1.15fr 1fr 0.85fr" : "1fr 1.15fr 1fr";
  const list = laneMessages(rc).filter((m) => showHub || (m.from !== "H" && m.to !== "H"));
  const langOf = (k) => (k === "B" ? rc.buyerLanguage : k === "S" ? rc.supplierLanguage : null);
  const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const time = (d) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  let lastDay = "";
  const toggle = (on, set, label) => (
    <button type="button" aria-pressed={on} onClick={() => set(!on)} style={{ ...body, padding: "5px 11px", borderRadius: 999, fontSize: 12, fontWeight: 800, cursor: "pointer", border: on ? `1px solid ${C.ink}` : `1px solid ${C.line}`, background: on ? C.ink : "#fff", color: on ? "#fff" : C.ink }}>{label}</button>
  );
  const composer = (k) => {
    const r = replies[k];
    if (!r) return null;
    if (k === "H" && !hasHubThread) return <div style={{ ...body, fontSize: 12, color: C.muted, padding: 4 }}>No hub conversation for this return.</div>;
    const lang = langOf(k);
    return (
      <div>
        <textarea data-testid={`lanes-reply-${k}`} value={r.value} onChange={(e) => r.setValue(e.target.value)} rows={2} placeholder={r.placeholder}
          style={{ ...body, width: "100%", boxSizing: "border-box", border: `1.5px solid ${C.line}`, borderRadius: 10, padding: "8px 10px", fontSize: 12.5, resize: "vertical", background: "#fff" }} />
        <div style={{ ...body, fontSize: 11, color: C.muted, margin: "4px 0 6px" }}>{lang && lang !== "en" ? `Write in English: they read it in ${LANG[lang] || lang}.` : "Write in English."}</div>
        <div style={{ textAlign: k === "B" ? "start" : "end" }}>
          <button type="button" data-testid={`lanes-send-${k}`} disabled={isSending || !r.value.trim()} onClick={r.send}
            style={{ ...body, padding: "8px 12px", borderRadius: 9, border: "none", fontSize: 12.5, fontWeight: 800, cursor: isSending || !r.value.trim() ? "default" : "pointer", opacity: isSending || !r.value.trim() ? 0.5 : 1, background: k === "B" ? C.navy : k === "S" ? C.signal : C.gauge, color: k === "S" ? C.onSignal : "#fff" }}>
            {k === "B" ? "Send to the buyer ←" : k === "S" ? "Send to the supplier →" : "Send to the hub →"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="return-lanes" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 14px", borderBottom: `1px solid ${C.line}` }}>
        <div style={{ ...body, fontSize: 14, fontWeight: 800, color: C.ink }}>Conversations{rc.unreadBuyer || rc.unreadSupplier || rc.unreadHub ? <span style={{ color: C.signalDark || "#C98A00", fontSize: 12, marginInlineStart: 8 }}>● {(rc.unreadBuyer || 0) + (rc.unreadSupplier || 0) + (rc.unreadHub || 0)} new</span> : null}</div>
        <div style={{ display: "flex", gap: 6 }}>{toggle(showOriginal, setShowOriginal, "Original words")}{toggle(showHub, setShowHub, "Hub column")}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: grid }}>
        {lanes.map((l) => (
          <div key={l.key} style={{ ...body, background: l.bg, color: l.fg, padding: "9px 12px", fontSize: 11.5, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {l.title}{langOf(l.key) && langOf(l.key) !== "en" ? <span style={{ fontWeight: 600, textTransform: "none", letterSpacing: 0, opacity: 0.75, marginInlineStart: 6 }}>{LANG[langOf(l.key)] || langOf(l.key)} · shown in English</span> : null}
          </div>
        ))}
      </div>
      <div style={{ position: "relative" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: grid, pointerEvents: "none" }}>
          {lanes.map((l, i) => <div key={l.key} style={{ borderInlineEnd: i < n - 1 ? `1px dashed ${C.line}` : "none" }} />)}
        </div>
        {list.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, textAlign: "center", padding: 24, position: "relative" }}>No messages yet.</div>}
        {list.map((m, idx) => {
          const from = col(m.from); const to = col(m.to);
          if (from < 0 || to < 0) return null;
          const lane = lanes[from];
          const a = Math.min(from, to); const b = Math.max(from, to); const w = 100 / n;
          const d = day(m.createdAt); const showDay = d !== lastDay; lastDay = d;
          const leapOwn = m.from === "L" && !m.forwarded;      // Leap's own words: show what the reader got; anything else: the words as typed
          const original = leapOwn ? m.sentAs : m.originalMessage;
          const origLang = leapOwn ? m.sentLang : m.translatedFrom;
          return (
            <React.Fragment key={idx}>
              {showDay && <div style={{ ...body, position: "relative", textAlign: "center", fontSize: 11, fontWeight: 800, color: C.muted, padding: "8px 0 2px" }}>{d}</div>}
              <div data-testid="lane-row" style={{ position: "relative", display: "grid", gridTemplateColumns: grid, alignItems: "center", padding: "6px 0" }}>
                <div aria-hidden="true" style={{ position: "absolute", top: "50%", left: `${(a + 0.5) * w}%`, width: `${(b - a) * w}%`, height: 2, background: "repeating-linear-gradient(90deg, #B9C6D1 0 6px, transparent 6px 10px)" }} />
                <div aria-hidden="true" style={{ position: "absolute", top: "calc(50% - 8px)", left: `calc(${(to + 0.5) * w}% - ${to > from ? 12 : 0}px)`, fontSize: 12, lineHeight: "16px", color: "#7f97a8" }}>{to > from ? "▶" : "◀"}</div>
                {lanes.map((l, i) => (i !== from ? <div key={l.key} /> : (
                  <div key={l.key} style={{ padding: "0 10px", position: "relative", zIndex: 1 }}>
                    <div style={{ ...body, background: lane.bubble, color: lane.ink, borderRadius: 12, padding: "9px 11px", fontSize: 12.5, lineHeight: 1.5, whiteSpace: "pre-line", wordBreak: "break-word", boxShadow: "0 1px 0 rgba(0,0,0,0.04)" }}>
                      {m.forwarded && <div style={{ fontSize: 10.5, fontWeight: 800, color: "#F9B317", marginBottom: 3 }}>The buyer's request, passed on (without who they are)</div>}
                      {m.from === "H" && m.sender && <div style={{ marginBottom: 5 }}><StaffChip person={m.sender} size={22} /></div>}
                      {m.message}
                      {showOriginal && original && original !== m.message && (
                        <div dir={RTL.includes(origLang) ? "rtl" : "auto"} style={{ marginTop: 6, paddingTop: 6, borderTop: `1px dashed ${m.from === "L" ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.15)"}`, fontSize: 12, opacity: 0.85 }}>
                          {m.from === "L" ? <b style={{ fontSize: 10.5 }}>{m.forwarded ? "The supplier read" : "Sent as"}{origLang && LANG[origLang] ? ` (${LANG[origLang]})` : ""}: </b> : null}{original}
                        </div>
                      )}
                    </div>
                    <div style={{ ...body, fontSize: 10.5, color: C.muted, marginTop: 3, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", justifyContent: m.from === "L" ? "center" : "flex-start" }}>
                      {time(m.createdAt)}
                      {m.from === "L" && <span style={{ fontWeight: 800, borderRadius: 999, padding: "1px 8px", background: LANES.find((x) => x.key === m.to).bg, color: LANES.find((x) => x.key === m.to).fg }}>{TO_TEXT[m.to]}</span>}
                      {m.from !== "L" && origLang && LANG[origLang] && !showOriginal && <span>translated from {LANG[origLang]}</span>}
                    </div>
                  </div>
                )))}
              </div>
            </React.Fragment>
          );
        })}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: grid, borderTop: `2px solid ${C.line}`, background: "#FAFBFC" }}>
        {lanes.map((l) => (
          <div key={l.key} style={{ padding: 12 }}>
            {l.key === "L" ? <div style={{ ...body, fontSize: 12, color: C.muted, textAlign: "center", paddingTop: 18 }}>Write under the lane you are answering</div> : composer(l.key)}
          </div>
        ))}
      </div>
    </div>
  );
}
