// patch-products-go-live: thousands of products a day (mockup "Mass product listing").
//   1. Texts filled in: a submitted product gets English and Arabic names and descriptions by machine translation (DeepL or Google),
//      marked "auto · check" (texts_auto) until a person edits them. Only empty texts are filled; a person's text is never replaced.
//   2. Automatic checks on every submitted product (photos, names, part, price against the same part's other prices, duplicate OE).
//   3. The admin's rules (Products -> Moderation -> Rules, off until turned on): a trusted supplier's product that passes goes live at once;
//      1 in N of those is shown to a person afterwards (spot check).
//   4. Once a day: the admin's summary, and each supplier's "went live" news.
// Runs right after a submission (best effort) and every 15 minutes (orderResponse/check.js). Safe to run twice: each product is claimed
// with an atomic UPDATE ... WHERE auto_checked_at IS NULL before anything is done.
const db = require('../../../db/pool');
const mt = require('../shared/machineTranslate');
const { createNotification } = require('../notifications/helpers');

class RulesError extends Error { constructor(m) { super(m); this.name = 'RulesError'; this.status = 400; } }

const NAME_MAX = 100;
const DESC_MIN = 100;
const DESC_MAX = 250;      // patch-human-descriptions: about 250 characters (was 150)
const { describe, isOldAuto } = require('./describe');      // patch-human-descriptions
const { readSides, withSide } = require('./sideWords');      // patch-side-words
const HAS_CHINESE = /[㐀-鿿豈-﫿]/;
const oeKey = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- rules
const LIMITS = { priceBandPct: [10, 300], minApproved: [0, 500], maxRejectedPct: [0, 50], spotOneIn: [1, 200], summaryHour: [0, 23] };
async function getRules(q = db) {
  const { rows } = await q.query('SELECT * FROM product_live_rules WHERE id = 1');
  const r = rows[0] || {};
  return {
    enabled: false,      // patch-moderation-everything: nothing goes live without an admin (the rule is off for good)
    priceBandPct: r.price_band_pct == null ? 50 : Number(r.price_band_pct),
    minApproved: r.min_approved == null ? 20 : Number(r.min_approved),
    maxRejectedPct: r.max_rejected_pct == null ? 5 : Number(r.max_rejected_pct),
    spotOneIn: r.spot_one_in == null ? 20 : Number(r.spot_one_in),
    onSpotReject: r.on_spot_reject || 'distrust',
    tell: r.tell || 'daily',
    summaryHour: r.summary_hour == null ? 10 : Number(r.summary_hour),
    updatedAt: r.updated_at || null,
    translationReady: mt.isConfigured(),
  };
}
async function saveRules(body, adminId) {
  const b = body || {};
  const next = { ...(await getRules()) };
  for (const key of Object.keys(LIMITS)) {
    if (b[key] === undefined) continue;
    const v = Number(b[key]); const [lo, hi] = LIMITS[key];
    if (!Number.isFinite(v) || v < lo || v > hi) throw new RulesError(`${key} must be between ${lo} and ${hi}.`);
    next[key] = key === 'priceBandPct' || key === 'maxRejectedPct' ? Math.round(v * 10) / 10 : Math.round(v);
  }
  if (b.enabled !== undefined) { if (typeof b.enabled !== 'boolean') throw new RulesError('enabled must be true or false.'); if (b.enabled) throw new RulesError('Every product is approved by an admin: products cannot go live by themselves.'); next.enabled = false; }      // patch-moderation-everything
  if (b.onSpotReject !== undefined) { if (!['distrust', 'hide'].includes(b.onSpotReject)) throw new RulesError('onSpotReject must be distrust or hide.'); next.onSpotReject = b.onSpotReject; }
  if (b.tell !== undefined) { if (!['every', 'daily', 'fail'].includes(b.tell)) throw new RulesError('tell must be every, daily or fail.'); next.tell = b.tell; }
  await db.query(
    `INSERT INTO product_live_rules (id, enabled, price_band_pct, min_approved, max_rejected_pct, spot_one_in, on_spot_reject, tell, summary_hour, updated_at, updated_by)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, now(), $9)
     ON CONFLICT (id) DO UPDATE SET enabled = $1, price_band_pct = $2, min_approved = $3, max_rejected_pct = $4, spot_one_in = $5, on_spot_reject = $6,
       tell = $7, summary_hour = $8, updated_at = now(), updated_by = $9`,
    [next.enabled, next.priceBandPct, next.minApproved, next.maxRejectedPct, next.spotOneIn, next.onSpotReject, next.tell, next.summaryHour, adminId || null]
  );
  return getRules();
}

