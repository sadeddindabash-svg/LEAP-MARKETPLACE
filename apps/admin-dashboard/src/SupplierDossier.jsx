import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Search, ShieldCheck, ExternalLink } from "lucide-react";
import { C, body, disp, mono } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError, fetchSupplierVerification } from "./auth";
import SupplierVerificationCard, { TrustBadge, changesApi, DecideButtons } from "./SupplierVerificationCard";
import SupplierPaymentTermsCard from "./SupplierPaymentTermsCard";
import { LicenseChip } from "./SupplierAdmin";
import SupplierProductDelete from "./SupplierProductDelete";      // patch-supplier-delete-products

// patch-supplier-page: Suppliers > a supplier, redesigned. A navy header (name, status, ships-from, currency, actions, the key numbers),
// a "Needs you" strip (changes to approve, orders waiting for an answer, the license), and tabs:
//   Overview · Documents & trust · Products · Orders · Money · Activity
// The data: GET /supplier/:id (the page already had it), GET /supplier/:id/dossier (numbers, orders, money, activity),
// GET /supplier/:id/verification and GET /supplier-changes/supplier/:id (documents and change requests).
const TABS = [["overview", "Overview"], ["docs", "Documents & trust"], ["products", "Products"], ["orders", "Orders"], ["money", "Money"], ["activity", "Activity"]];
const CHECK_NAMES = { license: "License photo", creditCode: "Credit code", outsidePhotos: "Outside photos", insidePhotos: "Inside photos", location: "Location", contact: "Contact answered", business: "Business details" };
const PREMISES = { shop: "Shop", warehouse: "Warehouse", both: "Shop and warehouse" };
const when = (at) => (at ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const day = (at) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
function ago(at) {
  if (!at) return "—";
  const m = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  if (m < 2880) return "yesterday";
  if (m < 43200) return `${Math.round(m / 1440)} days ago`;
  return day(at);
}
const pretty = (s) => String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

async function getDossier(id) {
  const r = await fetch(`${API_BASE_URL}/supplier/${encodeURIComponent(id)}/dossier`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}

const pill = (text, fg, bg, extra = {}) => <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, color: fg, background: bg, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap", ...extra }}>{text}</span>;
const glass = { background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.18)", color: "#fff" };
const navyGrad = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`;

function Card({ label, title, right, children, testid, pad = true }) {
  return (
    <div data-testid={testid} style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)", overflow: "hidden", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", background: navyGrad, color: "#fff", flexWrap: "wrap" }}>
        {label && <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{label}</span>}
        <span style={{ ...disp, fontSize: 13.5, fontWeight: 800 }}>{title}</span>
        {right && <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: C.onNavyMuted }}>{right}</span>}
      </div>
      <div style={pad ? { padding: "14px 16px" } : {}}>{children}</div>
    </div>
  );
}
const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, padding: "8px 12px", background: "#F7F8FA", whiteSpace: "nowrap" };
const td = { ...body, fontSize: 13, padding: "9px 12px", borderTop: `1px solid ${C.line}`, verticalAlign: "middle" };
const num = { ...td, ...mono, textAlign: "right", whiteSpace: "nowrap" };
const Empty = ({ children }) => <div style={{ ...body, textAlign: "center", color: C.muted, fontSize: 13, padding: 28 }}>{children}</div>;
function Filters({ items, value, onChange, children }) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", padding: "12px 16px", borderBottom: `1px solid ${C.line}` }}>
      {items.map(([id, text, n]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          style={{ ...body, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${value === id ? C.navy : C.line}`, background: value === id ? C.navy : "#fff", color: value === id ? "#fff" : C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
          {text} <span style={{ ...mono, opacity: 0.75 }}>{n}</span>
        </button>
      ))}
      {children}
    </div>
  );
}
const kv = (rows, w = 150) => (
  <dl style={{ display: "grid", gridTemplateColumns: `${w}px minmax(0, 1fr)`, gap: "7px 12px", margin: 0 }}>
    {rows.filter(Boolean).map(([k, v]) => (
      <React.Fragment key={k}><dt style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>{k}</dt><dd style={{ ...body, fontSize: 13, color: v ? C.ink : C.muted, margin: 0, minWidth: 0, overflowWrap: "anywhere" }}>{v || "—"}</dd></React.Fragment>
    ))}
  </dl>
);

