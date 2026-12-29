// patch-smart-import: finds the car in Leap's car list from the text a supplier wrote: "23款 X70" -> Jetour X70, 2023;
// "21款 X70Plus" -> Jetour X70 PLUS, 2021; "L8 L9" with the title "lixiang" -> Li Auto L8 and L9; "HAVAL Jolion" -> Haval Jolion;
// "Chery Arrizo 8 (2025+)" -> Chery Arrizo 8, 2025 on; "TESLA MODEL 3" -> Tesla Model 3 (when Leap has it).
// The brand comes from the text, or the file's title or name, or else from the model's name when only one brand has such a model.
// The result is what a bulk row's car takes: { brand, model: "L8; L9", years: "2023" | "" (every year) }.

const compact = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\-_.·/\\()（）【】\[\],，'"]+/g, '');
// other names suppliers use for a brand (pinyin, short English)
const BRAND_ALIASES = { 'li auto': ['lixiang', '理想', 'li'], 'mercedes-benz': ['mercedes', 'benz', '奔驰', 'mercedesbenz'], 'great wall': ['长城', 'gwm'],
  haval: ['哈弗', '哈佛'], neta: ['哪吒', 'hozon', '合众'], jetour: ['捷途'], chery: ['奇瑞'], geely: ['吉利'], byd: ['比亚迪'], changan: ['长安'], tesla: ['特斯拉'], volkswagen: ['vw', '大众'] };

/** Leap's car list, read once per import: brands with their names, and every model with its names and the years Leap has for it. */
async function loadCarList(db) {
  const { rows: brands } = await db.query('SELECT id, name, name_zh FROM vehicle_brands');
  const { rows: models } = await db.query('SELECT id, brand_id, name, name_zh FROM vehicle_models');
  const { rows: gens } = await db.query('SELECT model_id, year_start, year_end FROM vehicle_generations');
  const yearsOf = new Map();
  const nowY = new Date().getFullYear();
  for (const g of gens) {
    if (!yearsOf.has(g.model_id)) yearsOf.set(g.model_id, new Set());
    for (let y = g.year_start; y <= Math.min(g.year_end ?? nowY, nowY + 1); y += 1) yearsOf.get(g.model_id).add(y);
  }
  const brandById = new Map(brands.map((b) => [b.id, b]));
  const brandKeys = brands.map((b) => {
    // patch-car-short-models: "Hozon (Neta)" -> "hozon" and "neta" too (the name in brackets is a name of its own)
    const keys = new Set([b.name, b.name_zh].filter(Boolean).flatMap((n) => String(n).split('/')).flatMap((n) => [n, ...String(n).split(/[()（）]/)]).map(compact).filter((k) => k.length >= 2));
    for (const [k, extra] of Object.entries(BRAND_ALIASES)) if (keys.has(compact(k)) || extra.some((e) => keys.has(compact(e)))) extra.forEach((e) => keys.add(compact(e)));
    return { brand: b, keys: [...keys] };
  });
  const modelList = models.map((m) => {
    const b = brandById.get(m.brand_id) || {};
    const bk = (brandKeys.find((x) => x.brand.id === m.brand_id) || { keys: [] }).keys;
    const aliases = new Set();
    for (const n of [m.name, m.name_zh].filter(Boolean).flatMap((x) => String(x).split('/'))) {
      const c = compact(n); if (!c) continue;
      aliases.add(c);
      for (const k of bk) if (c.startsWith(k) && c.length > k.length + 1) aliases.add(c.slice(k.length));      // "哈弗初恋" -> "初恋", "havaljolion" -> "jolion"
    }
    // too short or only digits: never matched on their own ("01", "5")
    const usable = [...aliases].filter((a) => a.length >= 2 && !/^\d+$/.test(a));
    // patch-car-short-models: a one-letter or digits-only name ("U", "V", "S", "01", "5") is matched only right after the brand's name
    // ("NETA U" -> Neta U, "Lynk & Co 01"), never on its own; a model whose own name starts with the brand ("Neta U") gives "u" too
    const short = new Set([...aliases].filter((a) => a && !usable.includes(a)));
    for (const n of [m.name, m.name_zh].filter(Boolean).flatMap((x) => String(x).split('/'))) {
      const c = compact(n);
      for (const k of bk) if (c.startsWith(k) && c.length > k.length && c.length <= k.length + 1) short.add(c.slice(k.length));
    }
    return { model: m, brand: b, aliases: usable, short: [...short], years: [...(yearsOf.get(m.id) || [])].sort((x, y) => x - y) };
  });
  return { brands, brandKeys, models: modelList };
}

