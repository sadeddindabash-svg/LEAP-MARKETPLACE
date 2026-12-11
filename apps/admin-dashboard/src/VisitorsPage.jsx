import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, X as Close, Users, Eye, ShoppingCart, Share2, MousePointerClick, UserCheck } from "lucide-react";
import { C, disp, body } from "./theme";
import { Card, Th, Td } from "./components/ui";
import Flag from "./Flag";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-visitors: Admin > Visitors (services/api/src/modules/visitors, migration 193). Who visits the store website and the app, what they look at,
// add to cart and share, with their country (from their internet address, looked up on our own server) and, for buyers who chose to answer two
// optional questions in their profile, gender and age. Nothing is counted for a visitor who said no to the notice.
// Time: Today, 7 days, 30 days, or a year (2026 onwards) and a quarter of it, in Riyadh time. Filters: country, everyone / signed-in buyers / guests.

const TABS = [["overview", "Overview"], ["visitors", "Visitors"], ["pages", "Pages"], ["cart", "Added to cart"], ["shared", "Shared"], ["how", "How it is collected"]];
const FIRST_YEAR = 2026;
const QUARTERS = [["", "Whole year"], ["1", "Q1 (Jan–Mar)"], ["2", "Q2 (Apr–Jun)"], ["3", "Q3 (Jul–Sep)"], ["4", "Q4 (Oct–Dec)"]];
const SOURCE_LABEL = { google: "Google", bing: "Bing", facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", snapchat: "Snapchat", x: "X (Twitter)", youtube: "YouTube",
  whatsapp: "WhatsApp", telegram: "Telegram", share: "Shared links", email: "Email", ads: "Ads", other: "Other websites", direct: "Direct / app" };
const CHANNEL_LABEL = { sheet: "Share menu", copy: "Copy link", whatsapp: "WhatsApp", telegram: "Telegram", facebook: "Facebook", x: "X", email: "Email", sms: "SMS", other: "Other" };
const CHANNEL_COLOR = { sheet: C.navySoft, copy: C.navy, whatsapp: "#1E9E5A", telegram: "#2A9FD6", facebook: "#4B6CB7", x: "#14171C", email: C.amber, sms: "#8A5A12", other: "#9AA5B1" };
const GENDER = [["male", "Male", C.navy], ["female", "Female", "#C2185B"], ["prefer_not", "Prefer not to say", "#9AA5B1"]];
const AGES = ["18-24", "25-34", "35-44", "45-54", "55+"];
const DEVICES = [["Android app", C.navy], ["iPhone app", C.navySoft], ["Phone browser", C.signal], ["Computer", "#9AA5B1"]];

const fmt = (v) => (Number(v) || 0).toLocaleString("en-US");
const small = { ...body, fontSize: 12.5, color: C.muted };
const riyadhToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const addDays = (day, k) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
let regionNames = null;
try { regionNames = new Intl.DisplayNames(["en"], { type: "region" }); } catch (_) { regionNames = null; }
const countryName = (code) => { if (!code) return "Unknown"; try { return (regionNames && regionNames.of(code)) || code; } catch (_) { return code; } };
const ageLabel = (a) => (a ? a.replace("-", "–") : null);
const genderLabel = (g) => (GENDER.find((x) => x[0] === g) || [null, null])[1];
const ago = (at) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 1000));
  if (s < 60) return "just now"; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const clock = (at) => new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Riyadh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The days of the chosen time: { from, to, label } or { future: true, label } when it has not started yet. */
export function periodOf({ range, year, quarter }, today = riyadhToday()) {
  if (!year) {
    const days = range === "today" ? 1 : range === "30" ? 30 : 7;
    return { from: addDays(today, -(days - 1)), to: today, label: range === "today" ? "today" : `the last ${days} days` };
  }
  const q = quarter ? Number(quarter) : 0;
  const start = q ? `${year}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01` : `${year}-01-01`;
  const endMonth = q ? q * 3 : 12;
  const end = addDays(`${endMonth === 12 ? Number(year) + 1 : year}-${String(endMonth === 12 ? 1 : endMonth + 1).padStart(2, "0")}-01`, -1);
  const label = q ? `Q${q} ${year}` : `the year ${year}`;
  if (start > today) return { future: true, label };
  return { from: start, to: end < today ? end : today, label };
}

