// patch-supplier-gaps-2 (migration 176): Leap is hiring, part 2.
//   logSearch       every storefront search is logged with how many results it found and the car model it names (when recognised);
//                   a search that found NOTHING for a model alerts the suppliers whose Main brands include that model's brand:
//                   bell, at most once per supplier, model and day
//   tellHiring      Leap marks a model "hiring": the suppliers of that brand get a bell
//   weekly email    Mondays (from 06:00 UTC = 09:00 Riyadh): "N new gaps in your brands", only what is new since the last one, only when
//                   there is something new; a supplier can turn it off (Opportunities page)
// Messages in the supplier's portal language (+ English). Best effort: never slows or breaks a search.
const db = require('../../../db/pool');

const say = (lang, zh, en, tr, ar) => (lang === 'zh' ? zh : lang === 'tr' ? tr : lang === 'ar' ? ar : en);
const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- the car models, for recognising them in a search (kept 10 minutes)
let modelCache = { at: 0, list: [] };
async function models() {
  if (Date.now() - modelCache.at < 10 * 60 * 1000 && modelCache.list.length) return modelCache.list;
  const { rows } = await db.query('SELECT m.id, m.brand_id, lower(trim(m.name)) AS name, lower(trim(b.name)) AS brand, m.name AS label, b.name AS brand_label FROM vehicle_models m JOIN vehicle_brands b ON b.id = m.brand_id');
  modelCache = { at: Date.now(), list: rows };
  return rows;
}
/** The model a search names: the one whose name is in the text (3+ letters), its brand named too if possible, the longest name first. */
async function modelInQuery(query) {
  const q = ` ${String(query || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  if (q.trim().length < 3) return null;
  const norm = (s) => ` ${String(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const hits = (await models()).filter((m) => m.name.length >= 3 && q.includes(norm(m.name)));
  if (!hits.length) return null;
  hits.sort((a, b) => Number(q.includes(norm(b.brand))) - Number(q.includes(norm(a.brand))) || b.name.length - a.name.length);
  return hits[0];
}

async function suppliersForBrand(brandId) {
  const { rows: brand } = await db.query('SELECT name, name_ar, name_zh FROM vehicle_brands WHERE id = $1', [brandId]);
  if (!brand.length) return [];
  const names = [brand[0].name, brand[0].name_ar, brand[0].name_zh].filter(Boolean).map((s) => s.trim().toLowerCase());
  const { rows } = await db.query(
    `SELECT s.id, s.name, s.country, s.portal_language, s.gap_emails_off, v.main_brands FROM suppliers s JOIN supplier_verification v ON v.supplier_id = s.id
     WHERE s.verification_status = 'verified' AND s.frozen_at IS NULL AND v.main_brands IS NOT NULL AND v.main_brands <> ''`);
  return rows.filter((r) => String(r.main_brands).split(/[,，、;；]/).some((n) => names.includes(n.trim().toLowerCase())));
}

function langOf(s) {
  try { return require('../email/supplierEmails').supplierEmailLang(s); } catch { return s.portal_language || 'en'; }
}
async function bell(supplierId, title, body) {
  const { createNotification } = require('../notifications/helpers');
  const { rows } = await db.query("SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplierId]);
  for (const u of rows) {
    try { await createNotification({ userId: u.id, type: 'supplier_opportunity', title, body, linkType: 'opportunities', linkId: null }); } catch (e) { console.error('[gaps] bell failed (non-fatal):', e.message); }
  }
}

/**
 * Logs a storefront search (replaces the plain INSERT in catalog/routes.js). modelId / generationId: the car the buyer had chosen.
 * Fire and forget: the caller does not wait.
 */
async function logSearch({ query, resultCount, modelId = null, generationId = null }) {
  try {
    let model = null;
    if (modelId) model = (await models()).find((m) => m.id === modelId) || null;
    if (!model && generationId) {
      const { rows } = await db.query('SELECT model_id FROM vehicle_generations WHERE id = $1', [generationId]);
      if (rows[0]) model = (await models()).find((m) => m.id === rows[0].model_id) || null;
    }
    if (!model) model = await modelInQuery(query);
    await db.query('INSERT INTO search_log (query, user_id, result_count, model_id) VALUES ($1, $2, $3, $4)', [String(query).trim().slice(0, 300), null, resultCount, model ? model.id : null]);
    if (model && resultCount === 0) await alertEmptySearch(model, query);
  } catch (err) { console.error('[search-log] Failed to log a real search query:', err.message); }
}

async function alertEmptySearch(model, query) {
  const sups = await suppliersForBrand(model.brand_id);
  for (const s of sups) {
    const { rows } = await db.query('INSERT INTO supplier_gap_alerts (supplier_id, model_id, query) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING supplier_id', [s.id, model.id, String(query).slice(0, 200)]);
    if (!rows.length) continue;      // already told today
    const lang = langOf(s);
    const car = `${model.brand_label} ${model.label}`;
    const q = String(query).trim().slice(0, 80);
    await bell(s.id,
      say(lang, `买家在找 ${car} 的配件`, `A buyer looked for ${car} parts`, `Bir alıcı ${car} parçası aradı`, `مشترٍ بحث عن قطع ${car}`),
      say(lang, `搜索“${q}”在 Leap 上没有结果。您经营这个品牌：要添加吗？`, `“${q}” found nothing on Leap. You sell this brand: add these parts?`, `“${q}” Leap'te sonuç vermedi. Bu markayı satıyorsunuz: bu parçaları ekleyin mi?`, `البحث «${q}» لم يجد شيئاً على Leap. أنت تبيع هذه الماركة: هل تضيف هذه القطع؟`));
  }
}

async function tellHiring(modelId) {
  try {
    const { rows } = await db.query(
      `SELECT m.id, m.name, m.brand_id, b.name AS brand, h.note, h.bonus_enabled, h.bonus_days FROM supplier_hiring h JOIN vehicle_models m ON m.id = h.model_id JOIN vehicle_brands b ON b.id = m.brand_id WHERE h.model_id = $1`, [modelId]);
    if (!rows.length) return;
    const h = rows[0];
    const car = `${h.brand} ${h.name}`;
    for (const s of await suppliersForBrand(h.brand_id)) {
      const lang = langOf(s);
      const bonus = h.bonus_enabled ? say(lang, ` 首位供应商奖励：${h.bonus_days} 天优先展示。`, ` First supplier bonus: featured for ${h.bonus_days} days.`, ` İlk tedarikçi ödülü: ${h.bonus_days} gün öne çıkarılma.`, ` مكافأة أول مورد: إبراز لمدة ${h.bonus_days} يوماً.`) : '';
      await bell(s.id, say(lang, `Leap 正在招募 ${car} 的供应商`, `Leap is hiring for ${car}`, `Leap ${car} için tedarikçi arıyor`, `Leap تبحث عن موردين لـ ${car}`),
        `${h.note ? `“${h.note}” ` : ''}${say(lang, '在“商机”中查看。', 'See Opportunities.', 'Fırsatlar sayfasına bakın.', 'راجع صفحة الفرص.')}${bonus}`);
    }
  } catch (err) { console.error('[gaps] could not tell the suppliers about hiring (non-fatal):', err.message); }
}

// ---- the weekly email
const isoWeek = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`;
};

async function sendDigest(s, gaps, week) {
  const all = gaps.brands.flatMap((b) => b.models.map((m) => ({ ...m, brandName: b.name })));
  const { rows: last } = await db.query('SELECT model_ids FROM supplier_gap_digests WHERE supplier_id = $1 ORDER BY sent_at DESC LIMIT 1', [s.id]);
  const before = new Set(last.length ? last[0].model_ids : []);
  const fresh = all.filter((m) => !before.has(m.id));
  if (!fresh.length) return false;
  // claim the week first (two servers, or a restart, never send it twice)
  const { rows: claimed } = await db.query('INSERT INTO supplier_gap_digests (supplier_id, week, model_ids) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING week', [s.id, week, all.map((m) => m.id)]);
  if (!claimed.length) return false;
  const lang = langOf(s);
  const langs = lang === 'en' ? ['en'] : [lang, 'en'];
  const top = fresh.slice(0, 8);
  const kind = (l, m) => (m.hiring ? say(l, 'Leap 正在招募', 'Leap is hiring', 'Leap arıyor', 'Leap توظّف') : m.kind === 'none' ? say(l, '暂无供应商', 'No supplier yet', 'Henüz tedarikçi yok', 'لا يوجد مورد بعد') : m.kind === 'few' ? say(l, '配件很少', 'Few parts', 'Az parça', 'قطع قليلة') : say(l, '缺少类别', 'Missing categories', 'Eksik kategoriler', 'فئات ناقصة'));
  const head = (l) => say(l, `您的品牌有 ${fresh.length} 个新空缺`, `${fresh.length} new gap${fresh.length === 1 ? '' : 's'} in your brands this week`, `Markalarınızda bu hafta ${fresh.length} yeni boşluk`, `${fresh.length} فجوة جديدة في ماركاتك هذا الأسبوع`);
  const intro = (l) => say(l, '买家在找这些车型的配件，而 Leap 上还没有人销售：', 'Buyers are looking for parts for these cars, and nobody sells them on Leap yet:', 'Alıcılar bu araçlar için parça arıyor ve Leap’te henüz kimse satmıyor:', 'يبحث المشترون عن قطع لهذه السيارات ولا أحد يبيعها على Leap بعد:');
  const rowsHtml = (l) => top.map((m) => `<tr><td style="padding:6px 0;border-bottom:1px solid #E4E6EA;"><b>${esc(m.brandName)} ${esc(m.name)}</b> <span style="font-size:12px;color:#8A5A12;">· ${esc(kind(l, m))}</span>${m.hiring && m.hiring.bonus ? ' <span style="font-size:12px;color:#0B3146;">⭐</span>' : ''}</td><td style="padding:6px 0;border-bottom:1px solid #E4E6EA;text-align:right;white-space:nowrap;">${m.demand.garage ? esc(say(l, `${m.demand.garage} 位买家`, `${m.demand.garage} buyers`, `${m.demand.garage} alıcı`, `${m.demand.garage} مشترٍ`)) : ''}</td></tr>`).join('');
  const more = fresh.length > top.length ? (l) => `<p style="font-size:12.5px;color:#6B7280;">${esc(say(l, `还有 ${fresh.length - top.length} 个`, `and ${fresh.length - top.length} more`, `ve ${fresh.length - top.length} tane daha`, `و${fresh.length - top.length} أخرى`))}</p>` : () => '';
  const off = (l) => say(l, '有新内容时才会发送。可在“商机”页面关闭此邮件。', 'Sent only when there is something new. Turn it off on the Opportunities page.', 'Yalnızca yeni bir şey olduğunda gönderilir. Fırsatlar sayfasından kapatabilirsiniz.', 'تُرسل فقط عند وجود جديد. يمكنك إيقافها من صفحة الفرص.');
  const cta = { zh: '查看空缺', en: 'See the gaps', tr: 'Boşlukları gör', ar: 'عرض الفجوات' };
  try {
    const { shell, section } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const body = (l) => `<p style="margin:0 0 10px;">${esc(intro(l))}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;">${rowsHtml(l)}</table>${more(l)}<p style="font-size:11.5px;color:#6B7280;margin-top:14px;">${esc(off(l))}</p>`;
    const html = shell(langs.map((l, i) => (i === 0 ? section({ heading: esc(head(l)), bodyHtml: body(l), ctaUrl: PORTAL(), ctaLabel: cta[l] || cta.en, dir: l === 'ar' ? 'rtl' : 'ltr' })
      : `<tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid #E4E6EA;"></div></td></tr><tr><td dir="ltr" style="padding: 8px 32px 24px 32px; font-size: 12.5px; color: #6B7280; line-height: 1.6;"><b>${esc(head(l))}</b><br>${body(l)}</td></tr>`)).join(''), { lang: langs[0] === 'ar' ? 'ar' : 'en' });
    const text = langs.map((l) => `${head(l)}\n\n${intro(l)}\n${top.map((m) => `- ${m.brandName} ${m.name} (${kind(l, m)})`).join('\n')}\n\n${off(l)}`).join('\n\n----------\n\n');
    const subject = langs.length > 1 ? `${head(langs[0])} · ${head('en')}` : head('en');
    const { rows: users } = await db.query("SELECT email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [s.id]);
    for (const u of users) await sendTransactionalEmail({ to: u.email, subject, html, text, fallbackLogLabel: 'supplier-gaps-weekly' });
  } catch (err) { console.error('[gaps] weekly email failed (non-fatal):', err.message); }
  return true;
}

async function runWeeklyDigest(now = new Date(), force = false) {
  if (!force && !(now.getUTCDay() === 1 && now.getUTCHours() >= 6)) return { sent: 0, skipped: 'not Monday morning' };
  const week = isoWeek(now);
  const gaps = require('./gaps');
  const { rows } = await db.query(
    `SELECT s.id, s.name, s.country, s.portal_language FROM suppliers s JOIN supplier_verification v ON v.supplier_id = s.id
     WHERE s.verification_status = 'verified' AND s.frozen_at IS NULL AND NOT s.gap_emails_off AND v.main_brands IS NOT NULL AND v.main_brands <> ''
       AND NOT EXISTS (SELECT 1 FROM supplier_gap_digests d WHERE d.supplier_id = s.id AND d.week = $1)`, [week]);
  let sent = 0;
  for (const s of rows) {
    try { if (await sendDigest(s, await gaps.forSupplier(s.id), week)) sent++; } catch (err) { console.error('[gaps] weekly email for one supplier failed (non-fatal):', err.message); }
  }
  return { sent, week };
}

function startScheduledGapDigest() {
  const tick = () => runWeeklyDigest().catch((err) => console.error('[gaps] weekly email run failed (non-fatal, will retry):', err.message));
  setTimeout(tick, 3 * 60 * 1000);
  setInterval(tick, 60 * 60 * 1000);      // hourly: on Monday it sends once per supplier (the week is claimed)
}

module.exports = { logSearch, modelInQuery, alertEmptySearch, tellHiring, runWeeklyDigest, startScheduledGapDigest, isoWeek, suppliersForBrand, bell, say, langOf };