// "Haval" + "Haval Jolion" -> "Haval Jolion" (the brand once); "CHERY" + "Arrizo 8" -> "Chery Arrizo 8"
const titleCase = (s) => (/^[A-Z0-9 .&-]+$/.test(s) && s.length > 3 ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s);
function labelOf(brand, names) {
  const b = titleCase(String(brand.name).split('/')[0].trim());
  return names.map((n, i) => (i === 0 && compact(n).startsWith(compact(b)) ? n : i === 0 ? `${b} ${n}` : n)).join(', ');
}

/** The years a text names: "23款" -> [2023]; "2016-2020"; "(2019-)" or "2025+" -> that year to this year; none -> [] */
function yearsIn(text) {
  const t = String(text || '').normalize('NFKC');
  const nowY = new Date().getFullYear();
  const out = new Set();
  let m;
  const kuan = /(?<!\d)(\d{2}|\d{4})\s*款/g;
  while ((m = kuan.exec(t))) { const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]); if (y >= 1990 && y <= nowY + 1) out.add(y); }
  const range = /(?<!\d)((?:19|20)\d{2})\s*(?:-|–|—|~|至|to)\s*((?:19|20)\d{2})(?!\d)/g;
  while ((m = range.exec(t))) { const a = Number(m[1]); const b = Number(m[2]); if (b >= a && b - a <= 40) for (let y = a; y <= b; y += 1) out.add(y); }
  const open = /(?<!\d)((?:19|20)\d{2})\s*(?:\+|-\s*\)|年?以后|on\b|onwards)/gi;
  while ((m = open.exec(t))) { for (let y = Number(m[1]); y <= nowY; y += 1) out.add(y); }
  if (!out.size) { const single = /(?<![\d-])((?:19|20)\d{2})(?![\d-])/g; while ((m = single.exec(t))) { const y = Number(m[1]); if (y >= 1990 && y <= nowY + 1) out.add(y); } }
  return [...out].sort((a, b) => a - b);
}
const yearsText = (ys) => {
  if (!ys.length) return '';
  const parts = []; let s = ys[0]; let p = ys[0];
  for (const y of ys.slice(1)) { if (y === p + 1) p = y; else { parts.push(s === p ? `${s}` : `${s}-${p}`); s = y; p = y; } }
  parts.push(s === p ? `${s}` : `${s}-${p}`);
  return parts.join(', ');
};

/**
 * The car of one product. texts: the car cell(s); brandText: a Brand column; hint: title / sheet / file name.
 * -> { ok: true, brand, model, years, label, models: [names], yearsFound, yearsMissing } or { ok: false, reason, text }
 */
