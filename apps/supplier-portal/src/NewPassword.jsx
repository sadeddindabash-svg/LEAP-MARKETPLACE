import React, { useState } from "react";
import { API_BASE_URL } from "./auth";

import { tx, tt, withLangs, localeOf } from "./i18n";
// patch-portal-password: someone who signed in with a TEMPORARY password (a new owner from deploy/first-run.js, an account an admin reset)
// chooses their own before anything else. The same file in the admin and supplier portals; English and Chinese (lang "en" | "zh").
// The server ends every other sign-in of the account and returns a fresh token for this device: onDone(token).
const COPY = withLangs({
  en: {
    title: "Choose your password", why: "You signed in with a temporary password. Choose your own to continue: at least 12 characters, one only you know.",
    current: "Temporary password", next: "New password", confirm: "New password again", save: "Save password", saving: "Saving…", logout: "Log out",
    tooShort: "Use at least 12 characters.", mismatch: "The two new passwords are not the same.", same: "Choose a password different from the temporary one.",
  },
  zh: {
    title: "设置您的密码", why: "您使用临时密码登录。请设置您自己的密码后继续：至少 12 个字符，只有您知道。",
    current: "临时密码", next: "新密码", confirm: "再次输入新密码", save: "保存密码", saving: "正在保存…", logout: "退出登录",
    tooShort: "密码至少需要 12 个字符。", mismatch: "两次输入的新密码不一致。", same: "新密码不能与临时密码相同。",
  },
});
const S = {
  page: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)", fontFamily: "'Manrope', 'Inter', 'Noto Sans SC', sans-serif", padding: 16 },
  card: { width: 400, maxWidth: "100%", background: "#FFFFFF", border: "1px solid #07202F", borderRadius: 16, padding: 30, boxShadow: "0 16px 40px rgba(0,0,0,0.35)", boxSizing: "border-box" },
  title: { fontSize: 22, fontWeight: 800, color: "#0B3146", marginBottom: 6 },
  hint: { fontSize: 13, color: "#6B7280", lineHeight: 1.5, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: 700, color: "#6B7280", display: "block", marginBottom: 6 },
  input: { width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 10, border: "1px solid #E4E6EA", fontSize: 14, fontFamily: "inherit", marginBottom: 14 },
  btn: (busy) => ({ width: "100%", padding: "12px 16px", borderRadius: 10, border: "none", background: busy ? "#D1D5DB" : "#F9B317", color: "#0A3144", fontWeight: 800, fontSize: 14, cursor: busy ? "default" : "pointer" }),
  link: { background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 13, textDecoration: "underline", cursor: "pointer", marginTop: 12, padding: 0 },
  error: { background: "#FBE7E5", color: "#C0362C", fontSize: 12.5, padding: "8px 10px", borderRadius: 8, marginBottom: 12 },
};

export function NewPassword({ token, lang = "en", onDone, onLogout }) {
  const c = COPY[lang] || COPY.en;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (next.length < 12) return setError(c.tooShort);
    if (next !== confirm) return setError(c.mismatch);
    if (next === current) return setError(c.same);
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/me/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      let data = {};
      try { data = await response.json(); } catch { /* empty */ }
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      onDone(data.token || token);
    } catch (err) {
      setBusy(false); setError(err.message);
    }
  };
  return (
    <div style={S.page}>
      <form onSubmit={submit} style={S.card} data-testid="new-password">
        <div style={S.title}>{c.title}</div>
        <div style={S.hint}>{c.why}</div>
        <label htmlFor="np-current" style={S.label}>{c.current}</label>
        <input id="np-current" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} style={S.input} />
        <label htmlFor="np-next" style={S.label}>{c.next}</label>
        <input id="np-next" type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} style={S.input} />
        <label htmlFor="np-confirm" style={S.label}>{c.confirm}</label>
        <input id="np-confirm" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={S.input} />
        {error && <div style={S.error} role="alert">{error}</div>}
        <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.saving : c.save}</button>
        <div><button type="button" onClick={onLogout} style={S.link}>{c.logout}</button></div>
      </form>
    </div>
  );
}
