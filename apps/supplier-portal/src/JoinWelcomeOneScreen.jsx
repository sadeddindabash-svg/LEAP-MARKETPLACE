// patch-supplier-join-one-screen: the page a supplier sees after scanning the invitation QR code (supplier.leapautoparts.com/?join=1):
// LEAP's greeting first, then "Sign up" (the sign-up page) or "I already have an account" (the login page).
// Chinese first; English with the language button. No outside fonts, images or services (works in China and inside WeChat).
import React, { useEffect, useState } from "react";
import { useLang } from "./langContext";
import { API_BASE_URL } from "./auth";      // patch-supplier-join-logos: the brand logos uploaded in LEAP (GET /fitment/brands, no login needed)

// patch-supplier-join-logos: the six brands shown, in this order; each uses its logo from LEAP's brand list, or its name when no logo was uploaded
const SHOW_BRANDS = [
  { key: "changan", zh: "长安", en: "Changan" }, { key: "haval", zh: "哈弗", en: "Haval" }, { key: "chery", zh: "奇瑞", en: "Chery" },
  { key: "jetour", zh: "捷途", en: "Jetour" }, { key: "mg", zh: "名爵", en: "MG" }, { key: "geely", zh: "吉利", en: "Geely" },
];
const logoSrc = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
function useBrandLogos() {
  const [logos, setLogos] = useState({});
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE_URL}/fitment/brands`).then((r) => (r.ok ? r.json() : [])).then((list) => {
      if (!alive || !Array.isArray(list)) return;
      const found = {};
      for (const b of SHOW_BRANDS) {
        const hit = list.find((x) => String(x.name || "").trim().toLowerCase() === b.key)
          || list.find((x) => String(x.name || "").toLowerCase().replace(/[^a-z]/g, "").startsWith(b.key));
        if (hit && hit.photoUrl) found[b.key] = logoSrc(hit.photoUrl);
      }
      setLogos(found);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return logos;
}
function BrandLogo({ b, src, lang }) {
  const [bad, setBad] = useState(false);
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 0 }}>
      <span style={{ width: 40, height: 40, borderRadius: "50%", background: "#fff", border: "1.5px solid #E4E6EA", boxShadow: "0 2px 6px rgba(11,49,70,0.08)", display: "grid", placeItems: "center", overflow: "hidden" }}>
        {src && !bad
          ? <img src={src} alt={b.en} loading="lazy" onError={() => setBad(true)} style={{ width: "72%", height: "72%", objectFit: "contain" }} />
          : <span style={{ fontSize: 11, fontWeight: 800, color: "#0B3146" }}>{lang === "zh" ? b.zh : b.en.slice(0, 3)}</span>}
      </span>
      <span style={{ fontSize: 10.5, fontWeight: 700, color: "#0B3146", whiteSpace: "nowrap" }}>{lang === "zh" ? b.zh : b.en}</span>
    </span>
  );
}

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
    steps: [["上架产品", "在平台上添加配件"], ["送货到广州仓库", "送到我们的仓库"], ["其余由我们负责", "出口、质检、运输、收款、退货"]],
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
    steps: [["List your parts", "On the platform"], ["Deliver to Guangzhou", "To our warehouse"], ["We do the rest", "Export, shipping, payment, returns"]],
    signUp: "Sign up now (10 minutes)", login: "I already have an account",
  },
};

export default function JoinWelcome({ onSignUp, onLogin }) {
  const { lang, toggle, setLang } = useLang();
  const flip = () => { if (setLang) setLang(lang === "zh" ? "en" : "zh"); else toggle(); };
  const t = lang === "zh" ? TEXT.zh : TEXT.en;
  const logos = useBrandLogos();      // patch-supplier-join-logos
  const font = { fontFamily: lang === "zh" ? "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif" : "'Inter', system-ui, sans-serif" };
  // one phone screen, no scrolling: the sizes follow the screen height (vh), smallest on short phones
  const v = (min, vh, max) => `clamp(${min}px, ${vh}vh, ${max}px)`;
  return (
    <div data-testid="join-welcome" style={{ ...font, height: "100dvh", minHeight: 520, display: "flex", flexDirection: "column", background: "#F4F6F8", color: INK, overflow: "hidden" }}>
      <div style={{ background: `linear-gradient(135deg, ${DEEP} 0%, ${NAVY} 55%, ${SOFT} 100%)`, color: "#fff", padding: `${v(12, 2.2, 22)} 18px ${v(40, 7, 60)}`, flex: "none" }}>
        <div style={{ maxWidth: 560, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <img src="/brand/leap-logo-animated.svg" alt="" width={40} height={40} style={{ display: "block", flex: "none" }} />{/* patch-supplier-join-logos: the LEAP animated logo (same as the login page) */}
              <span style={{ fontSize: 12.5, fontWeight: 900, letterSpacing: "0.16em", color: GOLD }}>LEAP AUTO PARTS</span>
            </span>
            <button type="button" onClick={flip} data-testid="join-lang" style={{ ...font, height: 28, padding: "0 11px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{lang === "zh" ? "English" : "中文"}</button>
          </div>
          <h1 style={{ fontSize: v(22, 3.6, 32), lineHeight: 1.2, fontWeight: 900, margin: `${v(8, 1.6, 16)} 0 0` }}>{t.title1}<span style={{ color: GOLD }}>{lang === "zh" ? "" : " "}{t.title2}</span></h1>
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, width: "100%", maxWidth: 560, margin: `calc(-1 * ${v(30, 5.5, 46)}) auto 0`, padding: `0 14px ${v(10, 2, 20)}`, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
        <div style={{ background: "#fff", borderRadius: 18, padding: `${v(12, 2, 20)} 16px`, boxShadow: "0 12px 30px rgba(11,49,70,0.14)" }}>
          <p style={{ fontSize: v(13, 1.85, 16), lineHeight: 1.62, margin: 0 }}>
            <b>{t.hello}</b>{t.body.map(([s, strong], i) => (strong ? <b key={i} style={{ color: NAVY }}>{s}</b> : <span key={i}>{s}</span>))}
          </p>
          <div data-testid="join-brand-logos" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2, marginTop: v(8, 1.4, 14), paddingTop: v(8, 1.3, 12), borderTop: "1px dashed #E4E6EA" }}>
            {SHOW_BRANDS.map((b) => <BrandLogo key={b.key} b={b} src={logos[b.key]} lang={lang} />)}
            <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
              <span style={{ width: 40, height: 40, borderRadius: "50%", background: GOLD, color: NAVY, display: "grid", placeItems: "center", fontSize: 13, fontWeight: 900 }}>50+</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: NAVY, whiteSpace: "nowrap" }}>{lang === "zh" ? "品牌" : "brands"}</span>
            </span>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: v(8, 1.4, 14) }}>
          {t.steps.map(([h, s], i) => (
            <div key={h} style={{ background: "#fff", borderRadius: 14, padding: `${v(8, 1.3, 12)} 8px`, textAlign: "center", boxShadow: "0 4px 12px rgba(11,49,70,0.06)" }}>
              <span style={{ width: 26, height: 26, borderRadius: "50%", background: GOLD, color: NAVY, fontWeight: 900, fontSize: 14, display: "grid", placeItems: "center", margin: "0 auto 4px" }}>{i + 1}</span>
              <b style={{ display: "block", fontSize: 12.5, lineHeight: 1.3, color: NAVY }}>{h}</b>
              <span style={{ display: "block", fontSize: 10.5, lineHeight: 1.35, color: MUTED, marginTop: 2 }}>{s}</span>
            </div>
          ))}
        </div>
        <div style={{ flex: 1, minHeight: 6 }} />
        <button type="button" data-testid="join-signup" onClick={onSignUp}
          style={{ ...font, width: "100%", height: v(44, 6.2, 54), flex: "none", borderRadius: 14, border: "none", background: GOLD, color: NAVY, fontSize: 16, fontWeight: 900, cursor: "pointer", boxShadow: "0 6px 16px rgba(249,179,23,0.35)" }}>{t.signUp}</button>
        <button type="button" data-testid="join-login" onClick={onLogin}
          style={{ ...font, width: "100%", height: v(38, 5.2, 46), flex: "none", marginTop: 8, borderRadius: 14, border: `1.5px solid ${NAVY}`, background: "transparent", color: NAVY, fontSize: 14.5, fontWeight: 800, cursor: "pointer" }}>{t.login}</button>
      </div>
    </div>
  );
}
