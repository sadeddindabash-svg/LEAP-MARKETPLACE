import React, { useEffect, useRef, useState } from "react";
import { getStoredToken, previewPricing, fetchCountriesList, SessionExpiredError } from "./auth";

// patch-preview-restyle (the mockup style, confirmed with the person): Financial > Pricing > Preview calculator. The form on the left
// (Supplier in, the supplier's price in its own money, weight, size, Buyer in), a receipt on the right: every step with what it is and its
// amount in RMB; a supplier country's own fee value is highlighted in green. It recalculates by itself as you type.
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", green: "#1E9D6B", greenBg: "#F1FBF6", red: "#C0362C", redBg: "#FBE1DE" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };
const MONEY = { CNY: "¥ RMB", SAR: "SAR", TRY: "TRY" };
const FALLBACK_BUYERS = [["SA", "Saudi Arabia"], ["JO", "Jordan"], ["AE", "United Arab Emirates"], ["KW", "Kuwait"], ["QA", "Qatar"], ["BH", "Bahrain"], ["OM", "Oman"], ["EG", "Egypt"], ["IQ", "Iraq"], ["LB", "Lebanon"], ["CN", "China"]]
  .map(([isoCode, name]) => ({ isoCode, name }));
const f2 = (n) => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** What a receipt line says under its name. */
export function stepNote(step, fromName, buyerName) {
  if (step.supplierCurrency || /^Supplier cost/.test(step.step)) return step.supplierCurrency && step.supplierCurrency !== "CNY" ? `${step.supplierCurrency} ${f2(step.supplierAmount)} in RMB at the day's rate` : "in RMB";
  const own = step.forSupplierCountry ? `${fromName} suppliers' value (others ${step.defaultValue}${step.type === "percentage" ? "%" : " ¥"}) · ` : "";
  if (step.shipping) {
    const s = step.shipping;
    const why = s.matched ? "Delivery Rules" : "no rule fits → general price";
    return `${why}: ${s.warehouseCountry || fromName} → ${buyerName}, ${f2(s.rateCnyPerKg)} ¥/kg × ${f2(s.chargeableKg)} kg${s.minimumApplied ? " (minimum applied)" : ""}`;
  }
  if (step.type === "percentage") return own + (step.onShipping ? "on the part + the shipping" : "on the part so far");
  if (step.type === "flat") return own + "flat";
  return own.replace(/ · $/, "");
}

