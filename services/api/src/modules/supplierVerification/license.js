// patch-license-expiry (migration 173): the business license's expiry date, the reminders and the automatic freeze.
//   7 days before   the supplier is reminded (bell + email, in their language)
//   expiry day      the supplier is told it expired and the store freezes in 10 days; Leap's admins are told
//   7 days after    the last warning: 3 days left
//   10 days after   the store is frozen (the usual freeze: products hidden, no new orders; orders already sent can be finished); admins told
// Each step happens once per expiry date. An admin who unfreezes is not overruled for that date; a new date (a new license) starts afresh.
// A new license uploaded while frozen for it does NOT unfreeze by itself: the admins are told to check it and unfreeze.
const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');

const SOON_DAYS = 7;
const FREEZE_AFTER_DAYS = 10;
const LAST_WARNING_DAYS = 3;      // before the freeze

const DAY = 24 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, '0');
// node-pg gives a `date` column as a Date at local midnight: read its local day (never toISOString, which can move it a day back)
const isoDay = (d) => (d instanceof Date ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : String(d).slice(0, 10));
const addDays = (iso, n) => new Date(Date.parse(`${isoDay(iso)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const today = () => isoDay(new Date());
const daysBetween = (a, b) => Math.round((Date.parse(`${isoDay(b)}T00:00:00Z`) - Date.parse(`${isoDay(a)}T00:00:00Z`)) / DAY);

/** Where a license stands: { status: none | no_expiry | valid | soon | expired | frozen, expiresOn, daysLeft, freezeOn }. */
function licenseState(v, supplier = null) {
  const empty = (status) => ({ status, expiresOn: null, daysLeft: null, freezeOn: null, overdue: false });
  if (!v) return empty('none');
  if (v.license_no_expiry) return empty('no_expiry');
  if (!v.license_expires_on) return empty('none');
  const expiresOn = isoDay(v.license_expires_on);
  const daysLeft = daysBetween(today(), expiresOn);
  const freezeOn = addDays(expiresOn, FREEZE_AFTER_DAYS);
  const frozenForIt = supplier && supplier.frozen_at && v.license_frozen_for && isoDay(v.license_frozen_for) === expiresOn;
  const status = frozenForIt ? 'frozen' : daysLeft < 0 ? 'expired' : daysLeft <= SOON_DAYS ? 'soon' : 'valid';
  // overdue: the freeze day has passed (an admin unfroze the store, or it was already frozen by an admin): no new freeze date to show
  return { status, expiresOn, daysLeft, freezeOn, overdue: daysLeft <= -FREEZE_AFTER_DAYS };
}

const fmt = (iso, lang) => new Date(`${isoDay(iso)}T00:00:00Z`).toLocaleDateString(lang === 'zh' ? 'zh-CN' : lang === 'ar' ? 'ar' : lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const CTA = { zh: '上传新的营业执照', en: 'Upload the new license', tr: 'Yeni ruhsatı yükle', ar: 'ارفع الرخصة الجديدة' };
const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';
const TEXTS = {
  soon: {
    zh: (d) => ['您的营业执照即将到期', `您的营业执照将于 ${d.exp} 到期（还有 ${d.days} 天）。请在认证资料中上传新的营业执照，以免店铺受影响。`],
    en: (d) => ['Your business license expires soon', `Your business license expires on ${d.exp} (in ${d.days} days). Upload the new license in Verification documents so your store keeps running.`],
    tr: (d) => ['İşletme ruhsatınızın süresi yakında doluyor', `İşletme ruhsatınızın süresi ${d.exp} tarihinde doluyor (${d.days} gün kaldı). Mağazanızın çalışmaya devam etmesi için yeni ruhsatı Doğrulama belgeleri bölümüne yükleyin.`],
    ar: (d) => ['تنتهي رخصتك التجارية قريباً', `تنتهي رخصتك التجارية في ${d.exp} (بعد ${d.days} أيام). ارفع الرخصة الجديدة في وثائق التحقق حتى يستمر متجرك في العمل.`],
  },
  expired: {
    zh: (d) => ['您的营业执照已到期', `您的营业执照已于 ${d.exp} 到期。请在 10 天内上传新的营业执照，否则您的店铺将于 ${d.freeze} 被自动冻结：商品将被隐藏，也不会收到新订单。`],
    en: (d) => ['Your business license has expired', `Your business license expired on ${d.exp}. Upload the new license within 10 days. If not, your store will be frozen automatically on ${d.freeze}: your products are hidden and you get no new orders.`],
    tr: (d) => ['İşletme ruhsatınızın süresi doldu', `İşletme ruhsatınızın süresi ${d.exp} tarihinde doldu. Yeni ruhsatı 10 gün içinde yükleyin. Aksi halde mağazanız ${d.freeze} tarihinde otomatik olarak dondurulacak: ürünleriniz gizlenir ve yeni sipariş almazsınız.`],
    ar: (d) => ['انتهت صلاحية رخصتك التجارية', `انتهت صلاحية رخصتك التجارية في ${d.exp}. ارفع الرخصة الجديدة خلال 10 أيام، وإلا سيتم تجميد متجرك تلقائياً في ${d.freeze}: تُخفى منتجاتك ولن تصلك طلبات جديدة.`],
  },
  last: {
    zh: (d) => ['还有 3 天：您的店铺将被冻结', `您的营业执照已于 ${d.exp} 到期。如果在 ${d.freeze} 之前没有上传新的营业执照，您的店铺将被自动冻结。请立即上传。`],
    en: (d) => ['3 days left: your store will be frozen', `Your business license expired on ${d.exp}. If the new license is not uploaded before ${d.freeze}, your store will be frozen automatically. Upload it now.`],
    tr: (d) => ['3 gün kaldı: mağazanız dondurulacak', `İşletme ruhsatınızın süresi ${d.exp} tarihinde doldu. Yeni ruhsat ${d.freeze} tarihinden önce yüklenmezse mağazanız otomatik olarak dondurulacak. Hemen yükleyin.`],
    ar: (d) => ['بقيت 3 أيام: سيتم تجميد متجرك', `انتهت صلاحية رخصتك التجارية في ${d.exp}. إذا لم تُرفع الرخصة الجديدة قبل ${d.freeze} فسيتم تجميد متجرك تلقائياً. ارفعها الآن.`],
  },
  frozen: {
    zh: () => ['您的店铺已因营业执照过期被冻结', '您的商品已被隐藏，也不会收到新订单；您仍可完成已接订单。请上传新的营业执照，Leap 审核后会为您解冻。'],
    en: () => ['Your store is frozen: your business license expired', 'Your products are hidden and you get no new orders; you can still finish the orders already sent to you. Upload the new license: Leap will check it and unfreeze your store.'],
    tr: () => ['Mağazanız donduruldu: işletme ruhsatınızın süresi doldu', 'Ürünleriniz gizlendi ve yeni sipariş almıyorsunuz; size gönderilmiş siparişleri yine de tamamlayabilirsiniz. Yeni ruhsatı yükleyin: Leap kontrol edip mağazanızı açacak.'],
    ar: () => ['تم تجميد متجرك: انتهت صلاحية رخصتك التجارية', 'تم إخفاء منتجاتك ولن تصلك طلبات جديدة، ويمكنك إكمال الطلبات المرسلة إليك. ارفع الرخصة الجديدة وستتحقق منها Leap وتعيد فتح متجرك.'],
  },
};

async function tellSupplier(supplier, step, data) {
  try {
    const { supplierEmailLang } = require('../email/supplierEmails');
    const { shell, section } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const lang = supplierEmailLang(supplier);
    const langs = lang === 'en' || !TEXTS[step][lang] ? ['en'] : [lang, 'en'];
    const parts = langs.map((l) => { const [h, b] = TEXTS[step][l]({ exp: fmt(data.expiresOn, l), freeze: fmt(data.freezeOn, l), days: data.daysLeft }); return { l, h, b }; });
    const divider = '<tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid #E4E6EA;"></div></td></tr>';
    const html = shell(parts.map((p, i) => (i === 0 ? section({ heading: p.h, bodyHtml: p.b, ctaUrl: PORTAL(), ctaLabel: CTA[p.l] || CTA.en, dir: p.l === 'ar' ? 'rtl' : 'ltr' })
      : `${divider}<tr><td dir="ltr" style="padding: 8px 32px 24px 32px; font-size: 12.5px; color: #6B7280; line-height: 1.6;"><b>${p.h}</b><br>${p.b}</td></tr>`)).join(''), { lang: langs[0] === 'ar' ? 'ar' : 'en' });
    const subject = parts.length > 1 ? `${parts[0].h} · ${parts[1].h}` : parts[0].h;
    const text = parts.map((p) => `${p.h}\n\n${p.b}`).join('\n\n----------\n\n');
    const { rows: users } = await db.query("SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplier.id]);
    for (const u of users) {
      try { await createNotification({ userId: u.id, type: 'supplier_verification', title: parts[0].h, body: parts[0].b, linkType: 'settings', linkId: 'verification' }); } catch (e) { console.error('[license] notification failed (non-fatal):', e.message); }
      try { await sendTransactionalEmail({ to: u.email, subject, html, text, fallbackLogLabel: `license-${step}` }); } catch (e) { console.error('[license] email failed (non-fatal):', e.message); }
    }
  } catch (err) { console.error('[license] could not tell the supplier (non-fatal):', err.message); }
}

async function tellAdmins(supplierId, title, body, titleAr, bodyAr) {
  try {
    const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
    for (const u of admins) await createNotification({ userId: u.id, type: 'supplier_message', title, body, titleAr, bodyAr, linkType: 'supplier', linkId: supplierId });
  } catch (err) { console.error('[license] could not tell the admins (non-fatal):', err.message); }
}

// One pass over the verified suppliers with an expiry date. Safe to run twice: each step is claimed with an UPDATE ... WHERE first.
async function runLicenseCheck() {
  const { rows } = await db.query(
    `SELECT s.id, s.name, s.country, s.frozen_at, s.verification_status, v.license_expires_on, v.license_frozen_for
     FROM suppliers s JOIN supplier_verification v ON v.supplier_id = s.id
     WHERE s.verification_status = 'verified' AND NOT v.license_no_expiry AND v.license_expires_on IS NOT NULL
       AND v.license_expires_on <= $1::date
       -- patch-supplier-lock: a new license date waiting for Leap's approval pauses the reminders and the freeze
       AND NOT EXISTS (SELECT 1 FROM supplier_change_requests r WHERE r.supplier_id = s.id AND r.kind = 'verification' AND r.status = 'pending' AND r.changed && ARRAY['licenseExpiresOn', 'licenseNoExpiry'])`, [addDays(today(), SOON_DAYS)]);
  let sent = 0, frozen = 0;
  for (const s of rows) {
    const expiresOn = isoDay(s.license_expires_on);
    const daysLeft = daysBetween(today(), expiresOn);
    const data = { expiresOn, freezeOn: addDays(expiresOn, FREEZE_AFTER_DAYS), daysLeft };
    const claim = async (col) => (await db.query(`UPDATE supplier_verification SET ${col} = license_expires_on WHERE supplier_id = $1 AND license_expires_on = $2::date AND ${col} IS DISTINCT FROM license_expires_on RETURNING supplier_id`, [s.id, expiresOn])).rows.length === 1;
    if (daysLeft >= 0 && daysLeft <= SOON_DAYS) {
      if (await claim('license_reminded_soon_for')) { await tellSupplier(s, 'soon', data); sent++; }
      continue;
    }
    // expired
    if (-daysLeft < FREEZE_AFTER_DAYS) {
      if (await claim('license_reminded_expired_for')) {
        await tellSupplier(s, 'expired', data); sent++;
        await tellAdmins(s.id, `${s.name}: business license expired`, `${s.name}'s business license expired on ${expiresOn}. The store will be frozen automatically on ${data.freezeOn} unless a new license is uploaded.`,
          `${s.name}: انتهت الرخصة التجارية`, `انتهت رخصة ${s.name} التجارية في ${expiresOn}. سيتم تجميد المتجر تلقائياً في ${data.freezeOn} ما لم تُرفع رخصة جديدة.`);
      }
      if (-daysLeft >= FREEZE_AFTER_DAYS - LAST_WARNING_DAYS && await claim('license_reminded_last_for')) { await tellSupplier(s, 'last', data); sent++; }
      continue;
    }
    // 10 days after: freeze, once for this date (an admin who unfroze is not overruled; one already frozen by an admin stays as it is)
    if (s.frozen_at) continue;
    if (!(await claim('license_frozen_for'))) continue;
    const client = await db.getPool().connect();
    try {
      await client.query('BEGIN');
      const reason = `Business license expired on ${expiresOn} and no new license was uploaded within ${FREEZE_AFTER_DAYS} days.`;
      const up = await client.query('UPDATE suppliers SET frozen_at = now(), frozen_reason = $2, frozen_by = NULL WHERE id = $1 AND frozen_at IS NULL RETURNING id', [s.id, reason]);
      if (up.rows.length) await client.query(`UPDATE products SET status = 'inactive', hidden_by_freeze = true WHERE supplier_id = $1 AND status = 'active' AND deleted_at IS NULL`, [s.id]);
      await client.query('COMMIT');
      if (up.rows.length) {
        frozen++;
        await tellSupplier(s, 'frozen', data);
        await tellAdmins(s.id, `${s.name} was frozen automatically`, `${s.name}'s business license expired on ${expiresOn} and no new license was uploaded in ${FREEZE_AFTER_DAYS} days. You can unfreeze it at any time in Suppliers.`,
          `تم تجميد ${s.name} تلقائياً`, `انتهت رخصة ${s.name} التجارية في ${expiresOn} ولم تُرفع رخصة جديدة خلال ${FREEZE_AFTER_DAYS} أيام. يمكنك إلغاء التجميد في أي وقت من صفحة الموردين.`);
      }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[license] freeze failed (non-fatal, will retry next time):', err.message);
      await db.query('UPDATE supplier_verification SET license_frozen_for = NULL WHERE supplier_id = $1', [s.id]).catch(() => {});
    } finally { client.release(); }
  }
  return { checked: rows.length, sent, frozen };
}

function startScheduledLicenseCheck() {
  const tick = () => runLicenseCheck().catch((err) => console.error('[license] check failed (non-fatal, will retry):', err.message));
  setTimeout(tick, 2 * 60 * 1000);
  setInterval(tick, 6 * 3600 * 1000);      // every 6 hours (each step is sent once)
}

module.exports = { licenseState, runLicenseCheck, startScheduledLicenseCheck, tellAdmins, SOON_DAYS, FREEZE_AFTER_DAYS, isoDay, today };
