"use client";

import { useEffect, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { TopPartsRow } from "@/components/TopSelling";
import { fetchTopForCar, type TopList } from "@/lib/topSelling";

/** patch-top-selling-layout: no line under the title. patch-top-selling-web: in the Garage, under the buyer's cars: "Top parts for your Forthing T5 EVO" (what other owners of that car bought). */
export default function TopForCarRow({ modelId, carName }: { modelId: string; carName: string }) {
  const lang = useLang();
  const t = useT();
  const [top, setTop] = useState<TopList | null>(null);
  useEffect(() => {
    let current = true;
    fetchTopForCar(modelId, lang).then((d) => { if (current) setTop(d); });
    return () => { current = false; };
  }, [modelId, lang]);
  if (!top || !top.parts.length) return null;
  const name = top.carName || carName;
  return (
    <div className="-mx-4 mt-8 sm:-mx-8">
      <TopPartsRow id="garage-top" title={t("ts_for_car", { car: name })} parts={top.parts} lang={lang} />
    </div>
  );
}
