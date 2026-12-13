import React, { useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { Lock, Mail } from "lucide-react";
import { login } from "./auth";
import { TwoStepCode } from "./TwoStep";      // patch-portals-mfa
import { useLang } from "./langContext";
import { tx, tt, withLangs, localeOf, nextLangLabel } from "./i18n";
import { AuthPage, AuthHeader, AUTH } from "./components/AuthShell";      // patch-login-redesign
import SignUp from "./SignUp";      // patch-supplier-signup
import JoinWelcome from "./JoinWelcomeInvite";      // patch-supplier-join-welcome, patch-supplier-join-one-screen, patch-supplier-join-invite: the same text and logos as the invitation picture
import ForgotPassword from "./ForgotPassword";      // patch-supplier-forgot-password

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

const LOGIN_COPY = withLangs({
  zh: {
    subtitle: "供应商门户登录",
    email: "邮箱", password: "密码",
    login: "登录", loggingIn: "登录中…",
    restricted: "仅限已通过认证的 Leap 供应商使用。",
    wrongRole: "该账户没有供应商门户访问权限。",
    newSupplier: "还没有账户？注册成为供应商", confirmed: "邮箱已验证，请登录。",
    forgot: "忘记密码？",
    portal: "供应商门户", welcome: "欢迎回来", welcomeSub: "登录您的 Leap 供应商账户", newQ: "还没有账户？", newLink: "注册成为供应商",
  },
  en: {
    subtitle: "Supplier portal login",
    email: "Email", password: "Password",
    login: "Log in", loggingIn: "Logging in…",
    restricted: "Access is restricted to verified Leap suppliers.",
    wrongRole: "This account doesn't have supplier portal access.",
    newSupplier: "New supplier? Create an account", confirmed: "Email confirmed. Please sign in.",
    forgot: "Forgot password?",
    portal: "Supplier portal", welcome: "Welcome back", welcomeSub: "Sign in to your Leap supplier account", newQ: "New supplier?", newLink: "Create an account",
  },
});

export default function LoginPage({ onLoginSuccess, startForgot = false }) {
  const { lang, toggle } = useLang();
  const c = LOGIN_COPY[lang];
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [twoStep, setTwoStep] = useState(null);      // patch-portals-mfa: { userId, ticket } after the right password, when the code is needed
  const [signUp, setSignUp] = useState(() => { try { return /[?&]signup=1\b/.test(window.location.search) ? { codeFor: null } : null; } catch { return null; } });      // patch-supplier-emails: ?signup=1 (the "we are open" email)      // patch-supplier-signup: null | { codeFor: null | { email, password } }
  const [note, setNote] = useState(null);
  const [joinWelcome, setJoinWelcome] = useState(() => { try { return /[?&]join=1\b/.test(window.location.search); } catch { return false; } });      // patch-supplier-join-welcome: ?join=1 (the invitation QR code)
  const [forgot, setForgot] = useState(startForgot);      // patch-supplier-forgot-password

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const data = await login(email, password);
      if (data.requiresTwoFactor) { setTwoStep({ userId: data.userId, ticket: data.twoFactorToken }); setIsSubmitting(false); return; }      // patch-portals-mfa
      const { token, user } = data;
      if (user.role !== "supplier" && user.role !== "investor") {      // patch-investors: investors sign in here too
        setError(c.wrongRole);
        setIsSubmitting(false);
        return;
      }
      onLoginSuccess(token, user);
    } catch (err) {
      setIsSubmitting(false);
      if (err.code === "email_not_verified") { setSignUp({ codeFor: { email, password } }); return; }      // patch-supplier-signup
      setError(err.message);
    }
  };

  // patch-supplier-join-welcome: the invitation QR code opens LEAP's greeting first, then Sign up or Log in
  if (joinWelcome) {
    return <JoinWelcome onSignUp={() => { setJoinWelcome(false); setSignUp({ codeFor: null }); }} onLogin={() => setJoinWelcome(false)} />;
  }

  // patch-supplier-signup: the sign-up page (or only its email code step); back here with the email filled in once it is confirmed
  if (signUp) {
    return (
      <SignUp startWithCode={signUp.codeFor} onSignedIn={onLoginSuccess}
        onBack={(confirmedEmail) => { setSignUp(null); setError(null); setNote(confirmedEmail ? c.confirmed : null); if (confirmedEmail) { setEmail(confirmedEmail); setPassword(""); } }} />
    );
  }

  // patch-supplier-forgot-password: "Forgot password?" (back here with the email filled in)
  if (forgot) {
    return <ForgotPassword startEmail={email} onBack={(typed) => { setForgot(false); setError(null); if (typed) setEmail(typed); }} />;
  }

  // patch-portals-mfa: the code step (same checks as a password-only sign-in once it succeeds)
  if (twoStep) {
    return (
      <TwoStepCode userId={twoStep.userId} ticket={twoStep.ticket} lang={lang}
        onSuccess={({ token, user }) => { setTwoStep(null); if (user.role !== "supplier" && user.role !== "investor") { setError(c.wrongRole); return; } onLoginSuccess(token, user); }}
        onBack={(message) => { setTwoStep(null); setError(message); }} />
    );
  }

  // patch-login-redesign: the language picker in the page's top corner; the card holds the logo, "Welcome back" and the form
  const field = { position: "relative" };
  const icon = { position: "absolute", top: 15, insetInlineStart: 14, color: "#8A93A0", pointerEvents: "none" };
  const withIcon = { ...AUTH.input, paddingInlineStart: 40 };
  return (
    <AuthPage style={font}>
      <form onSubmit={handleSubmit} style={AUTH.card} data-testid="supplier-login">
        <AuthHeader eyebrow={c.portal} title={c.welcome} subtitle={c.welcomeSub} />

        <label htmlFor="supplier-email" style={{ ...AUTH.label, marginTop: 0 }}>{c.email}</label>
        <div style={field}>
          <Mail size={16} style={icon} />
          <input id="supplier-email" type="email" required autoComplete="email" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} style={withIcon} />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, margin: "16px 0 6px" }}>
          <label htmlFor="supplier-password" style={{ ...AUTH.label, margin: 0 }}>{c.password}</label>
          {/* patch-supplier-forgot-password */}
          <button type="button" data-testid="open-forgot-password" onClick={() => { setError(null); setForgot(true); }} style={{ ...AUTH.link, fontSize: 12.5 }}>{c.forgot}</button>
        </div>
        <div style={field}>
          <Lock size={16} style={icon} />
          <input id="supplier-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={withIcon} />
        </div>

        {error && <div style={AUTH.error} role="alert">{error}</div>}

        <button type="submit" disabled={isSubmitting} style={{ ...AUTH.btn(isSubmitting), marginTop: 22 }}>
          {isSubmitting ? c.loggingIn : c.login}
        </button>

        {note && !error && <div style={AUTH.ok}>{note}</div>}
        <div style={{ marginTop: 18, textAlign: "center", fontSize: 13.5 }}>
          <span style={AUTH.muted}>{c.newQ}</span>{" "}
          <button type="button" data-testid="open-signup" onClick={() => { setError(null); setSignUp({ codeFor: null }); }} style={{ ...AUTH.link, fontSize: 13.5 }}>{c.newLink}</button>
        </div>
        <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 14, textAlign: "center" }}>{c.restricted}</div>
      </form>
    </AuthPage>
  );
}
