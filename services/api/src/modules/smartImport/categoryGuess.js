// patch-category-from-name: the category and part of each product of a supplier's file, from its name. In order:
//   1. learned  - the category a supplier or an admin chose before for the same words (category_words, migration 214)
//   2. list     - a part's own English or Chinese name in Leap's parts list is in the item name (as before)
//   3. word     - the built-in Chinese car-part words (partWords.js)
// The longest words found win; a learned word wins a tie. Two parts tied = "many" (the supplier chooses). Nothing found = "none".
// Position: what the name says (左 右 前 后, L R), if the part allows it; else what the part's English name says.
const { ENTRIES, positionFromName, coreWords, norm, OTHER_PART } = require('./partWords');
const { positionFromPartName } = require('../supplier/bulkMatch');

const isAscii = (s) => /^[\x00-\x7f]*$/.test(s);
const usableKey = (k) => k.length >= (isAscii(k) ? 4 : 2);

async function loadGuesser(db) {
  const { rows: parts } = await db.query('SELECT category_id, name_en, name_zh, subcategory_en, allowed_positions FROM category_parts');
  const learnedRows = await db.query('SELECT words, category_id, part_name FROM category_words').then((r) => r.rows).catch(() => []);
  const byName = new Map();      // norm(English name) -> [part]
  const add = (k, p) => { if (!k) return; if (!byName.has(k)) byName.set(k, []); if (!byName.get(k).includes(p)) byName.get(k).push(p); };
  for (const p of parts) { add(norm(p.name_en), p); add(norm(p.subcategory_en), p); }
  const ref = (p) => ({ category: p.category_id, part: p.name_en });
  const keys = [];      // { key, source, parts: [{category, part}] }
  for (const p of parts) {
    for (const k of new Set([norm(p.name_en), norm(p.name_zh)])) if (k && usableKey(k)) keys.push({ key: k, source: 'list', parts: [ref(p)] });
  }
  const missing = new Map();      // English part name -> words (the built-in words of a part Leap's list doesn't have)
  const wordMap = new Map();
  for (const e of ENTRIES) {
    const found = [];
    for (const name of e.parts) {
      const hit = byName.get(norm(name));
      if (hit && hit.length) found.push(...hit.map(ref));
      else { if (!missing.has(name)) missing.set(name, new Set()); missing.get(name).add(e.key); }
    }
    if (!found.length) continue;
    const old = wordMap.get(e.key) || [];
    for (const f of found) if (!old.some((o) => o.category === f.category && o.part === f.part)) old.push(f);
    wordMap.set(e.key, old);
  }
  for (const [key, ps] of wordMap) keys.push({ key, source: 'word', parts: ps });
  const exists = (c, n) => parts.some((p) => p.category_id === c && p.name_en === n);
  for (const r of learnedRows) if (r.words && exists(r.category_id, r.part_name)) keys.push({ key: r.words, source: 'learned', parts: [{ category: r.category_id, part: r.part_name }] });
  const allowed = new Map(parts.map((p) => [`${p.category_id}|${p.name_en}`, String(p.allowed_positions || '').split(/;\s*/).filter(Boolean)]));

  /** { state: found|many|none, category, part, candidates, source, key } */
  function guess(itemName) {
    const n = norm(itemName);
    const none = { state: 'none', category: null, part: null, candidates: [], source: null, key: null };
    if (!n) return none;
    let learned = null; let best = 0; let hits = [];
    for (const k of keys) {
      const at = n.indexOf(k.key);
      if (at < 0) continue;
      if (k.source === 'learned') { if (!learned || k.key.length > learned.key.length) learned = k; continue; }
      if (k.key.length > best) { best = k.key.length; hits = [{ ...k, at }]; } else if (k.key.length === best) hits.push({ ...k, at });
    }
    if (learned && learned.key.length >= best) return { state: 'found', ...learned.parts[0], candidates: [], source: 'learned', key: learned.key };
    if (!hits.length) return none;
    const first = Math.min(...hits.map((h) => h.at));      // the same length: the words that come first ("挡泥胶 左后扭力梁" is a mud flap)
    const early = hits.filter((h) => h.at === first);
    const fromList = early.filter((h) => h.source === 'list');
    const use = fromList.length ? fromList : early;
    const ps = [];
    for (const h of use) for (const p of h.parts) if (!ps.some((x) => x.category === p.category && x.part === p.part)) ps.push(p);
    const source = use[0].source; const key = use[0].key;
    // another part's word after the words found ("大灯支架", "后视镜调节开关"): the supplier checks it
    const after = n.slice(use[0].at + key.length);
    const other = after.match(OTHER_PART);
    if (other && !key.includes(other[1])) return { state: 'many', category: null, part: null, candidates: ps.slice(0, 5), source, key };
    if (ps.length === 1) return { state: 'found', ...ps[0], candidates: [], source, key };
    return { state: 'many', category: null, part: null, candidates: ps.slice(0, 5), source, key };
  }

  /** the position the name says, if the part takes it; else the part's English name's */
  function position(itemName, category, part) {
    const said = positionFromName(itemName);
    const ok = allowed.get(`${category}|${part}`) || [];
    if (said) {
      if (!ok.length || ok.includes(said)) return said;
      const half = said.split('-');      // "Front-Left" for a part that only takes Left / Right (a seat belt…)
      for (const h of half.reverse()) if (ok.includes(h)) return h;
    }
    return part ? positionFromPartName(part) : null;
  }

  return { guess, position, missing: [...missing].map(([part, ks]) => ({ part, words: [...ks].slice(0, 8) })), coreWords };
}

module.exports = { loadGuesser, coreWords };
