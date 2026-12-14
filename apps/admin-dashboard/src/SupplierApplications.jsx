import React, { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { C, body, disp, mono, SHADOW } from "./theme";
import { Badge } from "./components/ui";
import { TrustBadge } from "./SupplierVerificationCard";
import { API_BASE_URL, getStoredToken } from "./auth";      // patch-supplier-note-translated: the preview of the translated note

// patch-supplier-applications: Admin > Suppliers > Applications. With many suppliers signing up, the waiting cards became a table:
// Ready to review (every document sent) / Still filling in / Need more info / Rejected, the longest waiting first, 50 at a time; clicking a
// row opens the side panel (what was sent, the contact, the decision with a message to the supplier, sent in Chinese and English).
// patch-suppliers-navy: the list tabs on navy, the table header in navy, the side panel with a navy top.
const DOCS = [["license", "Business licence photo"], ["creditCode", "Credit code"], ["outsidePhotos", "Outside photos"], ["insidePhotos", "Inside photos"], ["location", "Location"]];
const PAGE = 50;
const isComplete = (s) => Boolean(s.verification && s.verification.required && s.verification.sent >= s.verification.required);
export const applicationGroup = (s) => (s.verificationStatus === "more_info" ? "more_info" : s.verificationStatus === "rejected" ? "rejected" : s.verificationStatus === "pending" ? (isComplete(s) ? "ready" : "filling") : null);
const since = (at) => {
  const ms = Date.now() - new Date(at).getTime();
  const h = Math.floor(ms / 3600000);
  if (h < 1) return "just now";
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} days`;
};
const shortDate = (at) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export default function SupplierApplications({ suppliers, startTab = "ready", actioningId, onDecide, onOpenSupplier }) {
  const groups = useMemo(() => {
    const g = { ready: [], filling: [], more_info: [], rejected: [] };
    for (const s of suppliers) { const k = applicationGroup(s); if (k) g[k].push(s); }
    // the longest waiting first (for Need more info: since Leap asked); rejected: the latest first
    const waitFrom = (s) => new Date(s.verificationStatus === "more_info" && s.reviewedAt ? s.reviewedAt : s.createdAt).getTime();
    for (const k of ["ready", "filling", "more_info"]) g[k].sort((a, b) => waitFrom(a) - waitFrom(b));
    g.rejected.sort((a, b) => new Date(b.reviewedAt || b.createdAt) - new Date(a.reviewedAt || a.createdAt));
    return g;
  }, [suppliers]);
  // the chosen list, or the first one that has someone in it
  const firstTab = (want) => (groups[want] && groups[want].length ? want : ["ready", "filling", "more_info", "rejected"].find((k) => groups[k].length) || want);
  const [tab, setTab] = useState(() => firstTab(startTab));
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState(null);
  const [decision, setDecision] = useState(null);      // { status: 'more_info' | 'rejected', text }
  useEffect(() => { setTab(firstTab(startTab)); }, [startTab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setShown(PAGE); }, [tab]);
  const rows = groups[tab] || [];
  // the panel follows the list: the chosen one, or the first of the list
  const open = rows.find((s) => s.id === openId) || rows[0] || null;
  useEffect(() => { setDecision(null); }, [open && open.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // patch-supplier-note-translated: what the supplier will read (in Chinese, Turkish or Arabic), a moment after typing stops
  const [notePreview, setNotePreview] = useState(null);      // { lang, text, translated } | { loading } | null
  const noteText = decision ? decision.text.trim() : '';
  useEffect(() => {
    if (!open || !noteText) { setNotePreview(null); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      setNotePreview({ loading: true });
      fetch(`${API_BASE_URL}/supplier/${open.id}/note-preview`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}`, "Content-Type": "application/json" }, body: JSON.stringify({ message: noteText }) })
        .then((r) => (r.ok ? r.json() : null)).then((d) => { if (live) setNotePreview(d); }).catch(() => { if (live) setNotePreview(null); });
    }, 700);
    return () => { live = false; clearTimeout(timer); };
  }, [open && open.id, noteText]); // eslint-disable-line react-hooks/exhaustive-deps
  const LANG_NAME = { zh: "Chinese", tr: "Turkish", ar: "Arabic", en: "English" };

  const tabs = [["ready", "Ready to review"], ["filling", "Still filling in"], ["more_info", "Need more info"], ["rejected", "Rejected"]];
  const pill = (active) => ({ ...body, height: 32, padding: "0 14px", borderRadius: 999, border: `1px solid ${active ? C.navy : C.lineStrong}`, background: active ? C.navy : "#fff", color: active ? C.signal : C.ink, fontSize: 12.5, fontWeight: 800, cursor: "pointer" });
  const state = (s) => {
    const g = applicationGroup(s);
    if (g === "ready") return <Badge label="Ready" color={C.amberInk} bg={C.amberBg} />;
    if (g === "filling") return <Badge label="Filling in" color={C.muted} bg="#EEF0F3" />;
    if (g === "more_info") return <Badge label="More info asked" color={C.amberInk} bg={C.amberBg} />;
    return <Badge label="Rejected" color={C.redInk} bg={C.redBg} />;
  };
  const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#C9D6E0", background: C.navy, padding: "10px 12px", borderBottom: "none", whiteSpace: "nowrap" };
  const td = { ...body, fontSize: 13, color: C.ink, padding: "10px 12px", borderBottom: `1px solid ${C.line}`, verticalAlign: "middle" };

  return (
    <section aria-label="Applications" data-testid="supplier-applications" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink, marginRight: 6 }}>Applications</span>
        {tabs.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} style={pill(tab === id)} aria-pressed={tab === id}>{label} ({groups[id].length})</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: open ? "minmax(0, 1fr) 400px" : "1fr", gap: 16, alignItems: "start" }}>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden", boxShadow: SHADOW.card }}>
          {rows.length === 0 ? (
            <div style={{ ...body, padding: 32, textAlign: "center", color: C.muted, fontSize: 13 }}>Nothing here.</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Company</th><th style={th}>Country</th><th style={th}>Details sent</th><th style={th}>Products</th><th style={th}>{tab === "rejected" ? "Rejected" : "Waiting"}</th><th style={th}>State</th></tr></thead>
              <tbody>
                {rows.slice(0, shown).map((s) => {
                  const v = s.verification; const pct = v && v.required ? Math.min(100, Math.round((v.sent / v.required) * 100)) : 0;
                  const active = open && open.id === s.id;
                  return (
                    <tr key={s.id} data-testid={`application-row-${s.id}`} onClick={() => setOpenId(s.id)} style={{ cursor: "pointer", background: active ? C.goldTint : "transparent", boxShadow: active ? `inset 3px 0 0 ${C.signal}` : "none" }}>
                      <td style={td}><div style={{ fontWeight: 700, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>{s.contactEmail && <div style={{ fontSize: 11.5, color: C.muted }}>{s.contactEmail}</div>}</td>
                      <td style={td}>{s.country || "—"}</td>
                      <td style={td}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ width: 90, height: 6, borderRadius: 3, background: "#E7E9ED", overflow: "hidden" }}><span style={{ display: "block", width: `${pct}%`, height: "100%", background: C.gauge }} /></span>
                          <span style={{ ...mono, fontSize: 12 }}>{v ? `${v.sent}/${v.required}` : "—"}</span>
                        </div>
                      </td>
                      <td style={td}>{s.listingCount ? s.listingCount.toLocaleString() : "0"}</td>
                      <td style={td}>{tab === "rejected" ? shortDate(s.reviewedAt || s.createdAt) : since(s.verificationStatus === "more_info" && s.reviewedAt ? s.reviewedAt : s.createdAt)}</td>
                      <td style={td}>{state(s)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {rows.length > shown && (
            <div style={{ padding: 12, textAlign: "center" }}>
              <button type="button" onClick={() => setShown((n) => n + PAGE)} style={pill(false)}>Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}</button>
            </div>
          )}
        </div>

        {open && (
          <aside data-testid="application-panel" style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, boxShadow: SHADOW.card, display: "flex", flexDirection: "column", gap: 10, overflow: "hidden" }}>
            <div style={{ margin: "-18px -18px 4px", padding: "14px 18px", background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ ...disp, fontSize: 18, fontWeight: 800, color: "#fff" }}>{open.name}</span>
                {open.signupSource === "self" && <Badge label="Signed up" color={C.navy} bg="#EEF2F6" />}
              </div>
              <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 2 }}>{[open.contactName, open.contactEmail, open.contactPhone, `signed up ${shortDate(open.createdAt)}`].filter(Boolean).join(" · ")}</div>
              {open.country && <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>{open.country}</div>}
            </div>
            <div>
              {DOCS.map(([key, label]) => {
                const known = Boolean(open.verification);
                const sent = known && !(open.verification.missing || []).includes(key);
                return (
                  <div key={key} style={{ ...body, display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "7px 0", borderBottom: `1px dashed ${C.line}` }}>
                    <span>{label}</span>
                    <span style={{ fontWeight: 800, color: sent ? C.gaugeInk : C.redInk }}>{sent ? "✓ sent" : "not yet"}</span>
                  </div>
                );
              })}
              <div style={{ ...body, display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "7px 0", borderBottom: `1px dashed ${C.line}` }}>
                <span>Payout account</span>
                <span style={{ fontWeight: 800, color: open.hasPayoutMethod ? C.gaugeInk : C.redInk }}>{open.hasPayoutMethod ? "✓ added" : "not yet"}</span>
              </div>
              <div style={{ ...body, display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "7px 0" }}>
                <span>Products prepared</span><span style={{ fontWeight: 800 }}>{(open.listingCount || 0).toLocaleString()}</span>
              </div>
              {open.verification && open.verification.trust && <div style={{ marginTop: 4 }}><TrustBadge trust={open.verification.trust} small /></div>}
            </div>
            <button type="button" onClick={() => onOpenSupplier(open.id)} style={{ ...body, alignSelf: "flex-start", background: "none", border: "none", padding: 0, color: C.ink, fontSize: 13, fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}>
              Open the full verification (photos, checklist, notes) ›
            </button>
            {open.reviewMessage && open.verificationStatus !== "verified" && (
              <div style={{ ...body, fontSize: 12.5, padding: "8px 10px", borderRadius: 10, background: open.verificationStatus === "rejected" ? C.redBg : C.amberBg, color: open.verificationStatus === "rejected" ? C.redInk : C.amberInk }}>
                <b>{open.verificationStatus === "rejected" ? "Reason given" : "Leap asked"}{open.reviewedAt ? ` (${shortDate(open.reviewedAt)})` : ""}:</b> <span style={{ whiteSpace: "pre-wrap" }}>{open.reviewMessage}</span>
              </div>
            )}
            {open.verificationStatus === "pending" && !isComplete(open) && (
              <div style={{ ...body, fontSize: 12, color: C.muted }}>Not every document is sent yet. You can still decide now.</div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" data-testid="application-approve" disabled={actioningId === open.id} onClick={() => onDecide(open.id, "verified")}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 14px", borderRadius: 10, border: "none", background: C.gauge, color: "#fff", fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: actioningId === open.id ? 0.5 : 1 }}>
                <Check size={14} />Approve
              </button>
              {open.verificationStatus !== "rejected" && (
                <button type="button" disabled={actioningId === open.id} onClick={() => setDecision({ status: "more_info", text: "" })}
                  style={{ ...body, height: 38, padding: "0 12px", borderRadius: 10, border: `1px solid ${C.signal}`, background: decision && decision.status === "more_info" ? C.goldTint : "#fff", color: C.amberInk, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                  Ask for more info
                </button>
              )}
              {open.verificationStatus !== "rejected" && (
                <button type="button" disabled={actioningId === open.id} onClick={() => setDecision({ status: "rejected", text: "" })}
                  style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.redInk}`, background: decision && decision.status === "rejected" ? C.redBg : "#fff", color: C.redInk, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                  <X size={14} />Reject
                </button>
              )}
            </div>
            {decision && (
              <div data-testid="application-decision" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <textarea value={decision.text} onChange={(e) => setDecision({ ...decision, text: e.target.value })} rows={3} autoFocus maxLength={2000} aria-label="Message to the supplier"
                  placeholder={decision.status === "more_info" ? "What the supplier needs to send (e.g. a clearer business licence photo)…" : "Why it is not approved (optional, the supplier sees it)…"}
                  style={{ ...body, fontSize: 13, padding: "8px 10px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, resize: "vertical" }} />
                {notePreview && (notePreview.loading || notePreview.lang) && (
                  <div data-testid="note-preview" style={{ ...body, fontSize: 12.5, background: C.goldTint || "#FEF6E0", borderRadius: 10, padding: "8px 10px", color: C.ink }}>
                    {notePreview.loading ? "Translating…"
                      : notePreview.translated ? <><b>The supplier will read ({LANG_NAME[notePreview.lang] || notePreview.lang}):</b><div dir={notePreview.lang === "ar" ? "rtl" : "auto"} style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{notePreview.text}</div><div style={{ marginTop: 4, fontSize: 11, color: C.muted }}>Your English is shown under it.</div></>
                      : notePreview.lang === "en" ? "This supplier reads English: your note is sent as written."
                      : "Translation is not available right now: your note will be sent as written."}
                  </div>
                )}
                <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{decision.status === "rejected" ? "Rejecting takes this supplier's products off sale. " : ""}The supplier is told in the portal and by email, in their own language; your note is translated for them, with your original under it.</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" disabled={actioningId === open.id || (decision.status === "more_info" && !decision.text.trim())}
                    onClick={() => onDecide(open.id, decision.status, decision.text.trim())}
                    style={{ ...body, height: 34, padding: "0 14px", borderRadius: 10, border: "none", background: decision.status === "rejected" ? C.red : C.navy, color: "#fff", fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: actioningId === open.id || (decision.status === "more_info" && !decision.text.trim()) ? 0.5 : 1 }}>
                    {decision.status === "rejected" ? "Reject the supplier" : "Send the request"}
                  </button>
                  <button type="button" onClick={() => setDecision(null)} style={{ ...body, height: 34, padding: "0 12px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, background: "#fff", color: C.ink, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
