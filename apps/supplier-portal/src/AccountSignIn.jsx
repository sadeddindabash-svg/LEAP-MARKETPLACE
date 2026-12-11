import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, X, Mail, KeyRound, CheckCircle2 } from "lucide-react";
import { C, useBodyFont } from "./theme";
import { API_BASE_URL, getStoredToken, saveToken } from "./auth";
import { useLang } from "./langContext";
import { tx, tt } from "./i18n";
import { useScreen } from "./responsive";

// patch-supplier-no-two-step: Settings > Account & sign-in (was "Sign-in security", which held two-step sign-in: suppliers no longer use it).
//   Sign-in email: shown, with "Change email": the new email and the current password, then the 6-digit code we email to the NEW address,
//   then done (the old address gets a notice). Services: POST /auth/me/email/code | resend | confirm.
//   Password: "Change password" (current, new, again; at least 12 characters). PATCH /auth/me/password.
// Both answer with a fresh sign-in for this device (kept with saveToken). A window on a computer, a full page on a phone.

async function call(method, path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || `Request failed (${res.status})`); err.code = data.code; err.triesLeft = data.triesLeft; throw err; }
  return data;
}

// The server's reasons, in the supplier's language
function reason(lang, err) {
  const say = {
    email_invalid: tx(lang, "请输入正确的邮箱。", "Please enter a valid email."),
    password_missing: tx(lang, "请输入当前密码。", "Please enter your current password."),
    password_wrong: tx(lang, "当前密码不正确。", "The current password is not right."),
    email_same: tx(lang, "这已经是您的邮箱。", "That is already your email."),
    email_taken: tx(lang, "这个邮箱已被其他账户使用。", "That email is already used by another account."),
    code_wait: tx(lang, "请等一分钟再重新发送验证码。", "Please wait a minute before asking for a new code."),
    code_expired: tx(lang, "验证码已过期，请重新发送。", "This code has expired. Ask for a new one."),
    code_too_many: tx(lang, "错误次数太多，请重新发送验证码。", "Too many wrong codes. Ask for a new one."),
    no_change_waiting: tx(lang, "请重新开始：输入新邮箱。", "Start again: enter the new email."),
    password_too_short: tx(lang, "密码至少需要 12 个字符。", "The password needs at least 12 characters."),
  }[err.code];
  if (err.code === "code_wrong") return `${tx(lang, "验证码不正确。", "This code is not right.")}${typeof err.triesLeft === "number" ? ` ${tx(lang, tt`还可以再试 ${err.triesLeft} 次。`, tt`${err.triesLeft} tries left.`)}` : ""}`;
  return say || err.message;
}

const input = { width: "100%", boxSizing: "border-box", height: 46, padding: "0 12px", borderRadius: 10, border: `1.5px solid ${C.line}`, fontSize: 15, fontFamily: "inherit", background: "#fff", color: C.ink };
const label = { display: "block", fontSize: 13, fontWeight: 700, color: C.ink, margin: "12px 0 5px" };
const gold = (busy) => ({ width: "100%", minHeight: 46, marginTop: 16, borderRadius: 10, border: "none", background: busy ? "#D1D5DB" : C.signal, color: "#0A3144", fontSize: 15, fontWeight: 800, cursor: busy ? "default" : "pointer", fontFamily: "inherit" });
const linkBtn = { background: "none", border: "none", padding: 0, marginTop: 12, color: C.navy, fontSize: 13.5, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" };
const errorBox = { background: "#FBE7E5", color: "#C0362C", fontSize: 13, padding: "9px 11px", borderRadius: 8, marginTop: 12 };

/** A window on a computer, a full page with a back arrow on a phone (as Edit payout account). */
function Shell({ title, onClose, children }) {
  const font = useBodyFont();
  const phone = useScreen() === "phone";
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return createPortal(
    <div data-testid="account-window" data-account-window={phone ? "phone" : "window"} role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (!phone && e.target === e.currentTarget) onClose(); }}
      style={phone ? { ...font, position: "fixed", inset: 0, zIndex: 1200, background: C.canvas, display: "flex", flexDirection: "column", color: C.ink }
        : { ...font, position: "fixed", inset: 0, zIndex: 1200, background: "rgba(7,32,47,0.45)", display: "grid", placeItems: "center", padding: 16, color: C.ink }}>
      <style>{"[data-account-window=phone] input { font-size: 16px !important; }"}</style>
      <div style={phone ? { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } : { width: 460, maxWidth: "100%", maxHeight: "calc(100vh - 32px)", display: "flex", flexDirection: "column", background: "#fff", borderRadius: 16, overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.35)" }}>
        {phone ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 12px", background: "#fff", borderBottom: `1px solid ${C.line}` }}>
            <button type="button" aria-label="Back" onClick={onClose} style={{ width: 36, height: 36, border: "none", background: "none", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><ChevronLeft size={22} color={C.ink} /></button>
            <b style={{ fontSize: 18, fontWeight: 900 }}>{title}</b>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff" }}>
            <b style={{ fontSize: 16 }}>{title}</b>
            <button type="button" aria-label="Close" onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}><X size={18} color="#fff" /></button>
          </div>
        )}
        <div style={{ padding: "18px 20px 22px", overflowY: "auto", flex: 1, background: phone ? C.canvas : "#fff" }}>{children}</div>
      </div>
    </div>,
    document.body
  );
}

