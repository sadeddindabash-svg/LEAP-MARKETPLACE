import React, { useState } from "react";
import { API_BASE_URL } from "./auth";

/**
 * patch-flags-simple: who did it, as a person: their photo (or initials on navy), name and email. Used for hub staff on the order page,
 * in Flagged, in the Hub lane of return conversations and in the Hub staff list.
 */
export default function StaffChip({ person, size = 28, dark = false, showEmail = true, style }) {
  const [broken, setBroken] = useState(false);
  if (!person || !(person.name || person.email)) return null;
  const label = person.name || person.email;
  const initials = String(label).replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
  const src = person.avatarUrl && !broken ? (/^(https?:|data:|blob:)/.test(person.avatarUrl) ? person.avatarUrl : `${API_BASE_URL}${person.avatarUrl}`) : null;
  const ring = dark ? "0 0 0 2px rgba(255,255,255,0.25)" : "0 0 0 2px #fff, 0 0 0 3px #E4E6EA";
  return (
    <span data-testid="staff-chip" style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0, ...style }}>
      {src ? (
        <img src={src} alt="" onError={() => setBroken(true)} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0, boxShadow: ring }} />
      ) : (
        <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #1F5574, #0B3146)", color: "#fff", fontSize: Math.round(size * 0.38), fontWeight: 800, boxShadow: ring }}>{initials}</span>
      )}
      <span style={{ minWidth: 0, lineHeight: 1.25 }}>
        <span style={{ display: "block", fontSize: 12.5, fontWeight: 800, color: dark ? "#fff" : "#14171C", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        {showEmail && person.name && person.email && <span style={{ display: "block", fontSize: 11.5, color: dark ? "#9FB4C3" : "#636B78", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{person.email}</span>}
      </span>
    </span>
  );
}