async function get(path, params) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ""));
  const res = await fetch(`${API_BASE_URL}/visitors/admin/${path}?${qs}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
  if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function Chip({ on, onClick, children }) {
  return <button type="button" onClick={onClick} aria-pressed={on} style={{ ...body, border: 0, borderRadius: 999, padding: "6px 13px", minHeight: 32, fontSize: 12.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", background: on ? C.signal : "transparent", color: on ? C.onSignal : "#C9D6E0" }}>{children}</button>;
}
const selectStyle = (on) => ({ ...body, height: 38, borderRadius: 10, border: `1px solid ${on ? C.navy : C.line}`, boxShadow: on ? `inset 0 0 0 1px ${C.navy}` : "none", background: "#fff", padding: "0 10px", fontSize: 13.5, fontWeight: on ? 700 : 500, color: C.ink });
// the filters sit on the navy bar of the portal pages (as on Countries & Currencies and Profits): the chosen one gold
const navySelect = (on) => ({ ...body, height: 36, borderRadius: 999, border: `1px solid ${on ? C.signal : "rgba(255,255,255,0.22)"}`, background: on ? C.signal : "rgba(255,255,255,0.08)", color: on ? C.onSignal : "#fff", padding: "0 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" });
const NAVBAR = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 14, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, boxShadow: "0 6px 16px rgba(7,32,47,0.18)", marginBottom: 14 };
const opt = { color: C.ink, background: "#fff" };

function Kpi({ label, value, now, before, icon: Icon, pct = false, future }) {
  let change = null;
  if (!future && before !== null && before !== undefined && now !== null && now !== undefined) {
    if (pct) { const d = Math.round((now - before) * 10) / 10; change = { text: `${d > 0 ? "+" : ""}${d} pts vs previous`, good: d >= 0 }; }
    else if (before > 0) { const d = Math.round(((now - before) / before) * 100); change = { text: `${d > 0 ? "+" : ""}${d}% vs previous`, good: d >= 0 }; }
    else if (now > 0) change = { text: "new vs previous", good: true };
  }
  return (
    <div data-testid={`visitors-kpi-${label}`} style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, border: `1px solid ${C.navyDeep}`, borderRadius: 12, padding: "14px 16px", minWidth: 0, boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ ...body, fontSize: 11.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: C.signal }}>{label}</span><Icon size={15} color={C.signal} /></div>
      <div style={{ ...disp, fontSize: 27, fontWeight: 800, color: "#fff", margin: "4px 0 2px", fontVariantNumeric: "tabular-nums" }}>{future ? "–" : value}</div>
      <div style={{ ...body, fontSize: 12, fontWeight: 700, color: future || !change ? C.onNavyMuted : change.good ? "#6FD39A" : "#FF8A7A" }}>{future ? "not started yet" : change ? change.text : "no figures before"}</div>
    </div>
  );
}

function Bars({ rows, gold }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return rows.map((r) => (
    <div key={r.key} style={{ display: "grid", gridTemplateColumns: "minmax(0, 160px) minmax(0, 1fr) 64px", alignItems: "center", gap: 10, padding: "5px 0" }}>
      <div style={{ ...body, fontSize: 13.5, display: "flex", alignItems: "center", gap: 8, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{r.label}</div>
      <div style={{ height: 10, borderRadius: 5, background: "#EEF2F6", overflow: "hidden" }}><div style={{ width: `${(r.value / max) * 100}%`, height: "100%", borderRadius: 5, background: gold ? C.signal : C.navy }} /></div>
      <div style={{ ...body, fontSize: 13.5, fontWeight: 700, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.text ?? fmt(r.value)}</div>
    </div>
  ));
}

function Split({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return <div style={{ ...small, padding: "8px 0" }}>Nothing yet.</div>;
  return (
    <>
      <div style={{ display: "flex", height: 30, borderRadius: 8, overflow: "hidden", margin: "6px 0 8px" }}>
        {parts.filter((p) => p.value).map((p) => { const pc = Math.round((p.value / total) * 100); return <div key={p.label} title={`${p.label}: ${fmt(p.value)}`} style={{ flex: p.value, background: p.color, color: "#fff", display: "grid", placeItems: "center", ...body, fontSize: 12, fontWeight: 800 }}>{pc >= 8 ? `${pc}%` : ""}</div>; })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
        {parts.map((p) => <span key={p.label} style={small}><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: p.color, marginRight: 6, verticalAlign: -1 }} />{p.label} {fmt(p.value)}</span>)}
      </div>
    </>
  );
}

const box = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px", minWidth: 0 };
const H = ({ children, note }) => (<><div style={{ ...disp, fontSize: 15, fontWeight: 800, color: C.ink }}>{children}</div>{note && <div style={{ ...small, margin: "2px 0 10px" }}>{note}</div>}</>);
const grid = (cols) => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${cols}px), 1fr))`, gap: 14 });