function findCar(list, { texts = [], brandText = '', hint = '', years: yearsCell = '' }) {
  const text = texts.filter(Boolean).join(' ');
  const all = `${brandText} ${text}`;
  if (!compact(text) && !compact(brandText)) return { ok: false, reason: 'no_car', text: '' };
  const findBrands = (s) => { const c = compact(s); return list.brandKeys.filter((bk) => bk.keys.some((k) => k.length >= 2 && c.includes(k))).map((bk) => bk.brand); };
  let brands = findBrands(all);
  if (!brands.length) brands = findBrands(hint);
  // the models named in the text: the longest names first, each part of the text used once ("x70plus" before "x70")
  // patch-car-in-brand-cell: the models are looked for in the car cell first; a file with no car column that writes the whole car in its
  // Brand column ("hongqi h5 2023") or only in its title or file name gets its model from there (within the brand found)
  const search = (src, anyBrand) => {
    const ctext = compact(src.replace(/(?<!\d)\d\.\d\s*[TL]?(?![a-z])/gi, ' ').replace(/(?<!\d)(\d{2}|\d{4})\s*款/g, ' ').replace(/\((?:19|20)\d{2}[^)]*\)/g, ' ').replace(/(?<!\d)(?:19|20)\d{2}(?:\s*[-~+]\s*(?:(?:19|20)\d{2})?)?(?!\d)/g, ' '));
    // patch-car-brand-gap: the brand's own name is taken out of the text first. Written together ("BAIC EU5" -> "baiceu5"), the brand's
    // last letter stood right before a short model name, and the check against "l7 inside xl7x" then refused EU5, X70, H6, U5...
    let base = ctext;
    for (const bk of list.brandKeys.filter((x) => brands.some((b) => b.id === x.brand.id))) {
      for (const k of [...bk.keys].sort((x, y) => y.length - x.length)) { if (k.length >= 2) base = base.split(k).join('|'.repeat(k.length)); }
    }
    const pick = (cands) => {
      const first = pickIn(cands, ctext);      // as written ("Haval Jolion" is the model's own name)
      const more = pickIn(cands, base).filter((m) => !first.some((f) => f.model.id === m.model.id));      // and without the brand ("BAIC EU5")
      return [...first, ...more];
    };
    const pickIn = (cands, from) => {
      const hits = []; let rest = from;
      const flat = cands.flatMap((m) => m.aliases.map((a) => ({ a, m }))).sort((x, y) => y.a.length - x.a.length);
      for (const { a, m } of flat) {
        const at = rest.indexOf(a);
        if (at < 0) continue;
        // a short name must not be the middle of a longer word ("l7" inside "xl7x")
        const before = rest[at - 1]; const after = rest[at + a.length];
        if (a.length <= 3 && ((before && /[a-z0-9]/.test(before) && /[a-z0-9]/.test(a[0])) || (after && /[a-z0-9]/.test(after) && /[0-9]/.test(a[a.length - 1]) && /[0-9]/.test(after)))) continue;
        if (!hits.some((h) => h.m.model.id === m.model.id)) hits.push({ a, m });
        rest = rest.slice(0, at) + '|'.repeat(a.length) + rest.slice(at + a.length);
      }
      return hits.map((h) => h.m);
    };
    let found = [];
    if (brands.length) found = pick(list.models.filter((m) => brands.some((b) => b.id === m.brand.id)));
    if (!found.length && brands.length) {      // patch-car-short-models: "NETA U": the brand's name, then a one-letter or number model
      const tokens = base.split(/\|+/).filter(Boolean);
      const after = base.startsWith('|') || base !== ctext ? tokens : [];
      found = list.models.filter((m) => brands.some((b) => b.id === m.brand.id) && (m.short || []).some((a) => after.includes(a)));
    }
    if (!found.length && anyBrand) {
      const any = pick(list.models);
      const byBrand = new Set(any.map((m) => m.brand.id));
      if (byBrand.size === 1) found = any;      // only one brand has such a model ("X70" can only be Jetour)
      else if (byBrand.size > 1) return { ok: false, reason: 'two_brands', text: text || brandText, brands: [...new Set(any.map((m) => m.brand.name))] };      // (only for the car cell)
    }
    return found;
  };
  let used = text;
  let res = search(text, true);
  if (Array.isArray(res) && !res.length && brands.length) {
    for (const src of [brandText, hint]) {
      if (!compact(src)) continue;
      const r = search(src, false);
      if (r.length) { res = r; used = src; break; }
    }
  }
  if (!Array.isArray(res)) return res;      // two brands have a model of this name
  let found = res;
  if (!found.length) return { ok: false, reason: 'not_in_list', text: text || brandText };
  const brand = found[0].brand;
  found = found.filter((m) => m.brand.id === brand.id);
  const wanted = yearsIn(`${yearsCell} ${text}${used !== text ? ` ${used}` : ''}`);      // patch-car-in-brand-cell: + the years where the model was found
  const have = new Set(found.flatMap((m) => m.years));
  const yearsFound = wanted.filter((y) => have.has(y));
  const yearsMissing = wanted.filter((y) => !have.has(y));
  const useYears = yearsFound.length ? yearsFound : [];      // a year Leap doesn't have: every year of the model instead (the supplier can narrow)
  const names = found.map((m) => m.model.name);
  const shortName = (m) => String(m.model.name).split('/')[0].trim();
  return {
    ok: true, brand: brand.name, model: names.join('; '), years: yearsText(useYears).replace(/, /g, ', '),
    label: `${labelOf(brand, found.map(shortName))}${useYears.length ? ` · ${yearsText(useYears)}` : ''}`,
    allYears: !useYears.length, yearsMissing,
  };
}

module.exports = { compact, loadCarList, yearsIn, yearsText, findCar };
