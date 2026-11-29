// patch-order-flags: a country flag in the admin portal, drawn from the flag pictures kept in public/flags (one SVG per country code, from the
// open-source "flag-icons" set, MIT licence). No emoji: Windows shows emoji flags as two letters. A missing picture shows the 2-letter code.
import React, { useState } from "react";
import { C, body } from "./theme";
import { isoForCountry } from "./countryIso";      // patch-supplier-flags

const BASE = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL) || "/";

export default function Flag({ code, title }) {
  const [broken, setBroken] = useState(false);
  const c = String(code || "").trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(c)) return null;
  if (broken) {
    return <span title={title} style={{ ...body, display: "inline-block", minWidth: 21, fontSize: 10, fontWeight: 800, lineHeight: "14px", textAlign: "center", color: C.muted, background: "#EEF0F3", borderRadius: 3, flexShrink: 0 }}>{c.toUpperCase()}</span>;
  }
  return (
    <img src={`${BASE}flags/${c}.svg`} alt="" title={title} width={21} height={14} onError={() => setBroken(true)} data-flag={c.toUpperCase()}
      style={{ width: 21, height: 14, objectFit: "cover", borderRadius: 2, boxShadow: "0 0 0 1px #d7e0e6", flexShrink: 0, display: "inline-block", verticalAlign: "middle" }} />
  );
}

/** The flag for a country written as a name ("China", "الصين", "KSA") or a code (patch-supplier-flags). Nothing for an unknown country. */
export function CountryFlag({ country }) {
  const code = isoForCountry(country);
  return code ? <Flag code={code} title={country} /> : null;
}

/** The flag of the country an order is delivered to, then the buyer's name. */
export function BuyerWithFlag({ delivery, children }) {
  const where = delivery ? [delivery.city, delivery.country].filter(Boolean).join(", ") : "";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
      {delivery && delivery.isoCode && <Flag code={delivery.isoCode} title={`Delivers to ${where}`} />}
      <span>{children}</span>
    </span>
  );
}

/** Each supplier's flag, the first supplier's name and "+N" for the others (hover: every supplier and its country). */
export function SupplierFlags({ list }) {
  const all = Array.isArray(list) ? list : [];
  if (all.length === 0) return <span style={{ color: C.muted }}>—</span>;
  const tip = all.map((s) => (s.country ? `${s.name} (${s.country})` : s.name)).join("\n");
  return (
    <span title={tip} style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
      {all.map((s, i) => (s.isoCode ? <Flag key={i} code={s.isoCode} title={s.country || ""} /> : null))}
      <span style={{ marginLeft: 2 }}>{all[0].name}</span>
      {all.length > 1 && <span style={{ ...body, fontSize: 11, fontWeight: 700, color: C.muted }}>+{all.length - 1}</span>}
    </span>
  );
}

/** The side panel: where the order goes and who supplies it, each with its flag. */
export function OrderPlaces({ order }) {
  const lbl = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted };
  const row = { ...body, display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.ink, marginTop: 6 };
  const d = order.delivery;
  const sups = Array.isArray(order.supplierFlags) ? order.supplierFlags : [];
  if (!d && sups.length === 0) return null;
  return (
    <div data-testid="order-places">
      {d && <><div style={lbl}>Delivers to</div><div style={row}><Flag code={d.isoCode} title={d.country || ""} /><span>{[d.city, d.country].filter(Boolean).join(", ") || "—"}</span></div></>}
      {sups.length > 0 && <><div style={{ ...lbl, marginTop: d ? 12 : 0 }}>{sups.length > 1 ? "Suppliers" : "Supplier"}</div>
        {sups.map((s, i) => <div key={i} style={row}><Flag code={s.isoCode} title={s.country || ""} /><span>{s.name}{s.country ? ` · ${s.country}` : ""}</span></div>)}</>}
    </div>
  );
}
