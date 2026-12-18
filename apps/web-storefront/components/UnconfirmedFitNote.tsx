// patch-exact-fit: the seller's file gave no years for the car, so the part is listed for every year of it without being sure.
// Shown on the product page instead of any "fits" promise: "Made for BAIC EU5 · years not given by the seller. Please check that the OE number … matches your car."
import { t, type Lang } from "@/lib/i18n";

export default function UnconfirmedFitNote({ car, oe, lang }: { car: string; oe?: string | null; lang: Lang }) {
  if (!car.trim() && !oe) return null;      // patch-all-first-oe-note
  return (
    <div role="note" data-testid="fit-unconfirmed" className="mt-2 shrink-0 rounded-xl md:-mt-3 border border-[#f0d9a0] bg-[#fff8e5] px-4 py-2.5 text-sm leading-relaxed text-[#7a4e00]">
      {/* patch-all-first-oe-note: one short line only (the page stays light); the car is in the name band above */}
      <p>{oe ? t(lang, "fit_unconfirmed_check_oe", { oe }) : t(lang, "fit_unconfirmed_check")}</p>
    </div>
  );
}