async function event(productId, supplierId, kind, detail, q = db) {
  await q.query('INSERT INTO product_flow_events (product_id, supplier_id, kind, detail) VALUES ($1, $2, $3, $4)', [productId, supplierId || null, kind, detail ? JSON.stringify(detail) : null]);
}

// ---------------------------------------------------------------- the facts about products (texts, cars, photos)
function yearsText(years) {
  const ys = [...new Set(years.map(Number))].sort((a, b) => a - b);
  const parts = []; let start = null; let prev = null;
  for (const y of ys) {
    if (start === null) { start = y; prev = y; continue; }
    if (y === prev + 1) { prev = y; continue; }
    parts.push(start === prev ? `${start}` : `${start}–${prev}`); start = y; prev = y;
  }
  if (start !== null) parts.push(start === prev ? `${start}` : `${start}–${prev}`);
  return parts.join(', ');
}
async function facts(ids, q = db) {
  if (!ids.length) return [];
  const [{ rows: products }, { rows: cars }, { rows: photos }] = await Promise.all([
    q.query(`SELECT p.*, s.verification_status, s.frozen_at, s.distrusted_at, s.created_at AS supplier_created_at,
                    pc.name_en AS category_name, cp.name_ar AS part_name_ar      -- patch-human-descriptions
             FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
             LEFT JOIN product_categories pc ON pc.id = p.category
             LEFT JOIN category_parts cp ON cp.category_id = p.category AND cp.name_en = p.part
             WHERE p.id = ANY($1)`, [ids]),
    q.query(`SELECT pfe.product_id, pfe.generation_id, pfe.year, vb.name AS brand, vb.name_ar AS brand_ar, vm.name AS model, vm.name_ar AS model_ar, vg.year_start
             FROM product_fitment_entries pfe JOIN vehicle_generations vg ON vg.id = pfe.generation_id
             JOIN vehicle_models vm ON vm.id = vg.model_id JOIN vehicle_brands vb ON vb.id = vm.brand_id
             WHERE pfe.product_id = ANY($1)`, [ids]),
    q.query('SELECT product_id, COUNT(*)::int AS n FROM product_images WHERE product_id = ANY($1) GROUP BY product_id', [ids]),
  ]);
  const byProduct = new Map(products.map((p) => [p.id, { ...p, cars: [], generations: [], photoCount: 0 }]));
  const groups = new Map();
  cars.forEach((c) => {
    const p = byProduct.get(c.product_id); if (!p) return;
    p.generations.push(c.generation_id);
    const k = `${c.product_id}|${c.brand}|${c.model}`;
    if (!groups.has(k)) groups.set(k, { productId: c.product_id, brand: c.brand, model: c.model, brandAr: c.brand_ar || c.brand, modelAr: c.model_ar || c.model, years: [] });
    groups.get(k).years.push(c.year || c.year_start);
  });
  groups.forEach((g) => byProduct.get(g.productId).cars.push(g));
  photos.forEach((r) => { const p = byProduct.get(r.product_id); if (p) p.photoCount = r.n; });
  return [...byProduct.values()];
}
const carLabel = (p, ar = false, max = 2) => {
  const list = p.cars.map((c) => `${ar ? c.brandAr : c.brand} ${ar ? c.modelAr : c.model} ${yearsText(c.years)}`.trim());
  if (!list.length) return '';
  return list.length > max ? `${list.slice(0, max).join(', ')} ${ar ? 'وغيرها' : 'and more'}` : list.join(ar ? '، ' : ', ');
};

