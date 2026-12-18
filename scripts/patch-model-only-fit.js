#!/usr/bin/env node
/* patch-model-only-fit + patch-header-car-fit
 *   1. A part whose seller gave no years (Add from a file, or the bulk template with Brand and Model only) is shown for the MODEL only:
 *      "Charging port cover · NETA U · Part No. S30-5000430" — no "All versions", no years, no list of versions; the Fits row says
 *      "NETA U  years not given" and the buyer is asked to compare the part number (website and app). Search by brand and model,
 *      "Fits my car" and the cart work as before. Parts already added from files with no years show the new way at once.
 *   2. Website header, "Shopping for": the car picture (or the brand's logo) is exactly as tall as the menu row (48 px), never out
 *      above or below it and never cut; the shadow under it is gone.
 *   The app changes need a new app build.
 *   node scripts/patch-model-only-fit.js --write
 */
const DONE = 'Then push, deploy, and build the app.';
const M = "patch-model-only-fit";
const FILES = [
{
"path": "services/api/src/modules/shared/fitTitle.js",
"edits": [
{
"old": "    let { name, partNumber } = opts;\n    if (name === undefined || partNumber === undefined) {\n      const { rows } = await q.query('SELECT name, name_ar, oem_number FROM products WHERE id = $1', [productId]);\n      if (!rows[0]) return null;\n      if (name === undefined) name = pick(rows[0].name, rows[0].name_ar, lang);\n      if (partNumber === undefined) partNumber = rows[0].oem_number;\n    }\n    partNumber = typeof partNumber === 'string' && partNumber.trim() ? partNumber.trim() : null;",
"new": "    let { name, partNumber } = opts;\n    // patch-model-only-fit: + fit_unconfirmed (the seller gave no years: the title names the brand and model only)\n    const { rows } = await q.query('SELECT name, name_ar, oem_number, fit_unconfirmed FROM products WHERE id = $1', [productId]);\n    if (!rows[0]) return null;\n    if (name === undefined) name = pick(rows[0].name, rows[0].name_ar, lang);\n    if (partNumber === undefined) partNumber = rows[0].oem_number;\n    const modelOnly = Boolean(rows[0].fit_unconfirmed);\n    partNumber = typeof partNumber === 'string' && partNumber.trim() ? partNumber.trim() : null;"
},
{
"old": "\n    const versionsOf = await readVersionsByEntry(q, group.map((e) => e.entry_id));",
"new": "\n    if (modelOnly) {      // patch-model-only-fit: \"NETA U\" and the part number: no versions, no years\n      return { name, partNumber, allCars: false, brand: pick(first.brand, first.brand_ar, lang), model: pick(first.model, first.model_ar, lang), modelOnly: true,\n        allVersions: false, versions: [], versionCount: 0, yearFrom: null, yearTo: null, moreCars: models.length - 1, forYourCar };\n    }\n    const versionsOf = await readVersionsByEntry(q, group.map((e) => e.entry_id));"
}
]
},
{
"path": "services/api/src/modules/orderVehicles/productCars.js",
"edits": [
{
"old": "    const entries = (await readFitment(q, [productId])).get(productId) || [];\n    const groups = groupFit(entries);\n    return {\n      fitCarCount: entries.length,\n      fitCars: entries.slice(0, MAX_BUYER_CARS).map((r) => ({ generationId: r.generation_id, year: r.year, brand: r.brand, brandAr: r.brand_ar || null, model: r.model, modelAr: r.model_ar || null })),\n      fitKeys: entries.slice(0, MAX_KEYS).map((r) => `${r.generation_id}|${r.year}`),\n      fitModelIds: [...new Set(entries.map((r) => r.model_id))],      // patch-garage-optional-year: for a garage car saved without its year\n      // The cars of this part that are NARROWED to some versions ({ \"generation|year\": [version ids] }) and the names of those versions. A car that is not in it fits EVERY version.\n      ...buyerVersionRules(entries.slice(0, MAX_KEYS)),\n      // Every model it fits with its year ranges, how many models in all, and how many different vehicles (a generation and a year): see groupFit. Left OUT when the fitment could not be read, so an error never looks like \"fits every vehicle\".\n      fitGroups: groups.slice(0, MAX_FIT_GROUPS),\n      fitGroupCount: groups.length,\n      fitVehicleCount: new Set(entries.map((r) => `${r.generation_id}|${r.year}`)).size,\n    };",
"new": "    const entries = (await readFitment(q, [productId])).get(productId) || [];\n    // patch-model-only-fit: the seller gave no years: every model with no years (the buyer sees the brand, the model and the part number)\n    const { rows: [flag] } = await q.query('SELECT fit_unconfirmed FROM products WHERE id = $1', [productId]);\n    const modelOnly = Boolean(flag && flag.fit_unconfirmed);\n    const groups = groupFit(entries).map((g) => (modelOnly ? { ...g, ranges: [], vehicleCount: 0 } : g));\n    return {\n      fitCarCount: entries.length,\n      fitCars: entries.slice(0, MAX_BUYER_CARS).map((r) => ({ generationId: r.generation_id, year: r.year, brand: r.brand, brandAr: r.brand_ar || null, model: r.model, modelAr: r.model_ar || null })),\n      fitKeys: entries.slice(0, MAX_KEYS).map((r) => `${r.generation_id}|${r.year}`),\n      fitModelIds: [...new Set(entries.map((r) => r.model_id))],      // patch-garage-optional-year: for a garage car saved without its year\n      // The cars of this part that are NARROWED to some versions ({ \"generation|year\": [version ids] }) and the names of those versions. A car that is not in it fits EVERY version.\n      ...(modelOnly ? { fitVersions: {}, fitVersionNames: {} } : buyerVersionRules(entries.slice(0, MAX_KEYS))),      // patch-model-only-fit: no versions\n      // Every model it fits with its year ranges, how many models in all, and how many different vehicles (a generation and a year): see groupFit. Left OUT when the fitment could not be read, so an error never looks like \"fits every vehicle\".\n      fitGroups: groups.slice(0, MAX_FIT_GROUPS),\n      fitGroupCount: groups.length,\n      fitVehicleCount: modelOnly ? 0 : new Set(entries.map((r) => `${r.generation_id}|${r.year}`)).size,\n      fitModelOnly: modelOnly,      // patch-model-only-fit\n    };"
}
]
},
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "        // patch-exact-fit: a car from a file with no years and no generation picked: \"all years: not given\" (no green \"Confirmed fit\" for the buyer)\n        if (fromFile && rowCar.allYears) await client.query('UPDATE products SET fit_unconfirmed = true WHERE id = $1', [id]);\n      } else {",
"new": "        // patch-exact-fit: a car from a file with no years and no generation picked: \"all years: not given\" (no green \"Confirmed fit\" for the buyer)\n        // patch-model-only-fit: any row with no years (a file or the bulk template): listed for the model only (brand, model, part number)\n        if (rowCar.allYears) await client.query('UPDATE products SET fit_unconfirmed = true WHERE id = $1', [id]);\n      } else {"
}
]
},
{
"path": "apps/web-storefront/components/FitsRow.tsx",
"edits": [
{
"old": "          <span>{fitGroupName(lang, g)}</span>\n          <span className=\"min-w-[5.25rem] text-start font-medium text-muted\">{formatRanges(g.ranges)}</span>\n        </div>",
"new": "          <span>{fitGroupName(lang, g)}</span>\n          <span className=\"min-w-[5.25rem] text-start font-medium text-muted\">{g.ranges.length ? formatRanges(g.ranges) : t(\"fit_years_not_given\")}</span>{/* patch-model-only-fit */}\n        </div>"
}
]
},
{
"path": "apps/web-storefront/components/ProductTitle.tsx",
"edits": [
{
"old": "  forYourCar?: boolean;\n}",
"new": "  forYourCar?: boolean;\n  modelOnly?: boolean;      // patch-model-only-fit: the seller gave no years: the brand and model only\n}"
},
{
"old": "    out.push(sep, ...words(w.allCars, \"fit\"));\n  } else if (title.brand || title.model) {",
"new": "    out.push(sep, ...words(w.allCars, \"fit\"));\n  } else if (title.modelOnly && (title.brand || title.model)) {      // patch-model-only-fit: \"name · NETA U · Part No.\"\n    out.push(sep, ...words([title.brand, title.model].filter(Boolean).join(\" \"), \"fit\"));\n    if ((title.moreCars ?? 0) > 0) out.push(...words(w.more(title.moreCars!), \"more\"));\n  } else if (title.brand || title.model) {"
}
]
},
{
"path": "apps/web-storefront/components/ProductNameBand.tsx",
"edits": [
{
"old": "  moreCars?: number;\n}",
"new": "  moreCars?: number;\n  modelOnly?: boolean;      // patch-model-only-fit\n}"
},
{
"old": "  if (title.allCars) car = w.allCars;\n  else if (title.brand || title.model) {\n    const listed = title.versions ?? [];",
"new": "  if (title.allCars) car = w.allCars;\n  else if (title.modelOnly && (title.brand || title.model)) {      // patch-model-only-fit: the seller gave no years: \"NETA U\", no versions, no years\n    car = [title.brand, title.model].filter(Boolean).join(\" \");\n    if ((title.moreCars ?? 0) > 0) more = w.more(title.moreCars!);\n  } else if (title.brand || title.model) {\n    const listed = title.versions ?? [];"
}
]
},
{
"path": "apps/web-storefront/components/VehicleBar.test.tsx",
"edits": [
{
"old": "  });\n  it(\"no border and no background; the car sits exactly in the middle of the row (68 px tall, 10 px out above and below), with a shadow; it is decoration (empty alt)\", () => {\n    m.garage.current = { defaultVehicle: car({ brandPhotoUrl: \"/b.png\" }), loading: false }; show();\n    for (const c of [\"border\", \"bg-chalk\", \"rounded-[10px]\", \"overflow-hidden\"]) expect(card().className.split(\" \"), c).not.toContain(c);\n    const place = screen.getByTestId(\"vehicle-card-picture\").className.split(\" \"); for (const c of [\"relative\", \"h-12\", \"w-40\"]) expect(place, c).toContain(c);\n    const rise = screen.getByTestId(\"vehicle-card-car\").className.split(\" \"); for (const c of [\"absolute\", \"top-1/2\", \"-translate-y-1/2\", \"h-[68px]\", \"z-10\", \"pointer-events-none\"]) expect(rise, c).toContain(c); expect(rise).not.toContain(\"bottom-0\");\n    expect(screen.getByTestId(\"vehicle-card-car\").querySelector(\"[aria-hidden=true]\")!.className).toContain(\"rounded-[50%]\");\n    expect(screen.getByTestId(\"car-photo\").getAttribute(\"alt\")).toBe(\"\");",
"new": "  });\n  it(\"no border and no background; the car is exactly as tall as the row (patch-model-only-fit (the header car): never out above or below, no shadow); it is decoration (empty alt)\", () => {\n    m.garage.current = { defaultVehicle: car({ brandPhotoUrl: \"/b.png\" }), loading: false }; show();\n    for (const c of [\"border\", \"bg-chalk\", \"rounded-[10px]\", \"overflow-hidden\"]) expect(card().className.split(\" \"), c).not.toContain(c);\n    const place = screen.getByTestId(\"vehicle-card-picture\").className.split(\" \"); for (const c of [\"relative\", \"h-12\", \"w-40\"]) expect(place, c).toContain(c);\n    const rise = screen.getByTestId(\"vehicle-card-car\").className.split(\" \"); for (const c of [\"absolute\", \"inset-0\", \"overflow-hidden\", \"z-10\", \"pointer-events-none\"]) expect(rise, c).toContain(c); expect(rise).not.toContain(\"h-[68px]\");\n    expect(screen.getByTestId(\"vehicle-card-car\").querySelector(\".rounded-\\\\[50\\\\%\\\\]\")).toBeNull();\n    expect(screen.getByTestId(\"car-photo\").getAttribute(\"alt\")).toBe(\"\");"
}
]
},
{
"path": "apps/web-storefront/components/VehicleBar.tsx",
"edits": [
{
"old": "const CAR_BOX = \"relative h-12 w-40 shrink-0\";                                                       // the car's place in the row (48 px high, like the row)\nconst CAR_RISE = \"pointer-events-none absolute inset-x-0 top-1/2 z-10 h-[68px] -translate-y-1/2\";      // the car itself: centred on the row, 10 px out above and below\nconst CAR_SHADOW = \"absolute inset-x-[14%] -bottom-0.5 h-1.5 rounded-[50%] bg-[radial-gradient(closest-side,rgba(11,49,70,0.28),transparent)]\";\n",
"new": "const CAR_BOX = \"relative h-12 w-40 shrink-0\";                                                       // the car's place in the row (48 px high, like the row)\n// patch-model-only-fit (the header car): the car (or the brand's logo) is exactly as tall as the row: top to top, bottom to bottom, never cut (it reached\n// 10 px out above and below, and a logo's white square covered the strip under the menu); no shadow under it any more\nconst CAR_RISE = \"pointer-events-none absolute inset-0 z-10 overflow-hidden\";\n"
},
{
"old": "        <span data-testid=\"vehicle-card-car\" className={CAR_RISE}>\n          <span aria-hidden=\"true\" className={CAR_SHADOW} />\n          {photo ? (",
"new": "        <span data-testid=\"vehicle-card-car\" className={CAR_RISE}>\n          {photo ? ("
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  fits_more_model_one: \"+1 more model\",\n  fits_more_models: \"+{n} more models\",",
"new": "  fits_more_model_one: \"+1 more model\",\n  fit_years_not_given: \"years not given\",      // patch-model-only-fit\n  fits_more_models: \"+{n} more models\","
},
{
"old": "  fits_more_model_one: \"+1 موديل آخر\",\n  fits_more_models: \"+{n} موديلات أخرى\",",
"new": "  fits_more_model_one: \"+1 موديل آخر\",\n  fit_years_not_given: \"لم تُحدد السنوات\",      // patch-model-only-fit\n  fits_more_models: \"+{n} موديلات أخرى\","
}
]
},
{
"path": "apps/web-storefront/lib/fitGroups.ts",
"edits": [
{
"old": "    const moreText = more === 0 ? \"\" : ` ${more === 1 ? t(lang, \"fits_chip_more_one\") : t(lang, \"fits_chip_more\", { n: more })}`;\n    return `${t(lang, \"fits_label\")} ${fitGroupName(lang, first)} ${formatRanges(first.ranges)}${moreText}`;\n  }",
"new": "    const moreText = more === 0 ? \"\" : ` ${more === 1 ? t(lang, \"fits_chip_more_one\") : t(lang, \"fits_chip_more\", { n: more })}`;\n    return `${t(lang, \"fits_label\")} ${fitGroupName(lang, first)}${first.ranges.length ? ` ${formatRanges(first.ranges)}` : \"\"}${moreText}`;      // patch-model-only-fit: no years\n  }"
}
]
},
{
"path": "apps/web-storefront/lib/garageNoYear.test.ts",
"edits": [
{
"old": "    expect(fitVerdict({ generationId: \"g1\", year: 2021, modelId: \"m1\" }, { fitKeys: [\"g1|2021\"], fitModelIds: [\"m1\"] }, \"en\").kind).toBe(\"fits\");\n    expect(vehicleLabel(\"en\", { ...car, generationId: \"g1\", year: 2021 })).toBe(\"BAIC EU5 · 2021\");\n  });",
"new": "    expect(fitVerdict({ generationId: \"g1\", year: 2021, modelId: \"m1\" }, { fitKeys: [\"g1|2021\"], fitModelIds: [\"m1\"] }, \"en\").kind).toBe(\"fits\");\n    expect(vehicleLabel(\"en\", { ...car, year: 2021 })).toBe(\"BAIC EU5 · 2021\");      // patch-model-only-fit: the type check\n  });"
}
]
},
{
"path": "apps/web-storefront/lib/modelOnlyFit.test.ts",
"create": "// patch-model-only-fit: a part whose seller gave no years shows the brand, the model and the part number: no versions, no years\nimport { describe, expect, it } from \"vitest\";\nimport { titleTokens } from \"@/components/ProductTitle\";\nimport { nameBandParts } from \"@/components/ProductNameBand\";\nimport { fitChipText } from \"@/lib/fitGroups\";\n\nconst title = { name: \"Charging port cover\", partNumber: \"S30-5000430\", allCars: false, brand: \"NETA\", model: \"U\", modelOnly: true, allVersions: false, versions: [], versionCount: 0, yearFrom: null, yearTo: null, moreCars: 0 };\n\ndescribe(\"a part listed for the model only\", () => {\n  it(\"the card title: name · NETA U · part number\", () => {\n    const s = titleTokens(title, \"x\", \"en\").map((t) => t.s).join(\" \");\n    expect(s).toBe(\"Charging port cover · NETA U · S30-5000430\");\n  });\n  it(\"the name band: NETA U, no 'All versions', no years\", () => {\n    const p = nameBandParts(title, \"x\", \"en\");\n    expect(p.car).toBe(\"NETA U\"); expect(p.years).toBeNull();\n  });\n  it(\"the chip: FITS NETA U (no years)\", () => {\n    const chip = fitChipText(\"en\", { brand: null, model: null, year: null, fitGroups: [{ brand: \"NETA\", model: \"U\", ranges: [], vehicleCount: 0 }], fitGroupCount: 1 } as never);\n    expect(chip).toMatch(/NETA U$/);\n  });\n  it(\"a part with years is unchanged\", () => {\n    const p = nameBandParts({ ...title, modelOnly: false, allVersions: true, yearFrom: 2020, yearTo: 2024 }, \"x\", \"en\");\n    expect(p.car).toBe(\"NETA U · All versions\"); expect(p.years).toBe(\"(2020–2024)\");\n  });\n});\n"
},
{
"path": "apps/mobile/lib/features/catalog/product_screen.dart",
"edits": [
{
"old": "                          _SpecRow(index: fitGroups != null ? 1 : 3, label: _lPartNo, value: product.oemNumber ?? _lNotSpecified),\n                        ];",
"new": "                          _SpecRow(index: fitGroups != null ? 1 : 3, label: _lPartNo, value: product.oemNumber ?? _lNotSpecified),\n                          // patch-model-only-fit: the seller gave no years: say so, and ask the buyer to compare the part number (like the website)\n                          if (product.fitUnconfirmed && fitGroups != null && fitGroups.isNotEmpty)\n                            Container(\n                              width: double.infinity,\n                              margin: const EdgeInsets.symmetric(vertical: 8),\n                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),\n                              decoration: BoxDecoration(color: const Color(0xFFFFF8E5), border: Border.all(color: const Color(0xFFF0D9A0)), borderRadius: BorderRadius.circular(10)),\n                              child: Text(\n                                tr(context, 'fit_unconfirmed_note')\n                                    .replaceAll('{car}', fitGroups.take(3).map((g) => g.name(_isAr)).join(', '))\n                                    .replaceAll('{oe}', product.oemNumber ?? ''),\n                                style: const TextStyle(fontSize: 12.5, height: 1.4, color: Color(0xFF7A4E00)),\n                              ),\n                            ),\n                        ];"
}
]
},
{
"path": "apps/mobile/lib/core/app_strings.dart",
"edits": [
{
"old": "    'fits_universal': {'en': 'Universal: fits all vehicles', 'ar': 'عامة: تناسب جميع المركبات'},\n    'fits_more_model_one': {'en': '+1 more model', 'ar': '+1 موديل آخر'},",
"new": "    'fits_universal': {'en': 'Universal: fits all vehicles', 'ar': 'عامة: تناسب جميع المركبات'},\n    // patch-model-only-fit: a part whose seller gave no years\n    'fit_years_not_given': {'en': 'years not given', 'ar': 'لم تُحدد السنوات'},\n    'fit_unconfirmed_note': {'en': 'For {car} · years not given by the seller. Compare the part number {oe} with your old part before you buy.', 'ar': 'مخصصة لـ {car} · لم يحدد البائع سنوات الصنع. قارن رقم القطعة {oe} مع قطعتك القديمة قبل الشراء.'},\n    'fits_more_model_one': {'en': '+1 more model', 'ar': '+1 موديل آخر'},"
}
]
},
{
"path": "apps/mobile/lib/widgets/fits_spec_row.dart",
"edits": [
{
"old": "                              const SizedBox(width: 8),\n                              Text(g.years, style: TextStyle(fontSize: 13, color: palette.muted)),\n                            ],",
"new": "                              const SizedBox(width: 8),\n                              Text(g.ranges.isEmpty ? tr(context, 'fit_years_not_given') : g.years, style: TextStyle(fontSize: 13, color: palette.muted)),      // patch-model-only-fit\n                            ],"
}
]
},
{
"path": "apps/mobile/lib/widgets/product_title.dart",
"edits": [
{
"old": "    out..add(sep)..addAll(_words(isAr ? 'جميع السيارات' : 'All cars', 'fit'));\n  } else if (brand != null || model != null) {",
"new": "    out..add(sep)..addAll(_words(isAr ? 'جميع السيارات' : 'All cars', 'fit'));\n  } else if (t['modelOnly'] == true && (brand != null || model != null)) {\n    // patch-model-only-fit: the seller gave no years: \"name · NETA U · part number\" (no versions, no years)\n    out..add(sep)..addAll(_words([brand, model].whereType<String>().join(' '), 'fit'));\n    final more = (t['moreCars'] as num?)?.toInt() ?? 0;\n    if (more > 0) out.addAll(_words(_more(more, isAr), 'more'));\n  } else if (brand != null || model != null) {"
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
