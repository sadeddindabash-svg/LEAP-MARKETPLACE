import React from "react";
import { useLang } from "../langContext";
import { ENABLED_LANGS, LANG_SHORT, LANG_NAMES } from "../i18n";

// patch-lang-currency-fixes: the login and sign-up pages show every language at once (中文 EN TR ع), so a new
// supplier picks theirs with one click instead of stepping through the others.
export default function LangChips({ style }) {
  const { lang, toggle, setLang } = useLang();
  const choose = (l) => { if (l === lang) return; if (setLang) setLang(l); else toggle(); };
  return (
    <div role="group" aria-label="Language" style={{ display: "inline-flex", gap: 2, padding: 2, border: "1px solid #E4E6EA", borderRadius: 8, background: "#fff", ...style }}>
      {ENABLED_LANGS.map((l) => (
        <button key={l} type="button" onClick={() => choose(l)} title={LANG_NAMES[l]} aria-pressed={l === lang}
          style={{ border: "none", borderRadius: 6, padding: "3px 8px", fontSize: 11, fontWeight: 800, cursor: l === lang ? "default" : "pointer", background: l === lang ? "#0B2545" : "transparent", color: l === lang ? "#fff" : "#6B7280", fontFamily: "inherit" }}>
          {LANG_SHORT[l]}
        </button>
      ))}
    </div>
  );
}
