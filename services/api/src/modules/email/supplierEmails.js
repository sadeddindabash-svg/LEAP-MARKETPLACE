const { shell, section, escapeHtml: h } = require('./templates');

/**
 * Supplier emails in the supplier's own language (patch-supplier-emails).
 * A supplier reads the portal in Chinese, English, Turkish or Arabic (suppliers.portal_language; before they choose, the language of
 * their country). Every email to them is written in that language first, then a short English copy under it (English only for English).
 * Money is always in the supplier's own currency (CNY, SAR or TRY).
 * Each builder returns { subject, html, text, title, body } — title/body are the short form for the bell in the portal.
 */
const SUPPLIER_LANGS = ['zh', 'en', 'tr', 'ar'];
const PORTAL = () => process.env.SUPPLIER_PORTAL_URL || 'https://supplier.leapautoparts.com';

function langForCountry(country) {
  const c = String(country || '').trim().toLowerCase();
  if (['china', 'hong kong', 'taiwan', 'macau', 'macao'].includes(c)) return 'zh';
  if (['turkey', 'türkiye', 'turkiye'].includes(c)) return 'tr';
  if (['saudi arabia', 'united arab emirates', 'kuwait', 'qatar', 'bahrain', 'oman', 'jordan', 'egypt', 'iraq', 'lebanon', 'morocco', 'algeria', 'tunisia', 'libya', 'yemen', 'syria', 'palestine', 'sudan'].includes(c)) return 'ar';
  return 'en';
}
/** The language to write to this supplier in: what they chose in the portal, else their country's. */
function supplierEmailLang(supplier) {
  const l = supplier && supplier.portal_language;
  return SUPPLIER_LANGS.includes(l) ? l : langForCountry(supplier && supplier.country);
}

function money(amount, currency) {
  const n = Number(amount || 0);
  const s = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (currency === 'SAR') return `SAR ${s}`;
  if (currency === 'TRY') return `₺${s}`;
  if (currency === 'USD') return `$${s}`;
  return `¥${s}`;
}
// patch-supplier-texts: Leap's corrections to the Turkish / Arabic wording (admin > Settings > Supplier portal texts), keyed by the English text
function ov(l, en) {
  if (l !== 'tr' && l !== 'ar') return null;
  try { return require('../supplierTexts/store').override(l, en); } catch { return null; }
}
/** entry = { zh, en, tr, ar } of strings, lists or objects: this language's, with any correction laid over it */
function pick(entry, l) {
  const own = entry[l];
  if (typeof own === 'string') return ov(l, entry.en) ?? own;
  if (Array.isArray(own)) return own.map((x, i) => ov(l, entry.en[i]) ?? x);
  return Object.fromEntries(Object.keys(own).map((k) => [k, ov(l, entry.en[k]) ?? own[k]]));
}
// patch-supplier-languages: a language switched off in the admin is written in English (the supplier's choice is kept for later)
function langOn(lang) {
  try { return require('../supplierTexts/store').isLangEnabled(lang); } catch { return true; }
}
const firstLang = (lang) => (SUPPLIER_LANGS.includes(lang) && langOn(lang) ? lang : 'en');
const fill = (tpl, v) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (v[k] === undefined || v[k] === null ? '' : String(v[k])));

const LABEL = {
  portal: { zh: '打开供应商门户', en: 'Open the supplier portal', tr: 'Tedarikçi portalını aç', ar: 'افتح بوابة الموردين' },
  englishCopy: { zh: 'English', en: 'English', tr: 'English', ar: 'English' },
};

