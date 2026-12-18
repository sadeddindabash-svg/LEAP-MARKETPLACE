#!/usr/bin/env node
/* patch-search-no-year: searching takes a car's BRAND and MODEL only, never a year, on the website and in the app.
 *   Website: the home finder (Brand, Model, Show parts), the shop filters (no Year / Generation button), the part wizard and VIN search,
 *   "Fits my car" and the cart's "find it for my car" link all search by brand and model, every year. Product cards still say which years
 *   a part fits. The garage, part requests and quotations still ask for the year (it gives the exact fit check).
 *   App: Search's car picker stops at the model (Brand -> Model); My Garage and part requests keep their year step.
 *   Server: the garage sends each saved car's brand and model ids (for those links).
 *   node scripts/patch-search-no-year.js            dry run
 *   node scripts/patch-search-no-year.js --write    applies it
 */
const DONE = 'Then push, deploy, and build the app.';
const M = "patch-search-no-year";
const FILES = [
{
"path": "services/api/src/modules/garage/routes.js",
"edits": [
{
"old": "    year: row.year,\n    brand: row.brand_name,",
"new": "    year: row.year,\n    brandId: row.brand_id, modelId: row.model_id,      // patch-search-no-year: search by the car's brand and model (every year)\n    brand: row.brand_name,"
},
{
"old": "         COALESCE(vg.photo_url, (SELECT v.photo_url FROM vehicle_versions v WHERE v.generation_id = vg.id AND v.photo_url IS NOT NULL ORDER BY v.sort_order, v.id LIMIT 1)) AS generation_photo_url,\n         vm.name AS model_name, vm.name_ar AS model_name_ar, vm.photo_url AS model_photo_url,\n         vb.name AS brand_name, vb.name_ar AS brand_name_ar, vb.photo_url AS brand_photo_url,",
"new": "         COALESCE(vg.photo_url, (SELECT v.photo_url FROM vehicle_versions v WHERE v.generation_id = vg.id AND v.photo_url IS NOT NULL ORDER BY v.sort_order, v.id LIMIT 1)) AS generation_photo_url,\n         vm.name AS model_name, vm.name_ar AS model_name_ar, vm.photo_url AS model_photo_url, vm.id AS model_id, vb.id AS brand_id,      -- patch-search-no-year\n         vb.name AS brand_name, vb.name_ar AS brand_name_ar, vb.photo_url AS brand_photo_url,"
}
]
},
{
"path": "apps/web-storefront/components/SearchFilters.test.tsx",
"edits": [
{
"old": "describe(\"the car, step by step (each step filters at once)\", () => {\n  it(\"CRITICAL: a brand alone filters to that brand: the model and year wait for it\", async () => {\n    await show(\"category=lights\");\n    expect(screen.getByRole(\"button\", { name: /Model:\\s*Choose a brand first/ })).toBeDisabled();\n    expect(screen.getByRole(\"button\", { name: /Year:\\s*Choose a model first/ })).toBeDisabled();\n    fireEvent.click(within(opened(/Brand:/)).getByRole(\"button\", { name: \"Changan\" }));",
"new": "describe(\"the car, step by step (each step filters at once)\", () => {\n  it(\"CRITICAL: a brand alone filters to that brand: the model waits for it (patch-search-no-year: there is no year choice)\", async () => {\n    await show(\"category=lights\");\n    expect(screen.getByRole(\"button\", { name: /Model:\\s*Choose a brand first/ })).toBeDisabled();\n    expect(screen.queryByRole(\"button\", { name: /Year:/ })).toBeNull();\n    fireEvent.click(within(opened(/Brand:/)).getByRole(\"button\", { name: \"Changan\" }));"
},
{
"old": "\n  it(\"CRITICAL: then a year narrows to that year; when only one generation was made that year it is chosen too\", async () => {\n    await show(\"brandId=changan&modelId=cs75\");\n    const dialog = opened(/Year:/);\n    expect(within(dialog).getAllByRole(\"button\").map((b) => b.textContent)).toContain(\"2022\");\n    fireEvent.click(within(dialog).getByRole(\"button\", { name: \"2022\" }));\n    expect(pushed().search).toBe(\"?brandId=changan&modelId=cs75&generationId=cs75_g2&year=2022\");\n  });\n\n  it(\"a year in which two generations were made filters by the model and year, and offers the generation as an extra step\", async () => {\n    await show(\"brandId=changan&modelId=cs75&year=2020\");\n    fireEvent.click(within(opened(/Year:/)).getByRole(\"button\", { name: \"2020\" }));\n    expect(pushed().search).toBe(\"?brandId=changan&modelId=cs75&year=2020\");\n    fireEvent.click(within(opened(/Generation:/)).getByRole(\"button\", { name: \"CS75 Plus\" }));\n    expect(pushed().searchParams.get(\"generationId\")).toBe(\"cs75_g2\");\n  });",
"new": "\n  it(\"CRITICAL (patch-search-no-year): a model is the whole car: no Year or Generation choice, even for an address that has a year\", async () => {\n    await show(\"brandId=changan&modelId=cs75\");\n    expect(screen.queryByRole(\"button\", { name: /Year:/ })).toBeNull();\n    expect(screen.queryByRole(\"button\", { name: /Generation:/ })).toBeNull();\n    await show(\"brandId=changan&modelId=cs75&year=2020\");\n    expect(screen.queryByRole(\"button\", { name: /Year:/ })).toBeNull();\n  });"
}
]
},
{
"path": "apps/web-storefront/components/ModelPicker.tsx",
"create": "\"use client\";\n\n// patch-search-no-year: the car for SEARCHING is a brand and a model, never a year. The year is only for the garage (the exact fit check),\n// a part request and a quotation, which keep VehicleCascade.\nimport { useEffect, useState } from \"react\";\nimport { fetchModelsForBrand, fetchVehicleBrands, type VehicleBrand, type VehicleModel } from \"@/lib/api\";\nimport { pickName } from \"@/lib/i18n\";\nimport { useLang, useT } from \"./LangProvider\";\n\nexport interface ModelChoice { brandId: string; modelId: string; label: string }\n\nconst select = \"min-h-12 w-full rounded-[10px] border-[1.5px] border-[#c5d0d8] bg-white px-3 text-[15px] text-ink disabled:bg-chalk disabled:text-muted\";\n\n/** Brand, then model. Tells its parent the choice once a model is chosen, and null while it is incomplete. progressive: on a phone the model box appears once a brand is chosen. */\nexport default function ModelPicker({ idPrefix, onChange, progressive = false }: { idPrefix: string; onChange: (choice: ModelChoice | null) => void; progressive?: boolean }) {\n  const lang = useLang();\n  const t = useT();\n  const [brands, setBrands] = useState<VehicleBrand[]>([]);\n  const [models, setModels] = useState<VehicleModel[]>([]);\n  const [brandId, setBrandId] = useState(\"\");\n  const [modelId, setModelId] = useState(\"\");\n  useEffect(() => { fetchVehicleBrands().then(setBrands); }, []);\n  useEffect(() => {\n    if (!brandId) return;\n    let current = true;\n    fetchModelsForBrand(brandId).then((m) => { if (current) setModels(m); });\n    return () => { current = false; };\n  }, [brandId]);\n  const chooseBrand = (id: string) => { setBrandId(id); setModelId(\"\"); setModels([]); onChange(null); };\n  const chooseModel = (id: string) => {\n    setModelId(id);\n    if (!id) return onChange(null);\n    const b = brands.find((x) => x.id === brandId);\n    const m = models.find((x) => x.id === id);\n    onChange({ brandId, modelId: id, label: `${b ? pickName(lang, b.name, b.nameAr) : \"\"} ${m ? pickName(lang, m.name, m.nameAr) : \"\"}`.trim() });\n  };\n  return (\n    <div className={`grid gap-3 sm:grid-cols-2 ${progressive ? \"max-md:gap-2\" : \"\"}`}>\n      <div>\n        <label htmlFor={`${idPrefix}-brand`} className=\"mb-1.5 block text-[13px] font-bold text-navy\">{t(\"picker_brand\")}</label>\n        <select id={`${idPrefix}-brand`} className={select} value={brandId} onChange={(e) => chooseBrand(e.target.value)}>\n          <option value=\"\">{t(\"picker_choose_brand\")}</option>\n          {brands.map((b) => <option key={b.id} value={b.id}>{pickName(lang, b.name, b.nameAr)}</option>)}\n        </select>\n      </div>\n      <div className={progressive && !brandId ? \"max-md:hidden\" : undefined}>\n        <label htmlFor={`${idPrefix}-model`} className=\"mb-1.5 block text-[13px] font-bold text-navy\">{t(\"picker_model\")}</label>\n        <select id={`${idPrefix}-model`} className={select} value={modelId} disabled={!brandId} onChange={(e) => chooseModel(e.target.value)}>\n          <option value=\"\">{t(\"picker_choose_model\")}</option>\n          {models.map((m) => <option key={m.id} value={m.id}>{pickName(lang, m.name, m.nameAr)}</option>)}\n        </select>\n      </div>\n    </div>\n  );\n}\n\n/** The search address for a brand and model (every year). */\nexport function modelSearchHref(car: { brandId?: string | null; modelId?: string | null } | null, extra: Record<string, string> = {}): string {\n  const q = new URLSearchParams(extra);\n  if (car?.brandId) q.set(\"brandId\", car.brandId);\n  if (car?.modelId) q.set(\"modelId\", car.modelId);\n  const s = q.toString();\n  return s ? `/search?${s}` : \"/search\";\n}\n"
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": "import { useLocRouter } from \"@/components/useLocRouter\";\nimport VehicleCascade, { type VehicleChoice } from \"@/components/VehicleCascade\";\n\n/** The home page's vehicle picker: brand, model, year, then \"Show parts that fit\" opens the search page filtered to that car. */\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<VehicleChoice | null>(null);\n  return (\n    <div className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 max-md:p-3 max-md:[&_label]:sr-only\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold max-md:mb-2 max-md:text-base\">{t(\"picker_title\")}</h2>\n      <form\n        onSubmit={(e) => {\n          e.preventDefault();\n          if (choice) router.push(`/search?generationId=${encodeURIComponent(choice.generationId)}&year=${choice.year}`);\n        }}\n      >\n        <VehicleCascade idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full max-md:mt-2.5 max-md:min-h-11 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50\">",
"new": "import { useLocRouter } from \"@/components/useLocRouter\";\nimport ModelPicker, { modelSearchHref, type ModelChoice } from \"@/components/ModelPicker\";      // patch-search-no-year\n\n/** The home page's vehicle picker: brand and model (no year: patch-search-no-year), then \"Show parts\" opens the search page filtered to that model. */\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 max-md:p-3 max-md:[&_label]:sr-only\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold max-md:mb-2 max-md:text-base\">{t(\"picker_title\")}</h2>\n      <form\n        onSubmit={(e) => {\n          e.preventDefault();\n          if (choice) router.push(modelSearchHref(choice));\n        }}\n      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full max-md:mt-2.5 max-md:min-h-11 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50\">"
}
]
},
{
"path": "apps/web-storefront/components/CartFit.tsx",
"edits": [
{
"old": "    if (f.part) q.set(\"part\", f.part);\n    q.set(\"generationId\", defaultVehicle.generationId);\n    q.set(\"year\", String(defaultVehicle.year));\n    if (defaultVehicle.versionId) q.set(\"versionId\", defaultVehicle.versionId);\n    return `/search?${q.toString()}`;",
"new": "    if (f.part) q.set(\"part\", f.part);\n    if (defaultVehicle.modelId) {      // patch-search-no-year: the car's brand and model, every year\n      if (defaultVehicle.brandId) q.set(\"brandId\", defaultVehicle.brandId);\n      q.set(\"modelId\", defaultVehicle.modelId);\n    } else {\n      q.set(\"generationId\", defaultVehicle.generationId);\n      q.set(\"year\", String(defaultVehicle.year));\n      if (defaultVehicle.versionId) q.set(\"versionId\", defaultVehicle.versionId);\n    }\n    return `/search?${q.toString()}`;"
}
]
},
{
"path": "apps/web-storefront/components/SearchFilters.tsx",
"edits": [
{
"old": "import { useSearchParams } from \"next/navigation\";\nimport { fetchGeneration, fetchGenerationsForModel, fetchModelsForBrand, fetchPartsForCategory, fetchVehicleBrands, type CategoryPart, type VehicleBrand, type VehicleGeneration, type VehicleModel } from \"@/lib/api\";\nimport { pickName, type DictKey } from \"@/lib/i18n\";\nimport { DELIVERY_DAYS, filterHref, modelYears, noCar, pricePresets, readExtraFilters, toUsd } from \"@/lib/searchFilters\";\nimport { useCurrency } from \"./CurrencyProvider\";",
"new": "import { useSearchParams } from \"next/navigation\";\nimport { fetchGeneration, fetchModelsForBrand, fetchPartsForCategory, fetchVehicleBrands, type CategoryPart, type VehicleBrand, type VehicleGeneration, type VehicleModel } from \"@/lib/api\";\nimport { pickName, type DictKey } from \"@/lib/i18n\";\nimport { DELIVERY_DAYS, filterHref, noCar, pricePresets, readExtraFilters, toUsd } from \"@/lib/searchFilters\";\nimport { useCurrency } from \"./CurrencyProvider\";"
},
{
"old": "  }, [carBrand]);\n  const [gens, setGens] = useState<{ model: string; list: VehicleGeneration[] } | null>(null);\n  useEffect(() => {\n    if (!carModel) return;\n    let current = true;\n    fetchGenerationsForModel(carModel).then((list) => { if (current) setGens({ model: carModel, list }); }).catch(() => { if (current) setGens({ model: carModel, list: [] }); });\n    return () => { current = false; };\n  }, [carModel]);\n  const brandModels = models?.brand === carBrand ? models.list : null;\n  const modelGens = gens?.model === carModel ? gens.list : null;\n  const years = modelGens ? modelYears(modelGens) : [];\n  const thisYear = new Date().getFullYear();\n  const gensOfYear = yearParam && modelGens ? modelGens.filter((g) => yearParam >= g.yearStart && yearParam <= (g.yearEnd ?? thisYear)) : [];\n  const brandInfo = brands?.find((b) => b.id === carBrand);\n  const modelInfo = brandModels?.find((m) => m.id === carModel);\n  const brandName = brandInfo ? pickName(lang, brandInfo.name, brandInfo.nameAr) : \"\";\n  const modelName = modelInfo ? pickName(lang, modelInfo.name, modelInfo.nameAr) : \"\";\n  const genName = modelGens?.find((g) => g.id === generationId)?.name ?? \"\";\n  const [brandQuery, setBrandQuery] = useState(\"\");\n  const shownBrands = (brands ?? []).filter((b) => !brandQuery.trim() || `${b.name} ${b.nameAr ?? \"\"}`.toLowerCase().includes(brandQuery.trim().toLowerCase()));\n  const chooseYear = (y: number) => {\n    const fitting = (modelGens ?? []).filter((g) => y >= g.yearStart && y <= (g.yearEnd ?? thisYear));\n    go({ ...noCar(), brandId: carBrand, modelId: carModel, year: y, generationId: fitting.length === 1 ? fitting[0].id : null });   // one generation that year: it is the car\n  };\n",
"new": "  }, [carBrand]);\n  const brandModels = models?.brand === carBrand ? models.list : null;\n  const brandInfo = brands?.find((b) => b.id === carBrand);\n  const modelInfo = brandModels?.find((m) => m.id === carModel);\n  const brandName = brandInfo ? pickName(lang, brandInfo.name, brandInfo.nameAr) : \"\";\n  const modelName = modelInfo ? pickName(lang, modelInfo.name, modelInfo.nameAr) : \"\";\n  const [brandQuery, setBrandQuery] = useState(\"\");\n  const shownBrands = (brands ?? []).filter((b) => !brandQuery.trim() || `${b.name} ${b.nameAr ?? \"\"}`.toLowerCase().includes(brandQuery.trim().toLowerCase()));\n"
},
{
"old": "        </Drop>\n        <Drop id=\"year\" label={t(\"sf_year\")} value={yearParam ? String(yearParam) : t(\"sf_all_years\")} active={!!yearParam} open={open} setOpen={setOpen} disabled={!carModel} phoneHidden={!carModel} waitText={carModel ? undefined : t(\"sf_pick_model_first\")}>\n          <div className=\"grid max-h-80 grid-cols-3 gap-0.5 overflow-y-auto\">\n            <button type=\"button\" className={`${optionRow(!yearParam)} col-span-3`} onClick={() => go({ ...noCar(), brandId: carBrand, modelId: carModel })}><Radio on={!yearParam} />{t(\"sf_all_years\")}</button>\n            {modelGens === null ? <p className=\"col-span-3 px-2 py-2 text-sm text-muted\">{t(\"search_loading\")}</p> : years.map((y) => (\n              <button key={y} type=\"button\" className={`${optionRow(y === yearParam)} justify-center`} onClick={() => chooseYear(y)}>{y}</button>\n            ))}\n          </div>\n        </Drop>\n        {gensOfYear.length > 1 && (\n          <Drop id=\"generation\" label={t(\"sf_generation\")} value={genName || t(\"sf_any_generation\")} active={!!generationId} open={open} setOpen={setOpen}>\n            <div className=\"grid gap-0.5\">\n              <button type=\"button\" className={optionRow(!generationId)} onClick={() => go({ generationId: null, versionId: null })}><Radio on={!generationId} />{t(\"sf_any_generation\")}</button>\n              {gensOfYear.map((g) => <button key={g.id} type=\"button\" className={optionRow(g.id === generationId)} onClick={() => go({ generationId: g.id, versionId: null })}><Radio on={g.id === generationId} />{g.name}</button>)}\n            </div>\n          </Drop>\n        )}\n      </div>",
"new": "        </Drop>\n        {/* patch-search-no-year: no Year or Generation choice here: the car is searched by its brand and model, every year (the cards say which years each part fits) */}\n      </div>"
}
]
},
{
"path": "apps/web-storefront/components/FitsMyCarToggle.tsx",
"edits": [
{
"old": "  if (!car) return null;\n  const active = params.get(\"generationId\") === car.generationId && params.get(\"year\") === String(car.year);\n  const toggle = () => {\n    const next = new URLSearchParams(params.toString());\n    next.delete(\"brandId\"); next.delete(\"modelId\");          // the car chosen step by step gives way to the garage car (and goes with it)\n    if (active) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); } else { next.set(\"generationId\", car.generationId); next.set(\"year\", String(car.year)); if (car.versionId) next.set(\"versionId\", car.versionId); else next.delete(\"versionId\"); }\n    next.delete(\"page\");",
"new": "  if (!car) return null;\n  // patch-search-no-year: the garage car's brand and model (every year); a car from before the server sent them keeps the old year filter\n  const byModel = Boolean(car.modelId);\n  const active = byModel ? params.get(\"modelId\") === car.modelId && !params.get(\"year\") : params.get(\"generationId\") === car.generationId && params.get(\"year\") === String(car.year);\n  const toggle = () => {\n    const next = new URLSearchParams(params.toString());\n    next.delete(\"brandId\"); next.delete(\"modelId\");          // the car chosen step by step gives way to the garage car (and goes with it)\n    if (byModel) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); if (!active) { if (car.brandId) next.set(\"brandId\", car.brandId); next.set(\"modelId\", car.modelId as string); } }\n    else if (active) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); } else { next.set(\"generationId\", car.generationId); next.set(\"year\", String(car.year)); if (car.versionId) next.set(\"versionId\", car.versionId); else next.delete(\"versionId\"); }\n    next.delete(\"page\");"
}
]
},
{
"path": "apps/web-storefront/components/FindTools.tsx",
"edits": [
{
"old": "import { useLocRouter } from \"./useLocRouter\";\nimport VehicleCascade, { type VehicleChoice } from \"./VehicleCascade\";\n",
"new": "import { useLocRouter } from \"./useLocRouter\";\nimport ModelPicker, { type ModelChoice } from \"./ModelPicker\";      // patch-search-no-year: searching takes a brand and a model, no year\n"
},
{
"old": "\n/** The search address for a vehicle choice (or none) plus any extra filters. */\nfunction searchHref(extra: Record<string, string>, car: { generationId: string; year: number } | null): string {\n  const params = new URLSearchParams(extra);\n  if (car) { params.set(\"generationId\", car.generationId); params.set(\"year\", String(car.year)); }\n  return `/search?${params.toString()}`;",
"new": "\n/** The search address for a car (or none) plus any extra filters. patch-search-no-year: a car is searched by its brand and model, every year\n *  (a garage car from before the server sent its brand and model keeps the old year address). */\ntype SearchCar = { brandId?: string | null; modelId?: string | null; generationId?: string; year?: number };\nfunction searchHref(extra: Record<string, string>, car: SearchCar | null): string {\n  const params = new URLSearchParams(extra);\n  if (car?.modelId) { if (car.brandId) params.set(\"brandId\", car.brandId); params.set(\"modelId\", car.modelId); }\n  else if (car?.generationId && car.year) { params.set(\"generationId\", car.generationId); params.set(\"year\", String(car.year)); }\n  return `/search?${params.toString()}`;"
},
{
"old": "  const [step, setStep] = useState<\"vehicle\" | \"section\" | \"part\">(\"vehicle\");\n  const [car, setCar] = useState<{ generationId: string; year: number } | null>(null);\n  const [picked, setPicked] = useState<VehicleChoice | null>(null);\n  const [section, setSection] = useState<ProductCategory | null>(null);",
"new": "  const [step, setStep] = useState<\"vehicle\" | \"section\" | \"part\">(\"vehicle\");\n  const [car, setCar] = useState<SearchCar | null>(null);\n  const [picked, setPicked] = useState<ModelChoice | null>(null);\n  const [section, setSection] = useState<ProductCategory | null>(null);"
},
{
"old": "          {defaultVehicle && (\n            <button type=\"button\" className={`${secondary} mb-4 w-full sm:w-auto`} onClick={() => { setCar({ generationId: defaultVehicle.generationId, year: defaultVehicle.year }); setStep(\"section\"); }}>\n              {t(\"wizard_use_garage\", { car: vehicleLabel(lang, defaultVehicle) })}\n            </button>\n          )}\n          <p className=\"mb-2 text-sm text-muted\">{t(\"wizard_or_pick\")}</p>\n          <VehicleCascade idPrefix=\"wz\" onChange={setPicked} />\n          <div className=\"mt-5 flex flex-wrap items-center gap-4\">\n            <button type=\"button\" className={primary} disabled={!picked} onClick={() => { if (picked) { setCar({ generationId: picked.generationId, year: picked.year }); setStep(\"section\"); } }}>{t(\"continue_label\")}</button>\n            <button type=\"button\" className=\"text-sm font-semibold text-navy underline underline-offset-4\" onClick={() => { setCar(null); setStep(\"section\"); }}>{t(\"wizard_skip_vehicle\")}</button>",
"new": "          {defaultVehicle && (\n            <button type=\"button\" className={`${secondary} mb-4 w-full sm:w-auto`} onClick={() => { setCar({ brandId: defaultVehicle.brandId, modelId: defaultVehicle.modelId, generationId: defaultVehicle.generationId, year: defaultVehicle.year }); setStep(\"section\"); }}>\n              {t(\"wizard_use_garage\", { car: vehicleLabel(lang, defaultVehicle) })}\n            </button>\n          )}\n          <p className=\"mb-2 text-sm text-muted\">{t(\"wizard_or_pick\")}</p>\n          <ModelPicker idPrefix=\"wz\" onChange={setPicked} />\n          <div className=\"mt-5 flex flex-wrap items-center gap-4\">\n            <button type=\"button\" className={primary} disabled={!picked} onClick={() => { if (picked) { setCar({ brandId: picked.brandId, modelId: picked.modelId }); setStep(\"section\"); } }}>{t(\"continue_label\")}</button>\n            <button type=\"button\" className=\"text-sm font-semibold text-navy underline underline-offset-4\" onClick={() => { setCar(null); setStep(\"section\"); }}>{t(\"wizard_skip_vehicle\")}</button>"
},
{
"old": "  const t = useT();\n  const [choice, setChoice] = useState<VehicleChoice | null>(null);\n  return (\n    <div className=\"mt-4\">\n      <VehicleCascade idPrefix=\"vinpick\" onChange={setChoice} />\n      <Link href={choice ? searchHref({}, choice) : \"#\"} aria-disabled={!choice} onClick={(e) => { if (!choice) e.preventDefault(); }} className={`${primary} mt-4 ${choice ? \"\" : \"pointer-events-none opacity-50\"}`}>{t(\"picker_cta\")}</Link>",
"new": "  const t = useT();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div className=\"mt-4\">\n      <ModelPicker idPrefix=\"vinpick\" onChange={setChoice} />\n      <Link href={choice ? searchHref({}, choice) : \"#\"} aria-disabled={!choice} onClick={(e) => { if (!choice) e.preventDefault(); }} className={`${primary} mt-4 ${choice ? \"\" : \"pointer-events-none opacity-50\"}`}>{t(\"picker_cta\")}</Link>"
},
{
"old": "            <div className=\"mt-3 flex flex-wrap items-center gap-3\">\n              <Link href={searchHref({}, { generationId: match.generation.id, year: match.year })} className={primary}>{t(\"picker_cta\")}</Link>\n              {garage.signedIn ? (",
"new": "            <div className=\"mt-3 flex flex-wrap items-center gap-3\">\n              <Link href={searchHref({}, { brandId: match.brand.id, modelId: match.model.id })} className={primary}>{t(\"picker_cta\")}</Link>\n              {garage.signedIn ? ("
}
]
},
{
"path": "apps/web-storefront/components/FindTools.test.tsx",
"edits": [
{
"old": "vi.mock(\"./GarageProvider\", () => ({ useGarage: () => m.garage.current }));\nvi.mock(\"./VehicleCascade\", () => ({\n  default: ({ onChange, idPrefix }: { onChange: (c: { generationId: string; year: number; label: string } | null) => void; idPrefix: string }) => (\n    <button type=\"button\" onClick={() => onChange({ generationId: \"g9\", year: 2020, label: \"BYD Seal · 2020\" })}>{`pick ${idPrefix}`}</button>\n  ),",
"new": "vi.mock(\"./GarageProvider\", () => ({ useGarage: () => m.garage.current }));\n// patch-search-no-year: the wizard and the VIN fallback pick a brand and a model\nvi.mock(\"./ModelPicker\", () => ({\n  default: ({ onChange, idPrefix }: { onChange: (c: { brandId: string; modelId: string; label: string } | null) => void; idPrefix: string }) => (\n    <button type=\"button\" onClick={() => onChange({ brandId: \"b9\", modelId: \"m9\", label: \"BYD Seal\" })}>{`pick ${idPrefix}`}</button>\n  ),"
},
{
"old": "\n  it(\"another car can be chosen instead (brand, model, year), and 'show all of the section' keeps that car\", async () => {\n    tool();",
"new": "\n  it(\"another car can be chosen instead (brand and model: patch-search-no-year), and 'show all of the section' keeps that car\", async () => {\n    tool();"
},
{
"old": "    const all = await screen.findByRole(\"link\", { name: \"Show all of Brake System\" });\n    expect(all.getAttribute(\"href\")).toBe(\"/search?category=brake&generationId=g9&year=2020\");\n  });",
"new": "    const all = await screen.findByRole(\"link\", { name: \"Show all of Brake System\" });\n    expect(all.getAttribute(\"href\")).toBe(\"/search?category=brake&brandId=b9&modelId=m9\");\n  });"
},
{
"old": "    expect(m.decode).toHaveBeenCalledWith(\"LGXC16DG2N0000001\");                             // sent in capitals\n    expect(screen.getByRole(\"link\", { name: \"Show parts that fit\" }).getAttribute(\"href\")).toBe(\"/search?generationId=gen1&year=2024\");\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Add to my garage\" }));",
"new": "    expect(m.decode).toHaveBeenCalledWith(\"LGXC16DG2N0000001\");                             // sent in capitals\n    expect(screen.getByRole(\"link\", { name: \"Show parts that fit\" }).getAttribute(\"href\")).toBe(\"/search?brandId=b1&modelId=m1\");      // patch-search-no-year\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Add to my garage\" }));"
},
{
"old": "    fireEvent.click(screen.getByRole(\"button\", { name: \"pick vinpick\" }));\n    expect(screen.getByRole(\"link\", { name: \"Show parts that fit\" }).getAttribute(\"href\")).toBe(\"/search?generationId=g9&year=2020\");\n  });",
"new": "    fireEvent.click(screen.getByRole(\"button\", { name: \"pick vinpick\" }));\n    expect(screen.getByRole(\"link\", { name: \"Show parts that fit\" }).getAttribute(\"href\")).toBe(\"/search?brandId=b9&modelId=m9\");      // patch-search-no-year\n  });"
}
]
},
{
"path": "apps/web-storefront/lib/api.ts",
"edits": [
{
"old": "  year: number;\n  brand: string;",
"new": "  year: number;\n  brandId?: string | null;      // patch-search-no-year: searching uses the brand and model only\n  modelId?: string | null;\n  brand: string;"
}
]
},
{
"path": "apps/web-storefront/lib/garage.ts",
"edits": [
{
"old": "\n/** The search address for a car's parts. */\nexport function searchHrefFor(v: Pick<GarageVehicle, \"generationId\" | \"year\">): string {\n  return `/search?generationId=${encodeURIComponent(v.generationId)}&year=${v.year}`;",
"new": "\n/** The search address for a car's parts: its brand and model, every year (patch-search-no-year). A car from before the server sent them keeps the old address. */\nexport function searchHrefFor(v: Pick<GarageVehicle, \"generationId\" | \"year\"> & { brandId?: string | null; modelId?: string | null }): string {\n  if (v.modelId) return `/search?${v.brandId ? `brandId=${encodeURIComponent(v.brandId)}&` : \"\"}modelId=${encodeURIComponent(v.modelId)}`;\n  return `/search?generationId=${encodeURIComponent(v.generationId)}&year=${v.year}`;"
}
]
},
{
"path": "apps/mobile/lib/services/api_client.dart",
"edits": [
{
"old": "  /// doesn't special-case that.\n  Future<List<Product>> searchProducts(String query, {String lang = 'en', String? generationId, int? year, String? sort, num? minPrice, num? maxPrice, int? maxDeliveryDays}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {\n      if (query.isNotEmpty) 'search': query,\n      'lang': lang,\n      if (generationId != null) 'generationId': generationId,\n      if (year != null) 'year': '$year',\n      if (sort != null) 'sort': sort,",
"new": "  /// doesn't special-case that.\n  Future<List<Product>> searchProducts(String query, {String lang = 'en', String? generationId, int? year, String? brandId, String? modelId, String? sort, num? minPrice, num? maxPrice, int? maxDeliveryDays}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {\n      if (query.isNotEmpty) 'search': query,\n      'lang': lang,\n      if (generationId != null) 'generationId': generationId,\n      if (year != null) 'year': '$year',\n      if (brandId != null) 'brandId': brandId,      // patch-search-no-year: a brand and model, every year\n      if (modelId != null) 'modelId': modelId,\n      if (sort != null) 'sort': sort,"
}
]
},
{
"path": "apps/mobile/lib/features/search/vehicle_filter_sheet.dart",
"edits": [
{
"old": "  final int yearStart;\n  const VehicleFilterSelection({required this.generationId, required this.label, required this.yearStart, this.year});\n}",
"new": "  final int yearStart;\n  // patch-search-no-year: Search picks only a brand and a model (every year). Then generationId is '' and these two are set.\n  final String? brandId;\n  final String? modelId;\n  const VehicleFilterSelection({required this.generationId, required this.label, required this.yearStart, this.year, this.brandId, this.modelId});\n  bool get isModelOnly => modelId != null && generationId.isEmpty;\n}"
},
{
"old": "class VehicleFilterSheet extends StatefulWidget {\n  const VehicleFilterSheet({super.key});\n",
"new": "class VehicleFilterSheet extends StatefulWidget {\n  /// patch-search-no-year: true for Search: the sheet stops at the model (brand -> model, no generation or year). My Garage and a part\n  /// request still go on to the generation and year.\n  final bool modelOnly;\n  const VehicleFilterSheet({super.key, this.modelOnly = false});\n"
},
{
"old": "\n      final generations = await ApiClient().fetchGenerationsForModel(matchedModel['id'] as String);",
"new": "\n      if (widget.modelOnly) {      // patch-search-no-year: the model is the whole car for Search\n        _selectedBrand = matchedBrand;\n        if (mounted) _popModel(matchedModel);\n        return;\n      }\n      final generations = await ApiClient().fetchGenerationsForModel(matchedModel['id'] as String);"
},
{
"old": "\n  Future<void> _selectModel(Map<String, dynamic> model) async {\n    setState(() {",
"new": "\n  /// patch-search-no-year: the brand and model as the whole car (Search)\n  void _popModel(Map<String, dynamic> model) {\n    final brand = _selectedBrand?['name'] as String? ?? '';\n    Navigator.of(context).pop(VehicleFilterSelection(\n      generationId: '',\n      label: '$brand · ${model['name'] as String? ?? ''}',\n      yearStart: 0,\n      brandId: _selectedBrand?['id'] as String?,\n      modelId: model['id'] as String,\n    ));\n  }\n\n  Future<void> _selectModel(Map<String, dynamic> model) async {\n    if (widget.modelOnly) { _pendingVinYear = null; _popModel(model); return; }\n    setState(() {"
}
]
},
{
"path": "apps/mobile/lib/features/search/search_screen.dart",
"edits": [
{
"old": "      isScrollControlled: true,\n      builder: (_) => const VehicleFilterSheet(),\n    );",
"new": "      isScrollControlled: true,\n      builder: (_) => const VehicleFilterSheet(modelOnly: true),      // patch-search-no-year: brand and model only\n    );"
},
{
"old": "        lang: language,\n        generationId: _vehicleFilter?.generationId,\n        year: _vehicleFilter?.year,\n        sort: _sortAndPrice?.sort,",
"new": "        lang: language,\n        // patch-search-no-year: a brand and model (every year); a car picked before this version kept its generation\n        generationId: (_vehicleFilter?.generationId ?? '').isEmpty ? null : _vehicleFilter?.generationId,\n        year: _vehicleFilter?.year,\n        brandId: _vehicleFilter?.brandId,\n        modelId: _vehicleFilter?.modelId,\n        sort: _sortAndPrice?.sort,"
},
{
"old": "            // ApiClient().searchProducts's own generationId param above).\n            return ProductCard(product: p, onTap: () => context.push('/product/${p.id}'), showConfirmedFitBadge: _vehicleFilter != null);\n          },",
"new": "            // ApiClient().searchProducts's own generationId param above).\n            return ProductCard(product: p, onTap: () => context.push('/product/${p.id}'), showConfirmedFitBadge: _vehicleFilter != null && _vehicleFilter!.year != null);      // patch-search-no-year: a model has many years: no \"Confirmed fit\" from a model alone\n          },"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
