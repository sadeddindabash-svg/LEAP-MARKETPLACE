import React, { useEffect, useState } from "react";
import { C, SHADOW, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken } from "./auth";

// patch-supplier-devices (migration 177): the portal works everywhere, but adding products, bulk upload, documents and finance are easier on a
// computer. On a phone or tablet the supplier sees a gold card on the dashboard (it never blocks; "Not now" hides it for 7 days) and a one-line
// tip on the heavy pages, with "Send me the link" (an email to their own address, or copy the link). Each browser session tells Leap which kind
// of device it is (Suppliers > Devices in the admin portal).
const say = (lang, zh, en, tr, ar) => ({ zh, en, tr, ar }[lang] || en);
const SNOOZE_KEY = "leap_supplier_pc_nudge_until";
const PING_KEY = "leap_supplier_device_pinged";

/** "phone" | "tablet" | "computer". A narrow window on a laptop is still a computer (it has a mouse). */
export function deviceKind() {
  if (typeof navigator === "undefined" || typeof window === "undefined") return "computer";
  const ua = navigator.userAgent || "";
  const uaMobile = navigator.userAgentData && navigator.userAgentData.mobile;
  if (/iPhone|iPod|Windows Phone|Android.*Mobile|Mobile.*Firefox|Opera Mini|IEMobile/i.test(ua) || uaMobile === true) return "phone";
  if (/iPad|Tablet|Android|Silk|Kindle|PlayBook/i.test(ua)) return "tablet";
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return "tablet";      // an iPad in Safari says it is a Mac
  const mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };
  if (mq("(pointer: coarse)") && !mq("(any-pointer: fine)")) return Math.min(window.screen.width, window.screen.height) < 600 ? "phone" : "tablet";
  return "computer";
}

/** Once per browser session: tells Leap which kind of device this is. Best-effort, never shown. */
export function useDevicePing() {
  useEffect(() => {
    try { if (sessionStorage.getItem(PING_KEY)) return; sessionStorage.setItem(PING_KEY, "1"); } catch { /* storage off: still send once per load */ }
    fetch(`${API_BASE_URL}/supplier-devices/me/ping`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}`, "Content-Type": "application/json" }, body: JSON.stringify({ kind: deviceKind() }) }).catch(() => {});
  }, []);
}

const portalLink = () => { try { return `${window.location.origin}/`; } catch { return ""; } };

function LinkSheet({ onClose }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const [state, setState] = useState(null);      // null | "sending" | { sent } | { copied } | { error }
  const email = async () => {
    setState("sending");
    try {
      const r = await fetch(`${API_BASE_URL}/supplier-devices/me/send-link`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}` } });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || `Error ${r.status}`);
      setState({ sent: b.sentTo });
    } catch (e) { setState({ error: e.message }); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(portalLink()); setState({ copied: true }); } catch { setState({ error: portalLink() }); }
  };
  const opt = { ...font, display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "start", border: `1px solid ${C.line}`, borderRadius: 12, padding: "12px 14px", background: "#fff", color: C.navy, fontSize: 14, fontWeight: 800, cursor: "pointer", marginBottom: 8 };
  return (
    <div role="dialog" aria-modal="true" data-testid="pc-link-sheet" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(7,32,47,0.45)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 520, background: "#fff", borderRadius: "20px 20px 0 0", padding: "18px 18px calc(18px + env(safe-area-inset-bottom))", boxShadow: "0 -10px 30px rgba(0,0,0,0.2)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ ...font, fontSize: 17, fontWeight: 800, color: C.navy, flex: 1 }}>{say(lang, "在电脑上打开 Leap", "Open Leap on your computer", "Leap’i bilgisayarınızda açın", "افتح Leap على حاسوبك")}</span>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", fontSize: 22, color: C.navy, cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ ...font, fontSize: 13, color: "#5B6470", marginBottom: 14 }}>{say(lang, "我们把门户链接发给您，在笔记本或台式电脑上打开。", "We send you the portal link. Open it on your laptop or PC.", "Portal bağlantısını size gönderiyoruz. Dizüstü veya masaüstü bilgisayarınızda açın.", "نرسل لك رابط البوابة. افتحه على حاسوبك المحمول أو المكتبي.")}</div>
        <button type="button" data-testid="pc-link-email" onClick={email} disabled={state === "sending"} style={opt}><span aria-hidden style={{ fontSize: 18 }}>✉️</span>{state === "sending" ? say(lang, "正在发送…", "Sending…", "Gönderiliyor…", "جارٍ الإرسال…") : say(lang, "发到我的邮箱", "Email it to me", "Bana e-posta ile gönder", "أرسله إلى بريدي")}</button>
        <button type="button" data-testid="pc-link-copy" onClick={copy} style={opt}><span aria-hidden style={{ fontSize: 18 }}>🔗</span>{say(lang, "复制链接", "Copy the link", "Bağlantıyı kopyala", "انسخ الرابط")}</button>
        {state && state.sent && <div data-testid="pc-link-sent" style={{ ...font, background: C.gaugeBg, color: C.gaugeInk, borderRadius: 10, padding: "9px 12px", fontSize: 13, fontWeight: 700 }}>✓ {say(lang, `已发送到 ${state.sent}，请在电脑上查收。`, `Sent to ${state.sent}. Check your email on the computer.`, `${state.sent} adresine gönderildi. E-postanızı bilgisayarda kontrol edin.`, `أُرسل إلى ${state.sent}. افتح بريدك على الحاسوب.`)}</div>}
        {state && state.copied && <div style={{ ...font, background: C.gaugeBg, color: C.gaugeInk, borderRadius: 10, padding: "9px 12px", fontSize: 13, fontWeight: 700 }}>✓ {say(lang, "链接已复制", "Link copied", "Bağlantı kopyalandı", "تم نسخ الرابط")}</div>}
        {state && state.error && <div style={{ ...font, background: C.redBg, color: C.redInk, borderRadius: 10, padding: "9px 12px", fontSize: 13, fontWeight: 700, wordBreak: "break-all" }}>{state.error}</div>}
      </div>
    </div>
  );
}