// One email from per-language parts: build(lang) -> { heading, bodyHtml, text, ctaUrl?, ctaLabel? }
function compose(lang, build, subjectOf) {
  lang = firstLang(lang);
  const langs = lang === 'en' || !SUPPLIER_LANGS.includes(lang) ? ['en'] : [lang, 'en'];
  const parts = langs.map((l) => ({ l, ...build(l) }));
  const divider = `<tr><td style="padding: 8px 32px;"><div style="border-top: 1px solid #E4E6EA;"></div></td></tr>`;
  const html = shell(parts.map((p, i) => {
    const dir = p.l === 'ar' ? 'rtl' : 'ltr';
    if (i === 0) return section({ heading: p.heading, bodyHtml: p.bodyHtml, ctaUrl: p.ctaUrl, ctaLabel: p.ctaLabel, dir });
    // the English copy: smaller, under a line
    return divider + `<tr><td dir="ltr" style="padding: 8px 32px 24px 32px; text-align: left; font-size: 12.5px; color: #6B7280; line-height: 1.6;"><b>${p.heading}</b><br>${p.bodyHtml}</td></tr>`;
  }).join(''), { lang: langs[0] === 'ar' ? 'ar' : 'en' });
  const text = parts.map((p) => `${p.headingText || p.heading}\n\n${p.text}${p.ctaUrl ? `\n\n${p.ctaUrl}` : ''}`).join('\n\n----------\n\n');
  const first = parts[0];
  const subject = subjectOf ? subjectOf(langs) : (langs.length > 1 ? `${first.headingText || first.heading} · ${parts[1].headingText || parts[1].heading}` : first.headingText || first.heading);
  return { subject, html, text, title: first.headingText || first.heading, body: first.text };
}

// ---- the sign-up code
const CODE = {
  zh: ['Leap 供应商注册验证码', '您的验证码是 {code}，{m} 分钟内有效。如果不是您本人操作，请忽略此邮件。'],
  en: ['Your Leap supplier sign-up code', 'Your code is {code}. It is valid for {m} minutes. If you did not sign up, ignore this email.'],
  tr: ['Leap tedarikçi kayıt kodunuz', 'Kodunuz {code}. {m} dakika geçerlidir. Kayıt olmadıysanız bu e-postayı dikkate almayın.'],
  ar: ['رمز تسجيلك كمورد في Leap', 'رمزك هو {code}. صالح لمدة {m} دقيقة. إذا لم تقم بالتسجيل فتجاهل هذه الرسالة.'],
};
function signupCodeEmail({ lang, code, minutes }) {
  const big = `<b style="font-size:22px;letter-spacing:3px">${h(code)}</b>`;
  return compose(lang, (l) => ({
    heading: pick(CODE, l)[0],
    bodyHtml: fill(h(pick(CODE, l)[1]), { code: big, m: minutes }),
    text: fill(pick(CODE, l)[1], { code, m: minutes }),
  }), (langs) => `${pick(CODE, langs[0])[0]}: ${code}${langs.length > 1 ? ' · Your code' : ''}`);
}

// ---- patch-supplier-no-two-step: changing the sign-in email (the code to the NEW address, then a notice to the OLD one)
const CHANGE_CODE = {
  zh: ['Leap 更换邮箱验证码', '您正在把 Leap 供应商账户的登录邮箱改为这个邮箱。验证码是 {code}，{m} 分钟内有效。如果不是您本人操作，请忽略此邮件。'],
  en: ['Your Leap email change code', 'You are changing the sign-in email of your Leap supplier account to this address. Your code is {code}. It is valid for {m} minutes. If this wasn\'t you, ignore this email.'],
  tr: ['Leap e-posta değiştirme kodunuz', 'Leap tedarikçi hesabınızın giriş e-postasını bu adresle değiştiriyorsunuz. Kodunuz {code}. {m} dakika geçerlidir. Siz değilseniz bu e-postayı dikkate almayın.'],
  ar: ['رمز تغيير بريدك في Leap', 'أنت تغيّر بريد تسجيل الدخول لحسابك كمورد في Leap إلى هذا العنوان. رمزك هو {code}. صالح لمدة {m} دقيقة. إذا لم تكن أنت فتجاهل هذه الرسالة.'],
};
function emailChangeCodeEmail({ lang, code, minutes }) {
  const big = `<b style="font-size:22px;letter-spacing:3px">${h(code)}</b>`;
  return compose(lang, (l) => ({
    heading: pick(CHANGE_CODE, l)[0],
    bodyHtml: fill(h(pick(CHANGE_CODE, l)[1]), { code: big, m: minutes }),
    text: fill(pick(CHANGE_CODE, l)[1], { code, m: minutes }),
  }), (langs) => `${pick(CHANGE_CODE, langs[0])[0]}: ${code}`);
}
const CHANGED = {
  zh: ['您的 Leap 登录邮箱已更换', '您的 Leap 供应商账户登录邮箱已改为 {email}。以后的订单和结算邮件会发到新邮箱。如果不是您本人操作，请立即回复此邮件或联系 Leap。'],
  en: ['Your Leap sign-in email was changed', 'The sign-in email of your Leap supplier account was changed to {email}. Order and payout emails go there from now on. If this wasn\'t you, reply to this email or contact Leap at once.'],
  tr: ['Leap giriş e-postanız değiştirildi', 'Leap tedarikçi hesabınızın giriş e-postası {email} olarak değiştirildi. Sipariş ve ödeme e-postaları artık oraya gider. Siz değilseniz hemen bu e-postayı yanıtlayın veya Leap ile iletişime geçin.'],
  ar: ['تم تغيير بريد تسجيل الدخول في Leap', 'تم تغيير بريد تسجيل الدخول لحسابك كمورد في Leap إلى {email}. ستصل رسائل الطلبات والمدفوعات إليه من الآن. إذا لم تكن أنت فرُدّ على هذه الرسالة أو تواصل مع Leap فوراً.'],
};
function emailChangedNoticeEmail({ lang, newEmail }) {
  return compose(lang, (l) => ({
    heading: pick(CHANGED, l)[0],
    bodyHtml: fill(h(pick(CHANGED, l)[1]), { email: `<b>${h(newEmail)}</b>` }),
    text: fill(pick(CHANGED, l)[1], { email: newEmail }),
  }));
}