function answerText(a) {
  if (!a) return ["—", C.muted];
  if (a.kind === "accepted") return [`accepted${a.minutes !== null && a.minutes !== undefined ? ` in ${a.minutes < 60 ? `${a.minutes} min` : `${Math.round(a.minutes / 60)} h`}` : ""}${a.late ? " · late" : ""}`, a.late ? C.amberInk : C.gaugeInk];
  if (a.kind === "refused") return [`refused${a.reason ? ` · ${pretty(a.reason).toLowerCase()}` : ""}`, C.redInk];
  if (a.kind === "no_answer") return ["no answer", C.redInk];
  if (a.kind === "waiting") return [a.overdue ? "waiting · overdue" : `waiting · due ${when(a.dueAt)}`, a.overdue ? C.redInk : C.amberInk];
  if (a.kind === "cancelled") return ["cancelled", C.muted];
  return ["—", C.muted];
}
const orderGroup = (o) => (o.answer.kind === "waiting" ? "waiting" : o.answer.kind === "refused" ? "refused" : o.answer.kind === "no_answer" ? "no_answer"
  : o.answer.kind === "cancelled" || o.status === "cancelled" ? "cancelled" : o.deliveredAt || o.status === "delivered" ? "delivered" : "progress");
const productTone = (st) => (st === "active" ? ["Live", C.gaugeInk, C.gaugeBg] : st === "inactive" ? ["Hidden", C.muted, "#EEEFF1"] : ["Waiting for review", C.amberInk, C.amberBg]);
const OWED_TONE = { owed: ["Ready to pay", C.gaugeInk, C.gaugeBg], not_due: ["Not due yet", C.torqueInk, C.torqueBg], on_hold: ["On hold", C.amberInk, C.amberBg], recover: ["To recover", C.redInk, C.redBg] };

