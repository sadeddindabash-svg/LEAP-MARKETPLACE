// patch-admin-messages-chat: Admin > Supplier Messages, one conversation as a phone-width chat (480px) beside the conversations list.
// The supplier's messages: white, on the left, in the English translation with "Show original"; Leap's: navy, on the right, with the time and ✓.
// Today / Yesterday labels, the newest message kept in view, Enter sends (Shift+Enter: new line). Refreshes every 5 seconds, as before.
import React, { useEffect, useRef, useState } from "react";
import { C, body } from "./theme";
import { getStoredToken, SessionExpiredError, fetchSupplierMessageThread, sendSupplierMessage } from "./auth";

const timeOf = (d) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function dayText(d) {
  const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

export default function SupplierChatPanel({ supplierId, supplierName, country, onOpenSupplier, onSessionExpired, onChanged }) {
  const [messages, setMessages] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showOriginalFor, setShowOriginalFor] = useState({});
  const bodyRef = useRef(null);
  const firstLoad = useRef(true);

  const load = (showErrors = true) => {
    fetchSupplierMessageThread(getStoredToken(), supplierId)
      .then((data) => {
        setMessages(data);
        if (firstLoad.current) { firstLoad.current = false; if (onChanged) onChanged(); }      // opening it marks it read: the list's unread number goes
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        if (showErrors) setErrorMessage(err.message);
      });
  };
  useEffect(() => {
    load(true);
    const interval = setInterval(() => load(false), 5000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const count = messages ? messages.length : 0;
  useEffect(() => { const el = bodyRef.current; if (el) el.scrollTop = el.scrollHeight; }, [count]);

  const send = async () => {
    if (!input.trim() || isSending) return;
    setIsSending(true); setErrorMessage(null);
    try {
      await sendSupplierMessage(getStoredToken(), supplierId, input.trim());
      setInput("");
      load();
      if (onChanged) onChanged();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally { setIsSending(false); }
  };

  const initials = String(supplierName || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const empty = !input.trim() || isSending;
  let lastDay = null;
  return (
    <div data-testid="supplier-chat" style={{ ...body, width: 480, maxWidth: "100%", flex: "none", height: "calc(100vh - 150px)", minHeight: 460, display: "flex", flexDirection: "column", borderRadius: 22, overflow: "hidden", border: `1px solid ${C.line}`, boxShadow: "0 10px 30px rgba(11,49,70,0.12)", background: "#EEF2F5" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff" }}>
        <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 11, background: C.signal, color: C.onSignal, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 13, flexShrink: 0 }}>{initials}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{supplierName}</div>
          <div style={{ fontSize: 11.5, color: C.onNavyMuted }}>{country ? `${country} · ` : ""}English ⇄ 中文, translated automatically</div>
        </div>
        {onOpenSupplier && (
          <button type="button" data-testid="chat-open-supplier" onClick={() => onOpenSupplier(supplierId)}
            style={{ ...body, marginLeft: "auto", flexShrink: 0, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)", color: "#fff", borderRadius: 8, padding: "5px 10px", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>Open supplier ↗</button>
        )}
      </div>

      <div ref={bodyRef} style={{ flex: 1, overflowY: "auto", padding: "14px 14px 8px", display: "flex", flexDirection: "column", gap: 6 }}>
        {errorMessage && <div role="alert" style={{ fontSize: 12, color: C.redInk, background: C.redBg, borderRadius: 8, padding: 10 }}>{errorMessage}</div>}
        {messages === null && !errorMessage && <div style={{ fontSize: 13, color: C.muted, textAlign: "center", marginTop: 20 }}>Loading…</div>}
        {messages !== null && messages.length === 0 && <div style={{ fontSize: 13, color: C.muted, textAlign: "center", marginTop: 20 }}>No messages yet. Write the first one below.</div>}
        {messages !== null && messages.map((m) => {
          const isMe = m.senderRole === "admin";
          // Leap's own messages: the English original. The supplier's: the English translation, with "Show original" (the Chinese).
          const defaultText = isMe ? m.originalText : (m.translatedText || m.originalText);
          const showingOriginal = showOriginalFor[m.id] || false;
          const displayText = (!isMe && showingOriginal) ? m.originalText : defaultText;
          const canToggle = !isMe && m.translationStatus === "success";
          const at = new Date(m.createdAt);
          const ok = !Number.isNaN(at.getTime());
          const day = ok ? at.toDateString() : null;
          const showDay = day && day !== lastDay;
          if (day) lastDay = day;
          return (
            <React.Fragment key={m.id}>
              {showDay && <div style={{ alignSelf: "center", fontSize: 11, fontWeight: 700, color: C.muted, background: "rgba(255,255,255,0.85)", borderRadius: 10, padding: "3px 10px", margin: "6px 0" }}>{dayText(at)}</div>}
              <div style={{ alignSelf: isMe ? "flex-end" : "flex-start", maxWidth: "78%" }}>
                <div data-testid={isMe ? "chat-out" : "chat-in"} style={{ fontSize: 13, padding: "8px 12px 6px", lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word",
                  background: isMe ? C.navy : "#fff", color: isMe ? "#fff" : C.ink, borderRadius: 16, [isMe ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 4,
                  boxShadow: isMe ? "none" : "0 1px 2px rgba(11,49,70,0.08)" }}>
                  <span style={{ display: "block" }}>{displayText}</span>
                  <div style={{ fontSize: 10, marginTop: 2, textAlign: "right", color: isMe ? C.onNavyMuted : C.muted }}>
                    {ok ? timeOf(at) : ""}{isMe && <span title="Sent" style={{ color: C.signal, fontWeight: 800, marginLeft: 4 }}>✓</span>}
                  </div>
                </div>
                {!isMe && m.translationStatus === "unavailable" && <div style={{ fontSize: 10.5, color: C.muted, marginTop: 3 }}>(auto-translation unavailable: showing the original)</div>}
                {canToggle && (
                  <button type="button" onClick={() => setShowOriginalFor((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                    style={{ ...body, fontSize: 10.5, fontWeight: 700, color: C.torque, background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 3 }}>
                    {showingOriginal ? "Show translation" : "Show original"}
                  </button>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", padding: "10px 12px 6px", background: "#fff", borderTop: `1px solid ${C.line}` }}>
        <textarea value={input} rows={1} onChange={(e) => setInput(e.target.value)} aria-label="Message" data-leap-plain=""
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
          placeholder="Type a message (English)…"
          style={{ ...body, flex: 1, resize: "none", maxHeight: 110, border: `1px solid ${C.line}`, borderRadius: 20, padding: "10px 16px", fontSize: 13, outline: "none", background: "#F6F8FA", lineHeight: 1.4, color: C.ink }} />
        <button type="button" onClick={send} disabled={empty} aria-label="Send" title="Send"
          style={{ width: 40, height: 40, flexShrink: 0, borderRadius: "50%", border: "none", background: empty ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 16, fontWeight: 900, cursor: empty ? "default" : "pointer" }}>{isSending ? "…" : "➤"}</button>
      </div>
      <div style={{ fontSize: 10.5, color: C.muted, padding: "0 14px 8px", background: "#fff" }}>Enter sends · Shift+Enter new line · the supplier reads it in Chinese; your English is kept</div>
    </div>
  );
}
