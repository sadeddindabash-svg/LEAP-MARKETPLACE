/**
 * Real branded HTML email templates. Colors match the real brand
 * palette already established in apps/mobile/lib/core/theme.dart
 * (LeapColors) — kept visually consistent with the actual app rather
 * than inventing a separate look for email.
 */

// patch-security-baseline: text that people typed (names, product names, labels) is encoded before it goes into an email's HTML, so it shows
// as text and can never become a link, an image or anything else. The plain-text part of each email keeps the text as it is.
const h = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BRAND = {
  ink: '#14171C',
  chalk: '#F5F6F8',
  line: '#E4E6EA',
  signal: '#E8622C', // primary action
  muted: '#6B7280',
};

/**
 * The shared branded shell. A buyer email is built from one or more SECTIONS (one per language): English only, Arabic only (right to left), or
 * BOTH one after the other when we do not know the person's language (a guest checkout).
 */
// patch-email-theme (design C): the email sits on a navy page as a white card with a gold edge down the reading side; at the top the Leap
// circle logo with "Leap Auto Parts" on the left, or, in an Arabic email, with "ليب لقطع السيارات" on the right; gold buttons with navy text;
// a short line under the card. The logo is loaded from this API (GET /email-assets/leap-logo.png, modules/email/logo.js): mail programs do
// not show pictures carried inside the email itself.
const THEME = { page: '#0B3146', card: '#FFFFFF', edge: '#F9B317', name: '#0B3146', heading: '#0B3146', ink: '#14171C', cta: '#F9B317', ctaInk: '#0B3146', footInk: '#9FB4C3' };
function logoUrl() {
  try { return `${require('../../config/publicUrl').publicBaseUrl()}/email-assets/leap-logo.png`; } catch { return '/email-assets/leap-logo.png'; }
}
function shell(innerHtml, { lang = 'en' } = {}) {
  const rtl = lang === 'ar';
  const side = rtl ? 'right' : 'left';
  const htmlAttrs = rtl ? 'lang="ar" dir="rtl"' : 'lang="en"';
  const logo = `<img src="${logoUrl()}" width="52" height="52" alt="Leap" style="display:block;width:52px;height:52px;border:0;border-radius:50%;">`;
  const name = `<div style="font-size:19px;font-weight:800;color:${THEME.name};white-space:nowrap;">${rtl ? 'ليب لقطع السيارات' : 'Leap Auto Parts'}</div>`;
  const cells = rtl
    ? `<td style="vertical-align:middle;text-align:right;padding-right:12px;">${name}</td><td width="52" style="vertical-align:middle;">${logo}</td>`
    : `<td width="52" style="vertical-align:middle;">${logo}</td><td style="vertical-align:middle;text-align:left;padding-left:12px;">${name}</td>`;
  const footText = rtl ? 'ليب لقطع السيارات · قطع حقيقية من موردين موثّقين' : 'Leap Auto Parts · real parts from verified suppliers';
  return `
<!DOCTYPE html>
<html ${htmlAttrs}>
<body style="margin:0; padding:0; background-color:${THEME.page}; font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${THEME.page}; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 520px; background-color: ${THEME.card}; border-radius: 14px; overflow: hidden; border: 1px solid ${THEME.page}; border-${side}: 5px solid ${THEME.edge};">
          <tr><td dir="ltr" style="background-color:${THEME.card}; padding: 22px 32px 12px 32px;"><table role="presentation" cellpadding="0" cellspacing="0" align="${side}"><tr>${cells}</tr></table></td></tr>
          <tr><td style="padding: 12px 0 0 0;"></td></tr>
          ${innerHtml}
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 520px;">
          <tr><td style="padding: 16px 8px 0 8px; font-size: 12px; color: ${THEME.footInk}; text-align: center;">${footText}</td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

function section({ heading, bodyHtml, ctaUrl, ctaLabel, footerHtml, dir = 'ltr' }) {
  const align = dir === 'rtl' ? 'right' : 'left';
  return `
          <tr>
            <td dir="${dir}" style="padding: 8px 32px 0 32px; text-align: ${align};">
              <div style="font-size: 18px; font-weight: 800; color: ${THEME.heading}; margin-bottom: 12px;">${heading}</div>
              <div style="font-size: 14.5px; color: ${THEME.ink}; line-height: 1.6;">${bodyHtml}</div>
            </td>
          </tr>
          ${ctaUrl ? `
          <tr>
            <td dir="${dir}" style="padding: 24px 32px; text-align: ${align};">
              <a href="${ctaUrl}" style="display: inline-block; background-color: ${THEME.cta}; color: ${THEME.ctaInk}; text-decoration: none; font-size: 14.5px; font-weight: 800; padding: 13px 26px; border-radius: 10px;">
                ${ctaLabel}
              </a>
            </td>
          </tr>` : '<tr><td style="padding: 16px;"></td></tr>'}
          ${footerHtml ? `
          <tr>
            <td dir="${dir}" style="padding: 0 32px 24px 32px; text-align: ${align};">${footerHtml}</td>
          </tr>` : ''}`;
}

// English only, the way every email used to be (the supplier-facing emails below still use this).
function wrapEmailBody({ heading, bodyHtml, ctaUrl, ctaLabel }) {
  return shell(section({ heading, bodyHtml, ctaUrl, ctaLabel }));
}

const DIVIDER = `
          <tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid ${BRAND.line};"></div></td></tr>`;

// `build('en' | 'ar')` returns { heading, bodyHtml, text, ctaUrl?, ctaLabel?, footerHtml? } for ONE language; this puts one or both together.
function composeEmail(lang, build) {
  const languages = lang === 'ar' ? ['ar'] : lang === 'both' ? ['en', 'ar'] : ['en'];
  const parts = languages.map((l) => ({ l, ...build(l) }));
  const html = shell(parts.map((p, i) => (i > 0 ? DIVIDER : '') + section({ ...p, dir: p.l === 'ar' ? 'rtl' : 'ltr' })).join(''), { lang: languages.length === 1 ? languages[0] : 'en' });
  const text = parts.map((p) => p.text).join('\n\n----------\n\n');
  return { html, text };
}

const greeting = (l, name) => (l === 'ar' ? (name ? `مرحبًا ${name}،` : 'مرحبًا،') : (name ? `Hi ${name},` : 'Hi,'));
const money = (amount, currencyCode) => `${amount.toFixed(2)} ${currencyCode}`;

// The reset email: the BUTTON opens a reset page that works in any browser, and the CODE (the same secret) can be typed into the app instead.
function passwordResetEmail({ recipientName, resetUrl, expiryMinutes, code, lang = 'en' }) {
  return composeEmail(lang, (l) => {
    const hi = greeting(l, recipientName);
    const ar = l === 'ar';
    const body = ar
      ? 'تلقينا طلبًا لإعادة تعيين كلمة مرور حسابك في Leap. اضغط على الزر أدناه لاختيار كلمة مرور جديدة.'
      : 'We received a request to reset your Leap password. Click the button below to choose a new one.';
    const expiry = ar
      ? `تنتهي صلاحية هذا الرابط خلال ${expiryMinutes} دقيقة. إذا لم تطلب ذلك، يمكنك تجاهل هذه الرسالة بأمان — لن يتم تغيير كلمة مرورك.`
      : `This link expires in ${expiryMinutes} minutes. If you didn't request this, you can safely ignore this email — your password will not be changed.`;
    const codeLabel = ar ? 'أو أدخل هذا الرمز في تطبيق Leap:' : 'Or enter this code in the Leap app:';
    const pasteLabel = ar ? 'أو الصق هذا الرابط في المتصفح:' : 'Or paste this link into your browser:';
    const codeBlock = code ? `
      <div style="font-size: 12.5px; color: ${BRAND.muted}; margin-top: 4px;">${codeLabel}</div>
      <div dir="ltr" style="font-family: Consolas, 'Courier New', monospace; font-size: 13px; text-align: left; background-color: ${BRAND.chalk}; border: 1px dashed ${BRAND.line}; border-radius: 8px; padding: 10px 12px; margin-top: 6px; word-break: break-all;">${code}</div>` : '';
    return {
      heading: ar ? 'إعادة تعيين كلمة المرور' : 'Reset your password',
      bodyHtml: `${greeting(l, h(recipientName))}<br/><br/>${body}`,
      ctaUrl: resetUrl,
      ctaLabel: ar ? 'إعادة تعيين كلمة المرور' : 'Reset Password',
      footerHtml: `${codeBlock}
      <div style="font-size: 12.5px; color: ${BRAND.muted}; line-height: 1.6; margin-top: 14px;">${expiry}</div>
      <div dir="ltr" style="font-size: 12px; color: ${BRAND.muted}; margin-top: 12px; word-break: break-all; text-align: ${ar ? 'right' : 'left'};">${pasteLabel} ${resetUrl}</div>`,
      text: `${hi}\n\n${ar ? 'تلقينا طلبًا لإعادة تعيين كلمة مرور حسابك في Leap. افتح هذا الرابط لاختيار كلمة مرور جديدة:' : 'We received a request to reset your Leap password. Open this link to choose a new one:'}\n\n${resetUrl}\n\n${code ? `${codeLabel}\n${code}\n\n` : ''}${expiry}`,
    };
  });
}

function orderConfirmationEmail({ recipientName, orderId, items, total, shippingFee = 0, currencyCode, lang = 'en' }) {
  return composeEmail(lang, (l) => {
    const hi = greeting(l, recipientName);
    const ar = l === 'ar';
    const itemsHtml = items.map((i) => `<div style="padding: 6px 0; border-bottom: 1px solid ${BRAND.line};">${i.quantity} × ${h(i.name)} — ${money(i.price, currencyCode)}</div>`).join('');
    const thanks = ar ? 'شكرًا لطلبك — لقد استلمناه ونقوم بتجهيزه.' : "Thanks for your order — we've received it and it's being prepared.";
    const orderLabel = ar ? `الطلب ${orderId}` : `Order ${orderId}`;
    const totalLabel = ar ? `الإجمالي: ${money(total, currencyCode)}` : `Total: ${money(total, currencyCode)}`;
    const later = ar ? 'سنراسلك مرة أخرى عند شحنه.' : "We'll email you again once it ships.";
    // The shipping fee of a small order (the total already includes it): its own line, only when one was charged.
    const fee = Number(shippingFee) > 0 ? Number(shippingFee) : 0;
    const shippingLabel = ar ? `رسوم الشحن: +${money(fee, currencyCode)}` : `Shipping fees: +${money(fee, currencyCode)}`;
    const shippingHtml = fee > 0 ? `<div style="padding-top: 8px;">${shippingLabel}</div>` : '';
    const shippingText = fee > 0 ? `${shippingLabel}. ` : '';
    return {
      heading: ar ? 'تم تأكيد طلبك' : 'Order confirmed',
      bodyHtml: `
    ${greeting(l, h(recipientName))}<br/><br/>
    ${thanks}
    <div style="margin: 16px 0; padding: 12px; background-color: ${BRAND.chalk}; border-radius: 8px;">
      <div style="font-weight: 700; margin-bottom: 8px;">${orderLabel}</div>
      ${itemsHtml}
      ${shippingHtml}
      <div style="padding-top: 8px; font-weight: 700;">${totalLabel}</div>
    </div>
    ${later}`,
      text: ar
        ? `${hi}\n\nشكرًا لطلبك ${orderId} — لقد استلمناه ونقوم بتجهيزه. ${shippingText}الإجمالي: ${money(total, currencyCode)}. سنراسلك مرة أخرى عند شحنه.`
        : `${hi}\n\nThanks for your order ${orderId} — we've received it and it's being prepared. ${shippingText}Total: ${money(total, currencyCode)}. We'll email you again once it ships.`,
    };
  });
}

function shippingNotificationEmail({ recipientName, orderId, trackingNumber, lang = 'en' }) {
  return composeEmail(lang, (l) => {
    const hi = greeting(l, recipientName);
    const ar = l === 'ar';
    const trackingLine = trackingNumber ? `<br/><br/>${ar ? 'رقم التتبع' : 'Tracking number'}: <strong dir="ltr">${h(trackingNumber)}</strong>` : '';
    return {
      heading: ar ? 'تم شحن طلبك' : 'Your order has shipped',
      bodyHtml: ar
        ? `${greeting(l, h(recipientName))}<br/><br/>أخبار سارة — تم شحن الطلب <strong>${orderId}</strong>.${trackingLine}`
        : `${greeting(l, h(recipientName))}<br/><br/>Good news — order <strong>${orderId}</strong> has shipped.${trackingLine}`,
      text: ar
        ? `${hi}\n\nأخبار سارة — تم شحن الطلب ${orderId}.${trackingNumber ? ` رقم التتبع: ${trackingNumber}` : ''}`
        : `${hi}\n\nGood news — order ${orderId} has shipped.${trackingNumber ? ` Tracking number: ${trackingNumber}` : ''}`,
    };
  });
}

function deliveryNotificationEmail({ recipientName, orderId, lang = 'en' }) {
  return composeEmail(lang, (l) => {
    const hi = greeting(l, recipientName);
    const ar = l === 'ar';
    const line = ar
      ? `تم تسليم الطلب <strong>${orderId}</strong>. نأمل أن يكون كل شيء قد وصل بحالة ممتازة — أخبرنا إذا كان هناك أي مشكلة.`
      : `Order <strong>${orderId}</strong> has been delivered. We hope everything arrived in great shape — let us know if anything's wrong.`;
    return {
      heading: ar ? 'تم تسليم طلبك' : 'Your order has been delivered',
      bodyHtml: `${greeting(l, h(recipientName))}<br/><br/>${line}`,
      text: `${hi}\n\n${line.replace(/<\/?strong>/g, '')}`,
    };
  });
}

// Welcome email: confirms a new buyer account was created.
function welcomeEmail({ recipientName, lang = 'en' }) {
  return composeEmail(lang, (l) => {
    const hi = greeting(l, recipientName);
    const ar = l === 'ar';
    const line = ar
      ? 'مرحبًا بك في Leap! حسابك جاهز — ابدأ تصفح قطع غيار مؤكدة التوافق لمركبتك بالضبط.'
      : 'Welcome to Leap! Your account is ready — start browsing real, fitment-confirmed parts for your exact vehicle.';
    return {
      heading: ar ? 'مرحبًا بك في Leap' : 'Welcome to Leap',
      bodyHtml: `${greeting(l, h(recipientName))}<br/><br/>${line}`,
      ctaUrl: process.env.STOREFRONT_URL || 'http://localhost:3001',
      ctaLabel: ar ? 'ابدأ التسوق' : 'Start shopping',
      text: `${hi}\n\n${line}`,
    };
  });
}

function payoutConfirmationEmail({ recipientName, amount, currencyCode, subOrderCount }) {
  const greeting = recipientName ? `Hi ${recipientName},` : 'Hi,';
  const bodyHtml = `${recipientName ? `Hi ${h(recipientName)},` : 'Hi,'}<br/><br/>A payout of <strong>${amount.toFixed(2)} ${currencyCode}</strong> covering ${subOrderCount} order${subOrderCount === 1 ? '' : 's'} has been recorded to your account.`;
  const html = wrapEmailBody({ heading: 'Payout recorded', bodyHtml });
  const text = `${greeting}\n\nA payout of ${amount.toFixed(2)} ${currencyCode} covering ${subOrderCount} order${subOrderCount === 1 ? '' : 's'} has been recorded to your account.`;
  return { html, text };
}

// Real supplier verification outcome emails (new) -- closes a real,
// significant gap: nothing at all notified a supplier whether their
// application was verified or rejected -- no email, no in-app
// notification, the whole flow relied on them manually re-checking
// the supplier portal indefinitely.
function supplierVerifiedEmail({ supplierName }) {
  const bodyHtml = `Good news — <strong>${h(supplierName)}</strong>'s application to sell on Leap has been verified. You can now list real products and start selling.`;
  const html = wrapEmailBody({ heading: "You're verified!", bodyHtml, ctaUrl: process.env.SUPPLIER_PORTAL_URL || 'http://localhost:5174', ctaLabel: 'Go to your supplier portal' });
  const text = `Good news -- ${supplierName}'s application to sell on Leap has been verified. You can now list real products and start selling.`;
  return { html, text };
}

function supplierRejectedEmail({ supplierName }) {
  const bodyHtml = `We reviewed <strong>${h(supplierName)}</strong>'s application to sell on Leap and are unable to approve it at this time. If you believe this is a mistake or would like more detail, please reply to this email.`;
  const html = wrapEmailBody({ heading: 'Update on your application', bodyHtml });
  const text = `We reviewed ${supplierName}'s application to sell on Leap and are unable to approve it at this time. If you believe this is a mistake or would like more detail, please reply to this email.`;
  return { html, text };
}

module.exports = { shell, section, escapeHtml: h, passwordResetEmail, orderConfirmationEmail, shippingNotificationEmail, deliveryNotificationEmail, payoutConfirmationEmail, welcomeEmail, supplierVerifiedEmail, supplierRejectedEmail, wrapEmailBody };
