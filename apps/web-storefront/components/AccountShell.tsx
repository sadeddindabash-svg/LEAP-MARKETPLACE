"use client";

import type { ReactNode } from "react";
import InfoDot from "@/components/InfoDot";      // patch-info-dots
import { usePathname } from "next/navigation";
import Link from "@/components/LocLink";
import { useEffect, useState } from "react";
import { useAuth, getAuthToken } from "./AuthProvider";
import { fetchUnreadNotificationCount } from "@/lib/api";
import { useLang, useT } from "./LangProvider";
import GarageMeter from "./GarageMeter";
import { splitLang, type DictKey } from "@/lib/i18n";

// Each page of the menu: its address, its name (the menu and the page's title) and the short line under the title.
const ITEMS: Array<[string, DictKey, DictKey]> = [
  ["/account", "account_hub_title", "acct_desc_account"], ["/notifications", "notifications", "acct_desc_notifications"], ["/account/loyalty", "loyalty_my_tier_title", "acct_desc_tier"], ["/orders", "orders_and_returns", "acct_desc_orders"],["/quotations", "my_quotations", "acct_desc_quotations"], 
  ["/returns", "my_returns", "acct_desc_returns"], ["/addresses", "addresses", "acct_desc_addresses"], ["/garage", "garage_title", "acct_desc_garage"], ["/wishlist", "wishlist", "acct_desc_wishlist"],
  ["/saved-searches", "saved_searches", "acct_desc_saved"], ["/referrals", "referrals", "acct_desc_referrals"], ["/account/change-email", "change_email", "acct_desc_email"],
  ["/account/two-factor", "two_factor_auth_label", "acct_desc_two_factor"], ["/contact", "contact_us_label", "contact_page_lead"],
];

// Beside the menu every page starts 32 px from it (its own side padding) and has the same width (the widest of them, My garage: 1024 px, so no page gets narrower), so their edges line up
// as the buyer moves through the menu. The pages themselves are not changed: this only places them. On a phone the pages are as they are.
// Every page of the menu opens with the same header box: its title and a short line about it. The page's own title is then not shown (the box says it), and the
// page starts just under the box.
// One spacing on every page of the menu, whatever the page itself says: 12 px everywhere (under the title box, between the page's sections, between
// the cards of a list. A block that shows nothing (an empty message line, a title row the title box replaces) takes no space, and a page's own gaps (My account,
// My tier) are replaced by this spacing. Inside a card nothing changes.
const SPACING_CSS = `:is(.account-body > :not(.account-frame), .account-frame > *) { row-gap: 0 !important; }
:is(.account-body > :not(.account-frame), .account-frame > *) > * { margin-block: 0 !important; }
:is(.account-body > :not(.account-frame), .account-frame > *) > :not(:empty, h1, [data-page-lead], :has(> h1):not(:has(> :not(h1, [data-page-lead])))) ~ :not(:empty, h1, [data-page-lead], :has(> h1):not(:has(> :not(h1, [data-page-lead])))) { margin-top: 12px !important; }
:is(.account-body > :not(.account-frame), .account-frame > *) > :has(> h1):not(:has(> :not(h1, [data-page-lead]))) { display: none !important; }
.account-body :is(ul, ol).grid { gap: 12px !important; }
.account-body :is(ul, ol)[class*="space-y-"] > * { margin-block: 0 !important; }
.account-body :is(ul, ol)[class*="space-y-"] > * + * { margin-top: 12px !important; }`;

// patch-account-ipad-menu: the menu is beside the pages from an iPad up (768 px), as on a computer
const PAGE_PLACE_CSS = `@media (min-width: 768px) { .account-page > *, .account-body > *, .account-sub > * { margin-inline-start: 0 !important; margin-inline-end: auto !important; max-width: 64rem !important; } }
.account-body h1, .account-body [data-page-lead] { display: none !important; }
.account-body > * { padding-top: 12px !important; }
${SPACING_CSS}`;

