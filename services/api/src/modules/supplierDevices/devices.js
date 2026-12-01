// patch-supplier-devices (migration 177): the supplier portal works everywhere, but adding products, bulk upload and documents are easier on a
// computer. The portal tells this module which kind of device each session is on (once per browser session); suppliers on a phone or tablet can
// email themselves the portal link; Leap sees the share per supplier (Suppliers > Devices) and can send "use your PC" tips.
const db = require('../../../db/pool');

class DevicesError extends Error { constructor(message, statusCode = 400) { super(message); this.statusCode = statusCode; } }
const KINDS = ['phone', 'tablet', 'computer'];
const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const say = (l, zh, en, tr, ar) => ({ zh, en, tr, ar }[l] || en);
function langOf(s) {
  try { return require('../email/supplierEmails').supplierEmailLang(s); } catch { return (s && s.portal_language) || 'en'; }
}
const mask = (email) => {
  const [u, d] = String(email || '').split('@');
  if (!d) return '';
  return `${u.slice(0, 1)}***@${d}`;
};

/** One portal session on this device (the portal sends it once per browser session). Capped at 200 a day per user and kind. */
async function ping(supplierId, userId, kind) {
  if (!supplierId || !userId) throw new DevicesError('Not a supplier account', 403);
  if (!KINDS.includes(kind)) throw new DevicesError('Unknown device kind');
  await db.query(
    `INSERT INTO supplier_device_days (supplier_id, user_id, day, kind, sessions, last_at) VALUES ($1, $2, CURRENT_DATE, $3, 1, now())
     ON CONFLICT (supplier_id, user_id, day, kind) DO UPDATE SET sessions = LEAST(supplier_device_days.sessions + 1, 200), last_at = now()`,
    [supplierId, userId, kind]);
  return { ok: true };
}

/** Emails the portal link to the signed-in supplier user (their own address only). At most 3 an hour. */
async function sendLink(supplierId, userId) {
  if (!supplierId || !userId) throw new DevicesError('Not a supplier account', 403);
  const { rows: recent } = await db.query("SELECT count(*)::int AS n FROM supplier_link_sends WHERE user_id = $1 AND created_at > now() - interval '1 hour'", [userId]);
  if (recent[0].n >= 3) throw new DevicesError('The link was already sent. Please check your email (and the spam folder).', 429);
  const { rows } = await db.query(
    `SELECT u.email, s.id, s.name, s.country, s.portal_language FROM users u JOIN suppliers s ON s.id = u.supplier_id
     WHERE u.id = $1 AND u.supplier_id = $2 AND u.disabled_at IS NULL AND u.deleted_at IS NULL`, [userId, supplierId]);
  if (!rows[0] || !rows[0].email) throw new DevicesError('No email address on this account', 404);
  await db.query('INSERT INTO supplier_link_sends (supplier_id, user_id) VALUES ($1, $2)', [supplierId, userId]);
  const l = langOf(rows[0]);
  const head = say(l, '在电脑上打开 Leap', 'Open Leap on your computer', 'Leap’i bilgisayarınızda açın', 'افتح Leap على حاسوبك');
  const text = say(l,
    '在笔记本电脑或台式电脑上打开此邮件，然后点击下方按钮。使用相同的邮箱登录。在电脑上添加产品、批量上传 (Excel) 和提交资料更方便。',
    'Open this email on your laptop or PC and click the button below. Sign in with the same email. Adding products, bulk upload (Excel) and your documents are much easier on a computer.',
    'Bu e-postayı dizüstü veya masaüstü bilgisayarınızda açın ve aşağıdaki düğmeye tıklayın. Aynı e-posta ile giriş yapın. Ürün eklemek, toplu yükleme (Excel) ve belgeleriniz bilgisayarda çok daha kolaydır.',
    'افتح هذه الرسالة على حاسوبك المحمول أو المكتبي واضغط الزر أدناه. سجّل الدخول بنفس البريد. إضافة المنتجات والرفع الجماعي (Excel) والمستندات أسهل بكثير على الحاسوب.');
  const cta = say(l, '打开供应商门户', 'Open the supplier portal', 'Tedarikçi portalını aç', 'افتح بوابة المورّد');
  try {
    const { shell, section } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const url = `${PORTAL()}/?lang=${l}`;
    const html = shell(section({ heading: esc(head), bodyHtml: `<p style="margin:0 0 10px;">${esc(text)}</p><p style="font-size:12.5px;color:#6B7280;margin:0;">${esc(url)}</p>`, ctaUrl: url, ctaLabel: cta, dir: l === 'ar' ? 'rtl' : 'ltr' }), { lang: l === 'ar' ? 'ar' : 'en' });
    await sendTransactionalEmail({ to: rows[0].email, subject: head, html, text: `${head}\n\n${text}\n\n${url}`, fallbackLogLabel: 'supplier-portal-link' });
  } catch (err) {
    console.error('[devices] portal link email failed:', err.message);
    throw new DevicesError('The email could not be sent. Please try again later.', 502);
  }
  return { sentTo: mask(rows[0].email) };
}