// sentences joined until the text is long enough, never longer than the maximum (cut at a word)
function fitText(sentences, min, max) {
  let out = '';
  for (const s of sentences.filter(Boolean)) {
    const next = out ? `${out} ${s}` : s;
    if (next.length > max) { if (out.length >= min) break; continue; }
    out = next;
    if (out.length >= min) break;
  }
  if (out.length > max) out = out.slice(0, max).replace(/\s+\S*$/, '');
  return out;
}
const POSITION_EN = { Front: 'Front', Rear: 'Rear', Left: 'Left side', Right: 'Right side', Upper: 'Upper', Lower: 'Lower' };
function englishDescription(p, nameEn) {
  const what = clean(p.part) || nameEn;
  const car = carLabel(p, false, 2) || carLabel(p, false, 1);
  return fitText([
    car ? `${what} for ${car}.` : `${what}.`,
    p.oem_number ? `OE number ${clean(p.oem_number)}.` : null,
    p.position && POSITION_EN[p.position] ? `Position: ${POSITION_EN[p.position]}.` : null,
    'Checked at the Leap hub before it ships.',
    'Please match the OE number with your old part.',
    'Ships from China with tracking.',
  ], DESC_MIN, DESC_MAX);
}
const AR_EXTRA = ['يتم فحصه في مركز ليب قبل الشحن.', 'يرجى مطابقة رقم القطعة الأصلي مع القطعة القديمة.', 'يُشحن من الصين مع رقم تتبع.'];
function fitArabic(text) {
  let t = clean(text);
  for (const s of AR_EXTRA) { if (t.length >= DESC_MIN) break; if ((`${t} ${s}`).length <= DESC_MAX) t = `${t} ${s}`; }
  if (t.length > DESC_MAX) t = t.slice(0, DESC_MAX).replace(/\s+\S*$/, '');
  return t;
}
function withCar(name, p, min, ar) {
  let n = clean(name);
  if (n.length < min) { const car = carLabel(p, ar, 1); if (car) n = `${n} – ${car}`; }
  return n.length > NAME_MAX ? n.slice(0, NAME_MAX).replace(/\s+\S*$/, '') : n;
}

/** patch-human-descriptions: the English and Arabic descriptions Leap writes itself (describe.js), for a product of facts() */
function humanTexts(p, version = null) {
  return describe({ ...p, cars: p.cars }, version);
}

/** Fills the empty English/Arabic names and descriptions of these products. Returns how many were filled.
 *  Names need DeepL or Google; descriptions are written by Leap itself (patch-human-descriptions), with or without them. */
async function fillTexts(list, mins) {
  if (!mt.isConfigured()) return fillDescriptionsOnly(list);
  const todo = list.filter((p) => !p.name_ar || !p.description || !p.description_ar || !p.name || HAS_CHINESE.test(p.name));
  if (!todo.length) return 0;
  // patch-side-words: the left / right words are taken out before translating, and Leap writes the side itself (sideWords.js)
  const sides = new Map(todo.map((p) => [p.id, readSides(clean(p.name_zh || p.name))]));
  const source = (p) => clean(sides.get(p.id).rest);
  const fromLang = (p) => (HAS_CHINESE.test(source(p)) ? 'zh' : 'en');
  const enNames = await Promise.all(todo.map(async (p) => (fromLang(p) === 'en' ? source(p) : null)));
  const needEn = todo.filter((p, i) => enNames[i] === null);
  if (needEn.length) {
    const t = await mt.translateMany(needEn.map(source), 'zh', 'en');
    needEn.forEach((p, k) => { enNames[todo.indexOf(p)] = t[k]; });
  }
  const arNamesZh = todo.filter((p) => fromLang(p) === 'zh');
  const arNamesEn = todo.filter((p) => fromLang(p) === 'en');
  const arName = new Map();
  if (arNamesZh.length) (await mt.translateMany(arNamesZh.map(source), 'zh', 'ar')).forEach((t, k) => arName.set(arNamesZh[k].id, t));
  if (arNamesEn.length) (await mt.translateMany(arNamesEn.map(source), 'en', 'ar')).forEach((t, k) => arName.set(arNamesEn[k].id, t));
  // patch-human-descriptions: written by Leap from the part, the name's details and the car (no translation needed)
  const written = todo.map((p) => humanTexts(p));
  const descEn = written.map((w) => w.en);
  const descAr = written.map((w) => w.ar);
  let filled = 0;
  for (let i = 0; i < todo.length; i += 1) {
    const p = todo[i];
    const side = sides.get(p.id);      // patch-side-words
    const nameEn = (!p.name || HAS_CHINESE.test(p.name)) ? withCar(withSide(enNames[i], side, 'en'), p, mins.en, false) : null;
    const nameAr = !p.name_ar ? withCar(arName.get(p.id) ? withSide(arName.get(p.id), side, 'ar') : '', p, mins.ar, true) : null;
    const dEn = !p.description ? descEn[i] : null;
    const dAr = !p.description_ar ? descAr[i] : null;      // patch-human-descriptions
    // only empty texts (and an English name that is still Chinese); the row must still be waiting for review
    const { rows: updated } = await db.query(
      `UPDATE products SET name = COALESCE($2, name), name_ar = COALESCE($3, name_ar), description = COALESCE($4, description),
              description_ar = COALESCE($5, description_ar), texts_auto = true
       WHERE id = $1 AND status = 'translating' RETURNING id`,
      [p.id, nameEn || null, nameAr || null, dEn || null, dAr || null]
    );
    if (updated.length) {
      filled += 1;
      Object.assign(p, { name: nameEn || p.name, name_ar: nameAr || p.name_ar, description: dEn || p.description, description_ar: dAr || p.description_ar, texts_auto: true });
    }
  }
  return filled;
}

