import React, { useEffect, useState } from "react";
import { Check, ExternalLink, ShieldCheck } from "lucide-react";
import { C, body, disp, mono } from "./theme";
import { EnlargeablePhoto } from "./components/ui";
import { API_BASE_URL, SessionExpiredError, getStoredToken, fetchSupplierVerification, setSupplierVerificationCheck, saveSupplierVerificationNotes } from "./auth";

// patch-supplier-verification: Suppliers > a supplier > "Verification & trust". What the supplier sent (license, credit code, premises photos,
// location, contact, business details), a "Checked" switch per item for Leap, Leap's private notes, and the trust level that follows from the
// checklist: every item checked = Verified shop / warehouse. Approve does not depend on it (confirmed with the person).
const src = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);
const PREMISES = { shop: "Shop", warehouse: "Warehouse", both: "Shop and warehouse" };
const MISSING = { license: "license photo", creditCode: "credit code", outsidePhotos: "outside photo", insidePhotos: "inside photo", location: "location", contact: "contact person", business: "business details" };      // patch-verify-contact-required
const when = (at) => (at ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

export function TrustBadge({ trust, small = false }) {
  if (!trust) return null;
  const tone = trust.level === "verified" ? [C.gaugeInk, C.gaugeBg] : trust.level === "partial" ? [C.amberInk, C.amberBg] : [C.muted, "#EEEFF1"];
  return (
    <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, fontSize: small ? 11 : 12, fontWeight: 800, color: tone[0], background: tone[1], borderRadius: 999, padding: small ? "2px 8px" : "4px 11px", whiteSpace: "nowrap" }}>
      {trust.level === "verified" ? <ShieldCheck size={small ? 12 : 13} /> : null}{trust.label}
    </span>
  );
}

