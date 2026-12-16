// patch-supplier-bulk-cars: the car written in a bulk upload row (mockup "Mass product listing", tab 3).
//   Brand  one brand, in English or Chinese (Toyota / 丰田)
//   Model  one model or several separated by ";" (Hilux; Fortuner), in English or Chinese
//   Years  one year, a range or a list: 2018 · 2016-2020 · 2016–2020 · 2016~2020 · 2016至2020 · 2016, 2018
// A model year in Leap's car list is a "generation" (one per year); each year becomes one car of the product (every version).
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[\s\-_./·]+/g, '');
const splitModels = (s) => String(s || '').split(/[;；|、]+/).map((x) => x.trim()).filter(Boolean);

/** "2016-2020" -> [2016..2020]; null when it can't be read. At most 40 years. */
function parseYears(text) {
  const t = String(text ?? '').normalize('NFKC').replace(/年/g, '').replace(/\s*(-|–|—|~|〜|至|to)\s*/gi, '$1').trim();
  if (!t) return null;
  const out = new Set();
  for (const part of t.split(/[,，;；、\s]+/).filter(Boolean)) {
    const range = /^(\d{4})\s*(?:-|–|—|~|〜|至|to)\s*(\d{4})$/i.exec(part);
    if (range) {
      const a = Number(range[1]); const b = Number(range[2]);
      if (b < a || b - a > 40) return null;
      for (let y = a; y <= b; y += 1) out.add(y);
    } else if (/^\d{4}$/.test(part)) out.add(Number(part));
    else return null;
  }
  const ys = [...out].sort((x, y) => x - y);
  return ys.length && ys.every((y) => y >= 1950 && y <= new Date().getFullYear() + 1) ? ys : null;
}
const yearsLabel = (ys) => {
  const parts = []; let s = null; let p = null;
  for (const y of ys) { if (s === null) { s = y; p = y; } else if (y === p + 1) p = y; else { parts.push(s === p ? `${s}` : `${s}–${p}`); s = y; p = y; } }
  if (s !== null) parts.push(s === p ? `${s}` : `${s}–${p}`);
  return parts.join(', ');
};
const hasCar = (car) => Boolean(car && (String(car.brand || '').trim() || String(car.model || '').trim() || String(car.years || '').trim()));

/**
 * The cars of one row: { entries: [{ generationId, year }], label, missingYears, error }.
 * error: the brand, a model or the years can't be found or read (the row can't be imported).
 */
async function resolveRowCar(client, car, cache = new Map()) {
  const brandText = String(car.brand || '').trim();
  const models = splitModels(car.model);
  // patch-bulk-no-years: the template has no year columns any more: a row with Brand and Model only fits every year Leap has for the model
  const allYears = !String(car.years ?? '').trim();
  const years = allYears ? [] : parseYears(car.years);
  if (!brandText || !models.length || !years) {
    return { entries: [], label: '', missingYears: [], error: !brandText ? 'Brand is empty' : !models.length ? 'Model is empty' : `Years can't be read: "${String(car.years ?? '').trim()}" (write 2018 or 2016-2020)` };
  }
  const key = `${norm(brandText)}|${models.map(norm).join(';')}|${allYears ? 'all' : years.join(',')}`;
  if (cache.has(key)) return cache.get(key);
  const { rows: brands } = await client.query('SELECT id, name, name_zh FROM vehicle_brands');
  // patch-pick-lists: a name picked from the template's list reads "丰田 / Toyota": the whole text or either part matches
  const named = (x, text) => [text, ...String(text).split(/\s*\/\s*/)].some((t) => t && (norm(x.name) === norm(t) || (x.name_zh && norm(x.name_zh) === norm(t))));
  const b = brands.find((x) => named(x, brandText)) || null;
  if (!b) { const r = { entries: [], label: '', missingYears: [], error: `Brand not found in Leap's car list: ${brandText}` }; cache.set(key, r); return r; }
  const { rows: allModels } = await client.query('SELECT id, name, name_zh FROM vehicle_models WHERE brand_id = $1', [b.id]);
  const entries = []; const labels = []; const missing = [];
  for (const m of models) {
    const exact = allModels.filter((x) => norm(x.name) === norm(m) || (x.name_zh && norm(x.name_zh) === norm(m)));
    const found = exact.length ? exact : allModels.filter((x) => named(x, m));      // patch-pick-lists
    if (found.length !== 1) {
      const r = { entries: [], label: '', missingYears: [], error: found.length ? `${b.name} ${m}: more than one model with this name` : `Model not found for ${b.name}: ${m}` };
      cache.set(key, r); return r;
    }
    const model = found[0];
    const { rows: gens } = await client.query('SELECT id, year_start, year_end FROM vehicle_generations WHERE model_id = $1', [model.id]);
    const got = [];
    const lastYear = new Date().getFullYear() + 1;
    const wanted = allYears      // every year of every generation of this model (a generation is usually one year)
      ? [...new Set(gens.flatMap((g) => { const out = []; for (let y = g.year_start; y <= Math.min(g.year_end ?? new Date().getFullYear(), lastYear); y += 1) out.push(y); return out; }))].sort((a, b) => a - b)
      : years;
    for (const y of wanted) {
      const g = gens.find((x) => x.year_start <= y && (x.year_end == null || x.year_end >= y));
      if (g) { entries.push({ generationId: g.id, year: y }); got.push(y); } else missing.push(`${model.name} ${y}`);
    }
    if (got.length) labels.push(`${b.name} ${model.name} ${yearsLabel(got)}`);
  }
  const r = entries.length
    ? { entries, label: labels.join('; '), missingYears: missing, error: null, allYears }
    : { entries: [], label: '', missingYears: missing, error: allYears ? `No years for this model in Leap's car list yet: ${brandText} ${models.join('; ')}` : `None of these years is in Leap's car list: ${missing.join(', ')}` };
  cache.set(key, r);
  return r;
}

module.exports = { parseYears, resolveRowCar, hasCar, splitModels, yearsLabel };
