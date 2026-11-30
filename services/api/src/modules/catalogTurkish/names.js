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

// patch-deepl: DeepL or Google (shared/machineTranslate.js), whichever key is on the server
async function translateMany(texts, from = 'en', to = 'tr') {
  const machine = require('../shared/machineTranslate');
  if (!machine.isConfigured()) throw new NamesError('Machine translation is not set up yet (DEEPL_API_KEY or GOOGLE_TRANSLATE_API_KEY on the server).', 409);
  try { return await machine.translateMany(texts, from, to); }
  catch (err) { throw new NamesError(`The translation service did not answer (${err.message}). Try again.`, 502); }
}

async function fillEmpty() {
  let filled = 0;
  for (const table of Object.values(TABLE)) {
    const { rows } = await db.query(`SELECT id, name_en FROM ${table} WHERE (name_tr IS NULL OR btrim(name_tr) = '') AND name_en IS NOT NULL AND btrim(name_en) <> '' ORDER BY id`);
    if (!rows.length) continue;
    const tr = await translateMany(rows.map((r) => r.name_en));
    for (let i = 0; i < rows.length; i += 1) {
      const name = String(tr[i] || '').trim().slice(0, 120);
      if (!name) continue;
      // only if still empty (an admin may have typed one meanwhile)
      const r = await db.query(`UPDATE ${table} SET name_tr = $2, name_tr_auto = true WHERE id = $1 AND (name_tr IS NULL OR btrim(name_tr) = '') RETURNING id`, [rows[i].id, name]);
      filled += r.rows.length;
    }
  }
  return { filled };
}

module.exports = { NamesError, listNames, setName, fillEmpty, translateMany };
