import React, { useEffect, useState } from "react";
import { BadgeCheck, Check, FileText, Camera, MapPin, Phone, Building2, ExternalLink, ShieldCheck } from "lucide-react";
import { C, body, disp, mono } from "./theme";
import { EnlargeablePhoto } from "./components/ui";
import { API_BASE_URL, SessionExpiredError, getStoredToken, fetchSupplierVerification, setSupplierVerificationCheck, saveSupplierVerificationNotes } from "./auth";

// patch-supplier-verification: Suppliers > a supplier > "Verification & trust". What the supplier sent (license, credit code, premises photos,
// location, contact, business details), a "Checked" switch per item for Leap, Leap's private notes, and the trust level that follows from the
// checklist: every item checked = Verified shop / warehouse. Approve does not depend on it (confirmed with the person).
const src = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);
const PREMISES = { shop: "Shop", warehouse: "Warehouse", both: "Shop and warehouse" };
const MISSING = { license: "license photo", creditCode: "credit code", outsidePhotos: "outside photo", insidePhotos: "inside photo", location: "location" };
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

export default function SupplierVerificationCard({ supplierId, onSessionExpired, hideBank = false, onChanged = null }) {      // patch-supplier-page: hideBank (the Money tab has it), onChanged (the page's numbers)
  const [v, setV] = useState(null);
  const [error, setError] = useState(null);
  const [busyItem, setBusyItem] = useState(null);
  const [notes, setNotes] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const fail = (err) => { if (err instanceof SessionExpiredError) { onSessionExpired(); return; } setError(err.message); };
  const take = (d) => { setV(d); setNotes(d.adminNotes || ""); };
  useEffect(() => { fetchSupplierVerification(getStoredToken(), supplierId).then(take).catch(fail); }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps
  // patch-supplier-lock: the change requests (documents + payout account)
  const [changes, setChanges] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const loadChanges = () => changesApi("GET", `/supplier/${encodeURIComponent(supplierId)}`).then(setChanges).catch(fail);
  useEffect(() => { loadChanges(); }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps
  const afterDecision = () => { loadChanges(); fetchSupplierVerification(getStoredToken(), supplierId).then(take).catch(fail); if (onChanged) onChanged(); };

  const toggle = async (item) => {
    setBusyItem(item); setError(null);
    try { take(await setSupplierVerificationCheck(getStoredToken(), supplierId, item, !v.checks[item])); } catch (err) { fail(err); } finally { setBusyItem(null); }
  };
  const saveNotes = async () => {
    setSavingNotes(true); setError(null);
    try { take(await saveSupplierVerificationNotes(getStoredToken(), supplierId, notes)); setNotesSaved(true); } catch (err) { fail(err); } finally { setSavingNotes(false); }
  };

  const panel = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)" };
  if (!v) return <div style={{ ...panel, padding: 18, ...body, fontSize: 13, color: error ? C.redInk : C.muted }}>{error || "Loading the verification…"}</div>;

  const checkButton = (item) => {
    const c = v.checks[item];
    return (
      <button type="button" onClick={() => toggle(item)} disabled={busyItem === item} aria-pressed={Boolean(c)} title={c ? `Checked${c.checkedBy ? ` by ${c.checkedBy}` : ""} · ${when(c.checkedAt)}` : "Mark as checked"}
        style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 12px", borderRadius: 999, cursor: "pointer", fontSize: 12, fontWeight: 800,
          border: `1px solid ${c ? C.gauge : C.lineStrong}`, background: c ? C.gauge : "#fff", color: c ? "#fff" : C.ink, opacity: busyItem === item ? 0.6 : 1 }}>
        <Check size={13} /> {c ? "Checked" : "Mark checked"}
      </button>
    );
  };
  const section = (Icon, title, items, children, sentOk) => (
    <div style={{ padding: "14px 16px", borderTop: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={15} color={C.signal} /></span>
        <span style={{ ...disp, fontSize: 14, fontWeight: 800, color: C.ink }}>{title}</span>
        {sentOk === false && <span style={{ ...body, fontSize: 11, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 999, padding: "2px 9px" }}>Not sent yet</span>}
        <span style={{ marginLeft: "auto", display: "inline-flex", gap: 6, flexWrap: "wrap" }}>{items.map(([item, label]) => <span key={item} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{label && <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{label}</span>}{checkButton(item)}</span>)}</span>
      </div>
      {children}
    </div>
  );
  const row = (label, value, extra = null) => (
    <div style={{ display: "grid", gridTemplateColumns: "170px minmax(0, 1fr)", gap: 10, padding: "4px 0", alignItems: "baseline" }}>
      <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{label}</span>
      <span style={{ ...body, fontSize: 13, color: value ? C.ink : C.muted }}>{value || "—"}{extra}</span>
    </div>
  );
  const thumb = (url, w = 120, h = 90) => <EnlargeablePhoto key={url} src={src(url)} style={{ width: w, height: h, objectFit: "cover", borderRadius: 10, border: `1px solid ${C.line}`, display: "block" }} />;
  const codeNote = v.creditCodeCheck === "valid" ? <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gaugeInk, marginLeft: 8 }}>✓ China credit code: format and check character correct</span>
    : v.creditCodeCheck === "check_digit_wrong" ? <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.redInk, marginLeft: 8 }}>⚠ the check character does not match (typo, or not a real code)</span>
    : v.creditCodeCheck === "not_uscc" ? <span style={{ ...body, fontSize: 11.5, color: C.muted, marginLeft: 8 }}>not a China 18-character code (another country's number?)</span> : null;
  const hasPin = v.latitude !== null && v.longitude !== null;
  const lat = v.latitude, lng = v.longitude;

  return (
    <div data-testid="supplier-verification" style={{ ...panel, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", flexWrap: "wrap" }}>
        <BadgeCheck size={20} color={C.navy} />
        <span style={{ ...disp, fontSize: 16, fontWeight: 800, color: C.ink }}>Verification &amp; trust</span>
        <TrustBadge trust={v.trust} />
        <span style={{ ...body, fontSize: 12, color: C.muted }}>
          {v.sent} of {v.required} required items sent{v.missing.length ? ` · missing: ${v.missing.map((m) => MISSING[m]).join(", ")}` : ""}{v.submittedAt ? ` · complete since ${when(v.submittedAt)}` : ""}
        </span>
        {v.premisesType && <span style={{ ...body, marginLeft: "auto", fontSize: 12, fontWeight: 800, color: C.torqueInk, background: C.torqueBg, borderRadius: 999, padding: "4px 11px" }}>{PREMISES[v.premisesType]}</span>}
      </div>
      <div style={{ height: 6, background: "#E8EBEF" }}>
        <div style={{ height: "100%", width: `${(v.trust.checked / v.trust.total) * 100}%`, background: v.trust.level === "verified" ? C.gauge : C.signal, transition: "width 0.2s" }} />
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, padding: "9px 16px" }}>{error}</div>}
      {/* patch-supplier-lock: a documents change waiting for Leap */}
      {changes && changes.verification.filter((r) => r.status === "pending").map((r) => {
        const prev = r.previous || {}; const req = r.requested || {};
        const shown = [...new Set(r.changed.map((k) => (k === "licenseNoExpiry" ? "licenseExpiresOn" : k)))];
        const cell = (k, x) => k === "licensePhotoUrl" ? (x.licensePhotoUrl ? thumb(x.licensePhotoUrl, 120, 84) : "—")
          : k === "premisesType" ? (PREMISES[x.premisesType] || "—") : k === "location" ? (x.latitude !== null && x.latitude !== undefined ? <span style={mono}>{Number(x.latitude).toFixed(6)}, {Number(x.longitude).toFixed(6)}</span> : "—")
          : k === "licenseExpiresOn" ? until(x) : k === "photos" ? null : (x[k] || "—");
        const newPhotos = ["outside", "inside"].flatMap((kind) => ((req.photos || {})[kind] || []).filter((u) => !((prev.photos || {})[kind] || []).includes(u)).map((u) => [kind, u]));
        return (
          <div key={r.id} data-testid="change-pending" style={{ margin: "12px 16px 4px", border: "1.5px solid #F0D9A8", background: "#FFFBF0", borderRadius: 12, padding: "12px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ ...disp, fontSize: 14, fontWeight: 800, color: C.amberInk }}>⏳ The supplier asked to change its documents</span>
              <span style={{ ...body, fontSize: 12, color: C.muted }}>sent {when(r.updatedAt || r.createdAt)} · the approved version stays in force until you decide</span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
              <thead><tr>{["", "Approved now", "Asked for"].map((h) => <th key={h} style={{ ...body, textAlign: "left", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "4px 8px" }}>{h}</th>)}</tr></thead>
              <tbody>
                {shown.filter((k) => k !== "photos").map((k) => (
                  <tr key={k} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted, padding: "6px 8px", width: 170 }}>{CHANGE_LABEL[k]}</td>
                    <td style={{ ...body, fontSize: 13, color: C.muted, padding: "6px 8px", textDecoration: k === "licensePhotoUrl" ? "none" : "line-through" }}>{cell(k, prev)}</td>
                    <td style={{ ...body, fontSize: 13, color: C.ink, fontWeight: 700, padding: "6px 8px" }}>{cell(k, req)}</td>
                  </tr>
                ))}
                {newPhotos.length > 0 && (
                  <tr style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted, padding: "6px 8px" }}>New premises photos</td>
                    <td colSpan={2} style={{ padding: "6px 8px" }}><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{newPhotos.map(([kind, u]) => <div key={u}>{thumb(u, 96, 72)}<div style={{ ...body, fontSize: 10.5, color: C.muted, marginTop: 2 }}>{kind}</div></div>)}</div></td>
                  </tr>
                )}
              </tbody>
            </table>
            <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>Approving puts the new version in force, keeps the old one in the history and ticks the changed items as checked by you.{v.license && v.license.status === "frozen" && shown.includes("licenseExpiresOn") ? " The store is frozen for its expired license: approving a valid new license unfreezes it." : ""}</div>
            <DecideButtons id={r.id} onDone={afterDecision} onSessionExpired={onSessionExpired} approveLabel="Approve the change" />
          </div>
        );
      })}

      {section(FileText, "Business license", [["license", "Photo"], ["creditCode", "Code"]], (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
          {v.licensePhotoUrl ? thumb(v.licensePhotoUrl, 200, 140) : <div style={{ width: 200, height: 140, borderRadius: 10, border: `2px dashed ${C.lineStrong}`, display: "flex", alignItems: "center", justifyContent: "center", ...body, fontSize: 12, color: C.muted }}>No license photo</div>}
          <div style={{ flex: "1 1 320px", minWidth: 0 }}>
            {row("Credit / registration code", v.creditCode ? <span style={{ ...mono, fontWeight: 800, letterSpacing: "0.04em" }}>{v.creditCode}</span> : null, codeNote)}
            {row("Legal representative", v.legalRepName)}
            {row("Valid until", v.licenseNoExpiry ? "No expiry date" : v.licenseExpiresOn ? fmtDay(v.licenseExpiresOn) : null, v.license && ["soon", "expired", "frozen"].includes(v.license.status) ? <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: v.license.status === "soon" ? C.amberInk : C.redInk, marginLeft: 8 }}>{v.license.status === "soon" ? `expires in ${v.license.daysLeft} days` : v.license.status === "frozen" ? "expired · store frozen" : "expired"}</span> : null)}      {/* patch-license-expiry */}
            {v.creditCode && v.creditCodeCheck !== "not_uscc" && (
              <a href="https://www.gsxt.gov.cn" target="_blank" rel="noreferrer" style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: C.torque, marginTop: 6 }}>
                Look the code up on gsxt.gov.cn (China's company register) <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      ), Boolean(v.licensePhotoUrl && v.creditCode))}

      {section(Camera, "Premises photos", [["outsidePhotos", "Outside"], ["insidePhotos", "Inside"]], (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
          {[["outside", "Outside, with the sign"], ["inside", "Inside, shelves and stock"]].map(([kind, label]) => (
            <div key={kind}>
              <div style={{ ...body, fontSize: 12, fontWeight: 800, color: C.muted, marginBottom: 6 }}>{label} ({v.photos[kind].length})</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {v.photos[kind].length === 0 ? <span style={{ ...body, fontSize: 12.5, color: C.muted }}>None yet</span> : v.photos[kind].map((u) => thumb(u))}
              </div>
            </div>
          ))}
        </div>
      ), v.photos.outside.length > 0 && v.photos.inside.length > 0)}

      {section(MapPin, "Location", [["location", ""]], (
        <div style={{ display: "grid", gridTemplateColumns: hasPin ? "minmax(0, 1fr) minmax(0, 1.2fr)" : "1fr", gap: 14, alignItems: "start" }}>
          <div>
            {row("Address", v.addressText)}
            {row("Map position", hasPin ? <span style={mono}>{lat.toFixed(6)}, {lng.toFixed(6)}</span> : null)}
            {hasPin && (
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 6 }}>
                {[["OpenStreetMap", `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`], ["Google Maps", `https://www.google.com/maps?q=${lat},${lng}`], ["Amap 高德", `https://uri.amap.com/marker?position=${lng},${lat}`]].map(([name, href]) => (
                  <a key={name} href={href} target="_blank" rel="noreferrer" style={{ ...body, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 700, color: C.torque }}>{name} <ExternalLink size={11} /></a>
                ))}
              </div>
            )}
            {hasPin && <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>Compare the street view or satellite picture with the outside photos. In China, Amap's map is shifted a little from GPS: a pin a few hundred metres off there is normal.</div>}
          </div>
          {hasPin && <iframe title="Supplier location" src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.006},${lat - 0.004},${lng + 0.006},${lat + 0.004}&layer=mapnik&marker=${lat},${lng}`} style={{ width: "100%", height: 200, border: `1px solid ${C.line}`, borderRadius: 12 }} />}
        </div>
      ), Boolean(hasPin || v.addressText))}

      {section(Phone, "Contact person", [["contact", "Phone answered"]], (
        <div>
          {row("Name", v.contactName)}
          {row("Role", v.contactRole)}
          {row("Mobile", v.contactPhone ? <a href={`tel:${v.contactPhone.replace(/[^0-9+]/g, "")}`} style={{ ...mono, color: C.torque, fontWeight: 700 }}>{v.contactPhone}</a> : null)}
        </div>
      ))}

      {section(Building2, "Business details", [["business", ""]], (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "0 20px" }}>
          <div>
            {row("Year founded", v.yearFounded ? `${v.yearFounded} (${new Date().getFullYear() - v.yearFounded} years)` : null)}
            {row("Staff", v.staffCount ? v.staffCount.toLocaleString() : null)}
            {row("Size of the premises", v.warehouseSizeM2 ? `${v.warehouseSizeM2.toLocaleString()} m²` : null)}
          </div>
          <div>
            {row("Main brands", v.mainBrands)}
            {row("Main categories", v.mainCategories)}
          </div>
        </div>
      ))}

      {/* patch-supplier-lock: the payout account (a change waits for approval; payouts go to the account in use until then) */}
      {changes && !hideBank && (
        <div data-testid="payout-account-section" style={{ padding: "14px 16px", borderTop: `1px solid ${C.line}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <span style={{ width: 30, height: 30, borderRadius: 9, background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ShieldCheck size={15} color={C.signal} /></span>
            <span style={{ ...disp, fontSize: 14, fontWeight: 800, color: C.ink }}>Payout account</span>
            <span style={{ ...body, fontSize: 11.5, color: C.muted }}>a change needs your approval · the supplier is emailed when one is asked for</span>
          </div>
          {row("In use", changes.bank.current ? `${changes.bank.current.bankName} — •••• ${changes.bank.current.accountLast4} · ${changes.bank.current.accountHolderName}` : null, changes.bank.current ? <span style={{ ...body, fontSize: 11.5, color: C.muted, marginLeft: 8 }}>since {when(changes.bank.current.updatedAt)}</span> : null)}
          {changes.bank.requests.filter((r) => r.status === "pending").map((r) => (
            <div key={r.id} data-testid="bank-change-pending" style={{ marginTop: 8, border: "1.5px solid #F0D9A8", background: "#FFFBF0", borderRadius: 12, padding: "12px 14px" }}>
              <div style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.amberInk }}>⏳ New payout account asked for · {when(r.createdAt)}</div>
              <div style={{ ...body, fontSize: 13, marginTop: 6 }}><span style={{ color: C.muted }}>From </span>{accountLine(r.previous)}</div>
              <div style={{ ...body, fontSize: 13, marginTop: 2, fontWeight: 800 }}><span style={{ color: C.muted, fontWeight: 500 }}>To </span><span style={{ ...mono }}>{accountLine(r.requested)}</span></div>
              <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>Check it with the supplier (call the contact person) before approving. Payouts keep going to the account in use until you approve.</div>
              <DecideButtons id={r.id} onDone={afterDecision} onSessionExpired={onSessionExpired} approveLabel="Approve the new account" />
            </div>
          ))}
        </div>
      )}

      {/* patch-supplier-lock: the history of the documents and payout account (old versions are kept) */}
      {changes && (changes.verification.some((r) => r.status !== "pending") || changes.bank.requests.some((r) => r.status !== "pending")) && (
        <div style={{ padding: "12px 16px", borderTop: `1px solid ${C.line}` }}>
          <button type="button" onClick={() => setShowHistory((x) => !x)} aria-expanded={showHistory} style={{ ...body, border: "none", background: "none", padding: 0, fontSize: 12.5, fontWeight: 800, color: C.torque, cursor: "pointer" }}>
            {showHistory ? "▾" : "▸"} Change history ({changes.verification.filter((r) => r.status !== "pending").length + changes.bank.requests.filter((r) => r.status !== "pending").length})
          </button>
          {showHistory && (
            <table data-testid="change-history" style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
              <thead><tr>{["Date", "What", "Result", "Decided by", "Old version"].map((h) => <th key={h} style={{ ...body, textAlign: "left", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase", color: "#fff", background: C.navy, padding: "6px 8px" }}>{h}</th>)}</tr></thead>
              <tbody>
                {[...changes.verification.filter((r) => r.status !== "pending"), ...changes.bank.requests.filter((r) => r.status !== "pending")]
                  .sort((a, b) => new Date(b.decidedAt || b.createdAt) - new Date(a.decidedAt || a.createdAt)).map((r) => (
                  <tr key={`${r.kind}-${r.id}`} style={{ borderTop: `1px solid ${C.line}`, verticalAlign: "top" }}>
                    <td style={{ ...body, fontSize: 12, padding: "6px 8px", whiteSpace: "nowrap" }}>{when(r.decidedAt || r.createdAt)}</td>
                    <td style={{ ...body, fontSize: 12, padding: "6px 8px" }}>{r.kind === "bank" ? <>Payout account → <span style={mono}>{accountLine(r.requested)}</span></> : [...new Set(r.changed.map((k) => CHANGE_LABEL[k] || k))].join(", ")}</td>
                    <td style={{ ...body, fontSize: 12, padding: "6px 8px" }}>{statusPill(r.status)}{r.reason ? <div style={{ fontSize: 11.5, color: C.muted, marginTop: 3 }}>{r.reason}</div> : null}</td>
                    <td style={{ ...body, fontSize: 12, padding: "6px 8px", color: C.muted }}>{r.decidedBy || "—"}</td>
                    <td style={{ ...body, fontSize: 12, padding: "6px 8px" }}>
                      {r.kind === "bank" ? (r.previous ? <span style={mono}>{accountLine(r.previous)}</span> : "—")
                        : r.status === "approved" && r.previous && r.changed.includes("licensePhotoUrl") && r.previous.licensePhotoUrl ? <div style={{ display: "flex", gap: 8, alignItems: "center" }}>{thumb(r.previous.licensePhotoUrl, 72, 52)}<span style={{ color: C.muted, fontSize: 11.5 }}>old license · {until(r.previous)}</span></div>
                        : r.status === "approved" && r.previous ? <span style={{ color: C.muted, fontSize: 11.5 }}>{r.changed.filter((k) => k !== "photos" && k !== "licensePhotoUrl").map((k) => `${CHANGE_LABEL[k]}: ${k === "location" ? (r.previous.latitude ?? "—") + ", " + (r.previous.longitude ?? "—") : k === "licenseExpiresOn" || k === "licenseNoExpiry" ? until(r.previous) : k === "premisesType" ? (PREMISES[r.previous.premisesType] || "—") : (r.previous[k] || "—")}`).filter((x, i, a) => a.indexOf(x) === i).join(" · ") || "photos added"}</span> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div style={{ padding: "14px 16px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh }}>
        <div style={{ ...body, fontSize: 12, fontWeight: 800, color: C.muted, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 6 }}>Leap's notes <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>· private, the supplier never sees them</span></div>
        <textarea value={notes} onChange={(e) => { setNotes(e.target.value); setNotesSaved(false); }} rows={3} aria-label="Leap's notes" placeholder="e.g. Video call with Mr Li on 9 Nov: showed the warehouse and the license original."
          style={{ ...body, width: "100%", boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "9px 12px", fontSize: 13, resize: "vertical", background: "#fff" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
          <span style={{ ...body, fontSize: 11.5, color: notesSaved ? C.gaugeInk : C.muted, fontWeight: notesSaved ? 800 : 500 }}>{notesSaved ? "✓ Notes saved" : v.adminNotesUpdatedAt ? `Last saved ${when(v.adminNotesUpdatedAt)}` : ""}</span>
          <button type="button" onClick={saveNotes} disabled={savingNotes || notes === (v.adminNotes || "")} style={{ ...body, marginLeft: "auto", height: 34, padding: "0 16px", borderRadius: 9, border: "none", background: savingNotes || notes === (v.adminNotes || "") ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>
            {savingNotes ? "Saving…" : "Save notes"}
          </button>
        </div>
      </div>
    </div>
  );
}
