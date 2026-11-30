const db = require('../../../db/pool');

/**
 * patch-turkish-part-names: the Turkish names of the categories and parts (migration 170).
 *   listNames()          every category and part with its English, Chinese, Arabic and Turkish names
 *   setName(kind, id, nameTr, checked)   a person writes or confirms a name (no longer "auto")
 *   fillEmpty()          every empty Turkish name from Google Translate (marked "auto" until a person checks it)
 */
class NamesError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const TABLE = { category: 'product_categories', part: 'category_parts' };

async function listNames() {
  const { rows: cats } = await db.query('SELECT id, name_en, name_zh, name_ar, name_tr, name_tr_auto FROM product_categories ORDER BY sort_order ASC, id');
  const { rows: parts } = await db.query('SELECT id, category_id, name_en, name_zh, name_ar, name_tr, name_tr_auto FROM category_parts ORDER BY category_id, sort_order ASC, id');
  const dto = (r) => ({ id: String(r.id), nameEn: r.name_en, nameZh: r.name_zh || null, nameAr: r.name_ar || null, nameTr: r.name_tr || null, trAuto: !!r.name_tr_auto });
  const all = [...cats, ...parts];
  return {
    categories: cats.map(dto),
    parts: parts.map((r) => ({ ...dto(r), categoryId: r.category_id })),
    counts: { all: all.length, missing: all.filter((r) => !r.name_tr).length, toCheck: all.filter((r) => r.name_tr && r.name_tr_auto).length },
  };
}

async function setName(kind, id, nameTr, checked) {
  const table = TABLE[kind];
  if (!table) throw new NamesError("kind must be 'category' or 'part'");
  let value;
  if (nameTr !== undefined) {
    value = nameTr === null ? null : String(nameTr).replace(/\s+/g, ' ').trim();
    if (value === '') value = null;
    if (value && value.length > 120) throw new NamesError('The Turkish name is too long (120 characters at most).');
  }
  const { rows } = nameTr !== undefined
    ? await db.query(`UPDATE ${table} SET name_tr = $2, name_tr_auto = false WHERE id = $1 RETURNING id, name_tr, name_tr_auto`, [id, value])
    : await db.query(`UPDATE ${table} SET name_tr_auto = $2 WHERE id = $1 AND name_tr IS NOT NULL RETURNING id, name_tr, name_tr_auto`, [id, !checked]);
  if (!rows.length) throw new NamesError(nameTr !== undefined ? 'Not found' : 'Not found, or it has no Turkish name yet', 404);
  return { id: String(rows[0].id), nameTr: rows[0].name_tr, trAuto: rows[0].name_tr_auto };
}

// Google Translate v2, up to 100 texts a call (the same key as the messages: GOOGLE_TRANSLATE_API_KEY)
async function translateMany(texts, from = 'en', to = 'tr') {
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!key) throw new NamesError('Google Translate is not set up yet (GOOGLE_TRANSLATE_API_KEY on the server).', 409);
  const out = [];
  for (let i = 0; i < texts.length; i += 100) {
    const chunk = texts.slice(i, i + 100);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let data;
    try {
      const url = new URL('https://translation.googleapis.com/language/translate/v2');
      url.searchParams.set('key', key);
      const res = await fetch(url.toString(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: chunk, source: from, target: to, format: 'text' }), signal: controller.signal });
      data = await res.json();
    } catch (err) {
      throw new NamesError(`Google Translate did not answer (${err.name === 'AbortError' ? 'timeout' : err.message}). Try again.`, 502);
    } finally { clearTimeout(timer); }
    if (data.error || !data.data || !Array.isArray(data.data.translations)) throw new NamesError(`Google Translate refused: ${(data.error && data.error.message) || 'no answer'}`, 502);
    out.push(...data.data.translations.map((t) => t.translatedText));
  }
  return out;
}

async function fillEmpty() {
  let filled = 0;
  for (const table of Object.values(TABLE)) {
    const { rows } = await db.query(`SELECT id, name_en FROM ${table} WHERE (name_tr IS NULL OR btrim(name_tr) = '') AND name_en IS NOT NULL AND btrim(name_en) <> '' ORDER BY id`);
    if (!rows.length) continue;
    const tr = await translateMany(rows.map((r) => r.name_en));
    for (let i = 0; i < rows.length; i += 1) {
      const name = String(tr[i] || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim().slice(0, 120);
      if (!name) continue;
      // only if still empty (an admin may have typed one meanwhile)
      const r = await db.query(`UPDATE ${table} SET name_tr = $2, name_tr_auto = true WHERE id = $1 AND (name_tr IS NULL OR btrim(name_tr) = '') RETURNING id`, [rows[i].id, name]);
      filled += r.rows.length;
    }
  }
  return { filled };
}

module.exports = { NamesError, listNames, setName, fillEmpty, translateMany };
