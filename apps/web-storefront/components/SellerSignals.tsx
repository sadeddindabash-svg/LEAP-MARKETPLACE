import { t, type Lang } from "@/lib/i18n";
import CountryFlag from "@/components/CountryFlag";
import { flagCodeFor } from "@/lib/countryFlags";
import { countryNameFor } from "@/lib/countryNames";      // patch-ships-from-arabic-flag

/** Under the stock box: "Verified seller" and "Ships from China Warehouse" (the country only, never the supplier's name), each only when the server says so. */
// patch-local-sales: localSale adds "Local seller in your country"
export default function SellerSignals({ isVerifiedSeller, shipsFromCountry, shipsFromCountryAr, lang, localSale = false }: { isVerifiedSeller?: boolean; shipsFromCountry?: string | null; shipsFromCountryAr?: string | null; lang: Lang; localSale?: boolean }) {
  if (!isVerifiedSeller && !shipsFromCountry && !localSale) return null;
  const flag = flagCodeFor(shipsFromCountry, shipsFromCountryAr);
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
      {localSale && (
        <li data-testid="local-seller" className="flex items-center gap-1.5 font-bold text-[#0f6b49]">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></svg>
          {t(lang, "local_seller")}
        </li>
      )}
      {isVerifiedSeller && (
        <li className="flex items-center gap-1.5">
          <svg aria-hidden="true" data-testid="verified-icon" viewBox="0 0 24 24" width="17" height="17" fill="#e39f0c" stroke="#e39f0c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2l2.4 2.1 3.2-.2.9 3.1 2.7 1.8-1.1 3 1.1 3-2.7 1.8-.9 3.1-3.2-.2L12 22l-2.4-2.1-3.2.2-.9-3.1-2.7-1.8 1.1-3-1.1-3 2.7-1.8.9-3.1 3.2.2z" /><path d="m8.6 12.2 2.3 2.3 4.5-4.7" fill="none" stroke="#fff" strokeWidth="2.2" /></svg>
          {t(lang, "row_verified")}
        </li>
      )}
      {shipsFromCountry && (
        <li className="flex items-center gap-1.5">
          {flag ? <CountryFlag code={flag} /> : (<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>)}
          {t(lang, "ships_from_warehouse", { country: countryNameFor(lang, shipsFromCountry, shipsFromCountryAr) })}{/* patch-ships-from-arabic-flag: all Arabic on the Arabic site      patch-local-sales: no spaces before this note (they were shown after the country) */}
        </li>
      )}
    </ul>
  );
}
