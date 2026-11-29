import React, { useEffect, useState } from "react";
// LEAP portals design on every admin page (patch-admin-all-pages)
import { Lock } from "lucide-react";
import { login, requestPasswordReset } from "./auth";
import { TwoStepCode } from "./TwoStep";      // patch-portals-mfa
import { FONT_IMPORT, C, disp, body } from "./theme";

// patch-admin-forgot-password: "Forgot password?" -- the email step. The reset email (English and Arabic) opens the reset page (12+ characters
// for admin accounts); signing in afterwards still needs the two-step code. Same answer whether or not the email has an account.
function ForgotPassword({ startEmail, onBack }) {
  const [email, setEmail] = useState(startEmail || "");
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) { setError("Please enter a valid email address."); return; }
    setBusy(true);
    try { await requestPasswordReset(clean); setSent(true); setWaitUntil(Date.now() + 60000); }
    catch { setError("It could not be sent. Please try again later."); }
    finally { setBusy(false); }
  };
  const off = busy || (sent && waitLeft > 0);
  return (
    <>
      <style>{FONT_IMPORT}</style>
      <div style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: `radial-gradient(circle at 20% 10%, ${C.navySoft}, ${C.navy} 45%, ${C.navyDeep})` }}>
        <form onSubmit={send} data-testid="admin-forgot-password" style={{ width: 360, background: C.card, border: `1px solid ${C.navyDeep}`, borderRadius: 16, padding: 32, boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>
          <div style={{ ...disp, fontSize: 24, fontWeight: 700, color: C.ink, marginBottom: 4 }}>{sent ? "Check your email" : "Reset your password"}</div>
          {!sent && (
            <>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 18, lineHeight: 1.5 }}>Enter your account email and we will send you a reset link (valid for 60 minutes).</div>
              <label htmlFor="admin-forgot-email" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>Email</label>
              <input id="admin-forgot-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13, fontFamily: "inherit" }} />
            </>
          )}
          {sent && (
            <div role="status" style={{ background: "#E3F4EA", color: "#1E7A4F", fontSize: 12.5, padding: "10px 12px", borderRadius: 8, lineHeight: 1.5, marginTop: 8 }}>
              If this email is registered, we sent a reset link to {email.trim()}. Look in the inbox and in spam. After choosing the new password, sign in here with it and your two-step code.
            </div>
          )}
          {error && <div role="alert" style={{ background: C.redBg, color: C.red, fontSize: 12, padding: "8px 10px", borderRadius: 8, marginTop: 12 }}>{error}</div>}
          <button type="submit" disabled={off}
            style={{ width: "100%", marginTop: 16, padding: "11px 16px", borderRadius: 8, border: "none", background: off ? "#D1D5DB" : C.signal, color: C.onSignal, fontWeight: 800, fontSize: 14, cursor: off ? "default" : "pointer", fontFamily: "inherit" }}>
            {busy ? "Sending…" : sent ? (waitLeft > 0 ? `Send again (${waitLeft} s)` : "Send again") : "Send the reset link"}
          </button>
          <div style={{ textAlign: "center", marginTop: 14 }}>
            <button type="button" onClick={() => onBack(email.trim())} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.ink, fontWeight: 700, fontSize: 12.5, textDecoration: "underline", fontFamily: "inherit" }}>Back to sign in</button>
          </div>
        </form>
      </div>
    </>
  );
}

export default function LoginPage({ onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [twoStep, setTwoStep] = useState(null);      // patch-portals-mfa: { userId, ticket } after the right password, when the code is needed
  const [forgot, setForgot] = useState(false);      // patch-admin-forgot-password

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const data = await login(email, password);
      if (data.requiresTwoFactor) { setTwoStep({ userId: data.userId, ticket: data.twoFactorToken }); setIsSubmitting(false); return; }      // patch-portals-mfa
      const { token, user } = data;
      if (user.role !== "admin") {
        setError("This account doesn't have admin access.");
        setIsSubmitting(false);
        return;
      }
      onLoginSuccess(token, user);
    } catch (err) {
      setError(err.message);
      setIsSubmitting(false);
    }
  };

  // patch-admin-forgot-password: "Forgot password?" (back here with the email filled in)
  if (forgot) {
    return <ForgotPassword startEmail={email} onBack={(typed) => { setForgot(false); setError(null); if (typed) setEmail(typed); }} />;
  }

  // patch-portals-mfa: the code step (same checks as a password-only sign-in once it succeeds)
  if (twoStep) {
    return (
      <TwoStepCode userId={twoStep.userId} ticket={twoStep.ticket} lang={"en"}
        onSuccess={({ token, user }) => { setTwoStep(null); if (user.role !== "admin") { setError("This account doesn't have admin access."); return; } onLoginSuccess(token, user); }}
        onBack={(message) => { setTwoStep(null); setError(message); }} />
    );
  }

  return (
    <>
      <style>{FONT_IMPORT}</style>
      <div style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: `radial-gradient(circle at 20% 10%, ${C.navySoft}, ${C.navy} 45%, ${C.navyDeep})` }}>
        <form onSubmit={handleSubmit} style={{ width: 360, background: C.card, border: `1px solid ${C.navyDeep}`, borderRadius: 16, padding: 32, boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>
          {/* the logo, drawn like an engraving when the page opens (public/brand/leap-logo-animated.svg); the still logo if that file is missing */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
            <img src="/brand/leap-logo-animated.svg" alt="Leap Auto Parts" width={104} height={104} style={{ display: "block" }}
              onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/brand/leap-logo.png"; }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <div style={{ ...disp, fontSize: 24, fontWeight: 700, color: C.ink }}>Leap Auto Parts</div>
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.08em", color: C.onSignal, background: C.signal, borderRadius: 999, padding: "3px 8px" }}>ADMIN</span>
          </div>
          <div style={{ fontSize: 13, color: C.muted, marginBottom: 24 }}>Platform operations login</div>

          <label htmlFor="admin-email" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>Email</label>
          <input
            id="admin-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 16, fontSize: 13, fontFamily: "inherit" }}
          />

          <label htmlFor="admin-password" style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>Password</label>
          <input
            id="admin-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.line}`, marginBottom: 8, fontSize: 13, fontFamily: "inherit" }}
          />
          {/* patch-admin-forgot-password */}
          <div style={{ textAlign: "right", marginBottom: 8 }}>
            <button type="button" data-testid="open-forgot-password" onClick={() => { setError(null); setForgot(true); }} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.ink, fontWeight: 700, fontSize: 12, textDecoration: "underline", fontFamily: "inherit" }}>Forgot password?</button>
          </div>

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
              background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontWeight: 800, fontSize: 14, boxShadow: isSubmitting ? "none" : "0 1px 0 rgba(255,255,255,0.45) inset, 0 2px 4px rgba(227,159,12,0.35), 0 6px 14px rgba(227,159,12,0.25)", cursor: isSubmitting ? "default" : "pointer",
            }}
          >
            <Lock size={14} /> {isSubmitting ? "Logging in…" : "Log in"}
          </button>

          <div style={{ fontSize: 11, color: C.muted, marginTop: 16, textAlign: "center" }}>
            Access is restricted to Leap platform staff.
          </div>
        </form>
      </div>
    </>
  );
}
