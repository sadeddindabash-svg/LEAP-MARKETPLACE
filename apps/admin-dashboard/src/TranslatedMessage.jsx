// patch-returns-translate: a return message the server translated into English: the text, then "Translated from Arabic · Show original".
import React, { useState } from "react";

const LANG_NAME = { zh: "Chinese", ar: "Arabic", tr: "Turkish", en: "English" };

export default function TranslatedMessage({ m }) {
  const [original, setOriginal] = useState(false);
  if (!m || !m.originalMessage || !m.translatedFrom) return <>{m ? m.message : null}</>;
  return (
    <>
      <span dir="auto" style={{ display: "block" }}>{original ? m.originalMessage : m.message}</span>
      <span style={{ display: "block", marginTop: 4, fontSize: 10.5, fontWeight: 700, opacity: 0.75 }}>
        Translated from {LANG_NAME[m.translatedFrom] || m.translatedFrom} ·{" "}
        <button type="button" onClick={() => setOriginal((v) => !v)} style={{ background: "none", border: "none", padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", fontSize: 10.5, fontWeight: 800 }}>
          {original ? "Show translation" : "Show original"}
        </button>
      </span>
    </>
  );
}
