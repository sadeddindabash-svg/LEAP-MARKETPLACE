#!/usr/bin/env node
/* patch-exact-fit: parts added from a supplier's file with a car but no years.
 *   - "Add from a file" review: for each car without years, the supplier picks the generation(s) (photos and years from Vehicle data), or "Not sure".
 *     The same OE number already in Leap with a known fit is copied; name clues (新款 / 老款 / 低配 / 高配 …) are offered with ✓ Confirm.
 *   - A part saved with no generation picked is marked "all years: not given" (migration 213, products.fit_unconfirmed).
 *     Buyers then see "Made for <car> · years not given by the seller — check the OE number" instead of "Confirmed fit"
 *     (website product page and cart; the phone app hides the "Confirmed fit" badge after the next app build).
 *   - Admin › product › Vehicle fitment: the note and "✓ Years are right". Editing the car list also clears it.
 *   node scripts/patch-exact-fit.js            dry run
 *   node scripts/patch-exact-fit.js --write    applies it
 */
const DONE = 'Then build the admin, portal and storefront, push, deploy, and build the app.';
const M = "patch-exact-fit";
const FILES = [
{
"path": "services/api/src/modules/catalog/routes.js",
"edits": [
{
"old": "    oemNumber: row.oem_number,\n    currencyCode: 'USD', // confirmed: buyer-facing price is always USD for now",
"new": "    oemNumber: row.oem_number,\n    fitUnconfirmed: Boolean(row.fit_unconfirmed),      // patch-exact-fit: the seller gave no years for the car: no \"Confirmed fit\" badge anywhere\n    currencyCode: 'USD', // confirmed: buyer-facing price is always USD for now"
},
{
"old": "      ...dto,\n      fitsVehicleIds: fitmentResult.rows.map((r) => r.vehicle_id),\n      videoUrl: rows[0].video_url || null,      // patch-storefront-video: the supplier's video (the storefront shows it after the photos)",
"new": "      ...dto,\n      // patch-exact-fit: a part whose seller gave no years sends no \"fits\" list (so no app shows the green \"Confirmed fit\"), and says so\n      fitsVehicleIds: rows[0].fit_unconfirmed ? [] : fitmentResult.rows.map((r) => r.vehicle_id),\n      videoUrl: rows[0].video_url || null,      // patch-storefront-video: the supplier's video (the storefront shows it after the photos)"
},
{
"old": "      nameZh: row.name_zh || null, descriptionZh: row.description_zh || null,      // patch-admin-product-names: the supplier's original, read only\n      category: row.category,",
"new": "      nameZh: row.name_zh || null, descriptionZh: row.description_zh || null,      // patch-admin-product-names: the supplier's original, read only\n      fitUnconfirmed: Boolean(row.fit_unconfirmed),      // patch-exact-fit: the file gave no years: \"all years: not given\"\n      category: row.category,"
},
{
"old": "      }\n    }\n\n    await client.query('COMMIT');",
"new": "      }\n    }\n    // patch-exact-fit: the admin confirmed the years of a part whose file gave none (\"Years are right\"); an edited car list clears it by itself (replaceProductFitment)\n    if (req.body && req.body.fitConfirmed === true) await client.query('UPDATE products SET fit_unconfirmed = false WHERE id = $1', [req.params.id]);\n\n    await client.query('COMMIT');"
}
]
},
{
"path": "services/api/src/modules/smartImport/fitHints.js",
"create": "// patch-exact-fit: when a supplier's file gives no years for a car, find out which generations / versions each part is really for.\n//   1. the OE number: the same OE number already in Leap, for the same car model, with a known fit (not itself \"years not given\") -> copied\n//   2. the name: 新款 / 老款 (new / old style) -> the newest / oldest generation of the model; 低配 / 中配 / 高配 / 顶配 ... -> the versions\n//      of that name in the garage data; these are suggestions the supplier confirms\n//   3. otherwise nothing: the supplier picks the generation once for all parts of that car on the review screen (carGroups), or it stays\n//      \"all years: not given\"\n// Adds p.fit to each product whose car was found without years, and returns the car groups for the review screen.\n\nconst oeNorm = (s) => String(s || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');\nconst NEW_STYLE = /新款|新版|改款|new\\s*style/i;\nconst OLD_STYLE = /老款|旧款|old\\s*style/i;\n// words in a part's name -> words that name the same version in the garage data\nconst VERSION_WORDS = [\n  { re: /低配|入门|标准版|标配/, keys: ['低配', '入门', '标准', 'low', 'base', 'standard'] },\n  { re: /中配|舒适/, keys: ['中配', '舒适', 'mid', 'comfort'] },\n  { re: /高配|豪华/, keys: ['高配', '豪华', 'high', 'luxury'] },\n  { re: /顶配|旗舰|尊贵|尊享/, keys: ['顶配', '旗舰', '尊贵', '尊享', 'top', 'flagship', 'premium'] },\n];\n\nasync function loadModel(db, brand, model) {\n  const { rows: [m] } = await db.query(\n    `SELECT m.id FROM vehicle_models m JOIN vehicle_brands b ON b.id = m.brand_id WHERE b.name = $1 AND m.name = $2 LIMIT 1`, [brand, model]);\n  if (!m) return null;\n  const { rows: gens } = await db.query('SELECT id, name, year_start, year_end, photo_url FROM vehicle_generations WHERE model_id = $1 ORDER BY year_start, id', [m.id]);\n  const { rows: versions } = gens.length\n    ? await db.query('SELECT id, generation_id, name, name_zh FROM vehicle_versions WHERE generation_id = ANY($1) ORDER BY sort_order, id', [gens.map((g) => g.id)])\n    : { rows: [] };\n  return { id: m.id, gens, versions };\n}\n\nconst yearsOf = (g) => {\n  const out = []; const last = Math.min(g.year_end ?? new Date().getFullYear(), new Date().getFullYear() + 1);\n  for (let y = g.year_start; y <= last; y += 1) out.push(y);\n  return out;\n};\nconst genLabel = (g) => `${g.year_start}–${g.year_end ?? ''}`.replace(/–$/, '–');\n\n/** the versions named by the part's name, per generation: { genId: [versionIds] } (only generations that have such a version) */\nfunction versionsFromName(name, model, genIds) {\n  const w = VERSION_WORDS.find((v) => v.re.test(name));\n  if (!w) return null;\n  const out = {};\n  for (const v of model.versions) {\n    if (!genIds.includes(v.generation_id)) continue;\n    const text = `${v.name || ''} ${v.name_zh || ''}`.toLowerCase();\n    if (w.keys.some((k) => text.includes(k.toLowerCase()))) (out[v.generation_id] = out[v.generation_id] || []).push(v.id);\n  }\n  return Object.keys(out).length ? { versions: out, word: (name.match(w.re) || [])[0] } : null;\n}\n\nasync function fitHints(db, products) {\n  const groups = new Map();      // \"brand|model\" -> group\n  const models = new Map();\n  for (const p of products) {\n    const c = p.car;\n    if (!c || !c.ok || !c.allYears || String(c.model || '').includes(';')) continue;      // years given, or several models in one row: as before\n    const key = `${c.brand}|${c.model}`;\n    if (!models.has(key)) models.set(key, await loadModel(db, c.brand, c.model).catch(() => null));\n    const model = models.get(key);\n    if (!model || !model.gens.length) continue;\n    if (!groups.has(key)) {\n      groups.set(key, { key, label: c.label, count: 0, generations: model.gens.map((g) => ({ id: g.id, name: g.name || null, years: genLabel(g), photoUrl: g.photo_url || null })) });\n    }\n    groups.get(key).count += 1;\n    p.fit = { group: key, source: 'none' };\n  }\n  // 1. the OE numbers already in Leap with a known fit, for the same model\n  const want = [...new Set(products.filter((p) => p.fit && p.oe).map((p) => oeNorm(p.oe)).filter((k) => k.length >= 4))];\n  const byOe = new Map();\n  if (want.length) {\n    const { rows } = await db.query(\n      `SELECT regexp_replace(upper(p.oem_number), '[^A-Z0-9]', '', 'g') AS oe, pfe.id AS entry_id, pfe.generation_id, pfe.year, g.model_id\n       FROM products p JOIN product_fitment_entries pfe ON pfe.product_id = p.id JOIN vehicle_generations g ON g.id = pfe.generation_id\n       WHERE p.deleted_at IS NULL AND COALESCE(p.fit_unconfirmed, false) = false\n         AND regexp_replace(upper(p.oem_number), '[^A-Z0-9]', '', 'g') = ANY($1)`, [want]).catch(() => ({ rows: [] }));\n    const entryIds = rows.map((r) => r.entry_id);\n    const { rows: vrows } = entryIds.length\n      ? await db.query('SELECT entry_id, version_id FROM product_fitment_entry_versions WHERE entry_id = ANY($1)', [entryIds]).catch(() => ({ rows: [] }))\n      : { rows: [] };\n    const vByEntry = new Map(); for (const v of vrows) { if (!vByEntry.has(v.entry_id)) vByEntry.set(v.entry_id, []); vByEntry.get(v.entry_id).push(v.version_id); }\n    for (const r of rows) {\n      if (!byOe.has(r.oe)) byOe.set(r.oe, []);\n      byOe.get(r.oe).push({ modelId: r.model_id, generationId: String(r.generation_id), year: r.year, versions: vByEntry.get(r.entry_id) || [] });\n    }\n  }\n  for (const p of products) {\n    if (!p.fit) continue;\n    const model = models.get(p.fit.group);\n    const genIds = model.gens.map((g) => String(g.id));\n    const known = (byOe.get(oeNorm(p.oe)) || []).filter((e) => String(e.modelId) === String(model.id) && genIds.includes(e.generationId));\n    if (known.length) {\n      const years = {}; const versions = {};\n      for (const e of known) {\n        (years[e.generationId] = years[e.generationId] || new Set()).add(e.year);\n        if (e.versions.length) versions[e.generationId] = [...new Set([...(versions[e.generationId] || []), ...e.versions.map(String)])];\n      }\n      p.fit = { group: p.fit.group, source: 'oe', generationIds: Object.keys(years), years: Object.fromEntries(Object.entries(years).map(([g, s]) => [g, [...s].sort((a, b) => a - b)])),\n        versions: Object.keys(versions).length ? versions : null };\n      continue;\n    }\n    // 2. the name\n    const name = `${p.nameZh || ''} ${p.nameEn || ''}`;\n    const clues = [];\n    let gens = null;\n    if (model.gens.length >= 2 && NEW_STYLE.test(name)) { gens = [String(model.gens[model.gens.length - 1].id)]; clues.push((name.match(NEW_STYLE) || [])[0]); }\n    else if (model.gens.length >= 2 && OLD_STYLE.test(name)) { gens = [String(model.gens[0].id)]; clues.push((name.match(OLD_STYLE) || [])[0]); }\n    const v = versionsFromName(name, { ...model, versions: model.versions.map((x) => ({ ...x, generation_id: String(x.generation_id), id: String(x.id) })) }, gens || genIds);\n    if (v) clues.push(v.word);\n    if (clues.length) p.fit = { group: p.fit.group, source: 'name', generationIds: gens, versions: v ? v.versions : null, clues };\n  }\n  return [...groups.values()];\n}\n\nmodule.exports = { fitHints, oeNorm, versionsFromName, yearsOf };\n"
},
{
"path": "services/api/src/modules/smartImport/service.js",
"edits": [
{
"old": "  });\n  const summary = files.find((f) => f.file === name) || { file: name, products: 0, photos: 0, prices: 0 };",
"new": "  });\n  const carGroups = await fitHints(db, products).catch((err) => { console.error(`[smart-import] fit hints: ${err.message}`); return []; });      // patch-exact-fit\n  const summary = files.find((f) => f.file === name) || { file: name, products: 0, photos: 0, prices: 0 };"
},
{
"old": "    products,\n    problems,\n  };\n}\n\nmodule.exports = { readSupplierFile, readInWorker, keepPhoto };",
"new": "    products,\n    carGroups,      // patch-exact-fit: the cars with no years in the file, with their generations, for the review screen\n    problems,\n  };\n}\n\nconst { fitHints } = require('./fitHints');      // patch-exact-fit\n\nmodule.exports = { readSupplierFile, readInWorker, keepPhoto };"
}
]
},
{
"path": "services/api/src/modules/orderVehicles/fitmentVersions.js",
"edits": [
{
"old": "  const kept = await readRestrictionsByKey(client, productId);\n  await client.query('DELETE FROM product_fitment_entries WHERE product_id = $1', [productId]);\n  for (const f of fitment) {\n    const choice = f.versionIds !== undefined ? await resolveVersionChoice(client, f.generationId, f.versionIds) : { ids: kept.get(entryKey(f)) || [] };\n    if (choice.error) return { error: choice.error };\n    await insertFitmentEntry(client, productId, f, choice.ids);\n  }\n  return {};",
"new": "  const kept = await readRestrictionsByKey(client, productId);\n  const { rows: before } = await client.query('SELECT generation_id, year FROM product_fitment_entries WHERE product_id = $1', [productId]);      // patch-exact-fit\n  await client.query('DELETE FROM product_fitment_entries WHERE product_id = $1', [productId]);\n  for (const f of fitment) {\n    const choice = f.versionIds !== undefined ? await resolveVersionChoice(client, f.generationId, f.versionIds) : { ids: kept.get(entryKey(f)) || [] };\n    if (choice.error) return { error: choice.error };\n    await insertFitmentEntry(client, productId, f, choice.ids);\n  }\n  // patch-exact-fit: a changed car list (cars added or removed, or versions chosen) is the editor's own choice: the part's fit is no longer \"years not given\"\n  const keyOf = (g, y) => `${g}|${y}`;\n  const was = new Set(before.map((r) => keyOf(r.generation_id, r.year)));\n  const now = new Set(fitment.map((f) => keyOf(f.generationId, f.year)));\n  const changed = was.size !== now.size || [...now].some((k) => !was.has(k)) || fitment.some((f) => Array.isArray(f.versionIds) && f.versionIds.length);\n  if (changed) await client.query('UPDATE products SET fit_unconfirmed = false WHERE id = $1 AND fit_unconfirmed', [productId]);\n  return {};"
}
]
},
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "\n// POST /me/products/bulk-import/match { names: [itemName, ...] } -- before importing, each row's Category and Part class found from its",
"new": "\n/**\n * patch-exact-fit: the cars of a file row with no years, narrowed to what the supplier confirmed on the review screen:\n *   fit = { generationIds: [...], years?: { genId: [years] }, versions?: { genId: [versionIds] } }\n * Only generations of the row's own model(s) and versions of those generations count. Returns [{ generationId, year, versionIds }] or null (nothing usable confirmed).\n */\nasync function exactFitEntries(client, rowCar, fit) {\n  if (!fit || !Array.isArray(fit.generationIds) || !fit.generationIds.length) return null;\n  const rowGens = [...new Set(rowCar.entries.map((e) => String(e.generationId)))];\n  if (!rowGens.length) return null;\n  const { rows: gens } = await client.query(\n    `SELECT id, year_start, year_end FROM vehicle_generations\n     WHERE model_id IN (SELECT model_id FROM vehicle_generations WHERE id = ANY($1)) AND id = ANY($2)`,\n    [rowGens, fit.generationIds.map(String).slice(0, 50)]);\n  if (!gens.length) return null;\n  const wantVersions = fit.versions && typeof fit.versions === 'object' ? fit.versions : {};\n  const ids = [...new Set(Object.values(wantVersions).flat().map(String))].slice(0, 200);\n  const { rows: vers } = ids.length ? await client.query('SELECT id, generation_id FROM vehicle_versions WHERE id = ANY($1)', [ids]) : { rows: [] };\n  const lastYear = new Date().getFullYear() + 1;\n  const out = [];\n  for (const g of gens) {\n    const own = [];\n    for (let y = g.year_start; y <= Math.min(g.year_end ?? new Date().getFullYear(), lastYear); y += 1) own.push(y);\n    const given = fit.years && Array.isArray(fit.years[g.id]) ? fit.years[g.id].map(Number).filter((y) => own.includes(y)) : [];\n    const years = given.length ? given : own;\n    const v = (wantVersions[g.id] || []).map(String).filter((x) => vers.some((r) => String(r.id) === x && String(r.generation_id) === String(g.id)));\n    for (const y of years) out.push({ generationId: g.id, year: y, versionIds: v.length ? v : null });\n  }\n  return out.length ? out : null;\n}\n\n// POST /me/products/bulk-import/match { names: [itemName, ...] } -- before importing, each row's Category and Part class found from its"
},
{
"old": "      );\n      if (rowCar) {      // patch-supplier-bulk-cars: every year of every model in the row (all versions)\n        for (const e of rowCar.entries) await insertFitmentEntry(client, id, { generationId: e.generationId, year: e.year }, null);\n      } else {",
"new": "      );\n      const exactFit = fromFile && rowCar && rowCar.allYears ? await exactFitEntries(client, rowCar, item.fit) : null;      // patch-exact-fit\n      if (exactFit) {      // patch-exact-fit: the generation(s) / versions the supplier confirmed for a car the file gave no years for\n        for (const e of exactFit) await insertFitmentEntry(client, id, { generationId: e.generationId, year: e.year }, e.versionIds);\n      } else if (rowCar) {      // patch-supplier-bulk-cars: every year of every model in the row (all versions)\n        for (const e of rowCar.entries) await insertFitmentEntry(client, id, { generationId: e.generationId, year: e.year }, null);\n        // patch-exact-fit: a car from a file with no years and no generation picked: \"all years: not given\" (no green \"Confirmed fit\" for the buyer)\n        if (fromFile && rowCar.allYears) await client.query('UPDATE products SET fit_unconfirmed = true WHERE id = $1', [id]);\n      } else {"
}
]
},
{
"path": "services/api/db/migrations/213_fit_unconfirmed.sql",
"create": "-- patch-exact-fit: a part added from a supplier's file with a car but no years fits \"all years\" of that car only because nothing better was known.\n-- Such a part is marked here: the buyer sees \"years not given by the seller\" instead of the green \"Confirmed fit\". Cleared when the supplier or an admin\n-- picks the generation, or edits the part's car list.\nALTER TABLE products ADD COLUMN IF NOT EXISTS fit_unconfirmed boolean NOT NULL DEFAULT false;\n"
},
{
"path": "apps/web-storefront/components/CartFit.tsx",
"edits": [
{
"old": "\ntype Fit = Partial<Pick<ProductDetail, \"fitCars\" | \"fitCarCount\" | \"fitKeys\" | \"fitsVehicleIds\" | \"fitVersions\" | \"fitVersionNames\" | \"category\" | \"part\">>;\n\n// What a basket line fits is read once per part and remembered, so the basket does not ask again for every redraw. A part that cannot be read shows nothing.\nconst remembered = new Map<string, Promise<Fit | null>>();\nfunction loadFit(productId: string): Promise<Fit | null> {\n  if (!remembered.has(productId)) {\n    remembered.set(productId, fetchProductById(productId).then((p) => (p ? { fitCars: p.fitCars, fitCarCount: p.fitCarCount, fitKeys: p.fitKeys, fitsVehicleIds: p.fitsVehicleIds, fitVersions: p.fitVersions, fitVersionNames: p.fitVersionNames, category: p.category, part: p.part } : null)).catch(() => null));\n  }",
"new": "\ntype Fit = Partial<Pick<ProductDetail, \"fitCars\" | \"fitCarCount\" | \"fitKeys\" | \"fitsVehicleIds\" | \"fitVersions\" | \"fitVersionNames\" | \"fitUnconfirmed\" | \"category\" | \"part\">>;\n\n// What a basket line fits is read once per part and remembered, so the basket does not ask again for every redraw. A part that cannot be read shows nothing.\nconst remembered = new Map<string, Promise<Fit | null>>();\nfunction loadFit(productId: string): Promise<Fit | null> {\n  if (!remembered.has(productId)) {\n    remembered.set(productId, fetchProductById(productId).then((p) => (p ? { fitCars: p.fitCars, fitCarCount: p.fitCarCount, fitKeys: p.fitKeys, fitsVehicleIds: p.fitsVehicleIds, fitVersions: p.fitVersions, fitVersionNames: p.fitVersionNames, fitUnconfirmed: p.fitUnconfirmed, category: p.category, part: p.part } : null)).catch(() => null));\n  }"
},
{
"old": "  | { kind: \"need_version\"; car: string; versions: string }\n  | null;",
"new": "  | { kind: \"need_version\"; car: string; versions: string }\n  | { kind: \"unconfirmed\"; car: string }\n  | null;"
},
{
"old": "  if (verdict.kind === \"need_version\") return { kind: \"need_version\", car, versions: verdict.versions.join(\", \") };\n  if (verdict.kind === \"wrong_version\") return { kind: \"not_fit\", forText: verdict.versions.join(\", \"), car, findHref };",
"new": "  if (verdict.kind === \"need_version\") return { kind: \"need_version\", car, versions: verdict.versions.join(\", \") };\n  if (verdict.kind === \"unconfirmed\") return { kind: \"unconfirmed\", car };      // patch-exact-fit: no ribbon, ask to check the OE number\n  if (verdict.kind === \"wrong_version\") return { kind: \"not_fit\", forText: verdict.versions.join(\", \"), car, findHref };"
},
{
"old": "  const t = useT();\n  if (!fit || fit.kind === \"need_version\") return null;\n  const ok = fit.kind === \"fit\";",
"new": "  const t = useT();\n  if (!fit || fit.kind === \"need_version\" || fit.kind === \"unconfirmed\") return null;\n  const ok = fit.kind === \"fit\";"
},
{
"old": "  }\n  return (",
"new": "  }\n  if (fit.kind === \"unconfirmed\") {      // patch-exact-fit\n    return <p role=\"status\" data-testid=\"cart-fit-unconfirmed\" className=\"mt-2 text-sm text-[#7a4e00]\"><bdi>{t(\"fit_unconfirmed_cart\", { car: fit.car })}</bdi></p>;\n  }\n  return ("
}
]
},
{
"path": "apps/web-storefront/components/UnconfirmedFitNote.tsx",
"create": "// patch-exact-fit: the seller's file gave no years for the car, so the part is listed for every year of it without being sure.\n// Shown on the product page instead of any \"fits\" promise: \"Made for BAIC EU5 · years not given by the seller. Please check that the OE number … matches your car.\"\nimport { t, type Lang } from \"@/lib/i18n\";\n\nexport default function UnconfirmedFitNote({ car, oe, lang }: { car: string; oe?: string | null; lang: Lang }) {\n  if (!car.trim()) return null;\n  return (\n    <div role=\"note\" data-testid=\"fit-unconfirmed\" className=\"mt-3 shrink-0 rounded-xl border border-[#f0d9a0] bg-[#fff8e5] px-4 py-3 text-sm leading-relaxed text-[#7a4e00]\">\n      <p><strong><bdi>{t(lang, \"fit_unconfirmed_title\", { car })}</bdi></strong></p>\n      <p>{oe ? t(lang, \"fit_unconfirmed_check_oe\", { oe }) : t(lang, \"fit_unconfirmed_check\")}</p>\n    </div>\n  );\n}\n"
},
{
"path": "apps/web-storefront/app/products/[id]/page.tsx",
"edits": [
{
"old": "import DescriptionMore from \"@/components/DescriptionMore\";\nimport {",
"new": "import DescriptionMore from \"@/components/DescriptionMore\";\nimport UnconfirmedFitNote from \"@/components/UnconfirmedFitNote\";      // patch-exact-fit\nimport {"
},
{
"old": "          </div>\n          {/* Like the mobile app: the stock box with the delivery date, who ships it, then the price (with the old price and the discount when there is one). The description is under the name here AND in the specifications card (with the part number). */}",
"new": "          </div>\n          {product.fitUnconfirmed && (\n            <UnconfirmedFitNote lang={lang} oe={product.oemNumber} car={(product.fitGroups ?? []).map((g) => [pickName(lang, g.brand ?? \"\", g.brandAr), pickName(lang, g.model ?? \"\", g.modelAr)].filter(Boolean).join(\" \")).filter(Boolean).slice(0, 3).join(\", \") || [product.brand, product.model].filter(Boolean).join(\" \")} />\n          )}\n          {/* Like the mobile app: the stock box with the delivery date, who ships it, then the price (with the old price and the discount when there is one). The description is under the name here AND in the specifications card (with the part number). */}"
}
]
},
{
"path": "apps/web-storefront/lib/fitVerdict.ts",
"edits": [
{
"old": " *   not_listed       the car (model and year) is not on the part's list at all\n */\nexport type FitVerdict =\n  | { kind: \"fits\" }\n  | { kind: \"fits_versions\"; versions: string[] }\n  | { kind: \"wrong_version\"; versions: string[] }\n  | { kind: \"need_version\"; versions: string[] }\n  | { kind: \"not_listed\" };\n\nexport interface FitData {\n  fitKeys?: string[];\n  fitsVehicleIds?: string[];\n  fitVersions?: Record<string, string[]>;\n  fitVersionNames?: Record<string, { name: string; nameAr?: string | null; nameZh?: string | null }>;\n}\n\nexport function fitVerdict(vehicle: { generationId: string; year: number; versionId?: string | null }, fit: FitData, lang: Lang): FitVerdict {\n  const key = `${vehicle.generationId}|${vehicle.year}`;\n  const listed = (fit.fitKeys ?? []).includes(key) || (fit.fitsVehicleIds ?? []).includes(vehicle.generationId);\n  if (!listed) return { kind: \"not_listed\" };\n  const rule = fit.fitVersions?.[key];",
"new": " *   not_listed       the car (model and year) is not on the part's list at all\n *   unconfirmed      on the list, but the seller gave no years for the car (patch-exact-fit): it may or may not fit; the buyer is asked to check the OE number\n */\nexport type FitVerdict =\n  | { kind: \"fits\" }\n  | { kind: \"fits_versions\"; versions: string[] }\n  | { kind: \"wrong_version\"; versions: string[] }\n  | { kind: \"need_version\"; versions: string[] }\n  | { kind: \"not_listed\" }\n  | { kind: \"unconfirmed\" };\n\nexport interface FitData {\n  fitKeys?: string[];\n  fitsVehicleIds?: string[];\n  fitVersions?: Record<string, string[]>;\n  fitVersionNames?: Record<string, { name: string; nameAr?: string | null; nameZh?: string | null }>;\n  fitUnconfirmed?: boolean;\n}\n\nexport function fitVerdict(vehicle: { generationId: string; year: number; versionId?: string | null }, fit: FitData, lang: Lang): FitVerdict {\n  const key = `${vehicle.generationId}|${vehicle.year}`;\n  const listed = (fit.fitKeys ?? []).includes(key) || (fit.fitsVehicleIds ?? []).includes(vehicle.generationId);\n  if (!listed) return { kind: \"not_listed\" };\n  if (fit.fitUnconfirmed) return { kind: \"unconfirmed\" };      // patch-exact-fit\n  const rule = fit.fitVersions?.[key];"
}
]
},
{
"path": "apps/web-storefront/lib/api.ts",
"edits": [
{
"old": "  fitVersionNames?: Record<string, { name: string; nameAr?: string | null; nameZh?: string | null }>;\n  /** EVERY model the part fits with its year ranges, in the order they were added; [] = fits every vehicle; absent = an older server (or the fitment could not be read). */",
"new": "  fitVersionNames?: Record<string, { name: string; nameAr?: string | null; nameZh?: string | null }>;\n  /** patch-exact-fit: the seller's file gave no years for the car: the part is listed for every year of it, but that is not confirmed (no green \"Confirmed fit\"). */\n  fitUnconfirmed?: boolean;\n  /** EVERY model the part fits with its year ranges, in the order they were added; [] = fits every vehicle; absent = an older server (or the fitment could not be read). */"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  cart_fit_find: \"Find it for my car\",\n  undo: \"Undo\",",
"new": "  cart_fit_find: \"Find it for my car\",\n  fit_unconfirmed_cart: \"Years not given by the seller — check the OE number fits your {car}\",      // patch-exact-fit\n  fit_unconfirmed_title: \"Made for {car} · years not given by the seller\",\n  fit_unconfirmed_check_oe: \"Please check that the OE number {oe} matches your car.\",\n  fit_unconfirmed_check: \"Please check that the OE number matches your car.\",\n  undo: \"Undo\","
},
{
"old": "  cart_fit_find: \"ابحث عنها لسيارتي\",\n  undo: \"تراجع\",",
"new": "  cart_fit_find: \"ابحث عنها لسيارتي\",\n  fit_unconfirmed_cart: \"لم يحدد البائع سنوات الصنع — تأكد أن رقم OE يناسب سيارتك {car}\",      // patch-exact-fit\n  fit_unconfirmed_title: \"مخصصة لـ {car} · لم يحدد البائع سنوات الصنع\",\n  fit_unconfirmed_check_oe: \"يرجى التأكد من أن رقم OE ‏{oe} يطابق سيارتك.\",\n  fit_unconfirmed_check: \"يرجى التأكد من أن رقم OE يطابق سيارتك.\",\n  undo: \"تراجع\","
}
]
},
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "            {sectionTitle(`Vehicle fitment (${fitment.length})`)}\n            <FitmentSummary fitment={fitment} />",
"new": "            {sectionTitle(`Vehicle fitment (${fitment.length})`)}\n            {product.fitUnconfirmed && (      // patch-exact-fit: the supplier's file gave no years for this car\n              <div data-testid=\"fit-unconfirmed\" style={{ ...body, fontSize: 12.5, color: \"#7a4e00\", background: \"#fff8e5\", border: \"1px solid #f0d9a0\", borderRadius: 10, padding: \"10px 12px\", marginBottom: 12, display: \"flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\" }}>\n                <span style={{ flex: \"1 1 260px\" }}><b>All years: not given by the supplier.</b> Buyers see \"years not given — check the OE number\" instead of \"Confirmed fit\". Remove the years that don't fit and save, or confirm the list as it is.</span>\n                <button type=\"button\" onClick={async () => {\n                  try { await updateAdminProduct(getStoredToken(), productId, { fitConfirmed: true }); setProduct((p) => ({ ...p, fitUnconfirmed: false })); }\n                  catch (e) { setError(e.message); }\n                }} style={{ ...body, fontSize: 12.5, fontWeight: 800, border: \"1px solid #7a4e00\", background: \"#fff\", color: \"#7a4e00\", borderRadius: 8, padding: \"6px 12px\", cursor: \"pointer\" }}>✓ Years are right</button>\n              </div>\n            )}\n            <FitmentSummary fitment={fitment} />"
}
]
},
{
"path": "apps/supplier-portal/src/SmartImport.jsx",
"edits": [
{
"old": "    noFiles: \"还没有文件。\", page: (a, b) => `第 ${a} / ${b} 页`, none: \"没有符合的商品。\", dupOf: \"与上面的商品相同\",\n  },",
"new": "    noFiles: \"还没有文件。\", page: (a, b) => `第 ${a} / ${b} 页`, none: \"没有符合的商品。\", dupOf: \"与上面的商品相同\",\n    // patch-exact-fit\n    whichYears: \"适用哪一代？（文件中没有年款）\", whichSub: \"为每个车型选择配件适用的一代或几代。不选择的话，买家会看到「卖家未提供年款，请核对 OE 编号」，而不是「确认适配」。\",\n    parts: (n) => `${n} 个商品`, notSure: \"不确定（全部年份）\", fromOe: \"按 OE 编号（Leap 已有）\", fromName: \"按名称\", confirm: \"确认\", confirmed: \"已确认\",\n    confirmAll: (n) => `确认全部 ${n} 个名称提示`, chosenAbove: \"按上面的选择\", notGiven: \"全部年份 · 未提供\", versionsOf: \"版本\",\n  },"
},
{
"old": "    noFiles: \"No file yet.\", page: (a, b) => `Page ${a} of ${b}`, none: \"No product matches.\", dupOf: \"Same as a product above\",\n  },",
"new": "    noFiles: \"No file yet.\", page: (a, b) => `Page ${a} of ${b}`, none: \"No product matches.\", dupOf: \"Same as a product above\",\n    // patch-exact-fit\n    whichYears: \"Which generation? (the file gives no years)\", whichSub: \"Pick the generation(s) the parts of each car are for. Without it, buyers see \\\"years not given by the seller — check the OE number\\\" instead of \\\"Confirmed fit\\\".\",\n    parts: (n) => `${n} products`, notSure: \"Not sure (all years)\", fromOe: \"From the OE number (already in Leap)\", fromName: \"From the name\", confirm: \"Confirm\", confirmed: \"Confirmed\",\n    confirmAll: (n) => `Confirm all ${n} name clues`, chosenAbove: \"as chosen above\", notGiven: \"all years · not given\", versionsOf: \"versions\",\n  },"
},
{
"old": "  const [error, setError] = useState(null);\n  const inputRef = useRef(null);",
"new": "  const [error, setError] = useState(null);\n  // patch-exact-fit: the cars the files give no years for (key \"brand|model\" -> { key, label, count, generations }) and the generation(s) picked for each\n  const [groups, setGroups] = useState({});\n  const [picked, setPicked] = useState({});      // key -> [generation ids] (none = not sure)\n  const inputRef = useRef(null);"
},
{
"old": "        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'done', summary: r.file, problems: r.problems } : x)));\n        setRows((prev) => {",
"new": "        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'done', summary: r.file, problems: r.problems } : x)));\n        setGroups((prev) => {      // patch-exact-fit: the same car in several files is one group\n          const next = { ...prev };\n          for (const g of r.carGroups || []) {\n            const old = next[g.key];\n            next[g.key] = old ? { ...old, generations: [...old.generations, ...g.generations.filter((x) => !old.generations.some((o) => o.id === x.id))] } : g;\n          }\n          return next;\n        });\n        setRows((prev) => {"
},
{
"old": "\n  const save = async () => {",
"new": "\n  // patch-exact-fit: what a row's car is narrowed to: the OE number already in Leap, a name clue the supplier confirmed, or the generation(s) picked for the car above\n  const fitOf = (p) => {\n    const f = p.fit;\n    if (!f) return null;\n    if (f.source === 'oe') return { generationIds: f.generationIds, years: f.years || undefined, versions: f.versions || undefined, how: 'oe' };\n    if (f.source === 'name' && p.fitOk) {\n      const gens = f.generationIds || (f.versions ? Object.keys(f.versions) : null) || picked[f.group] || null;\n      if (gens && gens.length) return { generationIds: gens, versions: f.versions || undefined, how: 'name' };\n    }\n    const g = picked[f.group];\n    return g && g.length ? { generationIds: g, how: 'picked' } : null;\n  };\n  const yearsOfGens = (key, ids) => ((groups[key] && groups[key].generations) || []).filter((g) => (ids || []).map(String).includes(String(g.id))).map((g) => g.years).join(', ');\n  const nameClues = rows.filter((p) => p.fit && p.fit.source === 'name' && !p.fitOk);\n  const groupList = Object.values(groups);\n\n  const save = async () => {"
},
{
"old": "        price: Number(p.price) > 0 ? Number(p.price) : undefined, stockQuantity: Number.isInteger(Number(p.stock)) && Number(p.stock) >= 1 ? Math.min(100, Number(p.stock)) : undefined,\n        car: { brand: p.car.brand, model: p.car.model, years: p.car.years || '' }, category: p.category || undefined, part: p.part || undefined, position: p.position || undefined, images: p.photos || [],\n      };",
"new": "        price: Number(p.price) > 0 ? Number(p.price) : undefined, stockQuantity: Number.isInteger(Number(p.stock)) && Number(p.stock) >= 1 ? Math.min(100, Number(p.stock)) : undefined,\n        car: { brand: p.car.brand, model: p.car.model, years: p.car.years || '' }, fit: (() => { const f = fitOf(p); return f ? { generationIds: f.generationIds, years: f.years, versions: f.versions } : undefined; })(), category: p.category || undefined, part: p.part || undefined, position: p.position || undefined, images: p.photos || [],\n      };"
},
{
"old": "      }\n      setResult(out); setRows([]); setFiles([]); setTicked(new Set());\n      if (onSaved) onSaved();",
"new": "      }\n      setResult(out); setRows([]); setFiles([]); setTicked(new Set()); setGroups({}); setPicked({});\n      if (onSaved) onSaved();"
},
{
"old": "\n      {rows.length > 0 && <Card title={`${t.review} · ${rows.length}`} action={<button type=\"button\" data-testid=\"smart-save\" style={btn(true)} disabled={!saveable.length || Boolean(saving) || reading} onClick={save}>{saving ? `${t.saving} ${saving.done}/${saving.total}` : t.save}</button>}>",
"new": "\n      {rows.length > 0 && groupList.length > 0 && <Card title={t.whichYears}>      {/* patch-exact-fit */}\n        <div style={{ padding: '12px 18px 16px', display: 'grid', gap: 14 }} data-testid=\"smart-groups\">\n          <div style={{ fontSize: 12.5, color: C.muted }}>{t.whichSub}</div>\n          {groupList.map((g) => {\n            const sel = picked[g.key] || [];\n            const toggle = (id) => setPicked((prev) => { const cur = prev[g.key] || []; return { ...prev, [g.key]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }; });\n            return (\n              <div key={g.key} data-testid=\"smart-group\" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 12px' }}>\n                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}><b style={{ fontSize: 14 }}>{g.label}</b><span style={pill('#EEF0F3', C.muted)}>{t.parts(g.count)}</span></div>\n                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>\n                  {g.generations.map((gen) => {\n                    const on = sel.includes(gen.id);\n                    return (\n                      <button key={gen.id} type=\"button\" data-testid=\"smart-gen\" aria-pressed={on} onClick={() => toggle(gen.id)}\n                        style={{ ...font, width: 132, padding: 6, borderRadius: 10, cursor: 'pointer', textAlign: 'center', border: `2px solid ${on ? C.navy : C.line}`, background: on ? '#EEF4F8' : '#fff' }}>\n                        <div style={{ height: 62, borderRadius: 7, background: '#F3F5F7', display: 'grid', placeItems: 'center', overflow: 'hidden', marginBottom: 4 }}>\n                          {gen.photoUrl ? <img src={imgUrl(gen.photoUrl)} alt=\"\" loading=\"lazy\" style={{ maxWidth: '100%', maxHeight: 62, objectFit: 'contain' }} /> : <span style={{ fontSize: 22, color: '#B9C6D3' }}>🚗</span>}\n                        </div>\n                        <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{on ? '✓ ' : ''}{gen.years}</div>\n                        {gen.name && <div style={{ fontSize: 11, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gen.name}</div>}\n                      </button>\n                    );\n                  })}\n                  <button type=\"button\" data-testid=\"smart-gen-none\" aria-pressed={!sel.length} onClick={() => setPicked((prev) => ({ ...prev, [g.key]: [] }))}\n                    style={{ ...font, width: 132, minHeight: 96, padding: 6, borderRadius: 10, cursor: 'pointer', border: `2px dashed ${!sel.length ? C.amber : C.line}`, background: !sel.length ? C.amberBg : '#fff', color: !sel.length ? C.amber : C.muted, fontSize: 12.5, fontWeight: 700 }}>{t.notSure}</button>\n                </div>\n              </div>\n            );\n          })}\n          {nameClues.length > 0 && <div><button type=\"button\" data-testid=\"smart-confirm-all\" style={{ ...btn(false), minHeight: 34 }}\n            onClick={() => setRows((prev) => prev.map((p) => (p.fit && p.fit.source === 'name' ? { ...p, fitOk: true } : p)))}>✓ {t.confirmAll(nameClues.length)}</button></div>}\n        </div>\n      </Card>}\n\n      {rows.length > 0 && <Card title={`${t.review} · ${rows.length}`} action={<button type=\"button\" data-testid=\"smart-save\" style={btn(true)} disabled={!saveable.length || Boolean(saving) || reading} onClick={save}>{saving ? `${t.saving} ${saving.done}/${saving.total}` : t.save}</button>}>"
},
{
"old": "                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}>{p.car.ok\n                  ? <span><span style={{ color: C.gauge, fontWeight: 800 }}>✓</span> {p.car.label}{p.car.allYears && <span style={{ color: C.muted }}> · {t.allYears}</span>}</span>\n                  : <span style={pill(C.redBg, C.red)}>⚠ {(p.car.text || '—').replace(/\\s+/g, ' ')}</span>}</td>",
"new": "                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}>{p.car.ok\n                  ? <span><span style={{ color: C.gauge, fontWeight: 800 }}>✓</span> {p.car.label}{p.car.allYears && !p.fit && <span style={{ color: C.muted }}> · {t.allYears}</span>}\n                    {p.fit && (() => {      /* patch-exact-fit: where the years come from */\n                      const f = fitOf(p);\n                      if (p.fit.source === 'name' && !p.fitOk) {\n                        const yrs = p.fit.generationIds ? yearsOfGens(p.fit.group, p.fit.generationIds) : '';\n                        return <div data-testid=\"smart-fit-clue\" style={{ fontSize: 11.5, marginTop: 3, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>\n                          <span style={pill('#E8F0FB', '#1D4E89')}>{t.fromName}: {(p.fit.clues || []).join(' · ')}{yrs ? ` → ${yrs}` : ''}{p.fit.versions ? ` (${t.versionsOf})` : ''}</span>\n                          <button type=\"button\" data-testid=\"smart-fit-confirm\" onClick={() => setRow(i, { fitOk: true })} style={{ ...font, fontSize: 11.5, fontWeight: 800, border: `1px solid ${C.gauge}`, color: C.gauge, background: '#fff', borderRadius: 999, padding: '1px 8px', cursor: 'pointer' }}>✓ {t.confirm}</button>\n                        </div>;\n                      }\n                      if (!f) return <div data-testid=\"smart-fit-none\" style={{ marginTop: 3 }}><span style={pill(C.amberBg, C.amber)}>{t.notGiven}</span></div>;\n                      const label = f.how === 'oe' ? t.fromOe : f.how === 'name' ? `${t.fromName} · ${t.confirmed}` : t.chosenAbove;\n                      return <div data-testid={`smart-fit-${f.how}`} style={{ marginTop: 3 }}><span style={pill(C.gaugeBg, C.gauge)}>✓ {yearsOfGens(p.fit.group, f.generationIds)}{f.versions ? ` (${t.versionsOf})` : ''} · {label}</span></div>;\n                    })()}</span>\n                  : <span style={pill(C.redBg, C.red)}>⚠ {(p.car.text || '—').replace(/\\s+/g, ' ')}</span>}</td>"
}
]
},
{
"path": "apps/mobile/lib/models/product.dart",
"edits": [
{
"old": "  final List<String> fitsVehicleIds; // BUY-013: fitment-confirmed vehicles\n  // The cars of this part narrowed to some VERSIONS ({ \"generationId|year\": [version ids] }) and those versions' names: a car that is not in it fits every version (an older server sends none).",
"new": "  final List<String> fitsVehicleIds; // BUY-013: fitment-confirmed vehicles\n  final bool fitUnconfirmed; // patch-exact-fit: the seller's file gave no years for the car (no \"Confirmed fit\" badge)\n  // The cars of this part narrowed to some VERSIONS ({ \"generationId|year\": [version ids] }) and those versions' names: a car that is not in it fits every version (an older server sends none)."
},
{
"old": "    this.videoMuted = true,\n  });",
"new": "    this.videoMuted = true,\n    this.fitUnconfirmed = false,\n  });"
},
{
"old": "        fitsVehicleIds: (json['fitsVehicleIds'] as List?)?.cast<String>() ?? const [],\n        fitVersions: parseFitVersions(json['fitVersions']),",
"new": "        fitsVehicleIds: (json['fitsVehicleIds'] as List?)?.cast<String>() ?? const [],\n        fitUnconfirmed: json['fitUnconfirmed'] == true,\n        fitVersions: parseFitVersions(json['fitVersions']),"
}
]
},
{
"path": "apps/mobile/lib/widgets/product_card.dart",
"edits": [
{
"old": "                  ),\n                  if (widget.showConfirmedFitBadge)\n                    Positioned(",
"new": "                  ),\n                  if (widget.showConfirmedFitBadge && !widget.product.fitUnconfirmed) // patch-exact-fit: the seller gave no years: no \"Confirmed fit\"\n                    Positioned("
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
