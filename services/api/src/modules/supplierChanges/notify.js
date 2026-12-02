// patch-supplier-lock (migration 174): the messages about a supplier's change requests. The supplier: bell + email in its language (and English);
// Leap's admins: bell (English + Arabic). Best effort: a message that fails never undoes the change.
const db = require('../../../db/pool');
const { createNotification } = require('../notifications/helpers');

const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';
const CTA = { zh: '打开供应商后台', en: 'Open the supplier portal', tr: 'Tedarikçi panelini aç', ar: 'افتح بوابة المورد' };
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ITEM_NAMES = {
  licensePhotoUrl: { zh: '营业执照', en: 'business license', tr: 'işletme ruhsatı', ar: 'الرخصة التجارية' },
  licenseExpiresOn: { zh: '执照到期日', en: 'license expiry date', tr: 'ruhsat son tarihi', ar: 'تاريخ انتهاء الرخصة' },
  licenseNoExpiry: { zh: '执照到期日', en: 'license expiry date', tr: 'ruhsat son tarihi', ar: 'تاريخ انتهاء الرخصة' },
  creditCode: { zh: '信用代码', en: 'credit code', tr: 'vergi / sicil numarası', ar: 'رقم السجل' },
  legalRepName: { zh: '法定代表人', en: 'legal representative', tr: 'yasal temsilci', ar: 'الممثل القانوني' },
  premisesType: { zh: '经营场所类型', en: 'premises type', tr: 'işyeri türü', ar: 'نوع المكان' },
  addressText: { zh: '地址', en: 'address', tr: 'adres', ar: 'العنوان' },
  location: { zh: '地图位置', en: 'map position', tr: 'harita konumu', ar: 'الموقع على الخريطة' },
  photos: { zh: '经营场所照片', en: 'premises photos', tr: 'işyeri fotoğrafları', ar: 'صور المكان' },
};
const itemList = (changed, lang) => [...new Set((changed || []).map((k) => (ITEM_NAMES[k] || {})[lang] || (ITEM_NAMES[k] || {}).en || k))].join(lang === 'zh' ? '、' : ', ');

const T = {
  verification_approved: {
    zh: (d) => ['您的资料修改已通过', `Leap 已审核并通过您对以下内容的修改：${d.items}。新的资料已生效。`],
    en: (d) => ['Your document change was approved', `Leap checked and approved your change to: ${d.items}. The new details are now in use.`],
    tr: (d) => ['Belge değişikliğiniz onaylandı', `Leap şu değişikliğinizi kontrol edip onayladı: ${d.items}. Yeni bilgiler artık geçerli.`],
    ar: (d) => ['تمت الموافقة على تعديل وثائقك', `راجعت Leap تعديلك على: ${d.items} ووافقت عليه. البيانات الجديدة معتمدة الآن.`],
  },
  verification_rejected: {
    zh: (d) => ['您的资料修改未通过', `Leap 未接受您对以下内容的修改：${d.items}。原因：${d.reason}。您已通过审核的资料保持不变。`],
    en: (d) => ['Your document change was not accepted', `Leap did not accept your change to: ${d.items}. Reason: ${d.reason}. Your approved documents stay as they were.`],
    tr: (d) => ['Belge değişikliğiniz kabul edilmedi', `Leap şu değişikliğinizi kabul etmedi: ${d.items}. Neden: ${d.reason}. Onaylı belgeleriniz olduğu gibi kalır.`],
    ar: (d) => ['لم يتم قبول تعديل وثائقك', `لم تقبل Leap تعديلك على: ${d.items}. السبب: ${d.reason}. تبقى وثائقك المعتمدة كما هي.`],
  },
  bank_requested: {
    zh: (d) => ['我们收到了更改收款账户的申请', `有人申请将您的收款账户改为 ${d.newBank} ${d.newAcct}。在 Leap 审核通过之前，结算款仍会打入您当前的账户 ${d.oldAcct}。如果这不是您本人操作，请立即联系 Leap。`],
    en: (d) => ['We received a request to change your payout account', `A request was made to change your payout account to ${d.newBank} ${d.newAcct}. Until Leap approves it, payouts keep going to your current account ${d.oldAcct}. If you did not ask for this, contact Leap right away.`],
    tr: (d) => ['Ödeme hesabınızı değiştirme talebi aldık', `Ödeme hesabınızın ${d.newBank} ${d.newAcct} olarak değiştirilmesi istendi. Leap onaylayana kadar ödemeler mevcut hesabınıza (${d.oldAcct}) gönderilir. Bu talebi siz yapmadıysanız hemen Leap ile iletişime geçin.`],
    ar: (d) => ['استلمنا طلباً لتغيير حساب الدفع', `طُلب تغيير حساب الدفع الخاص بك إلى ${d.newBank} ${d.newAcct}. إلى أن توافق Leap، تستمر المدفوعات إلى حسابك الحالي ${d.oldAcct}. إذا لم تطلب ذلك فتواصل مع Leap فوراً.`],
  },
  bank_approved: {
    zh: (d) => ['您的新收款账户已通过审核', `从现在起，结算款将打入 ${d.newBank} ${d.newAcct}。`],
    en: (d) => ['Your new payout account was approved', `From now on, payouts go to ${d.newBank} ${d.newAcct}.`],
    tr: (d) => ['Yeni ödeme hesabınız onaylandı', `Bundan sonra ödemeler ${d.newBank} ${d.newAcct} hesabına gönderilir.`],
    ar: (d) => ['تمت الموافقة على حساب الدفع الجديد', `من الآن تُحوَّل المدفوعات إلى ${d.newBank} ${d.newAcct}.`],
  },
  bank_rejected: {
    zh: (d) => ['您的收款账户更改未通过', `Leap 未接受新的账户 ${d.newBank} ${d.newAcct}。原因：${d.reason}。结算款仍打入 ${d.oldAcct}。`],
    en: (d) => ['Your payout account change was not accepted', `Leap did not accept the new account ${d.newBank} ${d.newAcct}. Reason: ${d.reason}. Payouts keep going to ${d.oldAcct}.`],
    tr: (d) => ['Ödeme hesabı değişikliğiniz kabul edilmedi', `Leap yeni hesabı (${d.newBank} ${d.newAcct}) kabul etmedi. Neden: ${d.reason}. Ödemeler ${d.oldAcct} hesabına gönderilmeye devam eder.`],
    ar: (d) => ['لم يتم قبول تغيير حساب الدفع', `لم تقبل Leap الحساب الجديد ${d.newBank} ${d.newAcct}. السبب: ${d.reason}. تستمر المدفوعات إلى ${d.oldAcct}.`],
  },
};

