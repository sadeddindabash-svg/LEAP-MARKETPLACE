// patch-supplier-join-invite: the page a supplier sees after scanning the invitation QR code (supplier.leapautoparts.com/?join=1).
// It says exactly what the invitation picture says: the greeting, the 12 brand logos and "50+", the six ways we work,
// "opening for buyer orders in early 2027", then "Sign up" (the sign-up page) or "I already have an account" (the login page).
// Chinese first; English with the language button. One phone screen, no scrolling. No outside fonts, images or services.
import React from "react";
import { useLang } from "./langContext";
import JOIN_BRAND_LOGOS from "./joinBrandLogos";

const NAVY = "#0B3146", DEEP = "#07202F", SOFT = "#1F5574", GOLD = "#F9B317", INK = "#14171C", MUTED = "#4A525E", GREEN = "#1E9E5A";
const TEXT = {
  zh: {
    title1: "诚邀贵公司成为", title2: "LEAP 供应商",
    hello: [["您好，这里是 ", false], ["LEAP Auto Parts", true], ["，面向全球市场的中国汽车配件平台，覆盖 ", false], ["50 多个中国汽车品牌", true], ["，买家遍布世界各地。", false]],
    brands: "品牌",
    points: [
      ["无需备货", "有订单才发货，只送该订单的配件到广州质检仓库。"],
      ["先收款，后送货", "您接单后，我们先付人民币到您的银行账户或支付宝。"],
      ["订单一目了然", "后台可查看每笔订单的金额、状态和每笔付款。"],
      ["中英文书面协议", "付款、退货和费用都写进《供应商协议》。"],
      ["一切由您掌控", "自定价格、库存、假期；可拒单；可随时终止。"],
      ["免费加入", "加入免费，无订阅费用。"],
    ],
    launch: "2027 年初正式开放买家下单", launchSub: "现在注册上架，上线第一天就有买家看到您的产品。",
    signUp: "立即注册", login: "已有账号？登录",
  },
  en: {
    title1: "You are invited to", title2: "supply LEAP",
    hello: [["Hello from ", false], ["LEAP Auto Parts", true], [": Chinese auto parts for buyers worldwide, ", false], ["50+ Chinese brands", true], [".", false]],
    brands: "brands",
    points: [
      ["No stock up front", "Send only accepted orders to our Guangzhou warehouse."],
      ["Paid before you deliver", "We pay you first, in RMB, to your bank or Alipay."],
      ["Every order visible", "See every order and every payment."],
      ["Written agreement", "Chinese and English, all terms in writing."],
      ["You stay in control", "Your prices and stock. Refuse or stop any time."],
      ["Free to join", "No subscription fee."],
    ],
    launch: "Opening for orders in early 2027", launchSub: "Join now, so buyers see your products from day one.",
    signUp: "Sign up now", login: "I already have an account",
  },
};