export default function SupplierDossier({ supplier, supplierId, onBack, onSessionExpired, onOpenOrder, actions, countryPill, returnAddressCard, errorMessage }) {
  const [tab, setTab] = useState("overview");
  const [dossier, setDossier] = useState(null);
  const [ver, setVer] = useState(null);
  const [changes, setChanges] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reload, setReload] = useState(0);
  const [prodFilter, setProdFilter] = useState("all");
  const [prodQ, setProdQ] = useState("");
  const [orderFilter, setOrderFilter] = useState("all");
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setLoadError(err.message); };
  useEffect(() => {
    getDossier(supplierId).then(setDossier).catch(fail);
    fetchSupplierVerification(getStoredToken(), supplierId).then(setVer).catch(fail);
    changesApi("GET", `/supplier/${encodeURIComponent(supplierId)}`).then(setChanges).catch(fail);
  }, [supplierId, reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = () => setReload((n) => n + 1);
  const go = (t, f) => { setTab(t); if (f) setOrderFilter(f); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { /* */ } };

  const cur = supplier.currencyCode || "CNY";
  const money = (n, compact = false) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: compact ? 1 : 2, minimumFractionDigits: compact ? 0 : 2, notation: compact && Math.abs(n) >= 10000 ? "compact" : "standard" }).format(n || 0); } catch { return `${cur} ${Number(n || 0).toFixed(2)}`; } };
  const products = supplier.products || [];
  const sold = (dossier && dossier.sold90) || {};
  const st = dossier ? dossier.stats : null;
  const fin = dossier ? dossier.finance : null;
  const pendingVer = changes ? changes.verification.find((r) => r.status === "pending") : null;
  const pendingBank = changes ? changes.bank.requests.find((r) => r.status === "pending") : null;
  const L = ver && ver.license;
  const initials = String(supplier.name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const liveCount = products.filter((p) => p.status === "active").length;
  const outCount = products.filter((p) => Number(p.stockQuantity) <= 0).length;

  const orderCounts = useMemo(() => {
    const c = { all: 0, waiting: 0, progress: 0, delivered: 0, refused: 0, no_answer: 0, cancelled: 0 };
    for (const o of (dossier ? dossier.orders : [])) { c.all++; c[orderGroup(o)]++; }
    return c;
  }, [dossier]);

  // ---- header
  const trend = st && st.salesPrev90 > 0 ? Math.round(((st.sales90 - st.salesPrev90) / st.salesPrev90) * 100) : null;
  const kpi = (value, labelText, extra = null, testid) => (
    <div data-testid={testid} style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12, padding: "10px 14px", minWidth: 0 }}>
      <div style={{ ...mono, fontSize: 19, fontWeight: 800, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}{extra}</div>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.onNavyMuted }}>{labelText}</div>
    </div>
  );
  const status = supplier.verificationStatus;
  const header = (
    <div data-leap-header="" style={{ padding: "20px 28px 0", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><ChevronLeft size={18} color="#fff" /></button>
        {supplier.logoUrl
          ? <img src={/^https?:/.test(supplier.logoUrl) ? supplier.logoUrl : `${API_BASE_URL}${supplier.logoUrl}`} alt="" style={{ width: 58, height: 58, borderRadius: 14, objectFit: "cover", background: "#fff" }} />
          : <span aria-hidden="true" style={{ width: 58, height: 58, borderRadius: 14, background: C.signal, color: C.onSignal, display: "flex", alignItems: "center", justifyContent: "center", ...disp, fontWeight: 800, fontSize: 20, flexShrink: 0 }}>{initials}</span>}
        <div style={{ flex: "1 1 360px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h1 style={{ ...disp, margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>{supplier.name}</h1>
            {status === "verified" && pill("✓ Verified", C.gaugeInk, C.gaugeBg)}
            {status === "pending" && pill("Pending review", C.amberInk, C.amberBg)}
            {status === "more_info" && pill("More info asked", C.amberInk, C.amberBg)}
            {status === "rejected" && pill("Rejected", C.redInk, C.redBg)}
            {supplier.frozenAt && pill("❄ Frozen", "#1F4F75", "#E5F0F8")}
            {ver && ver.trust && ver.trust.level !== "none" && <TrustBadge trust={ver.trust} small />}
            {L && L.status !== "none" && <LicenseChip L={L} />}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            {countryPill}
            {pill(cur, "#fff", "rgba(255,255,255,0.1)", { border: "1px solid rgba(255,255,255,0.18)" })}
            {fin && fin.paymentTermText && pill(fin.paymentTermText, "#fff", "rgba(255,255,255,0.1)", { border: "1px solid rgba(255,255,255,0.18)" })}
            <span style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>{supplier.contactEmail || "no contact email"} · joined {day(supplier.createdAt)}{st && st.lastOrderAt ? ` · last order ${ago(st.lastOrderAt)}` : ""}</span>
          </div>
          {supplier.frozenAt && supplier.frozenReason && <div style={{ ...body, fontSize: 12.5, color: "#BFD9EC", marginTop: 6 }}>❄ Frozen {day(supplier.frozenAt)}: “{supplier.frozenReason}”</div>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>{actions}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: 10, marginTop: 16 }}>
        {kpi(products.length.toLocaleString(), "products")}
        {kpi(liveCount.toLocaleString(), "live")}
        {kpi(st ? st.orders.toLocaleString() : "…", "orders")}
        {kpi(st ? money(st.sales90, true) : "…", "sales · 90 days", trend !== null ? <span style={{ ...body, fontSize: 11, fontWeight: 700, marginLeft: 6, color: trend >= 0 ? "#8FE0BE" : "#FFB4AC" }}>{trend >= 0 ? "▲" : "▼"} {Math.abs(trend)}%</span> : null)}
        {kpi(st ? (st.rating !== null ? `${st.rating.toFixed(1)}★` : "—") : "…", st && st.ratingCount ? `rating · ${st.ratingCount}` : "rating")}
        {kpi(st ? money(st.owedNow, true) : "…", "owed to them")}
        {kpi(st ? (st.answeredInTimePct !== null ? `${st.answeredInTimePct}%` : "—") : "…", "answered in time")}
      </div>
      <div role="tablist" aria-label="Supplier" style={{ display: "flex", gap: 2, marginTop: 16, overflowX: "auto" }}>
        {TABS.map(([id, text]) => {
          const n = id === "products" ? products.length : id === "orders" ? (st ? st.orders : null) : null;
          const red = id === "docs" ? (pendingVer ? 1 : 0) : id === "money" ? (pendingBank ? 1 : 0) : id === "orders" ? (st ? st.waitingAnswer : 0) : 0;
          const on = tab === id;
          return (
            <button key={id} role="tab" aria-selected={on} data-testid={`tab-${id}`} onClick={() => setTab(id)}
              style={{ ...body, display: "flex", alignItems: "center", gap: 7, border: "none", cursor: "pointer", whiteSpace: "nowrap", padding: "11px 16px", borderRadius: "10px 10px 0 0", fontSize: 13, fontWeight: 700, background: on ? C.canvas : "transparent", color: on ? C.navy : C.onNavyMuted }}>
              {text}
              {red > 0 ? <span style={{ ...mono, fontSize: 10.5, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: C.red, color: "#fff" }}>{red}</span>
                : n !== null && n !== undefined ? <span style={{ ...mono, fontSize: 10.5, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: on ? C.navy : "rgba(255,255,255,0.14)", color: "#fff" }}>{n.toLocaleString()}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  // ---- needs you
  const needs = [];
  if (pendingVer) needs.push(["amber", "Documents change to approve", `${pendingVer.changed.length} item${pendingVer.changed.length === 1 ? "" : "s"} · sent ${ago(pendingVer.updatedAt || pendingVer.createdAt)}`, "Review", () => go("docs")]);
  if (pendingBank) needs.push(["red", "New payout account to approve", `${pendingBank.requested ? pendingBank.requested.bankName : ""} •••• ${pendingBank.requested ? pendingBank.requested.accountLast4 : ""} · ${ago(pendingBank.createdAt)}`, "Review", () => go("money")]);
  if (st && st.waitingAnswer > 0) needs.push(["amber", `${st.waitingAnswer} order${st.waitingAnswer === 1 ? "" : "s"} waiting for its answer`, st.waitingFirstDue ? `first due ${when(st.waitingFirstDue)}` : "", "Open", () => go("orders", "waiting")]);
  if (L && (L.status === "expired" || L.status === "frozen")) needs.push(["red", L.status === "frozen" ? "Frozen: business license expired" : "Business license expired", L.review ? "a new license is waiting for your approval" : `expired ${day(L.expiresOn)}`, "Open", () => go("docs")]);
  else if (L && L.status === "soon") needs.push(["amber", `Business license expires in ${L.daysLeft} day${L.daysLeft === 1 ? "" : "s"}`, L.review ? "a new license is waiting for your approval" : "the supplier was reminded", "Open", () => go("docs")]);
  const needsStrip = needs.length > 0 && (
    <div data-testid="needs-you" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
      {needs.map(([tone, title, sub, btn, onClick]) => (
        <div key={title} style={{ flex: "1 1 260px", display: "flex", gap: 10, alignItems: "center", background: "#fff", borderRadius: 12, padding: "11px 14px 11px 18px", boxShadow: "0 1px 2px rgba(11,49,70,0.06)", border: `1px solid ${C.line}`, position: "relative", overflow: "hidden" }}>
          <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, background: tone === "red" ? C.red : C.amber }} />
          <div style={{ minWidth: 0, flex: 1 }}><div style={{ ...body, fontSize: 13, fontWeight: 800, color: C.ink }}>{title}</div><div style={{ ...body, fontSize: 12, color: C.muted }}>{sub}</div></div>
          <button type="button" onClick={onClick} style={{ ...body, height: 32, padding: "0 14px", borderRadius: 9, border: "none", background: C.navy, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{btn}</button>
        </div>
      ))}
    </div>
  );

  // ---- tables
  const ordersTable = (list, compact = false) => (
    list.length === 0 ? <Empty>No orders here.</Empty> : (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Order</th><th style={th}>Buyer</th><th style={th}>Placed</th>{!compact && <th style={th}>Supplier answer</th>}<th style={th}>State</th><th style={{ ...th, textAlign: "right" }}>Amount</th></tr></thead>
          <tbody>
            {list.map((o) => {
              const [aText, aColor] = answerText(o.answer);
              const g = orderGroup(o);
              const tone = g === "delivered" ? [C.gaugeInk, C.gaugeBg] : g === "waiting" ? [C.amberInk, C.amberBg] : g === "refused" || g === "no_answer" ? [C.redInk, C.redBg] : g === "cancelled" ? [C.muted, "#EEEFF1"] : [C.torqueInk, C.torqueBg];
              return (
                <tr key={o.subOrderId} onClick={() => onOpenOrder && onOpenOrder(o.orderId)} style={{ cursor: onOpenOrder ? "pointer" : "default" }}>
                  <td style={{ ...td, ...mono, fontWeight: 700, whiteSpace: "nowrap" }}>{o.orderId}{o.directShip ? <span title="Ships straight to the buyer" style={{ ...body, fontSize: 10.5, color: C.torque, marginLeft: 6 }}>direct</span> : null}</td>
                  <td style={{ ...td, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.buyer}</td>
                  <td style={{ ...td, whiteSpace: "nowrap", color: C.muted }} title={when(o.placedAt)}>{ago(o.placedAt)}</td>
                  {!compact && <td style={{ ...td, color: aColor, fontWeight: 700, whiteSpace: "nowrap" }}>{aText}</td>}
                  <td style={td}>{pill(compact && g === "waiting" ? "Waiting for answer" : pretty(o.status), tone[0], tone[1])}</td>
                  <td style={num}>{money(o.amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    ));
  const best = products.filter((p) => sold[p.id]).sort((a, b) => sold[b.id] - sold[a.id]).slice(0, 5);

  // ---- tabs
  const twoCols = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 340px)", gap: 16, alignItems: "start" };
  const col = { display: "flex", flexDirection: "column", gap: 16, minWidth: 0 };
  let content = null;
  if (tab === "overview") {
    const checks = ver ? ver.checks || {} : {};
    const checkedN = Object.values(checks).filter(Boolean).length;
    content = (
      <div className="leap-dossier-cols" style={twoCols}>
        <div style={col}>
          <Card label="Business" title="Who they are" right={ver && ver.locked ? "locked since approval · 🔒" : null} testid="dossier-business">
            {!ver ? <Empty>Loading…</Empty> : kv([
              ["Premises", [PREMISES[ver.premisesType], ver.warehouseSizeM2 ? `${Number(ver.warehouseSizeM2).toLocaleString()} m²` : null, ver.staffCount ? `${ver.staffCount} staff` : null, ver.yearFounded ? `since ${ver.yearFounded}` : null].filter(Boolean).join(" · ")],
              ["Credit code", ver.creditCode ? <span><span style={{ ...mono, fontWeight: 700 }}>{ver.creditCode}</span>{ver.creditCodeCheck === "valid" ? <span style={{ color: C.gaugeInk, fontSize: 12, fontWeight: 700, marginLeft: 8 }}>✓ check character correct</span> : ver.creditCodeCheck === "check_digit_wrong" ? <span style={{ color: C.redInk, fontSize: 12, fontWeight: 700, marginLeft: 8 }}>⚠ check character wrong</span> : null}</span> : null],
              ["Legal representative", ver.legalRepName],
              ["Address", ver.addressText || (ver.latitude !== null && ver.latitude !== undefined ? `${ver.latitude}, ${ver.longitude}` : null) ? <span>{ver.addressText || ""}{ver.latitude !== null && ver.latitude !== undefined && <a href={`https://www.google.com/maps?q=${ver.latitude},${ver.longitude}`} target="_blank" rel="noreferrer" style={{ color: C.torque, fontWeight: 700, marginLeft: 8, fontSize: 12 }}>map <ExternalLink size={11} style={{ verticalAlign: -1 }} /></a>}</span> : null],
              ["Contact person", ver.contactName || ver.contactPhone ? <span>{[ver.contactName, ver.contactRole ? `(${ver.contactRole})` : null].filter(Boolean).join(" ")}{ver.contactPhone && <span style={{ ...mono, marginLeft: 8 }}>{ver.contactPhone}</span>}</span> : (supplier.contactName || null)],
              ["Main brands", ver.mainBrands ? <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{ver.mainBrands.split(/,\s*/).filter(Boolean).map((b) => <span key={b} style={{ ...body, background: C.navy, color: "#fff", borderRadius: 999, padding: "2px 10px", fontSize: 11.5, fontWeight: 700 }}>{b}</span>)}</span> : null],
              ["Main categories", ver.mainCategories],
            ])}
          </Card>
          <Card label="Orders" title="Latest orders" right={<button type="button" onClick={() => go("orders", "all")} style={{ ...body, background: "none", border: "none", color: C.signal, fontWeight: 800, fontSize: 12, cursor: "pointer" }}>All orders →</button>} pad={false}>
            {!dossier ? <Empty>Loading…</Empty> : ordersTable(dossier.orders.slice(0, 5), true)}
          </Card>
          <Card label="Products" title="Best sellers · 90 days" right={`${products.length} products · ${liveCount} live · ${outCount} out of stock`} pad={false}>
            {best.length === 0 ? <Empty>No sales in the last 90 days.</Empty> : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Product</th><th style={{ ...th, textAlign: "right" }}>Sold</th><th style={{ ...th, textAlign: "right" }}>Stock</th><th style={{ ...th, textAlign: "right" }}>Price</th></tr></thead>
                <tbody>{best.map((p) => <tr key={p.id}><td style={td}>{p.name}</td><td style={num}>{sold[p.id]}</td><td style={{ ...num, color: Number(p.stockQuantity) <= 0 ? C.red : C.ink }}>{p.stockQuantity}</td><td style={num}>{p.currencyCode} {Number(p.price).toFixed(2)}</td></tr>)}</tbody>
              </table>
            )}
          </Card>
        </div>
        <div style={col}>
          <Card label="Trust" title="Verification" right={ver ? `${checkedN} of ${Object.keys(CHECK_NAMES).length} checked` : null}>
            {!ver ? <Empty>Loading…</Empty> : (
              <>
                <div style={{ height: 8, borderRadius: 99, background: "#E8EBEF", overflow: "hidden" }}><div style={{ height: "100%", width: `${(checkedN / 7) * 100}%`, background: checkedN === 7 ? C.gauge : C.signal }} /></div>
                <div style={{ marginTop: 6 }}>
                  {Object.entries(CHECK_NAMES).map(([k, name], i) => (
                    <div key={k} style={{ ...body, display: "flex", gap: 10, alignItems: "center", padding: "7px 0", borderTop: i ? `1px solid ${C.line}` : "none", fontSize: 13 }}>
                      <span style={{ color: checks[k] ? C.gaugeInk : C.amberInk, fontWeight: 800, width: 14 }}>{checks[k] ? "✓" : "○"}</span>{name}
                      {k === "license" && pendingVer && pendingVer.changed.some((c) => c.startsWith("license")) && <span style={{ marginLeft: "auto", color: C.amberInk, fontSize: 12, fontWeight: 700 }}>new version waiting</span>}
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => go("docs")} style={{ ...body, marginTop: 8, width: "100%", height: 32, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>Open documents &amp; trust</button>
              </>
            )}
          </Card>
          <Card label="Money" title="Payments">
            {kv([
              ["Terms", fin ? fin.paymentTermText : null],
              ["Payout account", changes && changes.bank.current ? <span>{changes.bank.current.bankName} •••• {changes.bank.current.accountLast4}{pendingBank && <span style={{ display: "block", marginTop: 4 }}>{pill("change waiting", C.redInk, C.redBg)}</span>}</span> : (changes ? "none yet" : null)],
              ["Owed now", st ? <span style={mono}>{money(st.owedNow)} <span style={{ ...body, color: C.muted, fontSize: 12 }}>· {st.owedCount} order{st.owedCount === 1 ? "" : "s"}</span></span> : null],
              ["Last payout", fin && fin.lastPayout ? `${money(fin.lastPayout.amount)} · ${day(fin.lastPayout.paidAt)}` : "none yet"],
            ], 104)}
          </Card>
          {returnAddressCard}
          <Card label="Private" title="Leap's notes" right={<button type="button" onClick={() => go("docs")} style={{ ...body, background: "none", border: "none", color: C.signal, fontWeight: 800, fontSize: 12, cursor: "pointer" }}>Edit</button>}>
            <div style={{ ...body, fontSize: 13, color: ver && ver.adminNotes ? C.ink : C.muted, whiteSpace: "pre-wrap" }}>{ver ? ver.adminNotes || "No notes yet." : "…"}</div>
          </Card>
        </div>
      </div>
    );
  } else if (tab === "docs") {
    content = <SupplierVerificationCard supplierId={supplierId} onSessionExpired={onSessionExpired} hideBank onChanged={refresh} />;
  } else if (tab === "products") {
    const q = prodQ.trim().toLowerCase();
    const groups = { all: () => true, live: (p) => p.status === "active", review: (p) => p.status !== "active" && p.status !== "inactive", hidden: (p) => p.status === "inactive", out: (p) => Number(p.stockQuantity) <= 0 };
    const list = products.filter(groups[prodFilter]).filter((p) => !q || `${p.name} ${p.category || ""} ${p.id}`.toLowerCase().includes(q));
    content = (
      <div style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06)", overflow: "hidden" }}>
        <Filters value={prodFilter} onChange={setProdFilter} items={[["all", "All", products.length], ["live", "Live", liveCount], ["review", "Waiting for review", products.filter(groups.review).length], ["hidden", "Hidden", products.filter(groups.hidden).length], ["out", "Out of stock", outCount]]}>
          <label style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, height: 30, border: `1px solid ${C.line}`, borderRadius: 8, padding: "0 10px", minWidth: 220 }}>
            <Search size={13} color={C.muted} /><input value={prodQ} onChange={(e) => setProdQ(e.target.value)} placeholder="Search name or category" aria-label="Search products" style={{ ...body, border: "none", outline: "none", fontSize: 13, flex: 1, minHeight: 0, height: 26, padding: 0 }} />
          </label>
        </Filters>
        {list.length === 0 ? <Empty>No products here.</Empty> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Product</th><th style={th}>Category</th><th style={th}>Status</th><th style={{ ...th, textAlign: "right" }}>Stock</th><th style={{ ...th, textAlign: "right" }}>Sold · 90 d</th><th style={{ ...th, textAlign: "right" }}>Price</th><th style={th}>Added</th></tr></thead>
              <tbody>
                {list.map((p) => { const [t, fg, bg] = productTone(p.status); return (
                  <tr key={p.id}>
                    <td style={{ ...td, fontWeight: 700, maxWidth: 380 }}>{p.name}</td><td style={{ ...td, color: C.muted }}>{p.category}</td><td style={td}>{pill(t, fg, bg)}</td>
                    <td style={{ ...num, color: Number(p.stockQuantity) <= 0 ? C.red : C.ink }}>{p.stockQuantity}</td><td style={num}>{sold[p.id] || "—"}</td><td style={num}>{p.currencyCode} {Number(p.price).toFixed(2)}</td><td style={{ ...td, color: C.muted, whiteSpace: "nowrap" }}>{day(p.createdAt)}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  } else if (tab === "orders") {
    const list = dossier ? dossier.orders.filter((o) => orderFilter === "all" || orderGroup(o) === orderFilter) : [];
    content = (
      <div style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06)", overflow: "hidden" }} data-testid="dossier-orders">
        <Filters value={orderFilter} onChange={setOrderFilter} items={[["all", "All", orderCounts.all], ["waiting", "Waiting for answer", orderCounts.waiting], ["progress", "In progress", orderCounts.progress], ["delivered", "Delivered", orderCounts.delivered], ["refused", "Refused", orderCounts.refused], ["no_answer", "No answer", orderCounts.no_answer], ["cancelled", "Cancelled", orderCounts.cancelled]]}>
          {dossier && dossier.orders.length >= 300 && <span style={{ ...body, marginLeft: "auto", fontSize: 12, color: C.muted }}>the latest 300 orders</span>}
        </Filters>
        {!dossier ? <Empty>Loading…</Empty> : ordersTable(list)}
      </div>
    );
  } else if (tab === "money") {
    const owed = fin ? fin.orders : [];
    content = (
      <div className="leap-dossier-cols" style={twoCols}>
        <div style={col}>
          <Card label="Owed" title="Not paid yet" right={st ? `${money(st.owedNow)} ready · ${fin && fin.inReturnWindow ? money(fin.inReturnWindow.amount) : ""} not due` : null} pad={false}>
            {!fin ? <Empty>Loading…</Empty> : owed.length === 0 ? <Empty>Nothing owed right now.</Empty> : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Order</th><th style={th}>State</th><th style={th}>Due</th><th style={th}>Why</th><th style={{ ...th, textAlign: "right" }}>Amount</th></tr></thead>
                <tbody>{owed.map((o) => { const [t, fg, bg] = OWED_TONE[o.state] || [pretty(o.state), C.muted, "#EEEFF1"]; return (
                  <tr key={`${o.subOrderId}-${o.state}`} onClick={() => onOpenOrder && onOpenOrder(o.orderId)} style={{ cursor: onOpenOrder ? "pointer" : "default" }}>
                    <td style={{ ...td, ...mono, fontWeight: 700 }}>{o.orderId}</td><td style={td}>{pill(t, fg, bg)}</td><td style={{ ...td, whiteSpace: "nowrap" }}>{day(o.dueAt)}</td><td style={{ ...td, color: C.muted, fontSize: 12 }}>{o.reason || ""}</td><td style={{ ...num, color: o.state === "recover" ? C.red : C.ink }}>{o.state === "recover" ? "− " : ""}{money(Math.abs(o.amount))}</td>
                  </tr>
                ); })}</tbody>
              </table>
            )}
          </Card>
          <Card label="Paid" title="Payout history" right={fin ? `${money(fin.totalPaid)} paid in all` : null} pad={false}>
            {!fin ? <Empty>Loading…</Empty> : fin.payouts.length === 0 ? <Empty>No payouts yet.</Empty> : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Date</th><th style={{ ...th, textAlign: "right" }}>Orders</th><th style={{ ...th, textAlign: "right" }}>Amount</th><th style={th}>Notes</th></tr></thead>
                <tbody>{fin.payouts.map((p) => <tr key={p.id}><td style={{ ...td, whiteSpace: "nowrap" }}>{day(p.paidAt)}</td><td style={num}>{p.orderCount}</td><td style={num}>{p.currencyCode} {Number(p.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td><td style={{ ...td, color: C.muted, fontSize: 12 }}>{p.notes || ""}</td></tr>)}</tbody>
              </table>
            )}
          </Card>
        </div>
        <div style={col}>
          <Card label="Bank" title="Payout account" testid="dossier-bank">
            {!changes ? <Empty>Loading…</Empty> : (
              <>
                {kv([["In use", changes.bank.current ? `${changes.bank.current.bankName} •••• ${changes.bank.current.accountLast4}` : "none yet"], ["Holder", changes.bank.current ? changes.bank.current.accountHolderName : null], ["Since", changes.bank.current ? day(changes.bank.current.updatedAt) : null]], 80)}
                {pendingBank && (
                  <div style={{ marginTop: 12, border: "1.5px solid #F0D9A8", background: "#FFFBF0", borderRadius: 12, padding: "12px 14px" }}>
                    <div style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.amberInk }}>⏳ New account asked for · {when(pendingBank.createdAt)}</div>
                    <div style={{ ...body, fontSize: 13, marginTop: 6, fontWeight: 800 }}><span style={{ ...mono }}>{pendingBank.requested.bankName} — {pendingBank.requested.accountNumber || `•••• ${pendingBank.requested.accountLast4}`}</span></div>
                    <div style={{ ...body, fontSize: 12.5, color: C.muted }}>{pendingBank.requested.accountHolderName}</div>
                    <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>Check it with the supplier before approving. Payouts keep going to the account in use until then.</div>
                    <DecideButtons id={pendingBank.id} onDone={refresh} onSessionExpired={onSessionExpired} approveLabel="Approve the new account" />
                  </div>
                )}
                {changes.bank.requests.filter((r) => r.status !== "pending").length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ ...body, fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, marginBottom: 4 }}>Earlier changes</div>
                    {changes.bank.requests.filter((r) => r.status !== "pending").slice(0, 6).map((r) => (
                      <div key={r.id} style={{ ...body, fontSize: 12, padding: "5px 0", borderTop: `1px solid ${C.line}`, display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ color: C.muted }}>{day(r.decidedAt || r.createdAt)}</span><span style={mono}>{r.requested ? `${r.requested.bankName} •••• ${r.requested.accountLast4}` : ""}</span>
                        <span style={{ fontWeight: 800, color: r.status === "approved" ? C.gaugeInk : r.status === "rejected" ? C.redInk : C.muted }}>{r.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
          <SupplierPaymentTermsCard supplierId={supplierId} onSessionExpired={onSessionExpired} />
        </div>
      </div>
    );
  } else if (tab === "activity") {
    const acts = dossier ? dossier.activity : null;
    content = (
      <Card label="Activity" title="What happened" right="Leap's actions, the supplier's requests, payouts">
        {!acts ? <Empty>Loading…</Empty> : acts.length === 0 ? <Empty>Nothing recorded yet.</Empty> : (
          <div style={{ position: "relative", paddingLeft: 22 }}>
            <span style={{ position: "absolute", left: 7, top: 4, bottom: 4, width: 2, background: C.line }} />
            {acts.map((a, i) => (
              <div key={i} style={{ position: "relative", padding: "0 0 14px" }}>
                <span style={{ position: "absolute", left: -19, top: 5, width: 10, height: 10, borderRadius: "50%", background: a.by === "supplier" ? C.signal : C.navy, border: `2px solid ${a.by === "supplier" ? C.navy : C.signal}` }} />
                <div style={{ ...body, fontSize: 13, fontWeight: 700, color: C.ink }}>{a.title}{a.detail ? <span style={{ fontWeight: 500, color: C.muted }}> · {a.detail}</span> : null}</div>
                <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{when(a.at)} · {a.by === "supplier" ? "the supplier" : a.who}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
  }

  return (
    <div data-testid="supplier-dossier">
      <style>{"@media (max-width: 1000px) { .leap-dossier-cols { grid-template-columns: minmax(0, 1fr) !important; } }"}</style>
      {header}
      {(errorMessage || loadError) && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, padding: "10px 28px" }}>{errorMessage || loadError}</div>}
      <div style={{ padding: "18px 24px 32px", background: C.canvas }}>
        {needsStrip}
        {tab === "products" && <SupplierProductDelete supplierId={supplierId} initial={supplier.canDeleteProducts} onSessionExpired={onSessionExpired} onChanged={refresh} />}      {/* patch-supplier-delete-products */}
        {content}
      </div>
    </div>
  );
}
