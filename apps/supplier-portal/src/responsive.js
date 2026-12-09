// patch-supplier-responsive: the supplier portal on any web device. The layout follows the screen width:
//   computer  1100 px and wider: the full side menu (it can still be folded to icons)
//   tablet    700 to 1099 px: the side menu is an icon rail (the name shows when an icon is held or hovered)
//   phone     under 700 px: no side menu; a bottom bar (Overview, Orders, Products, Messages, More) and phone-sized pages
// Pages keep their own code: RESPONSIVE_CSS below fits them to the smaller screens (padding, tables that scroll sideways, rows that wrap,
// windows that fit the screen, 16 px inputs so a phone does not zoom in).
import { useEffect, useState } from "react";

export const PHONE_MAX = 699;
export const TABLET_MAX = 1099;
export const screenFor = (w) => (w <= PHONE_MAX ? "phone" : w <= TABLET_MAX ? "tablet" : "computer");

/** "phone" | "tablet" | "computer", updated when the window is resized or the device is turned. */
export function useScreen() {
  const [screen, setScreen] = useState(() => (typeof window === "undefined" ? "computer" : screenFor(window.innerWidth)));
  useEffect(() => {
    const on = () => setScreen(screenFor(window.innerWidth));
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  return screen;
}

const P = "[data-leap-screen=phone]";
const T = "[data-leap-screen=tablet]";
const PT = (sel) => `${P} ${sel}, ${T} ${sel}`;
export const RESPONSIVE_CSS = `
${P} [data-leap-side], ${T} [data-leap-menu-toggle] { display: none !important; }
${P} { flex-direction: column; }
${P} > main { padding-bottom: calc(64px + env(safe-area-inset-bottom, 0px)); }
${PT("[data-leap-header]")} { padding-left: 16px !important; padding-right: 16px !important; }
${P} [data-leap-header] { padding-top: 14px !important; }
${P} [data-leap-header] > div:nth-child(2) { gap: 10px !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child { flex-basis: 100% !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(2) { font-size: 22px !important; line-height: 28px !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(3) { font-size: 12px !important; }
${P} [data-leap-header-tools] { flex: 1 1 100% !important; flex-shrink: 1 !important; min-width: 0; gap: 8px !important; }
${P} [data-leap-header-tools] > :first-child { flex: 1 1 auto; min-width: 0; }
${P} [data-leap-header-tools] > :first-child input { width: 100% !important; min-width: 0 !important; }
${PT("[data-testid=account-menu] > span:last-child")} { display: none !important; }
${PT("[data-testid=account-menu]")} { padding: 2px !important; }
${P} [data-leap-tabbar], ${P} [data-leap-tabbar] [role=tablist] { flex-wrap: nowrap !important; }
${P} [data-leap-tabbar] { overflow-x: auto; scrollbar-width: none; margin: 0 -16px; padding-left: 16px !important; padding-right: 16px !important; }
${P} [data-leap-tabbar]::-webkit-scrollbar { display: none; }
${P} [data-leap-tabbar] [role=tab] { flex: none !important; white-space: nowrap; }
${P} [data-leap-page] [style*="padding: 24px"] { padding: 12px !important; }
${P} [data-leap-page] [style*="padding: 24px 24px"] { padding: 12px !important; }
${P} [data-leap-page] [style*="padding: 20px"] { padding: 12px !important; }
${P} [data-leap-page] [style*="padding: 18px"] { padding: 12px !important; }
${P} [data-leap-page] [style*="margin: 16px 24px 0"] { margin: 12px 12px 0 !important; }
${PT("[data-leap-page] table")} { display: block; overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; }
${PT("[data-leap-page] table tbody td:not(:last-child)")} { min-width: 104px; }
${P} [data-leap-page] th { padding: 10px 12px !important; }
${P} [data-leap-page] tbody td { padding: 11px 12px !important; }
${P} [data-leap-page] [style*="display: flex"]:not([style*="flex-direction: column"]):not([style^="height: "]):not([style*="; height: "]) { flex-wrap: wrap; }
${P} [data-leap-page] [style*="display: flex"] > * { min-width: 0; }
${P} [data-leap-page] [style*="display: flex"]:not([style*="flex-direction: column"]) > [style*="flex-direction: column"][style*="flex: "] { flex-basis: 100% !important; }
${P} [data-leap-tabbar] > *, ${P} [data-leap-tabbar] [role=tablist] > * { flex: none !important; min-width: auto !important; }
${P} [data-leap-page] [style*="display: grid"] > * { min-width: 0; }
${P} [data-leap-page] [style*="grid-auto-flow: column"] { grid-auto-flow: row !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
${P} [data-leap-page] [style*="display: flex"][style*="nowrap"], ${P} [data-leap-page] [role=tablist] { flex-wrap: nowrap; }
${P} [data-leap-page] [style*="grid-template-columns: repeat(4"], ${P} [data-leap-page] [style*="grid-template-columns: repeat(3"] { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
${T} [data-leap-page] [style*="grid-template-columns: repeat(4"] { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
${T} [data-leap-page] [style*="grid-template-columns: 260px"] { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
${P} [data-leap-page] [style*="grid-template-columns: 1fr 1fr"], ${P} [data-leap-page] [style*="grid-template-columns: 2fr"], ${P} [data-leap-page] [style*="grid-template-columns: 3fr"] { grid-template-columns: minmax(0, 1fr) !important; }
${P} [data-leap-page] [style*="grid-template-columns: "]:not([style*="repeat("]) { grid-template-columns: minmax(0, 1fr) !important; }
${P} [data-leap-page] [style*="max-width"] { max-width: 100% !important; }
${P} [data-leap-page] img, ${P} [data-leap-page] video, ${P} [data-leap-page] canvas { max-width: 100%; }
${P} input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), ${P} select, ${P} textarea { font-size: 16px !important; }
${P} [role=dialog] { padding: 10px !important; }
${P} [role=dialog] > div, ${P} [aria-modal=true] > div { max-width: calc(100vw - 20px) !important; max-height: calc(100vh - 20px); overflow-y: auto; box-sizing: border-box; }
${P} [role=menu] { max-width: calc(100vw - 24px); }
${P} [data-leap-tabs-row] { flex-wrap: wrap; align-items: stretch !important; }
${P} [data-leap-tabs-row] > :last-child { flex: 1 1 100%; order: -1; margin-top: 4px; }
${T} [data-leap-orders-table] { display: table !important; }
${T} [data-leap-orders-table] tbody td:not(:last-child) { min-width: 0; }
${T} [data-leap-orders-table] th:nth-child(3), ${T} [data-leap-orders-table] td:nth-child(3) { display: none; }
${P} [data-msg-list], ${P} [data-msg-phone] { width: 100% !important; }
${P} [data-msg-phone] { height: calc(100vh - 150px) !important; min-height: 380px !important; }
${T} [data-msg-phone] { flex: 1 1 340px; width: auto !important; }
`;
