import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "./auth";

import { tx, tt, withLangs, localeOf } from "./i18n";
// patch-portals-mfa: two-step sign-in for the business portals (admin, supplier, hub). The same file in each portal.
//  - TwoStepCode: after the right password, the 6-digit code from the authenticator app (with the 5-minute ticket the server gave).
//  - TwoStepSetup: an account that must use two-step sign-in and has not turned it on yet: scan the QR code (or type the key), enter a code.
// English and Chinese (lang "en" | "zh"); the admin portal uses English.
const COPY = withLangs({
  en: {
    codeTitle: "Two-step sign-in", codeHint: "Open your authenticator app (Google Authenticator, Microsoft Authenticator, Authy…) and enter the 6-digit code for Leap.",
    code: "6-digit code", verify: "Verify", verifying: "Checking…", back: "Use another account",
    setupTitle: "Turn on two-step sign-in", setupWhy: "Two-step sign-in is required for business accounts. It keeps your account safe even if someone learns your password.",
    step1: "1. Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or Authy).",
    step2: "2. In the app, add an account and scan this code:", manual: "Can't scan? Type this key in the app:",
    step3: "3. Enter the 6-digit code the app shows:", turnOn: "Turn on", turningOn: "Turning on…", logout: "Log out",
    loading: "Preparing your code…", tryAgain: "Try again", sixDigits: "Enter the 6 digits from the app.",
    done: "Two-step sign-in is on. From now on you will enter a code from the app after your password.",
  },
  zh: {
    codeTitle: "两步验证", codeHint: "打开您的身份验证器应用（Google Authenticator、Microsoft Authenticator、Authy 等），输入 Leap 的 6 位验证码。",
    code: "6 位验证码", verify: "验证", verifying: "验证中…", back: "使用其他账户",
    setupTitle: "开启两步验证", setupWhy: "商家账户必须开启两步验证。即使密码泄露，您的账户也依然安全。",
    step1: "1. 在手机上安装身份验证器应用（Google Authenticator、Microsoft Authenticator 或 Authy）。",
    step2: "2. 在应用中添加账户并扫描此二维码：", manual: "无法扫描？在应用中输入此密钥：",
    step3: "3. 输入应用显示的 6 位验证码：", turnOn: "开启", turningOn: "正在开启…", logout: "退出登录",
    loading: "正在生成二维码…", tryAgain: "重试", sixDigits: "请输入应用中的 6 位数字。",
    done: "两步验证已开启。今后登录时，输入密码后还需输入应用中的验证码。",
  },
});
const S = {
  page: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)", fontFamily: "'Manrope', 'Inter', 'Noto Sans SC', sans-serif", padding: 16 },
  card: { width: 400, maxWidth: "100%", background: "#FFFFFF", border: "1px solid #07202F", borderRadius: 16, padding: 30, boxShadow: "0 16px 40px rgba(0,0,0,0.35)", boxSizing: "border-box" },
  title: { fontSize: 22, fontWeight: 800, color: "#0B3146", marginBottom: 6 },
  hint: { fontSize: 13, color: "#6B7280", lineHeight: 1.5, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: 700, color: "#6B7280", display: "block", marginBottom: 6 },
  input: { width: "100%", boxSizing: "border-box", padding: "12px", borderRadius: 10, border: "1px solid #E4E6EA", fontSize: 22, letterSpacing: "0.35em", textAlign: "center", fontFamily: "'JetBrains Mono', Consolas, monospace", marginBottom: 12 },
  btn: (busy) => ({ width: "100%", padding: "12px 16px", borderRadius: 10, border: "none", background: busy ? "#D1D5DB" : "#F9B317", color: "#0A3144", fontWeight: 800, fontSize: 14, cursor: busy ? "default" : "pointer" }),
  link: { background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 13, textDecoration: "underline", cursor: "pointer", marginTop: 12, padding: 0 },
  error: { background: "#FBE7E5", color: "#C0362C", fontSize: 12.5, padding: "8px 10px", borderRadius: 8, marginBottom: 12 },
  step: { fontSize: 13, color: "#14171C", lineHeight: 1.5, margin: "10px 0 8px" },
  key: { fontFamily: "'JetBrains Mono', Consolas, monospace", fontSize: 13, background: "#F5F6F8", border: "1px dashed #E4E6EA", borderRadius: 8, padding: "8px 10px", wordBreak: "break-all", userSelect: "all" },
};
const digits = (v) => String(v || "").replace(/\D/g, "").slice(0, 6);

