// patch-returns-translate (migration 181): each person reads a return in their own language.
//   Leap's admins  -> English:   the buyer's request and messages, the supplier's messages, the hub's messages, a free-text reason
//   the supplier   -> its portal language (suppliers.portal_language, Chinese if never chosen): the buyer's request, Leap's messages
//   the buyer      -> the language it wrote its return in: Leap's messages
// The original is always kept (the message tables do not change); translations are made once and kept in return_translations.
// Messages already written in two languages (Leap's automatic ones: "中文\nEnglish", "English\nالعربية") are left as they are.
// Never throws: when translation is not set up or fails, the original is shown, as before.
const crypto = require('crypto');
const db = require('../../../db/pool');
const machine = require('../shared/machineTranslate');

const LANGS = ['zh', 'en', 'tr', 'ar'];
function detectLang(text) {
  const t = String(text || '');
  if (/[؀-ۿ]/.test(t)) return 'ar';
  if (/[㐀-鿿]/.test(t)) return 'zh';
  if (/[ğĞşŞıİçÇöÖüÜ]/.test(t)) return 'tr';      // Turkish letters (Leap's languages are zh, en, tr, ar)
  return 'en';
}
// Written in more than one language already (Leap's own bilingual messages): left as it is
function isMixed(text) {
  const langs = new Set(String(text || '').split('\n').map((l) => l.trim()).filter((l) => /[A-Za-z؀-ۿ㐀-鿿]/.test(l)).map(detectLang));
  return langs.size > 1;
}
const keyOf = (text) => crypto.createHash('sha1').update(text).digest('hex');

/** texts -> Map(text -> { text: translated, from }) for those that needed and got a translation into `target`. */
async function translateTexts(texts, target) {
  const out = new Map();
  if (!LANGS.includes(target)) return out;
  const need = new Map();      // text -> from
  for (const raw of texts) {
    const t = typeof raw === 'string' ? raw.trim() : '';
    if (!t || t.length > 4000 || need.has(t) || isMixed(t)) continue;
    const from = detectLang(t);
    if (from !== target) need.set(t, from);
  }
  if (!need.size) return out;
  try {
    const keys = [...need.keys()].map(keyOf);
    const { rows } = await db.query('SELECT text_key, source, translated FROM return_translations WHERE target = $1 AND text_key = ANY($2::text[])', [target, keys]);
    const cached = new Map(rows.map((r) => [r.text_key, r]));
    const missing = new Map();      // from -> [texts]
    for (const [t, from] of need) {
      const hit = cached.get(keyOf(t));
      if (hit) out.set(t, { text: hit.translated, from: hit.source });
      else { if (!missing.has(from)) missing.set(from, []); missing.get(from).push(t); }
    }
    if (missing.size && machine.isConfigured()) {
      for (const [from, list] of missing) {
        try {
          const done = await machine.translateMany(list, from, target);
          for (let i = 0; i < list.length; i++) {
            const tr = typeof done[i] === 'string' ? done[i].trim() : '';
            if (!tr || tr === list[i]) continue;
            out.set(list[i], { text: tr, from });
            await db.query('INSERT INTO return_translations (text_key, target, source, translated) VALUES ($1, $2, $3, $4) ON CONFLICT (text_key, target) DO NOTHING', [keyOf(list[i]), target, from, tr]);
          }
        } catch (err) { console.error('[returns] translation failed (non-fatal):', err.message); }
      }
    }
  } catch (err) { console.error('[returns] translation step failed (non-fatal):', err.message); }
  return out;
}

// The part of a message to translate: the buyer's request copied to the supplier starts with Leap's two-language heading
const splitHead = (m) => {
  const s = String(m || '');
  if (/^买家的退货申请/.test(s) && s.includes('\n\n')) { const i = s.indexOf('\n\n'); return { head: s.slice(0, i + 2), body: s.slice(i + 2) }; }
  return { head: '', body: s };
};