// The look of My tier on every page of the menu (My tier itself is left as it is): each page opens with a navy box, its icon in a white circle with a gold ring,
// the title in white and the short line in gold; the menu has an icon beside each name, and the page it is on is navy with a gold icon and a gold edge.
const ICONS: Record<string, string> = {
  "/account": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6",
  "/notifications": "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  "/account/loyalty": "M8 3l2 5M16 3l-2 5M12 20a6 6 0 1 0 0-12 6 6 0 0 0 0 12z",
  "/orders": "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  "/quotations": "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
  "/returns": "M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  "/addresses": "M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  "/garage": "M5 16l1.5-5h11l1.5 5M4 16h16v3H4zM7.5 19v1.5M16.5 19v1.5",
  "/wishlist": "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  "/compare": "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  "/support": "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  "/report-bug": "M8 6a4 4 0 0 1 8 0M6 10h12v5a6 6 0 0 1-12 0zM12 10v11M3 13h3M18 13h3M4 7l2.5 2M20 7l-2.5 2M4 20l2.5-2.5M20 20l-2.5-2.5",
  "/saved-searches": "M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM20 20l-4.5-4.5",
  "/referrals": "M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-2-4-6-4-6-1.5S9 9 12 9zM12 9c2-4 6-4 6-1.5S15 9 12 9z",
  "/account/change-email": "M3 5h18v14H3zM3 7l9 6 9-6",
  "/account/two-factor": "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  "/contact": "M4 5h16v11H8l-4 4zM8 9h8M8 12h5",
};
const Icon = ({ href, size }: { href: string; size: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[href] ?? ICONS["/account"]} /></svg>
);
const TIER = "/account/loyalty";
// the same list, its icons and the unread number, for "Account" in the header and in the phone's bottom bar (AccountMenuList)
export { ITEMS as ACCOUNT_MENU_ITEMS, Icon as AccountMenuIcon, useUnread as useAccountUnread };
// Inside the pages (not My tier): the cards a little rounder, a section title a small gold capital label as on My tier, a delivered / done status gold and
// one still on its way light blue, and the My garage ring readable on the navy box.
const THEME_CSS = `.account-themed .account-body .rounded-\\[14px\\] { border-radius: 16px !important; }
.account-themed .account-body h2:not(.sr-only) { font-size: 12px !important; line-height: 1.5 !important; font-weight: 800 !important; letter-spacing: .14em; text-transform: uppercase; color: #8a6100 !important; }
[dir="rtl"] .account-themed .account-body h2 { letter-spacing: 0; }
.account-themed .account-body .rounded-full.bg-\\[\\#e3f2ea\\] { background: #f3c03b !important; color: #0b2a3c !important; }
.account-themed .account-body .rounded-full.bg-\\[\\#fdf1d6\\] { background: #e6eef4 !important; color: #0b2a3c !important; }
[data-testid="account-page-header"].bg-gradient-to-br [data-testid="garage-meter"] .text-navy { color: #fff !important; }
[data-testid="account-page-header"].bg-gradient-to-br [data-testid="garage-meter"] .text-muted { color: #c7d4de !important; }
[data-testid="account-page-header"].bg-gradient-to-br [data-testid="garage-meter"] circle[stroke="#e8ecf0"] { stroke: rgba(255,255,255,.18); }
[data-testid="account-page-header"].bg-gradient-to-br [data-testid="garage-meter-fill"][stroke="#0b2a3c"] { stroke: #fff; }`;

/** How many notifications are not read yet, for the gold number beside Notifications in the menu (checked again every 30 seconds and on each page). */
function useUnread(on: boolean, here: string): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const token = getAuthToken();
    if (!token) return;
    let live = true;
    const load = () => fetchUnreadNotificationCount(token).then((c) => { if (live) setN(c); }).catch(() => {});
    load();
    const timer = setInterval(load, 30_000);
    return () => { live = false; clearInterval(timer); };
  }, [on, here]);
  return n;
}

// patch-quote-fixes: a number beside every menu item that has something to count (hidden when 0), as in the app: orders still on their way,
// VALID quotations (not expired, not ordered), return cases still open, addresses, cars in My garage, wishlist, saved searches and friends who
// joined. Read once on each page of the menu; one that fails just shows no number.
const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
const DONE_ORDER = ["delivered", "cancelled", "canceled", "refunded", "completed"];
const CLOSED_CASE = ["completed", "rejected", "cancelled", "canceled", "closed"];
function useCounts(on: boolean, here: string): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!on) return;
    const token = getAuthToken();
    if (!token) return;
    let live = true;
    const get = async (path: string) => { const r = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
    const arr = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v : []);
    const jobs: Array<[string, () => Promise<number>]> = [
      ["/orders", async () => arr(await get("/order")).filter((o) => !DONE_ORDER.includes(String(o.status))).length],
      ["/quotations", async () => arr(await get("/quotations/me")).filter((q) => q.state === "open").length],
      ["/returns", async () => arr(await get("/returns/my-cases")).filter((c) => !CLOSED_CASE.includes(String(c.status))).length],
      ["/addresses", async () => arr(await get("/addresses/me")).length],
      ["/garage", async () => arr(await get("/garage/me")).length],
      ["/wishlist", async () => arr(await get("/wishlist/me")).length],
      ["/saved-searches", async () => arr(await get("/saved-searches/me")).length],
      ["/referrals", async () => Number(((await get("/referrals/me")) as { totalReferred?: number }).totalReferred) || 0],
    ];
    Promise.all(jobs.map(([href, f]) => f().then((n) => [href, n] as const).catch(() => null))).then((all) => {
      if (live) setCounts(Object.fromEntries(all.filter((x): x is readonly [string, number] => x !== null)));
    });
    return () => { live = false; };
  }, [on, here]);
  return counts;
}