function Overview({ data }) {
  const total = data.totals.visitors;
  const known = data.countries.filter((c) => c.code);
  const top = known.slice(0, 10);
  const rest = data.countries.filter((c) => !top.includes(c)).reduce((s, c) => s + c.visitors, 0);
  const rows = top.map((c) => ({ key: c.code, label: <><Flag code={c.code} title={countryName(c.code)} />{countryName(c.code)}</>, value: c.visitors }));
  if (rest) rows.push({ key: "rest", label: "Other / unknown", value: rest });
  const p = data.people;
  return (
    <>
      <div style={grid(420)}>
        <div style={box}><H note="From the visitor's internet address, looked up on our own server.">Countries</H>{rows.length ? <Bars rows={rows} /> : <div style={small}>No visitors in this time.</div>}</div>
        <div style={box}>
          <H note={`Only from buyers who chose to answer in their profile: ${fmt(p.answered)} of ${fmt(p.buyers)} signed-in buyers in this time. Never guessed.`}>Gender and age</H>
          <div style={{ ...body, fontSize: 13, fontWeight: 700 }}>Gender</div>
          <Split parts={GENDER.map(([k, label, color]) => ({ label, value: p.gender[k] || 0, color }))} />
          <div style={{ ...body, fontSize: 13, fontWeight: 700, marginTop: 14 }}>Age</div>
          {AGES.some((a) => p.age[a]) ? <Bars gold rows={AGES.map((a) => ({ key: a, label: ageLabel(a), value: p.age[a] || 0 }))} /> : <div style={{ ...small, padding: "6px 0" }}>Nobody has answered yet.</div>}
        </div>
      </div>
      <div style={{ ...grid(280), marginTop: 14 }}>
        <div style={box}><H>Devices</H><Split parts={DEVICES.map(([k, color]) => ({ label: k, value: data.devices[k] || 0, color }))} /></div>
        <div style={box}><H>Came from</H>{data.sources.length ? <Bars rows={data.sources.map((s) => ({ key: s.source, label: SOURCE_LABEL[s.source] || s.source, value: s.visitors, text: total ? `${Math.round((s.visitors / total) * 100)}%` : "0%" }))} /> : <div style={small}>Nothing yet.</div>}</div>
        <div style={box}><H>Signed in or guest</H><Split parts={[{ label: "Signed-in buyers", value: data.signedIn.buyers, color: C.gauge }, { label: "Guests", value: data.signedIn.guests, color: "#9AA5B1" }]} />
          <div style={{ ...small, marginTop: 10 }}>A guest gets a random name such as "Guest 7F3A". It stays the same on that phone or computer.</div></div>
      </div>
    </>
  );
}

