import React, { useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { login } from "./auth";
// patch-fonts-self-hosted: the sign-in page's fonts come from the API, not Google (blocked in China)
import * as hubAuth from "./auth";      // patch-two-country-orders: API_BASE_URL for "Forgot password?"
import { TwoStepCode } from "./TwoStep";      // patch-portals-mfa
import { useLang } from "./langContext";

const C = {
  ink: "#14171C", canvas: "#F5F6F8", card: "#FFFFFF", line: "#E4E6EA",
  signal: "#F9B317", muted: "#636B78", redBg: "#FAE6E4", red: "#C0362C",
};
const disp = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
const body = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };

// patch-two-country-orders: "Forgot password?" for hub staff. The e-mail holds a link to set a new password (60 minutes, once); the answer is the
// same whether or not the address has an account, and at most one e-mail a minute is sent (the server's own rules).
const FORGOT = {
  zh: { title: "重置密码", intro: "输入您的账户邮箱，我们会发送一个重置链接（60 分钟内有效）。", email: "邮箱", send: "发送重置链接", sending: "正在发送…", back: "返回登录",
    sent: (e) => `如果该邮箱已注册，我们已发送重置链接到 ${e}。请查看收件箱和垃圾邮件。`, invalid: "请输入有效的邮箱地址。", failed: "发送失败，请稍后再试。" },
  en: { title: "Reset your password", intro: "Enter your account email and we will send you a reset link (valid for 60 minutes).", email: "Email", send: "Send the reset link", sending: "Sending…", back: "Back to sign in",
    sent: (e) => `If this email is registered, we sent a reset link to ${e}. Look in the inbox and in spam.`, invalid: "Please enter a valid email address.", failed: "It could not be sent. Please try again later." },
};
function HubForgotPassword({ lang, toggle, startEmail, onBack }) {
  const c = FORGOT[lang] || FORGOT.en;
  const [email, setEmail] = useState(startEmail || "");
  const [state, setState] = useState(null);      // null | "sending" | "sent" | an error message
  const send = async (e) => {
    e.preventDefault();
    const typed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) { setState(c.invalid); return; }
    setState("sending");
    try {
      const base = hubAuth.API_BASE_URL || import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";
      const res = await fetch(`${base}/auth/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: typed }) });
      setState(res.ok ? "sent" : c.failed);
    } catch { setState(c.failed); }
  };
  const input = { width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 12, fontSize: 14, fontFamily: "inherit" };
  return (
    <div data-testid="hub-forgot-page" style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)" }}>
      <form data-testid="hub-forgot-form" onSubmit={send} style={{ width: 380, maxWidth: "calc(100vw - 24px)", boxSizing: "border-box",      /* patch-hub-mobile-tablet */ background: C.card, border: "1px solid #07202F", borderRadius: 16, padding: 32, boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ ...disp, fontSize: 21, fontWeight: 800, color: C.ink }}>{c.title}</div>
          <button type="button" onClick={toggle} style={{ border: `1px solid ${C.line}`, borderRadius: 6, background: "none", fontSize: 11, fontWeight: 700, padding: "4px 8px", cursor: "pointer", color: C.muted }}>{lang === "zh" ? "EN" : "中文"}</button>
        </div>
        {state === "sent" ? (
          <div style={{ background: "#E6F4EA", color: "#1E6B34", fontSize: 13, padding: "11px 12px", borderRadius: 8, lineHeight: 1.5, margin: "10px 0 6px" }}>{c.sent(email.trim())}</div>
        ) : (
          <>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 18, lineHeight: 1.5 }}>{c.intro}</div>
            <label htmlFor="hub-forgot-email" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>{c.email}</label>
            <input id="hub-forgot-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
            {state && state !== "sending" && <div style={{ background: C.redBg, color: C.red, fontSize: 12.5, padding: "9px 11px", borderRadius: 8, marginBottom: 12 }}>{state}</div>}
            <button type="submit" disabled={state === "sending"} style={{ width: "100%", padding: "13px 16px", borderRadius: 8, border: "none", background: state === "sending" ? "#D1D5DB" : C.signal, color: "#0B3146", fontWeight: 800, fontSize: 15, cursor: state === "sending" ? "default" : "pointer", fontFamily: "inherit" }}>
              {state === "sending" ? c.sending : c.send}
            </button>
          </>
        )}
        <div style={{ textAlign: "center", marginTop: 14 }}>
          <button type="button" onClick={() => onBack(email.trim())} style={{ background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 12.5, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>{c.back}</button>
        </div>
      </form>
    </div>
  );
}

export default function LoginPage({ onLoginSuccess }) {
  const { t, lang, toggle } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [twoStep, setTwoStep] = useState(null);
  const [forgot, setForgot] = useState(false);      // patch-two-country-orders      // patch-portals-mfa: { userId, ticket } after the right password, when the code is needed

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const data = await login(email, password);
      if (data.requiresTwoFactor) { setTwoStep({ userId: data.userId, ticket: data.twoFactorToken }); setIsSubmitting(false); return; }      // patch-portals-mfa
      const { token, user } = data;
      if (user.role !== "hub_staff") {
        setError(t.login.noAccess);
        setIsSubmitting(false);
        return;
      }
      onLoginSuccess(token, user);
    } catch (err) {
      setError(err.message);
      setIsSubmitting(false);
    }
  };

  // patch-portals-mfa: the code step (same checks as a password-only sign-in once it succeeds)
  if (twoStep) {
    return (
      <TwoStepCode userId={twoStep.userId} ticket={twoStep.ticket} lang={lang}
        onSuccess={({ token, user }) => { setTwoStep(null); if (user.role !== "hub_staff") { setError(t.login.noAccess); return; } onLoginSuccess(token, user); }}
        onBack={(message) => { setTwoStep(null); setError(message); }} />
    );
  }

  if (forgot) return <HubForgotPassword lang={lang} toggle={toggle} startEmail={email} onBack={(typed) => { setForgot(false); setError(null); if (typed) setEmail(typed); }} />;      // patch-two-country-orders

  return (
    <div style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)" }}>
      <style>{"@import url('" + (import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "") + "/fonts/css2?family=Manrope:wght@400;500;600;700;800&family=Noto+Sans+SC:wght@400;500;700;900&family=JetBrains+Mono:wght@500;700&display=swap');"}</style>
      <form onSubmit={handleSubmit} style={{ width: 380, maxWidth: "calc(100vw - 24px)", boxSizing: "border-box", background: C.card, border: "1px solid #07202F", borderRadius: 16, padding: "clamp(20px, 6vw, 32px)", boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>
        {/* the logo, drawn like an engraving when the page opens (public/brand/leap-logo-animated.svg); the still logo if that file is missing */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <img src="/brand/leap-logo-animated.svg" alt="Leap Auto Parts" width={104} height={104} style={{ display: "block" }}
            onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/brand/leap-logo.png"; }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ ...disp, fontSize: 24, fontWeight: 700, color: C.ink }}>{t.appName}</div>
          </div>
          <button type="button" onClick={toggle} style={{ border: `1px solid ${C.line}`, borderRadius: 6, background: "none", fontSize: 11, fontWeight: 700, padding: "4px 8px", cursor: "pointer", color: C.muted }}>
            {lang === "zh" ? "EN" : "中文"}
          </button>
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginBottom: 24 }}>{t.login.subtitle}</div>

        <label htmlFor="hub-email" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>{t.login.email}</label>
        <input
          id="hub-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 16, fontSize: 14, fontFamily: "inherit" }}
        />

        <label htmlFor="hub-password" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>{t.login.password}</label>
        <input
          id="hub-password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 8, fontSize: 14, fontFamily: "inherit" }}
        />

        {error && (
          <div style={{ background: C.redBg, color: C.red, fontSize: 12.5, padding: "9px 11px", borderRadius: 8, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          style={{
            width: "100%", marginTop: 8, padding: "13px 16px", borderRadius: 8, border: "none",
            background: isSubmitting ? "#D1D5DB" : C.signal, color: "#0B3146", fontWeight: 800, fontSize: 15,
            boxShadow: isSubmitting ? "none" : "0 1px 0 rgba(255,255,255,0.45) inset, 0 2px 4px rgba(227,159,12,0.35), 0 6px 14px rgba(227,159,12,0.25)",
            cursor: isSubmitting ? "default" : "pointer", fontFamily: "inherit",
          }}
        >
          {isSubmitting ? t.login.signingIn : t.login.signIn}
        </button>

        <div style={{ textAlign: "center", marginTop: 12 }}>{/* // patch-two-country-orders */}
          <button type="button" data-testid="hub-forgot" onClick={() => { setError(null); setForgot(true); }} style={{ background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 12.5, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>{lang === "zh" ? "忘记密码？" : "Forgot password?"}</button>
        </div>
        <div style={{ fontSize: 11.5, color: C.muted, marginTop: 16, textAlign: "center" }}>
          {t.login.restricted}
        </div>
      </form>
    </div>
  );
}
