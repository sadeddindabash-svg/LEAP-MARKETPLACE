import React, { useEffect, useMemo, useState } from "react";
import { Search, Globe, AlertTriangle } from "lucide-react";
import { C, disp, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-countries-currencies: Admin > Countries & currencies (confirmed with the person via a mockup).
//  - Countries: every country of the world, open or blocked (a buyer can't order to a blocked one), the currency its buyers see,
//    and whether it has a delivery price (with none, products are hidden for buyers there).
//  - Currencies: which currencies buyers may see -- at most 10, US dollars always; a buyer whose currency is off sees US dollars.
// patch-markets-navy: navy number tiles, a navy bar (section, show, region, search), open countries and shown currencies as navy cards.

const REGIONS = {"me": "JO SA AE KW QA BH OM LB SY PS IQ EG LY TN DZ MA SD YE TR IR IL EH", "as": "CN IN VN TH MY AF AS AQ AM AU AZ BD BT BN KH CX CC CK FJ PF GE GU HM HK ID JP KZ KI KG LA MO MV MH FM MN MM NR NP NC NZ NU NF KP MP PK PW PG PH PN WS SG SB KR LK TW TJ TL TK TO TM TV UZ VU WF", "am": "US AI AG AR AW BS BB BZ BM BO BR VG CA BQ KY CL CO CR CU CW DM DO EC SV FK GF GL GD GP GT GY HT HN JM MQ MX MS NI PA PY PE PR SX GS BL KN LC MF PM VC SR TT TC UM VI UY VE", "eu": "GB DE FR AX AL AD AT BY BE BA BG HR CY CZ DK EE FO FI GI GR GG HU IS IE IM IT JE LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH UA VA", "af": "AO BJ BW BV IO BF BI CM CV CF TD KM CG DJ CD GQ ER SZ ET TF GA GM GH GN GW CI KE LS LR MG MW ML MR MU YT MZ NA NE NG RE RW ST SN SC SL SO ZA SS SH TZ TG UG ZM ZW"};
const REGION_LABEL = { me: "Middle East", eu: "Europe", am: "Americas", af: "Africa", as: "Asia & Pacific" };
const regionOf = (() => { const m = {}; for (const [r, list] of Object.entries(REGIONS)) for (const c of list.split(" ")) m[c] = r; return (c) => m[c] || "as"; })();

async function call(method, path, body) {
  const response = await fetch(`${API_BASE_URL}/admin/markets${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

const DELIVERY = {
  rule: ["Delivery price set", C.gaugeInk, C.gaugeBg],
  general: ["General shipping price", C.amberInk, C.amberBg],
  none: ["No delivery price", C.redInk, C.redBg],
};

function Switch({ on, disabled, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}
      style={{ width: 36, height: 20, borderRadius: 999, border: "none", padding: 0, position: "relative", flexShrink: 0, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.55 : 1, background: on ? C.gauge : "#CFD4DB", transition: "background .15s" }}>
      <span style={{ position: "absolute", top: 2, left: on ? 18 : 2, width: 16, height: 16, borderRadius: "50%", background: "#fff", transition: "left .15s" }} />
    </button>
  );
}

function Seg({ value, onChange, options, label }) {
  return (
    <span role="group" aria-label={label} style={{ display: "inline-flex", flexWrap: "wrap", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 999, padding: 3, gap: 2 }}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          style={{ ...body, border: "none", cursor: "pointer", padding: "5px 11px", borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", background: value === id ? C.signal : "transparent", color: value === id ? C.onSignal : "#C9D6E0" }}>{text}</button>
      ))}
    </span>
  );
}

const card = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12 };
const pill = (text, color, bg) => <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{text}</span>;

export default function MarketsPage({ onSessionExpired, TopBar }) {
  const [tab, setTab] = useState("countries");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(null);
  const [q, setQ] = useState("");
  const [show, setShow] = useState("all");
  const [region, setRegion] = useState("all");

  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); };
  const load = () => call("GET", "").then((d) => { setData(d); setError(""); }).catch(fail);
  useEffect(() => { load(); }, []);      // eslint-disable-line react-hooks/exhaustive-deps

  const shownCurrencies = useMemo(() => new Set((data?.currencies || []).filter((c) => c.isShown).map((c) => c.code)), [data]);

  const toggleCountry = async (c) => {
    setBusy(c.isoCode); setNotice("");
    try {
      await call("PATCH", `/countries/${c.isoCode}`, { isOpen: !c.isOpen });
      setData((d) => ({ ...d, countries: d.countries.map((x) => (x.isoCode === c.isoCode ? { ...x, isOpen: !c.isOpen } : x)) }));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const toggleCurrency = async (c) => {
    setBusy(c.code); setNotice(""); setError("");
    try {
      const r = await call("PATCH", `/currencies/${c.code}`, { isShown: !c.isShown });
      setData((d) => ({
        ...d,
        currencies: d.currencies.map((x) => (x.code === c.code ? { ...x, isShown: r.isShown, rate: r.rate ?? x.rate } : x)),
        countries: d.countries.map((x) => (x.currencyCode === c.code ? { ...x, shownCurrency: r.isShown ? c.code : "USD" } : x)),
      }));
      if (r.isShown && r.rate == null) setNotice(`${c.code} is on, but it has no exchange rate yet. Buyers see US dollars until the next rate update finds one.`);
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const countries = data?.countries || [];
  const counts = {
    all: countries.length,
    open: countries.filter((c) => c.isOpen).length,
    blocked: countries.filter((c) => !c.isOpen).length,
    noDelivery: countries.filter((c) => c.isOpen && c.delivery === "none").length,
    priced: countries.filter((c) => c.isOpen && c.delivery !== "none").length,
  };
  const needle = q.trim().toLowerCase();
  const shownCountries = countries.filter((c) =>
    (show === "all" || (show === "open" && c.isOpen) || (show === "blocked" && !c.isOpen) || (show === "noDelivery" && c.isOpen && c.delivery === "none"))
    && (region === "all" || regionOf(c.isoCode) === region)
    && (!needle || [c.name, c.nameAr, c.isoCode, c.currencyCode].some((s) => s && String(s).toLowerCase().includes(needle))));
  const currencies = (data?.currencies || []).filter((c) => !needle || [c.code, c.name].some((s) => s && s.toLowerCase().includes(needle)))
    .sort((a, b) => (b.isShown - a.isShown) || (b.countries - a.countries) || a.code.localeCompare(b.code));
  const max = data?.maxShownCurrencies || 10;

  const stat = (n, label, danger, to) => (
    <button type="button" onClick={to ? () => setShow(to) : undefined} style={{ ...body, textAlign: "left", border: "none", cursor: to ? "pointer" : "default", borderRadius: 14, padding: "11px 14px", background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`,
      boxShadow: to && show === to ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : "0 6px 16px rgba(7,32,47,.18)" }}>
      <div style={{ ...disp, fontSize: 22, fontWeight: 900, color: danger ? "#FF8A7A" : "#fff" }}>{n}</div>
      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.signal }}>{label}</div>
    </button>
  );
  const bar = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 12, marginBottom: 12, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, boxShadow: "0 6px 16px rgba(7,32,47,.18)" };

  return (
    <div>
      <TopBar title="Countries & currencies" subtitle="Where LEAP sells, and which currencies buyers can see" />
      <div style={{ padding: "14px 20px 24px" }}>
      <div style={bar}>
        <Seg label="Section" value={tab} onChange={(t) => { setTab(t); setQ(""); }} options={[["countries", "🌍 Countries"], ["currencies", "💱 Currencies"]]} />
        {data && tab === "countries" && <Seg label="Show" value={show} onChange={setShow} options={[["all", `All ${counts.all}`], ["open", `Open ${counts.open}`], ["blocked", `Blocked ${counts.blocked}`], ["noDelivery", `No delivery price ${counts.noDelivery}`]]} />}
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, height: 34, boxSizing: "border-box", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 10, padding: "0 12px", width: 280, background: "rgba(255,255,255,0.08)" }}>
          <Search size={14} color={C.onNavyMuted} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "countries" ? "Search countries…" : "Search currencies…"} aria-label="Search" style={{ ...body, border: "none", outline: "none", background: "none", fontSize: 12.5, width: "100%", color: "#fff" }} />
        </span>
        {data && tab === "countries" && <div style={{ flexBasis: "100%" }}><Seg label="Region" value={region} onChange={setRegion} options={[["all", "All regions"], ...Object.entries(REGION_LABEL)]} /></div>}
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{error}</div>}
      {notice && <div style={{ ...body, fontSize: 12.5, color: C.amberInk, background: C.amberBg, borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{notice}</div>}
      {!data && !error && <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>}

      {data && tab === "countries" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10, marginBottom: 12 }}>
            {stat(counts.open, "Open countries", false, "open")}
            {stat(counts.blocked, "Blocked (sanctions / on hold)", false, "blocked")}
            {stat(counts.priced, "Open, with a delivery price")}
            {stat(counts.noDelivery, "Open, no delivery price: products hidden", counts.noDelivery > 0, "noDelivery")}
          </div>
          <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 10 }}>
            The switch opens or blocks a country: buyers can't order to a blocked one. Buyers see prices in their country's currency when it is switched on in Currencies, otherwise in US dollars.
            {counts.noDelivery > 0 && <> To sell everywhere at once, set a general shipping price in Delivery Rules.</>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
            {shownCountries.map((c) => {
              const d = DELIVERY[c.delivery] || DELIVERY.none;
              return (
                <div key={c.isoCode} data-testid="market-country" style={{ ...card, display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", background: c.isOpen ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : "#FDF6F5", borderColor: c.isOpen ? C.navyDeep : "#F3C9C5", boxShadow: c.isOpen ? "0 4px 12px rgba(7,32,47,0.16)" : "none" }}>
                  <span style={{ ...body, width: 38, height: 28, borderRadius: 6, background: c.isOpen ? "#fff" : C.canvas, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 12, color: C.navy, flexShrink: 0 }}>{c.isoCode}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ ...body, fontSize: 13, fontWeight: 800, color: c.isOpen ? "#fff" : C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={`${c.name}${c.nameAr ? ` · ${c.nameAr}` : ""}`}>{c.name}{c.nameAr ? ` · ${c.nameAr}` : ""}</div>
                    <div style={{ ...body, fontSize: 11.5, color: c.isOpen ? C.onNavyMuted : C.muted }}>Prices in <b style={{ color: c.isOpen ? C.signal : C.ink }}>{c.shownCurrency}</b>{c.shownCurrency !== c.currencyCode && <span> ({c.currencyCode} off)</span>}</div>
                    <div style={{ marginTop: 4 }}>{c.isOpen ? pill(d[0], d[1], d[2]) : pill("Blocked", C.redInk, C.redBg)}</div>
                  </div>
                  <Switch on={c.isOpen} disabled={busy === c.isoCode} onClick={() => toggleCountry(c)} label={`${c.name}: ${c.isOpen ? "open" : "blocked"}`} />
                </div>
              );
            })}
          </div>
          {shownCountries.length === 0 && <div style={{ ...body, padding: 24, textAlign: "center", fontSize: 13, color: C.muted }}>No country matches.</div>}
        </>
      )}

      {data && tab === "currencies" && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, padding: "10px 14px", borderRadius: 12, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` }}>
            <Globe size={16} color={C.signal} />
            <span style={{ ...disp, fontSize: 16, fontWeight: 800, color: "#fff" }}>Currencies buyers can see</span>
            {pill(`${shownCurrencies.size} of ${max} on`, shownCurrencies.size >= max ? C.amberInk : C.gaugeInk, shownCurrencies.size >= max ? C.amberBg : C.gaugeBg)}
          </div>
          <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 12 }}>
            At most {max} at a time, US dollars included and always on. A buyer whose country's currency is off sees US dollars. The rates update by themselves every day.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10 }}>
            {currencies.map((c) => {
              const full = !c.isShown && shownCurrencies.size >= max;
              return (
                <div key={c.code} data-testid="market-currency" style={{ ...card, padding: 12, background: c.isShown ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : "#fff", borderColor: c.isShown ? C.navyDeep : C.line, boxShadow: c.isShown ? "0 4px 12px rgba(7,32,47,0.18)" : "none", color: c.isShown ? C.onNavyMuted : undefined }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <b style={{ ...disp, fontSize: 16, fontWeight: 900, color: c.isShown ? C.signal : C.ink }}>{c.code}</b>
                    <Switch on={c.isShown} disabled={c.code === "USD" || busy === c.code || full} onClick={() => toggleCurrency(c)} label={`${c.code}: ${c.isShown ? "shown" : "off"}`} />
                  </div>
                  <div style={{ ...body, fontSize: 11.5, color: c.isShown ? "#fff" : C.muted, marginTop: 4 }}>{c.name}</div>
                  <div style={{ ...body, fontSize: 11.5, color: c.isShown ? C.onNavyMuted : C.muted, marginTop: 2 }}>
                    {c.code === "USD" ? "Always on" : c.rate != null ? `1 USD = ${c.rate} ${c.code}` : <span style={{ color: C.amberInk, display: "inline-flex", alignItems: "center", gap: 4 }}><AlertTriangle size={11} /> No rate yet</span>}
                  </div>
                  <div style={{ ...body, fontSize: 11, color: c.isShown ? C.onNavyMuted : C.muted, marginTop: 2 }}>{c.countries} {c.countries === 1 ? "country" : "countries"}{full ? " · switch one off first" : ""}</div>
                </div>
              );
            })}
          </div>
        </>
      )}
      </div>
    </div>
  );
}
