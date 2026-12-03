// patch-two-country-orders: the supplier's flag and country beside its name, so the route (a hub, or straight to the buyer) is clear at a glance.
// Small drawn flags (Windows shows emoji flags as two letters); other countries get their two-letter code in a grey box.
import React from "react";

const CODES = {
  china: "CN", "saudi arabia": "SA", ksa: "SA", turkey: "TR", "türkiye": "TR", turkiye: "TR", jordan: "JO", "united arab emirates": "AE", uae: "AE",
  egypt: "EG", japan: "JP", "south korea": "KR", korea: "KR", germany: "DE", "united states": "US", usa: "US", "united kingdom": "GB", uk: "GB",
  india: "IN", taiwan: "TW", "hong kong": "HK", kuwait: "KW", qatar: "QA", bahrain: "BH", oman: "OM", iraq: "IQ", lebanon: "LB", morocco: "MA",
  italy: "IT", france: "FR", spain: "ES", thailand: "TH", malaysia: "MY", vietnam: "VN", indonesia: "ID", pakistan: "PK",
};
export function countryCode(name) {
  const s = String(name || "").trim();
  if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase();
  return CODES[s.toLowerCase()] || null;
}

const W = 21, H = 14;
const DRAWN = {
  CN: <><rect width={W} height={H} fill="#DE2910" /><polygon points="4,2.2 4.8,4.4 7.1,4.4 5.2,5.8 5.9,8 4,6.6 2.1,8 2.8,5.8 0.9,4.4 3.2,4.4" fill="#FFDE00" /><circle cx="8.6" cy="2.4" r="0.6" fill="#FFDE00" /><circle cx="9.6" cy="4.2" r="0.6" fill="#FFDE00" /><circle cx="9.6" cy="6.4" r="0.6" fill="#FFDE00" /><circle cx="8.6" cy="8.1" r="0.6" fill="#FFDE00" /></>,
  SA: <><rect width={W} height={H} fill="#006C35" /><rect x="5" y="4.2" width="11" height="1.6" rx="0.8" fill="#fff" opacity="0.9" /><rect x="6.5" y="6.6" width="8" height="0.9" rx="0.45" fill="#fff" opacity="0.9" /><rect x="5.5" y="9.4" width="10" height="0.8" fill="#fff" /></>,
  TR: <><rect width={W} height={H} fill="#E30A17" /><circle cx="8" cy="7" r="3.6" fill="#fff" /><circle cx="9" cy="7" r="2.9" fill="#E30A17" /><polygon points="12.4,7 11.1,7.5 11.9,6.4 11.9,7.6 11.1,6.5" fill="#fff" /></>,
  JO: <><rect width={W} height={H / 3} fill="#000" /><rect y={H / 3} width={W} height={H / 3} fill="#fff" /><rect y={(2 * H) / 3} width={W} height={H / 3} fill="#007A3D" /><polygon points={`0,0 10,${H / 2} 0,${H}`} fill="#CE1126" /></>,
  AE: <><rect width={W} height={H / 3} fill="#00732F" /><rect y={H / 3} width={W} height={H / 3} fill="#fff" /><rect y={(2 * H) / 3} width={W} height={H / 3} fill="#000" /><rect width="5.5" height={H} fill="#FF0000" /></>,
  EG: <><rect width={W} height={H / 3} fill="#CE1126" /><rect y={H / 3} width={W} height={H / 3} fill="#fff" /><rect y={(2 * H) / 3} width={W} height={H / 3} fill="#000" /><circle cx={W / 2} cy={H / 2} r="1.4" fill="#C09300" /></>,
  JP: <><rect width={W} height={H} fill="#fff" /><circle cx={W / 2} cy={H / 2} r="4" fill="#BC002D" /></>,
  DE: <><rect width={W} height={H / 3} fill="#000" /><rect y={H / 3} width={W} height={H / 3} fill="#DD0000" /><rect y={(2 * H) / 3} width={W} height={H / 3} fill="#FFCE00" /></>,
};

export function CountryFlag({ country, title }) {
  const code = countryCode(country);
  const art = code && DRAWN[code];
  if (art) {
    return (
      <svg role="img" aria-label={title || country} width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ borderRadius: 2.5, boxShadow: "0 0 0 1px rgba(0,0,0,0.12)", flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}>
        <title>{title || country}</title>{art}
      </svg>
    );
  }
  return (
    <span title={title || country || "Country not set"} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: W, height: H, padding: "0 3px", borderRadius: 2.5, background: "#E4E6EA", color: "#475467", fontSize: 9, fontWeight: 800, fontFamily: "ui-monospace, monospace", flexShrink: 0 }}>
      {code || "?"}
    </span>
  );
}

/** Flag + the country as a small pill, beside a supplier's name. */
export function SupplierCountryTag({ country }) {
  return (
    <span data-testid="supplier-country" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <CountryFlag country={country} />
      <span style={{ fontSize: 11.5, fontWeight: 700, color: "#636B78", border: "1px solid #E4E6EA", borderRadius: 999, padding: "1px 8px", whiteSpace: "nowrap" }}>{country || "Country not set"}</span>
    </span>
  );
}
