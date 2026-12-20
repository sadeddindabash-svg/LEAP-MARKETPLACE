import React, { useEffect, useRef, useState } from "react";      // patch-rise-motion: + useRef
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken } from "./auth";
import { tx, localeOf } from "./i18n";
import { createPortal } from "react-dom";      // patch-car-photo-zoom
import InfoTip from "./components/InfoTip";
import { reduceMotion, rise, riseCards, hoverCss, RISE_MS, CARD_GAP_MS } from "./riseMotion";      // patch-rise-slow      // patch-rise-motion      // patch-supplier-info-tips

// patch-supplier-gaps (migration 175): "Leap is hiring". The car models of the supplier's Main brands that buyers want and nobody (or almost
// nobody) sells on Leap: no supplier yet · few parts · missing categories, plus the models Leap marks as hiring. With the demand behind each
// (buyers with the car in their garage, searches naming it in 30 days, quote requests in 90 days), "Add parts for this model" (the product
// form with the brand and model chosen) and "I can supply this" (Leap is told). OpportunitiesBox is the small version on the dashboard.
const say = (lang, zh, en, tr, ar) => (lang === "tr" ? tr : lang === "ar" ? ar : tx(lang, zh, en));
async function api(method, path, body) {
  const r = await fetch(`${API_BASE_URL}/supplier-gaps${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const nameOf = (lang, x) => (lang === "zh" && x.nameZh) || (lang === "ar" && x.nameAr) || x.name;
const catName = (lang, c) => (c ? (lang === "zh" && c.nameZh) || (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn : "");
const navyGrad = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`;

function useGaps() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = () => api("GET", "/me").then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  return { data, error, setData, reload: load };
}

// patch-looking-for-navy: the dashboard box in the dashboard's navy (design A): the count, then the top 3 cars as cards (hiring first, then the
// most wanted) with buyers / searches / quotes, a demand bar and "+ Add parts" (Products > Add with the car chosen). A hiring car glows gold
// and shows the first supplier bonus. Clicking a card opens Opportunities. Its radius is 15px and its colours are its own, so the dashboard's
// navy-box styles leave it alone.
const BOX_CSS = "[data-lf-card]{transition:transform .15s ease,background .15s ease}[data-lf-card]:hover{transform:translateY(-2px);background:rgba(255,255,255,0.12)!important}@media (prefers-reduced-motion: reduce){[data-lf-card]{transition:none}[data-lf-card]:hover{transform:none}}";
const ON_NAVY = "#9FB4C3";
const scoreOf = (m) => (m.demand ? m.demand.garage * 3 + m.demand.searches + m.demand.quotes * 2 : 0);
const initials = (s) => String(s || "").replace(/[^A-Za-z0-9一-鿿؀-ۿ ]/g, " ").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "•";
// patch-gap-car-photos: the car's photo (the model's, else its newest generation's) with the brand logo on its corner; no photo = the brand logo
const imgSrc = (u) => (/^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
// patch-car-photo-pop: true when the photo's corners are see-through (a cut-out car). A JPEG, or a photo the browser may not read, counts as normal.
function isCutout(img) {
  try {
    if (/\.jpe?g(\?|$)/i.test(img.currentSrc || img.src)) return false;
    const c = document.createElement("canvas"); c.width = 16; c.height = 16;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data;
    return [0, 15, 240, 255].some((i) => d[i * 4 + 3] < 200);
  } catch { return false; }
}
export function CarPhoto({ photo, brandPhoto, brandLabel, size = 96, title = "", sub = "" }) {
  const [bad, setBad] = useState(false);
  const [badLogo, setBadLogo] = useState(false);
  const [pop, setPop] = useState(false);      // patch-car-photo-pop
  const [zoom, setZoom] = useState(null);      // patch-car-photo-zoom: where the big preview opens, or null
  const h = Math.round(size * 0.65);
  useEffect(() => {      // the preview closes when the page scrolls
    if (!zoom) return undefined;
    const close = () => setZoom(null);
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, [zoom]);
  const selfRef = React.useRef(null);
  useEffect(() => {      // patch-supplier-more-fixes: a tap or click anywhere else closes it
    if (!zoom) return undefined;
    const away = (e) => { if (selfRef.current && selfRef.current.contains(e.target)) return; setZoom(null); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [zoom]);
  if (!photo || bad) {
    // patch-car-photo-zoom: the brand logo twice as big in the same white box
    return (
      <span data-testid="car-photo-none" style={{ width: size, height: h, borderRadius: 10, background: "#fff", display: "grid", placeItems: "center", flex: "none" }}>
        {brandPhoto && !badLogo
          ? <img src={imgSrc(brandPhoto)} alt="" onError={() => setBadLogo(true)} style={{ width: size - 14, height: h - 12, objectFit: "contain" }} />
          : <span style={{ fontSize: 36, fontWeight: 800, color: "#0B3146" }}>{initials(brandLabel)}</span>}
      </span>
    );
  }
  const W = 340;
  const open = (el) => {
    const r = el.getBoundingClientRect();
    const right = r.right + 12 + W <= window.innerWidth - 8;
    const left = right ? r.right + 12 : Math.max(8, r.left - 12 - W);
    const top = Math.max(8, Math.min(r.top - 20, window.innerHeight - 400));      // patch-car-photo-square: the preview is square (about 390 px tall)
    setZoom({ left, top, origin: right ? "top left" : "top right" });
  };
  return (
    <span ref={selfRef} data-testid="car-photo" data-pop={pop ? "1" : "0"}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") open(e.currentTarget); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setZoom(null); }}
      onClick={(e) => { if (zoom && e.nativeEvent && e.nativeEvent.pointerType === "mouse") return; e.stopPropagation(); if (zoom) setZoom(null); else open(e.currentTarget); }}
      style={{ position: "relative", width: size, height: h, borderRadius: 10, background: "linear-gradient(180deg, #F4F6F9, #DCE2E9)", display: "block", flex: "none", overflow: pop ? "visible" : "hidden", cursor: "zoom-in" }}>
      {/* patch-car-photo-pop: a cut-out car photo (transparent background) is drawn bigger than its light box, standing out of it with a
          shadow; a normal photo (with its own background) fills the box instead. No brand logo on a car that has a photo. */}
      <img src={imgSrc(photo)} alt="" loading="lazy" onError={() => setBad(true)} onLoad={(e) => setPop(isCutout(e.currentTarget))}
        style={pop
          ? { position: "absolute", left: "50%", bottom: -5, transform: "translateX(-50%)", width: Math.round(size * 1.25), height: Math.round(h * 1.2), objectFit: "contain", objectPosition: "center bottom", filter: "drop-shadow(0 5px 6px rgba(0,0,0,0.35))", pointerEvents: "none" }
          : { display: "block", width: "100%", height: "100%", objectFit: "cover", borderRadius: 10 }} />
      {/* patch-car-photo-zoom: the big preview, on top of everything (pointing at the photo with a mouse, or a tap on a phone) */}
      {zoom && createPortal(
        <div data-testid="car-photo-zoom" onClick={() => setZoom(null)} style={{ position: "fixed", zIndex: 2000, left: zoom.left, top: zoom.top, width: W, background: "#fff", borderRadius: 16, padding: "10px 10px 12px", boxShadow: "0 20px 50px rgba(7,32,47,0.45), 0 2px 6px rgba(7,32,47,0.2)", transformOrigin: zoom.origin, animation: "leapZoomIn .14s ease-out" }}>
          <style>{"@keyframes leapZoomIn{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-testid=car-photo-zoom]{animation:none!important}}"}</style>
          <div style={{ width: "100%", aspectRatio: "1 / 1", borderRadius: 12, background: "linear-gradient(180deg, #F4F6F9, #DCE2E9)", display: "grid", placeItems: "center", overflow: "hidden" }}>
            {/* patch-car-photo-square: a square preview showing the whole photo (nothing cut off) */}
            <img src={imgSrc(photo)} alt="" style={{ width: pop ? "94%" : "100%", height: pop ? "94%" : "100%", objectFit: "contain", filter: pop ? "drop-shadow(0 10px 12px rgba(0,0,0,0.3))" : "none" }} />
          </div>
          {(title || sub) && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 8, padding: "0 4px" }}>
              <b style={{ fontSize: 15, fontWeight: 800, color: "#0B3146" }}>{title}</b><span style={{ fontSize: 12, color: "#5B6470" }}>{sub}</span>
            </div>
          )}
        </div>, document.body)}
    </span>
  );
}
const addParts = (m) => window.dispatchEvent(new CustomEvent("leap:add-parts", { detail: { brandId: m.brandId || (m.brand && m.brand.id), modelId: m.id } }));
export function OpportunitiesBox({ onOpen, onPickBrands }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const { data } = useGaps();
  if (!data) return null;
  const shell = { ...font, position: "relative", overflow: "hidden", background: "linear-gradient(120deg, #07202F, #0B3146 55%, #1F5574)", color: "#fff", borderRadius: 15, padding: "18px 20px", boxShadow: "0 1px 3px rgba(11,49,70,0.12), 0 10px 24px rgba(11,49,70,0.18)" };
  const glow = <span aria-hidden style={{ position: "absolute", insetInlineEnd: -60, top: -60, width: 240, height: 240, borderRadius: "50%", background: "radial-gradient(circle, rgba(249,179,23,0.22), rgba(249,179,23,0) 70%)", pointerEvents: "none" }} />;
  const eyebrow = <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal }}>🔍 {say(lang, "Leap 正在寻找", "Leap is looking for", "Leap arıyor", "تبحث Leap عن")}</div>;
  const btn = (gold) => ({ ...font, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, height: 32, padding: "0 13px", borderRadius: 9, border: `1px solid ${gold ? C.signalDark : "rgba(255,255,255,0.28)"}`, background: gold ? C.signal : "rgba(255,255,255,0.08)", color: gold ? C.onSignal : "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" });
  if (!data.mainBrands.length) {
    return (
      <div data-testid="opportunities-box" style={{ ...shell, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        {glow}
        <div style={{ flex: "1 1 320px", position: "relative" }}>
          {eyebrow}
          <div style={{ fontSize: 19, fontWeight: 800, marginTop: 2 }}>{say(lang, "买家在找哪些车型的配件？", "Which cars do buyers need parts for?", "Alıcılar hangi araçlar için parça arıyor?", "ما السيارات التي يحتاج المشترون قطعها؟")}</div>
          <div style={{ fontSize: 12.5, color: ON_NAVY, marginTop: 3 }}>{say(lang, "选择您供应配件的汽车品牌，我们会告诉您买家需要哪些车型。", "Pick the car brands you sell parts for, and we'll show you which models buyers want.", "Parça sattığınız araç markalarını seçin, alıcıların hangi modelleri aradığını gösterelim.", "اختر ماركات السيارات التي تبيع قطعها، وسنريك الموديلات التي يطلبها المشترون.")}</div>
        </div>
        <button type="button" onClick={onPickBrands} style={{ ...btn(true), position: "relative" }}>{say(lang, "选择主营品牌", "Pick my main brands", "Ana markalarımı seç", "اختر ماركاتي الرئيسية")}</button>
      </div>
    );
  }
  const all = data.brands.flatMap((b) => b.models.map((m) => ({ ...m, brandLabel: nameOf(lang, b), brandPhoto: b.photoUrl || null, brandId: b.id })));
  if (!all.length) return null;
  const n = data.totals.models;
  return (
    <div data-testid="opportunities-box" style={shell}>
      <style>{BOX_CSS}</style>
      {glow}
      <div style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 340px" }}>
          {eyebrow}
          <div style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.25, marginTop: 2 }}>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", color: C.signal }}>{n}</span>{" "}
            {say(lang, "个您品牌的车型需要配件", `car model${n === 1 ? "" : "s"} in your brands need${n === 1 ? "s" : ""} parts`, "markalarınızdaki araç modeli parça bekliyor", "موديل سيارة في ماركاتك يحتاج إلى قطع")}
          </div>
          <div data-opp-who="" style={{ fontSize: 12.5, color: ON_NAVY, marginTop: 4, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>      {/* patch-supplier-phone-fixes: on a phone, rows */}
            <span data-opp-text=""><span data-opp-desk="">{say(lang, "根据您的主营品牌：", "based on your Main brands:", "Ana markalarınıza göre:", "حسب ماركاتك الرئيسية:")}</span></span>
            <span data-opp-label="" style={{ display: "none" }}>{say(lang, "您的主营品牌", "Your main brands", "Ana markalarınız", "ماركاتك الرئيسية")}</span>
            {/* patch-brand-logo-row: the Main brands as their logos (faster to recognise); a brand without a logo shows its name */}
            <span data-opp-tiles="" style={{ display: "contents" }}>
            {data.mainBrands.map((name) => {
              const br = data.brands.find((x) => String(x.name).trim().toLowerCase() === String(name).trim().toLowerCase());
              return br && br.photoUrl
                // patch-brand-logo-square: a 44 x 44 white square with the logo at 90%; no logo = the first two letters in a see-through square
                ? <span key={name} title={name} data-testid="main-brand-logo" style={{ display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 9, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)", flex: "none" }}><img src={imgSrc(br.photoUrl)} alt={name} style={{ width: "90%", height: "90%", objectFit: "contain" }} /></span>
                : <span key={name} title={name} style={{ display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 9, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff", fontSize: 15, fontWeight: 800, flex: "none" }}>{String(name).trim().slice(0, 2).toUpperCase()}</span>;
            })}
            </span>
          </div>
          {/* patch-overview-range: no "Your main categories" line here any more (it stays on the Opportunities page) */}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {/* patch-drop-change-brands: no "Change brands" button in the dashboard box */}
          <button type="button" data-testid="opportunities-see-all" onClick={onOpen} style={btn(true)}>{say(lang, `查看全部 ${n} 个 →`, `See all ${n} →`, `Tümünü gör (${n}) →`, `عرض الكل (${n}) ←`)}</button>
        </div>
      </div>
      {/* patch-overview-range: no car cards in the dashboard box any more; "See all" opens them on the Opportunities page */}
    </div>
  );
}

function KindPill({ lang, m, small = false }) {
  const pad = small ? "1px 8px" : "2px 9px";
  if (m.hiring) return <span style={{ display: "inline-flex", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: pad, background: C.signal, color: C.onSignal, whiteSpace: "nowrap" }}>★ {say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف")}</span>;
  const [text, bg, fg] = m.kind === "none" ? [say(lang, "暂无供应商", "No supplier yet", "Henüz tedarikçi yok", "لا يوجد مورد بعد"), C.redBg, C.redInk]
    : m.kind === "few" ? [say(lang, `配件很少 · ${m.myParts == null ? m.parts : m.myParts}`, `Few parts · ${m.myParts == null ? m.parts : m.myParts}`, `Az parça · ${m.myParts == null ? m.parts : m.myParts}`, `قطع قليلة · ${m.myParts == null ? m.parts : m.myParts}`), C.amberBg, C.amberInk]      // patch-main-categories: the parts in the supplier's categories
    : [say(lang, "缺少类别", "Missing categories", "Eksik kategoriler", "فئات ناقصة"), C.torqueBg, C.torqueInk];
  return <span style={{ display: "inline-flex", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: pad, background: bg, color: fg, whiteSpace: "nowrap" }}>{text}</span>;
}

// patch-tab-names-brand-logos: the Main brands as logo squares, the same as in the Overview box
// patch-main-categories: the supplier's Main categories as photo squares (Leap's categories, with their photos); no photo = the first two letters
// patch-supplier-tabs-order: the main categories are circles
// patch-category-white-squares: each category is a WHITE square with sharp corners (like the brand logos beside it, but not rounded);
// the photo at 92% inside. No photo = the first two letters on white.
const CAT_TILE = { display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 0, overflow: "hidden", flex: "none", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" };
function MainCategoryPhotos({ data, lang }) {
  if (!data.ownCategories || !(data.categories || []).length) return null;
  return (
    <>
      {data.categories.map((c) => c.photoUrl
        ? <span key={c.id} title={catName(lang, c)} data-testid="main-category-photo" data-cat-tile="" style={{ ...CAT_TILE }}><img src={imgSrc(c.photoUrl)} alt={catName(lang, c)} style={{ width: "92%", height: "92%", objectFit: "contain" }} /></span>
        : <span key={c.id} title={catName(lang, c)} data-cat-tile="" style={{ ...CAT_TILE, color: "#0B3146", fontSize: 15, fontWeight: 800 }}>{String(catName(lang, c)).trim().slice(0, 2).toUpperCase()}</span>)}
    </>
  );
}

function MainBrandLogos({ data }) {
  return (
    <>
      {data.mainBrands.map((name) => {
        const br = data.brands.find((x) => String(x.name).trim().toLowerCase() === String(name).trim().toLowerCase());
        return br && br.photoUrl
          // patch-brand-logo-square: a 44 x 44 white square with the logo at 90%; no logo = the first two letters in a see-through square
          ? <span key={name} title={name} data-testid="main-brand-logo" style={{ display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 9, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)", flex: "none" }}><img src={imgSrc(br.photoUrl)} alt={name} style={{ width: "90%", height: "90%", objectFit: "contain" }} /></span>
          : <span key={name} title={name} style={{ display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 9, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff", fontSize: 15, fontWeight: 800, flex: "none" }}>{String(name).trim().slice(0, 2).toUpperCase()}</span>;
      })}
    </>
  );
}

// patch-remove-supply-offer: "I can supply this" is gone: suppliers list parts straight away ("+ Add parts for this model") and Leap approves
// each product in Moderation, so telling Leap first was an extra step. (The server keeps the old offers for Leap's history.)
const SHOW_SUPPLY_OFFER = false;

// patch-opp-brand-tabs: the same title bar and tabs as the other pages; one tab per main brand (most models needing parts first, left), that brand's cars only
const OPP_TAB_KEY = "leap.opportunities.brand";
export default function OpportunitiesPage({ onAddParts, onPickBrands, TopBar = null }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const { data, error, setData } = useGaps();
  const [brandTab, setBrandTab] = useState(() => { try { return window.localStorage.getItem(OPP_TAB_KEY) || null; } catch { return null; } });
  const pickBrand = (id) => { setBrandTab(id); try { window.localStorage.setItem(OPP_TAB_KEY, id); } catch { /* storage blocked */ } };
  // patch-rise-motion: when the cars arrive: the top box rises first, then the cards on the screen one after another, and their demand bar fills from the left
  const pageRef = useRef(null);
  const playedRef = useRef(false);
  useEffect(() => {
    const root = pageRef.current;
    if (!data || !root || reduceMotion()) return;
    const first = !playedRef.current;      // patch-opp-brand-tabs: the brand band rises the first time; the cards rise again on every brand tab
    playedRef.current = true;
    if (first) rise(root.querySelector("[data-opp-band]"), 0);
    const cards = [...root.querySelectorAll("[data-gap-card]")];
    riseCards(cards, Math.round(RISE_MS * 0.3));      // patch-rise-slow
    let k = 0;
    for (const c of cards) {
      const bar = c.querySelector('[title="demand"] > div');
      if (!bar || !bar.animate || !c.getBoundingClientRect().height) continue;
      bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 1800, delay: Math.round(RISE_MS * 0.7) + k * CARD_GAP_MS, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards", composite: "replace" });
      bar.style.transformOrigin = document.documentElement.dir === "rtl" ? "right" : "left";
      k += 1;
    }
  }, [data, brandTab]); // eslint-disable-line react-hooks/exhaustive-deps
  const [filter, setFilter] = useState("all");
  const [openLead, setOpenLead] = useState(null);
  const [choose, setChoose] = useState(null);      // patch-opp-add-choice: "+ Add parts" asks how: one product, or many from a file
  useEffect(() => { if (!choose) return undefined; const k = (e) => { if (e.key === "Escape") setChoose(null); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [choose]);
  const go = (how) => { const c = choose; setChoose(null); if (onAddParts && c) { const { photo, ...car } = c; onAddParts({ ...car, how }); } };
  const chooser = !choose ? null : createPortal(
    <div data-testid="opp-add-choice" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setChoose(null); }} style={{ ...font, position: "fixed", inset: 0, zIndex: 1000, background: "rgba(6,25,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <style>{"@keyframes oppChoiceUp{from{opacity:0;transform:translateY(16px) scale(.98)}}.opp-op{transition:border-color .2s,transform .2s,box-shadow .2s}.opp-op:hover{border-color:#F9B317 !important;transform:translateY(-3px);box-shadow:0 14px 26px -14px rgba(249,179,23,.6)}"}</style>
      <div style={{ background: "#fff", borderRadius: 18, width: 640, maxWidth: "100%", overflow: "hidden", boxShadow: "0 24px 60px -14px rgba(0,0,0,.5)", animation: reduceMotion() ? "none" : "oppChoiceUp .35s cubic-bezier(.2,.8,.2,1)" }}>
        <div style={{ background: "linear-gradient(120deg,#07202F,#0B3146 60%,#1F5574)", color: "#fff", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
          {choose.photo && <img src={imgSrc(choose.photo)} alt="" style={{ width: 72, height: 48, objectFit: "contain", borderRadius: 9, background: "#fff", flex: "none" }} />}
          <div><b style={{ fontSize: 17, display: "block" }}>{choose.carText}{choose.years ? ` · ${choose.years}` : ""}</b><small style={{ color: "#9FB4C3" }}>{say(lang, "为这辆车添加配件", "Add parts for this car", "Bu araç için parça ekle", "أضف قطعاً لهذه السيارة")}</small></div>
          <button type="button" aria-label="close" onClick={() => setChoose(null)} style={{ ...font, marginInlineStart: "auto", border: "none", background: "transparent", color: "#fff", fontSize: 18, cursor: "pointer" }}>✕</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, padding: "18px 20px" }}>
          {[["one", "➕", say(lang, "单个商品", "One product", "Tek ürün", "منتج واحد"), say(lang, "填写一个商品的信息。品牌、车型和年份已选好。", "Fill one product's details. The brand, model and years are already chosen.", "Bir ürünün bilgilerini girin. Marka, model ve yıllar seçili.", "أدخل بيانات منتج واحد. العلامة والموديل والسنوات مختارة مسبقاً."), say(lang, "添加一个 →", "Add one →", "Bir tane ekle →", "أضف واحداً ←")],
            ["file", "📄", say(lang, "从文件添加（一次多个）", "From a file (many at once)", "Dosyadan (birçok ürün)", "من ملف (عدة منتجات)"), say(lang, "Excel、CSV 或 PDF，您自己的格式。没有写车型的行会用这辆车。", "Excel, CSV or PDF, your own format. Rows without a car get this car.", "Excel, CSV veya PDF, kendi biçiminiz. Aracı yazılmayan satırlar bu aracı alır.", "Excel أو CSV أو PDF بصيغتك. الصفوف بلا سيارة تأخذ هذه السيارة."), say(lang, "选择文件 →", "Choose a file →", "Dosya seç →", "اختر ملفاً ←")]].map(([how, ic, title, text, cta]) => (
            <button key={how} type="button" className="opp-op" data-testid={`opp-add-${how}`} onClick={() => go(how)} style={{ ...font, textAlign: "start", border: "2px solid #E3E8EC", borderRadius: 14, padding: 16, background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", gap: 8, color: "#14212B" }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, background: "#FDF1D3", display: "grid", placeItems: "center", fontSize: 22 }}>{ic}</span>
              <b style={{ fontSize: 15 }}>{title}</b>
              <span style={{ fontSize: 12.5, color: "#6B7A86", lineHeight: 1.5 }}>{text}</span>
              <span style={{ marginTop: "auto", fontWeight: 800, color: "#B07D00", fontSize: 13 }}>{cta}</span>
            </button>
          ))}
        </div>
        <div style={{ padding: "0 20px 16px", fontSize: 12, color: "#6B7A86" }}>{say(lang, "下一步还可以更改车型。", "You can change the car on the next screen.", "Aracı sonraki ekranda değiştirebilirsiniz.", "يمكنك تغيير السيارة في الشاشة التالية.")}</div>
      </div>
    </div>, document.body);
  const [leadText, setLeadText] = useState("");
  const [sending, setSending] = useState(false);
  const [leadError, setLeadError] = useState(null);
  const [weeklySaving, setWeeklySaving] = useState(false);      // patch-supplier-gaps-2

  if (error) return <div role="alert" style={{ ...font, padding: 24, color: C.redInk }}>{error}</div>;
  if (!data) return <div style={{ ...font, padding: 24, color: C.muted }}>…</div>;
  const catById = Object.fromEntries((data.categories || []).map((c) => [c.id, c]));
  const t = data.totals;
  const sendLead = async (m) => {
    setSending(true); setLeadError(null);
    try {
      const r = await api("POST", "/me/leads", { modelId: m.id, message: leadText.trim() || undefined });
      setData((d) => ({ ...d, brands: d.brands.map((b) => ({ ...b, models: b.models.map((x) => (x.id === m.id ? { ...x, leadSentAt: r.sentAt } : x)) })) }));
      setOpenLead(null); setLeadText("");
    } catch (e) { setLeadError(e.message); } finally { setSending(false); }
  };
  // patch-supplier-gaps-2: the weekly "new gaps" email on / off
  const setWeekly = async (on) => {
    setWeeklySaving(true);
    try { await api("PUT", "/me/settings", { weeklyEmail: on }); setData((d) => ({ ...d, weeklyEmail: on })); } catch (e) { setLeadError(e.message); } finally { setWeeklySaving(false); }
  };
  const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" }) : "");
  const bonusOffered = data.brands.some((b) => b.models.some((m) => m.hiring && m.hiring.bonus));
  const bonusBox = (bonusOffered || (data.bonusesWon || []).length > 0) && (
    <div data-testid="bonus-box" style={{ border: `2px dashed ${C.signal}`, background: "#FFF8E5", borderRadius: 14, padding: "14px 16px", display: "flex", gap: 16, flexWrap: "wrap" }}>
      {bonusOffered && (
        <div style={{ flex: "1 1 340px" }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, display: "flex", alignItems: "center", gap: 8 }}>⭐ {say(lang, "首位供应商奖励", "First supplier bonus", "İlk tedarikçi ödülü", "مكافأة أول مورد")} <InfoTip text={`${say(lang, "在带有 ⭐ 的车型上第一个上架配件，您的该车型配件将在一段时间内优先展示给买家（在搜索结果和该车型的配件列表中排在最前）。",
            "Be the first to put a live part on a model marked ⭐, and your parts for that model are shown first to buyers for a while (at the top of searches and of that car's parts).",
            "⭐ işaretli bir modelde ilk canlı parçayı siz koyun; o modeldeki parçalarınız bir süre alıcılara önce gösterilsin (aramaların ve o aracın parçalarının en üstünde).",
            "كن أول من يضع قطعة متاحة لموديل عليه ⭐، فتُعرض قطعك لهذا الموديل أولاً للمشترين لفترة (في أعلى نتائج البحث وقطع تلك السيارة).")}\n${say(lang, "每个车型只有一位获奖者。从您的第一件配件上架开始计算。", "One winner per model. It starts when your first part goes live.", "Model başına bir kazanan. İlk parçanız yayına girdiğinde başlar.", "فائز واحد لكل موديل. تبدأ عند نشر أول قطعة لك.")}`} /></div>      {/* patch-supplier-info-tips: the explanation is behind the "i" */}
        </div>
      )}
      {(data.bonusesWon || []).length > 0 && (
        <div style={{ flex: "1 1 260px" }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, color: C.gaugeInk }}>🏆 {say(lang, "您的奖励", "Your bonuses", "Ödülleriniz", "مكافآتك")}</div>
          {data.bonusesWon.map((w) => <div key={w.modelId} style={{ fontSize: 13, marginTop: 4 }}><b>{w.label}</b> · {say(lang, `优先展示至 ${fmtDay(w.endsAt)}`, `shown first until ${fmtDay(w.endsAt)}`, `${fmtDay(w.endsAt)} tarihine kadar önce gösterilir`, `تُعرض أولاً حتى ${fmtDay(w.endsAt)}`)}</div>)}
        </div>
      )}
    </div>
  );
  const match = () => true;      // patch-opp-tidy: always every car
  const chips = [["all", say(lang, "全部", "All", "Tümü", "الكل"), t.models, null], ["hire", say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف"), t.hiring, C.signal],
    ["none", say(lang, "暂无供应商", "No supplier yet", "Henüz tedarikçi yok", "لا يوجد مورد بعد"), t.none, C.red], ["few", say(lang, "配件很少", "Few parts", "Az parça", "قطع قليلة"), t.few, C.amber],
    ["cat", say(lang, "缺少类别", "Missing categories", "Eksik kategoriler", "فئات ناقصة"), t.cat, C.torque]];

  const header = (
    <div style={{ background: navyGrad, color: "#fff", borderRadius: 14, padding: "18px 20px", display: "flex", gap: 20, alignItems: "flex-start", flexWrap: "wrap" }}>      {/* patch-opp-tidy: the text, and the 4 numbers 2 x 2 at the top right */}
      <div style={{ flex: "1 1 420px", minWidth: 0 }}>
      {/* patch-readable-lists: just "Opportunities" (the same as the other boxes' titles) with an "i"; no count line */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 800 }}>
        {say(lang, "商机", "Opportunities", "Fırsatlar", "الفرص")}
        <InfoTip dark testId="opportunities-info" text={say(lang, "您主营品牌中需要更多配件的车型：暂无供应商、配件很少或缺少类别。买家最需要的车型排在前面。点“添加配件”即可为该车型添加配件。", "Car models in your main brands that need more parts on Leap: no supplier yet, only a few parts, or missing categories. The cars buyers want most come first. “+ Add parts” adds parts for that car.", "Ana markalarınızda Leap'te daha fazla parçaya ihtiyaç duyan araç modelleri: henüz tedarikçi yok, az parça veya eksik kategoriler. Alıcıların en çok istediği araçlar önce gelir. “+ Parça ekle” o araç için parça ekler.", "موديلات السيارات في ماركاتك الرئيسية التي تحتاج إلى قطع أكثر على Leap: لا مورّد بعد، أو قطع قليلة، أو فئات ناقصة. السيارات الأكثر طلبًا أولًا. «+ أضف قطعًا» يضيف قطعًا لتلك السيارة.")} />
      </div>
      <div data-opp-who="" style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 10, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>      {/* patch-tab-names-brand-logos */}
        <span data-opp-cap="">{say(lang, "您的主营品牌：", "Your main brands: ", "Ana markalarınız: ", "ماركاتك الرئيسية: ")}</span><span data-opp-tiles="" style={{ display: "contents" }}><MainBrandLogos data={data} /></span>
        {data.unmatched.length > 0 && <span> · {say(lang, `未在 Leap 车型库中找到：${data.unmatched.join("、")}`, `not in Leap's vehicle list: ${data.unmatched.join(", ")}`, `Leap araç listesinde yok: ${data.unmatched.join(", ")}`, `غير موجودة في قائمة سيارات Leap: ${data.unmatched.join("، ")}`)}</span>}
      </div>
      {/* patch-opp-tidy: no "Your main categories" line */}
      </div>
      <div data-opp-sum="" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(140px, 1fr))", gap: 10, flex: "0 0 auto" }}>      {/* patch-supplier-phone-fixes: 4 in a row on a phone */}
        {[[t.none, say(lang, "暂无供应商", "no supplier", "tedarikçi yok", "بلا مورد")], [t.few + t.cat, say(lang, "配件少或缺类别", "few parts or categories", "az parça / kategori", "قطع أو فئات قليلة")], [t.buyers.toLocaleString(), say(lang, "位买家拥有这些车", "buyers with these cars", "bu araçlara sahip alıcı", "مشترٍ يملكون هذه السيارات")], [t.hiring, say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف")]].map(([n, l]) => (
          <div key={l} style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: "7px 12px" }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 18, fontWeight: 800 }}>{n}</div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase", color: C.onNavyMuted }}>{l}</div>
          </div>
        ))}
      </div>
    </div>
  );

  const pageTitle = say(lang, "商机", "Opportunities", "Fırsatlar", "الفرص");      // patch-opp-brand-tabs
  const pageInfo = say(lang, "您主营品牌中需要更多配件的车型：暂无供应商、配件很少或缺少类别。每个品牌一个标签，需要配件最多的品牌在最左边。买家最需要的车型排在前面。点“添加配件”即可为该车型添加配件。",
    "Car models in your main brands that need more parts on Leap: no supplier yet, only a few parts, or missing categories. One tab per brand, the brand with the most models needing parts on the left. The cars buyers want most come first. “+ Add parts” adds parts for that car.",
    "Ana markalarınızda Leap'te daha fazla parçaya ihtiyaç duyan araç modelleri. Her marka bir sekme; en çok parçaya ihtiyaç duyan marka solda. Alıcıların en çok istediği araçlar önce gelir.",
    "موديلات السيارات في ماركاتك الرئيسية التي تحتاج إلى قطع أكثر على Leap. لكل ماركة تبويب، والماركة التي تحتاج أكثر في البداية. السيارات الأكثر طلبًا أولًا.");
  if (!data.mainBrands.length) {
    return (
      <>
      {TopBar && <TopBar title={pageTitle} subtitle={pageInfo} />}
      <div style={{ ...font, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ border: `2px dashed ${C.lineStrong}`, borderRadius: 14, padding: 28, textAlign: "center", background: "#fff" }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: C.ink }}>{say(lang, "还没有主营品牌", "No main brands yet", "Henüz ana marka yok", "لا توجد ماركات رئيسية بعد")}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>{say(lang, "选择您供应配件的汽车品牌，我们会告诉您买家需要哪些车型。", "Pick the car brands you sell parts for, and we'll show you which models buyers want.", "Parça sattığınız araç markalarını seçin, alıcıların hangi modelleri aradığını gösterelim.", "اختر ماركات السيارات التي تبيع قطعها، وسنريك الموديلات التي يطلبها المشترون.")}</div>
          <button type="button" onClick={onPickBrands} style={{ ...font, marginTop: 12, height: 38, padding: "0 18px", borderRadius: 9, border: "none", background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{say(lang, "选择主营品牌", "Pick my main brands", "Ana markalarımı seç", "اختر ماركاتي الرئيسية")}</button>
        </div>
      </div>
      </>
    );
  }

  const stat = (n, label) => (
    <div style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, padding: "5px 6px", textAlign: "center" }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 800, fontSize: 15, color: "#fff" }}>{n}</div>
      <div style={{ fontSize: 10, color: "#9FB4C3" }}>{label}</div>
    </div>
  );
  const maxGarage = Math.max(1, ...data.brands.flatMap((b) => b.models.map((m) => m.demand.garage)));

  // patch-opp-brand-tabs: brands with cars, the one with the most models needing parts first (then the most buyers); one shown at a time
  const sumGarage = (b) => b.models.reduce((n, m) => n + (m.demand ? m.demand.garage : 0), 0);
  const brandsShown = data.brands.filter((b) => b.models.filter(match).length > 0)
    .sort((a, b) => b.models.length - a.models.length || sumGarage(b) - sumGarage(a));
  const activeBrand = brandsShown.find((b) => String(b.id) === String(brandTab)) || brandsShown[0] || null;
  const totals = [[t.none, say(lang, "暂无供应商", "No supplier", "Tedarikçi yok", "بلا مورد")], [t.few + t.cat, say(lang, "配件少或缺类别", "Few parts or categories", "Az parça / kategori", "قطع أو فئات قليلة")],
    [t.buyers != null ? t.buyers : data.brands.reduce((n, b) => n + sumGarage(b), 0), say(lang, "有这些车的买家", "Buyers with these cars", "Bu araçlara sahip alıcılar", "مشترون لديهم هذه السيارات")], [t.hiring, say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف")]];

  return (
    <>
      {chooser}      {/* patch-opp-add-choice */}
    {TopBar && <TopBar title={pageTitle} subtitle={pageInfo}
      tabs={brandsShown.length ? { label: pageTitle, tabs: brandsShown.map((b) => ({ id: String(b.id), label: nameOf(lang, b), count: b.models.filter(match).length })), activeId: activeBrand ? String(activeBrand.id) : null, onSelect: pickBrand, maxVisible: 8 } : undefined} />}
    <div ref={pageRef} data-testid="opportunities-page" style={{ ...font, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{hoverCss("[data-gap-card]")}</style>      {/* patch-rise-motion */}
      {!TopBar && header}
      {/* patch-opp-brand-tabs: the whole page's numbers */}
      <div data-opp-sum="" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {totals.map(([n, l]) => (
          <div key={l} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "6px 12px", minWidth: 120 }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 17, fontWeight: 800, color: C.navy }}>{n}</div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase", color: C.muted }}>{l}</div>
          </div>
        ))}
      </div>
      {bonusBox}
      {/* patch-readable-lists: no "Sorted by demand" row: the cars start right under the box */}
      {(activeBrand ? [activeBrand] : []).map((b) => {
        const list = b.models.filter(match);
        if (!list.length) return null;
        const bNone = list.filter((m) => m.kind === "none").length;
        const bFew = list.filter((m) => m.kind === "few" || m.kind === "cat").length;
        return (
          <div key={b.id}>
            {/* patch-opp-brand-tabs: the brand's band and its own numbers */}
            <div data-opp-band="" style={{ background: navyGrad, color: "#fff", borderRadius: 12, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
              {b.photoUrl ? <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt="" style={{ width: 44, height: 44, objectFit: "contain", background: "#fff", borderRadius: 10, padding: 3 }} />
                : <span style={{ width: 44, height: 44, borderRadius: 10, background: "#fff", color: C.navy, display: "grid", placeItems: "center", fontWeight: 900, fontSize: 11 }}>{String(nameOf(lang, b)).slice(0, 6)}</span>}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 17, fontWeight: 800 }}>{nameOf(lang, b)}</div>
                <div style={{ fontSize: 12, color: C.onNavyMuted }}>{say(lang, `${list.length} 个车型需要配件`, `${list.length} models need parts`, `${list.length} model parça bekliyor`, `${list.length} موديلاً يحتاج قطعاً`)}</div>
              </div>
              <div style={{ marginInlineStart: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
                {[[bNone, say(lang, "暂无供应商", "No supplier", "Tedarikçi yok", "بلا مورد")], [bFew, say(lang, "配件少或缺类别", "Few parts or categories", "Az parça / kategori", "قطع أو فئات قليلة")], [sumGarage(b), say(lang, "有这些车的买家", "Buyers with these cars", "Bu araçlara sahip alıcılar", "مشترون لديهم هذه السيارات")]].map(([n, l]) => (
                  <span key={l} style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 9, padding: "5px 10px", fontSize: 12, color: "#C9D6E0" }}><b style={{ color: C.signal, fontSize: 14, marginInlineEnd: 4 }}>{n}</b>{l}</span>
                ))}
              </div>
            </div>
            <div style={{ display: "none" }}>
              {b.photoUrl ? <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt="" style={{ width: 30, height: 30, objectFit: "contain", background: "#fff", borderRadius: 8, border: `1px solid ${C.line}` }} /> : null}
              <b style={{ fontSize: 16, color: C.ink }}>{nameOf(lang, b)}</b><span style={{ fontSize: 12, color: C.muted }}>{list.length}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 12 }}>
              {list.map((m) => (
                <div key={m.id} data-testid="gap-card" data-gap-card="" style={{ position: "relative", overflow: "hidden", color: "#fff", borderRadius: 13, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 9,
                  background: m.hiring ? "linear-gradient(150deg, #2A2A1A, #0B3146 45%, #1F5574)" : "linear-gradient(150deg, #07202F, #0B3146 55%, #1F5574)",
                  border: m.hiring ? "1.5px solid rgba(249,179,23,0.75)" : "1px solid rgba(255,255,255,0.06)", boxShadow: "0 1px 3px rgba(11,49,70,0.12), 0 6px 16px rgba(11,49,70,0.16)" }}>
                  {/* patch-gap-car-photos: navy card with the car's photo */}
                  {m.hiring && <span aria-hidden style={{ position: "absolute", insetInlineEnd: -50, top: -50, width: 180, height: 180, borderRadius: "50%", background: "radial-gradient(circle, rgba(249,179,23,0.25), rgba(249,179,23,0) 70%)", pointerEvents: "none" }} />}
                  <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
                    <CarPhoto photo={m.photoUrl} brandPhoto={b.photoUrl} brandLabel={nameOf(lang, b)} title={`${nameOf(lang, b)} ${nameOf(lang, m)}`} sub={m.years} />
                    <div style={{ minWidth: 0 }}><div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.2, color: "#fff" }}>{nameOf(lang, b)} {nameOf(lang, m)}</div><div style={{ fontSize: 11.5, color: "#9FB4C3" }}>{m.years}</div></div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {m.hiring && <KindPill lang={lang} m={m} />}
                    <KindPill lang={lang} m={{ ...m, hiring: null, kind: m.kind === "ok" ? "cat" : m.kind }} />
                    {m.hiring && m.hiring.bonus && <span style={{ fontSize: 11, fontWeight: 800, color: C.onSignal, background: C.signal, borderRadius: 999, padding: "2px 9px" }}>⭐ {say(lang, `首位供应商奖励 · ${m.hiring.bonus.days} 天`, `First supplier bonus · ${m.hiring.bonus.days} days`, `İlk tedarikçi ödülü · ${m.hiring.bonus.days} gün`, `مكافأة أول مورد · ${m.hiring.bonus.days} يوماً`)}</span>}
                    {m.bonusWon && m.bonusWon.active && <span style={{ fontSize: 11, fontWeight: 800, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "2px 9px" }}>🏆 {say(lang, `您的奖励至 ${fmtDay(m.bonusWon.endsAt)}`, `Your bonus until ${fmtDay(m.bonusWon.endsAt)}`, `Ödülünüz ${fmtDay(m.bonusWon.endsAt)} tarihine kadar`, `مكافأتك حتى ${fmtDay(m.bonusWon.endsAt)}`)}</span>}
                    {m.mine > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "2px 9px" }}>{say(lang, `您有 ${m.mine} 件`, `You have ${m.mine}`, `Sizde ${m.mine}`, `لديك ${m.mine}`)}</span>}
                  </div>
                  {(m.kind === "cat" || m.kind === "few" || (m.hiring && m.hiring.categories.length > 0)) && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {(m.hiring && m.hiring.categories.length ? m.hiring.categories.map((id) => ({ id, n: (m.categories.find((c) => c.id === id) || {}).n || 0 })) : m.categories).map((c) => (
                        <span key={c.id} style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 6, padding: "1px 6px", background: c.n ? "rgba(30,157,107,0.22)" : "rgba(192,54,44,0.25)", color: c.n ? "#8FE0BE" : "#FFB4AC", textDecoration: c.n ? "none" : "line-through" }}>{catName(lang, catById[c.id]) || c.id}</span>
                      ))}
                    </div>
                  )}
                  {m.hiring && m.hiring.note && <div style={{ fontSize: 12, color: "#FFD36B", fontWeight: 600, fontStyle: "italic" }}>“{m.hiring.note}” · Leap</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                    {stat(m.demand.garage, say(lang, "🚗 车库", "🚗 in garages", "🚗 garajda", "🚗 في المرائب"))}
                    {stat(m.demand.searches, say(lang, "🔍 搜索 30天", "🔍 searches 30 d", "🔍 arama 30 g", "🔍 بحث 30 يوماً"))}
                    {stat(m.demand.quotes, say(lang, "📝 询价", "📝 quotes", "📝 teklif", "📝 طلبات سعر"))}
                  </div>
                  {m.demand.emptySearches > 0 && <div style={{ fontSize: 11.5, fontWeight: 700, color: "#FFB4AC" }}>🔍 {say(lang, `${m.demand.emptySearches} 次搜索没有结果（30 天）`, `${m.demand.emptySearches} searches found nothing (30 days)`, `${m.demand.emptySearches} arama sonuç vermedi (30 gün)`, `${m.demand.emptySearches} عملية بحث بلا نتائج (30 يوماً)`)}</div>}
                  <div style={{ height: 5, borderRadius: 99, background: "rgba(255,255,255,0.12)", overflow: "hidden" }} title="demand"><div style={{ height: "100%", width: `${Math.round((m.demand.garage / maxGarage) * 100)}%`, background: "linear-gradient(90deg, #F9B317, #FFD36B)" }} /></div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: "auto" }}>
                    <button type="button" data-testid="opp-add" onClick={() => setChoose({ brandId: b.id, modelId: m.id, categoryId: data.ownCategories && m.missing && m.missing[0] ? m.missing[0] : null, carText: `${b.name} ${m.name}`, years: m.years || "", photo: m.photoUrl || b.photoUrl || null })} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>＋ {say(lang, "为此车型添加配件", "Add parts for this model", "Bu modele parça ekle", "أضف قطعاً لهذا الموديل")}</button>
                    {!SHOW_SUPPLY_OFFER ? null : m.leadSentAt ? <span style={{ fontSize: 11.5, fontWeight: 700, color: "#8FE0BE", alignSelf: "center" }}>✓ {say(lang, "已告知 Leap", "Leap was told", "Leap'e bildirildi", "تم إبلاغ Leap")} · {new Date(m.leadSentAt).toLocaleDateString(localeOf(lang))}</span>
                      : <button type="button" onClick={() => { setOpenLead(m.id); setLeadText(""); setLeadError(null); }} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.28)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{say(lang, "我能供应", "I can supply this", "Bunu tedarik edebilirim", "أستطيع توفيره")}</button>}
                  </div>
                  {SHOW_SUPPLY_OFFER && openLead === m.id && (
                    <div style={{ position: "relative", borderTop: "1px dashed rgba(255,255,255,0.2)", paddingTop: 8 }}>
                      <textarea value={leadText} onChange={(e) => setLeadText(e.target.value)} rows={2} maxLength={500} placeholder={say(lang, "选填：您有什么配件（例如：刹车片，库存 300）", "Optional: what you have (e.g. brake pads, 300 in stock)", "İsteğe bağlı: elinizde ne var (ör. fren balatası, 300 stok)", "اختياري: ما لديك (مثلاً: فحمات فرامل، 300 في المخزون)")}
                        style={{ ...font, width: "100%", boxSizing: "border-box", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)", color: "#fff", borderRadius: 8, padding: "7px 9px", fontSize: 13 }} />
                      {leadError && <div style={{ fontSize: 12, color: "#FFB4AC" }}>{leadError}</div>}
                      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                        <button type="button" disabled={sending} onClick={() => sendLead(m)} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{sending ? "…" : say(lang, "告诉 Leap", "Tell Leap", "Leap'e bildir", "أبلغ Leap")}</button>
                        <button type="button" onClick={() => setOpenLead(null)} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.28)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{say(lang, "取消", "Cancel", "Vazgeç", "إلغاء")}</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {/* patch-supplier-gaps-2: the weekly email */}
      <label data-testid="weekly-email" style={{ display: "flex", gap: 10, alignItems: "center", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", cursor: "pointer", fontSize: 13 }}>
        <input type="checkbox" checked={data.weeklyEmail !== false} disabled={weeklySaving} onChange={(e) => setWeekly(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.navy }} />
        <span><b>{say(lang, "每周邮件：您的品牌中的新空缺", "Weekly email: new gaps in your brands", "Haftalık e-posta: markalarınızdaki yeni boşluklar", "بريد أسبوعي: فجوات جديدة في ماركاتك")}</b><br /><span style={{ color: C.muted, fontSize: 12 }}>{say(lang, "每周一，仅在有新内容时发送。", "Mondays, only when there is something new.", "Pazartesi, yalnızca yeni bir şey olduğunda.", "كل اثنين، فقط عند وجود جديد.")}</span></span>
      </label>
      <div style={{ fontSize: 11.5, color: C.muted }}>{say(lang, "需求：车库 = 买家保存了这辆车；搜索 = 30 天内提到该车型的搜索；询价 = 90 天内的询价请求。我们不会显示其他供应商的名称。",
        "Demand: garages = buyers who saved this car; searches = searches naming the model in the last 30 days; quotes = quote requests in the last 90 days. Other suppliers' names are never shown.",
        "Talep: garaj = bu aracı kaydeden alıcılar; arama = son 30 günde modeli anan aramalar; teklif = son 90 gündeki teklif talepleri. Diğer tedarikçilerin adları gösterilmez.",
        "الطلب: المرائب = مشترون حفظوا هذه السيارة؛ البحث = عمليات بحث تذكر الموديل خلال 30 يوماً؛ طلبات السعر = خلال 90 يوماً. لا تُعرض أسماء الموردين الآخرين.")}</div>
    </div>
    </>
  );
}