// Support and Report a bug (reached from Contact us) open with the navy box too: their title and a short line, with Contact us marked in the menu.
// Compare parts is a tab of Wishlist: its box is Wishlist's (with the heart), and Wishlist is marked in the menu.
const REACHED_HEADS: Array<[string, DictKey, DictKey]> = [["/support", "support", "acct_desc_support"], ["/report-bug", "report_bug_title", "acct_desc_report_bug"], ["/compare", "wishlist", "acct_desc_compare"]];

// Pages reached from one of the menu's pages: the menu stays on them too, with that page marked (Contact us leads to Support and to Report a bug).
const REACHED_FROM: Array<[string, string]> = [["/support", "/contact"], ["/report-bug", "/contact"], ["/compare", "/wishlist"]];
const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** The menu's page this address belongs to: the page itself, the page it is inside (an order, a return), or the page it is reached from; null elsewhere. */
export function menuPageOf(path: string): string | null {
  const own = ITEMS.filter(([href]) => under(path, href)).sort((a, b) => b[0].length - a[0].length)[0];
  if (own) return own[0];
  const from = REACHED_FROM.find(([prefix]) => under(path, prefix));
  return from ? from[1] : null;
}

/** Whether the menu stays on this address: every page it lists, the pages inside them, and the pages reached from them. */
export function inAccountMenu(path: string): boolean {
  return menuPageOf(path) !== null;
}

/**
 * The account menu. It stays on EVERY page it lists (and the pages inside them), at the far start side of the window: the far left in English, the far
 * right in Arabic. Each page keeps its own layout beside it; on a phone the menu sits above the page. It wraps the whole site (app/layout.tsx) and does
 * nothing anywhere else. A visitor who is not signed in gets the page alone: it asks them to sign in.
 */
