import React, { useState } from "react";
import { API_BASE_URL } from "./auth";
import { useLang } from "./langContext";

import { tx, tt, withLangs, localeOf, nextLangLabel } from "./i18n";
// patch-supplier-forgot-password: the page the emailed link opens (supplier.leapautoparts.com/?reset=...): the new password (12+ characters), then
// back to sign in. Every other sign-in of the account ends; two-step sign-in stays on.
const COPY = withLangs({
  zh: {
    title: "设置新密码", pw: "新密码（至少 12 个字符）", pw2: "再次输入新密码", save: "保存新密码", saving: "正在保存…",
    mismatch: "两次输入的密码不一致。", short: "密码至少需要 12 个字符。", doneTitle: "密码已更改",
    done: "请用新密码登录，并照常输入两步验证码。", signIn: "去登录",
    errors: { reset_link_invalid: "此链接无效。请重新申请重置密码。", reset_link_used: "此链接已使用过。请重新申请重置密码。", reset_link_expired: "此链接已过期（60 分钟）。请重新申请重置密码。", password_too_short: "密码至少需要 12 个字符。" },
    failed: "保存失败，请稍后再试。", again: "重新申请重置密码",
  },
  en: {
    title: "Choose a new password", pw: "New password (at least 12 characters)", pw2: "New password again", save: "Save the new password", saving: "Saving…",
    mismatch: "The two passwords are not the same.", short: "The password needs at least 12 characters.", doneTitle: "Password changed",
    done: "Sign in with your new password, and enter your two-step code as usual.", signIn: "Go to sign in",
    errors: { reset_link_invalid: "This link is not valid. Please ask for a new reset link.", reset_link_used: "This link was already used. Please ask for a new reset link.", reset_link_expired: "This link has expired (60 minutes). Please ask for a new reset link.", password_too_short: "The password needs at least 12 characters." },
    failed: "It could not be saved. Please try again later.", again: "Ask for a new reset link",
  },
});
const S = {
  page: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)", padding: 16 },
  card: { width: 380, maxWidth: "100%", background: "#FFFFFF", border: "1px solid #07202F", borderRadius: 16, padding: 28, boxShadow: "0 16px 40px rgba(0,0,0,0.35)", boxSizing: "border-box" },
  title: { fontSize: 22, fontWeight: 800, color: "#0B3146", marginBottom: 10 },
  label: { fontSize: 12, fontWeight: 700, color: "#6B7280", display: "block", margin: "10px 0 5px" },
  input: { width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #E4E6EA", fontSize: 13, fontFamily: "inherit" },
  btn: (off) => ({ width: "100%", marginTop: 16, padding: "11px 16px", borderRadius: 8, border: "none", background: off ? "#D1D5DB" : "#F9B317", color: "#0B3146", fontWeight: 800, fontSize: 14, cursor: off ? "default" : "pointer", fontFamily: "inherit" }),
  link: { background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 12.5, textDecoration: "underline", cursor: "pointer", padding: 0, fontFamily: "inherit" },
  error: { background: "#FBE7E5", color: "#C0362C", fontSize: 12.5, padding: "8px 10px", borderRadius: 8, marginTop: 12 },
  ok: { background: "#E3F4EA", color: "#1E7A4F", fontSize: 12.5, padding: "10px 12px", borderRadius: 8, lineHeight: 1.5 },
  lang: { float: "right", border: "1px solid #E4E6EA", borderRadius: 6, background: "none", fontSize: 11, fontWeight: 700, padding: "4px 8px", cursor: "pointer", color: "#6B7280" },
};

/** onDone(askAgain): back to the sign-in page (askAgain = true opens "Forgot password?" straight away, after a bad or old link). */
export default function ResetPassword({ token, onDone }) {
  const { lang, toggle } = useLang();
  const c = COPY[lang] || COPY.en;
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);      // { text, linkProblem }
  const [done, setDone] = useState(false);

  const save = async (e) => {
    e.preventDefault(); setError(null);
    if (pw.length < 12) return setError({ text: c.short });
    if (pw !== pw2) return setError({ text: c.mismatch });
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE_URL}/auth/reset-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, newPassword: pw }) });
      let data = {};
      try { data = await r.json(); } catch { /* empty */ }
      if (!r.ok) {
        const code = data.code || (/used/i.test(data.error || "") ? "reset_link_used" : /expired/i.test(data.error || "") ? "reset_link_expired" : /invalid/i.test(data.error || "") ? "reset_link_invalid" : null);
        setError({ text: (code && c.errors[code]) || c.failed, linkProblem: Boolean(code && code.startsWith("reset_link")) });
        return;
      }
      setDone(true);
    } catch { setError({ text: c.failed }); } finally { setBusy(false); }
  };

  return (
    <div style={{ ...S.page, ...font }}>
      <form onSubmit={save} style={S.card} data-testid="supplier-reset-password">
        <button type="button" onClick={toggle} style={S.lang}>{nextLangLabel(lang)}</button>
        <div style={S.title}>{done ? c.doneTitle : c.title}</div>
        {done ? (
          <>
            <div style={S.ok} role="status">{c.done}</div>
            <button type="button" onClick={() => onDone(false)} style={S.btn(false)}>{c.signIn}</button>
          </>
        ) : (
          <>
            <label style={S.label} htmlFor="rp-pw">{c.pw}</label>
            <input id="rp-pw" type="password" required minLength={12} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} style={S.input} />
            <label style={S.label} htmlFor="rp-pw2">{c.pw2}</label>
            <input id="rp-pw2" type="password" required minLength={12} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={S.input} />
            {error && <div style={S.error} role="alert">{error.text}</div>}
            {error && error.linkProblem
              ? <button type="button" onClick={() => onDone(true)} style={S.btn(false)}>{c.again}</button>
              : <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.saving : c.save}</button>}
            <div style={{ textAlign: "center", marginTop: 14 }}><button type="button" onClick={() => onDone(false)} style={S.link}>{tx(lang, "返回登录", "Back to sign in")}</button></div>
          </>
        )}
      </form>
    </div>
  );
}
