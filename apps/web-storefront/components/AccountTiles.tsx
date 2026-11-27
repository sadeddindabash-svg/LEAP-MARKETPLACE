"use client";

import { usePathname } from "next/navigation";
import Link from "@/components/LocLink";
import { useT } from "./LangProvider";
import { splitLang } from "@/lib/i18n";
import { ACCOUNT_MENU_ITEMS, AccountMenuIcon, useAccountUnread } from "./AccountShell";

/**
 * patch-account-page (confirmed with the person via a mockup): "Account" opens the My account page on every device, nothing drops down or slides in.
 * On an iPad or a phone (where the menu is not beside the page) the page shows the whole account menu as tiles, 4 per row, like the app:
 * the same pages as the menu, each with its icon, the number of unread notifications in red. A computer has the menu beside the page, so no tiles there.
 */
export default function AccountTiles() {
  const t = useT();
  const here = splitLang(usePathname() || "/").path;
  const unread = useAccountUnread(true, here);
  const items = ACCOUNT_MENU_ITEMS.filter(([href]) => href !== "/account");
  return (
    <nav aria-label={t("account_sidebar")} data-testid="account-tiles" className="rounded-[14px] border border-line bg-white px-2 py-3 md:hidden">
      <ul className="grid grid-cols-4 gap-x-1 gap-y-3">
        {items.map(([href, key]) => (
          <li key={href} className="min-w-0">
            <Link href={href} className="flex flex-col items-center gap-1.5 rounded-[10px] px-0.5 py-1 text-center hover:bg-chalk">
              <span className="relative grid size-11 place-items-center rounded-xl border border-[#f2d48a] bg-[#fdf3d8] text-[#b07d0c] max-md:size-10">
                <AccountMenuIcon href={href} size={20} />
                {href === "/notifications" && unread > 0 && (
                  <span aria-hidden="true" className="absolute -end-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#d93025] px-1 text-[10.5px] font-extrabold text-white ring-2 ring-white">{unread > 99 ? "99+" : unread}</span>
                )}
              </span>
              <span className="line-clamp-2 w-full text-[12px] font-semibold leading-tight text-ink [overflow-wrap:anywhere] max-md:text-[11px]">{t(key)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