function Table({ head, children, empty }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>{head.map(([t, align]) => <Th key={t} align={align}>{t}</Th>)}</tr></thead>
        <tbody>{children}{empty && <tr><Td style={{ color: C.muted }}>{empty}</Td></tr>}</tbody>
      </table>
    </div>
  );
}
const Pill = ({ children, green }) => <span style={{ ...body, display: "inline-block", borderRadius: 999, padding: "2px 9px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap", background: green ? C.gaugeBg : "#EEF2F6", color: green ? C.gaugeInk : C.muted }}>{children}</span>;
const NotGiven = () => <span style={small}>Not given</span>;

function VisitorsList({ filters, onOpen, onSessionExpired }) {
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQ(typed); setPage(0); }, 350); return () => clearTimeout(t); }, [typed]);
  useEffect(() => {
    let live = true; setError(null);
    get("list", { ...filters, q, page }).then((d) => { if (live) setData(d); }).catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); if (live) setError(e.message); });
    return () => { live = false; };
  }, [JSON.stringify(filters), q, page]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = data ? Math.max(1, Math.ceil(data.total / 50)) : 1;
  return (
    <Card>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "14px 18px" }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search name, city or guest" aria-label="Search visitors" style={{ ...selectStyle(false), width: "min(320px, 100%)", fontSize: 14 }} />
        <span style={small}>{data ? `${fmt(data.total)} visitor${data.total === 1 ? "" : "s"} · click one to see everything they did` : "Loading…"}</span>
      </div>
      {error && <div style={{ ...body, color: C.red, padding: "0 18px 12px" }}>{error}</div>}
      <Table head={[["Visitor"], ["Country"], ["Gender"], ["Age"], ["Device"], ["Came from"], ["Pages", "right"], ["Cart", "right"], ["Shared", "right"], ["Orders", "right"], ["Last seen"]]}
        empty={data && data.visitors.length === 0 ? "No visitors match." : null}>
        {(data?.visitors || []).map((v) => (
          <tr key={v.visitorId} data-testid="visitor-row" onClick={() => onOpen(v.visitorId)} style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
            <Td><div style={{ fontWeight: 700 }}>{v.name}</div><Pill green={v.buyer}>{v.buyer ? "Buyer" : "Guest"}</Pill></Td>
            <Td><span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><Flag code={v.country} title={countryName(v.country)} />{v.city || countryName(v.country)}</span></Td>
            <Td>{genderLabel(v.gender) || <NotGiven />}</Td>
            <Td>{ageLabel(v.ageRange) || <NotGiven />}</Td>
            <Td style={{ whiteSpace: "nowrap" }}>{v.device || "–"}</Td>
            <Td>{SOURCE_LABEL[v.source] || v.source}</Td>
            <Td align="right">{fmt(v.pages)}</Td><Td align="right">{fmt(v.cart)}</Td><Td align="right">{fmt(v.shares)}</Td><Td align="right">{fmt(v.orders)}</Td>
            <Td style={{ whiteSpace: "nowrap" }}>{v.online ? <Pill green>● Online now</Pill> : ago(v.lastAt)}</Td>
          </tr>
        ))}
      </Table>
      {pages > 1 && (
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, padding: "12px 18px" }}>
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} style={{ ...selectStyle(false), cursor: "pointer" }}>Previous</button>
          <span style={small}>Page {page + 1} of {pages}</span>
          <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} style={{ ...selectStyle(false), cursor: "pointer" }}>Next</button>
        </div>
      )}
    </Card>
  );
}

