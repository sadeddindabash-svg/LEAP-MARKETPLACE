import React from "react";
import { useLang } from "../langContext";
import { ENABLED_LANGS, LANG_NAMES } from "../i18n";

// patch-login-redesign: the sign-in, sign-up and forgot-password pages share one look. The language picker sits in the page's top corner
// (full names: 中文 · English · Türkçe · العربية), the card in the middle holds only the logo, the title and the form.
export const AUTH = {
  card: { width: 420, maxWidth: "100%", background: "#FFFFFF", borderRadius: 20, padding: "34px 36px 28px", boxShadow: "0 24px 60px rgba(0,0,0,0.40)", boxSizing: "border-box", position: "relative" },
  label: { fontSize: 12.5, fontWeight: 700, color: "#4B5563", display: "block", margin: "14px 0 6px" },
  input: { width: "100%", boxSizing: "border-box", height: 46, padding: "0 14px", borderRadius: 12, border: "1px solid #DDE2E8", background: "#F8FAFC", fontSize: 14, fontFamily: "inherit", color: "#14171C", outline: "none" },
  btn: (off) => ({ width: "100%", height: 48, marginTop: 20, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, border: "none",
    background: off ? "#E4E6EA" : "#F9B317", color: off ? "#6B7280" : "#0B3146", fontWeight: 800, fontSize: 15, cursor: off ? "default" : "pointer", fontFamily: "inherit",
    boxShadow: off ? "none" : "0 6px 16px rgba(249,179,23,0.35)" }),
  link: { background: "none", border: "none", color: "#0B3146", fontWeight: 800, fontSize: 13, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", padding: 0, fontFamily: "inherit" },
  muted: { color: "#6B7280" },
  title: { fontSize: 26, fontWeight: 900, color: "#0B3146", lineHeight: 1.2 },
  hint: { fontSize: 13.5, color: "#6B7280", lineHeight: 1.5 },
  error: { background: "#FBE7E5", color: "#C0362C", fontSize: 12.5, padding: "9px 12px", borderRadius: 10, marginTop: 14 },
  ok: { background: "#E3F4EA", color: "#1E7A4F", fontSize: 12.5, padding: "9px 12px", borderRadius: 10, marginTop: 14, lineHeight: 1.5 },
};

function Globe() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#C9D6E0" strokeWidth="2" aria-hidden="true" style={{ margin: "0 6px", flexShrink: 0 }}>
      <circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
    </svg>
  );
}

export function LangPill() {
  const { lang, toggle, setLang } = useLang();
  const choose = (l) => { if (l === lang) return; if (setLang) setLang(l); else toggle(); };
  return (
    <div role="group" aria-label="Language" data-testid="auth-lang"
      style={{ display: "flex", alignItems: "center", gap: 2, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 999, padding: 4 }}>
      <Globe />
      {ENABLED_LANGS.map((l) => (
        <button key={l} type="button" onClick={() => choose(l)} aria-pressed={l === lang} lang={l} title={LANG_NAMES[l]}
          style={{ border: "none", borderRadius: 999, padding: "7px 13px", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", cursor: l === lang ? "default" : "pointer", fontFamily: "inherit",
            background: l === lang ? "#FFFFFF" : "transparent", color: l === lang ? "#0B3146" : "#C9D6E0" }}>
          {LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

/** The page: navy background, the language picker in the top corner (the right in English, the left in Arabic), the card in the middle. */
export function AuthPage({ children, style }) {
  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "84px 16px 32px", boxSizing: "border-box",
      background: "radial-gradient(circle at 18% 8%, #1F5574, #0B3146 45%, #07202F)", ...style }}>
      <div style={{ position: "absolute", top: 20, insetInlineEnd: 24, maxWidth: "calc(100% - 32px)", overflowX: "auto" }}><LangPill /></div>
      {children}
    </div>
  );
}

/** The top of the card: the logo, a small gold line (LEAP AUTO PARTS · Supplier portal), the title and one line under it. */
export function AuthHeader({ eyebrow, title, subtitle, logo = true }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", marginBottom: 22 }}>
      {logo && (
        <img src="/brand/leap-logo-animated.svg" alt="Leap Auto Parts" width={72} height={72} style={{ display: "block", marginBottom: 12 }}
          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/brand/leap-logo.png"; }} />
      )}
      {eyebrow && <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.14em", color: "#B7860B", textTransform: "uppercase" }}>LEAP AUTO PARTS · {eyebrow}</div>}
      <div style={{ ...AUTH.title, marginTop: 6 }}>{title}</div>
      {subtitle && <div style={{ ...AUTH.hint, marginTop: 4 }}>{subtitle}</div>}
    </div>
  );
}