/** Suppliers > Devices: the share per device kind and per supplier over the last N days (7, 30 or 90). */
async function summary(days = 30) {
  const n = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
  const { rows } = await db.query(
    `WITH d AS (
       SELECT supplier_id,
              SUM(sessions) FILTER (WHERE kind = 'phone')::int AS phone,
              SUM(sessions) FILTER (WHERE kind = 'tablet')::int AS tablet,
              SUM(sessions) FILTER (WHERE kind = 'computer')::int AS computer
       FROM supplier_device_days WHERE day > CURRENT_DATE - $1::int GROUP BY supplier_id),
     last AS (SELECT DISTINCT ON (supplier_id) supplier_id, kind, last_at FROM supplier_device_days ORDER BY supplier_id, last_at DESC)
     SELECT s.id, s.name, s.country, COALESCE(d.phone, 0) AS phone, COALESCE(d.tablet, 0) AS tablet, COALESCE(d.computer, 0) AS computer,
            last.kind AS last_kind, last.last_at,
            (SELECT count(*)::int FROM products p WHERE p.supplier_id = s.id AND p.deleted_at IS NULL AND p.created_at > now() - make_interval(days => $1::int)) AS products_added,
            (SELECT max(t.created_at) FROM supplier_device_tips t WHERE t.supplier_id = s.id) AS tips_at
     FROM d JOIN suppliers s ON s.id = d.supplier_id LEFT JOIN last ON last.supplier_id = s.id
     ORDER BY (COALESCE(d.phone, 0) + COALESCE(d.tablet, 0))::float / GREATEST(COALESCE(d.phone, 0) + COALESCE(d.tablet, 0) + COALESCE(d.computer, 0), 1) DESC, s.name`, [n]);
  const { rows: sends } = await db.query('SELECT count(*)::int AS n FROM supplier_link_sends WHERE created_at > now() - make_interval(days => $1::int)', [n]);
  const tot = { phone: 0, tablet: 0, computer: 0 };
  const suppliers = rows.map((r) => {
    tot.phone += r.phone; tot.tablet += r.tablet; tot.computer += r.computer;
    const group = r.computer === 0 ? 'phone' : r.phone + r.tablet === 0 ? 'computer' : 'mixed';
    return { id: r.id, name: r.name, country: r.country, sessions: { phone: r.phone, tablet: r.tablet, computer: r.computer, total: r.phone + r.tablet + r.computer },
      group, lastKind: r.last_kind, lastAt: r.last_at, productsAdded: r.products_added, tipsAt: r.tips_at };
  });
  const all = tot.phone + tot.tablet + tot.computer;
  const pct = (x) => (all ? Math.round((x * 100) / all) : 0);
  return {
    days: n,
    share: { phone: pct(tot.phone), tablet: pct(tot.tablet), computer: pct(tot.computer) },
    sessions: { ...tot, total: all },
    counts: { all: suppliers.length, phone: suppliers.filter((s) => s.group === 'phone').length, mixed: suppliers.filter((s) => s.group === 'mixed').length, computer: suppliers.filter((s) => s.group === 'computer').length },
    linkSends: sends[0].n,
    suppliers,
  };
}