async function tellSupplier(supplierId, step, data) {
  try {
    const { rows: sr } = await db.query('SELECT * FROM suppliers WHERE id = $1', [supplierId]);
    if (!sr[0]) return;
    const { supplierEmailLang } = require('../email/supplierEmails');
    const { shell, section } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const lang = supplierEmailLang(sr[0]);
    const langs = lang === 'en' || !T[step][lang] ? ['en'] : [lang, 'en'];
    const parts = langs.map((l) => { const [h, b] = T[step][l]({ ...data, items: itemList(data.changed, l) }); return { l, h, b }; });
    const divider = '<tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid #E4E6EA;"></div></td></tr>';
    const html = shell(parts.map((p, i) => (i === 0 ? section({ heading: esc(p.h), bodyHtml: esc(p.b), ctaUrl: PORTAL(), ctaLabel: CTA[p.l] || CTA.en, dir: p.l === 'ar' ? 'rtl' : 'ltr' })
      : `${divider}<tr><td dir="ltr" style="padding: 8px 32px 24px 32px; font-size: 12.5px; color: #6B7280; line-height: 1.6;"><b>${esc(p.h)}</b><br>${esc(p.b)}</td></tr>`)).join(''), { lang: langs[0] === 'ar' ? 'ar' : 'en' });
    const subject = parts.length > 1 ? `${parts[0].h} · ${parts[1].h}` : parts[0].h;
    const text = parts.map((p) => `${p.h}\n\n${p.b}`).join('\n\n----------\n\n');
    const { rows: users } = await db.query("SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplierId]);
    for (const u of users) {
      try { await createNotification({ userId: u.id, type: 'supplier_verification', title: parts[0].h, body: parts[0].b, linkType: 'settings', linkId: step.startsWith('bank') ? 'finance' : 'verification' }); } catch (e) { console.error('[supplierChanges] notification failed (non-fatal):', e.message); }
      try { await sendTransactionalEmail({ to: u.email, subject, html, text, fallbackLogLabel: `supplier-change-${step}` }); } catch (e) { console.error('[supplierChanges] email failed (non-fatal):', e.message); }
    }
  } catch (err) { console.error('[supplierChanges] could not tell the supplier (non-fatal):', err.message); }
}

async function tellAdmins(supplierId, title, body, titleAr, bodyAr) {
  try {
    const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL");
    for (const u of admins) await createNotification({ userId: u.id, type: 'supplier_message', title, body, titleAr, bodyAr, linkType: 'supplier', linkId: supplierId });
  } catch (err) { console.error('[supplierChanges] could not tell the admins (non-fatal):', err.message); }
}

// patch-admin-changes-waiting: a new bank account asked for is also emailed to the admins who can open Suppliers (safety). Best effort.
async function emailAdmins(supplierId, subject, text) {
  try {
    const { hasPageAccess } = require('../auth/middleware');
    const { wrapEmailBody } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const url = process.env.ADMIN_PORTAL_URL || null;
    const html = wrapEmailBody({ heading: esc(subject), bodyHtml: `${esc(text)}${url ? '' : '<br><br>Open the admin portal &rsaquo; Suppliers to approve or reject it.'}`, ctaUrl: url, ctaLabel: 'Open the admin portal' });
    const { rows: admins } = await db.query("SELECT id, email FROM users WHERE role = 'admin' AND disabled_at IS NULL AND email IS NOT NULL");
    for (const u of admins) {
      if (!(await hasPageAccess(u.id, 'suppliers'))) continue;
      try { await sendTransactionalEmail({ to: u.email, subject, html, text: `${subject}\n\n${text}\n\nOpen the admin portal > Suppliers to approve or reject it.`, fallbackLogLabel: 'admin-bank-change' }); }
      catch (e) { console.error('[supplierChanges] admin email failed (non-fatal):', e.message); }
    }
  } catch (err) { console.error('[supplierChanges] could not email the admins (non-fatal):', err.message); }
}

module.exports = { tellSupplier, tellAdmins, emailAdmins, itemList, ITEM_NAMES };