/** patch-human-descriptions: no translation service: only the empty descriptions are written (names wait for a person) */
async function fillDescriptionsOnly(list) {
  let filled = 0;
  for (const p of list) {
    if (p.description && p.description_ar) continue;
    const w = humanTexts(p);
    const { rows } = await db.query(
      `UPDATE products SET description = COALESCE(NULLIF(description, ''), $2), description_ar = COALESCE(NULLIF(description_ar, ''), $3), texts_auto = true
       WHERE id = $1 AND status = 'translating' RETURNING description, description_ar`, [p.id, w.en, w.ar]);
    if (rows.length) { filled += 1; Object.assign(p, { description: rows[0].description, description_ar: rows[0].description_ar, texts_auto: true }); }
  }
  return filled;
}

/** patch-human-descriptions: Moderation's "Write again": a product's descriptions in version v (its own version when v is not given).
 *  replaceable: its saved English description is empty or Leap's old automatic text (the review screen then fills the new one in). */
async function writeDescriptions(productId, version = null) {
  const [p] = await facts([productId]);
  if (!p) return null;
  const w = humanTexts(p, version);
  return { descriptionEn: w.en, descriptionAr: w.ar, version: w.version, versions: w.versions, from: w.from,
    replaceable: !clean(p.description) || isOldAuto(p.description), oldEn: p.description || '', oldAr: p.description_ar || '' };
}

// ---------------------------------------------------------------- checks
async function priceProblem(p, bandPct, q = db) {
  if (!p.category || !p.part) return null;
  const { rows } = await q.query(
    `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS median, COUNT(*)::int AS n
     FROM products WHERE status = 'active' AND deleted_at IS NULL AND category = $1 AND part = $2 AND currency_code = $3 AND id <> $4 AND price > 0`,
    [p.category, p.part, p.currency_code, p.id]
  );
  const r = rows[0];
  if (!r || Number(r.n) < 3 || !r.median) return null;      // too few others to compare: no price check
  const m = Number(r.median); const price = Number(p.price);
  const lo = m * (1 - Math.min(bandPct, 99) / 100); const hi = m * (1 + bandPct / 100);
  if (price < lo || price > hi) return `Price ${price} ${p.currency_code} is far from other prices for this part (middle ${Math.round(m)} ${p.currency_code})`;
  return null;
}
async function checkProduct(p, reqs, mins, rules, q = db) {
  const problems = [];
  const minPhotos = reqs.photos_required ? Number(reqs.min_photos) || 0 : 0;
  if (p.photoCount < minPhotos) problems.push(`${p.photoCount} photo(s): needs ${minPhotos}`);
  if (reqs.video_required && !p.video_url) problems.push('No video');
  if (!p.category || !p.part) problems.push('No category or part');
  if (readSides(p.name_zh || p.name).kind === 'check') problems.push('Check the side: the name says 左右 (a pair, or one part for either side?)');      // patch-side-words
  if (!p.generations.length) problems.push('No car');
  const len = (s) => clean(s).length;
  if (!p.name || HAS_CHINESE.test(p.name) || len(p.name) < mins.en || len(p.name) > NAME_MAX) problems.push('English name missing or wrong length');
  if (!p.name_ar || HAS_CHINESE.test(p.name_ar) || len(p.name_ar) < mins.ar || len(p.name_ar) > NAME_MAX) problems.push('Arabic name missing or wrong length');
  if (!p.description || HAS_CHINESE.test(p.description) || len(p.description) < DESC_MIN || len(p.description) > DESC_MAX) problems.push('English description missing or wrong length');
  if (!p.description_ar || HAS_CHINESE.test(p.description_ar) || len(p.description_ar) < DESC_MIN || len(p.description_ar) > DESC_MAX) problems.push('Arabic description missing or wrong length');
  const price = await priceProblem(p, rules.priceBandPct, q);
  if (price) problems.push(price);
  if (p.oem_number && p.generations.length) {
    const { rows } = await q.query(
      `SELECT p.id, p.oem_number FROM products p JOIN product_fitment_entries pfe ON pfe.product_id = p.id
       WHERE p.supplier_id = $1 AND p.id <> $2 AND p.status = 'active' AND p.deleted_at IS NULL AND pfe.generation_id = ANY($3)`,
      [p.supplier_id, p.id, p.generations]
    );
    if (rows.some((r) => oeKey(r.oem_number) === oeKey(p.oem_number))) problems.push('Same OE number already on sale from this supplier for this car');
  }
  return problems;
}