/** Leap's "use your PC" tips: a bell and an email in the supplier's language. Once a week per supplier. */
async function sendTips(supplierId, adminId) {
  const { rows } = await db.query('SELECT id, name, country, portal_language FROM suppliers WHERE id = $1', [supplierId]);
  if (!rows[0]) throw new DevicesError('Supplier not found', 404);
  const { rows: last } = await db.query("SELECT created_at FROM supplier_device_tips WHERE supplier_id = $1 AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 1", [supplierId]);
  if (last.length) throw new DevicesError('Tips were already sent to this supplier in the last 7 days');
  await db.query('INSERT INTO supplier_device_tips (supplier_id, sent_by) VALUES ($1, $2)', [supplierId, adminId || null]);
  const l = langOf(rows[0]);
  const title = say(l, '小贴士：在电脑上使用 Leap', 'Tip: use Leap on your computer', 'İpucu: Leap’i bilgisayarınızda kullanın', 'نصيحة: استخدم Leap على حاسوبك');
  const bellBody = say(l, '在笔记本电脑或台式电脑上，添加产品、批量上传和提交资料更快。', 'On a laptop or PC, adding products, bulk upload and your documents are much faster.', 'Dizüstü veya masaüstü bilgisayarda ürün eklemek, toplu yükleme ve belgeler çok daha hızlı.', 'على الحاسوب، إضافة المنتجات والرفع الجماعي والمستندات أسرع بكثير.');
  const steps = [
    say(l, `在电脑浏览器中打开 ${PORTAL()}，使用相同的邮箱登录。`, `Open ${PORTAL()} in the browser on your computer and sign in with the same email.`, `Bilgisayarınızdaki tarayıcıda ${PORTAL()} adresini açın ve aynı e-posta ile giriş yapın.`, `افتح ${PORTAL()} في متصفح حاسوبك وسجّل الدخول بنفس البريد.`),
    say(l, '产品 › 批量上传：用一个 Excel 文件一次添加很多产品。', 'Products › Bulk upload: add many products at once from one Excel file.', 'Ürünler › Toplu yükleme: tek bir Excel dosyasıyla birçok ürünü bir kerede ekleyin.', 'المنتجات › الرفع الجماعي: أضف منتجات كثيرة دفعة واحدة من ملف Excel.'),
    say(l, '产品 › 添加：电脑上选车型、上传照片更快。', 'Products › Add: picking the car and uploading photos is quicker on a computer.', 'Ürünler › Ekle: araç seçmek ve fotoğraf yüklemek bilgisayarda daha hızlı.', 'المنتجات › إضافة: اختيار السيارة ورفع الصور أسرع على الحاسوب.'),
    say(l, '手机仍适合快速任务：确认订单、回复报价和消息。', 'Your phone is still great for quick jobs: confirming orders, answering quotes and messages.', 'Telefonunuz hızlı işler için hâlâ harika: sipariş onaylama, teklif ve mesajlara yanıt verme.', 'يبقى هاتفك ممتازًا للمهام السريعة: تأكيد الطلبات والرد على عروض الأسعار والرسائل.'),
  ];
  try {
    const { createNotification } = require('../notifications/helpers');
    const { rows: users } = await db.query("SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplierId]);
    for (const u of users) {
      try { await createNotification({ userId: u.id, type: 'supplier_message', title, body: bellBody, linkType: null, linkId: null }); } catch (e) { console.error('[devices] bell failed (non-fatal):', e.message); }
    }
  } catch (err) { console.error('[devices] tips bell failed (non-fatal):', err.message); }
  try {
    const { shell, section } = require('../email/templates');
    const { sendTransactionalEmail } = require('../email/client');
    const html = shell(section({ heading: esc(title), bodyHtml: `<ol style="margin:0;padding-${l === 'ar' ? 'right' : 'left'}:20px;">${steps.map((s) => `<li style="margin-bottom:8px;">${esc(s)}</li>`).join('')}</ol>`, ctaUrl: `${PORTAL()}/?lang=${l}`, ctaLabel: say(l, '打开供应商门户', 'Open the supplier portal', 'Tedarikçi portalını aç', 'افتح بوابة المورّد'), dir: l === 'ar' ? 'rtl' : 'ltr' }), { lang: l === 'ar' ? 'ar' : 'en' });
    const { rows: users } = await db.query("SELECT email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL AND email IS NOT NULL", [supplierId]);
    for (const u of users) await sendTransactionalEmail({ to: u.email, subject: title, html, text: `${title}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`, fallbackLogLabel: 'supplier-device-tips' });
  } catch (err) { console.error('[devices] tips email failed (non-fatal):', err.message); }
  return { ok: true, supplierId, name: rows[0].name };
}

module.exports = { DevicesError, KINDS, ping, sendLink, summary, sendTips, mask };
