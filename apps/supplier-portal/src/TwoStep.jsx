import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "./auth";

import { tx, tt, withLangs, localeOf } from "./i18n";
// patch-portals-mfa: two-step sign-in for the business portals (admin, supplier, hub). The same file in each portal.
//  - TwoStepCode: after the right password, the 6-digit code from the authenticator app (with the 5-minute ticket the server gave).
//  - TwoStepSetup: an account that must use two-step sign-in and has not turned it on yet: scan the QR code (or type the key), enter a code.
// English and Chinese (lang "en" | "zh"); the admin portal uses English.
const COPY = withLangs({
  en: {
    codeTitle: "Two-step sign-in", codeHint: "Open your authenticator app (Tencent Authenticator, Microsoft Authenticator…) and enter the 6-digit code for Leap.",
    code: "6-digit code", verify: "Verify", verifying: "Checking…", back: "Use another account",
    setupTitle: "Turn on two-step sign-in", setupWhy: "Two-step sign-in is required for business accounts. It keeps your account safe even if someone learns your password.",
    step1: "1. Install an authenticator app on your phone:",
    appTencent: "Tencent Authenticator (腾讯身份验证器)", appTencentWhere: "Tencent app store, Huawei AppGallery, Apple App Store", best: "Best in China",
    appMs: "Microsoft Authenticator", appMsWhere: "Lenovo, OPPO, Samsung stores, Apple App Store",
    appGoogle: "Google Authenticator", appGoogleWhere: "Only for phones outside China (needs Google Play)",
    step2: "2. In the app tap “+” or “Add token”, then scan this code:", manual: "Can't scan? Type this key in the app:",
    copyKey: "Copy key", copied: "Copied ✓", phoneHint: "On this phone? A phone can't scan its own screen: tap “Copy key” and paste it in the authenticator app.",
    step3: "3. Enter the 6-digit code the app shows:", turnOn: "Turn on", turningOn: "Turning on…", logout: "Log out",
    loading: "Preparing your code…", tryAgain: "Try again", sixDigits: "Enter the 6 digits from the app.",
    done: "Two-step sign-in is on. From now on you will enter a code from the app after your password.",
    tip: "Tip: turn on backup in the app, or write the key down somewhere safe.",
    codesTitle: "Save your backup codes", codesWhy: "If you lose or change your phone, sign in with one of these instead of the app code. Each works once. Print or write them down somewhere safe: Leap won't show them again.",
    download: "Download", print: "Print", savedContinue: "I saved them, continue", codesFile: "Leap backup codes",
    useBackup: "Use a backup code", lostPhone: "Lost your phone? Can't get a code",
    backupTitle: "Use a backup code", backupHint: "Type one of the 8-character backup codes you saved. It stops working once used.", backupLabel: "Backup code",
    backupBad: "Enter the 8 characters of a backup code.", backToCode: "Back to the app code",
    backupLeftAfter: "Signed in with a backup code. Backup codes left: {n}. Set up your new phone in your account's sign-in security.",
    helpTitle: "Ask Leap to reset two-step sign-in", helpHint: "We will call you on the phone number already on your account to check it is you, then reset it.",
    reasonLost: "My phone was lost or stolen", reasonNew: "I have a new phone", reasonApp: "I deleted the authenticator app",
    contact: "How to reach you (WeChat ID or phone)", send: "Send request", sending: "Sending…",
    sentTitle: "Request sent", sentText: "Leap will contact you on the number on your account during working hours (usually within a few hours). Once confirmed you get an email, then set up again on the new phone.",
    backToSignIn: "Back to sign in",
    secTitle: "Two-step sign-in", secOn: "On", secOff: "Off", secLeft: "Backup codes left: {n}", secLow: "Only a few backup codes left: make new ones.",
    makeNew: "Make new backup codes", makeNewHint: "Enter the 6-digit code from the app. You get 8 new codes and the old ones stop working.", make: "Make new codes",
    newPhone: "Move to a new phone", newPhoneHint: "Scan a new QR code with the new phone. The old phone stops working and you get new backup codes.", cancel: "Cancel", cont: "Continue",
  },
  zh: {
    codeTitle: "两步验证", codeHint: "打开您的身份验证器应用（腾讯身份验证器、Microsoft Authenticator 等），输入 Leap 的 6 位验证码。",
    code: "6 位验证码", verify: "验证", verifying: "验证中…", back: "使用其他账户",
    setupTitle: "开启两步验证", setupWhy: "商家账户必须开启两步验证。即使密码泄露，您的账户也依然安全。",
    step1: "1. 在手机上安装身份验证器应用：",
    appTencent: "腾讯身份验证器", appTencentWhere: "应用宝、华为应用市场、苹果 App Store", best: "推荐",
    appMs: "Microsoft Authenticator", appMsWhere: "联想、OPPO、三星应用商店，苹果 App Store",
    appGoogle: "Google Authenticator", appGoogleWhere: "仅限中国以外的手机（需要 Google Play）",
    step2: "2. 在应用中点击“+”或“添加令牌”，扫描此二维码：", manual: "无法扫描？在应用中输入此密钥：",
    copyKey: "复制密钥", copied: "已复制 ✓", phoneHint: "在本手机上操作？手机无法扫描自己的屏幕：点“复制密钥”，再粘贴到身份验证器应用中。",
    step3: "3. 输入应用显示的 6 位验证码：", turnOn: "开启", turningOn: "正在开启…", logout: "退出登录",
    loading: "正在生成二维码…", tryAgain: "重试", sixDigits: "请输入应用中的 6 位数字。",
    done: "两步验证已开启。今后登录时，输入密码后还需输入应用中的验证码。",
    tip: "建议：在应用中开启备份，或把这个密钥抄下来放在安全的地方。",
    codesTitle: "保存备用验证码", codesWhy: "手机丢失或更换时，用其中一个代替应用中的验证码登录。每个只能用一次。请打印或抄写下来，放在安全的地方——Leap 不会再次显示。",
    download: "下载", print: "打印", savedContinue: "我已保存，继续", codesFile: "Leap 备用验证码",
    useBackup: "使用备用验证码", lostPhone: "手机丢失？无法获取验证码",
    backupTitle: "使用备用验证码", backupHint: "输入您保存的 8 位备用验证码之一。用过后即失效。", backupLabel: "备用验证码",
    backupBad: "请输入 8 位备用验证码。", backToCode: "返回输入应用验证码",
    backupLeftAfter: "已用备用验证码登录。剩余备用验证码：{n} 个。请在账户的登录安全中设置新手机。",
    helpTitle: "请求重置两步验证", helpHint: "我们会通过您账户上已登记的电话联系您确认身份，然后重置。",
    reasonLost: "手机丢失或被盗", reasonNew: "换了新手机", reasonApp: "删除了验证器应用",
    contact: "怎么联系您（微信号或电话）", send: "发送请求", sending: "发送中…",
    sentTitle: "请求已发送", sentText: "Leap 会在工作时间内（通常几小时内）通过您账户上的电话联系您。确认后，您会收到邮件，然后用新手机重新设置。",
    backToSignIn: "返回登录",
    secTitle: "两步验证", secOn: "已开启", secOff: "未开启", secLeft: "剩余备用验证码：{n} 个", secLow: "备用验证码不多了：请生成新的。",
    makeNew: "生成新的备用验证码", makeNewHint: "输入应用中的 6 位验证码。您会得到 8 个新验证码，旧的将失效。", make: "生成",
    newPhone: "更换到新手机", newPhoneHint: "用新手机扫描新的二维码。旧手机将失效，并会生成新的备用验证码。", cancel: "取消", cont: "继续",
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

// patch-two-step-help: the apps that install in China (Tencent Authenticator first), backup codes, "Lost my phone".
const fill = (s, n) => String(s || "").replace("{n}", String(n));
const isPhone = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 719px)").matches;
const B = {
  app: { display: "flex", alignItems: "center", gap: 10, border: "1px solid #E4E6EA", borderRadius: 10, padding: "8px 10px", marginBottom: 6 },
  appIcon: (bg) => ({ width: 30, height: 30, borderRadius: 8, background: bg, color: "#fff", fontWeight: 800, fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }),
  best: { marginLeft: "auto", fontSize: 10.5, fontWeight: 800, background: "#DDF3E8", color: "#0E5C40", borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" },
  codes: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, margin: "8px 0 12px" },
  code: { fontFamily: "'JetBrains Mono', Consolas, monospace", fontWeight: 700, fontSize: 14, background: "#F5F6F8", borderRadius: 8, padding: "8px 6px", textAlign: "center", letterSpacing: "0.05em" },
  ghost: { padding: "9px 14px", borderRadius: 10, border: "1px solid #CFD4DB", background: "#fff", color: "#14171C", fontWeight: 700, fontSize: 13, cursor: "pointer", minHeight: 40 },
  tip: { background: "#FFF8E6", border: "1px solid #F3D58A", borderRadius: 10, padding: "9px 11px", fontSize: 12.5, color: "#14171C", lineHeight: 1.5, margin: "10px 0" },
  opt: (on) => ({ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${on ? "#0B3146" : "#E4E6EA"}`, boxShadow: on ? "inset 0 0 0 1px #0B3146" : "none", borderRadius: 10, padding: "9px 10px", marginBottom: 6, fontSize: 13, cursor: "pointer" }),
  text: { width: "100%", boxSizing: "border-box", padding: "11px 12px", borderRadius: 10, border: "1px solid #E4E6EA", fontSize: 14 },
  ok: { background: "#DDF3E8", color: "#0E5C40", borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.55, marginBottom: 12 },
};
const backupDigits = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
const showBackup = (v) => { const d = backupDigits(v); return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d; };

function AppList({ c }) {
  const apps = [["#1677FF", "T", c.appTencent, c.appTencentWhere, c.best], ["#0078D4", "M", c.appMs, c.appMsWhere, null], ["#5D6573", "G", c.appGoogle, c.appGoogleWhere, null]];
  return (
    <div data-testid="two-step-apps">
      {apps.map(([bg, letter, name, where, best]) => (
        <div key={letter} style={B.app}>
          <span aria-hidden="true" style={B.appIcon(bg)}>{letter}</span>
          <span style={{ minWidth: 0 }}><b style={{ display: "block", fontSize: 13 }}>{name}</b><span style={{ fontSize: 11.5, color: "#6B7280" }}>{where}</span></span>
          {best && <span style={B.best}>{best}</span>}
        </div>
      ))}
    </div>
  );
}

/** The 8 backup codes, shown once: download, print, then continue. */
export function BackupCodesList({ codes, c, onContinue }) {
  const text = `${c.codesFile}\n\n${codes.join("\n")}\n`;
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      const a = document.createElement("a"); a.href = url; a.download = "leap-backup-codes.txt"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { /* not possible here */ }
  };
  const print = () => {
    try {
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(`<pre style="font:16px monospace;padding:24px">${text.replace(/[<&]/g, (ch) => (ch === "<" ? "&lt;" : "&amp;"))}</pre>`);
      w.document.close(); w.focus(); w.print();
    } catch { /* not possible here */ }
  };
  return (
    <div data-testid="two-step-backup-codes">
      <div style={S.title}>{c.codesTitle}</div>
      <div style={S.hint}>{c.codesWhy}</div>
      <div style={B.codes}>{codes.map((code) => <span key={code} style={B.code}>{code}</span>)}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" onClick={download} style={B.ghost}>{c.download}</button>
        <button type="button" onClick={print} style={B.ghost}>{c.print}</button>
      </div>
      <button type="button" onClick={onContinue} style={S.btn(false)} data-testid="two-step-codes-saved">{c.savedContinue}</button>
    </div>
  );
}

/** After the right password: the code (or a backup code, or "Lost my phone"). onSuccess({ token, user }); onBack() returns to the password form. */
export function TwoStepCode({ userId, ticket, lang = "en", onSuccess, onBack }) {
  const c = COPY[lang] || COPY.en;
  const [view, setView] = useState("code");      // code | backup | help | sent | left
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [reason, setReason] = useState("lost");
  const [contact, setContact] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(null);
  const go = (v) => { setView(v); setError(null); setBusy(false); };
  const failed = (err) => {
    setBusy(false);
    if (err.code === "two_factor_ticket_invalid") { onBack(err.message); return; }
    setError(err.message);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (code.length !== 6) { setError(c.sixDigits); return; }
    setBusy(true); setError(null);
    try { onSuccess(await post("/auth/login/2fa", { userId, code, twoFactorToken: ticket })); } catch (err) { setCode(""); failed(err); }
  };
  const submitBackup = async (e) => {
    e.preventDefault();
    if (backupDigits(backup).length !== 8) { setError(c.backupBad); return; }
    setBusy(true); setError(null);
    try {
      const data = await post("/auth/login/2fa", { userId, backupCode: backupDigits(backup), twoFactorToken: ticket });
      setSignedIn(data); setView("left"); setBusy(false);
    } catch (err) { setBackup(""); failed(err); }
  };
  const submitHelp = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await post("/auth/login/2fa/help", { twoFactorToken: ticket, reason, contact }); go("sent"); } catch (err) { failed(err); }
  };
  const links = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
      <button type="button" onClick={() => go("backup")} style={S.link} data-testid="two-step-use-backup">{c.useBackup}</button>
      <button type="button" onClick={() => go("help")} style={S.link} data-testid="two-step-lost-phone">{c.lostPhone}</button>
      <button type="button" onClick={() => onBack(null)} style={S.link}>{c.back}</button>
    </div>
  );
  return (
    <div style={S.page}>
      {view === "code" && (
        <form onSubmit={submit} style={S.card} data-testid="two-step-code">
          <div style={S.title}>{c.codeTitle}</div>
          <div style={S.hint}>{c.codeHint}</div>
          <label htmlFor="two-step-code-input" style={S.label}>{c.code}</label>
          <input id="two-step-code-input" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(digits(e.target.value))} style={S.input} placeholder="••••••" />
          {error && <div style={S.error} role="alert">{error}</div>}
          <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.verifying : c.verify}</button>
          {links}
        </form>
      )}
      {view === "backup" && (
        <form onSubmit={submitBackup} style={S.card} data-testid="two-step-backup">
          <div style={S.title}>{c.backupTitle}</div>
          <div style={S.hint}>{c.backupHint}</div>
          <label htmlFor="two-step-backup-input" style={S.label}>{c.backupLabel}</label>
          <input id="two-step-backup-input" autoFocus autoCapitalize="characters" autoComplete="off" value={showBackup(backup)} onChange={(e) => setBackup(backupDigits(e.target.value))} style={{ ...S.input, letterSpacing: "0.15em" }} placeholder="XXXX-XXXX" />
          {error && <div style={S.error} role="alert">{error}</div>}
          <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.verifying : c.verify}</button>
          <div><button type="button" onClick={() => go("code")} style={S.link}>{c.backToCode}</button></div>
        </form>
      )}
      {view === "left" && signedIn && (
        <div style={S.card} data-testid="two-step-backup-left">
          <div style={S.title}>{c.backupTitle}</div>
          <div style={B.tip}>{fill(c.backupLeftAfter, signedIn.backupCodesLeft ?? 0)}</div>
          <button type="button" onClick={() => onSuccess(signedIn)} style={S.btn(false)}>{c.cont}</button>
        </div>
      )}
      {view === "help" && (
        <form onSubmit={submitHelp} style={S.card} data-testid="two-step-help">
          <div style={S.title}>{c.helpTitle}</div>
          <div style={S.hint}>{c.helpHint}</div>
          {[["lost", c.reasonLost], ["new_phone", c.reasonNew], ["app_deleted", c.reasonApp]].map(([id, label]) => (
            <label key={id} style={B.opt(reason === id)}>
              <input type="radio" name="two-step-reason" checked={reason === id} onChange={() => setReason(id)} /> {label}
            </label>
          ))}
          <label htmlFor="two-step-contact" style={{ ...S.label, marginTop: 10 }}>{c.contact}</label>
          <input id="two-step-contact" value={contact} onChange={(e) => setContact(e.target.value.slice(0, 120))} style={B.text} />
          {error && <div style={{ ...S.error, marginTop: 10 }} role="alert">{error}</div>}
          <button type="submit" disabled={busy} style={{ ...S.btn(busy), marginTop: 12 }}>{busy ? c.sending : c.send}</button>
          <div><button type="button" onClick={() => go("code")} style={S.link}>{c.backToCode}</button></div>
        </form>
      )}
      {view === "sent" && (
        <div style={S.card} data-testid="two-step-help-sent">
          <div style={S.title}>{c.sentTitle}</div>
          <div style={B.ok} role="status">✓ {c.sentText}</div>
          <button type="button" onClick={() => onBack(null)} style={B.ghost}>{c.backToSignIn}</button>
        </div>
      )}
    </div>
  );
}

/** Signed in but two-step sign-in must be turned on first (or, embedded, moving to a new phone). onDone() when it is on; onLogout() to leave. */
export function TwoStepSetup({ token, lang = "en", onDone, onLogout, embedded = false, onCancel = null }) {
  const c = COPY[lang] || COPY.en;
  const [setup, setSetup] = useState(null);       // { secret, qrCodeDataUrl }
  const [loadError, setLoadError] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState(null);
  const [copied, setCopied] = useState(false);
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
      const data = await post("/auth/2fa/confirm", { code }, token);
      if (Array.isArray(data.backupCodes) && data.backupCodes.length) setCodes(data.backupCodes); else onDone();
    } catch (err) {
      setBusy(false); setCode(""); setError(err.message);
    }
  };
  const copyKey = () => {
    if (!setup) return;
    const ok = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
    try { navigator.clipboard.writeText(setup.secret).then(ok, () => {}); } catch { /* the key can still be selected by hand */ }
  };
  const card = embedded ? { ...S.card, width: "100%", boxShadow: "none", border: "1px solid #E4E6EA" } : S.card;
  const body = codes ? (
    <div style={card}><BackupCodesList codes={codes} c={c} onContinue={() => onDone()} /></div>
  ) : (
    <form onSubmit={submit} style={card} data-testid="two-step-setup">
      <div style={S.title}>{embedded ? c.newPhone : c.setupTitle}</div>
      <div style={S.hint}>{embedded ? c.newPhoneHint : c.setupWhy}</div>
      <div style={S.step}>{c.step1}</div>
      <AppList c={c} />
      <div style={S.step}>{c.step2}</div>
      {loadError ? (
        <div style={S.error} role="alert">{loadError} <button type="button" onClick={start} style={{ ...S.link, marginTop: 0 }}>{c.tryAgain}</button></div>
      ) : !setup ? (
        <div style={S.hint}>{c.loading}</div>
      ) : (
        <>
          {isPhone() && <div style={B.tip}>{c.phoneHint}</div>}
          <div style={{ display: "flex", justifyContent: "center", margin: "6px 0 10px" }}>
            <img src={setup.qrCodeDataUrl} alt="QR code" width={180} height={180} style={{ border: "1px solid #E4E6EA", borderRadius: 10 }} />
          </div>
          <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 6 }}>{c.manual}</div>
          <div style={S.key}>{setup.secret}</div>
          <button type="button" onClick={copyKey} style={{ ...B.ghost, width: "100%", marginTop: 8 }} data-testid="two-step-copy-key">{copied ? c.copied : c.copyKey}</button>
          <div style={B.tip}>{c.tip}</div>
        </>
      )}
      <div style={S.step}>{c.step3}</div>
      <input aria-label={c.code} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(digits(e.target.value))} style={S.input} placeholder="••••••" />
      {error && <div style={S.error} role="alert">{error}</div>}
      <button type="submit" disabled={busy || !setup} style={S.btn(busy || !setup)}>{busy ? c.turningOn : c.turnOn}</button>
      {embedded ? (onCancel && <div><button type="button" onClick={onCancel} style={S.link}>{c.cancel}</button></div>)
        : <div><button type="button" onClick={onLogout} style={S.link}>{c.logout}</button></div>}
    </form>
  );
  return embedded ? body : <div style={S.page}>{body}</div>;
}

/** Account -> sign-in security: two-step on, backup codes left, make new codes, move to a new phone. */
export function TwoStepSecurityCard({ token, lang = "en" }) {
  const c = COPY[lang] || COPY.en;
  const [state, setState] = useState(null);      // { twoFactorEnabled, left }
  const [mode, setMode] = useState(null);         // null | "codes" | "phone"
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => {
    fetch(`${API_BASE_URL}/auth/2fa/backup-codes`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null)).then((d) => d && setState(d)).catch(() => {});
  };
  useEffect(load, [token]);      // eslint-disable-line react-hooks/exhaustive-deps
  const makeCodes = async (e) => {
    e.preventDefault();
    if (code.length !== 6) { setError(c.sixDigits); return; }
    setBusy(true); setError(null);
    try { const d = await post("/auth/2fa/backup-codes", { code }, token); setCodes(d.backupCodes); setBusy(false); } catch (err) { setBusy(false); setCode(""); setError(err.message); }
  };
  const finish = () => { setMode(null); setCodes(null); setCode(""); setError(null); load(); };
  if (!state) return null;
  const pill = (on) => ({ display: "inline-flex", fontSize: 12, fontWeight: 800, borderRadius: 999, padding: "3px 10px", background: on ? "#DDF3E8" : "#FEF3D0", color: on ? "#0E5C40" : "#8A5A00" });
  return (
    <div data-testid="two-step-security" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, fontFamily: "inherit" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <b style={{ fontSize: 15, color: "#0B3146" }}>{c.secTitle}</b>
        <span style={pill(state.twoFactorEnabled)}>{state.twoFactorEnabled ? `● ${c.secOn}` : `○ ${c.secOff}`}</span>
      </div>
      {state.twoFactorEnabled && !mode && (
        <>
          <div style={{ fontSize: 13 }}>{fill(c.secLeft, state.left)}</div>
          {state.left <= 2 && <div style={B.tip}>{c.secLow}</div>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setMode("codes")} style={B.ghost}>{c.makeNew}</button>
            <button type="button" onClick={() => setMode("phone")} style={B.ghost}>{c.newPhone}</button>
          </div>
        </>
      )}
      {mode === "codes" && (codes ? <BackupCodesList codes={codes} c={c} onContinue={finish} /> : (
        <form onSubmit={makeCodes} style={{ maxWidth: 380 }}>
          <div style={S.hint}>{c.makeNewHint}</div>
          <input aria-label={c.code} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(digits(e.target.value))} style={S.input} placeholder="••••••" />
          {error && <div style={S.error} role="alert">{error}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={busy} style={{ ...S.btn(busy), width: "auto", padding: "10px 18px" }}>{c.make}</button>
            <button type="button" onClick={finish} style={B.ghost}>{c.cancel}</button>
          </div>
        </form>
      ))}
      {mode === "phone" && <div style={{ maxWidth: 440 }}><TwoStepSetup token={token} lang={lang} embedded onDone={finish} onCancel={finish} /></div>}
    </div>
  );
}

/** True when this signed-in person must turn on two-step sign-in before using the portal. */
export const needsTwoStepSetup = (user) => Boolean(user && user.twoFactorSetupRequired && !user.twoFactorEnabled);
