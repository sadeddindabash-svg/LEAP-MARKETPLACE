const express = require('express');
const db = require('../../../db/pool');
const { requireAuth, requireRole: roleOnly, adminRoleWithPages } = require('../auth/middleware');
// patch-admin-launch-ready: the admin routes here also need the Settings page (before, any admin could change the supplier portal's texts)
const requireRole = adminRoleWithPages(roleOnly, ['settings']);
const { logAdminAction } = require('../audit/helpers');
const store = require('./store');

/**
 * patch-supplier-texts. Mounted at /supplier-texts.
 *   GET  /:lang            (public) { texts: { english: Leap's wording } } — only the corrected ones; the portal lays them over its own
 *   GET  /admin/all        (admin)  every text with its Turkish and Arabic (original, Leap's wording, checked)
 *   PUT  /admin/:lang      (admin)  { en, text?, checked?, reset? } one text
 *   POST /admin/bulk       (admin)  { rows: [{ en, tr?, ar?, trChecked?, arChecked? }] } from the translator's Excel: only changes are saved
 */
const router = express.Router();
class TextError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

// patch-supplier-languages: which languages suppliers can choose. GET /languages (public, the portal's language pickers);
// admin: GET /admin/languages (with suppliers, checked texts and open countries per language), PUT /admin/languages { languages: [...] }
router.get('/languages', async (req, res, next) => {
  try { res.set('Cache-Control', 'public, max-age=60'); res.json({ languages: await store.enabledLanguages() }); } catch (err) { next(err); }
});
const LANG_NAMES = { zh: ['中文', 'Chinese'], en: ['English', 'English'], tr: ['Türkçe', 'Turkish'], ar: ['العربية', 'Arabic'] };
router.get('/admin/languages', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const enabled = await store.enabledLanguages();
    const map = await store.overrides();
    const total = store.defaults().list.length;
    const { rows: users } = await db.query('SELECT portal_language, country, COUNT(*)::int AS n FROM suppliers GROUP BY portal_language, country');
    const { langForCountry } = require('../email/supplierEmails');
    const usersOf = {};
    for (const r of users) { const l = store.ALL_LANGS.includes(r.portal_language) ? r.portal_language : langForCountry(r.country); usersOf[l] = (usersOf[l] || 0) + r.n; }
    let open = [];
    try { open = (await db.query('SELECT country FROM supplier_signup_countries ORDER BY country')).rows.map((r) => r.country); } catch { open = []; }
    res.json({
      total,
      languages: store.ALL_LANGS.map((code) => ({
        code, native: LANG_NAMES[code][0], name: LANG_NAMES[code][1], enabled: enabled.includes(code), locked: code === 'en',
        suppliers: usersOf[code] || 0,
        checked: store.LANGS.includes(code) ? [...map[code].values()].filter((r) => r.checked).length : null,
        countries: open.filter((c) => langForCountry(c) === code),
      })),
    });
  } catch (err) { next(err); }
});
router.put('/admin/languages', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const list = (req.body || {}).languages;
    if (!Array.isArray(list) || list.some((l) => !store.ALL_LANGS.includes(l))) return res.status(400).json({ error: `languages must be a list of: ${store.ALL_LANGS.join(', ')}` });
    const before = await store.enabledLanguages();
    const languages = await store.setEnabledLanguages(list);
    await logAdminAction(req, 'supplier_portal_languages', 'platform_setting', 'supplier_portal_languages', { before, after: languages });
    res.json({ languages });
  } catch (err) { next(err); }
});

router.get('/admin/all', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const map = await store.overrides();
    const items = store.defaults().list.map((d) => {
      const side = (lang) => {
        const o = map[lang].get(d.en);
        const own = o && typeof o.text === 'string' && o.text.trim() ? o.text : null;
        return { original: d[lang], text: own ?? d[lang], changed: own !== null, checked: !!(o && o.checked), updatedAt: o ? o.updated_at : null, updatedBy: o ? o.updated_by : null };
      };
      return { en: d.en, where: d.where, tr: side('tr'), ar: side('ar') };
    });
    const count = (f) => items.filter(f).length;
    res.json({ items, counts: { all: items.length, trToCheck: count((i) => !i.tr.checked), arToCheck: count((i) => !i.ar.checked), changed: count((i) => i.tr.changed || i.ar.changed) } });
  } catch (err) { next(err); }
});

