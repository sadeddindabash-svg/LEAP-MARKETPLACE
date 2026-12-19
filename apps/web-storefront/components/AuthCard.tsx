import type { ReactNode } from "react";
import InfoDot from "@/components/InfoDot";

/** The frame of the sign-in pages: a centred card with a title and a line under it (an instruction), or an "i" (patch-info-dots: a description). */
export default function AuthCard({ title, subtitle, info, children }: { title: string; subtitle?: string; info?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-8">
      <div className="rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-7">
        <div className={`flex items-center${subtitle ? "" : " mb-5"}`}><h1 className="text-3xl font-bold tracking-tight text-navy">{title}</h1>{info && <InfoDot text={info} label="More information" />}</div>
        {subtitle && <p className="mb-5 mt-2 text-muted">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}