function ChangeEmail({ current, onClose, onChanged }) {
  const { lang } = useLang();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [minutes, setMinutes] = useState(15);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [, setTick] = useState(0);
  useEffect(() => { if (step !== 2) return undefined; const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, [step]);
  const waitLeft = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));

  const sendCode = async (e) => {
    e.preventDefault(); setError(null); setBusy(true);
    try {
      const d = await call("POST", "/auth/me/email/code", { newEmail: email, currentPassword: password, lang });
      setSentTo(d.sentTo); setMinutes(d.minutes || 15); setStep(2); setCode(""); setWaitUntil(Date.now() + 60000);
    } catch (err) { setError(reason(lang, err)); }
    setBusy(false);
  };
  const resend = async () => {
    setError(null); setNote(null);
    try { await call("POST", "/auth/me/email/resend"); setNote(tx(lang, "已发送新的验证码。", "A new code is on its way.")); setWaitUntil(Date.now() + 60000); } catch (err) { setError(reason(lang, err)); }
  };
  const confirm = async (e) => {
    e.preventDefault(); setError(null); setNote(null); setBusy(true);
    try {
      const d = await call("POST", "/auth/me/email/confirm", { code });
      if (d.token) saveToken(d.token);
      setStep(3); onChanged(d.email);
    } catch (err) { setError(reason(lang, err)); }
    setBusy(false);
  };

  return (
    <Shell title={tx(lang, "更换邮箱", "Change email")} onClose={onClose}>
      {step === 1 && (
        <form onSubmit={sendCode} data-testid="email-step-1">
          <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.5 }}>{tx(lang, tt`现在的邮箱：${current}。我们会把验证码发到新邮箱，确认邮箱是对的。`, tt`Your email now: ${current}. We send a code to the new email to make sure it is right.`)}</div>
          <label style={label} htmlFor="ce-new">{tx(lang, "新邮箱", "New email")}</label>
          <input id="ce-new" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
          <label style={label} htmlFor="ce-pw">{tx(lang, "当前密码", "Current password")}</label>
          <input id="ce-pw" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={input} />
          {error && <div role="alert" style={errorBox}>{error}</div>}
          <button type="submit" disabled={busy} style={gold(busy)}>{busy ? tx(lang, "正在发送…", "Sending…") : tx(lang, "发送验证码", "Send code")}</button>
        </form>
      )}
      {step === 2 && (
        <form onSubmit={confirm} data-testid="email-step-2">
          <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.5 }}>{tx(lang, tt`我们已向 ${sentTo} 发送 6 位验证码，${minutes} 分钟内有效。请查看收件箱和垃圾邮件。`, tt`We sent a 6-digit code to ${sentTo}. It works for ${minutes} minutes. Look in the inbox and in spam.`)}</div>
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" aria-label={tx(lang, "验证码", "Code")} autoFocus
            style={{ ...input, height: 56, marginTop: 14, fontSize: 26, letterSpacing: 10, textAlign: "center", fontWeight: 800 }} />
          {error && <div role="alert" style={errorBox}>{error}</div>}
          {note && <div role="status" style={{ ...errorBox, background: "#E3F4EC", color: "#13714B" }}>{note}</div>}
          <button type="submit" disabled={busy || code.length !== 6} style={gold(busy || code.length !== 6)}>{busy ? tx(lang, "正在确认…", "Confirming…") : tx(lang, "确认更换", "Confirm")}</button>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
            {waitLeft > 0 ? <span style={{ marginTop: 12, fontSize: 13, color: C.muted }}>{tx(lang, tt`${waitLeft} 秒后可重新发送`, tt`New code possible in ${waitLeft} s`)}</span>
              : <button type="button" onClick={resend} style={linkBtn}>{tx(lang, "重新发送验证码", "Send a new code")}</button>}
            <button type="button" onClick={() => { setStep(1); setError(null); setNote(null); }} style={linkBtn}>{tx(lang, "邮箱填错了？返回修改", "Wrong email? Go back")}</button>
          </div>
        </form>
      )}
      {step === 3 && (
        <div data-testid="email-step-3" style={{ textAlign: "center", padding: "8px 0" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#E3F4EC", display: "grid", placeItems: "center", margin: "4px auto 10px" }}><CheckCircle2 size={34} color="#1E9E5A" /></div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{tx(lang, "邮箱已更换", "Email changed")}</div>
          <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, marginTop: 6 }}>{tx(lang, tt`以后请用 ${sentTo} 登录。订单和结算邮件也会发到这里。旧邮箱会收到一封通知。`, tt`Sign in with ${sentTo} from now on. Order and payout emails go there too. Your old email gets a notice.`)}</div>
          <button type="button" onClick={() => window.location.reload()} style={gold(false)}>{tx(lang, "完成", "Done")}</button>
        </div>
      )}
    </Shell>
  );
}