function useReport(path, filters, onSessionExpired) {
  const [data, setData] = useState(null); const [error, setError] = useState(null);
  useEffect(() => {
    let live = true; setData(null); setError(null);
    get(path, filters).then((d) => { if (live) setData(d); }).catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); if (live) setError(e.message); });
    return () => { live = false; };
  }, [path, JSON.stringify(filters)]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error };
}
const Loading = ({ error }) => <div style={{ ...box, ...body, color: error ? C.red : C.muted }}>{error || "Loading…"}</div>;
const ProductCell = ({ p }) => <Td><div style={{ fontWeight: 700 }}>{p.product}</div>{p.oem && <div style={small}>OEM {p.oem}</div>}</Td>;

function PagesTab({ filters, onSessionExpired }) {
  const { data, error } = useReport("pages", filters, onSessionExpired);
  if (!data) return <Loading error={error} />;
  const secs = (s) => (s === null ? "–" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
  return (
    <Card title="Pages visited">
      <div style={{ ...small, padding: "10px 18px 0" }}>Store website and app together. "Left from here": how often the visit ended on this page.</div>
      <Table head={[["Page"], ["Views", "right"], ["Visitors", "right"], ["Average time", "right"], ["Left from here", "right"]]} empty={data.pages.length ? null : "No pages in this time."}>
        {data.pages.map((p) => <tr key={p.path}><Td><div style={{ fontWeight: 700 }}>{p.title || p.path}</div><div style={{ ...small, wordBreak: "break-all" }}>{p.path}</div></Td>
          <Td align="right">{fmt(p.views)}</Td><Td align="right">{fmt(p.visitors)}</Td><Td align="right">{secs(p.avgSeconds)}</Td><Td align="right">{p.exitPct}%</Td></tr>)}
      </Table>
    </Card>
  );
}

function CartTab({ filters, onSessionExpired }) {
  const { data, error } = useReport("cart", filters, onSessionExpired);
  if (!data) return <Loading error={error} />;
  return (
    <Card title="Products added to cart">
      <div style={{ ...small, padding: "10px 18px 0" }}>"In carts now" is live: carts that still hold the part, not ordered yet. Good parts for a reminder or a discount.</div>
      <Table head={[["Product"], ["Times added", "right"], ["People", "right"], ["In carts now", "right"], ["Orders", "right"]]} empty={data.products.length ? null : "Nothing was added to a cart in this time."}>
        {data.products.map((p) => <tr key={p.productId}><ProductCell p={p} /><Td align="right">{fmt(p.added)}</Td><Td align="right">{fmt(p.people)}</Td><Td align="right">{fmt(p.inCartNow)}</Td><Td align="right">{fmt(p.ordered)}</Td></tr>)}
      </Table>
    </Card>
  );
}

function SharedTab({ filters, onSessionExpired }) {
  const { data, error } = useReport("shared", filters, onSessionExpired);
  if (!data) return <Loading error={error} />;
  return (
    <Card title="Shared products">
      <div style={{ ...small, padding: "10px 18px 0" }}>When someone taps Share on a product. "Opened": people who opened the shared link. "Orders": orders by people who opened it first. The phone's share menu does not always say which app was chosen.</div>
      <Table head={[["Product"], ["Shares", "right"], ["Where"], ["Opened", "right"], ["Orders", "right"]]} empty={data.products.length ? null : "Nothing was shared in this time."}>
        {data.products.map((p) => {
          const ch = Object.entries(p.channels).filter(([, v]) => v > 0);
          return (
            <tr key={p.productId}><ProductCell p={p} /><Td align="right">{fmt(p.shares)}</Td>
              <Td style={{ minWidth: 200 }}>{ch.length ? <><div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", marginBottom: 4 }}>{ch.map(([k, v]) => <div key={k} style={{ flex: v, background: CHANNEL_COLOR[k] || "#9AA5B1" }} />)}</div>
                <span style={small}>{ch.map(([k, v]) => `${CHANNEL_LABEL[k] || k} ${v}`).join(" · ")}</span></> : <span style={small}>–</span>}</Td>
              <Td align="right">{fmt(p.opened)}</Td><Td align="right">{fmt(p.orders)}</Td></tr>
          );
        })}
      </Table>
    </Card>
  );
}

function HowTab() {
  const items = [
    ["Country and city", "Looked up from the visitor's internet address on our own server (GeoLite2 data by MaxMind, kept on the server). No Google, so it works in China too. The address itself is never stored."],
    ["Pages, searches, cart and shares", "Sent by the store website and the app as they happen: pages opened, searches, products viewed, added to cart, shared, links opened from a share, checkout and orders."],
    ["Gender and age", "Two optional questions in the buyer's profile on the website and in the app: \"Gender\" and \"Age range\". Shown only for buyers who answered. A guest's gender or age is never known, and LEAP never guesses them."],
    ["Consent", "The first time, the website and the app show a short notice: \"We count visits…\". Nothing is sent before the visitor answers, and nothing at all is counted for a visitor who says no."],
    ["How long it is kept", "Visitor details are kept for 13 months (so a whole year can be compared), then deleted automatically every day."],
    ["Who can see it", "Admins with the Visitors permission (Settings > Team). Suppliers never see who visited. Admins, suppliers and hub staff are never counted as buyers."],
  ];
  return <div style={grid(360)}>{items.map(([t, d]) => <div key={t} style={box}><H>{t}</H><div style={{ ...body, fontSize: 13.5, color: C.ink, marginTop: 6, lineHeight: 1.55 }}>{d}</div></div>)}</div>;
}

const EVENT_TEXT = {
  page: (e) => ["Viewed", e.title || e.path], search: (e) => ["Searched", `“${e.query}”`], product: (e) => ["Viewed product", e.product || e.productId],
  cart: (e) => ["Added to cart", `${e.product || e.productId}${e.quantity > 1 ? ` × ${e.quantity}` : ""}`], share: (e) => ["Shared", `${e.product || e.productId}${e.channel ? ` → ${CHANNEL_LABEL[e.channel] || e.channel}` : ""}`],
  share_open: (e) => ["Opened a shared link", e.product || e.productId], checkout: () => ["Started checkout", null], order: (e) => ["Placed order", [e.orderId, e.product].filter(Boolean).join(" · ")],
};
const DOT = { cart: C.signal, share: C.gauge, share_open: C.gauge, order: C.navy };

function VisitorDrawer({ visitorId, filters, onClose, onSessionExpired }) {
  const { data, error } = useReport(`visitor/${encodeURIComponent(visitorId)}`, filters, onSessionExpired);
  useEffect(() => { const k = (e) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  const fact = (label, value) => <div style={{ background: "#F1F4F7", borderRadius: 10, padding: "8px 10px", minWidth: 0 }}><div style={{ ...small, fontSize: 11.5 }}>{label}</div><div style={{ ...body, fontSize: 13.5, fontWeight: 700, overflowWrap: "anywhere" }}>{value}</div></div>;
  return (
    <div role="dialog" aria-modal="true" aria-label="Visitor" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.45)", zIndex: 80, display: "flex", justifyContent: "flex-end" }}>
      <div data-testid="visitor-drawer" style={{ width: "min(480px, 100%)", height: "100%", overflowY: "auto", background: "#fff", padding: "20px 22px", boxShadow: "-10px 0 30px rgba(0,0,0,0.2)" }}>
        <button type="button" onClick={onClose} aria-label="Close" style={{ float: "right", width: 38, height: 38, borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer", display: "grid", placeItems: "center" }}><Close size={18} /></button>
        {!data ? <div style={{ ...body, color: error ? C.red : C.muted, paddingTop: 8 }}>{error || "Loading…"}</div> : (
          <>
            <div style={{ ...disp, fontSize: 20, fontWeight: 800 }}>{data.name}</div>
            <Pill green={data.buyer}>{data.buyer ? "Signed-in buyer" : "Guest"}</Pill>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, margin: "14px 0 18px" }}>
              {fact("Country", <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><Flag code={data.country} />{[countryName(data.country), data.city].filter(Boolean).join(", ")}</span>)}
              {fact("Device", data.device || "–")}
              {fact("Gender", genderLabel(data.gender) || "Not given")}
              {fact("Age", ageLabel(data.ageRange) || "Not given")}
              {fact("Came from", SOURCE_LABEL[data.source] || data.source || "–")}
              {fact("Last seen", data.lastAt ? ago(data.lastAt) : "–")}
              {data.email && fact("Email", data.email)}
              {data.buyerSince && fact("Buyer since", new Date(data.buyerSince).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))}
            </div>
            <div style={{ ...disp, fontSize: 14, fontWeight: 800, marginBottom: 10 }}>What they did ({data.events.length})</div>
            <ol style={{ listStyle: "none", margin: "0 0 0 8px", padding: 0, borderLeft: `2px solid ${C.line}` }}>
              {data.events.map((e, i) => { const [what, detail] = (EVENT_TEXT[e.kind] || (() => [e.kind, null]))(e); return (
                <li key={i} style={{ position: "relative", padding: "0 0 14px 18px" }}>
                  <span style={{ position: "absolute", left: -7, top: 4, width: 12, height: 12, borderRadius: "50%", background: DOT[e.kind] || "#fff", border: `2px solid ${DOT[e.kind] || C.navy}` }} />
                  <div style={{ ...small, fontSize: 11.5 }}>{clock(e.at)}</div>
                  <div style={{ ...body, fontSize: 13.5, fontWeight: 700 }}>{what}</div>
                  {detail && <div style={{ ...small, overflowWrap: "anywhere" }}>{detail}</div>}
                </li>); })}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}

export default function VisitorsPage({ onSessionExpired, TopBar }) {
  const [tab, setTab] = useState("overview");
  const [range, setRange] = useState("7");
  const [year, setYear] = useState("");
  const [quarter, setQuarter] = useState("");
  const [country, setCountry] = useState("");
  const [who, setWho] = useState("all");
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [tick, setTick] = useState(0);
  const today = riyadhToday();
  const thisYear = Number(today.slice(0, 4));
  const years = []; for (let y = FIRST_YEAR; y <= Math.max(FIRST_YEAR + 2, thisYear + 1); y += 1) years.push(String(y));
  const period = periodOf({ range, year, quarter }, today);
  const filters = useMemo(() => (period.future ? null : { from: period.from, to: period.to, country, who, t: tick }), [period.from, period.to, period.future, country, who, tick]);
  const [countries, setCountries] = useState([]);

  useEffect(() => {
    if (!filters) { setSummary(null); return undefined; }
    let live = true; setError(null);
    get("summary", filters).then((d) => { if (!live) return; setSummary(d); setCountries((old) => Array.from(new Set([...old, ...d.countries.map((c) => c.code).filter(Boolean)])).sort((a, b) => countryName(a).localeCompare(countryName(b)))); })
      .catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); if (live) setError(e.message); });
    return () => { live = false; };
  }, [JSON.stringify(filters)]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = summary?.totals; const b = summary?.previous;
  const future = Boolean(period.future);
  const tabs = TABS.map(([id, label]) => ({ id, label, count: id === "visitors" && t && !future ? t.visitors : undefined }));
  let content;
  if (tab === "how") content = <HowTab />;
  else if (future) content = <div style={{ ...box, textAlign: "center", padding: "44px 16px" }}><div style={{ ...disp, fontSize: 17, fontWeight: 800 }}>No visitors yet for {period.label}</div><div style={small}>This time has not started. Pick an earlier one.</div></div>;
  else if (tab === "overview") content = summary ? <Overview data={summary} /> : <Loading error={error} />;
  else if (tab === "visitors") content = <VisitorsList filters={filters} onOpen={setOpen} onSessionExpired={onSessionExpired} />;
  else if (tab === "pages") content = <PagesTab filters={filters} onSessionExpired={onSessionExpired} />;
  else if (tab === "cart") content = <CartTab filters={filters} onSessionExpired={onSessionExpired} />;
  else content = <SharedTab filters={filters} onSessionExpired={onSessionExpired} />;

  return (
    <div>
      <TopBar title="Visitors" subtitle="Who visits the store and the app, where they are from, what they look at, add to cart and share." tabs={{ label: "Visitors", tabs, activeId: tab, onSelect: setTab }} />
      <div style={{ padding: "14px 20px 28px" }}>
      <div data-testid="visitors-filters" style={NAVBAR}>
        <div style={{ display: "flex", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 999, padding: 3 }}>
          {[["today", "Today"], ["7", "7 days"], ["30", "30 days"]].map(([id, label]) => <Chip key={id} on={!year && range === id} onClick={() => { setRange(id); setYear(""); setQuarter(""); }}>{label}</Chip>)}
        </div>
        <select aria-label="Year" value={year} onChange={(e) => { setYear(e.target.value); if (!e.target.value) setQuarter(""); }} style={navySelect(Boolean(year))}>
          <option value="" style={opt}>Year</option>{years.map((y) => <option key={y} value={y} style={opt}>{y}</option>)}
        </select>
        <select aria-label="Quarter" value={quarter} disabled={!year} onChange={(e) => setQuarter(e.target.value)} style={{ ...navySelect(Boolean(quarter)), opacity: year ? 1 : 0.5, cursor: year ? "pointer" : "default" }}>
          {QUARTERS.map(([v, label]) => <option key={v} value={v} style={opt}>{label}</option>)}
        </select>
        <select aria-label="Country" value={country} onChange={(e) => setCountry(e.target.value)} style={navySelect(Boolean(country))}>
          <option value="" style={opt}>All countries</option>{countries.map((c) => <option key={c} value={c} style={opt}>{countryName(c)}</option>)}
        </select>
        <select aria-label="Who" value={who} onChange={(e) => setWho(e.target.value)} style={navySelect(who !== "all")}>
          <option value="all" style={opt}>Everyone</option><option value="in" style={opt}>Signed-in buyers</option><option value="guest" style={opt}>Guests</option>
        </select>
        <button type="button" onClick={() => setTick((x) => x + 1)} title="Refresh" aria-label="Refresh" style={{ ...navySelect(false), display: "inline-flex", alignItems: "center", gap: 6 }}><RefreshCw size={14} />Refresh</button>
        <span style={{ ...small, color: C.onNavyMuted, marginLeft: "auto", paddingRight: 6 }}>{future ? "" : `${period.from === period.to ? period.from : `${period.from} – ${period.to}`} (Riyadh time)`}</span>
      </div>
      {tab !== "how" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: 12, marginBottom: 16 }}>
          <Kpi label="Visitors" icon={Users} value={fmt(t?.visitors)} now={t?.visitors} before={b?.visitors} future={future} />
          <Kpi label="Signed-in buyers" icon={UserCheck} value={fmt(t?.signedIn)} now={t?.signedIn} before={b?.signedIn} future={future} />
          <Kpi label="Page views" icon={Eye} value={fmt(t?.pageViews)} now={t?.pageViews} before={b?.pageViews} future={future} />
          <Kpi label="Added to cart" icon={ShoppingCart} value={fmt(t?.cartAdds)} now={t?.cartAdds} before={b?.cartAdds} future={future} />
          <Kpi label="Shared" icon={Share2} value={fmt(t?.shares)} now={t?.shares} before={b?.shares} future={future} />
          <Kpi label="Cart → order" icon={MousePointerClick} pct value={t && t.cartToOrderPct !== null ? `${t.cartToOrderPct}%` : "–"} now={t?.cartToOrderPct ?? null} before={b?.cartToOrderPct ?? null} future={future} />
        </div>
      )}
      {content}
      </div>
      {open && filters && <VisitorDrawer visitorId={open} filters={filters} onClose={() => setOpen(null)} onSessionExpired={onSessionExpired} />}
    </div>
  );
}
