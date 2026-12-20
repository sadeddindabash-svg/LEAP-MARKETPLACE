/* patch-sell-on-leap: "Sell on Leap · Free" ("افتح متجرك في ليب · مجانًا"), the way into the supplier portal (it opens in a new tab).
 * Three places, one per screen size: the end of the white menu row (computer), the end of the navy bar's Home / Products / Sections (tablet),
 * a small gold link in the thin top line (phone). patch-tablet-home: on a tablet it is at the end of the white "Shopping for" line. */
import { t, type Lang } from "@/lib/i18n";

export const SUPPLIER_PORTAL_URL = (process.env.NEXT_PUBLIC_SUPPLIER_PORTAL_URL || "https://supplier.leapautoparts.com").replace(/\/+$/, "") + "/";

/* patch-tablet-home: no store icon any more (on every screen) */

const LOOK = {
  menu: "ms-3 hidden min-h-9 items-center gap-2 rounded-[10px] bg-navy px-3 text-[13.5px] font-extrabold text-white hover:bg-navy-deep xl:flex",      // patch-big-tablet: 1280 px and up (1024-1279: the thin top line)
  tablet: "hidden min-h-[30px] shrink-0 items-center gap-2 rounded-[9px] bg-navy px-2.5 text-[12.5px] font-extrabold text-white hover:bg-navy-deep md:max-lg:flex",      // patch-tablet-home: beside "Shopping for"
  phone: "flex min-h-6 items-center gap-1.5 text-[11.5px] font-extrabold text-signal md:max-lg:hidden lg:text-[12.5px] xl:hidden",      // patch-big-tablet: also on a 1024-1279 px screen
} as const;

export default function SellOnLeap({ lang, where }: { lang: Lang; where: keyof typeof LOOK }) {
  return (
    <a href={SUPPLIER_PORTAL_URL} target="_blank" rel="noopener" data-testid={`sell-on-leap-${where}`} className={LOOK[where]}>
      <span className="whitespace-nowrap">{t(lang, "sell_on_leap")}</span>
      <em className="rounded-md bg-signal px-1.5 py-px text-[11px] font-black not-italic text-on-signal max-md:text-[10px]">{t(lang, "sell_free")}</em>
    </a>
  );
}
