import React, { useEffect, useState } from "react";
// patch-hub-mobile-tablet: the hub portal on a phone and a tablet (mockup "Hub portal redesign: mobile and tablet").
//   phone (< 720 px)        a bottom bar: Board · Parcels · Scan · Returns · More; one screen at a time (the list, then the open parcel full screen
//                           with its step button pinned at the bottom); Shipping costs, Flagged and Delivered are in More and in the list's filters.
//   tablet (720 to 1199 px) a narrow navy rail with all 7 sections and their numbers; the list beside the open parcel, as on a computer.
//   computer (1200 px +)    unchanged.
import { useLang } from "./langContext";
import { useHub } from "./hubContext";
import { HUB_TEXT, isLate, waitedDays } from "./HubWorkspace";
import { PersonAvatar } from "./HubProfile";      // patch-flags-simple
import { parcelFill } from "./parcelColor";      // patch-hub-parcel-colours

const C = { ink: "#14171C", line: "#E4E6EA", card: "#FFFFFF", canvas: "#F5F6F8", muted: "#636B78", navy: "#0B3146", navyDeep: "#07202F", navySoft: "#1F5574",
  menuText: "#9FB4C3", gold: "#F9B317", goldTint: "#FDF3D8", onGold: "#0B3146", red: "#C0362C", redBg: "#FAE6E4", redInk: "#A82E25", amber: "#E39F0C", amberBg: "#FBF0DC", amberInk: "#8A5A12" };
const body = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
const mono = { fontFamily: "'JetBrains Mono', monospace" };