/** Is this supplier trusted by the rules? { trusted, why } */
async function trust(supplierId, p, rules, q = db) {
  if (p.verification_status !== 'verified') return { trusted: false, why: 'Supplier not verified' };
  if (p.frozen_at) return { trusted: false, why: 'Supplier frozen' };
  if (p.distrusted_at) return { trusted: false, why: 'A spot check was rejected' };
  const { rows: [a] } = await q.query(
    `SELECT COUNT(*)::int AS n FROM products WHERE supplier_id = $1 AND deleted_at IS NULL
       AND (went_live_by = 'person' OR (went_live_by IS NULL AND status = 'active'))`, [supplierId]);
  if (Number(a.n) < rules.minApproved) return { trusted: false, why: `${a.n} products approved by a person (needs ${rules.minApproved})` };
  const { rows: [r] } = await q.query(
    `SELECT COUNT(*) FILTER (WHERE kind = 'rejected')::int AS rej, COUNT(*) FILTER (WHERE kind IN ('rejected', 'approved'))::int AS all_
     FROM product_flow_events WHERE supplier_id = $1 AND created_at > now() - interval '30 days'`, [supplierId]);
  const pct = Number(r.all_) ? (100 * Number(r.rej)) / Number(r.all_) : 0;
  if (pct > rules.maxRejectedPct) return { trusted: false, why: `${Math.round(pct)}% rejected in 30 days (at most ${rules.maxRejectedPct}%)` };
  return { trusted: true, why: null };
}

async function requirements(q = db) {
  const { rows } = await q.query('SELECT * FROM product_requirements WHERE id = 1');
  const r = rows[0] || { min_photos: 2, photos_required: true, video_required: false };
  return { reqs: r, mins: { en: Number(r.name_min_en) || 15, ar: Number(r.name_min_ar) || 15 } };
}

/**
 * Products waiting for review that were not checked yet (or only these ids): claim, fill texts, check, and go live when the rules allow.
 * Returns { checked, live, texts }.
 */
let running = false;
async function processNew(ids = null, { limit = 200 } = {}) {
  if (running && !ids) return { checked: 0, live: 0, texts: 0, busy: true };
  running = !ids ? true : running;
  try {
    const { rows } = await db.query(
      `UPDATE products SET auto_checked_at = now()
       WHERE auto_checked_at IS NULL AND status = 'translating'      -- checked again after a wait for a row lock: only one run claims it
         AND id IN (SELECT id FROM products WHERE status = 'translating' AND auto_checked_at IS NULL AND deleted_at IS NULL
                    ${ids ? 'AND id = ANY($2)' : ''} ORDER BY created_at LIMIT $1)
       RETURNING id`,
      ids ? [limit, ids] : [limit]
    );
    if (!rows.length) return { checked: 0, live: 0, texts: 0 };
    const rules = await getRules();
    const { reqs, mins } = await requirements();
    const list = await facts(rows.map((r) => r.id));
    let texts = 0;
    for (let i = 0; i < list.length; i += 50) {
      try { texts += await fillTexts(list.slice(i, i + 50), mins); } catch (err) { console.error('[product-flow] translation failed (the products wait for a person):', err.message); }
    }
    let live = 0;
    for (const p of list) {
      const problems = await checkProduct(p, reqs, mins, rules);
      const t = await trust(p.supplier_id, p, rules);
      const goLive = false;      // patch-moderation-everything: only an admin's Approve makes a product live
      if (goLive) {
        const spot = Math.random() < 1 / rules.spotOneIn;
        const { rows: wentLive } = await db.query(
          `UPDATE products SET status = 'active', went_live_by = 'rules', spot_check_due = $2, auto_problems = '{}',
                  rejection_reasons = NULL, rejection_note = NULL, rejected_at = NULL
           WHERE id = $1 AND status = 'translating' RETURNING id`, [p.id, spot]);
        if (wentLive.length) {
          live += 1;
          await event(p.id, p.supplier_id, 'live_by_rules', { spotCheck: spot });
          try { require('../supplierGaps/bonus').onProductLive(p.id); } catch { /* best effort */ }
          continue;
        }
      }
      await db.query('UPDATE products SET auto_problems = $2 WHERE id = $1', [p.id, problems]);
      await event(p.id, p.supplier_id, 'checked', { problems, trusted: t.trusted, why: t.why, rulesOn: rules.enabled });
    }
    if (rules.tell === 'every' && live) await tellAdmins(`${live} product(s) went live by the rules`, 'Open Moderation to see them; spot checks are in the list.');
    return { checked: list.length, live, texts };
  } finally {
    if (!ids) running = false;
  }
}
/** Right after a submission: check these products soon, without making the supplier wait. */
function processSoon(ids) {
  const list = (ids || []).filter(Boolean);
  if (!list.length) return;
  setTimeout(() => { processNew(list, { limit: list.length }).catch((err) => console.error('[product-flow] check failed (retried in 15 minutes):', err.message)); }, 50);
}

