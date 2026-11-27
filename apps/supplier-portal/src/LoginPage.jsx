import React, { useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { Lock } from "lucide-react";
import { login } from "./auth";
import { TwoStepCode } from "./TwoStep";      // patch-portals-mfa
import { useLang } from "./langContext";

const C = {
  ink: "#14171C",
  canvas: "#F5F6F8",
  card: "#FFFFFF",
  line: "#E4E6EA",
  signal: "#F9B317", onSignal: "#0A3144",      // the brand gold (the logo), navy text on it
  muted: "#6B7280",
  redBg: "#FBE7E5",
  red: "#C0362C",
};
const disp = { fontFamily: "'Barlow Condensed', sans-serif" };

const LOGIN_COPY = {
  zh: {
    subtitle: "供应商门户登录",
    email: "邮箱", password: "密码",
    login: "登录", loggingIn: "登录中…",
    restricted: "仅限已通过认证的 Leap 供应商使用。",
    wrongRole: "该账户没有供应商门户访问权限。",
  },
  en: {
    subtitle: "Supplier portal login",
    email: "Email", password: "Password",
    login: "Log in", loggingIn: "Logging in…",
    restricted: "Access is restricted to verified Leap suppliers.",
    wrongRole: "This account doesn't have supplier portal access.",
  },
};

export default function LoginPage({ onLoginSuccess }) {
  const { lang, toggle } = useLang();
  const c = LOGIN_COPY[lang];
  const font = { fontFamily: lang === "zh" ? "'Noto Sans SC', sans-serif" : "'Inter', sans-serif" };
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
      if (user.role !== "supplier") {
        setError(c.wrongRole);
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
        onSuccess={({ token, user }) => { setTwoStep(null); if (user.role !== "supplier") { setError(c.wrongRole); return; } onLoginSuccess(token, user); }}
        onBack={(message) => { setTwoStep(null); setError(message); }} />
    );
  }

  return (
    <div style={{ ...font, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)" }}>
      <form onSubmit={handleSubmit} style={{ width: 380, background: C.card, border: "1px solid #07202F", borderRadius: 16, padding: 32, boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>
        {/* the logo, drawn like an engraving when the page opens (public/brand/leap-logo-animated.svg); the still logo if that file is missing */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <img src="/brand/leap-logo-animated.svg" alt="Leap Auto Parts" width={104} height={104} style={{ display: "block" }}
            onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/brand/leap-logo.png"; }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ ...disp, fontFamily: "'Manrope', 'Noto Sans SC', sans-serif", fontSize: 24, fontWeight: 800, color: C.ink }}>Leap Auto Parts</div>
            <span style={{ fontSize: 10, color: C.muted, border: `1px solid ${C.line}`, borderRadius: 4, padding: "2px 6px" }}>
              {lang === "zh" ? "供应商" : "Supplier"}
            </span>
          </div>
          <button type="button" onClick={toggle} style={{ border: `1px solid ${C.line}`, borderRadius: 6, background: "none", fontSize: 11, fontWeight: 700, padding: "4px 8px", cursor: "pointer", color: C.muted }}>
            {lang === "zh" ? "EN" : "中文"}
          </button>
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginBottom: 24 }}>{c.subtitle}</div>

        <label htmlFor="supplier-email" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>{c.email}</label>
        <input
          id="supplier-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 16, fontSize: 13, fontFamily: "inherit" }}
        />

        <label htmlFor="supplier-password" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>{c.password}</label>
        <input
          id="supplier-password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 8, fontSize: 13, fontFamily: "inherit" }}
        />

        {error && (
          <div style={{ background: C.redBg, color: C.red, fontSize: 12, padding: "8px 10px", borderRadius: 8, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            marginTop: 8, padding: "11px 16px", borderRadius: 8, border: "none",
            background: isSubmitting ? "#D1D5DB" : C.signal, color: "#0B3146", fontWeight: 800, fontSize: 14, cursor: isSubmitting ? "default" : "pointer", boxShadow: isSubmitting ? "none" : "0 1px 0 rgba(255,255,255,0.45) inset, 0 2px 4px rgba(227,159,12,0.35), 0 6px 14px rgba(227,159,12,0.25)",
            fontFamily: "inherit",
          }}
        >
          <Lock size={14} /> {isSubmitting ? c.loggingIn : c.login}
        </button>

        <div style={{ fontSize: 11, color: C.muted, marginTop: 16, textAlign: "center" }}>{c.restricted}</div>
      </form>
    </div>
  );
}
