// The portal's languages. Chinese and English are written in the code itself (tx(lang, "中文", "English") and { zh: …, en: … } texts);
// every other language is a dictionary from the English text to its translation (./i18n/<lang>.js). A text a dictionary does not have
// yet is shown in English, so a half-translated language never breaks a page.
//   tx(lang, zh, en)        one text; zh and en may be plain strings or tt`…${x}…` templates (the dictionary key is the English text
//                           with {0}, {1}… where the values go)
//   withLangs({ zh, en })   a text object: obj[lang] also works for the dictionary languages (built from obj.en, once per language)
//   localeOf(lang)          the locale for dates and numbers
import TR from "./i18n/tr.js";
import AR from "./i18n/ar.js";
import { fixMoneyText } from "./money";

export const LANGS = ["zh", "en", "tr", "ar"];
export const ENABLED_LANGS = ["zh", "en", "tr", "ar"];      // the languages a supplier can choose
export const LANG_SHORT = { zh: "中文", en: "EN", tr: "TR", ar: "ع" };
const LANG_KEY = "leap_supplier_lang";
// patch-supplier-languages: Leap switches languages on and off in the admin (Settings > Supplier portal > Languages). English is always on.
// The list is kept on this computer so the page starts with it; the portal asks the server again when it opens.
const LANGS_KEY = "leap_supplier_langs";
function applyEnabled(list) {
  const next = LANGS.filter((l) => l === "en" || (Array.isArray(list) && list.includes(l)));
  ENABLED_LANGS.splice(0, ENABLED_LANGS.length, ...next);      // the same array everywhere (pickers, menus)
  return next;
}
try { const kept = JSON.parse(localStorage.getItem(LANGS_KEY) || "null"); if (Array.isArray(kept)) applyEnabled(kept); } catch { /* storage blocked */ }
/** The language this computer chose, even if it is switched off now (null: never chosen). */
export function chosenLang() { try { const l = localStorage.getItem(LANG_KEY); return LANGS.includes(l) ? l : null; } catch { return null; } }
export function setEnabledLangs(list) {
  const next = applyEnabled(list);
  try { localStorage.setItem(LANGS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}
// The language to start in: the one the supplier chose before on this computer, else the browser's, else Chinese.
export function savedLang() {
  try { const l = localStorage.getItem(LANG_KEY); if (ENABLED_LANGS.includes(l)) return l; } catch { /* storage blocked */ }
  return null;
}
export function startLang() {
  try { const q = new URLSearchParams(window.location.search).get("lang"); if (ENABLED_LANGS.includes(q)) return q; } catch { /* no address */ }      // patch-supplier-emails: ?lang= from an email link
  const saved = savedLang();
  if (saved) return saved;
  try { const raw = localStorage.getItem(LANG_KEY); if (LANGS.includes(raw)) return "en"; } catch { /* storage blocked */ }      // their language is switched off: English (their choice is kept)
  try { const b = String(navigator.language || "").slice(0, 2).toLowerCase(); if (ENABLED_LANGS.includes(b) && b !== "en") return b; } catch { /* no browser info */ }
  return ENABLED_LANGS.includes("zh") ? "zh" : "en";
}
// The label of the language-switch button on the sign-in pages: the language it switches to.
export function nextLangLabel(lang) { const n = ENABLED_LANGS[(ENABLED_LANGS.indexOf(lang) + 1) % ENABLED_LANGS.length]; return LANG_NAMES[n]; }
export function saveLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch { /* storage blocked */ } }
// The language a supplier from this country most likely reads (used once, when they have not chosen one yet).
export function langForCountry(country) {
  const c = String(country || "").trim().toLowerCase();
  if (!c) return null;
  if (c === "china" || c === "hong kong" || c === "taiwan" || c === "macau" || c === "macao") return "zh";
  if (c === "turkey" || c === "türkiye" || c === "turkiye") return "tr";
  const arab = ["saudi arabia", "united arab emirates", "jordan", "kuwait", "qatar", "bahrain", "oman", "egypt", "iraq", "lebanon", "syria", "yemen", "morocco", "algeria", "tunisia", "libya", "sudan", "palestine"];
  if (arab.includes(c)) return ENABLED_LANGS.includes("ar") ? "ar" : "en";
  return "en";
}
export const LANG_NAMES = { zh: "中文", en: "English", tr: "Türkçe", ar: "العربية" };
const DICTS = { tr: TR, ar: AR };
// patch-supplier-texts: corrections made in the admin (Settings > Supplier portal texts) are laid over the dictionaries when they arrive.
const BASE_DICTS = { tr: TR, ar: AR };
let TEXTS_VERSION = 0;
export function applyTextOverrides(lang, map) {
  if (!BASE_DICTS[lang] || !map || typeof map !== "object") return false;
  const clean = {};
  for (const [k, v] of Object.entries(map)) if (typeof v === "string" && v.trim()) clean[k] = v;
  DICTS[lang] = Object.keys(clean).length ? { ...BASE_DICTS[lang], ...clean } : BASE_DICTS[lang];
  TEXTS_VERSION += 1;
  return true;
}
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

export function tx(lang, zh, en) { return fixMoneyText(txText(lang, zh, en)); }      // patch-supplier-currency: ¥ / RMB in the supplier's currency
function txText(lang, zh, en) {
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
  return fixMoneyText(d && typeof en === "string" && Object.prototype.hasOwnProperty.call(d, en) ? d[en] : en);
}

// A dictionary template filled with values, or null when the template is not in the dictionary (patch-lang-currency-fixes: server messages).
export function trTemplate(lang, tpl, args) {
  const d = DICTS[lang];
  return d && Object.prototype.hasOwnProperty.call(d, tpl) ? fixMoneyText(fill(d[tpl], args)) : null;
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
      const out = v(...args);
      if (typeof out !== "string") return out;
      if (Object.prototype.hasOwnProperty.call(d, out)) return d[out];      // a fixed text (e.g. "No payouts yet")
      const tpl = templateOf(v, args.length);
      // the template is used only when it really gives this English text with these values (a function may pick another text by its values)
      if (tpl !== null && fill(tpl, args) === out && Object.prototype.hasOwnProperty.call(d, tpl)) return fill(d[tpl], args);
      return out;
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
    let cache; let cacheVersion = -1;
    Object.defineProperty(obj, lang, { enumerable: false, configurable: true, get() { if (cache === undefined || cacheVersion !== TEXTS_VERSION) { cache = translateDeep(obj.en, DICTS[lang], new Map()); cacheVersion = TEXTS_VERSION; } return cache; } });
  }
  return obj;
}
