import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "./auth";
import { useLang } from "./langContext";

import { tx, tt, withLangs, localeOf, nextLangLabel } from "./i18n";
// patch-supplier-forgot-password: "Forgot password?" on the sign-in page. The supplier enters its email; a reset link is emailed (Chinese and
// English, 60 minutes, once). The answer is the same whether or not the email has an account. A new email at most once a minute.
const COPY = withLangs({
  zh: {
    title: "重置密码", intro: "输入您的账户邮箱，我们会发送一个重置链接（60 分钟内有效）。", email: "邮箱",
    send: "发送重置链接", sending: "正在发送…", back: "返回登录",
    sentTitle: "请查看邮箱", sent: (e) => `如果该邮箱已注册，我们已发送重置链接到 ${e}。请查看收件箱和垃圾邮件。`,
    notGot: "没收到？可以重新发送。", resend: "重新发送", wait: (s) => `重新发送（${s} 秒）`, invalid: "请输入有效的邮箱地址。", failed: "发送失败，请稍后再试。",
  },
  en: {
    title: "Reset your password", intro: "Enter your account email and we will send you a reset link (valid for 60 minutes).", email: "Email",
    send: "Send the reset link", sending: "Sending…", back: "Back to sign in",
    sentTitle: "Check your email", sent: (e) => `If this email is registered, we sent a reset link to ${e}. Look in the inbox and in spam.`,
    notGot: "Nothing arrived? You can send it again.", resend: "Send again", wait: (s) => `Send again (${s} s)`, invalid: "Please enter a valid email address.", failed: "It could not be sent. Please try again later.",
  },
});
const S = {
  page: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)", padding: 16 },
  card: { width: 380, maxWidth: "100%", background: "#FFFFFF", border: "1px solid #07202F", borderRadius: 16, padding: 28, boxShadow: "0 16px 40px rgba(0,0,0,0.35)", boxSizing: "border-box" },
  title: { fontSize: 22, fontWeight: 800, color: "#0B3146", marginBottom: 4 },
  hint: { fontSize: 12.5, color: "#6B7280", lineHeight: 1.5, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: 700, color: "#6B7280", display: "block", margin: "10px 0 5px" },
  input: { width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #E4E6EA", fontSize: 13, fontFamily: "inherit" },
  btn: (off) => ({ width: "100%", marginTop: 16, padding: "11px 16px", borderRadius: 8, border: "none", background: off ? "#E4E6EA" : "#F9B317", color: off ? "#6B7280" : "#0B3146", fontWeight: 800, fontSize: 14, cursor: off ? "default" : "pointer", fontFamily: "inherit" }),
  link: { background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 12.5, textDecoration: "underline", cursor: "pointer", padding: 0, fontFamily: "inherit" },
  error: { background: "#FBE7E5", color: "#C0362C", fontSize: 12.5, padding: "8px 10px", borderRadius: 8, marginTop: 12 },
  ok: { background: "#E3F4EA", color: "#1E7A4F", fontSize: 12.5, padding: "10px 12px", borderRadius: 8, lineHeight: 1.5 },
  lang: { float: "right", border: "1px solid #E4E6EA", borderRadius: 6, background: "none", fontSize: 11, fontWeight: 700, padding: "4px 8px", cursor: "pointer", color: "#6B7280" },
};

export default function ForgotPassword({ startEmail = "", onBack }) {
  const { lang, toggle } = useLang();
  const c = COPY[lang] || COPY.en;
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
  const [email, setEmail] = useState(startEmail);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {      // the "send again in .. s" countdown
    if (!waitUntil) return undefined;
    const id = setInterval(() => { tick((n) => n + 1); if (Date.now() >= waitUntil) clearInterval(id); }, 1000);
    return () => clearInterval(id);
  }, [waitUntil]);
  const waitLeft = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));

  const send = async (e) => {
    if (e) e.preventDefault();
    setError(null);
    const clean = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setError(c.invalid);
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE_URL}/auth/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: clean, portal: "supplier" }) });
      if (!r.ok && r.status !== 429) throw new Error("failed");
      setSent(true); setWaitUntil(Date.now() + 60000);
    } catch { setError(c.failed); } finally { setBusy(false); }
  };

  return (
    <div style={{ ...S.page, ...font }}>
      <form onSubmit={send} style={S.card} data-testid="supplier-forgot-password">
        <button type="button" onClick={toggle} style={S.lang}>{nextLangLabel(lang)}</button>
        <div style={S.title}>{sent ? c.sentTitle : c.title}</div>
        {!sent && (
          <>
            <div style={S.hint}>{c.intro}</div>
            <label style={S.label} htmlFor="fp-email">{c.email}</label>
            <input id="fp-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={S.input} />
            {error && <div style={S.error} role="alert">{error}</div>}
            <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.sending : c.send}</button>
          </>
        )}
        {sent && (
          <>
            <div style={{ ...S.ok, marginTop: 8 }} role="status">{c.sent(email.trim())}</div>
            <div style={{ ...S.hint, marginTop: 12, marginBottom: 0 }}>{c.notGot}</div>
            {error && <div style={S.error} role="alert">{error}</div>}
            <button type="button" disabled={busy || waitLeft > 0} onClick={() => send()} style={S.btn(busy || waitLeft > 0)}>{waitLeft > 0 ? c.wait(waitLeft) : c.resend}</button>
          </>
        )}
        <div style={{ textAlign: "center", marginTop: 14 }}><button type="button" onClick={() => onBack(email.trim())} style={S.link}>{c.back}</button></div>
      </form>
    </div>
  );
}