const snoozed = () => { try { return Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now(); } catch { return false; } };

/** The gold card on the dashboard (phones and tablets only). */
export function DeviceNudge() {
  const { lang } = useLang();
  const font = useBodyFont();
  const [hidden, setHidden] = useState(() => deviceKind() === "computer" || snoozed());
  const [sheet, setSheet] = useState(false);
  if (hidden) return null;
  const later = () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 7 * 86400000)); } catch { /* not kept: hidden for now */ } setHidden(true); };
  return (
    <div data-testid="pc-nudge" style={{ position: "relative", background: C.goldTint, border: "1px solid #F3D88C", borderRadius: 13, padding: "14px 44px 14px 16px", boxShadow: SHADOW.card }}>
      <button type="button" onClick={later} aria-label="Close" style={{ position: "absolute", insetInlineEnd: 10, top: 8, border: "none", background: "none", fontSize: 20, color: C.amberInk, cursor: "pointer", lineHeight: 1 }}>×</button>
      <div style={{ ...font, fontSize: 15, fontWeight: 800, color: C.navy, marginBottom: 3 }}>💻 {say(lang, "在电脑上更快", "Faster on a computer", "Bilgisayarda daha hızlı", "أسرع على الحاسوب")}</div>
      <div style={{ ...font, fontSize: 13, color: "#5B4A1D", marginBottom: 10, lineHeight: 1.5 }}>{say(lang,
        "在笔记本或台式电脑上，添加产品、批量上传 (Excel) 和提交资料要方便得多。其他功能在这里都能正常使用。",
        "Adding products, bulk upload (Excel) and your documents are much easier on a laptop or PC. Everything else works fine here.",
        "Ürün eklemek, toplu yükleme (Excel) ve belgeleriniz dizüstü veya masaüstü bilgisayarda çok daha kolay. Diğer her şey burada sorunsuz çalışır.",
        "إضافة المنتجات والرفع الجماعي (Excel) والمستندات أسهل بكثير على الحاسوب. كل شيء آخر يعمل هنا بشكل جيد.")}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" data-testid="pc-nudge-send" onClick={() => setSheet(true)} style={{ ...font, height: 36, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.signalDark}`, background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{say(lang, "把链接发给我", "Send me the link", "Bağlantıyı bana gönder", "أرسل لي الرابط")}</button>
        <button type="button" data-testid="pc-nudge-later" onClick={later} style={{ ...font, height: 36, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.navy, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{say(lang, "以后再说", "Not now", "Şimdi değil", "ليس الآن")}</button>
      </div>
      {sheet && <LinkSheet onClose={() => setSheet(false)} />}
    </div>
  );
}

/** The one-line tip on the heavy pages (Add product, Bulk upload, Verification documents, Finance), phones and tablets only. */
export function DeviceTip({ style }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const [sheet, setSheet] = useState(false);
  const [kind] = useState(deviceKind);
  if (kind === "computer") return null;
  return (
    <div data-testid="pc-tip" style={{ ...font, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: C.torqueBg, color: C.torqueInk, borderRadius: 10, padding: "9px 12px", fontSize: 13, fontWeight: 600, ...style }}>
      <span aria-hidden>💡</span>
      <span style={{ flex: "1 1 180px" }}>{say(lang, "这个页面在电脑上更好用", "This page is easier on a computer", "Bu sayfa bilgisayarda daha kolay", "هذه الصفحة أسهل على الحاسوب")}</span>
      <button type="button" data-testid="pc-tip-send" onClick={() => setSheet(true)} style={{ ...font, border: "none", background: "none", padding: 0, color: C.torqueInk, fontSize: 13, fontWeight: 800, textDecoration: "underline", cursor: "pointer", whiteSpace: "nowrap" }}>{say(lang, "发送链接", "Send link", "Bağlantı gönder", "أرسل الرابط")}</button>
      {sheet && <LinkSheet onClose={() => setSheet(false)} />}
    </div>
  );
}
