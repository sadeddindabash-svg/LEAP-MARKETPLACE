import React from "react";

// patch-hub-checkout-fixes: the gold donut that fills while a photo is being sent (the same donut as a photo loading).
// pct: 0-100 when the size is known; without it the donut turns (and shows `label`, e.g. "2 / 3").
const NAVY = "#0B3146", GOLD = "#F9B317", TRACK = "#DDE3E9", MUTED = "#636B78";
const LEN = 2 * Math.PI * 19;

export default function UploadDonut({ pct, label, size = 44 }) {
  const known = typeof pct === "number";
  return (
    <svg data-testid="upload-donut" width={size} height={size} viewBox="0 0 44 44" role="img" aria-label={known ? `${pct}%` : label || "…"}>
      <circle cx="22" cy="22" r="19" fill="none" stroke={TRACK} strokeWidth="4" />
      {known
        ? <circle cx="22" cy="22" r="19" fill="none" stroke={GOLD} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${((LEN * pct) / 100).toFixed(1)} ${LEN.toFixed(1)}`} transform="rotate(-90 22 22)" />
        : (
          <circle cx="22" cy="22" r="19" fill="none" stroke={GOLD} strokeWidth="4" strokeLinecap="round" strokeDasharray={`28 ${LEN.toFixed(1)}`}>
            <animateTransform attributeName="transform" type="rotate" from="0 22 22" to="360 22 22" dur="0.9s" repeatCount="indefinite" />
          </circle>
        )}
      <text x="22" y="26" textAnchor="middle" fontFamily="Inter,Arial,sans-serif" fontSize={known ? 11 : 9} fontWeight="800" fill={known ? NAVY : MUTED}>{known ? `${pct}%` : label || ""}</text>
    </svg>
  );
}