export default function AccountShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const t = useT();
  const here = splitLang(usePathname() || "/").path;
  const unread = useUnread(!!user && inAccountMenu(here), here);
  const counts = useCounts(!!user && inAccountMenu(here), here);      // patch-quote-fixes
  const lang = useLang();
  // a phone or a tablet (under 1024 px): the menu opens OVER the page from "☰ Menu", and closes on a page, ✕, Escape or a tap outside
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [here]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";      // the page behind does not scroll while the menu is open
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = before; };
  }, [open]);
  if (!user || !inAccountMenu(here)) return <>{children}</>;
  // the pages under /account were drawn for the space beside the menu and have no frame of their own: they keep the one they had
  const ownFrame = here === "/account" || here.startsWith("/account/");
  const item = ITEMS.find(([href]) => href === here) ?? REACHED_HEADS.find(([href]) => href === here);
  const markedItem = ITEMS.find(([href]) => href === menuPageOf(here));
  const marked = menuPageOf(here);
  // ☰ Menu (a phone or a tablet): at the end of the page's title box; on a page with no title box (an order, a return) in its own slim bar
  const menuButton = (
    <button type="button" aria-expanded={open} aria-controls="account-menu" data-testid="account-menu-button" onClick={() => setOpen(true)} className="flex flex-none items-center gap-1.5 rounded-[9px] bg-signal px-2.5 py-1.5 text-[13px] font-extrabold text-navy md:hidden">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>{lang === "ar" ? "القائمة" : "Menu"}
      {unread > 0 && <span aria-hidden="true" className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-navy px-1 text-[10.5px] text-white">{unread > 99 ? "99+" : unread}</span>}
    </button>
  );      // the menu's page to mark: this page, or the one it belongs to      // the header box: on the menu's own pages (an order or a return keeps its own title)
  return (
    <div className="md:flex md:items-start">
      <style>{`${PAGE_PLACE_CSS}\n${THEME_CSS}`}</style>
      {open && <button type="button" aria-label={t("cancel")} data-testid="account-menu-backdrop" onClick={() => setOpen(false)} className="fixed inset-0 z-[55] bg-[#07202f]/45 md:hidden" />}
      <nav id="account-menu" aria-label={t("account_sidebar")} className={`max-md:fixed max-md:inset-y-0 max-md:start-0 max-md:z-[60] max-md:w-[min(85vw,320px)] max-md:overflow-y-auto max-md:bg-white max-md:px-3 max-md:pb-6 max-md:pt-4 max-md:shadow-[0_0_30px_rgba(7,32,47,0.3)] max-md:transition-[transform,visibility] max-md:duration-200 ${open ? "" : "max-md:invisible max-md:ltr:-translate-x-full max-md:rtl:translate-x-full"} md:sticky md:top-[calc(var(--header-h,0px)+1rem)] md:w-[256px] md:shrink-0 md:self-start md:pe-0 md:ps-4 md:pt-10`}>
        <div className="mb-2 flex items-center justify-between px-2 md:hidden">
          <span className="text-lg font-extrabold text-ink">{t("account_hub_title")}</span>
          <button type="button" aria-label={t("cancel")} onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full text-[#6b7a86] hover:bg-chalk"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        <ul className="grid gap-1 rounded-[14px] border border-line bg-white p-2 max-md:border-0 max-md:p-0">
          {ITEMS.map(([href, key]) => (
            <li key={href}>
              <Link href={href} aria-current={here === href ? "page" : marked === href ? "true" : undefined} className={`relative flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-[15px] font-semibold ${marked === href ? "bg-gradient-to-br from-navy to-[#173f57] text-white" : "text-ink hover:bg-chalk"}`}>
                {marked === href && <span aria-hidden="true" className="absolute inset-y-2.5 start-0 w-[3px] rounded-full bg-signal" />}
                <span className={`flex-none ${marked === href ? "text-signal" : "text-[#8a97a3]"}`}><Icon href={href} size={18} /></span>
                <span className="min-w-0 flex-1">{t(key)}</span>
                {href !== "/notifications" && (counts[href] ?? 0) > 0 && <span aria-hidden="true" data-testid="menu-count" className={`flex h-5 min-w-5 flex-none items-center justify-center rounded-full px-1.5 text-xs font-extrabold ${marked === href ? "bg-signal text-navy" : "bg-[#e9eef2] text-navy"}`}>{counts[href] > 99 ? "99+" : counts[href]}</span>}
                {href === "/notifications" && unread > 0 && <span aria-hidden="true" data-testid="menu-unread" className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-signal px-1.5 text-xs font-extrabold text-navy">{unread > 99 ? "99+" : unread}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className={`account-page min-w-0 flex-1${item && item[0] === TIER ? "" : " account-themed"}`}>
        {/* a phone or a tablet, on a page with no title box (an order, a return): one slim bar, the page it belongs to and ☰ Menu */}
        {!item && (
          <div className="px-4 pt-3 sm:px-8 md:hidden">
            <div className="flex min-h-12 w-full items-center gap-2.5 rounded-[12px] border border-line bg-white px-3">
              <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-[8px] bg-gradient-to-br from-navy to-[#173f57] text-signal"><Icon href={markedItem ? markedItem[0] : "/account"} size={16} /></span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-extrabold text-ink">{t(markedItem ? markedItem[1] : "account_hub_title")}</span>
              {menuButton}
            </div>
          </div>
        )}
        {item && (      /* patch-info-dots: My tier has the same header as every other page of the menu */
          <div className="px-4 pt-3 sm:px-8 md:pt-10">
            <header data-testid="account-page-header" className={`relative flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-[16px] bg-gradient-to-br from-navy to-[#173f57] px-6 py-5 text-white max-md:flex-nowrap max-md:gap-x-3 max-md:rounded-[14px] max-md:px-3.5 max-md:py-2 sm:px-7${item[0] === "/garage" ? " max-xl:flex-nowrap max-xl:gap-x-3 max-xl:rounded-[14px] max-xl:px-3.5! max-xl:py-2!" : ""}`}>
              <span aria-hidden="true" className={`grid size-14 flex-none place-items-center rounded-full bg-white text-navy ring-4 ring-signal max-md:size-8 max-md:ring-[3px] [&>svg]:max-md:size-4${item[0] === "/garage" ? " max-xl:size-8 max-xl:ring-[3px] [&>svg]:max-xl:size-4" : ""}`}><Icon href={item[0]} size={26} /></span>
              <div className="min-w-0 flex-1">
                {/* patch-info-dots: the short line is behind the "i" at the end of the title */}
                <div className="flex items-center"><h1 className={`text-[26px] font-extrabold leading-tight tracking-tight text-white max-md:text-[18px]${item[0] === "/garage" ? " max-xl:text-[18px]" : ""}`}>{t(item[1])}</h1><InfoDot text={t(item[2])} tone="onNavy" label={t("more_info")} /></div>
              </div>
              {/* My garage: how many of its places are used, at the end of the title box */}
              {item[0] === "/garage" && <GarageMeter />}
              {/* a page can put its own buttons here (Compare parts: add from the wishlist, share) */}
              <div id="account-header-actions" className="flex flex-wrap items-center gap-2 empty:hidden" />
              {menuButton}
            </header>
          </div>
        )}
        <div className={item ? "account-body" : "account-sub"}>{ownFrame ? <div className="account-frame mx-auto max-w-4xl px-4 py-10 sm:px-8">{children}</div> : children}</div>
      </div>
    </div>
  );
}