export default function JoinWelcome({ onSignUp, onLogin }) {
  const { lang, toggle, setLang } = useLang();
  const flip = () => { if (setLang) setLang(lang === "zh" ? "en" : "zh"); else toggle(); };
  const zh = lang === "zh";
  const t = zh ? TEXT.zh : TEXT.en;
  const font = { fontFamily: zh ? "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif" : "'Inter', system-ui, sans-serif" };
  // one phone screen, no scrolling: the sizes follow the screen height (vh), smallest on short phones
  const v = (min, vh, max) => `clamp(${min}px, ${vh}vh, ${max}px)`;
  const circle = { width: "100%", maxWidth: v(34, 5.4, 50), aspectRatio: "1 / 1", borderRadius: "50%", background: "#fff", border: "1.5px solid #E4E6EA", boxShadow: "0 2px 6px rgba(11,49,70,0.08)", display: "grid", placeItems: "center", overflow: "hidden", boxSizing: "border-box" };
  return (
    <div data-testid="join-welcome" style={{ ...font, height: "100dvh", minHeight: 540, display: "flex", flexDirection: "column", background: "#F4F6F8", color: INK, overflow: "hidden" }}>
      <div style={{ background: `linear-gradient(135deg, ${DEEP} 0%, ${NAVY} 55%, ${SOFT} 100%)`, color: "#fff", padding: `${v(10, 2, 20)} 16px ${v(34, 6, 54)}`, flex: "none" }}>
        <div style={{ maxWidth: 560, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <img src="/brand/leap-logo-animated.svg" alt="" style={{ display: "block", flex: "none", width: v(32, 4.8, 44), height: v(32, 4.8, 44) }} />
              <span style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: "0.16em", color: GOLD }}>LEAP AUTO PARTS</span>
            </span>
            <button type="button" onClick={flip} data-testid="join-lang" style={{ ...font, height: 28, padding: "0 11px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{zh ? "English" : "中文"}</button>
          </div>
          <h1 style={{ fontSize: v(21, 3.4, 30), lineHeight: 1.18, fontWeight: 900, margin: `${v(6, 1.4, 14)} 0 0` }}>{t.title1}<br /><span style={{ color: GOLD }}>{t.title2}</span></h1>
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, width: "100%", maxWidth: 560, margin: `calc(-1 * ${v(26, 4.6, 40)}) auto 0`, padding: `0 12px ${v(8, 1.6, 18)}`, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <div style={{ background: "#fff", borderRadius: 16, padding: `${v(10, 1.7, 18)} 14px`, boxShadow: "0 12px 30px rgba(11,49,70,0.14)", flex: "none" }}>
          <p style={{ fontSize: v(12.5, 1.75, 15.5), lineHeight: 1.55, margin: 0 }}>
            {t.hello.map(([s, strong], i) => (strong ? <b key={i} style={{ color: NAVY }}>{s}</b> : <span key={i}>{s}</span>))}
          </p>
          <div data-testid="join-brand-logos" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: `${v(4, 0.8, 8)} 4px`, justifyItems: "center", marginTop: v(8, 1.3, 14) }}>
            {JOIN_BRAND_LOGOS.map((b) => (
              <span key={b.key} title={zh ? b.zh : b.en} style={circle}>
                <img src={b.src} alt={zh ? b.zh : b.en} style={{ width: "76%", height: "76%", objectFit: "contain", display: "block" }} />
              </span>
            ))}
            <span style={{ ...circle, background: GOLD, border: `1.5px solid ${GOLD}`, color: NAVY, lineHeight: 1, textAlign: "center" }}>
              <span><b style={{ display: "block", fontSize: v(12, 1.8, 16), fontWeight: 900 }}>50+</b><span style={{ display: "block", fontSize: 8.5, fontWeight: 800, marginTop: 1 }}>{t.brands}</span></span>
            </span>
          </div>
        </div>
        <div data-testid="join-points" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: v(5, 0.9, 9), marginTop: v(7, 1.2, 12), flex: "none" }}>
          {t.points.map(([h, s]) => (
            <div key={h} style={{ background: "#fff", borderRadius: 12, padding: `${v(6, 1.1, 11)} 9px`, display: "flex", gap: 7, boxShadow: "0 4px 12px rgba(11,49,70,0.06)", minWidth: 0 }}>
              <span style={{ flex: "none", width: 18, height: 18, borderRadius: "50%", background: GREEN, color: "#fff", fontSize: 11, fontWeight: 900, display: "grid", placeItems: "center", marginTop: 1 }}>✓</span>
              <span style={{ minWidth: 0 }}>
                <b style={{ display: "block", fontSize: v(12, 1.7, 14.5), lineHeight: 1.25, color: NAVY }}>{h}</b>
                <span style={{ display: "block", fontSize: v(10, 1.4, 12), lineHeight: 1.38, color: MUTED, marginTop: 2 }}>{s}</span>
              </span>
            </div>
          ))}
        </div>
        <div data-testid="join-launch" style={{ marginTop: v(7, 1.2, 12), background: GOLD, color: NAVY, borderRadius: 12, padding: `${v(6, 1.1, 11)} 12px`, display: "flex", alignItems: "center", gap: 10, flex: "none" }}>
          <span style={{ fontSize: v(18, 2.8, 26), lineHeight: 1 }}>🚀</span>
          <span style={{ minWidth: 0 }}>
            <b style={{ display: "block", fontSize: v(13, 1.95, 17), fontWeight: 900, lineHeight: 1.25 }}>{t.launch}</b>
            <span style={{ display: "block", fontSize: v(10, 1.4, 12), fontWeight: 600, lineHeight: 1.35, marginTop: 1 }}>{t.launchSub}</span>
          </span>
        </div>
        <div style={{ flex: 1, minHeight: 6 }} />
        <button type="button" data-testid="join-signup" onClick={onSignUp}
          style={{ ...font, width: "100%", height: v(42, 6, 54), flex: "none", borderRadius: 14, border: "none", background: NAVY, color: "#fff", fontSize: 16, fontWeight: 900, cursor: "pointer", boxShadow: "0 6px 16px rgba(11,49,70,0.3)" }}>{t.signUp}</button>
        <button type="button" data-testid="join-login" onClick={onLogin}
          style={{ ...font, width: "100%", height: v(36, 5, 46), flex: "none", marginTop: 7, borderRadius: 14, border: `1.5px solid ${NAVY}`, background: "transparent", color: NAVY, fontSize: 14.5, fontWeight: 800, cursor: "pointer" }}>{t.login}</button>
      </div>
    </div>
  );
}
