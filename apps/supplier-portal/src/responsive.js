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
${P} [data-leap-page] [style*="grid-template-columns: repeat(4"], ${P} [data-leap-page] [style*="grid-template-columns: repeat(3"]:not([style*="repeat(3, 1fr)"]) { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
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
/* patch-supplier-phone-fixes: phone pages as in the "Phone fixes" mockup */
${P} [data-opp-who] { flex-direction: column !important; align-items: stretch !important; flex-wrap: nowrap !important; gap: 6px !important; }
${P} [data-opp-text] { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${P} [data-opp-desk] { display: none; }
${P} [data-opp-label] { display: block !important; }
${P} [data-opp-label], ${P} [data-opp-cap] { font-size: 10.5px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; margin-top: 4px; }
${P} [data-opp-tiles] { display: flex !important; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 2px 0 4px; }
${P} [data-opp-tiles]::-webkit-scrollbar { display: none; }
${P} [data-opp-tiles] > * { flex: none !important; width: 56px !important; height: 56px !important; border-radius: 11px !important; }
${P} [data-opp-stats] { flex-wrap: nowrap !important; justify-content: space-between; gap: 6px !important; }
${P} [data-opp-sum] { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px !important; }
${P} [data-opp-sum] > div { padding: 6px !important; min-width: 0; }
${P} [data-opp-sum] > div > div:first-child { font-size: 16px !important; }
${P} [data-opp-sum] > div > div:last-child { font-size: 9px !important; letter-spacing: 0 !important; line-height: 1.25; }
${P} [data-pb-segs] { flex-direction: column; align-items: stretch !important; flex-wrap: nowrap !important; gap: 8px !important; }
${P} [data-pb-seg] { display: flex !important; flex-direction: column; align-items: flex-start !important; gap: 4px !important; }
${P} [data-pb-seg] > [role=group] { display: flex !important; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
${P} [data-pb-seg] > [role=group]::-webkit-scrollbar { display: none; }
${P} [data-pb-seg] > [role=group] > button { flex: none; }
${P} [data-pb-segs] > span:not([data-pb-seg]) { margin: 0 !important; }
${P} [data-pb-picks] { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px !important; }
${P} [data-pb-picks] label { width: 100%; height: 40px !important; justify-content: space-between; min-width: 0; padding-inline-end: 8px !important; }
${P} [data-pb-picks] label > select { flex: 1; min-width: 0; max-width: none !important; text-align: end; }
${P} [data-pb-price] { grid-column: 1 / -1; order: 2; height: 40px !important; justify-content: space-between; }
${P} [data-pb-price] input { flex: 1; width: auto !important; min-width: 0; height: 30px !important; }
${P} [data-pb-sort] { margin: 0 !important; display: block; min-width: 0; }
${P} [data-pb-picks] > button { grid-column: 1 / -1; order: 3; justify-content: center; }
${P} [data-testid=supplier-product-grid], ${P} [data-testid=drafts-grid] { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 10px !important; }
${P} [data-testid=drafts-grid] { padding: 0 0 8px !important; }
${P} [data-testid=draft-card] > div:first-child { aspect-ratio: 1 / 1 !important; }
${P} [data-testid=supplier-product-card] > div:first-child { margin: 8px 8px 0 !important; }
${P} [data-testid=supplier-product-card] > div:nth-last-child(2), ${P} [data-testid=draft-card] > div:nth-child(2) { padding: 8px 10px !important; }
${P} [data-testid=supplier-product-card] > div:last-child { padding: 8px 10px !important; gap: 6px !important; }
${P} [data-testid=supplier-product-card] > div:last-child > button { padding: 0 10px !important; }
${P} [data-testid=vehicle-3col] > [data-testid=picker-versions] { border: none !important; border-top: 1px dashed #D5DAE1 !important; padding: 12px 0 0 !important; }
${P} [data-vp-photo] { display: flex; flex-direction: column; align-items: center; text-align: center; }
${P} [data-vp-fields] { height: auto !important; }
${P} [data-navy-form] [style*="repeat(3, minmax(0"] > :first-child, ${P} [data-navy-form] [style*="repeat(3, minmax(0"] > :last-child { grid-column: 1 / -1; }
${P} [data-testid=stock-field] > div:first-child { flex-wrap: nowrap !important; }
${P} [data-testid=stock-field] > div:first-child > button { width: 44px !important; height: 44px !important; }
${P} [data-testid=stock-field] > div:first-child > input { height: 44px !important; }
${P} [data-testid=weight-size-square] { width: 100% !important; }
${P} [data-photo-slots] { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px !important; }
${P} [data-photo-slots] > * { width: auto !important; height: auto !important; aspect-ratio: 1 / 1; }
${P} [data-photo-slots] > * > img:first-child { width: 100% !important; height: 100% !important; }
${P} :has(> [data-leap-page]):has([data-form-savebar]), ${P} :has(> [data-form-savebar]) { overflow: visible !important; }
${P} [data-leap-page]:has([data-form-savebar]) { overflow: clip visible !important; }
${P} [data-form-savebar] { position: sticky; bottom: calc(72px + env(safe-area-inset-bottom, 0px)); z-index: 6; margin: 0 8px 8px !important; }
${P} [data-form-savebar] > div:last-child { flex-wrap: nowrap !important; }
${P} [data-form-savebar] > div:last-child > span:first-child { display: none; }
${P} [data-form-savebar] > div:last-child > button { flex: 1 1 0; }
${P} [data-answer-buttons] { position: fixed; left: 0; right: 0; bottom: calc(64px + env(safe-area-inset-bottom, 0px)); z-index: 800; margin: 0 !important; padding: 10px 12px; background: #fff; border-top: 1px solid #E3E7EC; box-shadow: 0 -6px 16px rgba(11,49,70,0.08); }
${P} [data-answer-buttons] > button { padding: 13px !important; font-size: 15px !important; }
${P}:has([data-answer-buttons]) > main { padding-bottom: calc(136px + env(safe-area-inset-bottom, 0px)); }
${P} [data-testid=order-items-phone] [data-testid=vehicle-details] { flex-basis: 100% !important; }
${P} [data-testid=order-items-phone] [data-testid=vehicle-details] > div[style*="display: grid"] { grid-template-columns: 88px minmax(0, 1fr) !important; }
/* patch-supplier-more-fixes */
${P} [data-leap-tabwrap] { margin: 0 -16px; }
${P} [data-leap-tabwrap] > [data-leap-tabbar] { margin: 0 !important; }
${T} [data-leap-tabbar], ${T} [data-leap-tabbar] [role=tablist] { flex-wrap: nowrap !important; }
${T} [data-leap-tabbar] { overflow-x: auto; scrollbar-width: none; }
${T} [data-leap-tabbar]::-webkit-scrollbar { display: none; }
${T} [data-leap-tabbar] > *, ${T} [data-leap-tabbar] [role=tablist] > * { flex: none !important; }
${T} [data-leap-tabbar] [role=tab] { white-space: nowrap; }
${PT("[data-fin-list]")} { display: block !important; overflow: visible !important; }
${PT("[data-fin-list] thead")} { display: none; }
${PT("[data-fin-list] tbody")} { display: block; }
${PT("[data-fin-list] tr")} { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 5px 10px; padding: 11px 14px; border-bottom: 1px solid #E4E6EA; }
${PT("[data-fin-list] tr:last-child")} { border-bottom: none; }
${PT("[data-fin-list] tbody tr td")} { display: block; padding: 0 !important; border: none !important; min-width: 0 !important; text-align: start !important; }
${PT("[data-fin-list] td:nth-child(1)")} { grid-column: 1 / 3; grid-row: 1; }
${PT("[data-fin-list] td:nth-child(2)")} { grid-column: 1; grid-row: 2; }
${PT("[data-fin-list] td:nth-child(3)")} { grid-column: 2; grid-row: 2; font-size: 12px; }
${PT("[data-fin-list] td:nth-child(4)")} { grid-column: 3; grid-row: 1 / 3; text-align: end !important; font-size: 14px; }
${PT("[data-fin-list=payouts] td:nth-child(2)")} { font-size: 12px; color: #636B78; }
${PT("[data-fin-list=payouts] td:nth-child(3)")} { grid-column: 3; grid-row: 1 / 3; text-align: end !important; font-size: 14px; }
${PT("[data-fin-list=payouts] td:nth-child(4)")} { grid-column: 2; grid-row: 2; font-size: 12px; }
${PT("[data-fin-cap]")} { display: inline !important; }
${PT("[data-fin-list] tbody tr td")} { background: transparent !important; box-shadow: none !important; }
${P} div[data-rr-grid] { display: none !important; }
${P} button[data-rr-grid] { grid-template-columns: minmax(0, 1fr) auto 14px !important; row-gap: 3px !important; padding: 10px 14px !important; }
${P} button[data-rr-grid] > :nth-child(4) { grid-column: 1; grid-row: 1; }
${P} button[data-rr-grid] > :nth-child(7) { grid-column: 2; grid-row: 1 / 4; align-self: center; }
${P} button[data-rr-grid] > :nth-child(8) { grid-column: 3; grid-row: 1 / 4; align-self: center; }
${P} button[data-rr-grid] > :nth-child(1) { grid-column: 1; grid-row: 2; font-size: 11.5px !important; padding-inline-start: 42px; }
${P} button[data-rr-grid] > :nth-child(6) { display: block !important; grid-column: 1; grid-row: 3; font-size: 11.5px !important; padding-inline-start: 42px; }
/* patch-supplier-phone-compact: every overview box as tall as what it holds (phone and tablet); a compact header and "Leap is looking for" on a phone */
${PT("[data-testid=overview-row-1] > div")}, ${PT("[data-testid=overview-row-2] > div")} { height: auto !important; overflow: visible !important; }
${P} [data-ov-navy], ${P} [data-ov-navy] [data-testid=overview-row-1], ${P} [data-ov-navy] [data-testid=overview-row-2] { gap: 12px !important; }
${P} [data-leap-page] [data-testid=outcomes-pie] [data-testid^=outcome-][style*="grid-template-columns"] { grid-template-columns: 11px minmax(0, 1fr) auto !important; }
${P} [data-leap-header] { padding-top: 12px !important; }
${P} [data-leap-header]:not(:has([data-leap-tabbar])) { padding-bottom: 12px !important; }
${P} [data-leap-header] > div:nth-child(2) { gap: 8px !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:first-child { margin-bottom: 2px !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(2) { font-size: 20px !important; line-height: 26px !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(3) { font-size: 11.5px !important; line-height: 16px !important; margin-top: 2px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${P} [data-testid=opportunities-box] { padding: 14px !important; }
${P} [data-testid=opportunities-box] [style*="font-size: 21px"] { font-size: 17px !important; line-height: 1.3 !important; }
${P} [data-opp-tiles] > * { width: 44px !important; height: 44px !important; border-radius: 9px !important; }
${P} [data-testid=opportunities-box] [data-opp-who] { gap: 4px !important; }
${P} [data-testid=opportunities-box] > div:last-child { gap: 8px !important; margin-top: 12px !important; }
${P} [data-testid=opportunities-card] { padding: 10px 12px !important; gap: 6px !important; }
${P} [data-testid=opportunities-card] > div:first-child { margin-bottom: 0 !important; gap: 10px !important; }
${P} [data-testid=opportunities-card] [data-testid^=car-photo] { zoom: 0.72; }
${P} [data-testid=opportunities-card] [style*="font-size: 15px"] { font-size: 14px !important; }
${P} [data-testid=opportunities-card] button { height: 28px !important; font-size: 11.5px !important; }
${P} [data-testid=opportunities-see-all] { height: 30px !important; font-size: 12px !important; }
/* patch-supplier-phone-header-filters: phone header: the photo beside the title, search and bell below, no subtitle; no "buyers want them" line; product filters behind one button */
${P} [data-leap-header] > div:nth-child(2) { display: grid !important; grid-template-columns: minmax(0, 1fr) auto; column-gap: 10px !important; row-gap: 10px !important; align-items: center !important; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child { grid-column: 1; grid-row: 1; }
${P} [data-leap-header] > div:nth-child(2) > div:first-child > div:nth-child(3) { display: none !important; }
${P} [data-leap-header-tools] { display: contents !important; }
${P} [data-leap-header-tools] > :first-child { grid-column: 1; grid-row: 2; width: 100%; justify-self: stretch; }
${P} [data-leap-header-tools] > :first-child > * { width: 100% !important; max-width: none !important; box-sizing: border-box; }
${P} [data-leap-header-tools] > :nth-child(2) { grid-column: 2; grid-row: 2; }
${P} [data-leap-header-tools] > :last-child { grid-column: 2; grid-row: 1; justify-self: end; }
${P} [data-opp-text] { display: none !important; }
${P} [data-pb-filters=closed] { display: none !important; }
${P} [data-pb-filters=open] { position: fixed; inset: 0; z-index: 1000; margin: 0 !important; border: none !important; border-radius: 0 !important; padding: 0 16px 12px !important; overflow-y: auto; display: flex; flex-direction: column; }
${P} [data-pb-filters=open] > [data-pb-search] { display: none !important; }
${P} [data-pb-filters=open] > [data-pb-segs], ${P} [data-pb-filters=open] > [data-pb-picks] { margin-top: 12px !important; padding-top: 12px !important; }
${P} [data-pb-filters=open] > [data-pb-sheet-foot] { margin-top: auto !important; }
${P} [data-pb-bar-sort] label { height: 40px !important; }
${P} [data-pb-bar-sort] select { max-width: 110px !important; }
/* patch-supplier-info-tips: the 3 premises choices in one row on a phone (icon above the name) */
${P} [data-premises] > button { flex-direction: column; height: auto !important; padding: 10px 4px !important; gap: 4px !important; font-size: 12.5px !important; text-align: center; }
/* patch-supplier-nav-counts: no empty band under the header tabs on a phone */
${P} [data-leap-header]:has([data-leap-tabbar]), ${P} [data-leap-header] [data-leap-tabbar] { padding-bottom: 0 !important; }
/* patch-supplier-tabs-order: the main categories stay circles on a phone */
${P} [data-opp-tiles] > [data-cat-tile] { border-radius: 0 !important; }      /* patch-category-colour-squares: squares with sharp corners */
/* patch-category-colour-squares: room for the white edge around the colour squares, so the first one is not cut off */
${P} [data-opp-tiles]:has(> [data-cat-tile]) { padding: 3px 3px 5px !important; }
`;
