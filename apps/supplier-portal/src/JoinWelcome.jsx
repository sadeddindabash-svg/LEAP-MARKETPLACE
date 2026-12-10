// patch-supplier-join-welcome: the page a supplier sees after scanning the invitation QR code (supplier.leapautoparts.com/?join=1):
// LEAP's greeting first, then "Sign up" (the sign-up page) or "I already have an account" (the login page).
// Chinese first; English with the language button. No outside fonts, images or services (works in China and inside WeChat).
import React from "react";
import { useLang } from "./langContext";

const NAVY = "#0B3146", DEEP = "#07202F", SOFT = "#1F5574", GOLD = "#F9B317", INK = "#14171C", MUTED = "#636B78";
const TEXT = {
  zh: {
    title1: "诚邀您成为", title2: "创始供应商",
    hello: "您好！",
    body: [
      ["LEAP Auto Parts", true], [" 是面向全球市场的中国汽车配件平台，覆盖长安、哈弗、奇瑞/捷途、名爵、吉利等 ", false], ["50多个汽车品牌", true],
      ["。您只需在平台上架产品，并把货送到我们在", false], ["中国广州的仓库", true], ["；出口、质检、运输、收款和退货都由我们负责。", false],
      ["前30家供应商", true], ["可享受“创始供应商”待遇。注册只需10分钟。", false],
    ],
    brands: ["长安", "哈弗", "奇瑞/捷途", "名爵", "吉利", "50+ 品牌"],
    steps: [["上架产品", "在平台上添加您的配件"], ["送货到广州仓库", "订单确认后送到我们的仓库"], ["其余由我们负责", "出口、质检、运输、收款和退货"]],
    signUp: "立即注册（10分钟）", login: "已有账号？登录",
  },
  en: {
    title1: "Become a", title2: "founding supplier",
    hello: "Hello! ",
    body: [
      ["LEAP Auto Parts", true], [" is a Chinese auto parts platform for the global market, covering ", false], ["more than 50 car brands", true],
      [", including Changan, Haval, Chery/Jetour, MG and Geely. You list your parts and deliver them to our ", false], ["warehouse in Guangzhou, China", true],
      ["; we handle export, inspection, shipping, payment and returns. ", false], ["The first 30 suppliers", true], [" get founding-supplier terms. Sign-up takes only 10 minutes.", false],
    ],
    brands: ["Changan", "Haval", "Chery/Jetour", "MG", "Geely", "50+ brands"],
    steps: [["List your parts", "Add your parts on the platform"], ["Deliver to Guangzhou", "Bring each order to our warehouse"], ["We do the rest", "Export, inspection, shipping, payment, returns"]],
    signUp: "Sign up now (10 minutes)", login: "I already have an account",
  },
};

export default function JoinWelcome({ onSignUp, onLogin }) {
  const { lang, toggle, setLang } = useLang();
  const flip = () => { if (setLang) setLang(lang === "zh" ? "en" : "zh"); else toggle(); };
  const t = lang === "zh" ? TEXT.zh : TEXT.en;
  const font = { fontFamily: lang === "zh" ? "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif" : "'Inter', system-ui, sans-serif" };
  return (
    <div data-testid="join-welcome" style={{ ...font, minHeight: "100vh", background: "#F4F6F8", color: INK }}>
      <div style={{ background: `linear-gradient(135deg, ${DEEP} 0%, ${NAVY} 55%, ${SOFT} 100%)`, color: "#fff", padding: "28px 22px 86px", position: "relative", overflow: "hidden" }}>
        <div style={{ maxWidth: 560, margin: "0 auto", position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 14, fontWeight: 900, letterSpacing: "0.16em", color: GOLD }}>LEAP AUTO PARTS</span>
            <button type="button" onClick={flip} data-testid="join-lang" style={{ ...font, height: 32, padding: "0 12px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{lang === "zh" ? "English" : "中文"}</button>
          </div>
          <h1 style={{ fontSize: 34, lineHeight: 1.2, fontWeight: 900, margin: "22px 0 0" }}>{t.title1}<br /><span style={{ color: GOLD }}>{t.title2}</span></h1>
        </div>
      </div>
      <div style={{ maxWidth: 560, margin: "-62px auto 0", padding: "0 16px 32px", position: "relative" }}>
        <div style={{ background: "#fff", borderRadius: 20, padding: "22px 20px", boxShadow: "0 14px 36px rgba(11,49,70,0.14)" }}>
          <p style={{ fontSize: 16, lineHeight: 1.8, margin: 0 }}>
            <b>{t.hello}</b>{t.body.map(([s, strong], i) => (strong ? <b key={i} style={{ color: NAVY }}>{s}</b> : <span key={i}>{s}</span>))}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
            {t.brands.map((b, i) => <span key={b} style={{ fontSize: 13, fontWeight: 700, borderRadius: 999, padding: "5px 12px", background: i === t.brands.length - 1 ? GOLD : NAVY, color: i === t.brands.length - 1 ? NAVY : "#fff" }}>{b}</span>)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
          {t.steps.map(([h, s], i) => (
            <div key={h} style={{ display: "flex", alignItems: "center", gap: 14, background: "#fff", borderRadius: 16, padding: "14px 16px", boxShadow: "0 4px 12px rgba(11,49,70,0.06)" }}>
              <span style={{ width: 36, height: 36, borderRadius: "50%", background: GOLD, color: NAVY, fontWeight: 900, fontSize: 17, display: "grid", placeItems: "center", flex: "none" }}>{i + 1}</span>
              <span><b style={{ display: "block", fontSize: 15.5, color: NAVY }}>{h}</b><span style={{ display: "block", fontSize: 13, color: MUTED, marginTop: 2 }}>{s}</span></span>
            </div>
          ))}
        </div>
        <button type="button" data-testid="join-signup" onClick={onSignUp}
          style={{ ...font, width: "100%", height: 54, marginTop: 22, borderRadius: 14, border: "none", background: GOLD, color: NAVY, fontSize: 17, fontWeight: 900, cursor: "pointer", boxShadow: "0 6px 16px rgba(249,179,23,0.35)" }}>{t.signUp}</button>
        <button type="button" data-testid="join-login" onClick={onLogin}
          style={{ ...font, width: "100%", height: 48, marginTop: 10, borderRadius: 14, border: `1.5px solid ${NAVY}`, background: "transparent", color: NAVY, fontSize: 15, fontWeight: 800, cursor: "pointer" }}>{t.login}</button>
        <div style={{ textAlign: "center", fontSize: 12.5, color: MUTED, marginTop: 18 }}>supplier.leapautoparts.com</div>
      </div>
    </div>
  );
}
