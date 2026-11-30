// The portal's languages. Chinese and English are written in the code itself (tx(lang, "中文", "English") and { zh: …, en: … } texts);
// every other language is a dictionary from the English text to its translation (./i18n/<lang>.js). A text a dictionary does not have
// yet is shown in English, so a half-translated language never breaks a page.
//   tx(lang, zh, en)        one text; zh and en may be plain strings or tt`…${x}…` templates (the dictionary key is the English text
//                           with {0}, {1}… where the values go)
//   withLangs({ zh, en })   a text object: obj[lang] also works for the dictionary languages (built from obj.en, once per language)
//   localeOf(lang)          the locale for dates and numbers
import TR from "./i18n/tr.js";
import AR from "./i18n/ar.js";

export const LANGS = ["zh", "en", "tr", "ar"];
export const LANG_NAMES = { zh: "中文", en: "English", tr: "Türkçe", ar: "العربية" };
const DICTS = { tr: TR, ar: AR };
const LOCALES = { zh: "zh-CN", en: "en-GB", tr: "tr-TR", ar: "ar-SA-u-nu-latn" };
export const localeOf = (lang) => LOCALES[lang] || "en-GB";
export const isRtl = (lang) => lang === "ar";
export const dictOf = (lang) => DICTS[lang] || null;

const fill = (tpl, args) => String(tpl).replace(/\{(\d+)\}/g, (m, i) => (args[i] === undefined || args[i] === null ? "" : String(args[i])));
// tt`a ${x} b` -> { tpl: "a {0} b", args: [x] }
export function tt(strings, ...args) {
  let tpl = strings[0];
  for (let i = 0; i < args.length; i++) tpl += `{${i}}` + strings[i + 1];
  return { __tt: true, tpl, args };
}
const render = (v) => (v && v.__tt ? fill(v.tpl, v.args) : v);

// The text-listing tool (not the live site) sets window.__I18N_COLLECT to note every English text a page shows.
const COLLECT = typeof window !== "undefined" && window.__I18N_COLLECT ? (window.__I18N_KEYS = window.__I18N_KEYS || new Set()) : null;

export function tx(lang, zh, en) {
  if (COLLECT) { const k = en && en.__tt ? en.tpl : en; if (typeof k === "string") COLLECT.add(k); }
  if (lang === "zh") return render(zh);
  const d = DICTS[lang];
  if (d) {
    const key = en && en.__tt ? en.tpl : en;
    if (typeof key === "string" && Object.prototype.hasOwnProperty.call(d, key)) return en && en.__tt ? fill(d[key], en.args) : d[key];
  }
  return render(en);
}

// One text from the dictionary (or the English itself).
export function trText(lang, en) {
  const d = DICTS[lang];
  return d && typeof en === "string" && Object.prototype.hasOwnProperty.call(d, en) ? d[en] : en;
}

// A function text (n) => `${n} orders`: called once with markers to find its English template, then translated with the real values.
const MARK = (i) => `\u0001${i}\u0002`;
export function templateOf(fn, n) {      // also used by the text-listing tool
  try {
    const out = fn(...Array.from({ length: Math.max(n, fn.length) }, (_, i) => MARK(i)));
    return typeof out === "string" ? out.replace(/\u0001(\d+)\u0002/g, "{$1}") : null;
  } catch { return null; }
}
function translateDeep(v, d, seen) {
  if (typeof v === "string") return Object.prototype.hasOwnProperty.call(d, v) ? d[v] : v;
  if (typeof v === "function") {
    return (...args) => {
      const tpl = templateOf(v, args.length);
      if (tpl !== null && Object.prototype.hasOwnProperty.call(d, tpl)) return fill(d[tpl], args);
      return v(...args);
    };
  }
  if (Array.isArray(v)) return v.map((x) => translateDeep(x, d, seen));
  if (v && typeof v === "object" && !v.$$typeof && Object.getPrototypeOf(v) === Object.prototype) {
    if (seen.has(v)) return seen.get(v);
    const out = {}; seen.set(v, out);
    for (const k of Object.keys(v)) out[k] = translateDeep(v[k], d, seen);
    return out;
  }
  return v;
}

const LANG_OBJECTS = [];      // (only filled for the text-listing tool)
export function withLangs(obj) {
  if (COLLECT && !LANG_OBJECTS.includes(obj)) { LANG_OBJECTS.push(obj); window.__I18N_OBJECTS = LANG_OBJECTS; }
  for (const lang of Object.keys(DICTS)) {
    if (Object.prototype.hasOwnProperty.call(obj, lang)) continue;
    let cache;
    Object.defineProperty(obj, lang, { enumerable: false, configurable: true, get() { if (cache === undefined) cache = translateDeep(obj.en, DICTS[lang], new Map()); return cache; } });
  }
  return obj;
}