// ---- Leap's decision on the supplier's application, and freezing
const VERDICT = {
  verified: {
    zh: ['您的供应商账户已通过审核', '恭喜！Leap 已批准您的公司。每个商品审核通过后即会向买家展示。'],
    en: ['Your supplier account is approved', 'Congratulations! Leap approved your company. Each of your products goes on sale once it is reviewed.'],
    tr: ['Tedarikçi hesabınız onaylandı', 'Tebrikler! Leap şirketinizi onayladı. Her ürününüz incelendikten sonra satışa çıkar.'],
    ar: ['تمت الموافقة على حسابك كمورد', 'تهانينا! وافقت Leap على شركتك. يُعرض كل منتج من منتجاتك للبيع بعد مراجعته.'],
  },
  more_info: {
    zh: ['Leap 需要更多资料', '为完成审核，Leap 需要您补充以下资料（请登录供应商门户补充）：'],
    en: ['Leap needs more information', 'To finish reviewing your application, Leap needs the following (add it in the supplier portal):'],
    tr: ['Leap daha fazla bilgiye ihtiyaç duyuyor', 'Başvurunuzun incelenmesini tamamlamak için Leap aşağıdakilere ihtiyaç duyuyor (tedarikçi portalından ekleyin):'],
    ar: ['تحتاج Leap إلى مزيد من المعلومات', 'لإكمال مراجعة طلبك، تحتاج Leap إلى ما يلي (أضفه في بوابة الموردين):'],
  },
  rejected: {
    zh: ['您的供应商申请未通过', '很抱歉，Leap 暂时无法批准您的供应商申请。'],
    en: ['Your supplier application was not approved', 'Sorry, Leap cannot approve your supplier application at this time.'],
    tr: ['Tedarikçi başvurunuz onaylanmadı', 'Üzgünüz, Leap şu anda tedarikçi başvurunuzu onaylayamıyor.'],
    ar: ['لم تتم الموافقة على طلبك كمورد', 'نأسف، لا تستطيع Leap الموافقة على طلبك كمورد في الوقت الحالي.'],
  },
  frozen: {
    zh: ['您的供应商账户已被冻结', '冻结期间，您的商品不会向买家展示，也不会收到新订单。您仍可登录，完成已接的订单、处理退货并查看结算。如有疑问，请在消息中心联系 Leap。'],
    en: ['Your supplier account is frozen', 'While frozen, your products are not shown to buyers and you get no new orders. You can still sign in, finish orders you already have, answer returns and see payouts. Write to Leap in Messages if you have a question.'],
    tr: ['Tedarikçi hesabınız donduruldu', 'Hesabınız dondurulduğu sürece ürünleriniz alıcılara gösterilmez ve yeni sipariş almazsınız. Yine de giriş yapabilir, mevcut siparişlerinizi tamamlayabilir, iadeleri yanıtlayabilir ve ödemeleri görebilirsiniz. Sorunuz varsa Mesajlar bölümünden Leap\'e yazın.'],
    ar: ['تم تجميد حسابك كمورد', 'أثناء التجميد لا تُعرض منتجاتك للمشترين ولا تصلك طلبات جديدة. ما زال بإمكانك تسجيل الدخول وإكمال الطلبات الحالية والرد على المرتجعات والاطلاع على المدفوعات. راسل Leap من قسم الرسائل إذا كان لديك سؤال.'],
  },
  unfrozen: {
    zh: ['您的供应商账户已解除冻结', '您的商品已重新向买家展示，可以接收新订单。'],
    en: ['Your supplier account is active again', 'Your products are shown to buyers again and you can receive new orders.'],
    tr: ['Tedarikçi hesabınız yeniden aktif', 'Ürünleriniz yeniden alıcılara gösteriliyor ve yeni sipariş alabilirsiniz.'],
    ar: ['حسابك كمورد نشط مرة أخرى', 'تُعرض منتجاتك للمشترين مرة أخرى ويمكنك استلام طلبات جديدة.'],
  },
};
function decisionEmail({ lang, status, message }) {
  const v = VERDICT[status];
  if (!v) throw new Error(`unknown supplier decision: ${status}`);
  // Leap's own words keep their direction (an English note inside an Arabic email), the gold edge on the reading side
  const side = firstLang(lang) === 'ar' ? 'right' : 'left';
  const note = message ? `<p dir="auto" style="background:#f5f6f8;border-${side}:4px solid #f9b317;padding:10px 14px;white-space:pre-wrap;margin:12px 0 0">${h(message)}</p>` : '';
  return compose(lang, (l) => {
    const [title, text] = pick(v, l);
    return {
      heading: title,
      bodyHtml: `${h(text)}${l === firstLang(lang) ? note : ''}`,      // Leap's own words once, under the first language
      text: `${text}${message ? `\n\nLeap: ${message}` : ''}`,
      ctaUrl: PORTAL(), ctaLabel: pick(LABEL.portal, l),
    };
  });
}

