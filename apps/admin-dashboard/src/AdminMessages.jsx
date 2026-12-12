import React, { useCallback, useEffect, useRef, useState } from "react";
import { C, body } from "./theme";
import { API_BASE_URL, getStoredToken } from "./auth";
import { useSoundSetting, useNotifySound } from "./notifySound";

// patch-notification-links-all: the admin's own messages in the bell (GET /notifications/me, the same list the apps use).
// Leap sends admins messages such as: a supplier did not answer in time, a buyer cancelled a return, a refusal needs a decision,
// a local order came in, the daily summary, refunds to send today. Before this they were saved but never shown anywhere.
// Clicking one marks it read and opens what it is about: an order, a return, a supplier, a ticket or a page (Refunds).
// A message with nothing to open shows its full text instead. The unread count is checked every 45 seconds and adds to the bell's number.

const POLL_MS = 45000;
const PAGE_IDS = /^[a-zA-Z]+$/;

function authHeaders() {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : null;
}

/** Where a message leads, as a short label, or null when there is nothing to open. */
export function targetOf(n) {
  const id = n && n.linkId != null && n.linkId !== "" ? String(n.linkId) : null;
  switch (n && n.linkType) {
    case "order": return id ? { kind: "order", id, label: `Order ${id}` } : null;
    case "return_case": return id ? { kind: "case", id, label: `Return ${id}` } : null;
    case "supplier": return id ? { kind: "supplier", id, label: "Supplier" } : null;
    case "ticket": return id ? { kind: "ticket", id, label: `Ticket ${id}` } : null;
    case "page": return id && PAGE_IDS.test(id) ? { kind: "page", id, label: id.charAt(0).toUpperCase() + id.slice(1) } : null;
    default: return null;
  }
}

/** Opens the target with the admin's own navigation (NavigationContext). Returns true when something was opened. */
export function openTarget(t, nav) {
  if (!t || !nav) return false;
  if (t.kind === "order" && nav.onOpenOrder) { nav.onOpenOrder(t.id); return true; }
  if (t.kind === "case" && nav.onOpenCase) { nav.onOpenCase(t.id); return true; }
  if (t.kind === "supplier" && nav.onOpenSupplier) { nav.onOpenSupplier(t.id); return true; }
  if (t.kind === "ticket" && nav.onOpenTicket) { nav.onOpenTicket(t.id); return true; }
  if (t.kind === "page" && nav.onNavigateToPage) { nav.onNavigateToPage(t.id); return true; }
  return false;
}

export function timeAgo(iso, now = Date.now()) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Riyadh" });
}

/** The unread count (polled), the list (loaded when the bell opens), and read actions. */
export function useAdminMessages() {
  const [unread, setUnread] = useState(null);
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);
  const [soundOn] = useSoundSetting(API_BASE_URL, getStoredToken());
  useNotifySound(unread, 0, soundOn);      // a soft chime when a new message arrives

  const refreshCount = useCallback(() => {
    const h = authHeaders();
    if (!h) return;
    fetch(`${API_BASE_URL}/notifications/me/unread-count`, { headers: h })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive.current && d && typeof d.count === "number") setUnread(d.count); })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    const h = authHeaders();
    if (!h) return;
    setFailed(false);
    fetch(`${API_BASE_URL}/notifications/me`, { headers: h })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((list) => {
        if (!alive.current) return;
        if (!Array.isArray(list)) list = [];
        setItems(list);
        setUnread(list.filter((n) => !n.isRead).length);
      })
      .catch(() => { if (alive.current) setFailed(true); });
  }, []);

  useEffect(() => {
    alive.current = true;
    refreshCount();
    const id = setInterval(refreshCount, POLL_MS);
    const onShow = () => { if (!document.hidden) refreshCount(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { alive.current = false; clearInterval(id); document.removeEventListener("visibilitychange", onShow); };
  }, [refreshCount]);

  const markRead = useCallback((n) => {
    if (!n || n.isRead) return;
    setItems((cur) => (cur ? cur.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) : cur));
    setUnread((u) => (typeof u === "number" ? Math.max(0, u - 1) : u));
    const h = authHeaders();
    if (h) fetch(`${API_BASE_URL}/notifications/me/${encodeURIComponent(n.id)}/read`, { method: "PATCH", headers: h }).catch(() => {});
  }, []);

  const markAll = useCallback(() => {
    setItems((cur) => (cur ? cur.map((x) => ({ ...x, isRead: true })) : cur));
    setUnread(0);
    const h = authHeaders();
    if (h) fetch(`${API_BASE_URL}/notifications/me/read-all`, { method: "PATCH", headers: h }).catch(() => {});
  }, []);

  return { unread: unread || 0, items, failed, load, markRead, markAll };
}

const SHOWN = 20;

/** The "Messages" part of the bell's list. `onOpened` closes the list after a message opened its page. */
export function MessagesSection({ msgs, nav, onOpened, divider }) {
  const [expanded, setExpanded] = useState(null);
  const list = msgs.items ? msgs.items.slice(0, SHOWN) : null;
  const hasUnread = (msgs.items || []).some((n) => !n.isRead);
  const click = (n) => {
    msgs.markRead(n);
    const t = targetOf(n);
    if (openTarget(t, nav)) { if (onOpened) onOpened(); return; }
    setExpanded((cur) => (cur === n.id ? null : n.id));
  };
  return (
    <div style={{ borderTop: divider ? "6px solid #EEF1F4" : "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px 6px" }}>
        <span style={{ ...body, fontSize: 11, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", color: C.muted }}>
          Messages{msgs.unread > 0 ? ` · ${msgs.unread} new` : ""}
        </span>
        {hasUnread && (
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={msgs.markAll}
            style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.ink, background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline" }}>
            Mark all read
          </button>
        )}
      </div>
      {list === null && !msgs.failed && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "6px 14px 14px" }}>Loading…</div>}
      {msgs.failed && (
        <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "6px 14px 14px" }}>
          Could not load messages. <button type="button" onClick={msgs.load} style={{ ...body, fontSize: 12.5, fontWeight: 700, background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline", color: C.ink }}>Try again</button>
        </div>
      )}
      {list && list.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "6px 14px 14px" }}>No messages yet.</div>}
      {list && list.length > 0 && (
        <div role="list" style={{ maxHeight: 360, overflowY: "auto" }}>
          {list.map((n) => {
            const t = targetOf(n);
            const open = expanded === n.id;
            return (
              <div key={n.id} role="listitem">
                <div role="button" tabIndex={0} data-testid="admin-message"
                  onClick={() => click(n)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); click(n); } }}
                  style={{ display: "flex", gap: 10, padding: "10px 14px", cursor: "pointer", borderTop: `1px solid ${C.line}`, background: n.isRead ? "#fff" : "#FFF8E5", boxShadow: n.isRead ? "none" : `inset 3px 0 0 ${C.signal}` }}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, marginTop: 5, flexShrink: 0, background: n.isRead ? "transparent" : C.signal }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ ...body, fontSize: 12.5, fontWeight: n.isRead ? 600 : 800, color: C.ink, lineHeight: "17px" }}>{n.title}</div>
                    {n.body && (
                      <div style={{ ...body, fontSize: 11.5, color: C.muted, lineHeight: "16px", marginTop: 2, whiteSpace: "pre-line", ...(open ? {} : { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>{n.body}</div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
                      <span style={{ ...body, fontSize: 10.5, color: C.muted }}>{timeAgo(n.createdAt)}</span>
                      {t && <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.ink }}>{t.label} →</span>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
