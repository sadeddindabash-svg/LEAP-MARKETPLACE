// patch-exact-fit: when a supplier's file gives no years for a car, find out which generations / versions each part is really for.
//   1. the OE number: the same OE number already in Leap, for the same car model, with a known fit (not itself "years not given") -> copied
//   2. the name: 新款 / 老款 (new / old style) -> the newest / oldest generation of the model; 低配 / 中配 / 高配 / 顶配 ... -> the versions
//      of that name in the garage data; these are suggestions the supplier confirms
//   3. otherwise nothing: the supplier picks the generation once for all parts of that car on the review screen (carGroups), or it stays
//      "all years: not given"
// Adds p.fit to each product whose car was found without years, and returns the car groups for the review screen.

const oeNorm = (s) => String(s || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
const NEW_STYLE = /新款|新版|改款|new\s*style/i;
const OLD_STYLE = /老款|旧款|old\s*style/i;
// words in a part's name -> words that name the same version in the garage data
const VERSION_WORDS = [
  { re: /低配|入门|标准版|标配/, keys: ['低配', '入门', '标准', 'low', 'base', 'standard'] },
  { re: /中配|舒适/, keys: ['中配', '舒适', 'mid', 'comfort'] },
  { re: /高配|豪华/, keys: ['高配', '豪华', 'high', 'luxury'] },
  { re: /顶配|旗舰|尊贵|尊享/, keys: ['顶配', '旗舰', '尊贵', '尊享', 'top', 'flagship', 'premium'] },
];

async function loadModel(db, brand, model) {
  const { rows: [m] } = await db.query(
    `SELECT m.id FROM vehicle_models m JOIN vehicle_brands b ON b.id = m.brand_id WHERE b.name = $1 AND m.name = $2 LIMIT 1`, [brand, model]);
  if (!m) return null;
  const { rows: gens } = await db.query('SELECT id, name, year_start, year_end, photo_url FROM vehicle_generations WHERE model_id = $1 ORDER BY year_start, id', [m.id]);
  const { rows: versions } = gens.length
    ? await db.query('SELECT id, generation_id, name, name_zh FROM vehicle_versions WHERE generation_id = ANY($1) ORDER BY sort_order, id', [gens.map((g) => g.id)])
    : { rows: [] };
  return { id: m.id, gens, versions };
}

const yearsOf = (g) => {
  const out = []; const last = Math.min(g.year_end ?? new Date().getFullYear(), new Date().getFullYear() + 1);
  for (let y = g.year_start; y <= last; y += 1) out.push(y);
  return out;
};
const genLabel = (g) => `${g.year_start}–${g.year_end ?? ''}`.replace(/–$/, '–');

/** the versions named by the part's name, per generation: { genId: [versionIds] } (only generations that have such a version) */
function versionsFromName(name, model, genIds) {
  const w = VERSION_WORDS.find((v) => v.re.test(name));
  if (!w) return null;
  const out = {};
  for (const v of model.versions) {
    if (!genIds.includes(v.generation_id)) continue;
    const text = `${v.name || ''} ${v.name_zh || ''}`.toLowerCase();
    if (w.keys.some((k) => text.includes(k.toLowerCase()))) (out[v.generation_id] = out[v.generation_id] || []).push(v.id);
  }
  return Object.keys(out).length ? { versions: out, word: (name.match(w.re) || [])[0] } : null;
}

async function fitHints(db, products) {
  const groups = new Map();      // "brand|model" -> group
  const models = new Map();
  for (const p of products) {
    const c = p.car;
    if (!c || !c.ok || !c.allYears || String(c.model || '').includes(';')) continue;      // years given, or several models in one row: as before
    const key = `${c.brand}|${c.model}`;
    if (!models.has(key)) models.set(key, await loadModel(db, c.brand, c.model).catch(() => null));
    const model = models.get(key);
    if (!model || !model.gens.length) continue;
    if (!groups.has(key)) {
      groups.set(key, { key, label: c.label, count: 0, generations: model.gens.map((g) => ({ id: g.id, name: g.name || null, years: genLabel(g), photoUrl: g.photo_url || null })) });
    }
    groups.get(key).count += 1;
    p.fit = { group: key, source: 'none' };
  }
  // 1. the OE numbers already in Leap with a known fit, for the same model
  const want = [...new Set(products.filter((p) => p.fit && p.oe).map((p) => oeNorm(p.oe)).filter((k) => k.length >= 4))];
  const byOe = new Map();
  if (want.length) {
    const { rows } = await db.query(
      `SELECT regexp_replace(upper(p.oem_number), '[^A-Z0-9]', '', 'g') AS oe, pfe.id AS entry_id, pfe.generation_id, pfe.year, g.model_id
       FROM products p JOIN product_fitment_entries pfe ON pfe.product_id = p.id JOIN vehicle_generations g ON g.id = pfe.generation_id
       WHERE p.deleted_at IS NULL AND COALESCE(p.fit_unconfirmed, false) = false
         AND regexp_replace(upper(p.oem_number), '[^A-Z0-9]', '', 'g') = ANY($1)`, [want]).catch(() => ({ rows: [] }));
    const entryIds = rows.map((r) => r.entry_id);
    const { rows: vrows } = entryIds.length
      ? await db.query('SELECT entry_id, version_id FROM product_fitment_entry_versions WHERE entry_id = ANY($1)', [entryIds]).catch(() => ({ rows: [] }))
      : { rows: [] };
    const vByEntry = new Map(); for (const v of vrows) { if (!vByEntry.has(v.entry_id)) vByEntry.set(v.entry_id, []); vByEntry.get(v.entry_id).push(v.version_id); }
    for (const r of rows) {
      if (!byOe.has(r.oe)) byOe.set(r.oe, []);
      byOe.get(r.oe).push({ modelId: r.model_id, generationId: String(r.generation_id), year: r.year, versions: vByEntry.get(r.entry_id) || [] });
    }
  }
  for (const p of products) {
    if (!p.fit) continue;
    const model = models.get(p.fit.group);
    const genIds = model.gens.map((g) => String(g.id));
    const known = (byOe.get(oeNorm(p.oe)) || []).filter((e) => String(e.modelId) === String(model.id) && genIds.includes(e.generationId));
    if (known.length) {
      const years = {}; const versions = {};
      for (const e of known) {
        (years[e.generationId] = years[e.generationId] || new Set()).add(e.year);
        if (e.versions.length) versions[e.generationId] = [...new Set([...(versions[e.generationId] || []), ...e.versions.map(String)])];
      }
      p.fit = { group: p.fit.group, source: 'oe', generationIds: Object.keys(years), years: Object.fromEntries(Object.entries(years).map(([g, s]) => [g, [...s].sort((a, b) => a - b)])),
        versions: Object.keys(versions).length ? versions : null };
      continue;
    }
    // 2. the name
    const name = `${p.nameZh || ''} ${p.nameEn || ''}`;
    const clues = [];
    let gens = null;
    if (model.gens.length >= 2 && NEW_STYLE.test(name)) { gens = [String(model.gens[model.gens.length - 1].id)]; clues.push((name.match(NEW_STYLE) || [])[0]); }
    else if (model.gens.length >= 2 && OLD_STYLE.test(name)) { gens = [String(model.gens[0].id)]; clues.push((name.match(OLD_STYLE) || [])[0]); }
    const v = versionsFromName(name, { ...model, versions: model.versions.map((x) => ({ ...x, generation_id: String(x.generation_id), id: String(x.id) })) }, gens || genIds);
    if (v) clues.push(v.word);
    if (clues.length) p.fit = { group: p.fit.group, source: 'name', generationIds: gens, versions: v ? v.versions : null, clues };
  }
  return [...groups.values()];
}

module.exports = { fitHints, oeNorm, versionsFromName, yearsOf };