// ---- the weekly summary
const DIGEST = {
  zh: { heading: '您的每周摘要', hi: '您好{name}，以下是您本周的摘要：', orders: '{n} 个新订单（金额 {money}）', ordersNone: '本周没有新订单', reviews: '{n} 条新评价（平均 {r}★）', reviewsNone: '没有新评价', messages: '{n} 条来自买家或平台的新消息', end: '登录供应商门户查看详情。' },
  en: { heading: 'Your weekly summary', hi: 'Hi{name}, here is your weekly summary:', orders: '{n} new order(s) this week (worth {money})', ordersNone: 'No new orders this week', reviews: '{n} new review(s) (average {r}★)', reviewsNone: 'No new reviews', messages: '{n} new message(s) from buyers or the platform', end: 'Log in to the supplier portal for the full details.' },
  tr: { heading: 'Haftalık özetiniz', hi: 'Merhaba{name}, bu haftaki özetiniz:', orders: 'Bu hafta {n} yeni sipariş (toplam {money})', ordersNone: 'Bu hafta yeni sipariş yok', reviews: '{n} yeni değerlendirme (ortalama {r}★)', reviewsNone: 'Yeni değerlendirme yok', messages: 'Alıcılardan veya platformdan {n} yeni mesaj', end: 'Ayrıntılar için tedarikçi portalına giriş yapın.' },
  ar: { heading: 'ملخصك الأسبوعي', hi: 'مرحبًا{name}، إليك ملخص هذا الأسبوع:', orders: '{n} طلبات جديدة هذا الأسبوع (بقيمة {money})', ordersNone: 'لا طلبات جديدة هذا الأسبوع', reviews: '{n} تقييمات جديدة (المتوسط {r}★)', reviewsNone: 'لا تقييمات جديدة', messages: '{n} رسائل جديدة من المشترين أو المنصة', end: 'سجّل الدخول إلى بوابة الموردين للاطلاع على التفاصيل.' },
};
function weeklyDigestEmail({ lang, name, currency, orderCount, totalValue, reviewCount, avgRating, messageCount }) {
  return compose(lang, (l) => {
    const d = pick(DIGEST, l);
    const sep = l === 'zh' ? '' : ' ';
    const iso = (x) => (l === 'ar' ? `\u2066${x}\u2069` : x);      // "SAR 4,860.00" and "4.7★" keep their order inside Arabic
    const lines = [
      orderCount > 0 ? fill(d.orders, { n: orderCount, money: iso(money(totalValue, currency)) }) : d.ordersNone,
      reviewCount > 0 ? fill(d.reviews, { n: reviewCount, r: iso(Number(avgRating).toFixed(1)) }) : d.reviewsNone,
      fill(d.messages, { n: messageCount }),
    ];
    const hi = fill(d.hi, { name: name ? `${sep}${name}` : '' });
    return {
      heading: d.heading,
      bodyHtml: `${h(hi)}<br><br>${lines.map((x) => h(x).replace(/^(\d+)/, '<b>$1</b>')).join('<br>')}<br><br>${h(d.end)}`,
      text: `${hi}\n\n${lines.join('\n')}\n\n${d.end}`,
      ctaUrl: PORTAL(), ctaLabel: pick(LABEL.portal, l),
    };
  });
}

