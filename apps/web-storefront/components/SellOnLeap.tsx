/* patch-sell-on-leap: "Sell on Leap · Free" ("افتح متجرك في ليب · مجانًا"), the way into the supplier portal (it opens in a new tab).
 * Three places, one per screen size: the end of the white menu row (computer), the end of the navy bar's Home / Products / Sections (tablet),
 * a small gold link in the thin top line (phone). */
import { t, type Lang } from "@/lib/i18n";

export const SUPPLIER_PORTAL_URL = (process.env.NEXT_PUBLIC_SUPPLIER_PORTAL_URL || "https://supplier.leapautoparts.com").replace(/\/+$/, "") + "/";

const Store = ({ size }: { size: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-signal"><path d="M3 9l1.5-5h15L21 9" /><path d="M4 9v11h16V9" /><path d="M3 9h18" /><path d="M9 20v-6h6v6" /></svg>
);

const LOOK = {
  menu: "ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep lg:flex",
  tablet: "ms-auto flex min-h-[34px] items-center gap-2 rounded-[9px] border border-white/15 bg-white/10 px-2.5 text-[13px] font-extrabold text-white hover:bg-white/15",
  phone: "flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:hidden",
} as const;

export default function SellOnLeap({ lang, where }: { lang: Lang; where: keyof typeof LOOK }) {
  return (
    <a href={SUPPLIER_PORTAL_URL} target="_blank" rel="noopener" data-testid={`sell-on-leap-${where}`} className={LOOK[where]}>
      <Store size={where === "phone" ? 14 : 17} />
      <span className="whitespace-nowrap">{t(lang, "sell_on_leap")}</span>
      <em className="rounded-md bg-signal px-1.5 py-px text-[11px] font-black not-italic text-on-signal max-md:text-[10px]">{t(lang, "sell_free")}</em>
    </a>
  );
}