function ChangePassword({ onClose }) {
  const { lang } = useLang();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(null);
    if (next.length < 12) return setError(tx(lang, "密码至少需要 12 个字符。", "The password needs at least 12 characters."));
    if (next !== again) return setError(tx(lang, "两次输入的新密码不一致。", "The two new passwords are not the same."));
    if (next === current) return setError(tx(lang, "新密码不能与当前密码相同。", "Choose a password different from the current one."));
    setBusy(true);
    try { const d = await call("PATCH", "/auth/me/password", { currentPassword: current, newPassword: next }); if (d.token) saveToken(d.token); setDone(true); }
    catch (err) { setError(err.code ? reason(lang, err) : /current password/i.test(err.message) ? tx(lang, "当前密码不正确。", "The current password is not right.") : err.message); }
    setBusy(false);
  };
  return (
    <Shell title={tx(lang, "修改密码", "Change password")} onClose={onClose}>
      {done ? (
        <div style={{ textAlign: "center", padding: "8px 0" }} data-testid="password-done">
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#E3F4EC", display: "grid", placeItems: "center", margin: "4px auto 10px" }}><CheckCircle2 size={34} color="#1E9E5A" /></div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{tx(lang, "密码已修改", "Password changed")}</div>
          <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, marginTop: 6 }}>{tx(lang, "其他设备上的登录已退出，需要用新密码重新登录。", "You are signed out on other devices; sign in there with the new password.")}</div>
          <button type="button" onClick={onClose} style={gold(false)}>{tx(lang, "完成", "Done")}</button>
        </div>
      ) : (
        <form onSubmit={submit} data-testid="password-form">
          <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.5 }}>{tx(lang, "至少 12 个字符，只有您知道。", "At least 12 characters, one only you know.")}</div>
          <label style={label} htmlFor="cp-cur">{tx(lang, "当前密码", "Current password")}</label>
          <input id="cp-cur" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} style={input} />
          <label style={label} htmlFor="cp-new">{tx(lang, "新密码", "New password")}</label>
          <input id="cp-new" type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} style={input} />
          <label style={label} htmlFor="cp-again">{tx(lang, "再次输入新密码", "New password again")}</label>
          <input id="cp-again" type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} style={input} />
          {error && <div role="alert" style={errorBox}>{error}</div>}
          <button type="submit" disabled={busy} style={gold(busy)}>{busy ? tx(lang, "正在保存…", "Saving…") : tx(lang, "保存密码", "Save password")}</button>
        </form>
      )}
    </Shell>
  );
}

function Row({ icon: Icon, title, value, chip, note, button, onClick, testid }) {
  return (
    <div data-testid={testid} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "16px 18px", borderBottom: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", minWidth: 0, flex: "1 1 240px" }}>
        <span style={{ width: 38, height: 38, borderRadius: 10, background: "#EEF2F6", display: "grid", placeItems: "center", flexShrink: 0 }}><Icon size={18} color={C.navy} /></span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: C.muted }}>{title}</div>
          <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, overflowWrap: "anywhere" }}>{value}{chip && <span style={{ display: "inline-block", marginInlineStart: 8, fontSize: 11.5, fontWeight: 800, color: "#13714B", background: "#E3F4EC", borderRadius: 999, padding: "2px 9px", verticalAlign: 2 }}>{chip}</span>}</div>
          {note && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>{note}</div>}
        </div>
      </div>
      <button type="button" onClick={onClick} style={{ minHeight: 42, padding: "0 16px", borderRadius: 10, border: "none", background: C.signal, color: "#0A3144", fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{button}</button>
    </div>
  );
}

export default function AccountSignIn() {
  const { lang } = useLang();
  const [email, setEmail] = useState(null);
  const [open, setOpen] = useState(null);      // null | "email" | "password"
  useEffect(() => {
    let live = true;
    call("GET", "/auth/me").then((me) => { if (live) setEmail(me.email || ""); }).catch(() => { if (live) setEmail(""); });
    return () => { live = false; };
  }, []);
  return (
    <div data-testid="account-sign-in">
      <Row testid="account-email" icon={Mail} title={tx(lang, "登录邮箱", "Sign-in email")} value={email === null ? "…" : email} chip={email ? tx(lang, "已验证", "Verified") : null}
        note={tx(lang, "订单、结算和通知都发到这个邮箱。", "Orders, payouts and notices are sent to this email.")} button={tx(lang, "更换邮箱", "Change email")} onClick={() => setOpen("email")} />
      <Row testid="account-password" icon={KeyRound} title={tx(lang, "密码", "Password")} value="••••••••••••" button={tx(lang, "修改密码", "Change password")} onClick={() => setOpen("password")} />
      <div style={{ padding: "12px 18px 16px", fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>{tx(lang, "您用邮箱和密码登录，不需要两步验证。请不要把密码告诉别人。", "You sign in with your email and password; no two-step sign-in is needed. Never share your password.")}</div>
      {open === "email" && <ChangeEmail current={email || ""} onClose={() => setOpen(null)} onChanged={(e) => setEmail(e)} />}
      {open === "password" && <ChangePassword onClose={() => setOpen(null)} />}
    </div>
  );
}