// ---- patch-supplier-lock (migration 174): the supplier's change requests (documents and payout account): waiting ones to approve or reject,
// and the history (nothing is ever replaced without an approval, and every old version is kept).
export async function changesApi(method, path, body) {      // patch-supplier-page: also used by the supplier page's Money tab
  const r = await fetch(`${API_BASE_URL}/supplier-changes${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const CHANGE_LABEL = { premisesType: "Premises type", licensePhotoUrl: "License photo", creditCode: "Credit / registration code", legalRepName: "Legal representative", addressText: "Address", location: "Map position", licenseExpiresOn: "License valid until", licenseNoExpiry: "License valid until", photos: "Premises photos" };
const STATUS_TONE = { pending: ["#8A5A00", "#FFF1D6", "Waiting"], approved: ["#0F6B47", "#DDF5EA", "Approved"], rejected: ["#B42318", "#FDE4E1", "Rejected"], cancelled: ["#475467", "#EEF0F3", "Cancelled"] };
const statusPill = (st) => { const [fg, bg, text] = STATUS_TONE[st] || STATUS_TONE.cancelled; return <span style={{ ...body, fontSize: 11, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>{text}</span>; };
const fmtDay = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const until = (x) => (!x ? "—" : x.licenseNoExpiry ? "No expiry date" : fmtDay(x.licenseExpiresOn));
const accountLine = (a) => (a ? `${a.bankName} — ${a.accountNumber ? a.accountNumber : `•••• ${a.accountLast4}`} · ${a.accountHolderName}` : "—");

export function DecideButtons({ id, onDone, onSessionExpired, approveLabel = "Approve" }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState(null);
  const go = async (approve) => {
    setBusy(true); setErr(null);
    try { await changesApi("POST", `/${id}/${approve ? "approve" : "reject"}`, approve ? {} : { reason }); onDone(); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setErr(e.message); } finally { setBusy(false); }
  };
  const btn = (bg, fg, border) => ({ ...body, height: 32, padding: "0 14px", borderRadius: 9, border: `1px solid ${border}`, background: bg, color: fg, fontSize: 12.5, fontWeight: 800, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1 });
  return (
    <div style={{ marginTop: 10 }}>
      {!rejecting ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" data-testid="change-approve" disabled={busy} onClick={() => go(true)} style={btn(C.gauge, "#fff", C.gauge)}><Check size={13} style={{ verticalAlign: -2 }} /> {approveLabel}</button>
          <button type="button" data-testid="change-reject" disabled={busy} onClick={() => setRejecting(true)} style={btn("#fff", C.redInk, "#F2C4BF")}>Reject…</button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Why it is not accepted (the supplier reads this)" aria-label="Reason"
            style={{ ...body, width: "100%", boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "8px 10px", fontSize: 12.5 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={busy || !reason.trim()} onClick={() => go(false)} style={btn(reason.trim() ? C.red : "#D1D5DB", "#fff", reason.trim() ? C.red : "#D1D5DB")}>Reject the change</button>
            <button type="button" disabled={busy} onClick={() => { setRejecting(false); setReason(""); }} style={btn("#fff", C.ink, C.lineStrong)}>Back</button>
          </div>
        </div>
      )}
      {err && <div role="alert" style={{ ...body, fontSize: 12, color: C.redInk, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

// ---- patch-trust-redesign: the Documents & trust tab, redesigned. Three columns:
//   left   the trust ring (N of 7 checked, the badge it gives) and the 7 items, each with a note when something new waits; a click jumps to it
//   middle the waiting change (approved now -> asked for, Approve / Reject), then each document with its own Checked button (who, when):
//          license (photo, valid-until timeline to the reminder, expiry and freeze, every version kept), code, photos (waiting ones dashed),
//          location (address + map), contact, business details
//   right  Leap's notes, the history (changes, checks), what was sent
const CHECK_NAMES = [["license", "License photo", "sv-license"], ["creditCode", "Credit code", "sv-license"], ["outsidePhotos", "Outside photos", "sv-photos"], ["insidePhotos", "Inside photos", "sv-photos"], ["location", "Location", "sv-location"], ["contact", "Contact answered", "sv-contact"], ["business", "Business details", "sv-contact"]];
const SV_CSS = `
.sv-cols{display:grid;grid-template-columns:250px minmax(0,1fr) 310px;gap:16px;align-items:start}
.sv-rail{position:sticky;top:12px}
.sv-step{display:flex;gap:10px;align-items:center;width:100%;padding:10px 14px;border:none;border-top:1px solid ${C.line};background:#fff;cursor:pointer;text-align:left;font-size:13px}
.sv-step:hover{background:#F7F8FA}
@media(max-width:1250px){.sv-cols{grid-template-columns:230px minmax(0,1fr)}.sv-right{grid-column:1/-1}}
@media(max-width:820px){.sv-cols{grid-template-columns:minmax(0,1fr)}.sv-rail{position:static}.sv-two{grid-template-columns:minmax(0,1fr)!important}}
`;
const navyHead = (label, title, right = null) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", flexWrap: "wrap" }}>
    {label && <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{label}</span>}
    <span style={{ ...disp, fontSize: 13.5, fontWeight: 800 }}>{title}</span>
    {right && <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: C.onNavyMuted }}>{right}</span>}
  </div>
);
const panel = { background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", overflow: "hidden", minWidth: 0 };

export default function SupplierVerificationCard({ supplierId, onSessionExpired, hideBank = false, onChanged = null }) {      // patch-supplier-page: hideBank (the Money tab has it), onChanged (the page's numbers)
  const [v, setV] = useState(null);
  const [error, setError] = useState(null);
  const [busyItem, setBusyItem] = useState(null);
  const [notes, setNotes] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [changes, setChanges] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) { onSessionExpired(); return; } setError(err.message); };
  const take = (d) => { setV(d); setNotes(d.adminNotes || ""); };
  const loadChanges = () => changesApi("GET", `/supplier/${encodeURIComponent(supplierId)}`).then(setChanges).catch(fail);
  useEffect(() => { fetchSupplierVerification(getStoredToken(), supplierId).then(take).catch(fail); loadChanges(); }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps
  const afterDecision = () => { loadChanges(); fetchSupplierVerification(getStoredToken(), supplierId).then(take).catch(fail); if (onChanged) onChanged(); };
  const toggle = async (item) => {
    setBusyItem(item); setError(null);
    try { take(await setSupplierVerificationCheck(getStoredToken(), supplierId, item, !v.checks[item])); if (onChanged) onChanged(); } catch (err) { fail(err); } finally { setBusyItem(null); }
  };
  const saveNotes = async () => {
    setSavingNotes(true); setError(null);
    try { take(await saveSupplierVerificationNotes(getStoredToken(), supplierId, notes)); setNotesSaved(true); } catch (err) { fail(err); } finally { setSavingNotes(false); }
  };

  if (!v) return <div style={{ ...panel, padding: 18, ...body, fontSize: 13, color: error ? C.redInk : C.muted }}>{error || "Loading the verification…"}</div>;

  const pending = changes ? changes.verification.find((r) => r.status === "pending") : null;
  const pc = pending ? pending.changed : [];
  const prevPhotos = pending && pending.previous ? pending.previous.photos || {} : {};
  const newPhotos = (kind) => (pending && pending.requested ? ((pending.requested.photos || {})[kind] || []).filter((u) => !(prevPhotos[kind] || []).includes(u)) : []);
  const waitNote = {
    license: pc.some((k) => k === "licensePhotoUrl" || k === "licenseExpiresOn" || k === "licenseNoExpiry") ? "new version" : null,
    creditCode: pc.includes("creditCode") ? "new code" : null,
    outsidePhotos: newPhotos("outside").length ? `${newPhotos("outside").length} new photo${newPhotos("outside").length === 1 ? "" : "s"}` : null,
    insidePhotos: newPhotos("inside").length ? `${newPhotos("inside").length} new photo${newPhotos("inside").length === 1 ? "" : "s"}` : null,
    location: pc.includes("addressText") || pc.includes("location") ? "new address" : null,
    business: pc.includes("premisesType") ? "new premises type" : null,
  };
  const checkedN = CHECK_NAMES.filter(([k]) => v.checks[k]).length;
  const jump = (id) => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const thumb = (url, w = 120, h = 90, extra = {}) => <EnlargeablePhoto key={url} src={src(url)} style={{ width: w, height: h, objectFit: "cover", borderRadius: 10, border: `1px solid ${C.line}`, display: "block", ...extra }} />;

  const checkButton = (item) => {
    const c = v.checks[item];
    return (
      <button type="button" onClick={() => toggle(item)} disabled={busyItem === item} aria-pressed={Boolean(c)} data-testid={`check-${item}`}
        style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 14px", borderRadius: 999, cursor: "pointer", fontSize: 12, fontWeight: 800,
          border: `1px solid ${c ? C.gauge : C.lineStrong}`, background: c ? C.gauge : "#fff", color: c ? "#fff" : C.ink, opacity: busyItem === item ? 0.6 : 1 }}>
        <Check size={13} /> {c ? "Checked" : "Mark checked"}
      </button>
    );
  };
  const docHead = (title, item, note = null, top = false) => {
    const c = v.checks[item];
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: `1px solid ${C.line}`, borderTop: top ? `1px solid ${C.line}` : "none", flexWrap: "wrap" }}>
        <span style={{ ...disp, fontSize: 15, fontWeight: 800, color: C.ink }}>{title}</span>
        <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{c ? `checked${c.checkedBy ? ` by ${c.checkedBy}` : ""} · ${when(c.checkedAt)}` : "not checked yet"}{note ? ` · ${note}` : ""}</span>
        {checkButton(item)}
      </div>
    );
  };
  const row = (label, value, extra = null, w = 160) => (
    <div style={{ display: "grid", gridTemplateColumns: `${w}px minmax(0, 1fr)`, gap: 10, padding: "4px 0", alignItems: "baseline" }}>
      <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{label}</span>
      <span style={{ ...body, fontSize: 13, color: value ? C.ink : C.muted, minWidth: 0, overflowWrap: "anywhere" }}>{value || "—"}{extra}</span>
    </div>
  );
  const codeNote = v.creditCodeCheck === "valid" ? <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gaugeInk, marginLeft: 8 }}>✓ China credit code: format and check character correct</span>
    : v.creditCodeCheck === "check_digit_wrong" ? <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.redInk, marginLeft: 8 }}>⚠ the check character does not match (typo, or not a real code)</span>
    : v.creditCodeCheck === "not_uscc" ? <span style={{ ...body, fontSize: 11.5, color: C.muted, marginLeft: 8 }}>not a China 18-character code (another country's number?)</span> : null;
  const hasPin = v.latitude !== null && v.latitude !== undefined && v.longitude !== null;
  const lat = v.latitude, lng = v.longitude;
  const L = v.license || {};

  // the license timeline: today, the reminder (7 days before), the expiry, the freeze (10 days after)
  let timeline = null;
  if (v.licenseExpiresOn && !v.licenseNoExpiry) {
    const D = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00`).getTime();
    const exp = D(v.licenseExpiresOn), today = D(new Date().toISOString()), rem = exp - 7 * 864e5, frz = exp + 10 * 864e5;
    const start = Math.min(today, rem - 23 * 864e5), end = Math.max(frz, today);
    const pct = (t) => `${Math.max(0, Math.min(100, ((t - start) / (end - start)) * 100))}%`;
    const f = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    timeline = (
      <div data-testid="license-timeline" style={{ marginTop: 12 }}>
        <div style={{ position: "relative", height: 10, borderRadius: 99, background: `linear-gradient(90deg, ${C.gauge} 0 ${pct(rem)}, ${C.amber} ${pct(rem)} ${pct(exp)}, ${C.red} ${pct(exp)} 100%)` }}>
          {[[rem, C.ink], [exp, C.ink], [frz, C.red]].map(([t, col], i) => <span key={i} style={{ position: "absolute", top: -5, left: pct(t), width: 2, height: 20, background: col }} />)}
          <span title="today" style={{ position: "absolute", top: -4, left: `calc(${pct(today)} - 9px)`, width: 18, height: 18, borderRadius: "50%", background: "#fff", border: `3px solid ${C.navy}` }} />
        </div>
        <div style={{ ...body, display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8, fontSize: 11.5, color: C.muted }}>
          <span>● today {f(today)}</span><span>▏reminder {f(rem)}</span><span>▏expires {f(exp)}</span><span style={{ color: C.redInk }}>▏frozen {f(frz)} if not renewed</span>
        </div>
      </div>
    );
  }
  // every license version: the waiting one, the one in use, the replaced ones (from the approved changes)
  const versions = [];
  if (changes) {
    const olds = changes.verification.filter((r) => r.status === "approved" && r.previous && r.previous.licensePhotoUrl && (r.changed || []).includes("licensePhotoUrl")).sort((a, b) => new Date(a.decidedAt) - new Date(b.decidedAt));
    olds.forEach((r, i) => versions.push({ n: i + 1, url: r.previous.licensePhotoUrl, kind: "old", text: `replaced ${fmtDay(r.decidedAt)}`, until: until(r.previous) }));
    if (v.licensePhotoUrl) versions.push({ n: olds.length + 1, url: v.licensePhotoUrl, kind: "current", text: "in use", until: until(v) });
    if (pending && pending.requested && pc.includes("licensePhotoUrl") && pending.requested.licensePhotoUrl) versions.push({ n: olds.length + 2, url: pending.requested.licensePhotoUrl, kind: "waiting", text: "waiting", until: until(pending.requested) });
    versions.reverse();
  }
  // the history: changes asked for / decided, items checked, documents complete
  const history = [
    ...(changes ? changes.verification.map((r) => ({ at: r.status === "pending" ? (r.updatedAt || r.createdAt) : (r.decidedAt || r.createdAt), head: r.status === "pending" ? "Asked" : r.status === "approved" ? "Approved" : r.status === "rejected" ? "Rejected" : "Cancelled",
      text: [...new Set((r.changed || []).map((k) => CHANGE_LABEL[k] || k))].join(", "), sub: [r.decidedBy, r.reason ? `“${r.reason}”` : null, r.status === "pending" ? "waiting" : null].filter(Boolean).join(" · "), tone: r.status })) : []),
    ...CHECK_NAMES.filter(([k]) => v.checks[k] && v.checks[k].checkedAt).map(([k, name]) => ({ at: v.checks[k].checkedAt, head: "Checked", text: name, sub: v.checks[k].checkedBy || "", tone: "check" })),
    ...(v.submittedAt ? [{ at: v.submittedAt, head: "Sent", text: "every required document", sub: "supplier", tone: "sent" }] : []),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  const toneColor = { pending: C.amber, approved: C.gauge, rejected: C.red, cancelled: C.muted, check: C.navy, sent: C.signal };

  // ---- the waiting change
  const prev = pending ? pending.previous || {} : {}; const req = pending ? pending.requested || {} : {};
  const shown = pending ? [...new Set(pc.map((k) => (k === "licenseNoExpiry" ? "licenseExpiresOn" : k)))].filter((k) => k !== "photos") : [];
  const cell = (k, x) => k === "licensePhotoUrl" ? (x.licensePhotoUrl ? thumb(x.licensePhotoUrl, 110, 76) : "—")
    : k === "premisesType" ? (PREMISES[x.premisesType] || "—") : k === "location" ? (x.latitude !== null && x.latitude !== undefined ? <span style={mono}>{Number(x.latitude).toFixed(6)}, {Number(x.longitude).toFixed(6)}</span> : "—")
    : k === "licenseExpiresOn" ? until(x) : (x[k] || "—");
  const allNew = ["outside", "inside"].flatMap((kind) => newPhotos(kind).map((u) => [kind, u]));
  const pendingBox = pending && (
    <section id="sv-change" data-testid="change-pending" style={{ border: "2px solid #F0D9A8", background: "#FFFBF0", borderRadius: 14, overflow: "hidden", scrollMarginTop: 12 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "12px 16px", background: C.amberBg, color: C.amberInk }}>
        <span style={{ ...disp, fontSize: 14, fontWeight: 800 }}>⏳ Change asked for · waiting for you</span>
        <span style={{ ...body, fontSize: 12 }}>sent {when(pending.updatedAt || pending.createdAt)} · the approved version stays in force until you decide</span>
      </div>
      <div className="sv-two" style={{ display: "grid", gridTemplateColumns: "150px minmax(0, 1fr) 20px minmax(0, 1fr)", gap: "8px 12px", alignItems: "center", padding: "14px 16px" }}>
        <span /><span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted }}>Approved now</span><span /><span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted }}>Asked for</span>
        {shown.map((k) => (
          <React.Fragment key={k}>
            <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{CHANGE_LABEL[k]}</span>
            <span style={{ ...body, fontSize: 13, color: C.muted, textDecoration: k === "licensePhotoUrl" ? "none" : "line-through" }}>{cell(k, prev)}</span>
            <span style={{ color: C.muted }}>→</span>
            <span style={{ ...body, fontSize: 13, fontWeight: 800, color: C.ink }}>{cell(k, req)}</span>
          </React.Fragment>
        ))}
        {allNew.length > 0 && (
          <React.Fragment>
            <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>New photos</span><span style={{ color: C.muted }}>—</span><span style={{ color: C.muted }}>+</span>
            <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{allNew.map(([kind, u]) => <span key={u} style={{ textAlign: "center" }}>{thumb(u, 86, 62)}<span style={{ ...body, fontSize: 10.5, color: C.muted }}>{kind}</span></span>)}</span>
          </React.Fragment>
        )}
      </div>
      <div style={{ padding: "0 16px 14px" }}>
        <div style={{ ...body, fontSize: 11.5, color: C.muted }}>Approving puts the new version in force, keeps the old one in the history and ticks the changed items as checked by you.{L.status === "frozen" && pc.some((k) => k.startsWith("license")) ? " The store is frozen for its expired license: approving a valid new license unfreezes it." : ""}</div>
        <DecideButtons id={pending.id} onDone={afterDecision} onSessionExpired={onSessionExpired} approveLabel="Approve the change" />
      </div>
    </section>
  );

  // ---- the left rail
  const ring = 2 * Math.PI * 15.5;
  const rail = (
    <aside className="sv-rail" data-testid="trust-rail" style={panel}>
      <div style={{ padding: 16, textAlign: "center", background: `linear-gradient(160deg, ${C.navyDeep}, ${C.navy})`, color: "#fff" }}>
        <div style={{ width: 124, height: 124, margin: "4px auto 8px", position: "relative" }}>
          <svg viewBox="0 0 36 36" style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }} aria-hidden="true">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3.5" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke={checkedN === 7 ? "#3FBF7F" : C.signal} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - checkedN / 7)} style={{ transition: "stroke-dashoffset 0.3s" }} />
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span style={{ ...disp, fontSize: 28, fontWeight: 800 }}>{checkedN}</span><span style={{ ...body, fontSize: 11, color: C.onNavyMuted }}>of 7 checked</span>
          </div>
        </div>
        <div style={{ ...disp, fontSize: 13, fontWeight: 800, color: C.signal }}>{v.trust.level === "verified" ? v.trust.label : checkedN ? "Partly verified" : "Not checked yet"}</div>
        <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted, marginTop: 2 }}>{v.trust.level === "verified" ? "Buyers see the badge" : `All 7 checked = “${v.premisesType === "warehouse" ? "Verified warehouse" : v.premisesType === "both" ? "Verified shop & warehouse" : "Verified shop"}”`}</div>
      </div>
      {pending && (
        <button type="button" className="sv-step" onClick={() => jump("sv-change")} style={{ ...body, background: "#FFFBF0" }}>
          <span style={{ width: 22, height: 22, borderRadius: "50%", background: C.amber, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0 }}>!</span>
          <b>Change to approve</b><span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: C.amberInk }}>{pc.length} item{pc.length === 1 ? "" : "s"}</span>
        </button>
      )}
      {CHECK_NAMES.map(([k, name, target]) => {
        const on = Boolean(v.checks[k]);
        return (
          <button key={k} type="button" className="sv-step" onClick={() => jump(target)} style={body}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, background: on ? C.gauge : "#fff", color: "#fff", border: on ? "none" : "2px solid #C9CED6", boxSizing: "border-box" }}>{on ? "✓" : ""}</span>
            {name}<span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: waitNote[k] ? C.amberInk : C.muted, textAlign: "right" }}>{waitNote[k] || ""}</span>
          </button>
        );
      })}
    </aside>
  );

  // ---- the documents
  const docs = (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
      {pendingBox}
      <section id="sv-license" style={{ ...panel, scrollMarginTop: 12 }}>
        {navyHead("1 · 2", "Business license and code")}
        {docHead("License photo", "license", waitNote.license ? "a new version waits" : null)}
        <div className="sv-two" style={{ display: "grid", gridTemplateColumns: "220px minmax(0, 1fr)", gap: 16, padding: "14px 16px" }}>
          {v.licensePhotoUrl ? thumb(v.licensePhotoUrl, 220, 156) : <div style={{ width: 220, height: 156, borderRadius: 10, border: `2px dashed ${C.lineStrong}`, display: "flex", alignItems: "center", justifyContent: "center", ...body, fontSize: 12, color: C.muted }}>No license photo</div>}
          <div style={{ minWidth: 0 }}>
            {row("Valid until", v.licenseNoExpiry ? "No expiry date" : v.licenseExpiresOn ? fmtDay(v.licenseExpiresOn) : null,
              L.status && ["valid", "soon", "expired", "frozen"].includes(L.status) ? <span style={{ ...body, marginLeft: 8, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", color: L.status === "valid" ? C.gaugeInk : L.status === "soon" ? C.amberInk : C.redInk, background: L.status === "valid" ? C.gaugeBg : L.status === "soon" ? C.amberBg : C.redBg }}>
                {L.status === "valid" ? `${L.daysLeft} days left` : L.status === "soon" ? (L.daysLeft === 0 ? "expires today" : `${L.daysLeft} days left`) : L.status === "frozen" ? "expired · store frozen" : "expired"}</span> : null)}
            {row("Legal representative", v.legalRepName)}
            {timeline}
          </div>
        </div>
        {versions.length > 1 && (
          <div style={{ padding: "0 16px 14px" }}>
            <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, marginBottom: 8 }}>Versions · every one is kept</div>
            <div data-testid="license-versions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {versions.map((x) => (
                <div key={`${x.kind}-${x.n}`} style={{ display: "flex", gap: 8, alignItems: "center", padding: 6, borderRadius: 10, background: x.kind === "waiting" ? "#FFFBF0" : "#fff", border: x.kind === "current" ? `2px solid ${C.gauge}` : x.kind === "waiting" ? `2px dashed ${C.amber}` : `1px solid ${C.line}` }}>
                  {thumb(x.url, 50, 36, { borderRadius: 6 })}
                  <span style={{ ...body, fontSize: 11.5, lineHeight: 1.35 }}><b>v{x.n}</b> · {x.text}<br /><span style={{ color: C.muted }}>to {x.until}</span></span>
                </div>
              ))}
            </div>
          </div>
        )}
        {docHead("Credit / registration code", "creditCode", waitNote.creditCode ? "a new code waits" : null, true)}
        <div style={{ padding: "12px 16px 14px" }}>
          {v.creditCode ? <span style={{ ...mono, fontSize: 16, fontWeight: 800, letterSpacing: "0.04em" }}>{v.creditCode}</span> : <span style={{ ...body, color: C.muted }}>Not sent yet</span>}{codeNote}
          {v.creditCode && v.creditCodeCheck !== "not_uscc" && (
            <a href="https://www.gsxt.gov.cn" target="_blank" rel="noreferrer" style={{ ...body, display: "flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: C.torque, marginTop: 6 }}>Look the code up on gsxt.gov.cn (China's company register) <ExternalLink size={12} /></a>
          )}
        </div>
      </section>

      <section id="sv-photos" style={{ ...panel, scrollMarginTop: 12 }}>
        {navyHead("3 · 4", "Premises photos")}
        {[["outside", "outsidePhotos", "Outside, with the sign"], ["inside", "insidePhotos", "Inside, shelves and stock"]].map(([kind, item, title], i) => (
          <div key={kind}>
            {docHead(title, item, `${v.photos[kind].length} photo${v.photos[kind].length === 1 ? "" : "s"}${newPhotos(kind).length ? ` · ${newPhotos(kind).length} more waiting` : ""}`, i > 0)}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 8, padding: "12px 16px 14px" }}>
              {v.photos[kind].length === 0 && newPhotos(kind).length === 0 && <span style={{ ...body, fontSize: 12.5, color: C.muted }}>None yet</span>}
              {v.photos[kind].map((u) => thumb(u, "100%", 100))}
              {newPhotos(kind).map((u) => <div key={u} style={{ position: "relative" }}>{thumb(u, "100%", 100, { border: `2px dashed ${C.amber}` })}<span style={{ ...body, position: "absolute", left: 6, bottom: 6, fontSize: 10.5, fontWeight: 800, background: "rgba(7,32,47,0.78)", color: "#fff", borderRadius: 6, padding: "1px 6px" }}>waiting</span></div>)}
            </div>
          </div>
        ))}
      </section>

      <section id="sv-location" style={{ ...panel, scrollMarginTop: 12 }}>
        {navyHead("5", "Location")}
        {docHead("Address and map position", "location", waitNote.location ? "a new address waits" : null)}
        <div className="sv-two" style={{ display: "grid", gridTemplateColumns: hasPin ? "minmax(0, 1fr) minmax(0, 1.2fr)" : "1fr", gap: 14, padding: "14px 16px", alignItems: "start" }}>
          <div>
            {row("Address", v.addressText, null, 90)}
            {row("Position", hasPin ? <span style={mono}>{Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}</span> : null, null, 90)}
            {hasPin && (
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 6 }}>
                {[["OpenStreetMap", `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`], ["Google Maps", `https://www.google.com/maps?q=${lat},${lng}`], ["Amap 高德", `https://uri.amap.com/marker?position=${lng},${lat}`]].map(([name, href]) => (
                  <a key={name} href={href} target="_blank" rel="noreferrer" style={{ ...body, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 700, color: C.torque }}>{name} <ExternalLink size={11} /></a>
                ))}
              </div>
            )}
            {hasPin && <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>Compare the street view or satellite picture with the outside photos. In China, Amap's map is shifted a little from GPS: a pin a few hundred metres off there is normal.</div>}
          </div>
          {hasPin && <iframe title="Supplier location" src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.006},${lat - 0.004},${lng + 0.006},${lat + 0.004}&layer=mapnik&marker=${lat},${lng}`} style={{ width: "100%", height: 210, border: `1px solid ${C.line}`, borderRadius: 12 }} />}
        </div>
      </section>

      <section id="sv-contact" style={{ ...panel, scrollMarginTop: 12 }}>
        {navyHead("6 · 7", "Contact and business")}
        {docHead("Contact person", "contact", "was the phone answered?")}
        <div style={{ padding: "12px 16px 14px" }}>
          {row("Name", [v.contactName, v.contactRole].filter(Boolean).join(" · ") || null)}
          {row("Mobile", v.contactPhone ? <a href={`tel:${v.contactPhone.replace(/[^0-9+]/g, "")}`} style={{ ...mono, color: C.torque, fontWeight: 700 }}>{v.contactPhone}</a> : null)}
        </div>
        {docHead("Business details", "business", waitNote.business, true)}
        <div style={{ padding: "12px 16px 14px" }}>
          {row("Premises", [PREMISES[v.premisesType], v.warehouseSizeM2 ? `${Number(v.warehouseSizeM2).toLocaleString()} m²` : null, v.staffCount ? `${Number(v.staffCount).toLocaleString()} staff` : null, v.yearFounded ? `since ${v.yearFounded} (${new Date().getFullYear() - v.yearFounded} years)` : null].filter(Boolean).join(" · ") || null)}
          {row("Main brands", v.mainBrands ? <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>{v.mainBrands.split(/,\s*/).filter(Boolean).map((b) => <span key={b} style={{ ...body, background: C.navy, color: "#fff", borderRadius: 999, padding: "2px 10px", fontSize: 11.5, fontWeight: 700 }}>{b}</span>)}</span> : null)}
          {row("Main categories", v.mainCategories)}
        </div>
      </section>

      {/* the payout account: on the supplier page it is in the Money tab (hideBank) */}
      {changes && !hideBank && (
        <section data-testid="payout-account-section" style={panel}>
          {navyHead("Bank", "Payout account", "a change needs your approval")}
          <div style={{ padding: "12px 16px 14px" }}>
            {row("In use", changes.bank.current ? `${changes.bank.current.bankName} — •••• ${changes.bank.current.accountLast4} · ${changes.bank.current.accountHolderName}` : null)}
            {changes.bank.requests.filter((r) => r.status === "pending").map((r) => (
              <div key={r.id} data-testid="bank-change-pending" style={{ marginTop: 8, border: "1.5px solid #F0D9A8", background: "#FFFBF0", borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.amberInk }}>⏳ New payout account asked for · {when(r.createdAt)}</div>
                <div style={{ ...body, fontSize: 13, marginTop: 6 }}><span style={{ color: C.muted }}>From </span>{accountLine(r.previous)}</div>
                <div style={{ ...body, fontSize: 13, marginTop: 2, fontWeight: 800 }}><span style={{ color: C.muted, fontWeight: 500 }}>To </span><span style={mono}>{accountLine(r.requested)}</span></div>
                <DecideButtons id={r.id} onDone={afterDecision} onSessionExpired={onSessionExpired} approveLabel="Approve the new account" />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );

  // ---- the right column
  const right = (
    <div className="sv-right" style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
      <div style={panel}>
        {navyHead("Private", "Leap's notes", "the supplier never sees them")}
        <div style={{ padding: "12px 16px 14px" }}>
          <textarea value={notes} onChange={(e) => { setNotes(e.target.value); setNotesSaved(false); }} rows={5} aria-label="Leap's notes" placeholder="e.g. Video call with Mr Li on 9 Nov: showed the warehouse and the license original."
            style={{ ...body, width: "100%", boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "9px 12px", fontSize: 13, resize: "vertical", background: "#fff" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
            <span style={{ ...body, fontSize: 11.5, color: notesSaved ? C.gaugeInk : C.muted, fontWeight: notesSaved ? 800 : 500 }}>{notesSaved ? "✓ Notes saved" : v.adminNotesUpdatedAt ? `Last saved ${when(v.adminNotesUpdatedAt)}` : ""}</span>
            <button type="button" onClick={saveNotes} disabled={savingNotes || notes === (v.adminNotes || "")} style={{ ...body, marginLeft: "auto", height: 34, padding: "0 16px", borderRadius: 9, border: "none", background: savingNotes || notes === (v.adminNotes || "") ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>
              {savingNotes ? "Saving…" : "Save notes"}
            </button>
          </div>
        </div>
      </div>
      <div style={panel} data-testid="change-history">
        {navyHead("History", "What changed")}
        <div style={{ padding: "14px 16px 4px" }}>
          {history.length === 0 ? <div style={{ ...body, fontSize: 12.5, color: C.muted, paddingBottom: 10 }}>Nothing yet.</div> : (
            <div style={{ position: "relative", paddingLeft: 20 }}>
              <span style={{ position: "absolute", left: 6, top: 4, bottom: 10, width: 2, background: C.line }} />
              {history.slice(0, 30).map((h, i) => (
                <div key={i} style={{ position: "relative", paddingBottom: 13 }}>
                  <span style={{ position: "absolute", left: -18, top: 4, width: 10, height: 10, borderRadius: "50%", background: toneColor[h.tone] || C.navy, border: "2px solid #fff", boxShadow: `0 0 0 1px ${C.line}` }} />
                  <div style={{ ...body, fontSize: 12.5 }}><b>{h.head}:</b> {h.text}</div>
                  <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{when(h.at)}{h.sub ? ` · ${h.sub}` : ""}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div style={panel}>
        {navyHead("Sent", "Documents")}
        <div style={{ ...body, padding: "12px 16px 14px", fontSize: 13 }}>
          {v.sent} of {v.required} required items sent{v.submittedAt ? ` · complete since ${fmtDay(v.submittedAt)}` : ""}
          {v.missing.length > 0 && <div style={{ color: C.amberInk, fontSize: 12, fontWeight: 700, marginTop: 4 }}>Missing: {v.missing.map((m) => MISSING[m]).join(", ")}</div>}
          <div style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>{v.locked ? "🔒 Locked since approval: changes come as requests you approve." : "Not approved yet: the supplier can still change everything."}</div>
        </div>
      </div>
    </div>
  );

  return (
    <div data-testid="supplier-verification">
      <style>{SV_CSS}</style>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, padding: "9px 16px", borderRadius: 10, marginBottom: 12 }}>{error}</div>}
      <div className="sv-cols">
        {rail}
        {docs}
        {right}
      </div>
    </div>
  );
}