export function PricingPreview({ supplierCountries = [], onSessionExpired }) {
  const froms = supplierCountries.length ? supplierCountries : [{ isoCode: "CN", name: "China", currency: "CNY" }];
  const [from, setFrom] = useState(froms.find((c) => c.isoCode === "CN")?.name || froms[0].name);
  const [price, setPrice] = useState("100");
  const [kg, setKg] = useState("2");
  const [size, setSize] = useState({ l: "40", w: "30", h: "20" });
  const [buyers, setBuyers] = useState(FALLBACK_BUYERS);
  const [to, setTo] = useState("SA");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const fromC = froms.find((c) => c.name === from) || froms[0];
  const currency = fromC.currency || "CNY";
  const buyerName = (buyers.find((b) => b.isoCode === to) || {}).name || to;

  useEffect(() => {
    fetchCountriesList(getStoredToken()).then((l) => { if (Array.isArray(l) && l.length) setBuyers(l.map((c) => ({ isoCode: c.isoCode, name: c.name }))); }).catch(() => { /* no Delivery Rules access: the short list */ });
  }, []);

  useEffect(() => {
    const n = (v) => Number(v);
    if (!(n(price) > 0) || !(n(kg) > 0)) { setResult(null); setError("Enter the supplier's price and the real weight."); return undefined; }
    const my = ++seq.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await previewPricing(getStoredToken(), {
          supplierCostCny: n(price), supplierCurrency: currency, weightKg: n(kg),
          lengthCm: n(size.l) || undefined, widthCm: n(size.w) || undefined, heightCm: n(size.h) || undefined,
          destinationIsoCode: to, warehouseCountry: from,
        });
        if (my === seq.current) { setResult(r); setError(null); }
      } catch (err) {
        if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired();
        if (my === seq.current) { setResult(null); setError(err.message); }
      } finally { if (my === seq.current) setBusy(false); }
    }, 350);
    return () => clearTimeout(timer);
  }, [price, kg, size.l, size.w, size.h, to, from, currency]); // eslint-disable-line react-hooks/exhaustive-deps

  const lbl = { display: "block", fontSize: 11, fontWeight: 800, color: K.muted, textTransform: "uppercase", letterSpacing: ".05em", margin: "0 0 5px" };
  const inp = { ...font, width: "100%", minHeight: 42, border: `1px solid ${K.line}`, borderRadius: 10, padding: "0 12px", fontSize: 14, background: "#fff", boxSizing: "border-box" };
  const field = (label, el) => <div style={{ marginBottom: 14 }}><label style={lbl}>{label}{el}</label></div>;
  const steps = result ? result.breakdown : [];
  const total = result ? result.landedCostCny : 0;

  return (
    <div data-testid="pricing-preview" style={{ ...font, display: "grid", gridTemplateColumns: "minmax(240px, 330px) minmax(0, 1fr)", gap: 24, padding: 20, alignItems: "start" }}>
      <div>
        {field("Supplier in", <select aria-label="Supplier in" value={from} onChange={(e) => setFrom(e.target.value)} style={{ ...inp, marginTop: 5 }}>
          {froms.map((c) => <option key={c.isoCode} value={c.name}>{c.name} ({MONEY[c.currency] || c.currency || "¥ RMB"})</option>)}
        </select>)}
        {field(`Supplier's price (${MONEY[currency] || currency})`, <input aria-label="Supplier's price" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} style={{ ...inp, marginTop: 5 }} />)}
        {field("Real weight (kg)", <input aria-label="Real weight" type="number" min="0" step="0.1" value={kg} onChange={(e) => setKg(e.target.value)} style={{ ...inp, marginTop: 5 }} />)}
        <div style={{ marginBottom: 14 }}>
          <span style={lbl}>Size L × W × H (cm)</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {["l", "w", "h"].map((k) => <input key={k} aria-label={{ l: "Length", w: "Width", h: "Height" }[k]} type="number" min="0" step="0.1" value={size[k]} onChange={(e) => setSize((s) => ({ ...s, [k]: e.target.value }))} style={inp} />)}
          </div>
        </div>
        {field("Buyer in", <select aria-label="Buyer in" value={to} onChange={(e) => setTo(e.target.value)} style={{ ...inp, marginTop: 5 }}>
          {buyers.map((b) => <option key={b.isoCode} value={b.isoCode}>{b.name}</option>)}
        </select>)}
        <div style={{ fontSize: 12, color: K.muted, lineHeight: 1.5 }}>Uses your live fees, exchange rates and Delivery Rules. It recalculates as you type.</div>
      </div>

      <div aria-live="polite" style={{ opacity: busy ? 0.6 : 1, transition: "opacity .15s" }}>
        {error && <div role="alert" style={{ fontSize: 13, color: K.red, background: K.redBg, borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>{error}</div>}
        {result && (
          <table data-testid="pricing-receipt" style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {steps.map((s, i) => (
                <tr key={i} data-testid="receipt-line" style={{ background: s.forSupplierCountry ? K.greenBg : "transparent" }}>
                  <td style={{ padding: "10px 8px", borderBottom: `1px dashed ${K.line}`, verticalAlign: "top" }}>
                    <b style={{ fontSize: 14.5, color: K.ink }}>{i === 0 ? "Supplier's price" : `${s.step}${s.type === "percentage" && s.value != null ? ` ${s.value}%` : ""}`}</b>
                    <div style={{ fontSize: 12.5, color: K.muted, marginTop: 2 }}>{stepNote(s, from, buyerName)}</div>
                  </td>
                  <td style={{ padding: "10px 8px", borderBottom: `1px dashed ${K.line}`, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", verticalAlign: "top" }}>¥ {f2(s.amountCny)}</td>
                </tr>
              ))}
              <tr>
                <td style={{ padding: "12px 8px", borderTop: `2px solid ${K.line}`, fontSize: 17, fontWeight: 800 }}>Total in RMB</td>
                <td style={{ padding: "12px 8px", borderTop: `2px solid ${K.line}`, textAlign: "right", fontSize: 17, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>¥ {f2(total)}</td>
              </tr>
              <tr>
                <td style={{ padding: "8px", borderBottom: `1px dashed ${K.line}`, fontSize: 14 }}>× exchange rate (1 ¥ = {result.fxRate} USD)<div style={{ fontSize: 12, color: K.muted }}>{result.fxSource}</div></td>
                <td style={{ padding: "8px", borderBottom: `1px dashed ${K.line}`, textAlign: "right", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>$ {f2(result.buyerPriceUsd)}</td>
              </tr>
              <tr>
                <td style={{ padding: "12px 8px", fontSize: 22, fontWeight: 800, color: K.navy }}>Buyer pays<div style={{ fontSize: 12, fontWeight: 500, color: K.muted }}>before discounts; the website shows it in the buyer's money</div></td>
                <td data-testid="buyer-pays" style={{ padding: "12px 8px", textAlign: "right", fontSize: 22, fontWeight: 800, color: K.navy, verticalAlign: "top", fontVariantNumeric: "tabular-nums" }}>$ {f2(result.buyerPriceUsd)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
