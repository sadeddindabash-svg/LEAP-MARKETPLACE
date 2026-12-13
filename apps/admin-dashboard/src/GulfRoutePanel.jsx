import React, { useEffect, useMemo, useState } from "react";
import { C, disp, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-gulf-route (migration 196): Financial > Pricing > Saudi → Gulf. A Saudi supplier's products can also be sold to buyers in Kuwait, the UAE,
// Bahrain, Qatar and Oman (services/api: localSales/exportRoutes.js, pricing/engine.js). The "rules as a flow" page, like Local sales.

async function call(method, path, payload) {
  const res = await fetch(`${API_BASE_URL}/local-sales${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// the same sums as services/api/src/modules/localSales/exportRoutes.js (exportPrice); usdFrom / usdTo: 1 US dollar in SAR / in the buyer's money
export function gulfExample(route, country, { supplierAmount, kg, usdFrom, usdTo }) {
  const n = (x) => Number(x) || 0;
  const net = route.exportVatOff ? supplierAmount / (1 + n(route.fromVatPct) / 100) : supplierAmount;
  const commission = (net * n(route.commissionPct)) / 100;
  const free = n(country.freeFrom) > 0 && net >= n(country.freeFrom) - 1e-9;
  const shipping = free ? 0 : n(country.firstKg) + Math.max(0, Math.ceil(kg - 1 - 1e-9)) * n(country.extraKg);
  const duty = (net * n(country.dutyPct)) / 100;
  const vat = ((net + commission + shipping + duty) * n(country.vatPct)) / 100;
  const clear = n(country.clearFee);
  const sub = net + commission + shipping + duty + vat + clear;
  const payFee = (sub * n(route.payFeePct)) / 100;
  const totalFrom = sub + payFee;
  const raw = usdFrom > 0 && usdTo > 0 ? (totalFrom / usdFrom) * usdTo : null;
  const step = Number(route.roundStep);
  const totalTo = raw == null ? null : step > 0 ? Math.ceil(raw / step - 1e-9) * step : raw;
  return { net, commission, free, shipping, duty, vat, clear, payFee, totalFrom, totalTo };
}

const KEYS = ["exportVatOff", "commissionPct", "payFeePct", "roundStep", "tell"];
const CKEYS = ["enabled", "firstKg", "extraKg", "freeFrom", "daysMin", "daysMax", "vatPct", "dutyPct", "clearFee"];
const pick = (r) => JSON.stringify([KEYS.map((k) => r[k]), r.countries.map((c) => CKEYS.map((k) => c[k]))]);
const SHORT = { "United Arab Emirates": "UAE" };
const short = (c) => SHORT[c.countryName] || c.countryName;

function Chip({ on, onClick, children, disabled, danger, label }) {
  return <button type="button" disabled={disabled} onClick={onClick} aria-pressed={on} aria-label={label}
    style={{ ...body, border: `1.5px solid ${on ? (danger ? C.red : C.navy) : C.line}`, background: on ? (danger ? C.red : C.navy) : "#fff", color: on ? "#fff" : C.ink, borderRadius: 999, padding: "6px 13px", minHeight: 34, fontSize: 13, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled && !on ? 0.5 : 1 }}>{children}</button>;
}
function Num({ value, onChange, min, max, step = 1, width = 72, label, disabled }) {
  return <input type="number" aria-label={label} value={value} min={min} max={max} step={step} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
    style={{ ...body, width, height: 34, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 8px", textAlign: "right", fontSize: 14, background: "#fff", opacity: disabled ? 0.45 : 1 }} />;
}
const hint = { ...body, fontSize: 12.5, color: C.muted };
const warnBox = { ...body, flexBasis: "100%", background: C.amberBg, color: C.amberInk || "#8A5A12", borderRadius: 10, padding: "8px 12px", fontSize: 13 };
function Row({ label, children }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 10px", padding: "10px 6px", borderTop: `1px dashed ${C.line}` }}>
      {label && <span style={{ ...body, fontWeight: 700, fontSize: 13.5, minWidth: 200 }}>{label}</span>}{children}
    </div>
  );
}
function Step({ n, title, text, children }) {
  return (
    <div style={{ position: "relative", marginBottom: 16, paddingLeft: 48 }}>
      <span style={{ position: "absolute", left: 0, top: 12, width: 34, height: 34, borderRadius: "50%", background: C.navy, color: C.signal, display: "grid", placeItems: "center", ...disp, fontWeight: 900 }}>{n}</span>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px" }}>
        <div style={{ ...disp, fontSize: 16, fontWeight: 800 }}>{title}</div>
        <div style={{ ...hint, fontSize: 13.5, margin: "2px 0 8px" }}>{text}</div>
        {children}
      </div>
    </div>
  );
}
const th = { ...body, fontSize: 12, color: C.muted, fontWeight: 700, textAlign: "left", padding: "6px 8px", borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" };
const td = { padding: "6px 8px", borderBottom: `1px solid ${C.line}`, verticalAlign: "middle" };

export default function GulfRoutePanel({ onSessionExpired, fromIso = "SA" }) {
  const [route, setRoute] = useState(null);
  const [saved, setSaved] = useState(null);
  const [rates, setRates] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [exIso, setExIso] = useState(null);
  const [exP, setExP] = useState(230);
  const [exW, setExW] = useState(2);

  useEffect(() => {
    call("GET", `/export/${fromIso}`).then((d) => { setRoute(d.route); setSaved(pick(d.route)); setRates(d.rates || {}); })
      .catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onList = route ? route.countries.filter((c) => c.enabled) : [];
  const exCountry = route ? (route.countries.find((c) => c.toIso === exIso) || onList[0] || route.countries[0]) : null;
  const example = useMemo(() => {
    if (!route || !exCountry) return null;
    const nums = [route.commissionPct, route.payFeePct, exCountry.firstKg, exCountry.extraKg, exCountry.freeFrom, exCountry.vatPct, exCountry.dutyPct, exCountry.clearFee];
    if (!nums.every((x) => x !== "" && Number.isFinite(Number(x)))) return null;
    return gulfExample(route, exCountry, { supplierAmount: Number(exP) || 0, kg: Number(exW) || 0, usdFrom: rates[route.currency], usdTo: rates[exCountry.currency] });
  }, [route, exCountry, exP, exW, rates]);

  if (error && !route) return <div style={{ ...body, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{error}</div>;
  if (!route) return <div style={{ ...body, color: C.muted }}>Loading…</div>;

  const cur = route.currency;
  const set = (k, v) => { setRoute({ ...route, [k]: v }); setNote(null); };
  const setC = (iso, k, v) => { setRoute({ ...route, countries: route.countries.map((c) => (c.toIso === iso ? { ...c, [k]: v } : c)) }); setNote(null); };
  const changed = pick(route) !== saved;
  const save = async () => {
    setBusy(true); setError(null);
    try { const d = await call("PUT", `/export/${fromIso}`, route); setRoute(d.route); setSaved(pick(d.route)); setNote("Saved"); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); }
    setBusy(false);
  };
  const longest = onList.length ? Math.max(...onList.map((c) => Number(c.daysMax) || 0)) : null;
  const missingRates = onList.filter((c) => !rates[c.currency]).map((c) => c.currency);
  const plain = [
    !route.fromEnabled ? `Local sales in ${route.fromName} are OFF (the Local sales tab), so nothing here is used yet.`
      : onList.length ? `Buyers in ${onList.map(short).join(", ")} see ${route.fromName}'s suppliers' products. Other countries do not.` : `No Gulf country is on: only buyers in ${route.fromName} see its suppliers' products.`,
    `The price: the supplier's price${route.exportVatOff ? ` without ${route.fromName}'s ${route.fromVatPct}% VAT` : ""}, + ${route.commissionPct}% commission, + shipping, + customs and VAT there, + the clearing fee, + ${route.payFeePct}% card fee${Number(route.roundStep) > 0 ? `, rounded up to ${route.roundStep} in the buyer's money` : ""}.`,
    "The buyer pays nothing at the door.",
    "The supplier ships by courier with a tracking number, after LEAP approves the photos.",
    route.tell === "every" ? "You are told about every Gulf order." : route.tell === "daily" ? "You get one summary a day at 9:00." : "You are told only when something fails.",
  ];
  const money = (v, c) => `${c} ${Number(v).toFixed(2)}`;

  return (
    <div data-testid="gulf-route" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 310px", gap: 20, alignItems: "start" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ ...disp, fontSize: 19, fontWeight: 800 }}>Suppliers in {route.fromName} → Gulf buyers</div>
            <div style={hint}>The supplier ships from {route.fromName} by courier after LEAP's photo check. The buyer pays one price, with everything included.</div>
          </div>
          <span style={{ ...body, background: C.gaugeBg, color: C.gaugeInk, borderRadius: 999, padding: "4px 12px", fontWeight: 800, fontSize: 12.5 }}>● Fully automatic</span>
        </div>
        {!route.fromEnabled && <div role="status" style={{ ...warnBox, marginBottom: 12 }}>Local sales in {route.fromName} are OFF. Turn them on in the Local sales tab first: until then {route.fromName}'s suppliers are sold as today and nothing here is used.</div>}

        <Step n={1} title={`Which countries buy from suppliers in ${route.fromName}`} text="Turn each country on when its shipping, customs and exchange rate are ready. Countries that are off do not see these products.">
          <Row label={`From ${route.fromName} to`}>{route.countries.map((c) => <Chip key={c.toIso} on={c.enabled} label={short(c)} onClick={() => setC(c.toIso, "enabled", !c.enabled)}>{c.enabled ? "✓ " : ""}{short(c)}</Chip>)}</Row>
          {missingRates.length > 0 && <div style={warnBox}>No exchange rate yet for {Array.from(new Set(missingRates)).join(", ")} (Countries &amp; Currencies). Until it is set, those buyers do not see the products.</div>}
          <Row label="What the buyer sees"><span style={hint}>“Ships from {route.fromName}” and the country's delivery days, on the product and in the cart</span></Row>
        </Step>

        <Step n={2} title="The price the buyer pays" text={`Worked out in ${cur}, then shown in the buyer's money with the store's exchange rates.`}>
          <Row label="Supplier's price"><span style={hint}>typed by the supplier in {cur}, with {route.fromName}'s VAT ({route.fromVatPct}%)</span></Row>
          <Row label={`${route.fromName}'s VAT on export`}>
            <Chip on={route.exportVatOff} onClick={() => set("exportVatOff", true)}>Take it off (export at 0%)</Chip><Chip on={!route.exportVatOff} onClick={() => set("exportVatOff", false)}>Keep it in</Chip>
            <div style={warnBox}>Ask your tax adviser: goods sent out of {route.fromName} are usually zero-rated, but only with proof of export (the courier's papers). The answer decides this setting.</div>
          </Row>
          <Row label="+ LEAP commission"><Num label="Commission" value={route.commissionPct} onChange={(v) => set("commissionPct", v)} min={0} max={50} step={0.5} width={80} /> % <span style={hint}>(0 to 50) of the supplier's price</span></Row>
          <Row label="+ Gulf shipping"><span style={hint}>from step 3, by the parcel's weight and the country</span></Row>
          <Row label="+ Customs and VAT on arrival"><span style={hint}>from step 4, included so the buyer pays nothing at the door</span></Row>
          <Row label="+ Card payment fee"><Num label="Card fee" value={route.payFeePct} onChange={(v) => set("payFeePct", v)} min={0} max={10} step={0.1} width={80} /> % <span style={hint}>(0 to 10) online payment only</span></Row>
          <Row label="Round the price up">{[[0.5, "to 0.5"], [1, "to 1"], [0, "No rounding"]].map(([v, l]) => <Chip key={v} on={Number(route.roundStep) === v} onClick={() => set("roundStep", v)}>{l}</Chip>)}<span style={hint}>in the buyer's money</span></Row>
        </Step>

        <Step n={3} title="Gulf shipping" text={`The buyer pays by the parcel's weight (the bigger of the real weight and its size weight), in ${cur}.`}>
          <Row label="Who books the courier"><Chip on>The supplier, with the tracking number</Chip><Chip disabled>LEAP's courier account</Chip><span style={hint}>LEAP's own account needs a courier connection (Aramex, SMSA…): not built yet</span></Row>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 620 }}>
              <thead><tr><th style={th}>Country</th><th style={th}>First kg ({cur})</th><th style={th}>Each extra kg</th><th style={th}>Free from ({cur})</th><th style={th}>Delivery days</th></tr></thead>
              <tbody>{route.countries.map((c) => (
                <tr key={c.toIso} data-testid={`gulf-ship-${c.toIso}`}>
                  <td style={{ ...td, ...body, fontWeight: 800, fontSize: 13.5, opacity: c.enabled ? 1 : 0.55 }}>{short(c)}</td>
                  <td style={td}><Num label={`${short(c)} first kg`} value={c.firstKg} onChange={(v) => setC(c.toIso, "firstKg", v)} min={0} disabled={!c.enabled} /></td>
                  <td style={td}><Num label={`${short(c)} each extra kg`} value={c.extraKg} onChange={(v) => setC(c.toIso, "extraKg", v)} min={0} disabled={!c.enabled} /></td>
                  <td style={td}><Num label={`${short(c)} free from`} value={c.freeFrom} onChange={(v) => setC(c.toIso, "freeFrom", v)} min={0} step={10} disabled={!c.enabled} /></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}><Num label={`${short(c)} days from`} value={c.daysMin} onChange={(v) => setC(c.toIso, "daysMin", v)} min={1} max={30} width={56} disabled={!c.enabled} /> <span style={hint}>to</span> <Num label={`${short(c)} days to`} value={c.daysMax} onChange={(v) => setC(c.toIso, "daysMax", v)} min={1} max={30} width={56} disabled={!c.enabled} /></td>
                </tr>))}</tbody>
            </table>
          </div>
          <div style={{ ...hint, marginTop: 6 }}>Free from 0 = never free (the supplier's price without VAT). Days count from the photos being approved.</div>
        </Step>

        <Step n={4} title="Customs and VAT on arrival" text="Included in the price, so the parcel is never held at the door for payment.">
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 480 }}>
              <thead><tr><th style={th}>Country</th><th style={th}>VAT there</th><th style={th}>Customs duty</th><th style={th}>Clearing fee ({cur})</th></tr></thead>
              <tbody>{route.countries.map((c) => (
                <tr key={c.toIso}>
                  <td style={{ ...td, ...body, fontWeight: 800, fontSize: 13.5, opacity: c.enabled ? 1 : 0.55 }}>{short(c)}</td>
                  <td style={td}><Num label={`${short(c)} VAT`} value={c.vatPct} onChange={(v) => setC(c.toIso, "vatPct", v)} min={0} max={30} step={0.5} width={64} disabled={!c.enabled} /> <span style={hint}>%</span></td>
                  <td style={td}><Num label={`${short(c)} customs duty`} value={c.dutyPct} onChange={(v) => setC(c.toIso, "dutyPct", v)} min={0} max={30} step={0.5} width={64} disabled={!c.enabled} /> <span style={hint}>%</span></td>
                  <td style={td}><Num label={`${short(c)} clearing fee`} value={c.clearFee} onChange={(v) => setC(c.toIso, "clearFee", v)} min={0} width={64} disabled={!c.enabled} /></td>
                </tr>))}</tbody>
            </table>
          </div>
          <div style={{ ...warnBox, marginTop: 8 }}>Check with your customs broker and tax adviser before turning a country on. The Gulf countries share a customs union, so parts already cleared into {route.fromName} usually pay no duty again, but each country has its own VAT and its own paperwork.</div>
        </Step>

        <Step n={5} title="Before it ships: photo check" text={'The same route as Local sales: "Direct to buyer (photo check)". No hub in between.'}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", ...body, fontSize: 13 }}>
            {["Buyer pays online", "Supplier accepts", "6 photos sent", "Admin approves", "Supplier ships by courier", "Tracked to the buyer"].map((s, i) => <React.Fragment key={s}>{i > 0 && <span style={{ color: C.muted }}>→</span>}<span style={{ background: "#EEF2F6", borderRadius: 9, padding: "6px 10px", fontWeight: 700 }}>{s}</span></React.Fragment>)}
          </div>
          <Row label="Returns"><span style={hint}>as today: return shipping paid by LEAP when the part is wrong or faulty, by the buyer otherwise</span></Row>
        </Step>

        <Step n={6} title="What you are told" text="Photo checks waiting and failed payments always reach you straight away.">
          <Row label="Gulf orders">{[["every", "Every time"], ["daily", "Once a day (summary) at 9:00"], ["fail", "Only when something fails"]].map(([v, l]) => <Chip key={v} on={route.tell === v} onClick={() => set("tell", v)}>{l}</Chip>)}</Row>
        </Step>
      </div>

      <div style={{ position: "sticky", top: 14, display: "grid", gap: 12 }}>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
          <div style={{ ...disp, fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Price example</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>{route.countries.map((c) => <Chip key={c.toIso} on={exCountry && c.toIso === exCountry.toIso} onClick={() => setExIso(c.toIso)}>{short(c)}</Chip>)}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", ...hint, marginBottom: 8 }}>Supplier price <Num label="Example price" value={exP} onChange={setExP} min={1} width={70} /> {cur}, parcel <Num label="Example weight" value={exW} onChange={setExW} min={0.1} step={0.5} width={60} /> kg</div>
          {example ? (
            <div data-testid="gulf-example" style={{ ...body, fontSize: 13.5 }}>
              {[[route.exportVatOff ? "Supplier's price (VAT off)" : "Supplier's price", example.net], [`Commission ${route.commissionPct}%`, example.commission], [example.free ? `Shipping to ${short(exCountry)} (free)` : `Shipping to ${short(exCountry)} (${exW} kg)`, example.shipping],
                ...(Number(exCountry.dutyPct) > 0 ? [[`Customs ${exCountry.dutyPct}%`, example.duty]] : []), [`VAT in ${short(exCountry)} ${exCountry.vatPct}%`, example.vat], ["Clearing fee", example.clear], [`Card fee ${route.payFeePct}%`, example.payFee], ["Total", example.totalFrom]].map(([a, v]) => (
                <div key={a} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "4px 0", borderBottom: `1px dashed ${C.line}`, ...(a === "Total" ? { color: C.muted } : {}) }}><span>{a}</span><b style={{ whiteSpace: "nowrap" }}>{money(v, cur)}</b></div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 8, ...disp, fontSize: 17, fontWeight: 900 }}><span>Buyer pays</span><span>{example.totalTo == null ? `no ${exCountry.currency} rate` : `${exCountry.currency} ${example.totalTo.toFixed(Number(route.roundStep) > 0 ? 1 : 3)}`}</span></div>
              {!exCountry.enabled && <div style={{ ...hint, marginTop: 6 }}>{short(exCountry)} is off: buyers there do not see these products yet.</div>}
            </div>
          ) : <div style={hint}>Fill in every number to see the example.</div>}
        </div>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
          <div style={{ ...disp, fontSize: 15, fontWeight: 800, marginBottom: 8 }}>In plain words</div>
          <ol style={{ ...body, margin: 0, paddingLeft: 18, fontSize: 13.5 }}>{plain.map((p) => <li key={p} style={{ marginBottom: 5 }}>{p}</li>)}</ol>
          {longest != null && <div style={{ ...hint, marginTop: 8 }}>Longest wait for a buyer: <b>{longest}</b> days after the photos are approved.</div>}
        </div>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
          {error && <div role="alert" style={{ ...body, color: C.red, background: C.redBg, borderRadius: 8, padding: 8, fontSize: 12.5, marginBottom: 8 }}>{error}</div>}
          <button type="button" data-testid="gulf-save" disabled={!changed || busy} onClick={save}
            style={{ ...body, width: "100%", minHeight: 44, border: "none", borderRadius: 10, background: changed ? C.signal : "#EEF2F6", color: changed ? C.onSignal : C.muted, fontWeight: 900, cursor: changed ? "pointer" : "default" }}>{busy ? "Saving…" : "Save"}</button>
          <div style={{ ...hint, marginTop: 8 }}>{note || (route.updatedAt ? `Last saved ${new Date(route.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}${route.updatedByName ? ` by ${route.updatedByName}` : ""}` : "Not saved yet: every country is off as installed.")}</div>
        </div>
      </div>
    </div>
  );
}
