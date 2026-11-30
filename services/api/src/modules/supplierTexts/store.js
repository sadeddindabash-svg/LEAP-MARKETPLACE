const db = require('../../../db/pool');

/**
 * patch-supplier-texts: Leap's corrections to the supplier portal's Turkish and Arabic texts (and the supplier emails).
 * defaults.json lists every text: { en, tr, ar, where } — the English text is the key (with {0}, {1}… or {name} where values go).
 * supplier_text_overrides keeps, per language and English text, Leap's own wording (text; NULL = the original kept) and whether a
 * person checked it. The overrides are cached here for a minute (emails read them without waiting).
 */
const LANGS = ['tr', 'ar'];
let DEFAULTS = null;
function defaults() {
  if (!DEFAULTS) {
    const list = require('./defaults.json');
    DEFAULTS = { list, byEn: new Map(list.map((d) => [d.en, d])) };
  }
  return DEFAULTS;
}

let cache = { at: 0, map: { tr: new Map(), ar: new Map() }, loading: null };
async function load() {
  const { rows } = await db.query('SELECT lang, en_key, text, checked, updated_at, updated_by FROM supplier_text_overrides');
  const map = { tr: new Map(), ar: new Map() };
  for (const r of rows) if (map[r.lang]) map[r.lang].set(r.en_key, r);
  cache = { at: Date.now(), map, loading: null };
  return map;
}
async function overrides() {
  if (Date.now() - cache.at < 60 * 1000) return cache.map;
  if (!cache.loading) cache.loading = load().catch((err) => { cache.loading = null; throw err; });
  return cache.loading;
}
/** Leap's wording for this English text, or null (synchronous: from the cache; refreshes it in the background when it is old). */
function override(lang, en) {
  if (Date.now() - cache.at >= 60 * 1000 && !cache.loading) overrides().catch(() => {});
  const r = cache.map[lang] && cache.map[lang].get(en);
  return r && typeof r.text === 'string' && r.text.trim() ? r.text : null;
}
const clearCache = () => { cache.at = 0; };

const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
/** A corrected text must keep every {…} of the English one, and add none. */
function samePlaceholders(en, text) { return placeholders(en) === placeholders(text); }

module.exports = { LANGS, defaults, overrides, override, clearCache, samePlaceholders, load };
