"use client";

// patch-search-no-year: the car for SEARCHING is a brand and a model, never a year. The year is only for the garage (the exact fit check),
// a part request and a quotation, which keep VehicleCascade.
import { useEffect, useState } from "react";
import { fetchModelsForBrand, fetchVehicleBrands, type VehicleBrand, type VehicleModel } from "@/lib/api";
import { pickName } from "@/lib/i18n";
import { useLang, useT } from "./LangProvider";

export interface ModelChoice { brandId: string; modelId: string; label: string }

const select = "min-h-12 w-full rounded-[10px] border-[1.5px] border-[#c5d0d8] bg-white px-3 text-[15px] text-ink disabled:bg-chalk disabled:text-muted";

/** Brand, then model. Tells its parent the choice once a model is chosen, and null while it is incomplete. progressive: on a phone the model box appears once a brand is chosen. */
// patch-phone-panels: short: the fields themselves say "Brand" and "Model" (the labels above them are for screen readers only), so nothing is cut off in a narrow box
export default function ModelPicker({ idPrefix, onChange, progressive = false, short = false }: { idPrefix: string; onChange: (choice: ModelChoice | null) => void; progressive?: boolean; short?: boolean }) {
  const lang = useLang();
  const t = useT();
  const [brands, setBrands] = useState<VehicleBrand[]>([]);
  const [models, setModels] = useState<VehicleModel[]>([]);
  const [brandId, setBrandId] = useState("");
  const [modelId, setModelId] = useState("");
  useEffect(() => { fetchVehicleBrands().then(setBrands); }, []);
  useEffect(() => {
    if (!brandId) return;
    let current = true;
    fetchModelsForBrand(brandId).then((m) => { if (current) setModels(m); });
    return () => { current = false; };
  }, [brandId]);
  const chooseBrand = (id: string) => { setBrandId(id); setModelId(""); setModels([]); onChange(null); };
  const chooseModel = (id: string) => {
    setModelId(id);
    if (!id) return onChange(null);
    const b = brands.find((x) => x.id === brandId);
    const m = models.find((x) => x.id === id);
    onChange({ brandId, modelId: id, label: `${b ? pickName(lang, b.name, b.nameAr) : ""} ${m ? pickName(lang, m.name, m.nameAr) : ""}`.trim() });
  };
  return (
    <div className={`grid gap-3 sm:grid-cols-2 ${progressive ? "max-md:gap-2" : ""}`}>
      <div>
        <label htmlFor={`${idPrefix}-brand`} className={short ? "sr-only" : "mb-1.5 block text-[13px] font-bold text-navy"}>{t("picker_brand")}</label>
        <select id={`${idPrefix}-brand`} className={select} value={brandId} onChange={(e) => chooseBrand(e.target.value)}>
          <option value="">{t(short ? "picker_brand" : "picker_choose_brand")}</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{pickName(lang, b.name, b.nameAr)}</option>)}
        </select>
      </div>
      <div className={progressive && !brandId ? "max-md:hidden" : undefined}>
        <label htmlFor={`${idPrefix}-model`} className={short ? "sr-only" : "mb-1.5 block text-[13px] font-bold text-navy"}>{t("picker_model")}</label>
        <select id={`${idPrefix}-model`} className={select} value={modelId} disabled={!brandId} onChange={(e) => chooseModel(e.target.value)}>
          <option value="">{t(short ? "picker_model" : "picker_choose_model")}</option>
          {models.map((m) => <option key={m.id} value={m.id}>{pickName(lang, m.name, m.nameAr)}</option>)}
        </select>
      </div>
    </div>
  );
}

/** The search address for a brand and model (every year). */
export function modelSearchHref(car: { brandId?: string | null; modelId?: string | null } | null, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams(extra);
  if (car?.brandId) q.set("brandId", car.brandId);
  if (car?.modelId) q.set("modelId", car.modelId);
  const s = q.toString();
  return s ? `/search?${s}` : "/search";
}