async function saveOne(lang, { en, text, checked, reset }, who) {
  if (!store.LANGS.includes(lang)) throw new TextError('lang must be tr or ar');
  const d = store.defaults().byEn.get(en);
  if (!d) throw new TextError('Unknown text', 404);
  let value = null;
  if (!reset && text !== undefined && text !== null) {
    value = String(text).replace(/\r\n/g, '\n').trim();
    if (!value) throw new TextError('The text cannot be empty. Use "Reset" to go back to the original.');
    if (value.length > 2000) throw new TextError('That text is too long (2000 characters at most).');
    if (!store.samePlaceholders(en, value)) throw new TextError(`Keep every {…} of the English text (${[...en.matchAll(/\{\w+\}/g)].map((m) => m[0]).join(' ') || 'none'}): the number or name goes there.`);
    if (value === d[lang]) value = null;      // the same as the original: nothing to keep
  }
  const { rows: before } = await db.query('SELECT text, checked FROM supplier_text_overrides WHERE lang = $1 AND en_key = $2', [lang, en]);
  const cur = before[0] || { text: null, checked: false };
  const nextText = reset ? null : (text !== undefined ? value : cur.text);
  const nextChecked = reset ? false : (checked !== undefined ? !!checked : (text !== undefined && value !== cur.text ? true : cur.checked));      // a person who writes a text has checked it
  if (nextText === cur.text && nextChecked === cur.checked) return false;
  if (nextText === null && !nextChecked) await db.query('DELETE FROM supplier_text_overrides WHERE lang = $1 AND en_key = $2', [lang, en]);
  else {
    await db.query(
      `INSERT INTO supplier_text_overrides (lang, en_key, text, checked, updated_by, updated_at) VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (lang, en_key) DO UPDATE SET text = EXCLUDED.text, checked = EXCLUDED.checked, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [lang, en, nextText, nextChecked, who]);
  }
  return true;
}
const who = (req) => (req.user && (req.user.email || req.user.sub || req.user.id)) || null;

router.put('/admin/:lang', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const changed = await saveOne(req.params.lang, { en: b.en, text: b.text, checked: b.checked, reset: b.reset === true }, who(req));
    store.clearCache();
    if (changed) await logAdminAction(req, 'supplier_text_changed', 'supplier_text', `${req.params.lang}:${String(b.en).slice(0, 80)}`, { reset: b.reset === true, checked: b.checked });
    res.json({ ok: true, changed });
  } catch (err) {
    if (err instanceof TextError) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/admin/bulk', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const rows = Array.isArray((req.body || {}).rows) ? req.body.rows : null;
    if (!rows || rows.length > 5000) return res.status(400).json({ error: 'rows must be a list (5000 at most)' });
    const map = await store.overrides();
    let saved = 0; const problems = [];
    for (const r of rows) {
      const d = r && store.defaults().byEn.get(r.en);
      if (!d) { if (r && r.en) problems.push({ en: String(r.en).slice(0, 80), error: 'Unknown text' }); continue; }
      for (const lang of store.LANGS) {
        const o = map[lang].get(d.en);
        const currentText = o && o.text ? o.text : d[lang];
        const text = typeof r[lang] === 'string' && r[lang].trim() && r[lang].trim() !== String(currentText || '').trim() ? r[lang] : undefined;
        const ck = r[`${lang}Checked`];
        const checked = typeof ck === 'boolean' && ck !== !!(o && o.checked) ? ck : undefined;
        if (text === undefined && checked === undefined) continue;
        try { if (await saveOne(lang, { en: d.en, text, checked }, who(req))) saved += 1; }
        catch (err) { if (err instanceof TextError) problems.push({ en: d.en.slice(0, 80), lang, error: err.message }); else throw err; }
      }
    }
    store.clearCache();
    if (saved) await logAdminAction(req, 'supplier_texts_uploaded', 'supplier_text', 'bulk', { saved, problems: problems.length });
    res.json({ saved, problems: problems.slice(0, 50) });
  } catch (err) { next(err); }
});

router.get('/:lang', async (req, res, next) => {
  try {
    const lang = req.params.lang;
    if (!store.LANGS.includes(lang)) return res.json({ texts: {} });
    const map = await store.overrides();
    const texts = {};
    for (const [en, r] of map[lang]) if (typeof r.text === 'string' && r.text.trim()) texts[en] = r.text;
    res.set('Cache-Control', 'public, max-age=60');
    res.json({ texts });
  } catch (err) { next(err); }
});

module.exports = router;