async function post(path, body, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  let data = {};
  try { data = await response.json(); } catch { /* empty */ }
  if (!response.ok) { const err = new Error(data.error || `Request failed (${response.status})`); err.code = data.code; throw err; }
  return data;
}

/** After the right password: the code. onSuccess({ token, user }); onBack() returns to the password form (also when the ticket expired). */
export function TwoStepCode({ userId, ticket, lang = "en", onSuccess, onBack }) {
  const c = COPY[lang] || COPY.en;
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (code.length !== 6) { setError(c.sixDigits); return; }
    setBusy(true); setError(null);
    try {
      const data = await post("/auth/login/2fa", { userId, code, twoFactorToken: ticket });
      onSuccess(data);
    } catch (err) {
      setBusy(false); setCode("");
      if (err.code === "two_factor_ticket_invalid") { onBack(err.message); return; }
      setError(err.message);
    }
  };
  return (
    <div style={S.page}>
      <form onSubmit={submit} style={S.card} data-testid="two-step-code">
        <div style={S.title}>{c.codeTitle}</div>
        <div style={S.hint}>{c.codeHint}</div>
        <label htmlFor="two-step-code-input" style={S.label}>{c.code}</label>
        <input id="two-step-code-input" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(digits(e.target.value))} style={S.input} placeholder="••••••" />
        {error && <div style={S.error} role="alert">{error}</div>}
        <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.verifying : c.verify}</button>
        <div><button type="button" onClick={() => onBack(null)} style={S.link}>{c.back}</button></div>
      </form>
    </div>
  );
}

/** Signed in but two-step sign-in must be turned on first. onDone() when it is on; onLogout() to leave. */
export function TwoStepSetup({ token, lang = "en", onDone, onLogout }) {
  const c = COPY[lang] || COPY.en;
  const [setup, setSetup] = useState(null);       // { secret, qrCodeDataUrl }
  const [loadError, setLoadError] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const start = () => {
    setLoadError(null); setSetup(null);
    post("/auth/2fa/setup", {}, token).then(setSetup).catch((err) => setLoadError(err.message));
  };
  useEffect(start, [token]);      // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (e) => {
    e.preventDefault();
    if (code.length !== 6) { setError(c.sixDigits); return; }
    setBusy(true); setError(null);
    try {
      await post("/auth/2fa/confirm", { code }, token);
      setDone(true);
      setTimeout(() => onDone(), 1500);
    } catch (err) {
      setBusy(false); setCode(""); setError(err.message);
    }
  };
  return (
    <div style={S.page}>
      <form onSubmit={submit} style={S.card} data-testid="two-step-setup">
        <div style={S.title}>{c.setupTitle}</div>
        <div style={S.hint}>{c.setupWhy}</div>
        {done ? <div style={{ ...S.hint, color: "#1E7F5C", fontWeight: 700 }} role="status">✓ {c.done}</div> : (
          <>
            <div style={S.step}>{c.step1}</div>
            <div style={S.step}>{c.step2}</div>
            {loadError ? (
              <div style={S.error} role="alert">{loadError} <button type="button" onClick={start} style={{ ...S.link, marginTop: 0 }}>{c.tryAgain}</button></div>
            ) : !setup ? (
              <div style={S.hint}>{c.loading}</div>
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "center", margin: "6px 0 10px" }}>
                  <img src={setup.qrCodeDataUrl} alt="QR code" width={180} height={180} style={{ border: "1px solid #E4E6EA", borderRadius: 10 }} />
                </div>
                <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 6 }}>{c.manual}</div>
                <div style={S.key}>{setup.secret}</div>
              </>
            )}
            <div style={S.step}>{c.step3}</div>
            <input aria-label={c.code} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(digits(e.target.value))} style={S.input} placeholder="••••••" />
            {error && <div style={S.error} role="alert">{error}</div>}
            <button type="submit" disabled={busy || !setup} style={S.btn(busy || !setup)}>{busy ? c.turningOn : c.turnOn}</button>
          </>
        )}
        <div><button type="button" onClick={onLogout} style={S.link}>{c.logout}</button></div>
      </form>
    </div>
  );
}

/** True when this signed-in person must turn on two-step sign-in before using the portal. */
export const needsTwoStepSetup = (user) => Boolean(user && user.twoFactorSetupRequired && !user.twoFactorEnabled);