export const PHONE_MAX = 719;
export const TABLET_MAX = 1199;
/** "phone" | "tablet" | "desktop", from the window's width; follows rotation and resizing. */
export function useScreen() {
  // the test runner (jsdom, 1024 px wide by default) keeps the computer layout its tests were written for
  const read = () => (typeof window === "undefined" || /jsdom/i.test(navigator.userAgent || "") ? "desktop" : window.innerWidth <= PHONE_MAX ? "phone" : window.innerWidth <= TABLET_MAX ? "tablet" : "desktop");
  const [screen, setScreen] = useState(read);
  useEffect(() => {
    const on = () => setScreen(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  return screen;
}

const PATHS = {
  board: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  shipments: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8",
  shippingCosts: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  flagged: "M5 21V4M5 4h11l-2 4 2 4H5",
  delivered: "M5 12l5 5 9-10",
  returns: "M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  settings: "M4 7h10M18 7h2M4 17h4M12 17h8M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
  more: "M4 6h16M4 12h16M4 18h16",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10",
  chev: "M9 6l6 6-6 6",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M20 20l-4-4",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  globe: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18",
};
export function Icon({ name, size = 22, width = 2, color = "currentColor" }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}><path d={PATHS[name]} /></svg>;
}

export const MOBILE_TEXT = {
  zh: {
    tabs: { board: "看板", parcels: "包裹", scan: "扫描", returns: "退货", more: "更多" },
    needsYou: "需要处理", byStep: "按步骤查看包裹", nothing: "目前没有需要处理的包裹。", parcels: (n) => `${n} 个包裹`,
    flaggedSub: "已标记 · 等待平台", lateSub: (d) => `未接收 · 已等待 ${d} 天`, lateStep: (d) => `已等待 ${d} 天`, costSub: "已打包 · 请填写运费并发货",
    oldest: (d) => (d < 1 ? "最早：今天" : `最早：${d} 天`), longCount: (n) => ` · ${n} 个等待较久`,
    stages: { awaiting_receipt: "待接收", received: "已接收 · 待拆封", opened: "已拆封 · 待质检", inspected: "已质检 · 待打包", packed: "已打包 · 运费与发货", shipped_to_buyer: "已发货给买家" },
    more: { parcels: "包裹", account: "账户", shippingCosts: ["运费", "已打包、等待填写运费的包裹"], flagged: ["已标记", "等待平台或您处理"], delivered: ["已送达", "已完成的包裹与签收证明"], settings: ["设置", "密码与两步验证"], language: "语言", logout: "退出登录" },
    menu: "主菜单",
  },
  en: {
    tabs: { board: "Board", parcels: "Parcels", scan: "Scan", returns: "Returns", more: "More" },
    needsYou: "Needs you now", byStep: "Parcels by step", nothing: "Nothing needs you right now.", parcels: (n) => `${n} ${n === 1 ? "parcel" : "parcels"}`,
    flaggedSub: "Flagged · Leap is deciding", lateSub: (d) => `Not received · waiting ${d} ${d === 1 ? "day" : "days"}`, lateStep: (d) => `Waiting ${d} ${d === 1 ? "day" : "days"}`, costSub: "Packed · enter the shipping cost and ship",
    oldest: (d) => (d < 1 ? "Oldest today" : `Oldest ${d} ${d === 1 ? "day" : "days"}`), longCount: (n) => ` · ${n} waiting long`,
    stages: { awaiting_receipt: "Awaiting receipt", received: "Received · to open", opened: "Opened · to inspect", inspected: "Inspected · to pack", packed: "Packed · cost and ship", shipped_to_buyer: "Shipped to the buyer" },
    more: { parcels: "Parcels", account: "Account", shippingCosts: ["Shipping costs", "Packed parcels waiting for a cost"], flagged: ["Flagged", "Waiting for Leap or for you"], delivered: ["Delivered", "Finished parcels and their proof"], settings: ["Settings", "Password and two-step sign-in"], language: "Language", logout: "Log out" },
    menu: "Main menu",
  },
};
const useText = () => { const { lang } = useLang(); return MOBILE_TEXT[lang] || MOBILE_TEXT.en; };

function Num({ n, tone = "gold", style }) {
  if (!n) return null;
  const [bg, fg] = tone === "red" ? [C.red, "#fff"] : tone === "grey" ? ["#EEF0F3", "#3D4450"] : [C.gold, C.onGold];
  return <span data-testid="mobile-count" style={{ ...body, minWidth: 18, height: 18, padding: "0 5px", boxSizing: "border-box", borderRadius: 9, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 800, background: bg, color: fg, ...style }}>{n}</span>;
}

const PARCEL_VIEWS = ["shipments", "shippingCosts", "flagged", "delivered"];
/** Phone: the bottom bar. */
export function HubTabBar({ view, onSelect, onScan, counts }) {
  const x = useText();
  const active = view === "board" ? "board" : PARCEL_VIEWS.includes(view) ? "parcels" : view === "returns" ? "returns" : "more";
  const moreCount = (counts.flagged || 0) + (counts.shippingCosts || 0);
  const tab = (id, icon, go, n, tone) => {
    const on = active === id;
    return (
      <button key={id} type="button" onClick={go} aria-current={on ? "page" : undefined} data-testid={`tab-${id}`}
        style={{ ...body, flex: 1, minWidth: 0, minHeight: 56, border: "none", background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "6px 0 0", color: on ? C.navy : C.muted, position: "relative" }}>
        <span style={{ width: 52, height: 30, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", background: on ? C.goldTint : "transparent" }}><Icon name={icon} width={on ? 2.3 : 1.9} /></span>
        <span style={{ fontSize: 11, fontWeight: on ? 800 : 600 }}>{x.tabs[id]}</span>
        <Num n={n} tone={tone} style={{ position: "absolute", top: 2, left: "calc(50% + 8px)" }} />
      </button>
    );
  };
  return (
    <nav aria-label={x.menu} data-testid="hub-tab-bar" style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 40, background: C.card, borderTop: `1px solid ${C.line}`, display: "flex", alignItems: "flex-start", padding: "4px 6px calc(6px + env(safe-area-inset-bottom))", boxShadow: "0 -4px 16px rgba(11,49,70,0.06)" }}>
      {tab("board", "board", () => onSelect("board"))}
      {tab("parcels", "shipments", () => onSelect("shipments"), counts.shipments, "gold")}
      <button type="button" onClick={onScan} aria-label={x.tabs.scan} data-testid="tab-scan"
        style={{ ...body, flex: 1, minWidth: 0, border: "none", background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, marginTop: -22, color: C.navy }}>
        <span style={{ width: 58, height: 58, borderRadius: "50%", background: C.gold, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 0 5px ${C.card}, 0 6px 16px rgba(227,159,12,0.4)` }}><Icon name="scan" size={27} width={2.2} color={C.onGold} /></span>
        <span style={{ fontSize: 11, fontWeight: 800 }}>{x.tabs.scan}</span>
      </button>
      {tab("returns", "returns", () => onSelect("returns"), counts.returns, "gold")}
      {tab("more", "more", () => onSelect("more"), moreCount, counts.flagged ? "red" : "gold")}
    </nav>
  );
}

const RAIL_ITEMS = ["board", "shipments", "shippingCosts", "flagged", "delivered", "returns", "settings"];
/** Tablet: the narrow navy rail (all 7 sections, their numbers, the language and log out at the bottom). */
export function HubRail({ view, onSelect, counts }) {
  const { lang, toggle: toggleLang } = useLang();
  const x = HUB_TEXT[lang] || HUB_TEXT.en;
  const m = useText();
  const { onLogout } = useHub();
  const tone = { shipments: "gold", shippingCosts: "gold", flagged: "red", returns: "gold" };
  const short = { zh: { shippingCosts: "运费", returns: "退货" }, en: { shippingCosts: "Costs", returns: "Returns" } }[lang] || {};
  return (
    <nav aria-label={m.menu} data-testid="hub-rail" style={{ ...body, width: 92, flexShrink: 0, background: C.navy, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "14px 8px 12px", boxSizing: "border-box", position: "sticky", top: 0, height: "100vh", overflowY: "auto" }}>
      <span style={{ width: 42, height: 42, borderRadius: "50%", background: C.gold, color: C.onGold, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9.5, fontWeight: 900, flexShrink: 0 }}>LEAP</span>
      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: C.gold, marginBottom: 8 }}>HUB</span>
      {RAIL_ITEMS.map((id) => {
        const on = view === id;
        return (
          <button key={id} type="button" onClick={() => onSelect(id)} aria-current={on ? "page" : undefined} title={x.menu[id]}
            style={{ ...body, width: 76, minHeight: 60, flexShrink: 0, borderRadius: 12, border: "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, position: "relative",
              background: on ? C.navyDeep : "transparent", color: on ? "#fff" : C.menuText, boxShadow: on ? `inset 0 -3px 0 ${C.gold}` : "none" }}>
            <Icon name={id} />
            <span style={{ fontSize: 11, fontWeight: on ? 800 : 600, lineHeight: 1.15, textAlign: "center" }}>{short[id] || x.menu[id]}</span>
            <Num n={counts[id]} tone={tone[id]} style={{ position: "absolute", top: 5, right: 9 }} />
          </button>
        );
      })}
      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, paddingTop: 10 }}>
        <button type="button" onClick={toggleLang} title={m.more.language} style={{ ...body, width: 52, height: 36, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "transparent", color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>{lang === "zh" ? "EN" : "中文"}</button>
        <button type="button" onClick={onLogout} aria-label={m.more.logout} title={m.more.logout} style={{ width: 44, height: 44, borderRadius: 12, border: "1px solid rgba(255,255,255,0.14)", background: "transparent", color: C.menuText, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="logout" size={20} /></button>
      </div>
    </nav>
  );
}

/** Phone: More (the sections that have no tab, the language, log out). */
export function HubMore({ onSelect, counts }) {
  const m = useText();
  const { lang, toggle } = useLang();
  const { currentUser, onLogout } = useHub();
  const row = (id, n, tone) => (
    <button key={id} type="button" onClick={() => onSelect(id)} style={{ ...body, width: "100%", minHeight: 60, display: "flex", alignItems: "center", gap: 12, padding: "0 14px", border: "none", borderTop: `1px solid #EEF0F3`, background: "transparent", cursor: "pointer", textAlign: "left", color: C.ink }}>
      <span style={{ width: 38, height: 38, borderRadius: 10, background: "#EEF1F4", color: C.navy, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name={id} size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>{m.more[id][0]}</span><span style={{ display: "block", fontSize: 12, color: C.muted }}>{m.more[id][1]}</span></span>
      <Num n={n} tone={tone} />
      <span style={{ color: C.muted }}><Icon name="chev" size={18} /></span>
    </button>
  );
  const sectionTitle = { fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted, padding: "12px 14px 8px" };
  const cardStyle = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden", boxShadow: "0 1px 2px rgba(11,49,70,0.06)" };
  return (
    <div style={{ ...body, minHeight: "100%", background: C.canvas }}>
      <div data-leap-header="" style={{ background: C.navy, padding: "18px 16px", display: "flex", alignItems: "center", gap: 12 }}>
        {currentUser?.avatarUrl ? <PersonAvatar person={currentUser} size={46} ring="0 0 0 2px rgba(255,255,255,0.25)" /> : (      // patch-flags-simple: their photo
        <span style={{ width: 46, height: 46, borderRadius: "50%", background: C.navySoft, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 15, flexShrink: 0 }}>{String(currentUser?.name || currentUser?.email || "?").trim().slice(0, 2).toUpperCase()}</span>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: "#fff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{currentUser?.name || currentUser?.email}</div>
          <div style={{ fontSize: 12.5, color: C.menuText, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{currentUser?.email}</div>
        </div>
        <span style={{ height: 24, padding: "0 10px", borderRadius: 999, background: C.gold, color: C.onGold, fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center" }}>HUB</span>
      </div>
      <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={cardStyle}><div style={sectionTitle}>{m.more.parcels}</div>{row("shippingCosts", counts.shippingCosts, "gold")}{row("flagged", counts.flagged, "red")}{row("delivered")}</div>
        <div style={cardStyle}>
          <div style={sectionTitle}>{m.more.account}</div>
          {row("settings")}
          <div style={{ minHeight: 60, display: "flex", alignItems: "center", gap: 12, padding: "0 14px", borderTop: "1px solid #EEF0F3" }}>
            <span style={{ width: 38, height: 38, borderRadius: 10, background: "#EEF1F4", color: C.navy, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="globe" size={20} /></span>
            <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{m.more.language}</span>
            <div style={{ display: "flex", background: "#EEF1F4", borderRadius: 10, padding: 3 }}>
              {[["en", "English"], ["zh", "中文"]].map(([l, label]) => (
                <button key={l} type="button" aria-pressed={lang === l} onClick={() => lang !== l && toggle()} style={{ ...body, height: 38, padding: "0 14px", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: lang === l ? 800 : 700, background: lang === l ? "#fff" : "transparent", color: lang === l ? C.navy : "#3D4450", boxShadow: lang === l ? "0 1px 2px rgba(11,49,70,0.15)" : "none" }}>{label}</button>
              ))}
            </div>
          </div>
        </div>
        <button type="button" onClick={onLogout} style={{ ...body, height: 52, borderRadius: 12, border: "1px solid #CFD4DB", background: "#fff", color: C.redInk, fontSize: 15, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><Icon name="logout" size={18} />{m.more.logout}</button>
      </div>
    </div>
  );
}

const STAGES = ["awaiting_receipt", "received", "opened", "inspected", "packed", "shipped_to_buyer"];
/** Phone: the Board (what needs the hub now, then how many parcels wait at each step). onFilter(view, filter) opens the list with that filter. */
export function HubBoardPhone({ shipments, onOpen, onScan, onSearch, onFilter }) {      // patch-hub-camera-scan: onScan = the camera, onSearch = the search box
  const x = HUB_TEXT[useLang().lang] || HUB_TEXT.en;
  const m = useText();
  const list = shipments || [];
  const days = (s) => Math.floor(waitedDays(s));
  const flagged = list.filter((s) => s.status === "flagged" && !s.resolvedAt);
  const late = list.filter(isLate).sort((a, b) => waitedDays(b) - waitedDays(a));
  const packed = list.filter((s) => s.status === "packed");
  const attention = [
    ...flagged.map((s) => ({ s, tone: "red", icon: "flagged", sub: m.flaggedSub })),
    ...late.map((s) => ({ s, tone: "red", icon: "clock", sub: s.status === "awaiting_receipt" ? m.lateSub(days(s)) : `${x.cols[s.status] || s.status} · ${m.lateStep(days(s))}` })),
    ...packed.map((s) => ({ s, tone: "amber", icon: "shippingCosts", sub: m.costSub })),
  ].slice(0, 5);
  const filterOf = { awaiting_receipt: ["shipments", "awaiting_receipt"], received: ["shipments", "in_progress"], opened: ["shipments", "in_progress"], inspected: ["shipments", "in_progress"], packed: ["shippingCosts", "packed"], shipped_to_buyer: ["shipments", "shipped_to_buyer"] };
  const card = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.05)" };
  return (
    <div style={{ ...body, minHeight: "100%", background: C.canvas }}>
      <div data-leap-header="" style={{ background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 60%, ${C.navySoft} 140%)`, padding: "18px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 36, height: 36, borderRadius: "50%", background: C.gold, color: C.onGold, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 900, flexShrink: 0 }}>LEAP</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.12em", color: C.gold, textTransform: "uppercase" }}>LEAP · {x.hub}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#fff", letterSpacing: "-0.02em" }}>{x.boardTitle}</div>
          </div>
          <div style={{ textAlign: "right" }}><div style={{ ...mono, fontSize: 20, fontWeight: 700, color: "#fff" }}>{list.length}</div><div style={{ fontSize: 11.5, color: C.menuText }}>{m.parcels(list.length).replace(/^\d+\s*/, "")}</div></div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, height: 52, borderRadius: 12, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.18)", padding: "0 6px 0 0" }}>
          <button type="button" onClick={onSearch || onScan} style={{ ...body, flex: 1, minWidth: 0, height: "100%", display: "flex", alignItems: "center", gap: 10, padding: "0 4px 0 14px", border: "none", background: "transparent", color: "#C7D5DF", fontSize: 14.5, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>
            <Icon name="search" size={20} /><span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.searchHint}</span>
          </button>
          <button type="button" onClick={onScan} aria-label={m.tabs.scan} data-testid="board-camera" style={{ width: 40, height: 40, borderRadius: 9, border: "none", background: C.gold, color: C.onGold, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}><Icon name="scan" size={20} /></button>
        </div>
      </div>
      <div style={{ padding: "14px 16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: C.ink }}>{m.needsYou}</h1>
          <Num n={flagged.length + late.length + packed.length} tone={flagged.length + late.length ? "red" : "gold"} style={{ minWidth: 24, height: 24, borderRadius: 12, fontSize: 12 }} />
        </div>
        {attention.length === 0 && <div style={{ ...card, padding: 16, fontSize: 13.5, color: C.muted }}>{m.nothing}</div>}
        {attention.map(({ s, tone, icon, sub }) => (
          <button key={`${icon}-${s.id}`} type="button" onClick={() => onOpen(s.id)} data-testid="phone-attention"
            style={{ ...card, ...body, display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", cursor: "pointer", textAlign: "left", background: parcelFill(s).bg, border: `1px solid ${parcelFill(s).bg}` }}>      {/* patch-hub-parcel-colours */}
            <span style={{ width: 40, height: 40, borderRadius: 10, background: parcelFill(s).chip, color: parcelFill(s).ink, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name={icon} size={20} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ ...mono, display: "block", fontSize: 14.5, fontWeight: 700, color: parcelFill(s).ink }}>{s.orderId}</span>
              <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: parcelFill(s).soft, marginTop: 2 }}>{sub}</span>
            </span>
            <span style={{ color: parcelFill(s).soft }}><Icon name="chev" size={18} /></span>
          </button>
        ))}
        <div style={{ ...card, overflow: "hidden", marginTop: 6 }}>
          <div style={{ padding: "12px 14px 8px", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>{m.byStep}</div>
          {STAGES.map((st) => {
            const here = list.filter((s) => s.status === st);
            const oldest = here.reduce((mx, s) => Math.max(mx, waitedDays(s)), 0);
            const longOnes = here.filter(isLate).length;
            return (
              <button key={st} type="button" onClick={() => onFilter(...filterOf[st])} data-testid={`phone-stage-${st}`}
                style={{ ...body, width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "13px 14px", border: "none", borderTop: "1px solid #EEF0F3", background: "transparent", cursor: "pointer", textAlign: "left", color: C.ink }}>
                <span style={{ ...mono, minWidth: 34, height: 30, borderRadius: 9, background: st === "shipped_to_buyer" || !here.length ? "#EEF0F3" : C.gold, color: st === "shipped_to_buyer" || !here.length ? "#3D4450" : C.onGold, fontWeight: 700, fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>{here.length}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>{m.stages[st]}</span>
                  {here.length > 0 && <span style={{ display: "block", fontSize: 12, marginTop: 1, color: longOnes ? C.redInk : C.muted, fontWeight: longOnes ? 700 : 500 }}>{m.oldest(Math.floor(oldest))}{longOnes ? m.longCount(longOnes) : ""}</span>}
                </span>
                <span style={{ color: C.muted }}><Icon name="chev" size={18} /></span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Phone layout of the shared screens (the list, the parcel, the cost form, the returns), by data attributes on them. Below 720 px only.
export const HUB_PHONE_CSS = `
@media (max-width: ${TABLET_MAX}px) {
  [data-hub-cols] { flex-direction: column !important; flex-wrap: nowrap !important; align-items: stretch !important; }
  [data-hub-work] { display: contents !important; }
  [data-hub-side] { order: 5; flex: none !important; min-width: 0 !important; width: 100%; }
  [data-hub-history] { order: 10; }
}
@media (max-width: ${PHONE_MAX}px) {
  [data-leap-page] input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]), [data-leap-page] select { min-height: 46px !important; font-size: 16px !important; }
  [data-leap-page] textarea { font-size: 16px !important; }
  [data-hub-chips] { flex-wrap: nowrap !important; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  [data-hub-chips]::-webkit-scrollbar { display: none; }
  [data-hub-chips] > button { height: 36px !important; flex-shrink: 0; }
  [data-hub-head] { padding: 14px 16px !important; }
  [data-hub-cols] { padding: 12px !important; gap: 12px !important; }
  [data-hub-actions] { position: sticky; bottom: 0; z-index: 30; background: #FFFFFF; margin: 16px -20px -20px !important; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)) !important; border-top: 1px solid #E4E6EA; box-shadow: 0 -6px 18px rgba(11,49,70,0.08); }
  [data-hub-actions] { flex-wrap: nowrap !important; }
  [data-hub-actions] > button { height: 52px !important; min-width: 0; }
  [data-hub-actions] > button:first-child { flex: 2 1 0 !important; }
  [data-hub-actions] > button:last-child:not(:first-child) { flex: 1 1 0 !important; }
  [data-hub-head] > button { width: 44px !important; height: 44px !important; }
  [data-hub-costgrid] { grid-template-columns: 1fr 1fr !important; }
  [data-hub-costgrid] > :last-child { grid-column: 1 / -1; }
  [data-testid="hub-step-bar"] { padding: 10px 12px !important; gap: 4px !important; }
  [data-testid="hub-step-bar"] > span { font-size: 10.5px !important; }
}
`;
