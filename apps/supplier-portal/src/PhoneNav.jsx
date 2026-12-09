// patch-supplier-responsive: the phone's menu. A bottom bar with the four most used pages and "More" (更多), which opens a sheet with
// every other page, the language, the account and Log out. Numbers (orders to accept, returns, messages) show as on the side menu.
import React, { useEffect, useState } from "react";
import { MoreHorizontal, X, LogOut } from "lucide-react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { tx } from "./i18n";

const BAR = ["overview", "orders", "products", "messages"];
// shorter names for the bar, where the menu's own name is long
const SHORT = { zh: { orders: "订单", products: "商品", messages: "消息" }, en: { messages: "Messages" } };

export default function PhoneNav({ items, activeId, label, iconFor, badgeFor, onGo, langToggle, profileName, onLogout }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const [open, setOpen] = useState(false);
  const bar = BAR.filter((id) => items.includes(id));
  const rest = items.filter((id) => !bar.includes(id));
  const moreActive = rest.includes(activeId);
  // patch-supplier-nav-counts: "More" shows the total of the numbers of the pages under it (returns, finance, ...)
  const moreN = rest.reduce((s, id) => { const b = badgeFor(id); return s + (b ? parseInt(b.text, 10) || 0 : 0); }, 0);
  const moreBadge = moreN > 0 ? { text: moreN > 99 ? "99+" : String(moreN), late: rest.some((id) => { const b = badgeFor(id); return b && b.late; }), tip: "" } : null;
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  const go = (id) => { setOpen(false); onGo(id); };
  const tab = (id, text, Icon, active, badge, onClick, testId) => (
    <button key={id} type="button" data-testid={testId} onClick={onClick} aria-current={active ? "page" : undefined}
      style={{ ...font, position: "relative", flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, border: "none", background: "transparent", color: active ? C.navy : C.muted, fontSize: 11, fontWeight: active ? 800 : 700, cursor: "pointer", padding: "6px 2px" }}>
      <span style={{ width: 48, height: 28, borderRadius: 999, display: "grid", placeItems: "center", background: active ? C.signal : "transparent", color: active ? C.onSignal : "inherit" }}><Icon size={20} /></span>
      <span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</span>
      {badge && <span aria-label={badge.tip} style={{ position: "absolute", top: 3, insetInlineStart: "calc(50% + 8px)", minWidth: 17, height: 17, padding: "0 4px", boxSizing: "border-box", borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, background: badge.late ? C.red : C.signal, color: badge.late ? "#fff" : C.onSignal, ...(badge.dot ? { minWidth: 10, width: 10, height: 10, padding: 0, top: 6 } : {}) }}>{badge.text}</span>}
    </button>
  );
  return (
    <>
      <nav aria-label={tx(lang, "主菜单", "Main menu")} data-leap-phone-nav="" style={{ position: "fixed", insetInline: 0, bottom: 0, zIndex: 900, display: "flex", height: 64, paddingBottom: "env(safe-area-inset-bottom, 0px)", background: "#fff", borderTop: `1px solid ${C.line}`, boxShadow: "0 -4px 16px rgba(11,49,70,0.06)" }}>
        {bar.map((id) => tab(id, (SHORT[lang] && SHORT[lang][id]) || label(id), iconFor(id), activeId === id && !open, badgeFor(id), () => go(id), `phone-nav-${id}`))}
        {tab("more", tx(lang, "更多", "More"), MoreHorizontal, moreActive || open, moreBadge, () => setOpen((v) => !v), "phone-nav-more")}
      </nav>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={tx(lang, "更多", "More")} data-leap-phone-sheet="" onClick={() => setOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 950, background: "rgba(7,32,47,0.45)", display: "flex", alignItems: "flex-end" }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...font, width: "100%", maxHeight: "85vh", overflowY: "auto", background: C.navy, color: "#fff", borderRadius: "18px 18px 0 0", padding: "10px 14px calc(18px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 4px 12px" }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><bdi>{profileName}</bdi></div>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.signal, letterSpacing: "0.08em", textTransform: "uppercase" }}>{tx(lang, "供应商门户", "Supplier portal")}</div>
              </div>
              <button type="button" aria-label={tx(lang, "关闭", "Close")} onClick={() => setOpen(false)} style={{ width: 44, height: 44, borderRadius: 12, border: "1px solid rgba(255,255,255,0.16)", background: "transparent", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              {rest.map((id) => {
                const Icon = iconFor(id); const b = badgeFor(id); const on = activeId === id;
                return (
                  <button key={id} type="button" data-testid={`phone-more-${id}`} onClick={() => go(id)} aria-current={on ? "page" : undefined}
                    style={{ ...font, position: "relative", display: "flex", alignItems: "center", gap: 10, minHeight: 52, padding: "0 12px", borderRadius: 12, border: "none", background: on ? C.navyDeep : "rgba(255,255,255,0.07)", boxShadow: on ? `inset 3px 0 0 ${C.signal}` : "none", color: "#fff", fontSize: 13.5, fontWeight: 700, textAlign: "start", cursor: "pointer" }}>
                    <span style={{ color: on ? C.signal : C.onNavyMuted, display: "inline-flex" }}><Icon size={19} /></span>
                    <span style={{ flex: 1, minWidth: 0 }}>{label(id)}</span>
                    {b && <span style={{ minWidth: 18, height: 18, padding: "0 5px", boxSizing: "border-box", borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 800, background: b.late ? C.red : C.signal, color: b.late ? "#fff" : C.onSignal }}>{b.text}</span>}
                  </button>
                );
              })}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.12)", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 auto" }}>{langToggle}</div>
              <button type="button" onClick={() => { setOpen(false); onLogout(); }} style={{ ...font, display: "inline-flex", alignItems: "center", gap: 6, height: 44, padding: "0 16px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.2)", background: "transparent", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                <LogOut size={16} /> {tx(lang, "退出登录", "Log out")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
