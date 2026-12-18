#!/usr/bin/env node
/* patch-garage-optional-year: My Garage needs only the BRAND and MODEL. The year and version are optional extras for the exact fit check.
 *   Server (migration 215): a saved car can be a model only (no year, no version); adding the year later replaces it (and keeps it the default);
 *   the version is no longer required. Products send the models they fit (fitModelIds).
 *   Website: Add a car: Brand, Model, Year (optional), Version (optional). A car without its year: "No year saved", searches by its model,
 *   the cart says "Made for your car · add the year for an exact check" (no FIT / NOT FIT ribbon); quotations and part requests ask for the year.
 *   App: My Garage's picker starts the year list with "Save without the year"; the version list has "Skip"; the home My Car list, a category's
 *   car filter and "View compatible parts" use the model for such a car (no "Confirmed fit" badge without the year).
 *   node scripts/patch-garage-optional-year.js            dry run
 *   node scripts/patch-garage-optional-year.js --write    applies it
 */
const DONE = 'Then push, deploy, and build the app.';
const M = "patch-garage-optional-year";
const FILES = [
{
"path": "services/api/src/modules/garage/routes.js",
"edits": [
{
"old": "  return {\n    generationId: row.generation_id,\n    year: row.year,\n    brandId: row.brand_id, modelId: row.model_id,      // patch-search-no-year: search by the car's brand and model (every year)",
"new": "  return {\n    generationId: row.generation_id,      // patch-garage-optional-year: null for a car saved as just a brand and model\n    year: row.year,                       // null for such a car (the year is optional: it gives the exact fit check)\n    brandId: row.brand_id, modelId: row.model_id,      // patch-search-no-year: search by the car's brand and model (every year)"
},
{
"old": "  FROM user_saved_generations usg\n  JOIN vehicle_generations vg ON vg.id = usg.generation_id\n  JOIN vehicle_models vm ON vm.id = vg.model_id\n  JOIN vehicle_brands vb ON vb.id = vm.brand_id",
"new": "  FROM user_saved_generations usg\n  LEFT JOIN vehicle_generations vg ON vg.id = usg.generation_id      -- patch-garage-optional-year: none for a brand-and-model car\n  JOIN vehicle_models vm ON vm.id = COALESCE(vg.model_id, usg.model_id)\n  JOIN vehicle_brands vb ON vb.id = vm.brand_id"
},
{
"old": "    const versionId = (req.body || {}).versionId || null;\n    if (!generationId || !year) return res.status(400).json({ error: 'generationId and year are required' });",
"new": "    const versionId = (req.body || {}).versionId || null;\n    // patch-garage-optional-year: { modelId } alone saves the car as a brand and model (the year and version are optional)\n    if (!generationId && !year && (req.body || {}).modelId) return saveModelOnly(req, res, String(req.body.modelId));\n    if (!generationId || !year) return res.status(400).json({ error: 'generationId and year are required' });"
},
{
"old": "    if (versionId && !versionRows.some((v) => v.id === versionId)) return res.status(400).json({ error: 'That version does not belong to this year' });\n    if (!versionId && versionRows.length > 0) return res.status(400).json({ error: CHOOSE_VERSION_MESSAGE });\n    const client = await db.getPool().connect();\n    try {\n      await client.query('BEGIN');\n      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`garage:${req.user.sub}`]);\n      const { rows: saved } = await client.query('SELECT generation_id, year, version_id FROM user_saved_generations WHERE buyer_id = $1', [req.user.sub]);\n      const alreadySaved = saved.some((r) => r.generation_id === generationId && Number(r.year) === yearNum && (r.version_id || null) === versionId);\n      if (!alreadySaved && saved.length >= MAX_GARAGE_VEHICLES) {\n        await client.query('ROLLBACK');\n        return res.status(400).json({ error: GARAGE_FULL_MESSAGE });\n      }\n      // Real, reasonable default (new) -- a buyer's very FIRST saved vehicle automatically becomes their real default, since there's no meaningful choice to\n      // make with only one. Decided from the same rows counted above, so it genuinely reflects \"had zero before this.\"\n      const isFirstVehicle = saved.length === 0;\n      await client.query(\n        `INSERT INTO user_saved_generations (buyer_id, generation_id, year, version_id, is_default) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,\n        [req.user.sub, generationId, yearNum, versionId, isFirstVehicle]\n      );",
"new": "    if (versionId && !versionRows.some((v) => v.id === versionId)) return res.status(400).json({ error: 'That version does not belong to this year' });\n    // patch-garage-optional-year: the version is optional now (it only sharpens the fit check); CHOOSE_VERSION_MESSAGE stays for older apps' wording\n    const client = await db.getPool().connect();\n    try {\n      await client.query('BEGIN');\n      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`garage:${req.user.sub}`]);\n      const { rows: saved } = await client.query('SELECT generation_id, year, version_id, model_id, is_default FROM user_saved_generations WHERE buyer_id = $1', [req.user.sub]);\n      const alreadySaved = saved.some((r) => r.generation_id === generationId && Number(r.year) === yearNum && (r.version_id || null) === versionId);\n      // patch-garage-optional-year: adding the year to a car saved as just its brand and model replaces that car (it keeps being the default)\n      const modelOnly = saved.find((r) => r.generation_id === null && r.model_id === gen.model_id);\n      if (!alreadySaved && modelOnly) {\n        await client.query('DELETE FROM user_saved_generations WHERE buyer_id = $1 AND generation_id IS NULL AND model_id = $2', [req.user.sub, gen.model_id]);\n        saved.splice(saved.indexOf(modelOnly), 1);\n      }\n      if (!alreadySaved && saved.length >= MAX_GARAGE_VEHICLES) {\n        await client.query('ROLLBACK');\n        return res.status(400).json({ error: GARAGE_FULL_MESSAGE });\n      }\n      // Real, reasonable default (new) -- a buyer's very FIRST saved vehicle automatically becomes their real default, since there's no meaningful choice to\n      // make with only one. Decided from the same rows counted above, so it genuinely reflects \"had zero before this.\"\n      const isFirstVehicle = saved.length === 0 || Boolean(modelOnly && modelOnly.is_default && !alreadySaved);\n      await client.query(\n        `INSERT INTO user_saved_generations (buyer_id, generation_id, year, version_id, is_default, model_id) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,\n        [req.user.sub, generationId, yearNum, versionId, isFirstVehicle, gen.model_id]\n      );"
},
{
"old": "    res.status(201).json(toSavedGenerationDto(rows[0]));\n  } catch (err) {",
"new": "    res.status(201).json(toSavedGenerationDto(rows[0]));\n  } catch (err) {\n    next(err);\n  }\n});\n\n// patch-garage-optional-year: a car saved as just its brand and model. Saving a model the buyer already has (with or without a year) changes nothing.\nasync function saveModelOnly(req, res, modelId) {\n  const { rows: [model] } = await db.query('SELECT id FROM vehicle_models WHERE id = $1', [modelId]);\n  if (!model) return res.status(404).json({ error: 'Vehicle model not found in the reference catalog' });\n  const client = await db.getPool().connect();\n  try {\n    await client.query('BEGIN');\n    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`garage:${req.user.sub}`]);\n    const { rows: saved } = await client.query('SELECT generation_id, model_id FROM user_saved_generations WHERE buyer_id = $1', [req.user.sub]);\n    const already = saved.some((r) => r.model_id === modelId);\n    if (!already && saved.length >= MAX_GARAGE_VEHICLES) {\n      await client.query('ROLLBACK');\n      return res.status(400).json({ error: GARAGE_FULL_MESSAGE });\n    }\n    if (!already) {\n      await client.query(\n        `INSERT INTO user_saved_generations (buyer_id, generation_id, year, version_id, is_default, model_id) VALUES ($1, NULL, NULL, NULL, $2, $3) ON CONFLICT DO NOTHING`,\n        [req.user.sub, saved.length === 0, modelId]);\n    }\n    await client.query('COMMIT');\n  } catch (err) {\n    await client.query('ROLLBACK').catch(() => {});\n    throw err;\n  } finally {\n    client.release();\n  }\n  const { rows } = await db.query(`${SAVED_GENERATION_SELECT} WHERE usg.buyer_id = $1 AND COALESCE(vg.model_id, usg.model_id) = $2 ORDER BY (usg.generation_id IS NULL) DESC, usg.created_at DESC LIMIT 1`, [req.user.sub, modelId]);\n  return res.status(201).json(toSavedGenerationDto(rows[0]));\n}\n\nconst promoteNewest = (buyerId) => db.query(\n  `UPDATE user_saved_generations SET is_default = true\n   WHERE ctid = (SELECT ctid FROM user_saved_generations WHERE buyer_id = $1 ORDER BY created_at DESC LIMIT 1)\n     AND NOT EXISTS (SELECT 1 FROM user_saved_generations WHERE buyer_id = $1 AND is_default)`, [buyerId]);\n\n// patch-garage-optional-year: the default and removal of a brand-and-model car (no year)\nrouter.patch('/me/model/:modelId/default', requireAuth, async (req, res, next) => {\n  const client = await db.getPool().connect();\n  try {\n    await client.query('BEGIN');\n    const { rows: own } = await client.query('SELECT 1 FROM user_saved_generations WHERE buyer_id = $1 AND generation_id IS NULL AND model_id = $2', [req.user.sub, req.params.modelId]);\n    if (own.length === 0) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Saved vehicle not found' }); }\n    await client.query('UPDATE user_saved_generations SET is_default = false WHERE buyer_id = $1', [req.user.sub]);\n    await client.query('UPDATE user_saved_generations SET is_default = true WHERE buyer_id = $1 AND generation_id IS NULL AND model_id = $2', [req.user.sub, req.params.modelId]);\n    await client.query('COMMIT');\n    const { rows } = await db.query(`${SAVED_GENERATION_SELECT} WHERE usg.buyer_id = $1 ORDER BY usg.created_at DESC`, [req.user.sub]);\n    res.json(rows.map(toSavedGenerationDto));\n  } catch (err) {\n    await client.query('ROLLBACK').catch(() => {});\n    next(err);\n  } finally {\n    client.release();\n  }\n});\nrouter.delete('/me/model/:modelId', requireAuth, async (req, res, next) => {\n  try {\n    const { rows: gone } = await db.query('DELETE FROM user_saved_generations WHERE buyer_id = $1 AND generation_id IS NULL AND model_id = $2 RETURNING is_default', [req.user.sub, req.params.modelId]);\n    if (gone.length && gone[0].is_default) await promoteNewest(req.user.sub);\n    const { rows } = await db.query(`${SAVED_GENERATION_SELECT} WHERE usg.buyer_id = $1 ORDER BY usg.created_at DESC`, [req.user.sub]);\n    res.json(rows.map(toSavedGenerationDto));\n  } catch (err) {"
},
{
"old": "    // one themselves.\n    if (deletedRows.length > 0 && deletedRows[0].is_default) {\n      await db.query(\n        `UPDATE user_saved_generations SET is_default = true\n         WHERE buyer_id = $1 AND (generation_id, year, COALESCE(version_id, '')) = (\n           SELECT generation_id, year, COALESCE(version_id, '') FROM user_saved_generations WHERE buyer_id = $1 ORDER BY created_at DESC LIMIT 1\n         )`,\n        [req.user.sub]\n      );\n    }\n    const { rows } = await db.query(",
"new": "    // one themselves.\n    if (deletedRows.length > 0 && deletedRows[0].is_default) await promoteNewest(req.user.sub);      // patch-garage-optional-year: works for a brand-and-model car too\n    const { rows } = await db.query("
}
]
},
{
"path": "services/api/src/modules/orderVehicles/productCars.js",
"edits": [
{
"old": "  const { rows } = await q.query(\n    `SELECT pfe.id AS entry_id, pfe.product_id, pfe.generation_id, pfe.year, b.name AS brand, b.name_ar AS brand_ar, b.name_zh AS brand_zh, m.name AS model, m.name_ar AS model_ar, m.name_zh AS model_zh,\n            g.name AS generation_name, g.year_start AS generation_start, g.year_end AS generation_end, (SELECT COUNT(*)::int FROM vehicle_versions vv WHERE vv.generation_id = pfe.generation_id) AS version_count,",
"new": "  const { rows } = await q.query(\n    `SELECT pfe.id AS entry_id, pfe.product_id, pfe.generation_id, pfe.year, m.id AS model_id, b.name AS brand,      -- patch-garage-optional-year: + the model b.name_ar AS brand_ar, b.name_zh AS brand_zh, m.name AS model, m.name_ar AS model_ar, m.name_zh AS model_zh,\n            g.name AS generation_name, g.year_start AS generation_start, g.year_end AS generation_end, (SELECT COUNT(*)::int FROM vehicle_versions vv WHERE vv.generation_id = pfe.generation_id) AS version_count,"
},
{
"old": "      fitKeys: entries.slice(0, MAX_KEYS).map((r) => `${r.generation_id}|${r.year}`),\n      // The cars of this part that are NARROWED to some versions ({ \"generation|year\": [version ids] }) and the names of those versions. A car that is not in it fits EVERY version.",
"new": "      fitKeys: entries.slice(0, MAX_KEYS).map((r) => `${r.generation_id}|${r.year}`),\n      fitModelIds: [...new Set(entries.map((r) => r.model_id))],      // patch-garage-optional-year: for a garage car saved without its year\n      // The cars of this part that are NARROWED to some versions ({ \"generation|year\": [version ids] }) and the names of those versions. A car that is not in it fits EVERY version."
}
]
},
{
"path": "services/api/src/modules/orderVehicles/record.js",
"edits": [
{
"old": "// still goes through without a car (the supplier simply sees no car for it).\nconst { chooseCar } = require('./choose');\n",
"new": "// still goes through without a car (the supplier simply sees no car for it).\nconst { chooseCar } = require('./choose');      // patch-garage-optional-year: only cars saved with a year say which exact car a part is for\n"
},
{
"old": "  const garage = userId\n    ? (await client.query('SELECT generation_id, year, version_id, is_default, created_at FROM user_saved_generations WHERE buyer_id = $1 ORDER BY is_default DESC, created_at DESC', [userId])).rows\n    : [];",
"new": "  const garage = userId\n    ? (await client.query('SELECT generation_id, year, version_id, is_default, created_at FROM user_saved_generations WHERE buyer_id = $1 AND generation_id IS NOT NULL ORDER BY is_default DESC, created_at DESC', [userId])).rows\n    : [];"
}
]
},
{
"path": "services/api/db/migrations/215_garage_model_cars.sql",
"create": "-- patch-garage-optional-year: a saved car can be just a brand and model (no year, no version). The year and version stay optional extras\n-- for the exact fit check. A model-only car: generation_id, year and version_id are NULL and model_id says which model.\nALTER TABLE user_saved_generations ADD COLUMN IF NOT EXISTS model_id TEXT REFERENCES vehicle_models(id) ON DELETE CASCADE;\nUPDATE user_saved_generations u SET model_id = g.model_id FROM vehicle_generations g WHERE g.id = u.generation_id AND u.model_id IS NULL;\nALTER TABLE user_saved_generations ALTER COLUMN generation_id DROP NOT NULL;\nALTER TABLE user_saved_generations ALTER COLUMN year DROP NOT NULL;\nDO $$\nBEGIN\n  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_saved_generations_car_or_model') THEN\n    ALTER TABLE user_saved_generations ADD CONSTRAINT user_saved_generations_car_or_model CHECK (\n      (generation_id IS NOT NULL AND year IS NOT NULL)\n      OR (generation_id IS NULL AND year IS NULL AND version_id IS NULL AND model_id IS NOT NULL));\n  END IF;\nEND $$;\n-- one model-only car per model and buyer\nCREATE UNIQUE INDEX IF NOT EXISTS user_saved_generations_model_only ON user_saved_generations (buyer_id, model_id) WHERE generation_id IS NULL;\n"
},
{
"path": "apps/web-storefront/components/FitCheck.tsx",
"edits": [
{
"old": "\ntype Fit = Partial<Pick<ProductDetail, \"fitCars\" | \"fitCarCount\" | \"fitKeys\" | \"fitsVehicleIds\" | \"fitVersions\" | \"fitVersionNames\">>;\ntype Props = Fit & { productId?: string };",
"new": "\ntype Fit = Partial<Pick<ProductDetail, \"fitCars\" | \"fitCarCount\" | \"fitKeys\" | \"fitsVehicleIds\" | \"fitVersions\" | \"fitVersionNames\" | \"fitModelIds\">>;\ntype Props = Fit & { productId?: string };"
},
{
"old": "  const verdict = fitVerdict(defaultVehicle, fit, lang);\n  if (verdict.kind === \"fits\" || verdict.kind === \"fits_versions\") {",
"new": "  const verdict = fitVerdict(defaultVehicle, fit, lang);\n  if (verdict.kind === \"model_only\") return <p role=\"status\" data-testid=\"fit-model-only\" className=\"mt-3 text-sm text-muted\">{t(\"fit_model_only\", { car: vehicleLabel(lang, defaultVehicle) })}</p>;      // patch-garage-optional-year\n  if (verdict.kind === \"fits\" || verdict.kind === \"fits_versions\") {"
}
]
},
{
"path": "apps/web-storefront/components/ConfirmedFit.tsx",
"edits": [
{
"old": "  const t = useT();\n  if (!defaultVehicle || !fitsVehicleIds.includes(defaultVehicle.generationId)) return null;\n  return (",
"new": "  const t = useT();\n  if (!defaultVehicle || !defaultVehicle.generationId || !fitsVehicleIds.includes(defaultVehicle.generationId)) return null;      // patch-garage-optional-year: a car without its year is never \"confirmed\"\n  return ("
}
]
},
{
"path": "apps/web-storefront/components/CartFit.tsx",
"edits": [
{
"old": "\ntype Fit = Partial<Pick<ProductDetail, \"fitCars\" | \"fitCarCount\" | \"fitKeys\" | \"fitsVehicleIds\" | \"fitVersions\" | \"fitVersionNames\" | \"fitUnconfirmed\" | \"category\" | \"part\">>;\n\n// What a basket line fits is read once per part and remembered, so the basket does not ask again for every redraw. A part that cannot be read shows nothing.\nconst remembered = new Map<string, Promise<Fit | null>>();\nfunction loadFit(productId: string): Promise<Fit | null> {\n  if (!remembered.has(productId)) {\n    remembered.set(productId, fetchProductById(productId).then((p) => (p ? { fitCars: p.fitCars, fitCarCount: p.fitCarCount, fitKeys: p.fitKeys, fitsVehicleIds: p.fitsVehicleIds, fitVersions: p.fitVersions, fitVersionNames: p.fitVersionNames, fitUnconfirmed: p.fitUnconfirmed, category: p.category, part: p.part } : null)).catch(() => null));\n  }",
"new": "\ntype Fit = Partial<Pick<ProductDetail, \"fitCars\" | \"fitCarCount\" | \"fitKeys\" | \"fitsVehicleIds\" | \"fitVersions\" | \"fitVersionNames\" | \"fitUnconfirmed\" | \"fitModelIds\" | \"category\" | \"part\">>;\n\n// What a basket line fits is read once per part and remembered, so the basket does not ask again for every redraw. A part that cannot be read shows nothing.\nconst remembered = new Map<string, Promise<Fit | null>>();\nfunction loadFit(productId: string): Promise<Fit | null> {\n  if (!remembered.has(productId)) {\n    remembered.set(productId, fetchProductById(productId).then((p) => (p ? { fitCars: p.fitCars, fitCarCount: p.fitCarCount, fitKeys: p.fitKeys, fitsVehicleIds: p.fitsVehicleIds, fitVersions: p.fitVersions, fitVersionNames: p.fitVersionNames, fitUnconfirmed: p.fitUnconfirmed, fitModelIds: p.fitModelIds, category: p.category, part: p.part } : null)).catch(() => null));\n  }"
},
{
"old": "  | { kind: \"unconfirmed\"; car: string }\n  | null;",
"new": "  | { kind: \"unconfirmed\"; car: string }\n  | { kind: \"model_only\"; car: string }\n  | null;"
},
{
"old": "    } else {\n      q.set(\"generationId\", defaultVehicle.generationId);\n      q.set(\"year\", String(defaultVehicle.year));\n      if (defaultVehicle.versionId) q.set(\"versionId\", defaultVehicle.versionId);",
"new": "    } else {\n      q.set(\"generationId\", defaultVehicle.generationId ?? \"\");\n      q.set(\"year\", String(defaultVehicle.year ?? \"\"));\n      if (defaultVehicle.versionId) q.set(\"versionId\", defaultVehicle.versionId);"
},
{
"old": "  if (verdict.kind === \"unconfirmed\") return { kind: \"unconfirmed\", car };      // patch-exact-fit: no ribbon, ask to check the OE number\n  if (verdict.kind === \"wrong_version\") return { kind: \"not_fit\", forText: verdict.versions.join(\", \"), car, findHref };",
"new": "  if (verdict.kind === \"unconfirmed\") return { kind: \"unconfirmed\", car };      // patch-exact-fit: no ribbon, ask to check the OE number\n  if (verdict.kind === \"model_only\") return { kind: \"model_only\", car };      // patch-garage-optional-year: no ribbon, suggest adding the year\n  if (verdict.kind === \"wrong_version\") return { kind: \"not_fit\", forText: verdict.versions.join(\", \"), car, findHref };"
},
{
"old": "  const t = useT();\n  if (!fit || fit.kind === \"need_version\" || fit.kind === \"unconfirmed\") return null;\n  const ok = fit.kind === \"fit\";",
"new": "  const t = useT();\n  if (!fit || fit.kind === \"need_version\" || fit.kind === \"unconfirmed\" || fit.kind === \"model_only\") return null;\n  const ok = fit.kind === \"fit\";"
},
{
"old": "  }\n  if (fit.kind === \"unconfirmed\") {      // patch-exact-fit",
"new": "  }\n  if (fit.kind === \"model_only\") {      // patch-garage-optional-year\n    return <p role=\"status\" data-testid=\"cart-fit-model-only\" className=\"mt-2 text-sm text-muted\"><bdi>{t(\"cart_fit_model_only\", { car: fit.car })}</bdi></p>;\n  }\n  if (fit.kind === \"unconfirmed\") {      // patch-exact-fit"
}
]
},
{
"path": "apps/web-storefront/components/GarageProvider.tsx",
"edits": [
{
"old": "import { createContext, useCallback, useContext, useEffect, useMemo, useState } from \"react\";\nimport { addVehicleToGarage, chooseGarageVersion, fetchMyGarage, removeVehicleFromGarage, setDefaultVehicle, type GarageVehicle } from \"@/lib/api\";\nimport { defaultVehicle as pickDefault } from \"@/lib/garage\";",
"new": "import { createContext, useCallback, useContext, useEffect, useMemo, useState } from \"react\";\nimport { addModelToGarage, addVehicleToGarage, chooseGarageVersion, fetchMyGarage, removeModelFromGarage, removeVehicleFromGarage, setDefaultModel, setDefaultVehicle, type GarageVehicle } from \"@/lib/api\";\nimport { defaultVehicle as pickDefault } from \"@/lib/garage\";"
},
{
"old": "  add: (generationId: string, year: number, versionId?: string) => Promise<void>;\n  /** Removing and choosing the default act on THAT car: two versions of one year are two cars. */\n  remove: (v: Pick<GarageVehicle, \"generationId\" | \"year\" | \"versionId\">) => Promise<void>;\n  makeDefault: (v: Pick<GarageVehicle, \"generationId\" | \"year\" | \"versionId\">) => Promise<void>;\n  /** Gives a car saved before versions existed (a car with no version) its version. */\n  chooseVersion: (v: Pick<GarageVehicle, \"generationId\" | \"year\">, versionId: string) => Promise<void>;\n}\n\nconst GarageContext = createContext<GarageValue>({ vehicles: [], defaultVehicle: null, signedIn: false, loading: false, add: async () => {}, remove: async () => {}, makeDefault: async () => {}, chooseVersion: async () => {} });\n",
"new": "  add: (generationId: string, year: number, versionId?: string) => Promise<void>;\n  /** patch-garage-optional-year: saves a car as just its brand and model (no year) */\n  addModel: (modelId: string) => Promise<void>;\n  /** Removing and choosing the default act on THAT car: two versions of one year are two cars. */\n  remove: (v: Pick<GarageVehicle, \"generationId\" | \"year\" | \"versionId\" | \"modelId\">) => Promise<void>;\n  makeDefault: (v: Pick<GarageVehicle, \"generationId\" | \"year\" | \"versionId\" | \"modelId\">) => Promise<void>;\n  /** Gives a car saved before versions existed (a car with no version) its version. */\n  chooseVersion: (v: { generationId: string; year: number }, versionId: string) => Promise<void>;\n}\n\nconst GarageContext = createContext<GarageValue>({ vehicles: [], defaultVehicle: null, signedIn: false, loading: false, add: async () => {}, addModel: async () => {}, remove: async () => {}, makeDefault: async () => {}, chooseVersion: async () => {} });\n"
},
{
"old": "      add: (generationId, year, versionId) => withToken((t) => addVehicleToGarage(t, generationId, year, versionId)),\n      remove: (v) => withToken((t) => removeVehicleFromGarage(t, v.generationId, v.year, v.versionId)),\n      makeDefault: (v) => withToken((t) => setDefaultVehicle(t, v.generationId, v.year, v.versionId)),\n      chooseVersion: (v, versionId) => withToken((t) => chooseGarageVersion(t, v.generationId, v.year, versionId)),",
"new": "      add: (generationId, year, versionId) => withToken((t) => addVehicleToGarage(t, generationId, year, versionId)),\n      addModel: (modelId) => withToken((t) => addModelToGarage(t, modelId)),\n      // patch-garage-optional-year: a car without a year is found by its model\n      remove: (v) => withToken((t) => (v.generationId && v.year ? removeVehicleFromGarage(t, v.generationId, v.year, v.versionId) : removeModelFromGarage(t, v.modelId ?? \"\"))),\n      makeDefault: (v) => withToken((t) => (v.generationId && v.year ? setDefaultVehicle(t, v.generationId, v.year, v.versionId) : setDefaultModel(t, v.modelId ?? \"\"))),\n      chooseVersion: (v, versionId) => withToken((t) => chooseGarageVersion(t, v.generationId, v.year, versionId)),"
}
]
},
{
"path": "apps/web-storefront/components/VehicleCascade.tsx",
"edits": [
{
"old": "// progressive (the home page's finder): on a phone only Brand shows at first; Model appears once a brand is chosen, Year once a model is (to save space).\nexport default function VehicleCascade({ idPrefix, onChange, withVersions = false, progressive = false }: { idPrefix: string; onChange: (choice: VehicleChoice | null) => void; withVersions?: boolean; progressive?: boolean }) {\n  const lang = useLang();",
"new": "// progressive (the home page's finder): on a phone only Brand shows at first; Model appears once a brand is chosen, Year once a model is (to save space).\n// patch-garage-optional-year: optional (My Garage): the year and the version are extras. onModel tells the parent the brand and model as soon as a model is chosen\n// (the car can be saved like that); a year completes the choice at once, and a version, when chosen, is added to it.\nexport default function VehicleCascade({ idPrefix, onChange, withVersions = false, progressive = false, optional = false, onModel }: { idPrefix: string; onChange: (choice: VehicleChoice | null) => void; withVersions?: boolean; progressive?: boolean; optional?: boolean; onModel?: (m: { brandId: string; modelId: string; label: string } | null) => void }) {\n  const lang = useLang();"
},
{
"old": "  const clearVersions = () => { latestYear.current += 1; setVersions([]); setVersionId(\"\"); setBase(null); };\n  const chooseBrand = (id: string) => { if (id === brandId) return; setBrandId(id); setModelId(\"\"); setModels([]); setGenerations([]); setChoice(\"\"); clearVersions(); onChange(null); };\n  const chooseModel = (id: string) => { if (id === modelId) return; setModelId(id); setGenerations([]); setChoice(\"\"); clearVersions(); onChange(null); };\n  const chooseYear = (value: string) => {",
"new": "  const clearVersions = () => { latestYear.current += 1; setVersions([]); setVersionId(\"\"); setBase(null); };\n  const chooseBrand = (id: string) => { if (id === brandId) return; setBrandId(id); setModelId(\"\"); setModels([]); setGenerations([]); setChoice(\"\"); clearVersions(); onChange(null); onModel?.(null); };\n  const chooseModel = (id: string) => {\n    if (id === modelId) return;\n    setModelId(id); setGenerations([]); setChoice(\"\"); clearVersions(); onChange(null);\n    const brand = brands.find((b) => b.id === brandId);\n    const model = models.find((m) => m.id === id);\n    onModel?.(id ? { brandId, modelId: id, label: `${brand ? pickName(lang, brand.name, brand.nameAr) : \"\"} ${model ? pickName(lang, model.name, model.nameAr) : \"\"}`.trim() } : null);\n  };\n  const chooseYear = (value: string) => {"
},
{
"old": "    if (!withVersions) return onChange(car);\n    onChange(null);                                                  // not complete until we know whether this year has versions\n    const ticket = latestYear.current;",
"new": "    if (!withVersions) return onChange(car);\n    if (optional) onChange(car); else onChange(null);                // not complete until we know whether this year has versions (optional: the version is an extra)\n    const ticket = latestYear.current;"
},
{
"old": "    const version = versions.find((v) => v.id === id);\n    if (!id || !version || !base) return onChange(null);\n    onChange({ ...base, versionId: version.id, version, label: `${base.label} · ${pickName(lang, version.name, version.nameAr)}` });",
"new": "    const version = versions.find((v) => v.id === id);\n    if (!id || !version || !base) return onChange(optional ? base : null);\n    onChange({ ...base, versionId: version.id, version, label: `${base.label} · ${pickName(lang, version.name, version.nameAr)}` });"
},
{
"old": "        <select id={`${idPrefix}-year`} className={select} value={choice} disabled={!modelId} onChange={(e) => chooseYear(e.target.value)}>\n          <option value=\"\">{t(\"picker_choose_year\")}</option>\n          {years.map(([year, generationId]) => <option key={year} value={`${generationId}:${year}`}>{year}</option>)}",
"new": "        <select id={`${idPrefix}-year`} className={select} value={choice} disabled={!modelId} onChange={(e) => chooseYear(e.target.value)}>\n          <option value=\"\">{optional ? t(\"picker_year_optional\") : t(\"picker_choose_year\")}</option>\n          {years.map(([year, generationId]) => <option key={year} value={`${generationId}:${year}`}>{year}</option>)}"
},
{
"old": "          <select id={`${idPrefix}-version`} className={select} value={versionId} onChange={(e) => chooseVersion(e.target.value)}>\n            <option value=\"\">{t(\"picker_choose_version\")}</option>\n            {versions.map((v) => <option key={v.id} value={v.id}>{`${pickName(lang, v.name, v.nameAr)} · ${pickName(lang, v.engine, v.engineAr)} · ${seatsText(lang, v.seats)}`}</option>)}\n          </select>\n          {!chosen && <p className=\"mt-1.5 text-[13px] text-muted\">{t(\"picker_version_needed\")}</p>}\n          {chosen && (",
"new": "          <select id={`${idPrefix}-version`} className={select} value={versionId} onChange={(e) => chooseVersion(e.target.value)}>\n            <option value=\"\">{optional ? t(\"picker_version_optional\") : t(\"picker_choose_version\")}</option>\n            {versions.map((v) => <option key={v.id} value={v.id}>{`${pickName(lang, v.name, v.nameAr)} · ${pickName(lang, v.engine, v.engineAr)} · ${seatsText(lang, v.seats)}`}</option>)}\n          </select>\n          {!chosen && !optional && <p className=\"mt-1.5 text-[13px] text-muted\">{t(\"picker_version_needed\")}</p>}\n          {chosen && ("
}
]
},
{
"path": "apps/web-storefront/components/FitsMyCarToggle.tsx",
"edits": [
{
"old": "    if (byModel) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); if (!active) { if (car.brandId) next.set(\"brandId\", car.brandId); next.set(\"modelId\", car.modelId as string); } }\n    else if (active) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); } else { next.set(\"generationId\", car.generationId); next.set(\"year\", String(car.year)); if (car.versionId) next.set(\"versionId\", car.versionId); else next.delete(\"versionId\"); }\n    next.delete(\"page\");",
"new": "    if (byModel) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); if (!active) { if (car.brandId) next.set(\"brandId\", car.brandId); next.set(\"modelId\", car.modelId as string); } }\n    else if (active) { next.delete(\"generationId\"); next.delete(\"year\"); next.delete(\"versionId\"); } else { next.set(\"generationId\", car.generationId ?? \"\"); next.set(\"year\", String(car.year ?? \"\"));      /* patch-garage-optional-year: only an old car without brand and model ids comes here */ if (car.versionId) next.set(\"versionId\", car.versionId); else next.delete(\"versionId\"); }\n    next.delete(\"page\");"
}
]
},
{
"path": "apps/web-storefront/components/FindTools.tsx",
"edits": [
{
"old": " *  (a garage car from before the server sent its brand and model keeps the old year address). */\ntype SearchCar = { brandId?: string | null; modelId?: string | null; generationId?: string; year?: number };\nfunction searchHref(extra: Record<string, string>, car: SearchCar | null): string {",
"new": " *  (a garage car from before the server sent its brand and model keeps the old year address). */\ntype SearchCar = { brandId?: string | null; modelId?: string | null; generationId?: string | null; year?: number | null };      // patch-garage-optional-year: a garage car may have no year\nfunction searchHref(extra: Record<string, string>, car: SearchCar | null): string {"
}
]
},
{
"path": "apps/web-storefront/app/quotations/new/page.tsx",
"edits": [
{
"old": "  const { user, isLoading: authLoading } = useAuth();\n  const { vehicles, add: addToGarage } = useGarage();\n  const { code: currencyCode } = useCurrency();",
"new": "  const { user, isLoading: authLoading } = useAuth();\n  const { vehicles: allVehicles, add: addToGarage } = useGarage();\n  // patch-garage-optional-year: a quotation needs the car's year: a garage car saved without it is chosen as \"another car\" instead\n  const vehicles = allVehicles.filter((v): v is typeof v & { generationId: string; year: number } => Boolean(v.generationId && v.year));\n  const { code: currencyCode } = useCurrency();"
},
{
"old": "      // \"Save it to My garage\" (ticked): the car chosen under \"Another car\" joins My garage. The quotation is made either way.\n      if (!garageCar && otherCar && saveCar && vehicles.length < MAX_GARAGE_VEHICLES) await addToGarage(otherCar.generationId, otherCar.year, otherCar.versionId).catch(() => {});\n      router.push(`/quotations/${encodeURIComponent(q.id)}`);",
"new": "      // \"Save it to My garage\" (ticked): the car chosen under \"Another car\" joins My garage. The quotation is made either way.\n      if (!garageCar && otherCar && saveCar && allVehicles.length < MAX_GARAGE_VEHICLES) await addToGarage(otherCar.generationId, otherCar.year, otherCar.versionId).catch(() => {});\n      router.push(`/quotations/${encodeURIComponent(q.id)}`);"
}
]
},
{
"path": "apps/web-storefront/app/garage/page.tsx",
"edits": [
{
"old": "    let current = true;\n    fetchVersionsForGeneration(car.generationId).then((list) => { if (current) setVersions(list); });",
"new": "    let current = true;\n    if (!car.generationId) return;      // patch-garage-optional-year: never offered for a car without its year\n    fetchVersionsForGeneration(car.generationId).then((list) => { if (current) setVersions(list); });"
},
{
"old": "        {car.generation && car.generation !== String(car.year) && <p className=\"mt-1 text-sm text-muted [overflow-wrap:anywhere] xl:text-base\">{car.generation}</p>}\n        <p className=\"text-sm text-muted xl:text-base\">{t(\"garage_year\", { year: car.year })}</p>\n        {car.version && (",
"new": "        {car.generation && car.generation !== String(car.year) && <p className=\"mt-1 text-sm text-muted [overflow-wrap:anywhere] xl:text-base\">{car.generation}</p>}\n        {car.year ? <p className=\"text-sm text-muted xl:text-base\">{t(\"garage_year\", { year: car.year })}</p> : (      /* patch-garage-optional-year */\n          <div className=\"mt-1\" data-testid=\"car-no-year\">\n            <span className=\"inline-flex rounded-full bg-[#eef1f3] px-2.5 py-0.5 text-xs font-bold text-muted\">{t(\"garage_no_year\")}</span>\n            <p className=\"mt-1 text-[13px] text-muted\">{t(\"garage_add_year_hint\")}</p>\n          </div>\n        )}\n        {car.version && ("
},
{
"old": "        )}\n        {!car.version && (car.versionCount ?? 0) > 0 && <ChooseVersion car={car} busy={busy} onSave={onChooseVersion} />}\n        {car.isDefault && <span className=\"mt-2 inline-flex rounded-full bg-navy px-3 py-0.5 text-xs font-bold text-white\">{t(\"shopping_for_this\")}</span>}",
"new": "        )}\n        {!car.version && car.generationId && (car.versionCount ?? 0) > 0 && <ChooseVersion car={car} busy={busy} onSave={onChooseVersion} />}\n        {car.isDefault && <span className=\"mt-2 inline-flex rounded-full bg-navy px-3 py-0.5 text-xs font-bold text-white\">{t(\"shopping_for_this\")}</span>}"
},
{
"old": "  const [choice, setChoice] = useState<VehicleChoice | null>(null);\n  const [busy, setBusy] = useState(false);",
"new": "  const [choice, setChoice] = useState<VehicleChoice | null>(null);\n  const [model, setModel] = useState<{ brandId: string; modelId: string } | null>(null);      // patch-garage-optional-year: the brand and model alone can be saved\n  const [busy, setBusy] = useState(false);"
},
{
"old": "              {garage.vehicles.map((car) => (\n                <CarCard key={vehicleKey(car)} car={car} busy={busy} onChooseVersion={(versionId) => run(() => garage.chooseVersion(car, versionId))} onDefault={() => run(() => garage.makeDefault(car))} onRemove={() => run(() => garage.remove(car))} />\n              ))}",
"new": "              {garage.vehicles.map((car) => (\n                <CarCard key={vehicleKey(car)} car={car} busy={busy} onChooseVersion={(versionId) => run(() => (car.generationId && car.year ? garage.chooseVersion({ generationId: car.generationId, year: car.year }, versionId) : Promise.resolve()))} onDefault={() => run(() => garage.makeDefault(car))} onRemove={() => run(() => garage.remove(car))} />\n              ))}"
},
{
"old": "            <h2 id=\"g-add\" className=\"mb-4 text-xl font-bold\">{t(\"garage_add_car\")}</h2>\n            <form onSubmit={(e) => { e.preventDefault(); if (choice) run(() => (choice.versionId ? garage.add(choice.generationId, choice.year, choice.versionId) : garage.add(choice.generationId, choice.year))); }}>\n              <div className=\"[&>div]:grid-cols-1\"><VehicleCascade idPrefix=\"ga\" onChange={setChoice} withVersions /></div>\n              <button type=\"submit\" disabled={!choice || busy} className=\"mt-4 min-h-12 w-full rounded-[10px] bg-signal font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50\">{busy ? t(\"saving\") : t(\"garage_add_button\")}</button>\n            </form>",
"new": "            <h2 id=\"g-add\" className=\"mb-4 text-xl font-bold\">{t(\"garage_add_car\")}</h2>\n            <form onSubmit={(e) => { e.preventDefault(); if (choice) run(() => (choice.versionId ? garage.add(choice.generationId, choice.year, choice.versionId) : garage.add(choice.generationId, choice.year))); else if (model) run(() => garage.addModel(model.modelId)); }}>\n              <div className=\"[&>div]:grid-cols-1\"><VehicleCascade idPrefix=\"ga\" onChange={setChoice} onModel={setModel} withVersions optional /></div>\n              <p className=\"mt-2 text-[13px] text-muted\" data-testid=\"garage-optional-note\">{t(\"garage_optional_note\")}</p>\n              <button type=\"submit\" disabled={(!choice && !model) || busy} className=\"mt-4 min-h-12 w-full rounded-[10px] bg-signal font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50\">{busy ? t(\"saving\") : t(\"garage_add_button\")}</button>\n            </form>"
}
]
},
{
"path": "apps/web-storefront/app/part-requests/new/page.tsx",
"edits": [
{
"old": "            <h2 id=\"qr-car\" className=\"mb-3 text-xl font-bold\">{t(\"wizard_which_car\")}</h2>\n            {defaultVehicle && <button type=\"button\" className={`${outline} mb-4`} disabled={busy} onClick={() => start(defaultVehicle)}>{t(\"wizard_use_garage\", { car: vehicleLabel(lang, defaultVehicle) })}</button>}\n            <p className=\"mb-2 text-sm text-muted\">{t(\"wizard_or_pick\")}</p>",
"new": "            <h2 id=\"qr-car\" className=\"mb-3 text-xl font-bold\">{t(\"wizard_which_car\")}</h2>\n            {defaultVehicle?.generationId && defaultVehicle.year && <button type=\"button\" className={`${outline} mb-4`} disabled={busy} onClick={() => start({ generationId: defaultVehicle.generationId as string, year: defaultVehicle.year as number })}>      {/* patch-garage-optional-year: a car without its year is picked below instead */}{t(\"wizard_use_garage\", { car: vehicleLabel(lang, defaultVehicle) })}</button>}\n            <p className=\"mb-2 text-sm text-muted\">{t(\"wizard_or_pick\")}</p>"
}
]
},
{
"path": "apps/web-storefront/lib/fitVerdict.ts",
"edits": [
{
"old": " *   unconfirmed      on the list, but the seller gave no years for the car (patch-exact-fit): it may or may not fit; the buyer is asked to check the OE number\n */",
"new": " *   unconfirmed      on the list, but the seller gave no years for the car (patch-exact-fit): it may or may not fit; the buyer is asked to check the OE number\n *   model_only       the buyer's car was saved without its year, and the part is made for its model (patch-garage-optional-year): no exact check is possible\n */"
},
{
"old": "  | { kind: \"not_listed\" }\n  | { kind: \"unconfirmed\" };\n",
"new": "  | { kind: \"not_listed\" }\n  | { kind: \"unconfirmed\" }\n  | { kind: \"model_only\" };\n"
},
{
"old": "  fitUnconfirmed?: boolean;\n}\n\nexport function fitVerdict(vehicle: { generationId: string; year: number; versionId?: string | null }, fit: FitData, lang: Lang): FitVerdict {\n  const key = `${vehicle.generationId}|${vehicle.year}`;",
"new": "  fitUnconfirmed?: boolean;\n  fitModelIds?: string[];      // patch-garage-optional-year\n}\n\nexport function fitVerdict(vehicle: { generationId: string | null; year: number | null; versionId?: string | null; modelId?: string | null }, fit: FitData, lang: Lang): FitVerdict {\n  if (!vehicle.generationId || !vehicle.year) {      // patch-garage-optional-year: a car saved as just its brand and model\n    if (!fit.fitModelIds || !vehicle.modelId) return { kind: \"model_only\" };\n    return fit.fitModelIds.includes(vehicle.modelId) ? { kind: \"model_only\" } : { kind: \"not_listed\" };\n  }\n  const key = `${vehicle.generationId}|${vehicle.year}`;"
}
]
},
{
"path": "apps/web-storefront/lib/api.ts",
"edits": [
{
"old": "  fitUnconfirmed?: boolean;\n  /** EVERY model the part fits with its year ranges, in the order they were added; [] = fits every vehicle; absent = an older server (or the fitment could not be read). */",
"new": "  fitUnconfirmed?: boolean;\n  fitModelIds?: string[];      // patch-garage-optional-year: the models the part fits (for a garage car saved without its year)\n  /** EVERY model the part fits with its year ranges, in the order they were added; [] = fits every vehicle; absent = an older server (or the fitment could not be read). */"
},
{
"old": "export interface GarageVehicle {\n  generationId: string;\n  year: number;\n  brandId?: string | null;      // patch-search-no-year: searching uses the brand and model only\n  modelId?: string | null;\n  brand: string;\n  brandAr?: string | null;\n  model: string;\n  modelAr?: string | null;\n  generation: string;\n  yearStart: number;\n  yearEnd: number | null;",
"new": "export interface GarageVehicle {\n  /** patch-garage-optional-year: null for a car saved as just its brand and model (the year and version are optional) */\n  generationId: string | null;\n  year: number | null;\n  brandId?: string | null;      // patch-search-no-year: searching uses the brand and model only\n  modelId?: string | null;\n  brand: string;\n  brandAr?: string | null;\n  model: string;\n  modelAr?: string | null;\n  generation: string | null;\n  yearStart: number | null;\n  yearEnd: number | null;"
},
{
"old": "export const setDefaultVehicle = (token: string, generationId: string, year: number, versionId?: string | null) => authedJson<void>(token, `/garage/me/${encodeURIComponent(generationId)}/${year}/default${versionQuery(versionId)}`, \"PATCH\", \"Failed to set the default vehicle\");\n/** Gives a car saved before versions existed (a car with no version) its version. Answers the whole garage. */",
"new": "export const setDefaultVehicle = (token: string, generationId: string, year: number, versionId?: string | null) => authedJson<void>(token, `/garage/me/${encodeURIComponent(generationId)}/${year}/default${versionQuery(versionId)}`, \"PATCH\", \"Failed to set the default vehicle\");\n// patch-garage-optional-year: a car saved as just its brand and model (no year): save it, make it the default, remove it\nexport const addModelToGarage = (token: string, modelId: string) => authedJson<GarageVehicle>(token, \"/garage/me\", \"POST\", \"Failed to save the vehicle\", { modelId });\nexport const setDefaultModel = (token: string, modelId: string) => authedJson<void>(token, `/garage/me/model/${encodeURIComponent(modelId)}/default`, \"PATCH\", \"Failed to set the default vehicle\");\nexport const removeModelFromGarage = (token: string, modelId: string) => authedJson<void>(token, `/garage/me/model/${encodeURIComponent(modelId)}`, \"DELETE\", \"Failed to remove the vehicle\");\n/** Gives a car saved before versions existed (a car with no version) its version. Answers the whole garage. */"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  picker_version_needed: \"Choose the version to save this car\",\n  garage_choose_version: \"Choose its version\",",
"new": "  picker_version_needed: \"Choose the version to save this car\",\n  picker_year_optional: \"Year (optional)\",      // patch-garage-optional-year\n  picker_version_optional: \"Version (optional)\",\n  garage_optional_note: \"Only the brand and model are needed. Add the year (and version) for an exact fit check.\",\n  garage_no_year: \"No year saved\",\n  garage_add_year_hint: \"To add the year, add this car again with its year: it replaces this one.\",\n  fit_model_only: \"Made for {car}. Add your car's year in My Garage for an exact fit check.\",\n  cart_fit_model_only: \"Made for your {car} · add the year for an exact check\",\n  garage_choose_version: \"Choose its version\","
},
{
"old": "  picker_version_needed: \"اختر الفئة لحفظ هذه المركبة\",\n  garage_choose_version: \"اختر فئة هذه المركبة\",",
"new": "  picker_version_needed: \"اختر الفئة لحفظ هذه المركبة\",\n  picker_year_optional: \"السنة (اختياري)\",      // patch-garage-optional-year\n  picker_version_optional: \"الفئة (اختياري)\",\n  garage_optional_note: \"تكفي العلامة والطراز. أضف السنة (والفئة) لفحص توافق دقيق.\",\n  garage_no_year: \"لم تُحفظ السنة\",\n  garage_add_year_hint: \"لإضافة السنة، أضف هذه المركبة مرة أخرى مع سنتها وستحل محل هذه.\",\n  fit_model_only: \"مخصصة لـ {car}. أضف سنة سيارتك في مرآبي لفحص توافق دقيق.\",\n  cart_fit_model_only: \"مخصصة لسيارتك {car} · أضف السنة لفحص دقيق\",\n  garage_choose_version: \"اختر فئة هذه المركبة\","
}
]
},
{
"path": "apps/web-storefront/lib/garageNoYear.test.ts",
"create": "// patch-garage-optional-year: a garage car saved as just its brand and model\nimport { describe, expect, it } from \"vitest\";\nimport { fitVerdict } from \"./fitVerdict\";\nimport { searchHrefFor, vehicleKey, vehicleLabel } from \"./garage\";\n\nconst car = { generationId: null, year: null, modelId: \"m1\", brandId: \"b1\", brand: \"BAIC\", model: \"EU5\", versionId: null };\n\ndescribe(\"a garage car without its year\", () => {\n  it(\"is never 'fits': a part for its model asks for the year; a part for another model is not listed\", () => {\n    expect(fitVerdict(car, { fitKeys: [\"g1|2021\"], fitModelIds: [\"m1\"] }, \"en\").kind).toBe(\"model_only\");\n    expect(fitVerdict(car, { fitKeys: [\"g9|2021\"], fitModelIds: [\"m9\"] }, \"en\").kind).toBe(\"not_listed\");\n    expect(fitVerdict(car, { fitKeys: [\"g1|2021\"] }, \"en\").kind).toBe(\"model_only\");      // an older server without the models: no red mark\n  });\n  it(\"is named, keyed and searched by its model\", () => {\n    expect(vehicleLabel(\"en\", car)).toBe(\"BAIC EU5\");\n    expect(vehicleKey(car)).toBe(\"model:m1\");\n    expect(searchHrefFor(car)).toBe(\"/search?brandId=b1&modelId=m1\");\n  });\n  it(\"a car with its year is unchanged\", () => {\n    expect(fitVerdict({ generationId: \"g1\", year: 2021, modelId: \"m1\" }, { fitKeys: [\"g1|2021\"], fitModelIds: [\"m1\"] }, \"en\").kind).toBe(\"fits\");\n    expect(vehicleLabel(\"en\", { ...car, generationId: \"g1\", year: 2021 })).toBe(\"BAIC EU5 · 2021\");\n  });\n});\n"
},
{
"path": "apps/web-storefront/lib/garage.ts",
"edits": [
{
"old": "export function vehicleLabel(lang: Lang, v: Pick<GarageVehicle, \"brand\" | \"brandAr\" | \"model\" | \"modelAr\" | \"year\"> & { version?: { name: string; nameAr?: string | null } | null }): string {\n  const base = `${vehicleName(lang, v)} · ${v.year}`;\n  return v.version ? `${base} · ${pickName(lang, v.version.name, v.version.nameAr)}` : base;",
"new": "export function vehicleLabel(lang: Lang, v: Pick<GarageVehicle, \"brand\" | \"brandAr\" | \"model\" | \"modelAr\" | \"year\"> & { version?: { name: string; nameAr?: string | null } | null }): string {\n  const base = v.year ? `${vehicleName(lang, v)} · ${v.year}` : vehicleName(lang, v);      // patch-garage-optional-year: a car saved without its year\n  return v.version ? `${base} · ${pickName(lang, v.version.name, v.version.nameAr)}` : base;"
},
{
"old": "/** What tells two saved cars apart: the year's id, the year, and the version (two versions of one year are two cars; no version is its own kind). */\nexport function vehicleKey(v: Pick<GarageVehicle, \"generationId\" | \"year\"> & { versionId?: string | null }): string {\n  return `${v.generationId}:${v.year}:${v.versionId ?? \"\"}`;",
"new": "/** What tells two saved cars apart: the year's id, the year, and the version (two versions of one year are two cars; no version is its own kind). */\nexport function vehicleKey(v: Pick<GarageVehicle, \"generationId\" | \"year\"> & { versionId?: string | null; modelId?: string | null }): string {\n  if (!v.generationId) return `model:${v.modelId ?? \"\"}`;      // patch-garage-optional-year: a car saved as just its brand and model\n  return `${v.generationId}:${v.year}:${v.versionId ?? \"\"}`;"
},
{
"old": "/** The search address for a car's parts: its brand and model, every year (patch-search-no-year). A car from before the server sent them keeps the old address. */\nexport function searchHrefFor(v: Pick<GarageVehicle, \"generationId\" | \"year\"> & { brandId?: string | null; modelId?: string | null }): string {\n  if (v.modelId) return `/search?${v.brandId ? `brandId=${encodeURIComponent(v.brandId)}&` : \"\"}modelId=${encodeURIComponent(v.modelId)}`;\n  return `/search?generationId=${encodeURIComponent(v.generationId)}&year=${v.year}`;\n}",
"new": "/** The search address for a car's parts: its brand and model, every year (patch-search-no-year). A car from before the server sent them keeps the old address. */\nexport function searchHrefFor(v: Pick<GarageVehicle, \"generationId\" | \"year\"> & { brandId?: string | null; modelId?: string | null }): string {      // patch-garage-optional-year: no year needed\n  if (v.modelId) return `/search?${v.brandId ? `brandId=${encodeURIComponent(v.brandId)}&` : \"\"}modelId=${encodeURIComponent(v.modelId)}`;\n  return `/search?generationId=${encodeURIComponent(v.generationId ?? \"\")}&year=${v.year ?? \"\"}`;\n}"
}
]
},
{
"path": "apps/mobile/lib/services/api_client.dart",
"edits": [
{
"old": "  /// screen loads the next page as the buyer scrolls, instead of the whole category at once.\n  Future<CategoryPage> fetchCategoryPage(String categoryId, {String? part, String? generationId, String lang = 'en', int page = 1, int limit = 40}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {\n      'category': categoryId,\n      if (part != null) 'part': part,\n      if (generationId != null) 'generationId': generationId,\n      'lang': lang,",
"new": "  /// screen loads the next page as the buyer scrolls, instead of the whole category at once.\n  Future<CategoryPage> fetchCategoryPage(String categoryId, {String? part, String? generationId, String? modelId, String lang = 'en', int page = 1, int limit = 40}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {\n      'category': categoryId,\n      if (part != null) 'part': part,\n      if (generationId != null) 'generationId': generationId,\n      if (modelId != null) 'modelId': modelId,      // patch-garage-optional-year: a garage car saved without its year\n      'lang': lang,"
},
{
"old": "  /// the same real, populated filter the search vehicle picker uses.\n  Future<List<Product>> fetchProducts({String? sort, String? generationId, int? year, String lang = 'en', int? limit, int? page}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {\n      if (sort != null) 'sort': sort,\n      if (generationId != null) 'generationId': generationId,\n      if (year != null) 'year': '$year',\n      if (limit != null) 'limit': '$limit',",
"new": "  /// the same real, populated filter the search vehicle picker uses.\n  Future<List<Product>> fetchProducts({String? sort, String? generationId, int? year, String? modelId, String lang = 'en', int? limit, int? page}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {\n      if (sort != null) 'sort': sort,\n      if (generationId != null) 'generationId': generationId,\n      if (year != null) 'year': '$year',\n      if (modelId != null) 'modelId': modelId,      // patch-garage-optional-year: a garage car saved without its year\n      if (limit != null) 'limit': '$limit',"
},
{
"old": "    return fetchMyGarage(token);\n  }",
"new": "    return fetchMyGarage(token);\n  }\n\n  /// patch-garage-optional-year: saves a car as just its brand and model (no year). Answers the whole garage.\n  Future<List<Vehicle>> addModelToGarage(String token, String modelId) async {\n    final response = await _client.post(\n      Uri.parse('$baseUrl/garage/me'),\n      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},\n      body: jsonEncode({'modelId': modelId}),\n    );\n    if (response.statusCode >= 400) {\n      final body = jsonDecode(response.body) as Map<String, dynamic>;\n      throw ApiException(body['error'] as String? ?? 'Failed to save vehicle (${response.statusCode})');\n    }\n    return fetchMyGarage(token);\n  }\n\n  /// patch-garage-optional-year: removing / making the default a car saved without its year (found by its model)\n  Future<List<Vehicle>> removeModelFromGarage(String token, String modelId) async {\n    final response = await _client.delete(Uri.parse('$baseUrl/garage/me/model/${Uri.encodeComponent(modelId)}'), headers: {'Authorization': 'Bearer $token'});\n    if (response.statusCode != 200) throw ApiException('Failed to remove vehicle (${response.statusCode})');\n    final list = jsonDecode(response.body) as List;\n    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();\n  }\n\n  Future<List<Vehicle>> setDefaultModel(String token, String modelId) async {\n    final response = await _client.patch(Uri.parse('$baseUrl/garage/me/model/${Uri.encodeComponent(modelId)}/default'), headers: {'Authorization': 'Bearer $token'});\n    if (response.statusCode != 200) throw ApiException('Failed to set default vehicle (${response.statusCode})');\n    final list = jsonDecode(response.body) as List;\n    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();\n  }"
}
]
},
{
"path": "apps/mobile/lib/features/catalog/category_screen.dart",
"edits": [
{
"old": "\n  Future<List<Product>> _loadFirst(String language, String? generationId) async {\n    final id = ++_loadId;\n    final first = await ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: generationId, lang: language);\n    if (id == _loadId) {",
"new": "\n  // patch-garage-optional-year: a saved car without its year filters by its model\n  String? _carGeneration(Vehicle? v) => v == null || !v.hasYear ? null : v.generationId;\n  String? _carModel(Vehicle? v) => v == null || v.hasYear ? null : v.modelId;\n\n  Future<List<Product>> _loadFirst(String language, Vehicle? car) async {\n    final id = ++_loadId;\n    final first = await ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: _carGeneration(car), modelId: _carModel(car), lang: language);\n    if (id == _loadId) {"
},
{
"old": "    try {\n      final next = await ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: (_allCars ? null : _defaultVehicle)?.generationId, lang: language, page: _page + 1);\n      if (!mounted || id != _loadId) return;",
"new": "    try {\n      final car = _allCars ? null : _defaultVehicle;\n      final next = await ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: _carGeneration(car), modelId: _carModel(car), lang: language, page: _page + 1);\n      if (!mounted || id != _loadId) return;"
},
{
"old": "      final filterCar = _allCars ? null : _defaultVehicle;\n      _productsFuture = _loadFirst(language, filterCar?.generationId);      // patch-system-load-safe\n      // how many there are for every car: offered when none fit the saved car (one product asked for, the total read from the answer)",
"new": "      final filterCar = _allCars ? null : _defaultVehicle;\n      _productsFuture = _loadFirst(language, filterCar);      // patch-system-load-safe      // patch-garage-optional-year: the car itself (year or model)\n      // how many there are for every car: offered when none fit the saved car (one product asked for, the total read from the answer)"
},
{
"old": "    final model = ar && (v.modelAr ?? '').isNotEmpty ? v.modelAr! : v.model;\n    return '$brand $model ${v.year}';\n  }",
"new": "    final model = ar && (v.modelAr ?? '').isNotEmpty ? v.modelAr! : v.model;\n    return v.hasYear ? '$brand $model ${v.year}' : '$brand $model';      // patch-garage-optional-year\n  }"
},
{
"old": "                        final p = products[i];\n                        return ProductCard(product: p, onTap: () => context.push('/product/${p.id}'), showConfirmedFitBadge: _defaultVehicle != null && !_allCars);\n                      },",
"new": "                        final p = products[i];\n                        return ProductCard(product: p, onTap: () => context.push('/product/${p.id}'), showConfirmedFitBadge: _defaultVehicle != null && _defaultVehicle!.hasYear && !_allCars);      // patch-garage-optional-year: a model alone confirms no year\n                      },"
}
]
},
{
"path": "apps/mobile/lib/features/catalog/product_screen.dart",
"edits": [
{
"old": "    // The buyer's VERSION counts when the part is narrowed to some versions (a part that is not narrowed fits every version, as before).\n    final fitResult = defaultVehicle == null\n        ? null",
"new": "    // The buyer's VERSION counts when the part is narrowed to some versions (a part that is not narrowed fits every version, as before).\n    final fitResult = defaultVehicle == null || !defaultVehicle!.hasYear      // patch-garage-optional-year: no exact check without the year\n        ? null"
}
]
},
{
"path": "apps/mobile/lib/features/quotations/quotations_screens.dart",
"edits": [
{
"old": "    try { list = await ApiClient().fetchMyGarage(token); } catch (_) { list = []; }\n    if (mounted) setState(() => _garage = list);",
"new": "    try { list = await ApiClient().fetchMyGarage(token); } catch (_) { list = []; }\n    list = list.where((v) => v.hasYear).toList();      // patch-garage-optional-year: a quotation needs the year: a car saved without it is chosen as another car\n    if (mounted) setState(() => _garage = list);"
}
]
},
{
"path": "apps/mobile/lib/features/garage/vehicle_parts_screen.dart",
"edits": [
{
"old": "    _category = null;\n    _future = ApiClient().fetchProducts(generationId: widget.vehicle.generationId, year: widget.vehicle.year, lang: language, limit: 200);\n  }\n\n  String _name(bool isAr) {\n    final v = widget.vehicle;\n    final brand = (isAr && (v.brandAr ?? '').isNotEmpty) ? v.brandAr! : v.brand;\n    final model = (isAr && (v.modelAr ?? '').isNotEmpty) ? v.modelAr! : v.model;\n    return '$brand $model · ${v.year}';\n  }",
"new": "    _category = null;\n    _future = widget.vehicle.hasYear      // patch-garage-optional-year: a car saved without its year: every part of its model\n        ? ApiClient().fetchProducts(generationId: widget.vehicle.generationId, year: widget.vehicle.year, lang: language, limit: 200)\n        : ApiClient().fetchProducts(modelId: widget.vehicle.modelId, lang: language, limit: 200);\n  }\n\n  String _name(bool isAr) {\n    final v = widget.vehicle;\n    final brand = (isAr && (v.brandAr ?? '').isNotEmpty) ? v.brandAr! : v.brand;\n    final model = (isAr && (v.modelAr ?? '').isNotEmpty) ? v.modelAr! : v.model;\n    return v.hasYear ? '$brand $model · ${v.year}' : '$brand $model';      // patch-garage-optional-year\n  }"
}
]
},
{
"path": "apps/mobile/lib/features/garage/garage_screen.dart",
"edits": [
{
"old": "      // a FutureBuilder) -- see this file's own header comment for why.\n      final updatedGarage = await ApiClient().removeVehicleFromGarage(auth.token!, v.generationId, v.year, versionId: v.versionId);\n      if (mounted) {",
"new": "      // a FutureBuilder) -- see this file's own header comment for why.\n      // patch-garage-optional-year: a car saved without its year is found by its model\n      final updatedGarage = v.hasYear\n          ? await ApiClient().removeVehicleFromGarage(auth.token!, v.generationId, v.year, versionId: v.versionId)\n          : await ApiClient().removeModelFromGarage(auth.token!, v.modelId ?? '');\n      if (mounted) {"
},
{
"old": "      // FutureBuilder replacement was never used here.\n      final updatedGarage = await ApiClient().setDefaultVehicle(auth.token!, v.generationId, v.year, versionId: v.versionId);\n      if (mounted) {",
"new": "      // FutureBuilder replacement was never used here.\n      final updatedGarage = v.hasYear      // patch-garage-optional-year\n          ? await ApiClient().setDefaultVehicle(auth.token!, v.generationId, v.year, versionId: v.versionId)\n          : await ApiClient().setDefaultModel(auth.token!, v.modelId ?? '');\n      if (mounted) {"
},
{
"old": "      isScrollControlled: true,\n      builder: (_) => const VehicleFilterSheet(),\n    );\n    if (selection == null) return;\n    final auth = context.read<AuthState>();\n    try {\n      // addVehicleToGarage already returns the real, updated list --",
"new": "      isScrollControlled: true,\n      builder: (_) => const VehicleFilterSheet(allowModelSave: true),      // patch-garage-optional-year: the year is optional\n    );\n    if (selection == null) return;\n    final auth = context.read<AuthState>();\n    try {\n      if (selection.isModelOnly) {      // patch-garage-optional-year: saved as just the brand and model\n        final saved = await ApiClient().addModelToGarage(auth.token!, selection.modelId!);\n        if (mounted) {\n          setState(() => _vehicles = saved);\n          context.read<GarageState>().notifyGarageChanged();\n        }\n        return;\n      }\n      // addVehicleToGarage already returns the real, updated list --"
},
{
"old": "      final year = selection.year ?? selection.yearStart;\n      // A year that has versions needs its version chosen (the server asks for it too): the buyer taps one in a list. Closing the list saves nothing.\n      String? versionId;\n      final versions = await ApiClient().fetchVersionsForGeneration(selection.generationId);\n      if (versions.isNotEmpty) {\n        if (!mounted) return;\n        versionId = await _pickVersion(versions);\n        if (versionId == null) return;\n      }",
"new": "      final year = selection.year ?? selection.yearStart;\n      // A year that has versions offers them; the version is optional (patch-garage-optional-year): \"Skip\" saves the car without it. Closing the list saves nothing.\n      String? versionId;\n      final versions = await ApiClient().fetchVersionsForGeneration(selection.generationId);\n      if (versions.isNotEmpty) {\n        if (!mounted) return;\n        versionId = await _pickVersion(versions, allowSkip: true);\n        if (versionId == null) return;\n        if (versionId.isEmpty) versionId = null;\n      }"
},
{
"old": "  /// The list of a year's versions (name, engine and seats): the buyer taps one. Null when the list is closed without choosing.\n  Future<String?> _pickVersion(List<dynamic> versions) {\n    final isAr = context.read<LanguageState>().isArabic;",
"new": "  /// The list of a year's versions (name, engine and seats): the buyer taps one. Null when the list is closed without choosing.\n  Future<String?> _pickVersion(List<dynamic> versions, {bool allowSkip = false}) {\n    final isAr = context.read<LanguageState>().isArabic;"
},
{
"old": "            }),\n          ],",
"new": "            }),\n            if (allowSkip)      // patch-garage-optional-year: '' = save without a version\n              ListTile(\n                title: Text(tr(sheetContext, 'skip_version'), style: const TextStyle(fontWeight: FontWeight.w700)),\n                subtitle: Text(tr(sheetContext, 'skip_version_note')),\n                onTap: () => Navigator.of(sheetContext).pop(''),\n              ),\n          ],"
},
{
"old": "                  const SizedBox(height: 2),\n                  Text(v.subLabel, style: TextStyle(fontSize: 12.5, color: palette.muted)),\n                  if (v.hasVersion) ...[\n                    const SizedBox(height: 4),\n                    Text(v.versionNameFor(isAr) ?? '', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: palette.ink)),\n                    if ((v.versionEngineFor(isAr) ?? '').isNotEmpty) Text(v.versionEngineFor(isAr)!, style: TextStyle(fontSize: 12.5, color: palette.muted)),\n                    if (v.versionSeats != null) Text(seatsText(isAr, v.versionSeats!), style: TextStyle(fontSize: 12.5, color: palette.muted)),\n                  ] else if (v.versionCount > 0) ...[\n                    const SizedBox(height: 4),",
"new": "                  const SizedBox(height: 2),\n                  Text(v.hasYear ? v.subLabel : tr(context, 'garage_no_year'), style: TextStyle(fontSize: 12.5, color: palette.muted)),      // patch-garage-optional-year\n                  if (v.hasVersion) ...[\n                    const SizedBox(height: 4),\n                    Text(v.versionNameFor(isAr) ?? '', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: palette.ink)),\n                    if ((v.versionEngineFor(isAr) ?? '').isNotEmpty) Text(v.versionEngineFor(isAr)!, style: TextStyle(fontSize: 12.5, color: palette.muted)),\n                    if (v.versionSeats != null) Text(seatsText(isAr, v.versionSeats!), style: TextStyle(fontSize: 12.5, color: palette.muted)),\n                  ] else if (v.hasYear && v.versionCount > 0) ...[\n                    const SizedBox(height: 4),"
}
]
},
{
"path": "apps/mobile/lib/features/search/vehicle_filter_sheet.dart",
"edits": [
{
"old": "  final bool modelOnly;\n  const VehicleFilterSheet({super.key, this.modelOnly = false});\n",
"new": "  final bool modelOnly;\n  /// patch-garage-optional-year: My Garage: the generation list starts with \"Save without the year\" (the year and version are optional)\n  final bool allowModelSave;\n  const VehicleFilterSheet({super.key, this.modelOnly = false, this.allowModelSave = false});\n"
},
{
"old": "        return _buildList(future: _modelsFuture!, onTap: (m) => _selectModel(m), labelOf: (m) => (isAr ? m['nameAr'] as String? : null) ?? m['name'] as String);\n      case _Step.generation:\n        return _buildList(\n          future: _generationsFuture!,\n          onTap: _selectGeneration,\n          labelOf: (g) => generationDisplay(g['name'] as String, g['yearStart'] as int, g['yearEnd'] as int?),\n        );\n      case _Step.year:",
"new": "        return _buildList(future: _modelsFuture!, onTap: (m) => _selectModel(m), labelOf: (m) => (isAr ? m['nameAr'] as String? : null) ?? m['name'] as String);\n      case _Step.generation: {\n        final genList = _buildList(\n          future: _generationsFuture!,\n          onTap: _selectGeneration,\n          labelOf: (g) => generationDisplay(g['name'] as String, g['yearStart'] as int, g['yearEnd'] as int?),\n        );\n        final pickedModel = _selectedModel;\n        if (!widget.allowModelSave || pickedModel == null) return genList;\n        return Column(      // patch-garage-optional-year\n          children: [\n            ListTile(\n              leading: const Icon(Icons.check_circle_outline),\n              title: Text(tr(context, 'save_without_year'), style: const TextStyle(fontWeight: FontWeight.w700)),\n              subtitle: Text(tr(context, 'save_without_year_note')),\n              onTap: () => _popModel(pickedModel),\n            ),\n            const Divider(height: 1),\n            Expanded(child: genList),\n          ],\n        );\n      }\n      case _Step.year:"
}
]
},
{
"path": "apps/mobile/lib/features/home/home_screen.dart",
"edits": [
{
"old": "    } else if (myCarVehicle != null) {\n      _feedFuture = ApiClient().fetchProducts(generationId: myCarVehicle.generationId, year: myCarVehicle.year, lang: language);\n    } else {",
"new": "    } else if (myCarVehicle != null) {\n      _feedFuture = myCarVehicle.hasYear      // patch-garage-optional-year: a car saved without its year shows its model's parts\n          ? ApiClient().fetchProducts(generationId: myCarVehicle.generationId, year: myCarVehicle.year, lang: language)\n          : ApiClient().fetchProducts(modelId: myCarVehicle.modelId, lang: language);\n    } else {"
},
{
"old": "                              // server-side (see _ensureFeedLoaded).\n                              showConfirmedFitBadge: _feedFilter == 'my_car',\n                            );",
"new": "                              // server-side (see _ensureFeedLoaded).\n                              showConfirmedFitBadge: _feedFilter == 'my_car' && (firstVehicle?.hasYear ?? false),      // patch-garage-optional-year\n                            );"
},
{
"old": "                          ? Text(\n                              '${car.labelFor(isAr)} · ${car.subLabel}',\n                              maxLines: 2,",
"new": "                          ? Text(\n                              car.hasYear ? '${car.labelFor(isAr)} · ${car.subLabel}' : car.labelFor(isAr),      // patch-garage-optional-year\n                              maxLines: 2,"
}
]
},
{
"path": "apps/mobile/lib/models/vehicle.dart",
"edits": [
{
"old": "  final int versionCount;\n",
"new": "  final int versionCount;\n  // patch-garage-optional-year: a car can be saved as just its brand and model. Then generationId is '' and year is 0 (never shown), and these say which model.\n  final String? brandId;\n  final String? modelId;\n  bool get hasYear => generationId.isNotEmpty && year > 0;\n"
},
{
"old": "    this.versionCount = 0,\n  });",
"new": "    this.versionCount = 0,\n    this.brandId,\n    this.modelId,\n  });"
},
{
"old": "  // Two versions of one year are two cars, so the version is part of the id.\n  String get id => '$generationId-$year-${versionId ?? ''}';\n",
"new": "  // Two versions of one year are two cars, so the version is part of the id.\n  String get id => hasYear ? '$generationId-$year-${versionId ?? ''}' : 'model-${modelId ?? ''}';      // patch-garage-optional-year\n"
},
{
"old": "  // A year added through Vehicle Data is a one-year entry named by the year (generation \"2021\", year 2021): show just \"2021\", not \"2021 · 2021\".\n  String get subLabel => generation.trim() == '$year' ? '$year' : '$generation · $year';\n\n  factory Vehicle.fromJson(Map<String, dynamic> json) {\n    final version = json['version'] as Map<String, dynamic>?;\n    return Vehicle(\n      generationId: json['generationId'] as String,\n      year: json['year'] as int,\n      brand: json['brand'] as String,\n      brandAr: json['brandAr'] as String?,\n      model: json['model'] as String,\n      modelAr: json['modelAr'] as String?,\n      generation: json['generation'] as String,\n      yearStart: json['yearStart'] as int,\n      yearEnd: json['yearEnd'] as int?,",
"new": "  // A year added through Vehicle Data is a one-year entry named by the year (generation \"2021\", year 2021): show just \"2021\", not \"2021 · 2021\".\n  String get subLabel => !hasYear ? '' : generation.trim() == '$year' ? '$year' : '$generation · $year';      // patch-garage-optional-year: '' for a car without its year\n\n  factory Vehicle.fromJson(Map<String, dynamic> json) {\n    final version = json['version'] as Map<String, dynamic>?;\n    return Vehicle(\n      generationId: json['generationId'] as String? ?? '',      // patch-garage-optional-year: none for a car saved as just its brand and model\n      year: json['year'] as int? ?? 0,\n      brand: json['brand'] as String,\n      brandAr: json['brandAr'] as String?,\n      model: json['model'] as String,\n      modelAr: json['modelAr'] as String?,\n      generation: json['generation'] as String? ?? '',\n      yearStart: json['yearStart'] as int? ?? 0,\n      yearEnd: json['yearEnd'] as int?,"
},
{
"old": "      versionCount: json['versionCount'] as int? ?? 0,\n    );\n  }\n\n  Map<String, dynamic> toJson() => {\n        'generationId': generationId,\n        'year': year,\n        'brand': brand,",
"new": "      versionCount: json['versionCount'] as int? ?? 0,\n      brandId: json['brandId'] as String?,\n      modelId: json['modelId'] as String?,\n    );\n  }\n\n  Map<String, dynamic> toJson() => {\n        'generationId': hasYear ? generationId : null,\n        'year': hasYear ? year : null,\n        'brandId': brandId,\n        'modelId': modelId,\n        'brand': brand,"
}
]
},
{
"path": "apps/mobile/lib/core/cart_fit.dart",
"edits": [
{
"old": "    final car = cars.firstWhere((v) => v.isDefault, orElse: () => cars.first);\n    final lang = arabic ? 'ar' : 'en';",
"new": "    final car = cars.firstWhere((v) => v.isDefault, orElse: () => cars.first);\n    if (!car.hasYear) return null;      // patch-garage-optional-year: a car saved without its year cannot be checked exactly: nothing to say\n    final lang = arabic ? 'ar' : 'en';"
}
]
},
{
"path": "apps/mobile/lib/core/app_strings.dart",
"edits": [
{
"old": "    'choose_version_title': {'en': 'Choose the version', 'ar': 'اختر الفئة'},\n    'add_a_vehicle': {'en': 'Add a vehicle', 'ar': 'أضف مركبة'},",
"new": "    'choose_version_title': {'en': 'Choose the version', 'ar': 'اختر الفئة'},\n    // patch-garage-optional-year\n    'skip_version': {'en': 'Skip: save without the version', 'ar': 'تخطَّ: احفظ بدون الفئة'},\n    'skip_version_note': {'en': 'The version is optional', 'ar': 'الفئة اختيارية'},\n    'save_without_year': {'en': 'Save without the year', 'ar': 'احفظ بدون السنة'},\n    'save_without_year_note': {'en': 'Or choose the year below for an exact fit check', 'ar': 'أو اختر السنة بالأسفل لفحص توافق دقيق'},\n    'garage_no_year': {'en': 'No year saved', 'ar': 'لم تُحفظ السنة'},\n    'add_a_vehicle': {'en': 'Add a vehicle', 'ar': 'أضف مركبة'},"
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
