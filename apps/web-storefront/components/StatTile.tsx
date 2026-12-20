import { resolveImageUrl } from "@/lib/api";
import { CountUpText } from "./CountUp";

/**
 * patch-stats-ribbon: one of the four totals at the top of the home page (parts, brands, models, countries), as one part of a NAVY RIBBON
 * (the four sit side by side in one navy bar, thin lines between them): a big GOLD number that counts up, its label, and the admin's
 * picture faint behind (it comes up a little and zooms slowly on hover). Mirrors in Arabic.
 * patch-stats-clean: no icons and no gold line (paths is no longer drawn).
 * patch-shorter-bars: shorter (104 -> 78 px), the numbers 30 px.
 * patch-hero-row: in the 2 x 2 block beside the banner it fills its half of the block's height (lg:h-auto).
 */
// patch-tablet-home: in the 2 x 2 block the tiles fill its height from the tablet up (it was the computer only)
export default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {
  return (
    <li data-testid="stat-tile" className="group relative flex h-[78px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:odd:before:hidden [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-t [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:md:h-auto [[data-testid=stat-ribbon].grid-rows-2_&]:px-5">
      {picture && (
        /* eslint-disable-next-line @next/next/no-img-element -- a plain picture behind the number; its size is the part's */
        <img src={resolveImageUrl(picture)} alt="" className="absolute inset-0 size-full object-cover opacity-[0.16] transition-[opacity,transform] duration-700 group-hover:scale-[1.06] group-hover:opacity-[0.28] motion-reduce:transition-none" />
      )}
      <span className="relative min-w-0"><b className="block text-[28px] font-extrabold leading-none text-[#F9B317] tabular-nums sm:text-[30px]"><CountUpText text={n} /></b><span className="mt-1 block truncate text-[13px] font-semibold text-[#C9D6E0] sm:text-[13.5px]">{label}</span></span>
    </li>
  );
}
