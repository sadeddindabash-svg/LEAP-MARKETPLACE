// patch-deepl: machine translation for supplier messages and the Turkish part names, with DeepL or Google.
//   DEEPL_API_KEY set            -> DeepL (a free key ends with ":fx" and uses api-free.deepl.com)
//   else GOOGLE_TRANSLATE_API_KEY -> Google Translate
//   neither                       -> not configured (messages show the original, the Turkish-names button says so)
// Languages are Leap's codes: zh, en, tr, ar.
const TIMEOUT_MS = 15000;

function provider() {
  if (process.env.DEEPL_API_KEY) return 'deepl';
  if (process.env.GOOGLE_TRANSLATE_API_KEY) return 'google';
  return null;
}
const isConfigured = () => provider() !== null;

class TranslateError extends Error { constructor(message) { super(message); this.name = 'TranslateError'; } }

async function post(url, headers, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: controller.signal });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) throw new TranslateError((data && (data.message || (data.error && data.error.message))) || `HTTP ${res.status}`);
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new TranslateError('timeout');
    throw err instanceof TranslateError ? err : new TranslateError(err.message);
  } finally { clearTimeout(timer); }
}

// DeepL language codes: the source is the plain code, the target needs a variant for English and Chinese
const DEEPL_SOURCE = { zh: 'ZH', en: 'EN', tr: 'TR', ar: 'AR' };
const DEEPL_TARGET = { zh: 'ZH-HANS', en: 'EN-US', tr: 'TR', ar: 'AR' };

async function deepl(texts, from, to) {
  const key = process.env.DEEPL_API_KEY;
  const host = /:fx$/.test(key) ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
  const out = [];
  for (let i = 0; i < texts.length; i += 50) {      // DeepL takes up to 50 texts a call
    const chunk = texts.slice(i, i + 50);
    const body = { text: chunk, target_lang: DEEPL_TARGET[to] || String(to).toUpperCase() };
    if (from && DEEPL_SOURCE[from]) body.source_lang = DEEPL_SOURCE[from];
    const data = await post(`${host}/v2/translate`, { Authorization: `DeepL-Auth-Key ${key}` }, body);
    if (!data || !Array.isArray(data.translations)) throw new TranslateError('no answer');
    out.push(...data.translations.map((t) => t.text));
  }
  return out;
}

async function google(texts, from, to) {
  const url = new URL('https://translation.googleapis.com/language/translate/v2');
  url.searchParams.set('key', process.env.GOOGLE_TRANSLATE_API_KEY);
  const decode = (s) => String(s).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const out = [];
  for (let i = 0; i < texts.length; i += 100) {
    const data = await post(url.toString(), {}, { q: texts.slice(i, i + 100), source: from, target: to, format: 'text' });
    if (!data || !data.data || !Array.isArray(data.data.translations)) throw new TranslateError('no answer');
    out.push(...data.data.translations.map((t) => decode(t.translatedText)));
  }
  return out;
}

/** Translates a list of texts. Throws TranslateError when not configured or the service refuses. */
async function translateMany(texts, from, to) {
  const p = provider();
  if (!p) throw new TranslateError('not configured');
  if (!texts.length) return [];
  return p === 'deepl' ? deepl(texts, from, to) : google(texts, from, to);
}

module.exports = { translateMany, isConfigured, provider, TranslateError };
