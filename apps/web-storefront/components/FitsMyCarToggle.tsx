"use client";

import { useSearchParams } from "next/navigation";
import { vehicleLabel } from "@/lib/garage";
import { useGarage } from "./GarageProvider";
import { useLang, useT } from "./LangProvider";
import { useLocRouter } from "./useLocRouter";

/** On the search page: show only the parts that fit the buyer's default car (their garage), or all of them. Not shown without a saved car. */
export default function FitsMyCarToggle() {
  const { defaultVehicle: car } = useGarage();
  const params = useSearchParams();
  const router = useLocRouter();
  const lang = useLang();
  const t = useT();
  if (!car) return null;
  // patch-search-no-year: the garage car's brand and model (every year); a car from before the server sent them keeps the old year filter
  const byModel = Boolean(car.modelId);
  const active = byModel ? params.get("modelId") === car.modelId && !params.get("year") : params.get("generationId") === car.generationId && params.get("year") === String(car.year);
  const toggle = () => {
    const next = new URLSearchParams(params.toString());
    next.delete("brandId"); next.delete("modelId");          // the car chosen step by step gives way to the garage car (and goes with it)
    if (byModel) { next.delete("generationId"); next.delete("year"); next.delete("versionId"); if (!active) { if (car.brandId) next.set("brandId", car.brandId); next.set("modelId", car.modelId as string); } }
    else if (active) { next.delete("generationId"); next.delete("year"); next.delete("versionId"); } else { next.set("generationId", car.generationId ?? ""); next.set("year", String(car.year ?? ""));      /* patch-garage-optional-year: only an old car without brand and model ids comes here */ if (car.versionId) next.set("versionId", car.versionId); else next.delete("versionId"); }
    next.delete("page");
    router.push(`/search?${next.toString()}`);
  };
  return (
    <button type="button" role="switch" aria-checked={active} onClick={toggle}
      className={`flex h-full w-full items-center gap-3 rounded-lg border p-3 text-start text-sm font-semibold ${active ? "border-navy bg-[#f4f8fb]" : "border-line bg-white"}`}>
      <span aria-hidden="true" className={`relative h-6 w-11 flex-none rounded-full ${active ? "bg-navy" : "bg-[#8696a2]"}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${active ? "start-[22px]" : "start-0.5"}`} />
      </span>
      <span>{t("fits_my_car")}<span className="block text-xs font-medium text-muted">{vehicleLabel(lang, car)}</span></span>
    </button>
  );
}
