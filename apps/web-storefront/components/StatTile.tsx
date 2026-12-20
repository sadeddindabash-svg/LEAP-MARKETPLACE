import { resolveImageUrl } from "@/lib/api";
import { CountUpText } from "./CountUp";

/**
 * patch-stats-ribbon: one of the four totals at the top of the home page (parts, brands, models, countries), as one part of a NAVY RIBBON
 * (the four sit side by side in one navy bar, thin lines between them): a small gold icon, a big GOLD number that counts up, its label,
 * the admin's picture faint behind (it comes up a little and zooms slowly on hover; without a picture, a huge faint gold icon), and a gold
 * line under it that draws in when the page opens. Mirrors in Arabic.
 */
export default function StatTile({ n, label, paths, picture }: { n: string; label: string; paths: string[]; picture?: string | null }) {
  return (
    <li data-testid="stat-tile" className="group relative flex h-[104px] items-center gap-3.5 overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10">
      {picture ? (
        /* eslint-disable-next-line @next/next/no-img-element -- a plain picture behind the number; its size is the part's */
        <img src={resolveImageUrl(picture)} alt="" className="absolute inset-0 size-full object-cover opacity-[0.16] transition-[opacity,transform] duration-700 group-hover:scale-[1.06] group-hover:opacity-[0.28] motion-reduce:transition-none" />
      ) : (
        <svg aria-hidden="true" data-testid="stat-tile-icon" width="108" height="108" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="absolute -bottom-4 -end-2 text-[#F9B317] opacity-[0.14] transition-opacity duration-500 group-hover:opacity-[0.24]">
          {paths.map((d) => <path key={d} d={d} />)}
        </svg>
      )}
      <svg aria-hidden="true" data-testid="stat-tile-mark" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="relative flex-none text-[#F9B317]">
        {paths.map((d) => <path key={d} d={d} />)}
      </svg>
      <span className="relative min-w-0"><b className="block text-[34px] font-extrabold leading-none text-[#F9B317] tabular-nums sm:text-[38px]"><CountUpText text={n} /></b><span className="mt-1.5 block truncate text-[14px] font-semibold text-[#C9D6E0] sm:text-[15px]">{label}</span></span>
      <span aria-hidden="true" data-testid="stat-tile-line" className="absolute inset-x-6 bottom-0 h-[3px] origin-left rounded-full bg-gradient-to-r from-[#F9B317] to-transparent [animation:leapStatLine_1.4s_cubic-bezier(.2,.8,.2,1)_.25s_both] rtl:origin-right rtl:bg-gradient-to-l motion-reduce:[animation:none]" />
    </li>
  );
}
