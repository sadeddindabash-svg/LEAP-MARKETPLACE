import React, { useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { login } from "./auth";
import { TwoStepCode } from "./TwoStep";      // patch-portals-mfa
import { useLang } from "./langContext";

const C = {
  ink: "#14171C", canvas: "#F5F6F8", card: "#FFFFFF", line: "#E4E6EA",
  signal: "#F9B317", muted: "#636B78", redBg: "#FAE6E4", red: "#C0362C",
};
const disp = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
const body = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };

export default function LoginPage({ onLoginSuccess }) {
  const { t, lang, toggle } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [twoStep, setTwoStep] = useState(null);      // patch-portals-mfa: { userId, ticket } after the right password, when the code is needed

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

  return (
    <div style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)" }}>
      <style>{"@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Noto+Sans+SC:wght@400;500;700;900&family=JetBrains+Mono:wght@500;700&display=swap');"}</style>
      <form onSubmit={handleSubmit} style={{ width: 380, background: C.card, border: "1px solid #07202F", borderRadius: 16, padding: 32, boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>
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

        <div style={{ fontSize: 11.5, color: C.muted, marginTop: 16, textAlign: "center" }}>
          {t.login.restricted}
        </div>
      </form>
    </div>
  );
}