// ---- a payout was recorded
const PAYOUT = {
  zh: ['付款已记录', '一笔 {money} 的付款（共 {n} 个订单）已记入您的账户。'],
  en: ['Payout recorded', 'A payout of {money} covering {n} order(s) has been recorded to your account.'],
  tr: ['Ödeme kaydedildi', '{n} siparişi kapsayan {money} tutarında bir ödeme hesabınıza kaydedildi.'],
  ar: ['تم تسجيل الدفعة', 'تم تسجيل دفعة بقيمة {money} تغطي {n} طلبات في حسابك.'],
};
function payoutEmail({ lang, amount, currency, orderCount }) {
  return compose(lang, (l) => {
    const P = pick(PAYOUT, l);
    const body = fill(P[1], { money: l === 'ar' ? `\u2066${money(amount, currency)}\u2069` : money(amount, currency), n: orderCount });
    return { heading: P[0], bodyHtml: h(body), text: body, ctaUrl: PORTAL(), ctaLabel: pick(LABEL.portal, l) };
  });
}

// ---- sign-ups from the person's country are open again (the waiting list)
const OPEN = {
  zh: ['现在可以注册成为 Leap 供应商', '感谢您的等待。Leap 现已接受您所在国家/地区的供应商，欢迎注册。', '立即注册'],
  en: ['You can now sign up as a Leap supplier', 'Thank you for waiting. Leap now accepts suppliers from your country. You are welcome to sign up.', 'Sign up'],
  tr: ['Artık Leap tedarikçisi olarak kayıt olabilirsiniz', 'Beklediğiniz için teşekkürler. Leap artık ülkenizden tedarikçi kabul ediyor. Kayıt olabilirsiniz.', 'Kayıt ol'],
  ar: ['يمكنك الآن التسجيل كمورد في Leap', 'شكرًا على انتظارك. تقبل Leap الآن موردين من بلدك، ويسعدنا تسجيلك.', 'سجّل الآن'],
};
function signupsOpenEmail({ lang }) {
  return compose(lang, (l) => { const o = pick(OPEN, l); return { heading: o[0], bodyHtml: h(o[1]), text: o[1], ctaUrl: `${PORTAL()}/?signup=1&lang=${firstLang(lang)}`, ctaLabel: o[2] }; });
}

/** Every email text: [English, Turkish, Arabic] (for the Supplier portal texts page). */
function emailTexts() {
  const out = [];
  const add = (entry) => {
    const en = entry.en;
    if (typeof en === 'string') out.push([en, entry.tr, entry.ar]);
    else for (const k of Object.keys(en)) out.push([en[k], entry.tr[k], entry.ar[k]]);
  };
  [CODE, ...Object.values(VERDICT), DIGEST, PAYOUT, OPEN, LABEL.portal].forEach(add);
  return out;
}

module.exports = { emailTexts, SUPPLIER_LANGS, langForCountry, supplierEmailLang, money, signupCodeEmail, emailChangeCodeEmail, emailChangedNoticeEmail, decisionEmail, weeklyDigestEmail, payoutEmail, signupsOpenEmail, VERDICT };
