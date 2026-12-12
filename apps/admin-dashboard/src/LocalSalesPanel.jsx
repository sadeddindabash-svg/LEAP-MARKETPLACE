import React, { useEffect, useMemo, useState } from "react";
import { C, disp, body } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-local-sales (migration 195): Financial > Pricing > Local sales. When the supplier and the buyer are in the same country, the price is
// worked out in that country's money with these numbers instead of the China fees (services/api: localSales/, pricing/engine.js).
// The "rules as a flow" page: numbered steps on the left, the live example and "In plain words" on the right, Save when something changed.

async function call(method, path, payload) {
  const res = await fetch(`${API_BASE_URL}/local-sales${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// the same sums as services/api/src/modules/localSales/price.js
export function localExample(rule, supplierAmount, kg) {
  const s = supplierAmount;
  const commission = (s * rule.commissionPct) / 100;
  const free = rule.freeFrom > 0 && s >= rule.freeFrom - 1e-9;
  let delivery = 0;
  if (!free) {
    const hit = rule.bands.find((b) => kg <= b.maxKg + 1e-9);
    const last = rule.bands[rule.bands.length - 1];
    delivery = hit ? hit.price : last.price + Math.ceil(kg - last.maxKg - 1e-9) * rule.perKg;
  }
  const payFee = ((s + commission + delivery) * rule.payFeePct) / 100;
  const vat = rule.vatOnLeap ? ((commission + delivery + payFee) * rule.vatPct) / 100 : 0;
  const raw = s + commission + delivery + payFee + vat;
  const total = rule.roundStep > 0 ? Math.ceil(raw / rule.roundStep - 1e-9) * rule.roundStep : raw;
  return { s, commission, delivery, free, payFee, vat, raw, total };
}

const money = (n, cur) => `${cur} ${Number(n).toFixed(2)}`;
const KEYS = ["enabled", "vatPct", "commissionPct", "payFeePct", "vatOnLeap", "roundStep", "bands", "perKg", "freeFrom", "daysMin", "daysMax", "tell"];
const pick = (r) => JSON.stringify(KEYS.map((k) => r[k]));

function Chip({ on, onClick, children, disabled, danger }) {
  return <button type="button" disabled={disabled} onClick={onClick} aria-pressed={on}
    style={{ ...body, border: `1.5px solid ${on ? (danger ? C.red : C.navy) : C.line}`, background: on ? (danger ? C.red : C.navy) : "#fff", color: on ? "#fff" : C.ink, borderRadius: 999, padding: "6px 13px", minHeight: 34, fontSize: 13, fontWeight: 700, cursor: disabled ? "default" : "pointer", opacity: disabled && !on ? 0.5 : 1 }}>{children}</button>;
}
function Num({ value, onChange, min, max, step = 0.5, width = 84, label }) {
  return <input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
    style={{ ...body, width, height: 36, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 9px", textAlign: "right", fontSize: 14, background: "#fff" }} />;
}
const hint = { ...body, fontSize: 12.5, color: C.muted };
function Row({ label, isNew, children }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 10px", padding: "10px 6px", borderTop: `1px dashed ${C.line}`, ...(isNew ? { outline: `2px dashed ${C.gauge}`, outlineOffset: 2, borderRadius: 8, margin: "4px 0" } : {}) }}>
      <span style={{ ...body, fontWeight: 700, fontSize: 13.5, minWidth: 190 }}>{label}</span>{children}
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

export default function LocalSalesPanel({ onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [saved, setSaved] = useState({});
  const [iso, setIso] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [exP, setExP] = useState(null);
  const [exW, setExW] = useState(1.2);

  useEffect(() => {
    call("GET", "").then((d) => {
      const map = {}; for (const r of d.countries) map[r.isoCode] = r;
      setRules(map); setSaved(Object.fromEntries(d.countries.map((r) => [r.isoCode, pick(r)]))); setIso(d.countries.find((r) => r.isoCode === "SA") ? "SA" : d.countries[0]?.isoCode || null);
    }).catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const r = rules && iso ? rules[iso] : null;
  const example = useMemo(() => {
    if (!r) return null;
    const p = exP == null ? (r.currency === "SAR" ? 200 : 20) : Number(exP) || 0;
    const ok = r.bands.length > 0 && [r.commissionPct, r.payFeePct, r.vatPct, r.perKg, r.freeFrom].every((x) => x !== "" && Number.isFinite(Number(x)));
    return ok ? { p, ...localExample({ ...r, commissionPct: Number(r.commissionPct), payFeePct: Number(r.payFeePct), vatPct: Number(r.vatPct), perKg: Number(r.perKg), freeFrom: Number(r.freeFrom), bands: r.bands.map((b) => ({ maxKg: Number(b.maxKg), price: Number(b.price) })) }, p, Number(exW) || 0) } : null;
  }, [r, exP, exW]);

  if (error && !rules) return <div style={{ ...body, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{error}</div>;
  if (!r) return <div style={{ ...body, color: C.muted }}>Loading…</div>;

  const set = (k, v) => { setRules({ ...rules, [iso]: { ...r, [k]: v } }); setNote(null); };
  const setBand = (i, k, v) => set("bands", r.bands.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
  const changed = pick(r) !== saved[iso];
  const cur = r.currency;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const d = await call("PUT", `/${iso}`, r);
      setRules({ ...rules, [iso]: d.country }); setSaved({ ...saved, [iso]: pick(d.country) }); setNote("Saved");
    } catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setError(e.message); }
    setBusy(false);
  };
  const plain = [
    `A sale is local when the supplier and the buyer are both in ${r.countryName}. ${r.enabled ? `Its products are shown only to buyers in ${r.countryName}.` : "Local sales are OFF: these suppliers are sold as today."}`,
    `The buyer pays the supplier's price (with ${r.vatPct}% VAT), plus ${r.commissionPct}% LEAP commission, plus local delivery by weight, plus ${r.payFeePct}% card fee${r.vatOnLeap ? `, plus ${r.vatPct}% VAT on LEAP's part` : ""}${r.roundStep > 0 ? `, rounded up to ${r.roundStep} ${cur}` : ""}.`,
    Number(r.freeFrom) > 0 ? `Delivery is free when the supplier's price is ${r.freeFrom} ${cur} or more.` : "Delivery is never free.",
    "Online payment only. The supplier is paid after accepting, then sends 6 photos; when LEAP approves them, the supplier ships straight to the buyer.",
    `Buyers see "Local · ${r.daysMin}–${r.daysMax} days".`,
  ];

  return (
    <div data-testid="local-sales" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 20, alignItems: "start" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ ...disp, fontSize: 19, fontWeight: 800 }}>How a local sale is priced</div>
            <div style={hint}>Supplier and buyer in the same country: priced in that country's money, without the China fees.</div>
          </div>
          <span style={{ ...body, background: C.gaugeBg, color: C.gaugeInk, borderRadius: 999, padding: "4px 12px", fontWeight: 800, fontSize: 12.5 }}>● Fully automatic</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 14 }}>
          <span style={{ ...hint, fontWeight: 700 }}>Country:</span>
          {Object.values(rules).map((x) => <Chip key={x.isoCode} on={x.isoCode === iso} onClick={() => setIso(x.isoCode)}>{x.countryName}{x.enabled ? " · on" : ""}{pick(x) !== saved[x.isoCode] ? " •" : ""}</Chip>)}
        </div>

        <Step n={1} title="Which sales are local" text="The supplier's country is the buyer's delivery country.">
          <Row label={`Local sales in ${r.countryName}`}><Chip on={r.enabled} onClick={() => set("enabled", true)}>On</Chip><Chip on={!r.enabled} onClick={() => set("enabled", false)} danger>Off</Chip>
            <span style={hint}>{r.enabled ? `${r.countryName}'s suppliers are shown only to buyers in ${r.countryName}` : "Off: these suppliers are sold as today (China pricing, every country)"}</span></Row>
        </Step>

        <Step n={2} title="The price the buyer pays" text={`Worked out in ${cur}, added in this order. No currency change, no China fees.`}>
          <Row label="Supplier's price"><span style={hint}>typed by the supplier, <b>with VAT</b></span><Num label="VAT" value={r.vatPct} onChange={(v) => set("vatPct", v)} min={0} max={30} step={0.5} width={70} /> <span style={hint}>% VAT in {r.countryName} (0 to 30)</span></Row>
          <Row label="+ LEAP commission" isNew><Num label="Commission" value={r.commissionPct} onChange={(v) => set("commissionPct", v)} min={0} max={50} /> % <span style={hint}>(0 to 50) of the supplier's price</span></Row>
          <Row label="+ Card payment fee" isNew><Num label="Card fee" value={r.payFeePct} onChange={(v) => set("payFeePct", v)} min={0} max={10} step={0.1} /> % <span style={hint}>(0 to 10) online payment only, no cash on delivery</span></Row>
          <Row label="+ Local delivery" isNew><span style={hint}>from step 3, by the parcel's weight</span></Row>
          <Row label="VAT on LEAP's part" isNew>
            <Chip on={r.vatOnLeap} onClick={() => set("vatOnLeap", true)}>Add {r.vatPct}% on commission, delivery and card fee</Chip><Chip on={!r.vatOnLeap} onClick={() => set("vatOnLeap", false)}>Already in the numbers</Chip>
            <div style={{ ...body, flexBasis: "100%", background: C.amberBg, color: C.amberInk || "#8A5A12", borderRadius: 10, padding: "8px 12px", fontSize: 13 }}>Ask your tax adviser before launch: in Saudi Arabia a marketplace may have to charge the VAT on sales it brings. The answer decides this setting.</div>
          </Row>
          <Row label="Round the price" isNew>{[[0.5, "to 0.5"], [1, "to 1"], [0, "No rounding"]].map(([v, l]) => <Chip key={v} on={Number(r.roundStep) === v} onClick={() => set("roundStep", v)}>{l}</Chip>)}<span style={hint}>always up</span></Row>
        </Step>

        <Step n={3} title="Local delivery" text="The supplier ships straight to the buyer. The buyer pays by the parcel's weight (the bigger of the real weight and its size weight).">
          <Row label="Weight bands" isNew>
            <div style={{ flexBasis: "100%", display: "grid", gap: 6, maxWidth: 520 }}>
              {r.bands.map((b, i) => (
                <div key={i} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                  <span style={{ ...hint, width: 70 }}>{i === 0 ? "up to" : `${r.bands[i - 1].maxKg} to`}</span>
                  <Num label={`Band ${i + 1} weight`} value={b.maxKg} onChange={(v) => setBand(i, "maxKg", v)} min={0.1} width={70} /> <span style={hint}>kg</span>
                  <Num label={`Band ${i + 1} price`} value={b.price} onChange={(v) => setBand(i, "price", v)} min={0} /> <span style={hint}>{cur}</span>
                  {r.bands.length > 1 && <button type="button" onClick={() => set("bands", r.bands.filter((_, j) => j !== i))} style={{ ...body, border: "none", background: "none", color: C.red, cursor: "pointer", fontWeight: 700 }}>Remove</button>}
                </div>
              ))}
              {r.bands.length < 8 && <button type="button" onClick={() => { const l = r.bands[r.bands.length - 1]; set("bands", [...r.bands, { maxKg: Number(l.maxKg) + 10, price: Number(l.price) }]); }} style={{ ...body, justifySelf: "start", border: `1.5px dashed ${C.line}`, background: "#fff", borderRadius: 9, padding: "6px 12px", cursor: "pointer", fontWeight: 700 }}>＋ Add a band</button>}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}><span style={hint}>Over the last band: the last price plus</span><Num label="Each extra kg" value={r.perKg} onChange={(v) => set("perKg", v)} min={0} /> <span style={hint}>{cur} for each extra kg</span></div>
            </div>
          </Row>
          <Row label="Free delivery from" isNew><Num label="Free from" value={r.freeFrom} onChange={(v) => set("freeFrom", v)} min={0} step={10} /> <span style={hint}>{cur} of the supplier's price · 0 = never free</span></Row>
          <Row label="Delivery time shown" isNew><Num label="Days from" value={r.daysMin} onChange={(v) => set("daysMin", v)} min={0} max={30} step={1} width={60} /> to <Num label="Days to" value={r.daysMax} onChange={(v) => set("daysMax", v)} min={1} max={30} step={1} width={60} /> <span style={hint}>days (0 to 30) after the photos are approved</span></Row>
        </Step>

        <Step n={4} title="Before it ships: photo check" text={'Every local order goes by "Direct to buyer (photo check)", the route LEAP already has. No hub in between.'}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", ...body, fontSize: 13 }}>
            {["Buyer pays online", "Supplier accepts", "Supplier is paid", "6 photos sent", "Admin approves", "Supplier ships to the buyer"].map((s, i) => <React.Fragment key={s}>{i > 0 && <span style={{ color: C.muted }}>→</span>}<span style={{ background: "#EEF2F6", borderRadius: 9, padding: "6px 10px", fontWeight: 700 }}>{s}</span></React.Fragment>)}
          </div>
          <Row label="Route"><Chip on disabled>Direct to buyer, photo check by LEAP</Chip><span style={hint}>set by itself for these suppliers' new order parts</span></Row>
          <Row label="Answer time, payout"><span style={hint}>as for China: Orders › Rules, and the supplier is paid after accepting, before delivery</span></Row>
        </Step>

        <Step n={5} title="What you are told" text="Photo checks waiting and failed payments always reach you straight away.">
          <Row label="New local orders">{[["every", "Every time"], ["daily", "Once a day (summary) at 9:00"], ["fail", "Only when something fails"]].map(([v, l]) => <Chip key={v} on={r.tell === v} onClick={() => set("tell", v)}>{l}</Chip>)}</Row>
        </Step>
      </div>

      <div style={{ position: "sticky", top: 14, display: "grid", gap: 12 }}>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
          <div style={{ ...disp, fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Example</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", ...hint, marginBottom: 8 }}>Supplier price <Num label="Example price" value={exP == null ? (cur === "SAR" ? 200 : 20) : exP} onChange={setExP} min={1} step={1} width={76} /> {cur}, weight <Num label="Example weight" value={exW} onChange={setExW} min={0.1} step={0.1} width={60} /> kg</div>
          {example ? (
            <div data-testid="local-example" style={{ ...body, fontSize: 13.5 }}>
              {[["Supplier price (with VAT)", example.s], [`LEAP commission ${r.commissionPct}%`, example.commission], [example.free ? "Local delivery (free)" : `Local delivery (${exW} kg)`, example.delivery], [`Card payment fee ${r.payFeePct}%`, example.payFee], ...(r.vatOnLeap ? [[`VAT ${r.vatPct}% on LEAP's part`, example.vat]] : []), ...(example.total - example.raw > 1e-9 ? [["Rounded up", example.total - example.raw]] : [])].map(([a, v]) => (
                <div key={a} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "4px 0", borderBottom: `1px dashed ${C.line}` }}><span>{a}</span><b style={{ whiteSpace: "nowrap" }}>{money(v, cur)}</b></div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 8, ...disp, fontSize: 17, fontWeight: 900 }}><span>Buyer pays</span><span>{money(example.total, cur)}</span></div>
              <div style={{ ...hint, marginTop: 6 }}>Supplier is paid {money(example.s, cur)}. LEAP keeps {money(example.commission, cur)} before costs.</div>
            </div>
          ) : <div style={hint}>Fill in every number to see the example.</div>}
        </div>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
          <div style={{ ...disp, fontSize: 15, fontWeight: 800, marginBottom: 8 }}>In plain words</div>
          <ol style={{ ...body, margin: 0, paddingLeft: 18, fontSize: 13.5 }}>{plain.map((p) => <li key={p} style={{ marginBottom: 5 }}>{p}</li>)}</ol>
        </div>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 }}>
          {error && <div role="alert" style={{ ...body, color: C.red, background: C.redBg, borderRadius: 8, padding: 8, fontSize: 12.5, marginBottom: 8 }}>{error}</div>}
          <button type="button" data-testid="local-save" disabled={!changed || busy} onClick={save}
            style={{ ...body, width: "100%", minHeight: 44, border: "none", borderRadius: 10, background: changed ? C.signal : "#EEF2F6", color: changed ? C.onSignal : C.muted, fontWeight: 900, cursor: changed ? "pointer" : "default" }}>{busy ? "Saving…" : `Save ${r.countryName}`}</button>
          <div style={{ ...hint, marginTop: 8 }}>{note || (r.updatedAt ? `Last saved ${new Date(r.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}${r.updatedByName ? ` by ${r.updatedByName}` : ""}` : "Not saved yet")}</div>
        </div>
      </div>
    </div>
  );
}