async function tellAdmins(title, body, q = db) {
  const { rows } = await q.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', title, body }, q);
}

/** After a person approves or rejects in Moderation: the history, the spot check, and "stop trusting" when a spot check is rejected. */
async function afterModeration(q, productId, action) {
  const { rows: [p] } = await q.query('SELECT id, supplier_id, spot_check_due, went_live_by FROM products WHERE id = $1', [productId]);
  if (!p) return;
  await event(productId, p.supplier_id, action === 'approve' ? 'approved' : 'rejected', p.spot_check_due ? { spotCheck: true } : null, q);
  if (p.spot_check_due) {
    await q.query('UPDATE products SET spot_check_due = false WHERE id = $1', [productId]);
    if (action === 'reject') {
      const rules = await getRules(q);
      if (rules.onSpotReject === 'distrust') await q.query('UPDATE suppliers SET distrusted_at = now() WHERE id = $1', [p.supplier_id]);
    }
  }
  await q.query('UPDATE products SET texts_auto = false WHERE id = $1 AND $2 = \'approve\'', [productId, action]);
}

// ---------------------------------------------------------------- once a day
const hourIn = (now, tz) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(now)) % 24;
const dayIn = (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

async function adminSummary(now) {
  const rules = await getRules();
  if (hourIn(now, 'Asia/Riyadh') !== rules.summaryHour) return false;
  const { rows: [r] } = await db.query('SELECT last_summary_at FROM product_live_rules WHERE id = 1');
  if (r && r.last_summary_at && dayIn(new Date(r.last_summary_at), 'Asia/Riyadh') === dayIn(now, 'Asia/Riyadh')) return false;
  const claim = await db.query("UPDATE product_live_rules SET last_summary_at = $1::timestamptz WHERE id = 1 AND (last_summary_at IS NULL OR last_summary_at < $1::timestamptz - interval '20 hours') RETURNING id" /* patch-log-fixes: it failed every time ("timestamp < interval") */, [now.toISOString()]);
  if (!claim.rows.length) return false;
  const { rows: [c] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE kind = 'live_by_rules')::int AS live, COUNT(*) FILTER (WHERE kind = 'approved')::int AS approved,
            COUNT(*) FILTER (WHERE kind = 'rejected')::int AS rejected
     FROM product_flow_events WHERE created_at > $1::timestamptz - interval '1 day'`, [now.toISOString()]);
  const { rows: [w] } = await db.query(
    "SELECT COUNT(*) FILTER (WHERE status = 'translating')::int AS waiting, COUNT(*) FILTER (WHERE spot_check_due)::int AS spots FROM products WHERE deleted_at IS NULL");
  if (rules.tell === 'fail' && !Number(w.waiting)) return true;
  await tellAdmins('Products: the day in short',
    `Went live by the rules: ${c.live} · approved by a person: ${c.approved} · rejected: ${c.rejected} · waiting for review: ${w.waiting} · spot checks to do: ${w.spots}.`);
  return true;
}

const NEWS = {
  zh: (l, f, w) => ({ title: '今日商品审核结果', body: `${l} 个商品已上架 · ${f} 个需要修改 · ${w} 个审核中。需要修改的商品在「我的草稿」中。` }),
  en: (l, f, w) => ({ title: 'Your products today', body: `${l} went live · ${f} need a fix · ${w} waiting for review. The ones to fix are in My Drafts.` }),
};
/** Each supplier's "went live" news, once a day at 12:00 China time; nothing on a day without change. */
async function supplierNews(now) {
  if (hourIn(now, 'Asia/Shanghai') !== 12) return 0;
  const { rows } = await db.query(
    `SELECT s.id, s.name, s.portal_language, s.contact_email, s.last_live_news_at,
            (SELECT COUNT(*)::int FROM products p WHERE p.supplier_id = s.id AND p.went_live_at > COALESCE(s.last_live_news_at, $1::timestamptz - interval '1 day')) AS live,
            (SELECT COUNT(*)::int FROM products p WHERE p.supplier_id = s.id AND p.rejected_at > COALESCE(s.last_live_news_at, $1::timestamptz - interval '1 day')) AS fix,
            (SELECT COUNT(*)::int FROM products p WHERE p.supplier_id = s.id AND p.status = 'translating' AND p.deleted_at IS NULL) AS waiting
     FROM suppliers s
     WHERE s.last_live_news_at IS NULL OR s.last_live_news_at < $1::timestamptz - interval '20 hours'`, [now.toISOString()]);
  let sent = 0;
  for (const s of rows) {
    const claim = await db.query("UPDATE suppliers SET last_live_news_at = $2 WHERE id = $1 AND (last_live_news_at IS NULL OR last_live_news_at < $2::timestamptz - interval '20 hours') RETURNING id", [s.id, now.toISOString()]);
    if (!claim.rows.length) continue;
    if (!Number(s.live) && !Number(s.fix)) continue;      // nothing changed today: no message
    const lang = s.portal_language === 'zh' || !s.portal_language ? 'zh' : 'en';
    const msg = NEWS[lang](s.live, s.fix, s.waiting);
    const { rows: users } = await db.query("SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [s.id]);
    for (const u of users) await createNotification({ userId: u.id, type: 'supplier_message', title: msg.title, body: msg.body });
    try {
      const { sendTransactionalEmail } = require('../email/client');
      const { wrapEmailBody } = require('../email/templates');
      const to = s.contact_email || (users[0] && users[0].email);
      const both = `${NEWS.zh(s.live, s.fix, s.waiting).body}<br><br>${NEWS.en(s.live, s.fix, s.waiting).body}`;
      if (to) await sendTransactionalEmail({ to, subject: `Leap: ${s.live} products went live / ${s.live} 个商品已上架`, html: wrapEmailBody({ heading: msg.title, bodyHtml: `<p>${both}</p>` }), text: `${NEWS.zh(s.live, s.fix, s.waiting).body}\n\n${NEWS.en(s.live, s.fix, s.waiting).body}`, fallbackLogLabel: 'supplier-live-news' });
    } catch (err) { console.error('[product-flow] news email failed (non-fatal):', err.message); }
    sent += 1;
  }
  return sent;
}

/** Every 15 minutes (orderResponse/check.js). */
async function runProductFlow(now = new Date()) {
  const done = {};
  const r = await processNew(null, { limit: 300 });
  if (r.checked) Object.assign(done, r);
  try { if (await adminSummary(now)) done.summary = true; } catch (err) { console.error('[product-flow] summary failed (non-fatal):', err.message); }
  try { const n = await supplierNews(now); if (n) done.news = n; } catch (err) { console.error('[product-flow] supplier news failed (non-fatal):', err.message); }
  return done;
}

/** The product's automatic history (for the admin). */
async function history(productId) {
  const { rows } = await db.query('SELECT kind, detail, created_at FROM product_flow_events WHERE product_id = $1 ORDER BY created_at', [productId]);
  return rows.map((r) => ({ kind: r.kind, detail: r.detail, at: r.created_at }));
}

module.exports = {
  RulesError, getRules, saveRules, processNew, processSoon, afterModeration, runProductFlow, history, adminSummary, supplierNews,
  englishDescription, fitText, fitArabic, yearsText, checkProduct, trust, facts, fillTexts,
  writeDescriptions, humanTexts,      // patch-human-descriptions
};