/** Messages ({ senderRole, message, ... }) of the given senders, into `target`: message = translated, originalMessage + translatedFrom added. */
async function localizeMessages(messages, target, senders) {
  const list = Array.isArray(messages) ? messages : [];
  const parts = list.map((m) => (senders.includes(m.senderRole) ? splitHead(m.message) : null));
  const map = await translateTexts(parts.filter(Boolean).map((p) => p.body.trim()), target);
  return list.map((m, i) => {
    const p = parts[i];
    const tr = p ? map.get(p.body.trim()) : null;
    return tr ? { ...m, message: `${p.head}${tr.text}`, originalMessage: m.message, translatedFrom: tr.from } : m;
  });
}
/** One text field of an object (reason, buyerRequest) into `target`: obj[field] = translated, obj[field + 'Original'] and obj[field + 'From'] added. */
async function localizeFields(objects, fields, target) {
  const list = Array.isArray(objects) ? objects : [];
  const texts = [];
  for (const o of list) for (const f of fields) if (typeof o[f] === 'string' && o[f].trim() && !(f === 'reason' && o.reasonCode)) texts.push(o[f].trim());
  const map = await translateTexts(texts, target);
  return list.map((o) => {
    const n = { ...o };
    for (const f of fields) {
      const tr = typeof o[f] === 'string' && !(f === 'reason' && o.reasonCode) ? map.get(o[f].trim()) : null;
      if (tr) { n[f] = tr.text; n[`${f}Original`] = o[f]; n[`${f}From`] = tr.from; }
    }
    return n;
  });
}

async function supplierLanguage(supplierId) {
  try { const { rows } = await db.query('SELECT portal_language FROM suppliers WHERE id = $1', [supplierId]); return LANGS.includes(rows[0]?.portal_language) ? rows[0].portal_language : 'zh'; }
  catch { return 'zh'; }
}
async function buyerLanguage(caseId) {
  try {
    const { rows } = await db.query("SELECT message FROM return_case_buyer_messages WHERE case_id = $1 AND sender_role = 'buyer' ORDER BY created_at, id LIMIT 1", [caseId]);
    return rows[0] && !isMixed(rows[0].message) ? detectLang(rows[0].message) : 'en';
  } catch { return 'en'; }
}

// ---- what each endpoint sends ----
async function forAdmin(payload) {
  const [p] = await localizeFields([payload], ['reason'], 'en');
  // patch-return-lanes: each Leap message also carries what its reader got (sentAs, in the buyer's or the supplier's language), for the lanes view
  let buyerLang = 'en'; let supplierLang = 'zh';
  try {
    buyerLang = await buyerLanguage(payload.id);
    const { rows } = await db.query('SELECT supplier_id FROM supplier_sub_orders WHERE id = $1', [payload.subOrderId]);
    if (rows[0]) supplierLang = await supplierLanguage(rows[0].supplier_id);
  } catch { /* keep the defaults */ }
  const sentAs = async (messages, lang) => {
    if (!lang || lang === 'en') return messages;
    const loc = await localizeMessages(messages, lang, ['admin']);
    return messages.map((m, i) => (m.senderRole === 'admin' && loc[i] && loc[i].originalMessage ? { ...m, sentAs: loc[i].message, sentLang: lang } : m));
  };
  return {
    ...p,
    buyerLanguage: buyerLang, supplierLanguage: supplierLang,
    buyerMessages: await sentAs(await localizeMessages(payload.buyerMessages, 'en', ['buyer']), buyerLang),
    supplierMessages: await sentAs(await localizeMessages(payload.supplierMessages, 'en', ['supplier', 'buyer']), supplierLang),
    hubMessages: await localizeMessages(payload.hubMessages, 'en', ['hub']),
  };
}
const forAdminList = (cases) => localizeFields(cases, ['reason'], 'en');
async function forSupplierList(cases, supplierId) {
  return localizeFields(cases, ['reason', 'buyerRequest'], await supplierLanguage(supplierId));
}
async function forSupplierCase(payload, supplierId) {
  const lang = await supplierLanguage(supplierId);
  const [p] = await localizeFields([payload], ['reason', 'buyerRequest'], lang);
  return { ...p, messages: await localizeMessages(payload.messages, lang, ['admin', 'buyer']) };
}
async function forBuyer(payload, caseId) {
  return { ...payload, messages: await localizeMessages(payload.messages, await buyerLanguage(caseId), ['admin']) };
}
/** For the admins' bell: the message in English (the original when it cannot be translated). */
async function toEnglish(text) {
  const map = await translateTexts([String(text || '').trim()], 'en');
  const tr = map.get(String(text || '').trim());
  return tr ? tr.text : text;
}

module.exports = { detectLang, isMixed, translateTexts, localizeMessages, localizeFields, forAdmin, forAdminList, forSupplierList, forSupplierCase, forBuyer, toEnglish, supplierLanguage, buyerLanguage };
