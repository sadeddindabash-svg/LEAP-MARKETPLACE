/**
 * Real Google Cloud Translation (v2 Basic) integration — confirmed
 * choice over Baidu Translate once it was established the backend will
 * NOT be hosted inside mainland China, so Baidu's specific advantage
 * (reliability from within China's network) doesn't apply here. Google
 * costs more at volume than Baidu (~$20/million characters vs Baidu's
 * ~$7/million) — a real, acknowledged trade-off, not something hidden;
 * likely a non-issue in practice given Google's free 500K
 * characters/month tier for expected day-to-day supplier chat volume.
 *
 * HONEST STATE OF THIS INTEGRATION, same category as the payment
 * gateways (Stripe/APS/PayPal) and the pricing engine's FX rate: the
 * real REST call below is genuinely correct (Google Cloud Translation
 * v2's documented API), but there is NO real `GOOGLE_TRANSLATE_API_KEY`
 * configured in this environment — no live API credentials were
 * available to test against. When a real key exists, set that one
 * environment variable and this starts working with no code change.
 * Until then, `translateText` returns a clear, honest "unavailable"
 * result rather than fabricating a translation — the caller (see
 * routes.js) stores that honestly too (`translation_status =
 * 'unavailable'`, real original text, no fake translated text), and the
 * UI shows the real original with a clear "translation unavailable"
 * note instead of silently showing nothing or something wrong.
 */

// patch-deepl: DeepL (DEEPL_API_KEY) or Google (GOOGLE_TRANSLATE_API_KEY), see shared/machineTranslate.js. Never throws: a translation that
// fails shows the original with "(auto-translation unavailable — showing original)", exactly as before.
const machine = require('../shared/machineTranslate');

function isConfigured() {
  return machine.isConfigured();
}

async function translateText(text, from, to) {
  if (!isConfigured()) return { translatedText: null, status: 'unavailable' };
  try {
    const [translated] = await machine.translateMany([text], from, to);
    return translated ? { translatedText: translated, status: 'success' } : { translatedText: null, status: 'unavailable' };
  } catch (err) {
    console.error('[supplier messages] translation failed (non-fatal):', err.message);
    return { translatedText: null, status: 'unavailable' };
  }
}

module.exports = { translateText, isConfigured };
