import 'dart:async';
import 'package:flutter/material.dart';
import '../../widgets/premium.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/auth_state.dart';
import '../../core/cart_state.dart';
import '../../core/currency_state.dart';
import '../../core/garage_state.dart';
import '../../core/language_state.dart';
import '../../core/theme.dart';
import '../../models/category.dart';
import '../../models/product.dart';
import '../../models/vehicle.dart';
import '../../services/api_client.dart';
import '../../services/quotations_api.dart';
import '../garage/garage_screen.dart' show kMaxGarageVehicles;
import '../../widgets/info_dot.dart';      // patch-quote-app-tidy

/// "Get a quotation", like the website: from the parts ticked in the basket, an official quotation from Leap for a named party (insurance first),
/// with the car, who pays (them, me, or split as an accident share) and where the parts go once ordered. The link it gives opens the website's check
/// page, where anyone can see it is genuine, download the PDF and confirm their share; when every share is confirmed it becomes an order.

const _text = <String, Map<String, String>>{
  'get_quotation': {'en': 'Get a quotation', 'ar': 'الحصول على عرض سعر'},
  'my_quotations': {'en': 'My quotations', 'ar': 'عروض أسعاري'},
  'lead': {'en': 'An official quotation from Leap for the parts you chose, to send to whoever will pay for them or approve them.', 'ar': 'عرض سعر رسمي من ليب للقطع التي اخترتها، لترسله لمن سيدفع ثمنها أو يوافق عليها.'},
  'parts_chosen': {'en': '{n} parts chosen', 'ar': '{n} قطع محددة'},
  'none_chosen': {'en': 'Tick the parts in your basket first, then get a quotation for them.', 'ar': 'حدّد القطع في السلة أولًا، ثم اطلب عرض سعر لها.'},
  'car': {'en': 'Car', 'ar': 'السيارة'},
  'car_other': {'en': 'Another car', 'ar': 'سيارة أخرى'},
  'make': {'en': 'Make', 'ar': 'الشركة المصنعة'},
  'model': {'en': 'Model', 'ar': 'الطراز'},
  'year': {'en': 'Year', 'ar': 'السنة'},
  'brand': {'en': 'Brand', 'ar': 'الماركة'},
  'version': {'en': 'Version', 'ar': 'الفئة'},
  'choose_brand': {'en': 'Choose the brand', 'ar': 'اختر الماركة'},
  'choose_model': {'en': 'Choose the model', 'ar': 'اختر الطراز'},
  'choose_year': {'en': 'Choose the year', 'ar': 'اختر السنة'},
  'choose_version': {'en': 'Choose the version', 'ar': 'اختر الفئة'},
  'version_needed': {'en': 'Choose the version: parts differ between versions.', 'ar': 'اختر الفئة: القطع تختلف بين الفئات.'},
  'save_garage': {'en': 'Save it to My Garage', 'ar': 'احفظها في مركبتي'},
  'cars_failed': {'en': 'The list of cars did not load.', 'ar': 'لم تُحمَّل قائمة السيارات.'},
  'none_here': {'en': 'Nothing to choose here yet.', 'ar': 'لا يوجد ما تختاره هنا بعد.'},
  'step_of': {'en': 'STEP {n} OF 4 · {title}', 'ar': 'الخطوة {n} من 4 · {title}'},
  'step_0': {'en': 'THE CAR', 'ar': 'السيارة'},
  'step_1': {'en': 'WHO IT IS FOR', 'ar': 'لمن العرض'},
  'step_2': {'en': 'THE PARTS THAT FIT', 'ar': 'القطع التي تناسب'},
  'step_3': {'en': 'WHO PAYS', 'ar': 'من يدفع'},
  'next': {'en': 'Next', 'ar': 'التالي'},
  'change': {'en': 'Change', 'ar': 'تغيير'},
  'party_insurance_sub': {'en': "Your insurer, or the other driver's", 'ar': 'شركة تأمينك أو تأمين السائق الآخر'},
  'party_repair_shop_sub': {'en': 'The workshop fixing the car', 'ar': 'الورشة التي تصلح السيارة'},
  'party_other_party_sub': {'en': 'The driver who caused the accident', 'ar': 'السائق المتسبب في الحادث'},
  'party_employer_sub': {'en': 'Your company', 'ar': 'شركتك'},
  'party_other_sub': {'en': 'Anyone else', 'ar': 'أي جهة أخرى'},
  'in_this_quote': {'en': 'In this quotation', 'ar': 'في هذا العرض'},
  'search_parts': {'en': 'Search parts for this car', 'ar': 'ابحث عن قطع لهذه السيارة'},
  'all_sections': {'en': 'All', 'ar': 'الكل'},
  'no_fitting': {'en': 'No part here is listed as fitting this car yet.', 'ar': 'لا توجد هنا بعد قطعة مسجّلة كمناسبة لهذه السيارة.'},
  'parts_failed': {'en': 'The parts did not load. Try again.', 'ar': 'لم تُحمَّل القطع. حاول مجددًا.'},
  'ask_sellers': {'en': "Can't find a part? Ask the sellers for it", 'ar': 'لم تجد قطعة؟ اطلبها من البائعين'},
  'add': {'en': 'Add', 'ar': 'أضف'},
  'fits': {'en': 'Fits this car', 'ar': 'تناسب هذه السيارة'},
  'not_fit': {'en': "Doesn't fit this car", 'ar': 'لا تناسب هذه السيارة'},
  'checking': {'en': 'Checking the fit…', 'ar': 'جارٍ فحص التوافق…'},
  'remove': {'en': 'Remove', 'ar': 'إزالة'},
  'in_quote': {'en': '{n} in the quotation · {total}', 'ar': '{n} في العرض · {total}'},
  'err_quote_not_fit': {'en': 'A part does not fit this car. Remove it, or choose one that fits.', 'ar': 'قطعة لا تناسب هذه السيارة. أزلها أو اختر قطعة تناسب.'},
  'basket_note': {'en': '{n} parts from your basket come with it; they are checked against the car in step 3.', 'ar': '{n} قطع من سلتك تنتقل معه، وتُفحص على السيارة في الخطوة 3.'},
  'new_quotation': {'en': 'New quotation', 'ar': 'عرض سعر جديد'},
  'order_parts': {'en': 'Order these parts', 'ar': 'اطلب هذه القطع'},
  'order_parts_sub': {'en': "They go to your basket to pay, at today's prices.", 'ar': 'تُنقل إلى سلتك للدفع، بأسعار اليوم.'},
  'vin': {'en': 'VIN (optional)', 'ar': 'رقم الهيكل VIN (اختياري)'},
  'plate': {'en': 'Plate number (optional)', 'ar': 'رقم اللوحة (اختياري)'},
  'for': {'en': 'Who is it for', 'ar': 'لمن العرض'},
  'party_insurance': {'en': 'Insurance company', 'ar': 'شركة تأمين'},
  'party_repair_shop': {'en': 'Repair shop', 'ar': 'ورشة إصلاح'},
  'party_other_party': {'en': 'Other party (accident)', 'ar': 'الطرف الآخر (حادث)'},
  'party_employer': {'en': 'Employer', 'ar': 'جهة العمل'},      // patch-quote-round2: fleets have their own choice now
  'party_fleet': {'en': 'Fleet / rental company', 'ar': 'شركة أسطول / تأجير'},
  'party_fleet_sub': {'en': 'A fleet or car rental company', 'ar': 'شركة أسطول أو تأجير سيارات'},
  'name_fleet': {'en': 'Fleet or rental company name', 'ar': 'اسم شركة الأسطول أو التأجير'},
  'party_other': {'en': 'Other', 'ar': 'أخرى'},
  'name_insurance': {'en': 'Insurance company name', 'ar': 'اسم شركة التأمين'},
  'name_repair_shop': {'en': 'Repair shop name', 'ar': 'اسم الورشة'},
  'name_other_party': {'en': 'Name of the other party', 'ar': 'اسم الطرف الآخر'},
  'name_employer': {'en': 'Employer name', 'ar': 'اسم جهة العمل'},
  'name_other': {'en': 'Name', 'ar': 'الاسم'},
  'policy': {'en': 'Policy number (optional)', 'ar': 'رقم الوثيقة (اختياري)'},
  'report': {'en': 'Police / accident report no. (optional)', 'ar': 'رقم تقرير الشرطة / الحادث (اختياري)'},
  'report_hint': {'en': 'For example, the Najm report number in Saudi Arabia.', 'ar': 'مثلًا رقم تقرير نجم في السعودية.'},
  'who_pays': {'en': 'Who pays', 'ar': 'من يدفع'},
  'pays_party': {'en': '{name} pays it all', 'ar': 'يدفع {name} كامل المبلغ'},
  'pays_me': {'en': 'I pay it all', 'ar': 'أدفع كامل المبلغ'},
  'pays_split': {'en': 'Split it (accident share)', 'ar': 'تقسيم المبلغ (نسبة تحمّل الحادث)'},
  'buyer': {'en': 'The buyer', 'ar': 'المشتري'},
  'delivery': {'en': 'Delivery address once ordered', 'ar': 'عنوان التوصيل بعد الطلب'},
  'no_address': {'en': 'Add a delivery address first.', 'ar': 'أضف عنوان توصيل أولًا.'},
  'add_address': {'en': 'Add an address', 'ar': 'أضف عنوانًا'},
  'create': {'en': 'Create quotation', 'ar': 'إنشاء عرض السعر'},
  'prices_note': {'en': 'The prices are the ones shown in your basket now. Each seller sets how long its prices hold.', 'ar': 'الأسعار هي المعروضة في سلتك الآن. يحدد كل بائع مدة صلاحية أسعاره.'},
  'state_open': {'en': 'Genuine quotation · valid until {date}', 'ar': 'عرض سعر موثّق · صالح حتى {date}'},
  'state_open_title': {'en': 'Genuine quotation', 'ar': 'عرض سعر موثّق'},
  'state_expired': {'en': 'This quotation expired on {date}', 'ar': 'انتهت صلاحية هذا العرض في {date}'},
  'state_ordered': {'en': 'Ordered · order {order}', 'ar': 'تم الطلب · الطلب {order}'},
  'state_cancelled': {'en': 'This quotation was cancelled', 'ar': 'أُلغي هذا العرض'},
  'badge_open': {'en': 'Valid', 'ar': 'ساري'},
  'badge_expired': {'en': 'Expired', 'ar': 'منتهي'},
  'badge_ordered': {'en': 'Ordered', 'ar': 'تم الطلب'},
  'badge_cancelled': {'en': 'Cancelled', 'ar': 'ملغى'},
  'send_title': {'en': 'Send it', 'ar': 'أرسله'},
  'send_lead': {'en': 'Send this link to whoever pays or approves it. They can check it, download it and confirm their share, with no account.', 'ar': 'أرسل هذا الرابط لمن سيدفع أو يوافق. يمكنه التحقق منه وتحميله وتأكيد حصته دون حساب.'},
  'copy': {'en': 'Copy link', 'ar': 'نسخ الرابط'},
  'copied': {'en': 'Link copied', 'ar': 'تم نسخ الرابط'},
  'share': {'en': 'Share', 'ar': 'مشاركة'},
  'pdf': {'en': 'Download PDF', 'ar': 'تحميل PDF'},
  'confirm_shares': {'en': 'Open the check page (confirm a share)', 'ar': 'فتح صفحة التحقق (تأكيد حصة)'},
  'opened': {'en': 'The link was opened {n} times.', 'ar': 'فُتح الرابط {n} مرة.'},
  'renew': {'en': "Get a new one at today's prices", 'ar': 'عرض جديد بأسعار اليوم'},
  'view_order': {'en': 'View the order', 'ar': 'عرض الطلب'},
  'none_yet': {'en': 'No quotations yet. Tick the parts in your basket, then tap Get a quotation.', 'ar': 'لا توجد عروض أسعار بعد. حدّد القطع في السلة ثم اضغط «الحصول على عرض سعر».'},
  'parts_count': {'en': '{n} parts', 'ar': '{n} قطع'},
  // patch-quote-one-screen
  'next_parts': {'en': 'Next · {n} parts', 'ar': 'التالي · {n} قطع'},
  'back': {'en': 'Back', 'ar': 'رجوع'},
  'quote_box': {'en': 'In the quotation', 'ar': 'في عرض السعر'},
  'box_empty': {'en': 'No parts yet: press + on a part.', 'ar': 'لا توجد قطع بعد: اضغط + على قطعة.'},
  'pays_me_short': {'en': 'Me', 'ar': 'أنا'},
  'pays_split_short': {'en': 'Split', 'ar': 'تقسيم'},
  'total_estimate': {'en': 'Total (estimate)', 'ar': 'الإجمالي (تقديري)'},
  'ready_title': {'en': 'Your quotation is ready', 'ar': 'عرض السعر جاهز'},
  'ready_sub': {'en': 'Send it to whoever pays, to confirm their share.', 'ar': 'أرسله لمن سيدفع ليؤكد حصته.'},
  'home': {'en': 'Home', 'ar': 'الرئيسية'},
  // patch-quote-stock-order
  'in_stock_n': {'en': 'In stock · {n}', 'ar': 'متوفر · {n}'},
  'only_left': {'en': 'Only {n} left', 'ar': 'بقي {n} فقط'},
  'out_of_stock': {'en': 'Out of stock', 'ar': 'غير متوفر'},
  'for_label': {'en': 'For', 'ar': 'لصالح'},
  'parts_title': {'en': 'Parts · {n}', 'ar': 'القطع · {n}'},
  'you': {'en': 'You', 'ar': 'أنت'},
  'issued': {'en': 'Issued', 'ar': 'تاريخ الإصدار'},
  'valid_until': {'en': 'Valid until', 'ar': 'صالح حتى'},
  'subtotal': {'en': 'Subtotal', 'ar': 'المجموع'},
  'shipping': {'en': 'Shipping', 'ar': 'الشحن'},
  'total': {'en': 'Total ({code})', 'ar': 'الإجمالي ({code})'},
  'confirmed': {'en': 'Confirmed ✓', 'ar': 'تم التأكيد ✓'},
  'waiting': {'en': 'Waiting for confirmation', 'ar': 'بانتظار التأكيد'},
  'seller': {'en': 'Seller', 'ar': 'البائع'},
  'sign_in': {'en': 'Sign in to get a quotation and see yours.', 'ar': 'سجّل الدخول للحصول على عرض سعر ورؤية عروضك.'},
  'log_in': {'en': 'Log in', 'ar': 'تسجيل الدخول'},
  'not_invoice': {'en': 'This is a quotation, not a tax invoice. The prices come from the Leap catalogue and cannot be edited.', 'ar': 'هذا عرض سعر وليس فاتورة ضريبية. الأسعار من كتالوج ليب ولا يمكن تعديلها.'},
  'retry': {'en': 'Try again', 'ar': 'حاول مجددًا'},
  'err_quote_items': {'en': 'Choose at least one part, each with a quantity of 1 or more.', 'ar': 'اختر قطعة واحدة على الأقل، بكمية 1 أو أكثر.'},
  'err_quote_unavailable': {'en': 'One of the parts is no longer sold. Untick it in your basket and try again.', 'ar': 'إحدى القطع لم تعد معروضة للبيع. ألغِ تحديدها في السلة وحاول مجددًا.'},
  'err_quote_party': {'en': 'Enter who the quotation is for.', 'ar': 'أدخل لمن عرض السعر.'},
  'err_quote_vehicle': {'en': 'Choose the car: brand, model, year and version.', 'ar': 'اختر السيارة: الماركة والطراز والسنة والفئة.'},
  'err_quote_address': {'en': 'Choose the delivery address.', 'ar': 'اختر عنوان التوصيل.'},
  'err_quote_shares': {'en': 'The shares must add up to 100%.', 'ar': 'يجب أن يكون مجموع الحصص 100%.'},
  'err_generic': {'en': 'Something went wrong. Try again.', 'ar': 'حدث خطأ ما. حاول مجددًا.'},
  // patch-quote-my-share
  'pay_my_share': {'en': 'Confirm my share · {amount}', 'ar': 'تأكيد حصتي · {amount}'},
  'pay_my_share_sub': {'en': 'You pay only your share. The order is placed at these prices when {party} confirms theirs.', 'ar': 'تدفع حصتك فقط. يُنشأ الطلب بهذه الأسعار عندما تؤكد {party} حصتها.'},
  'pay_my_share_last': {'en': 'This is the last share: confirming it places the order at these prices.', 'ar': 'هذه آخر حصة: تأكيدها يُنشئ الطلب بهذه الأسعار.'},
  'my_share_title': {'en': 'Your share: {percent}% · {amount}', 'ar': 'حصتك: {percent}% · {amount}'},
  'your_name': {'en': 'Your name', 'ar': 'اسمك'},
  'your_email': {'en': 'Email', 'ar': 'البريد الإلكتروني'},
  'your_phone': {'en': 'Phone (optional)', 'ar': 'الهاتف (اختياري)'},
  'pay_method': {'en': 'How you will pay your share', 'ar': 'طريقة دفع حصتك'},
  'no_methods': {'en': 'No payment method is available for this country yet.', 'ar': 'لا توجد طريقة دفع متاحة لهذا البلد بعد.'},
  'no_online_money': {'en': 'No money is taken online: Leap tells you how to pay your share, as at checkout.', 'ar': 'لا يُخصم أي مبلغ عبر الإنترنت: تخبرك ليب بطريقة دفع حصتك، كما عند الدفع.'},
  'confirm_share_btn': {'en': 'Confirm my share', 'ar': 'تأكيد حصتي'},
  'share_done': {'en': 'Your share is confirmed. The order is placed when every share is confirmed.', 'ar': 'تم تأكيد حصتك. يُنشأ الطلب عند تأكيد جميع الحصص.'},
  'share_ordered': {'en': 'Every share is confirmed: your order {order} is placed.', 'ar': 'تم تأكيد جميع الحصص: تم إنشاء طلبك {order}.'},
  'waiting_party': {'en': 'Waiting for {party} to confirm their share. Send them the link.', 'ar': 'بانتظار تأكيد {party} لحصتها. أرسل لها الرابط.'},
  'err_quote_payer_name': {'en': 'Enter your name.', 'ar': 'أدخل اسمك.'},
  'err_quote_payer_email': {'en': 'Enter a valid email address.', 'ar': 'أدخل بريدًا إلكترونيًا صحيحًا.'},
  'err_quote_payment_method': {'en': 'Choose a payment method.', 'ar': 'اختر طريقة الدفع.'},
  'err_quote_share_done': {'en': 'This share is already confirmed.', 'ar': 'هذه الحصة مؤكدة بالفعل.'},
  'err_quote_out_of_stock': {'en': 'A part is out of stock now, so the order cannot be placed. Ask for a new quotation.', 'ar': 'إحدى القطع نفدت الآن، لذا لا يمكن إنشاء الطلب. اطلب عرض سعر جديدًا.'},
};

const _errorKey = {
  'quote_items': 'err_quote_items', 'quote_unavailable': 'err_quote_unavailable', 'quote_party': 'err_quote_party', 'quote_vehicle': 'err_quote_vehicle', 'quote_not_fit': 'err_quote_not_fit',
  'quote_address': 'err_quote_address', 'quote_share_total': 'err_quote_shares', 'quote_share_percent': 'err_quote_shares', 'quote_share_payer': 'err_quote_shares',
  'quote_payer_name': 'err_quote_payer_name', 'quote_payer_email': 'err_quote_payer_email', 'quote_payment_method': 'err_quote_payment_method',      // patch-quote-my-share
  'quote_share_done': 'err_quote_share_done', 'quote_out_of_stock': 'err_quote_out_of_stock',
};

bool _ar(BuildContext context) => context.read<LanguageState>().isArabic;
String _lang(BuildContext context) => _ar(context) ? 'ar' : 'en';

/// The quotation texts in the app's language (used by the account menu and the basket too).
String qtr(BuildContext context, String key) => _text[key]?[_ar(context) ? 'ar' : 'en'] ?? key;

String _errorText(BuildContext context, Object e) {
  if (e is ApiException) {
    final k = e.code == null ? null : _errorKey[e.code];
    return k != null ? qtr(context, k) : e.message;
  }
  return qtr(context, 'err_generic');
}

const _arabWords = {'SAR': 'ريال', 'AED': 'درهم', 'OMR': 'ريال', 'QAR': 'ريال', 'KWD': 'دينار', 'BHD': 'دينار', 'JOD': 'دينار', 'USD': 'دولار'};

/// An amount of a quotation in its own currency, at the rate of the day it was issued, with cents: "EUR 678.18" / "2,562.00 درهم".
String _money(BuildContext context, num usd, Map<String, dynamic> currency) {
  final code = (currency['code'] as String?) ?? 'USD';
  final rate = (currency['rate'] as num?)?.toDouble() ?? 1;
  final digits = const {'KWD', 'BHD', 'OMR', 'JOD'}.contains(code) ? 3 : 2;
  final fixed = (usd.toDouble() * (rate > 0 ? rate : 1)).toStringAsFixed(digits);
  final parts = fixed.split('.');
  final whole = parts[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (m) => ',');
  final n = '$whole.${parts[1]}';
  return _ar(context) ? '$n ${_arabWords[code] ?? code}' : '$code $n';
}

String _date(BuildContext context, String iso) {
  final d = DateTime.parse(iso).toLocal();
  const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ar = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return '${d.day} ${(_ar(context) ? ar : en)[d.month - 1]} ${d.year}';
}

// The quotation's car: in Arabic when the app is (its Arabic brand, model and version, kept since the car comes from the catalogue), else in English.
String _vehicleLine(Map<String, dynamic> v, {bool ar = false}) {
  String? pick(String key) {
    final arValue = v['${key}Ar'];
    return ar && arValue is String && arValue.isNotEmpty ? arValue : (v[key] == null ? null : '${v[key]}');
  }
  return [pick('make'), pick('model'), '${v['year'] ?? ''}', pick('version')].where((x) => x != null && x.isNotEmpty).join(' ');
}

Color _stateColor(String state) => switch (state) { 'open' => const Color(0xFF0F6B49), 'ordered' => const Color(0xFF0B3146), 'expired' => const Color(0xFFA12A21), _ => Colors.grey };
Color _stateBack(String state) => switch (state) { 'open' => const Color(0xFFE8F7EF), 'ordered' => const Color(0xFFEAF3F9), 'expired' => const Color(0xFFFDF0EF), _ => const Color(0xFFF4F6F8) };

Widget _signIn(BuildContext context, String title) => Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(qtr(context, 'sign_in'), textAlign: TextAlign.center),
            const SizedBox(height: 16),
            ElevatedButton(onPressed: () => context.push('/login'), child: Text(qtr(context, 'log_in'))),
          ]),
        ),
      ),
    );

class _Card extends StatelessWidget {
  final String? title;
  final List<Widget> children;
  final String? info;      // patch-quote-app-tidy: an explanation in an (i) beside the title
  const _Card({this.title, required this.children, this.info});
  @override
  Widget build(BuildContext context) {
    final p = LeapPalette.of(context);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: Premium.cardFor(p, radius: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (title != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(children: [
          Flexible(child: Text(title!, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: p.ink))),
          if (info != null) Padding(padding: const EdgeInsetsDirectional.only(start: 6), child: InfoDot(info!, color: p.muted)),
        ])),
        ...children,
      ]),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------------- Get a quotation

class NewQuotationScreen extends StatefulWidget {
  /// Opened from the basket: its ticked parts come into the quotation, and are checked against the car like any other.
  final bool fromBasket;
  const NewQuotationScreen({super.key, this.fromBasket = false});
  @override
  State<NewQuotationScreen> createState() => _NewQuotationScreenState();
}

/// A part of the quotation being made. The price is the shop's, shown as a guide: the server prices the quotation itself.
class _QItem {
  final String productId;
  final String name;
  final double price;
  final String? photo;
  int quantity;
  bool? fits; // null while it is being checked against the car
  _QItem({required this.productId, required this.name, required this.price, this.photo, this.quantity = 1, this.fits});
}

/// Get a quotation, car first, in 4 steps (confirmed with the person via mockup):
///   1 the car (My Garage, or Brand > Model > Year > Version from the catalogue, never typed);
///   2 who it is for (a list), its name, the policy number for an insurer, the police / Najm report and the plate;
///   3 the parts: the shop filtered to that exact car and version, so every part shown fits it (the sellers' fitment); parts brought from the basket are
///     checked too, and one that does not fit must be removed;
///   4 who pays and where the parts go. Then the quotation (the server checks the car and the fit again).
class _NewQuotationScreenState extends State<NewQuotationScreen> {
  static const _otherCar = '__other__';
  static const _parties = ['insurance', 'repair_shop', 'other_party', 'employer', 'fleet', 'other'];      // patch-quote-round2: + fleet / rental company
  static const _partyIcons = {
    'insurance': Icons.shield_outlined,
    'repair_shop': Icons.build_outlined,
    'other_party': Icons.car_crash_outlined,
    'employer': Icons.business_outlined,
    'fleet': Icons.local_shipping_outlined,
    'other': Icons.person_outline,
  };
  int _step = 0; // 0 the car, 1 who it is for, 2 the parts, 3 who pays
  List<Vehicle>? _garage;
  List<dynamic>? _addresses;
  String? _car;
  _PickedCar? _other;
  int _otherKey = 0; // a fresh "Another car" picker each time "Another car" is chosen again
  bool _saveCar = true;
  String _party = 'insurance';
  String _pay = 'party';
  String? _addressId;
  bool _busy = false;
  String? _error;
  final _items = <String, _QItem>{};
  final _vin = TextEditingController(), _plate = TextEditingController(), _name = TextEditingController();
  final _policy = TextEditingController(), _report = TextEditingController(), _percent = TextEditingController(text: '75');
  final _search = TextEditingController();
  // the parts step
  List<ProductCategory>? _categories;
  String? _category;
  List<Product>? _results;
  bool _resultsFailed = false;
  int _searchTicket = 0;
  Timer? _debounce;
  String? _checkedFor; // the car the parts were last looked up and checked for

  bool _started = false;      // patch-quote-app-tidy: the lists are read once the person is signed in (also after signing in from here)

  @override
  void initState() {
    super.initState();
    _start();
  }

  void _start() {
    final token = context.read<AuthState>().token;
    if (token == null || _started) return;
    _started = true;
    _loadGarage(token);
    _loadAddresses(token);
    _loadCategories();
    if (widget.fromBasket) {
      for (final i in context.read<CartState>().forCheckout.items) {
        _items[i.productId] = _QItem(productId: i.productId, name: i.name, price: i.price, photo: i.imageUrl == null ? null : ApiClient.resolveMediaUrl(i.imageUrl!), quantity: i.quantity);
      }
    }
  }

  // Each list on its own: a failure leaves it empty (another car can still be chosen; an address can be added).
  Future<void> _loadGarage(String token) async {
    List<Vehicle> list;
    try { list = await ApiClient().fetchMyGarage(token); } catch (_) { list = []; }
    list = list.where((v) => v.hasYear).toList();      // patch-garage-optional-year: a quotation needs the year: a car saved without it is chosen as another car
    if (mounted) setState(() => _garage = list);
  }

  Future<void> _loadAddresses(String token) async {
    List<dynamic> list;
    try { list = await ApiClient().fetchMyAddresses(token); } catch (_) { list = []; }
    if (mounted) setState(() => _addresses = list);
  }

  Future<void> _loadCategories() async {
    List<ProductCategory> list;
    try { list = await ApiClient().fetchCategories(); } catch (_) { list = []; }
    if (mounted) setState(() => _categories = list);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    for (final c in [_vin, _plate, _name, _policy, _report, _percent, _search]) { c.dispose(); }
    super.dispose();
  }

  String _key(Vehicle v) => '${v.generationId}:${v.year}:${v.versionId ?? ''}';

  String get _pick {
    final g = _garage;
    return _car ?? (g != null && g.isNotEmpty ? _key(g.firstWhere((v) => v.isDefault, orElse: () => g.first)) : _otherCar);
  }

  Vehicle? get _garageCar {
    final pick = _pick;
    for (final v in _garage ?? const <Vehicle>[]) {
      if (_key(v) == pick) return v;
    }
    return null;
  }

  /// The chosen car as the server takes it (a car of the catalogue), or null while none is complete.
  Map<String, dynamic>? get _vehicle {
    final g = _garageCar;
    if (g != null) return {'generationId': g.generationId, 'year': g.year, 'versionId': g.versionId};
    final o = _other;
    if (_pick == _otherCar && o != null) return {'generationId': o.generationId, 'year': o.year, 'versionId': o.versionId};
    return null;
  }

  String _garageName(Vehicle v, bool ar) => '${ar && (v.brandAr ?? '').isNotEmpty ? v.brandAr : v.brand} ${ar && (v.modelAr ?? '').isNotEmpty ? v.modelAr : v.model} ${v.year}';
  String? _garageVersion(Vehicle v, bool ar) => ar && (v.versionNameAr ?? '').isNotEmpty ? v.versionNameAr : v.versionName;

  String get _carLabel {
    final ar = _ar(context);
    final g = _garageCar;
    if (g != null) {
      final version = _garageVersion(g, ar);
      return version == null || version.isEmpty ? _garageName(g, ar) : '${_garageName(g, ar)} · $version';
    }
    return _other?.label ?? '';
  }

  int get _partyPercent => (int.tryParse(_percent.text.trim()) ?? 75).clamp(1, 99);
  int get _count => _items.values.fold<int>(0, (s, i) => s + i.quantity);
  double get _estimate => _items.values.fold<double>(0, (s, i) => s + i.price * i.quantity);

  // ---- moving between the steps

  void _next() {
    setState(() => _error = null);
    switch (_step) {
      case 0:
        if (_vehicle == null) { setState(() => _error = qtr(context, 'err_quote_vehicle')); return; }
        setState(() => _step = 1);
      case 1:
        if (_name.text.trim().isEmpty) { setState(() => _error = qtr(context, 'err_quote_party')); return; }
        setState(() => _step = 2);
        _enterParts();
      case 2:
        if (_items.isEmpty) { setState(() => _error = qtr(context, 'err_quote_items')); return; }
        if (_items.values.any((i) => i.fits == false)) { setState(() => _error = qtr(context, 'err_quote_not_fit')); return; }
        if (_items.values.any((i) => i.fits == null)) { setState(() => _error = qtr(context, 'checking')); return; }
        setState(() => _step = 3);
    }
  }

  void _back() => setState(() { _step = _step > 0 ? _step - 1 : 0; _error = null; });

  /// The parts step for the chosen car: the fitting parts are looked up, and the parts already in the quotation are checked (again, when the car changed).
  void _enterParts() {
    final v = _vehicle;
    if (v == null) return;
    final key = '${v['generationId']}:${v['year']}:${v['versionId'] ?? ''}';
    if (_checkedFor == key) return;
    _checkedFor = key;
    _runSearch();
    _checkFits();
  }

  Future<void> _checkFits() async {
    final vehicle = _vehicle;
    final token = context.read<AuthState>().token;
    if (vehicle == null || token == null || _items.isEmpty) return;
    final key = _checkedFor;
    setState(() { for (final i in _items.values) { i.fits = null; } });
    Set<String>? answer;
    try {
      answer = await QuotationsApi().fitCheck(token, vehicle, _items.keys.toList(), _lang(context));
    } catch (_) {
      answer = null; // not checked here: the server checks every part again when the quotation is made
    }
    final fits = answer;
    if (!mounted || key != _checkedFor) return;
    setState(() { for (final i in _items.values) { i.fits = fits == null ? true : fits.contains(i.productId); } });
  }

  void _onSearchChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), _runSearch);
  }

  Future<void> _runSearch() async {
    final vehicle = _vehicle;
    if (vehicle == null) return;
    final t = ++_searchTicket;
    setState(() { _results = null; _resultsFailed = false; });
    try {
      final list = await QuotationsApi().fittingParts(vehicle, search: _search.text.trim(), category: _category, lang: _lang(context));
      if (mounted && t == _searchTicket) setState(() => _results = list);
    } catch (_) {
      if (mounted && t == _searchTicket) setState(() { _results = const []; _resultsFailed = true; });
    }
  }

  // ---- making it

  Future<void> _submit() async {
    setState(() => _error = null);
    final vehicle = _vehicle;
    if (vehicle == null) { setState(() { _step = 0; _error = qtr(context, 'err_quote_vehicle'); }); return; }
    vehicle['vin'] = null;      // patch-quote-fixes: no VIN
    vehicle['plate'] = _plate.text.trim().isEmpty ? null : _plate.text.trim();
    final addresses = (_addresses ?? const []).cast<Map<String, dynamic>>();
    final addressId = _addressId ?? addresses.where((a) => a['isDefault'] == true).map((a) => a['id'] as String).fold<String?>(null, (found, id) => found ?? id) ?? (addresses.isNotEmpty ? addresses.first['id'] as String : null);
    if (addressId == null) { setState(() => _error = qtr(context, 'err_quote_address')); return; }
    final List<Map<String, dynamic>> shares = switch (_pay) {
      'buyer' => [{'payer': 'buyer', 'percent': 100}],
      'split' => [{'payer': 'party', 'percent': _partyPercent}, {'payer': 'buyer', 'percent': 100 - _partyPercent}],
      _ => [{'payer': 'party', 'percent': 100}],
    };
    final token = context.read<AuthState>().token;
    if (token == null) return;
    final lang = _lang(context);
    final currency = context.read<CurrencyState>().currencyCode;
    final garage = _garage ?? const <Vehicle>[];
    final other = _garageCar == null ? _other : null;
    setState(() => _busy = true);
    try {
      final q = await QuotationsApi().create(token, {
        'items': [for (final i in _items.values) {'productId': i.productId, 'quantity': i.quantity}],
        'vehicle': vehicle, 'partyType': _party, 'partyName': _name.text.trim(),
        if (_party == 'insurance' && _policy.text.trim().isNotEmpty) 'policyNumber': _policy.text.trim(),
        if (_report.text.trim().isNotEmpty) 'reportNumber': _report.text.trim(),
        'shares': shares, 'addressId': addressId, 'lang': lang, 'displayCurrency': currency,
      }, lang);
      if (!mounted) return;
      // "Save it to My Garage" (ticked): the car chosen under "Another car" joins My Garage. The quotation is made either way.
      if (other != null && _saveCar && garage.length < kMaxGarageVehicles) {
        final garageState = context.read<GarageState>();
        try {
          await ApiClient().addVehicleToGarage(token, other.generationId, other.year, versionId: other.versionId);
          garageState.notifyGarageChanged();
        } catch (_) {}
        if (!mounted) return;
      }
      context.pushReplacement('/quotations/${Uri.encodeComponent(q['id'] as String)}?ready=1');      // patch-quote-one-screen: "Your quotation is ready" on its page
    } catch (e) {
      if (!mounted) return;
      final notFit = e is ApiException && e.code == 'quote_not_fit';
      setState(() { _error = _errorText(context, e); _busy = false; if (notFit) { _step = 2; _checkedFor = null; } });
      if (notFit) _enterParts();
    }
  }

  // ---- pieces

  Widget _radio(String label, bool on, VoidCallback onTap, {String? sub}) {
    final p = LeapPalette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: Premium.cardFor(p, radius: 12, ring: on ? Premium.gold : null),
          child: Row(children: [
            Icon(on ? Icons.radio_button_checked : Icons.radio_button_unchecked, color: on ? const Color(0xFFE39F0C) : p.muted, size: 22),
            const SizedBox(width: 10),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
              if (sub != null && sub.isNotEmpty) Text(sub, style: TextStyle(color: p.muted, fontSize: 12.5)),
            ])),
          ]),
        ),
      ),
    );
  }

  Widget _field(TextEditingController c, String label, {String? hint, TextInputType? type, bool ltr = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: TextField(
          controller: c,
          keyboardType: type,
          textDirection: ltr ? TextDirection.ltr : null,
          decoration: InputDecoration(labelText: label, helperText: hint),
          onChanged: (_) => setState(() {}),
        ),
      );

  Widget _progress(LeapPalette p) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            for (var i = 0; i < 4; i++) ...[
              if (i > 0) const SizedBox(width: 4),
              Expanded(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 250),
                  height: 5,
                  decoration: BoxDecoration(borderRadius: BorderRadius.circular(3), color: i <= _step ? Premium.gold : p.line),
                ),
              ),
            ],
          ]),
          const SizedBox(height: 6),
          Text(
            qtr(context, 'step_of').replaceAll('{n}', '${_step + 1}').replaceAll('{title}', qtr(context, 'step_$_step')),
            style: const TextStyle(color: Color(0xFFC98A00), fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: .3),
          ),
        ]),
      );

  /// The car the quotation is for, on every step after the first (Change goes back to it).
  Widget _carBanner() => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsetsDirectional.fromSTEB(14, 6, 6, 6),
        decoration: Premium.navyRaised(radius: 14),
        child: Row(children: [
          const Icon(Icons.directions_car, color: Color(0xFFF9D77A)),
          const SizedBox(width: 10),
          Expanded(child: Text(_carLabel, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
          TextButton(
            onPressed: () => setState(() { _step = 0; _error = null; }),
            style: TextButton.styleFrom(foregroundColor: const Color(0xFFF9D77A)),
            child: Text(qtr(context, 'change')),
          ),
        ]),
      );

  Widget _photo(String? url, LeapPalette p) => Container(
        width: 48,
        height: 48,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: p.chalk, borderRadius: BorderRadius.circular(10)),
        child: url == null
            ? Icon(Icons.settings_outlined, color: p.muted)
            : CachedNetworkImage(imageUrl: url, fit: BoxFit.cover, errorWidget: (context, u, e) => Icon(Icons.settings_outlined, color: p.muted)),
      );

  Widget _fitMark(bool? fits, LeapPalette p) {
    if (fits == null) return Text(qtr(context, 'checking'), style: TextStyle(color: p.muted, fontSize: 11.5));
    final ok = fits;
    return Container(
      margin: const EdgeInsets.only(top: 3),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: ok ? const [Color(0xFF34C785), Color(0xFF0F6B49)] : const [Color(0xFFEF5350), Color(0xFFC62828)]),
        borderRadius: BorderRadius.circular(9),
      ),
      child: Text('${ok ? '✓' : '✗'} ${qtr(context, ok ? 'fits' : 'not_fit')}', style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w900)),
    );
  }

  Widget _round(IconData icon, VoidCallback onTap, LeapPalette p) => InkResponse(
        onTap: onTap,
        radius: 20,
        child: Container(
          width: 30,
          height: 30,
          decoration: Premium.cardFor(p, radius: 15),
          child: Icon(icon, size: 16, color: p.ink),
        ),
      );

  Widget _stepper(_QItem i, LeapPalette p) => Row(mainAxisSize: MainAxisSize.min, children: [
        _round(Icons.remove, () => setState(() { if (i.quantity > 1) { i.quantity--; } else { _items.remove(i.productId); } }), p),
        SizedBox(width: 28, child: Text('${i.quantity}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800))),
        _round(Icons.add, () => setState(() => i.quantity++), p),
      ]);

  Widget _itemRow(_QItem i, LeapPalette p) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(children: [
          _photo(i.photo, p),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(i.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
              Text(formatPrice(context, i.price * i.quantity), style: const TextStyle(color: Color(0xFFC98A00), fontWeight: FontWeight.w900, fontSize: 12.5)),
              _fitMark(i.fits, p),
            ]),
          ),
          const SizedBox(width: 6),
          if (i.fits == false)
            TextButton(onPressed: () => setState(() { _items.remove(i.productId); _error = null; }), style: TextButton.styleFrom(foregroundColor: const Color(0xFFC62828)), child: Text(qtr(context, 'remove')))
          else
            _stepper(i, p),
        ]),
      );

  /// patch-quote-stock-order: "In stock · 6" (green), "Only 2 left" (gold), "Out of stock" (grey).
  Widget _stockChip(int n) {
    final (text, back, fore) = n <= 0
        ? (qtr(context, 'out_of_stock'), const Color(0xFFEEF0F3), const Color(0xFF7B8794))
        : n <= 2
            ? (qtr(context, 'only_left').replaceAll('{n}', '$n'), const Color(0xFFFDF1D3), const Color(0xFF8A5A12))
            : (qtr(context, 'in_stock_n').replaceAll('{n}', '$n'), const Color(0xFFE6F5EE), const Color(0xFF127A4B));
    return Container(
      margin: const EdgeInsets.only(top: 4),
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
      decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(6)),
      child: Text(text, style: TextStyle(color: fore, fontSize: 11, fontWeight: FontWeight.w800)),
    );
  }

  Widget _resultRow(Product r, LeapPalette p) {
    final inQuote = _items[r.id];
    final photo = r.images.isNotEmpty ? ApiClient.resolveMediaUrl(r.images.first) : null;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(10),
      decoration: Premium.cardFor(p, radius: 12),
      child: Row(children: [
        _photo(photo, p),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(r.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
            Text(formatPrice(context, r.price), style: const TextStyle(color: Color(0xFFC98A00), fontWeight: FontWeight.w900, fontSize: 12.5)),
            _fitMark(true, p),
            _stockChip(r.stockQuantity),      // patch-quote-stock-order: the stock, seen while choosing
          ]),
        ),
        const SizedBox(width: 6),
        if (inQuote != null)
          _stepper(inQuote, p)
        else
          Builder(builder: (buttonContext) => ElevatedButton(
            style: ElevatedButton.styleFrom(minimumSize: const Size(0, 36), padding: const EdgeInsets.symmetric(horizontal: 14)),      // patch-quote-stock-order: an out-of-stock part cannot be added
            onPressed: r.stockQuantity <= 0 ? null : () {
              setState(() { _items[r.id] = _QItem(productId: r.id, name: r.name, price: r.price, photo: photo, fits: true); _error = null; });
              _flyToBox(buttonContext);      // patch-quote-one-screen: the part flies into the quotation box
            },
            child: Text('+ ${qtr(context, 'add')}'),
          )),
      ]),
    );
  }

  // ---- the steps

  Widget _carStep(LeapPalette p) {
    final garage = _garage;
    final ar = _ar(context);
    final pick = _pick;
    return ListView(padding: const EdgeInsets.all(16), children: [
      // patch-quote-one-screen: "An official quotation from Leap..." is in the (i) by the title; the garage cars are chips
      _Card(title: qtr(context, 'car'), children: [
        if (garage == null) const LinearProgressIndicator(),
        if ((garage ?? const []).isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Wrap(spacing: 6, runSpacing: 6, children: [
              for (final v in garage!)
                ChoiceChip(
                  avatar: const Icon(Icons.directions_car, size: 16),
                  label: _Marquee([_garageName(v, ar), _garageVersion(v, ar)].where((x) => x != null && x.isNotEmpty).join(' · '), maxWidth: 190),      // patch-quote-round2: a long name slides
                  selected: pick == _key(v),
                  onSelected: (_) => setState(() => _car = _key(v)),
                ),
              ChoiceChip(
                avatar: const Icon(Icons.add, size: 16),
                label: Text(qtr(context, 'car_other')),
                selected: pick == _otherCar,
                onSelected: (_) { if (pick != _otherCar) setState(() { _car = _otherCar; _other = null; _otherKey++; }); },
              ),
            ]),
          ),
        if (pick == _otherCar) ...[
          _CarPicker(key: ValueKey(_otherKey), onChanged: (c) => setState(() => _other = c)),
          if (garage != null && garage.length < kMaxGarageVehicles)
            InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: () => setState(() => _saveCar = !_saveCar),
              child: Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(children: [
                  Checkbox(value: _saveCar, onChanged: (on) => setState(() => _saveCar = on ?? false)),
                  Expanded(child: Text(qtr(context, 'save_garage'), style: const TextStyle(fontWeight: FontWeight.w600))),
                ]),
              ),
            ),
        ],
        // patch-quote-fixes: no VIN on a quotation
      ]),
      if (widget.fromBasket && _items.isNotEmpty)
        Text(qtr(context, 'basket_note').replaceAll('{n}', '${_items.length}'), style: TextStyle(color: p.muted, fontSize: 12.5)),
    ]);
  }

  Widget _partyRow(String party, LeapPalette p) {
    final on = _party == party;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => setState(() => _party = party),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
          decoration: Premium.cardFor(p, radius: 12, ring: on ? Premium.gold : null),
          child: Row(children: [
            Container(
              width: 36,
              height: 36,
              decoration: on ? Premium.goldRaised(radius: 10) : BoxDecoration(color: p.chalk, borderRadius: BorderRadius.circular(10)),
              child: Icon(_partyIcons[party], size: 20, color: on ? const Color(0xFF0B3146) : p.ink),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(qtr(context, 'party_$party'), style: const TextStyle(fontWeight: FontWeight.w700)),
                Text(qtr(context, 'party_${party}_sub'), style: TextStyle(color: p.muted, fontSize: 11.5)),
              ]),
            ),
            Icon(on ? Icons.radio_button_checked : Icons.radio_button_unchecked, color: on ? const Color(0xFFE39F0C) : p.muted, size: 22),
          ]),
        ),
      ),
    );
  }

  // patch-quote-one-screen: who it is for on one screen: five small tiles in a row, then the fields (policy and report side by side)
  // patch-quote-round2: who it is for: six choices, two to a row in three rows; then small boxes, one to a row
  Widget _partyTile(String party, LeapPalette p, double width) {
    final on = _party == party;
    return SizedBox(
      width: width,
      child: InkWell(
        borderRadius: BorderRadius.circular(11),
        onTap: () => setState(() => _party = party),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 8),
          decoration: BoxDecoration(color: on ? const Color(0xFFFFF6DD) : p.card, borderRadius: BorderRadius.circular(11), border: Border.all(color: on ? Premium.gold : p.line, width: 1.5)),
          child: Row(children: [
            Icon(_partyIcons[party], size: 18, color: on ? const Color(0xFFB07D00) : p.ink),
            const SizedBox(width: 7),
            Expanded(child: Text(qtr(context, 'party_$party'), maxLines: 2, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, height: 1.15, color: p.ink))),
          ]),
        ),
      ),
    );
  }

  Widget _smallField(TextEditingController c, String label, {bool ltr = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: TextField(
          controller: c,
          textDirection: ltr ? TextDirection.ltr : null,
          style: const TextStyle(fontSize: 13.5),
          decoration: InputDecoration(hintText: label, isDense: true, contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10)),
          onChanged: (_) => setState(() {}),
        ),
      );

  Widget _forStep(LeapPalette p) => ListView(padding: const EdgeInsets.all(16), children: [
        _carBanner(),
        _Card(title: qtr(context, 'for'), children: [
          LayoutBuilder(builder: (context, box) => Wrap(spacing: 6, runSpacing: 6, children: [for (final party in _parties) _partyTile(party, p, (box.maxWidth - 6) / 2)])),
        ]),
        _Card(children: [
          _smallField(_name, qtr(context, 'name_$_party')),
          if (_party == 'insurance') _smallField(_policy, qtr(context, 'policy'), ltr: true),
          _smallField(_report, qtr(context, 'report'), ltr: true),
          _smallField(_plate, qtr(context, 'plate'), ltr: true),
        ]),
      ]);

  Widget _partsStep(LeapPalette p) {
    final ar = _ar(context);
    final results = _results;
    final cats = _categories ?? const <ProductCategory>[];
    return ListView(padding: const EdgeInsets.all(16), children: [
      _carBanner(),      // patch-quote-one-screen: the parts chosen are in the quotation box at the top
      TextField(
        controller: _search,
        onChanged: _onSearchChanged,
        textInputAction: TextInputAction.search,
        decoration: InputDecoration(hintText: qtr(context, 'search_parts'), prefixIcon: const Icon(Icons.search)),
      ),
      const SizedBox(height: 10),
      if (cats.isNotEmpty)
        SizedBox(
          height: 42,
          child: ListView(scrollDirection: Axis.horizontal, children: [
            for (final c in <ProductCategory?>[null, ...cats])
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 6),
                child: ChoiceChip(
                  label: Text(c == null ? qtr(context, 'all_sections') : c.displayName(ar)),
                  selected: _category == c?.id,
                  onSelected: (_) {
                    setState(() => _category = c?.id);
                    _runSearch();
                  },
                ),
              ),
          ]),
        ),
      const SizedBox(height: 10),
      if (results == null)
        const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
      else if (results.isEmpty)
        Padding(padding: const EdgeInsets.all(16), child: Text(qtr(context, _resultsFailed ? 'parts_failed' : 'no_fitting'), textAlign: TextAlign.center, style: TextStyle(color: p.muted)))
      else
        for (final r in results) _resultRow(r, p),
      // patch-quote-round2: no "Can't find a part? Ask the sellers"
    ]);
  }

  // patch-quote-one-screen: who pays and where, on one screen
  Widget _payStep(LeapPalette p) {
    final partyLabel = _name.text.trim().isEmpty ? qtr(context, 'party_$_party') : _name.text.trim();
    final estimate = _estimate;
    final addresses = (_addresses ?? const []).cast<Map<String, dynamic>>();
    final addressPick = _addressId ?? addresses.where((a) => a['isDefault'] == true).map((a) => a['id'] as String).fold<String?>(null, (found, id) => found ?? id) ?? (addresses.isNotEmpty ? addresses.first['id'] as String : null);
    Widget tab(String key, String label) => Expanded(
          child: GestureDetector(
            onTap: () => setState(() => _pay = key),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 4),
              decoration: BoxDecoration(color: _pay == key ? const Color(0xFFF9B317) : Colors.transparent, borderRadius: BorderRadius.circular(9)),
              child: Text(label, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5, color: _pay == key ? const Color(0xFF0B3146) : const Color(0xFF9FB4C3))),
            ),
          ),
        );
    // patch-quote-round2: navy boxes with gold
    Widget navy(String title, List<Widget> children) => Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: Premium.navyRaised(radius: 16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 15))),
            ...children,
          ]),
        );
    return ListView(padding: const EdgeInsets.all(16), children: [
      navy(qtr(context, 'who_pays'), [
        Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(color: const Color(0x14FFFFFF), borderRadius: BorderRadius.circular(12)),
          child: Row(children: [tab('party', partyLabel), tab('buyer', qtr(context, 'pays_me_short')), tab('split', qtr(context, 'pays_split_short'))]),
        ),
        if (_pay == 'split') ...[
          Row(children: [
            Flexible(child: Text(partyLabel, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: Color(0xFFC9D6E0)))),
            Expanded(flex: 3, child: Slider(value: _partyPercent.toDouble().clamp(5, 95), min: 5, max: 95, divisions: 18, activeColor: const Color(0xFFF9B317), inactiveColor: const Color(0x33FFFFFF), onChanged: (v) => setState(() => _percent.text = '${v.round()}'))),
            Text('$_partyPercent%', style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFFF9B317))),
          ]),
          Row(children: [
            Expanded(child: Text('$partyLabel ${formatPrice(context, estimate * _partyPercent / 100)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFF9FB4C3), fontSize: 12))),
            Text('${qtr(context, 'you')} ${formatPrice(context, estimate * (100 - _partyPercent) / 100)}', style: const TextStyle(color: Color(0xFF9FB4C3), fontSize: 12)),
          ]),
        ],
      ]),
      navy(qtr(context, 'delivery'), [
        if (_addresses == null) const LinearProgressIndicator(color: Color(0xFFF9B317)),
        if (_addresses != null && addresses.isEmpty) ...[
          Text(qtr(context, 'no_address'), style: const TextStyle(color: Color(0xFFC9D6E0))),
          TextButton(onPressed: () => context.push('/addresses/add'), style: TextButton.styleFrom(foregroundColor: const Color(0xFFF9B317)), child: Text(qtr(context, 'add_address'))),
        ],
        for (final a in addresses)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: InkWell(
              borderRadius: BorderRadius.circular(11),
              onTap: () => setState(() => _addressId = a['id'] as String),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(color: addressPick == a['id'] ? const Color(0x14F9B317) : Colors.transparent, borderRadius: BorderRadius.circular(11), border: Border.all(color: addressPick == a['id'] ? const Color(0xFFF9B317) : const Color(0x24FFFFFF), width: 1.5)),
                child: Row(children: [
                  Icon(addressPick == a['id'] ? Icons.radio_button_checked : Icons.radio_button_unchecked, size: 20, color: addressPick == a['id'] ? const Color(0xFFF9B317) : const Color(0xFF6F8AA0)),
                  const SizedBox(width: 8),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${a['label']} · ${a['recipientName']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: Colors.white)),
                    Text('${a['streetAddress']}, ${a['city']}, ${a['country']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFF9FB4C3), fontSize: 11.5)),
                  ])),
                ]),
              ),
            ),
          ),
      ]),
      Container(      // patch-quote-round2: the total in a gold strip
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: Premium.goldRaised(radius: 14),
        child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${qtr(context, 'parts_count').replaceAll('{n}', '$_count')} · $_carLabel', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFF5B4A1D), fontSize: 12)),
            Text(qtr(context, 'total_estimate'), style: const TextStyle(color: Color(0xFF0B3146), fontWeight: FontWeight.w700)),
          ])),
          Text(formatPrice(context, estimate), style: const TextStyle(color: Color(0xFF0B3146), fontWeight: FontWeight.w900, fontSize: 19)),
        ]),
      ),
      Padding(padding: const EdgeInsets.only(top: 8), child: Text(qtr(context, 'prices_note'), textAlign: TextAlign.center, style: TextStyle(color: p.muted, fontSize: 11.5))),
    ]);
  }

  // ---- patch-quote-one-screen: the quotation box
  final GlobalKey _boxKey = GlobalKey();
  int _bump = 0;
  StateSetter? _sheetSet;

  @override
  void setState(VoidCallback fn) {
    super.setState(fn);
    final refresh = _sheetSet;
    if (refresh != null) refresh(() {});      // the open sheet shows the same parts
  }

  Widget _quoteBox(LeapPalette p) => GestureDetector(
        key: _boxKey,
        onTap: _openBox,
        child: TweenAnimationBuilder<double>(
          key: ValueKey(_bump),
          tween: Tween(begin: _bump == 0 ? 1 : 1.25, end: 1),
          duration: const Duration(milliseconds: 300),
          builder: (context, scale, child) => Transform.scale(scale: scale, child: child),
          child: Stack(clipBehavior: Clip.none, children: [
            Container(width: 40, height: 40, decoration: Premium.navyRaised(radius: 12), child: const Icon(Icons.request_quote_outlined, color: Color(0xFFF9B317), size: 22)),
            if (_count > 0)
              PositionedDirectional(
                top: -6, end: -6,
                child: Container(
                  constraints: const BoxConstraints(minWidth: 20), height: 20, padding: const EdgeInsets.symmetric(horizontal: 5),
                  decoration: BoxDecoration(color: const Color(0xFFF9B317), borderRadius: BorderRadius.circular(10), border: Border.all(color: Colors.white, width: 2)),
                  alignment: Alignment.center,
                  child: Text('$_count', style: const TextStyle(color: Color(0xFF0B3146), fontSize: 11, fontWeight: FontWeight.w900, height: 1)),
                ),
              ),
          ]),
        ),
      );

  void _flyToBox(BuildContext from) {
    final start = from.findRenderObject() as RenderBox?;
    final end = _boxKey.currentContext?.findRenderObject() as RenderBox?;
    final overlay = Overlay.maybeOf(context);
    if (start == null || end == null || overlay == null || MediaQuery.of(context).disableAnimations) { setState(() => _bump++); return; }
    final a = start.localToGlobal(start.size.center(Offset.zero));
    final b = end.localToGlobal(end.size.center(Offset.zero));
    late OverlayEntry entry;
    entry = OverlayEntry(builder: (_) => TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: 1),
          duration: const Duration(milliseconds: 550),
          curve: Curves.easeInOutCubic,
          onEnd: () { entry.remove(); if (mounted) setState(() => _bump++); },
          builder: (_, t, __) {
            final pos = Offset.lerp(a, b, t)!;
            final size = 30 - 16 * t;
            return Positioned(left: pos.dx - size / 2, top: pos.dy - size / 2, child: IgnorePointer(child: Opacity(opacity: 1 - 0.4 * t, child: Container(width: size, height: size, decoration: BoxDecoration(color: const Color(0xFFF9B317), borderRadius: BorderRadius.circular(8))))));
          },
        ));
    overlay.insert(entry);
  }

  Future<void> _openBox() async {
    final p = LeapPalette.of(context);
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) => StatefulBuilder(builder: (sheetContext, set) {
        _sheetSet = set;
        final list = _items.values.toList();
        return SafeArea(child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(sheetContext).size.height * 0.7),
          child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), children: [
            Text('${qtr(context, 'quote_box')} · $_count', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: p.ink)),
            const SizedBox(height: 10),
            if (list.isEmpty) Text(qtr(context, 'box_empty'), style: TextStyle(color: p.muted)),
            for (final i in list) _itemRow(i, p),
            if (list.isNotEmpty) Row(children: [Expanded(child: Text(qtr(context, 'total_estimate'), style: const TextStyle(fontWeight: FontWeight.w800))), Text(formatPrice(context, _estimate), style: const TextStyle(fontWeight: FontWeight.w900))]),
          ]),
        ));
      }),
    );
    _sheetSet = null;
  }

  Widget _bottom(LeapPalette p) {
    final last = _step == 3;
    final count = _count;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFC0362C), fontWeight: FontWeight.w700))),
          Row(children: [      // patch-quote-one-screen: Back beside Next; Next counts the parts on the parts step
            if (_step > 0) ...[OutlinedButton(onPressed: _busy ? null : _back, child: Text(qtr(context, 'back'))), const SizedBox(width: 8)],
            Expanded(child: ElevatedButton(
              onPressed: _busy ? null : (last ? _submit : _next),
              child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : Text(last ? qtr(context, 'create') : _step == 2 && count > 0 ? qtr(context, 'next_parts').replaceAll('{n}', '$count') : qtr(context, 'next')),
            )),
          ]),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = LeapPalette.of(context);
    final auth = context.watch<AuthState>();
    context.watch<LanguageState>();
    if (!auth.isLoggedIn) return _signIn(context, qtr(context, 'get_quotation'));
    if (!_started) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !_started) setState(_start); });      // patch-quote-app-tidy: just signed in
    final body = switch (_step) { 0 => _carStep(p), 1 => _forStep(p), 2 => _partsStep(p), _ => _payStep(p) };
    return PopScope(
      canPop: _step == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        appBar: AppBar(
          title: Row(mainAxisSize: MainAxisSize.min, children: [Flexible(child: Text(qtr(context, 'get_quotation'))), const SizedBox(width: 6), InfoDot(qtr(context, 'lead'), color: p.muted)]),      // patch-quote-one-screen
          actions: [if (_step >= 2 || _items.isNotEmpty) Padding(padding: const EdgeInsetsDirectional.only(end: 12), child: _quoteBox(p))],
        ),
        // patch-quote-one-screen: a new step opens at its top (its own scroll position, not the last step's)
        body: Column(children: [_progress(p), Expanded(child: KeyedSubtree(key: ValueKey('quote-step-$_step'), child: body))]),
        bottomNavigationBar: _bottom(p),
      ),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------------- Another car: from the catalogue

/// A car of the catalogue: the year of a generation, and its version when that year has versions.
class _PickedCar {
  final String generationId;
  final int year;
  final String? versionId;
  final String label; // "GAC GS8 2024 · 320T Luxury", in the app's language
  const _PickedCar(this.generationId, this.year, this.versionId, {this.label = ''});
}

/// "Another car", chosen from the catalogue and never typed, like adding a car to My garage: Brand, then Model, then Year (each one appears once the one
/// before it is chosen), then the Version when that year has versions (parts differ between versions). onChanged gets the car once it is complete, and null
/// while it is not, so a quotation can only be for a car that really exists.
class _CarPicker extends StatefulWidget {
  final ValueChanged<_PickedCar?> onChanged;
  const _CarPicker({super.key, required this.onChanged});
  @override
  State<_CarPicker> createState() => _CarPickerState();
}

class _CarPickerState extends State<_CarPicker> {
  List<dynamic>? _brands, _models, _generations, _versions;
  Map<String, dynamic>? _brand, _model, _version;
  int? _year;
  String? _generationId;
  bool _failed = false;
  int _ticket = 0; // which choice an answer belongs to: a late answer for an older choice is dropped

  @override
  void initState() {
    super.initState();
    _loadBrands();
  }

  Future<void> _loadBrands() async {
    setState(() => _failed = false);
    try {
      final list = await ApiClient().fetchVehicleBrands();
      if (mounted) setState(() => _brands = list);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<List<dynamic>> _get(Future<List<dynamic>> Function() call) async {
    try {
      return await call();
    } catch (_) {
      return const [];
    }
  }

  static String _name(Map<String, dynamic>? m, bool ar) {
    if (m == null) return '';
    final nameAr = m['nameAr'] as String?;
    return ar && nameAr != null && nameAr.isNotEmpty ? nameAr : (m['name'] as String? ?? '');
  }

  static String _engine(Map<String, dynamic> v, bool ar) {
    final engineAr = v['engineAr'] as String?;
    final engine = ar && engineAr != null && engineAr.isNotEmpty ? engineAr : (v['engine'] as String? ?? '');
    final seats = v['seats'];
    return seats is int ? (engine.isEmpty ? seatsText(ar, seats) : '$engine · ${seatsText(ar, seats)}') : engine;
  }

  // One entry per year, newest first; a year two generations cover is offered once, for the first one that covers it (as on the website).
  List<MapEntry<int, String>> get _years {
    final seen = <int, String>{};
    for (final raw in _generations ?? const []) {
      final g = raw as Map<String, dynamic>;
      final start = (g['yearStart'] as num).toInt();
      final end = (g['yearEnd'] as num?)?.toInt() ?? DateTime.now().year;
      for (var y = end; y >= start; y--) {
        seen.putIfAbsent(y, () => g['id'] as String);
      }
    }
    return seen.entries.toList()..sort((a, b) => b.key.compareTo(a.key));
  }

  Future<void> _chooseBrand(Map<String, dynamic> b) async {
    if (_brand?['id'] == b['id']) return;
    final t = ++_ticket;
    setState(() { _brand = b; _model = null; _models = null; _generations = null; _year = null; _generationId = null; _versions = null; _version = null; });
    widget.onChanged(null);
    final list = await _get(() => ApiClient().fetchModelsForBrand(b['id'] as String));
    if (mounted && t == _ticket) setState(() => _models = list);
  }

  Future<void> _chooseModel(Map<String, dynamic> m) async {
    if (_model?['id'] == m['id']) return;
    final t = ++_ticket;
    setState(() { _model = m; _generations = null; _year = null; _generationId = null; _versions = null; _version = null; });
    widget.onChanged(null);
    final list = await _get(() => ApiClient().fetchGenerationsForModel(m['id'] as String));
    if (mounted && t == _ticket) setState(() => _generations = list);
  }

  Future<void> _chooseYear(MapEntry<int, String> y) async {
    if (_year == y.key) return;
    final t = ++_ticket;
    setState(() { _year = y.key; _generationId = y.value; _versions = null; _version = null; });
    widget.onChanged(null);
    final list = await _get(() => ApiClient().fetchVersionsForGeneration(y.value));
    if (!mounted || t != _ticket) return;
    setState(() => _versions = list);
    if (list.isEmpty) widget.onChanged(_PickedCar(y.value, y.key, null, label: _label(null)));      // a year without versions is complete at the year
  }

  String _label(Map<String, dynamic>? version) {
    final ar = context.read<LanguageState>().isArabic;
    final car = [_name(_brand, ar), _name(_model, ar), '${_year ?? ''}'].where((s) => s.isNotEmpty).join(' ');
    return version == null ? car : '$car · ${_name(version, ar)}';
  }

  void _chooseVersion(Map<String, dynamic> v) {
    setState(() => _version = v);
    widget.onChanged(_PickedCar(_generationId!, _year!, v['id'] as String, label: _label(v)));
  }

  /// A list to tap one from, in a sheet (Null when it is closed without choosing).
  Future<T?> _sheet<T>(String title, List<T> options, String Function(T) label, {String Function(T)? sub}) {
    return showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(sheetContext).size.height * 0.7),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(padding: const EdgeInsets.all(16), child: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            if (options.isEmpty) Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Text(qtr(sheetContext, 'none_here'))),
            Flexible(
              child: ListView(shrinkWrap: true, children: [
                for (final o in options)
                  ListTile(title: Text(label(o)), subtitle: sub == null ? null : Text(sub(o)), onTap: () => Navigator.of(sheetContext).pop(o)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  /// patch-quote-one-screen: the boxes two to a line (brand, model / year, version).
  Widget _twoByTwo(List<Widget> fields) => LayoutBuilder(
        builder: (context, box) => Wrap(spacing: 8, children: [for (final f in fields) SizedBox(width: (box.maxWidth - 8) / 2, child: f)]),
      );

  Widget _field(String label, String? value, VoidCallback onTap, {bool loading = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: InkWell(
          borderRadius: BorderRadius.circular(11),
          onTap: loading ? null : onTap,
          child: InputDecorator(
            isEmpty: value == null,
            decoration: InputDecoration(
              labelText: label,
              suffixIcon: loading
                  ? const Padding(padding: EdgeInsets.all(14), child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)))
                  : const Icon(Icons.expand_more_rounded),
            ),
            child: Text(value ?? '', maxLines: 1, overflow: TextOverflow.ellipsis),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final ar = context.watch<LanguageState>().isArabic;
    if (_failed) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(children: [
          Expanded(child: Text(qtr(context, 'cars_failed'))),
          TextButton(onPressed: _loadBrands, child: Text(qtr(context, 'retry'))),
        ]),
      );
    }
    final brands = (_brands ?? const []).cast<Map<String, dynamic>>();
    final models = (_models ?? const []).cast<Map<String, dynamic>>();
    final versions = (_versions ?? const []).cast<Map<String, dynamic>>();
    return _twoByTwo([      // patch-quote-one-screen: two to a line
      _field(qtr(context, 'brand'), _brand == null ? null : _name(_brand, ar), () async {
        final b = await _sheet<Map<String, dynamic>>(qtr(context, 'choose_brand'), brands, (x) => _name(x, ar));
        if (b != null) _chooseBrand(b);
      }, loading: _brands == null),
      if (_brand != null)
        _field(qtr(context, 'model'), _model == null ? null : _name(_model, ar), () async {
          final m = await _sheet<Map<String, dynamic>>(qtr(context, 'choose_model'), models, (x) => _name(x, ar));
          if (m != null) _chooseModel(m);
        }, loading: _models == null),
      if (_model != null)
        _field(qtr(context, 'year'), _year?.toString(), () async {
          final y = await _sheet<MapEntry<int, String>>(qtr(context, 'choose_year'), _years, (x) => '${x.key}');
          if (y != null) _chooseYear(y);
        }, loading: _generations == null),
      if (_year != null && (_versions == null || versions.isNotEmpty))
        _field(qtr(context, 'version'), _version == null ? null : _name(_version, ar), () async {
          final v = await _sheet<Map<String, dynamic>>(qtr(context, 'choose_version'), versions, (x) => _name(x, ar), sub: (x) => _engine(x, ar));
          if (v != null) _chooseVersion(v);
        }, loading: _versions == null),
      if (_version == null && versions.isNotEmpty)
        Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(qtr(context, 'version_needed'), style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5))),
    ]);
  }
}

// ---------------------------------------------------------------------------------------------------------------- My quotations

class MyQuotationsScreen extends StatefulWidget {
  const MyQuotationsScreen({super.key});
  @override
  State<MyQuotationsScreen> createState() => _MyQuotationsScreenState();
}

class _MyQuotationsScreenState extends State<MyQuotationsScreen> {
  List<dynamic>? _list;
  String? _error;
  bool _asked = false;      // patch-quote-app-tidy

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    _asked = true;
    try {
      final l = await QuotationsApi().mine(token, _lang(context));
      if (mounted) setState(() { _list = l; _error = null; });
    } catch (e) {
      if (mounted) setState(() => _error = _errorText(context, e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = LeapPalette.of(context);
    if (!context.watch<AuthState>().isLoggedIn) return _signIn(context, qtr(context, 'my_quotations'));
    if (_list == null && _error == null && !_asked) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !_asked) _load(); });      // patch-quote-app-tidy: just signed in
    final list = _list;
    return Scaffold(
      appBar: AppBar(title: Text(qtr(context, 'my_quotations'))),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => context.push('/quotations/new'), backgroundColor: p.signal, foregroundColor: p.onSignal, icon: const Icon(Icons.add), label: Text(qtr(context, 'new_quotation'), style: const TextStyle(fontWeight: FontWeight.w800))),      // patch-quote-app-tidy: gold, as the app's buttons
      body: _error != null
          ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text(_error!), TextButton(onPressed: _load, child: Text(qtr(context, 'retry')))]))
          : list == null
              ? const Center(child: CircularProgressIndicator())
              : RefreshIndicator(
                  onRefresh: _load,
                  child: list.isEmpty
                      ? ListView(children: [Padding(padding: const EdgeInsets.all(24), child: Text(qtr(context, 'none_yet'), textAlign: TextAlign.center, style: TextStyle(color: p.muted)))])
                      : ListView.builder(
                          padding: const EdgeInsets.all(16),
                          itemCount: list.length,
                          itemBuilder: (context, i) {
                            final q = list[i] as Map<String, dynamic>;
                            final state = q['state'] as String;
                            final party = q['party'] as Map<String, dynamic>;
                            return Card(
                              margin: const EdgeInsets.only(bottom: 10),
                              child: ListTile(
                                onTap: () => context.push('/quotations/${Uri.encodeComponent(q['id'] as String)}'),
                                title: Row(children: [
                                  Text(q['id'] as String, style: const TextStyle(fontWeight: FontWeight.w800), textDirection: TextDirection.ltr),
                                  const SizedBox(width: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                    decoration: BoxDecoration(color: _stateBack(state), borderRadius: BorderRadius.circular(99)),
                                    child: Text(qtr(context, 'badge_$state'), style: TextStyle(color: _stateColor(state), fontSize: 11.5, fontWeight: FontWeight.w700)),
                                  ),
                                ]),
                                subtitle: Text('${party['name']} · ${qtr(context, 'party_${party['type']}')} · ${_vehicleLine(q['vehicle'] as Map<String, dynamic>, ar: _ar(context))} · ${qtr(context, 'parts_count').replaceAll('{n}', '${q['itemCount']}')}\n${qtr(context, 'valid_until')} ${_date(context, q['expiresAt'] as String)}'),
                                isThreeLine: true,
                                trailing: Text(_money(context, q['totalUsd'] as num, q['currency'] as Map<String, dynamic>), style: TextStyle(fontWeight: FontWeight.w800, color: p.ink)),
                              ),
                            );
                          },
                        ),
                ),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------------- One quotation

class QuotationDetailScreen extends StatefulWidget {
  final String quotationId;
  const QuotationDetailScreen({super.key, required this.quotationId});
  @override
  State<QuotationDetailScreen> createState() => _QuotationDetailScreenState();
}

class _QuotationDetailScreenState extends State<QuotationDetailScreen> {
  Map<String, dynamic>? _q;
  String? _error;
  bool _busy = false;
  bool _asked = false;      // patch-quote-app-tidy

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    _asked = true;
    try {
      final q = await QuotationsApi().one(token, widget.quotationId, _lang(context));
      if (mounted) setState(() { _q = q; _error = null; });
    } catch (e) {
      if (mounted) setState(() => _error = _errorText(context, e));
    }
  }

  Future<void> _open(String url) async {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  /// "Order these parts": the quotation's parts go to the basket with its quantities, and only they are ticked for the order (the rest of the basket stays,
  /// unticked). The basket and checkout then work as for any order, at today's prices.
  Future<void> _orderParts(String quotationId, List<dynamic> items) async {
    final cart = context.read<CartState>();
    setState(() => _busy = true);
    try {
      final ids = <String>[];
      for (final raw in items) {
        final it = raw as Map<String, dynamic>;
        final id = it['productId'] as String;
        final qty = (it['quantity'] as num).toInt();
        ids.add(id);
        await cart.setQuantity(id, qty, quotationId: quotationId);      // marked as this quotation's part: the basket groups it under the quotation
      }
      cart.setAllSelected(false);
      for (final id in ids) {
        if (!cart.isSelected(id)) cart.toggleSelected(id);
      }
      if (!mounted) return;
      setState(() => _busy = false);
      context.go('/cart');   // the Basket TAB (pushing it would open a second copy of the tab screens over this one)
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_errorText(context, e))));
    }
  }

  // patch-quote-my-share: the buyer's own share, confirmed here in the app (as on the website). Other shares: waiting, with the link to send.
  /// patch-quote-round2: a navy square with a gold icon (its name for screen readers and on a long press).
  Widget _iconAction(IconData icon, String label, VoidCallback onTap) => Tooltip(
        message: label,
        child: Semantics(
          button: true,
          label: label,
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: Container(width: 54, height: 54, decoration: Premium.navyRaised(radius: 16), child: Icon(icon, color: const Color(0xFFF9B317), size: 24)),
          ),
        ),
      );

  List<Widget> _myShare(BuildContext context, LeapPalette p, Map<String, dynamic> q, List<Map<String, dynamic>> shares, Map<String, dynamic> party, Map<String, dynamic> currency) {
    final mine = shares.where((s) => s['payer'] == 'buyer' && s['confirmed'] != true).toList();
    final othersOpen = shares.where((s) => s['payer'] != 'buyer' && s['confirmed'] != true).isNotEmpty;
    final partyName = '${party['name']}';
    return [
      if (mine.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            ElevatedButton.icon(      // patch-quote-stock-order: no (i) beside it (the person); it sits inside Who pays
              key: const Key('quote-pay-my-share'),
              icon: const Icon(Icons.verified_outlined, size: 18),
              label: Text(qtr(context, 'pay_my_share').replaceAll('{amount}', _money(context, mine.first['amountUsd'] as num, currency))),
              onPressed: _busy ? null : () => _confirmMyShare(q, mine.first, currency),
            ),
          ]),
        )
      else if (othersOpen)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFFFF4D6), borderRadius: BorderRadius.circular(12)),
            child: Text(qtr(context, 'waiting_party').replaceAll('{party}', partyName), style: const TextStyle(color: Color(0xFF6B4A00), fontWeight: FontWeight.w600)),
          ),
        ),
    ];
  }

  Future<void> _confirmMyShare(Map<String, dynamic> q, Map<String, dynamic> share, Map<String, dynamic> currency) async {
    final done = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _MyShareSheet(quote: q, share: share, currency: currency),
    );
    if (done == null || !mounted) return;
    final orderId = done['orderPlaced'] == true ? (await _reloadAndOrderId()) : null;
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(orderId != null ? qtr(context, 'share_ordered').replaceAll('{order}', orderId) : qtr(context, 'share_done'))));
    if (orderId == null) await _load();
  }

  Future<String?> _reloadAndOrderId() async {
    await _load();
    return _q?['orderId'] as String?;
  }

  Future<void> _renew() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    setState(() => _busy = true);
    try {
      final next = await QuotationsApi().renew(token, widget.quotationId, _lang(context), context.read<CurrencyState>().currencyCode);
      if (mounted) context.pushReplacement('/quotations/${Uri.encodeComponent(next['id'] as String)}');
    } catch (e) {
      if (mounted) setState(() { _error = _errorText(context, e); _busy = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = LeapPalette.of(context);
    if (!context.watch<AuthState>().isLoggedIn) return _signIn(context, qtr(context, 'my_quotations'));
    if (_q == null && _error == null && !_asked) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !_asked) _load(); });      // patch-quote-app-tidy: just signed in
    final q = _q;
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.quotationId, textDirection: TextDirection.ltr),
        actions: [IconButton(tooltip: qtr(context, 'home'), icon: const Icon(Icons.home_outlined), onPressed: () => context.go('/'))],      // patch-quote-one-screen: back Home
      ),
      body: _error != null && q == null
          ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text(_error!), TextButton(onPressed: _load, child: Text(qtr(context, 'retry')))]))
          : q == null
              ? const Center(child: CircularProgressIndicator())
              : RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(16), children: _body(context, p, q))),
    );
  }

  // patch-quote-stock-order: the quotation page, restyled (mockup chosen by the person): a navy box with the state, the total and the car;
  // Who pays with each share (a bar, its state) and the buyer's own button inside it; Send it with three small buttons; the parts with a
  // photo box, the name on 2 lines and the price at the end; then subtotal and total.
  List<Widget> _body(BuildContext context, LeapPalette p, Map<String, dynamic> q) {
    final state = q['state'] as String;
    final currency = q['currency'] as Map<String, dynamic>;
    final party = q['party'] as Map<String, dynamic>;
    final link = (q['link'] as String?) ?? '';
    final items = (q['items'] as List).cast<Map<String, dynamic>>();
    final shares = (q['shares'] as List).cast<Map<String, dynamic>>();
    final open = state == 'open' || state == 'ordered';
    final stateText = switch (state) {
      'open' => '${qtr(context, 'state_open_title')} · ${qtr(context, 'valid_until')} ${_date(context, q['expiresAt'] as String)}',
      'expired' => qtr(context, 'state_expired').replaceAll('{date}', _date(context, q['expiresAt'] as String)),
      'ordered' => qtr(context, 'state_ordered').replaceAll('{order}', '${q['orderId'] ?? ''}'),
      _ => qtr(context, 'state_cancelled'),
    };
    const pale = Color(0xFFC9D6E0);
    final mark = open ? '✓' : '!';
    Widget heroCell(String label, String value, {bool end = false}) => Column(
          crossAxisAlignment: end ? CrossAxisAlignment.end : CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(color: pale, fontSize: 12)),
            Text(value, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13.5)),
          ],
        );
    final ready = GoRouterState.of(context).uri.queryParameters['ready'] == '1';      // patch-quote-one-screen: just made
    return [
      if (ready && state == 'open')
        Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: const Color(0xFFE6F5EE), borderRadius: BorderRadius.circular(14)),
          child: Row(children: [
            Container(width: 30, height: 30, decoration: const BoxDecoration(color: Color(0xFF1E9D6B), shape: BoxShape.circle), child: const Icon(Icons.check, color: Colors.white, size: 18)),
            const SizedBox(width: 10),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(qtr(context, 'ready_title'), style: const TextStyle(color: Color(0xFF0F6B49), fontWeight: FontWeight.w800)),
              Text(qtr(context, 'ready_sub'), style: const TextStyle(color: Color(0xFF0F6B49), fontSize: 12)),
            ])),
          ]),
        ),
      Container(
        padding: const EdgeInsets.all(16),
        margin: const EdgeInsets.only(bottom: 12),
        decoration: Premium.navyRaised(radius: 18),
        foregroundDecoration: Premium.gloss(radius: 18),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
            decoration: BoxDecoration(color: open ? const Color(0x401E9D6B) : const Color(0x40C0362C), borderRadius: BorderRadius.circular(99)),
            child: Text('$mark $stateText', style: TextStyle(color: open ? const Color(0xFF8FE0BE) : const Color(0xFFFFB4AC), fontWeight: FontWeight.w800, fontSize: 12)),
          ),
          const SizedBox(height: 10),
          Text(_money(context, q['totalUsd'] as num, currency), style: const TextStyle(color: Color(0xFFF9B317), fontWeight: FontWeight.w900, fontSize: 28)),
          Text('${qtr(context, 'parts_count').replaceAll('{n}', '${items.length}')} · ${_vehicleLine(q['vehicle'] as Map<String, dynamic>, ar: _ar(context))}', style: const TextStyle(color: Color(0xFF9FB4C3), fontSize: 12.5)),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: heroCell(qtr(context, 'for_label'), '${party['name']} · ${qtr(context, 'party_${party['type']}')}')),
            const SizedBox(width: 12),
            heroCell(qtr(context, 'issued'), _date(context, q['createdAt'] as String), end: true),
          ]),
          if (party['policyNumber'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${qtr(context, 'policy').replaceAll(RegExp(r' \(.*\)'), '')}: ${party['policyNumber']}', style: const TextStyle(color: pale, fontSize: 12))),
          if (state == 'ordered' && q['orderId'] != null)
            Align(alignment: AlignmentDirectional.centerEnd, child: TextButton(onPressed: () => context.push('/orders/${q['orderId']}'), style: TextButton.styleFrom(foregroundColor: const Color(0xFFF9D77A)), child: Text(qtr(context, 'view_order')))),
        ]),
      ),
      // patch-quote-round2: Who pays as a premium navy card: a gold ring with each share's part, its state and its amount; your button inside
      Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0x40F9B317)),
          gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0B3146), Color(0xFF07202F)]),
          boxShadow: const [BoxShadow(color: Color(0x5507202F), blurRadius: 22, offset: Offset(0, 12))],
        ),
        foregroundDecoration: BoxDecoration(borderRadius: BorderRadius.circular(18), gradient: const RadialGradient(center: Alignment.topRight, radius: 1.1, colors: [Color(0x2EF9B317), Color(0x00F9B317)])),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Text(qtr(context, 'who_pays'), style: const TextStyle(color: Color(0xFFF9C846), fontWeight: FontWeight.w800, fontSize: 15)),
            const SizedBox(width: 6),
            InfoDot(qtr(context, 'not_invoice'), color: const Color(0xFF9FB4C3)),
          ]),
          const SizedBox(height: 6),
          for (final s in shares)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 7),
              child: Row(children: [
                SizedBox(width: 44, height: 44, child: Stack(alignment: Alignment.center, children: [
                  CircularProgressIndicator(value: ((s['percent'] as num).toDouble() / 100).clamp(0.0, 1.0), strokeWidth: 4, color: s['confirmed'] == true ? const Color(0xFF8FE0BE) : const Color(0xFFF9B317), backgroundColor: const Color(0x1FFFFFFF)),
                  Text('${s['percent']}%', style: TextStyle(color: s['confirmed'] == true ? const Color(0xFF8FE0BE) : const Color(0xFFF9B317), fontWeight: FontWeight.w800, fontSize: 10.5)),
                ])),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${s['payer'] == 'party' ? party['name'] : qtr(context, 'you')}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                  Text(s['confirmed'] == true ? qtr(context, 'confirmed') : qtr(context, 'waiting'), style: TextStyle(color: s['confirmed'] == true ? const Color(0xFF8FE0BE) : const Color(0xFF9FB4C3), fontSize: 12)),
                ])),
                Text(_money(context, s['amountUsd'] as num, currency), style: const TextStyle(color: Color(0xFFF9B317), fontWeight: FontWeight.w800)),
              ]),
            ),
          if (state == 'open' && q['orderId'] == null && shares.any((s) => s['payer'] != 'buyer')) ...[
            const SizedBox(height: 6),
            ..._myShare(context, p, q, shares, party, currency),
          ],
        ]),
      ),
      if (state == 'open' && q['orderId'] == null && shares.every((s) => s['payer'] == 'buyer'))
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            ElevatedButton.icon(icon: const Icon(Icons.shopping_cart_outlined, size: 18), label: Text(qtr(context, 'order_parts')), onPressed: _busy ? null : () => _orderParts(q['id'] as String, q['items'] as List<dynamic>)),
            Padding(padding: const EdgeInsets.only(top: 4), child: Text(qtr(context, 'order_parts_sub'), textAlign: TextAlign.center, style: TextStyle(color: p.muted, fontSize: 12))),
          ]),
        ),
      if (state == 'expired')
        Padding(padding: const EdgeInsets.only(bottom: 12), child: ElevatedButton(onPressed: _busy ? null : _renew, child: Text(qtr(context, 'renew')))),
      if (state == 'open')
        _Card(title: qtr(context, 'send_title'), info: qtr(context, 'send_lead'), children: [      // patch-quote-round2: no link shown: three icon buttons
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            _iconAction(Icons.copy_rounded, qtr(context, 'copy'), () async {
              await Clipboard.setData(ClipboardData(text: link));
              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(qtr(context, 'copied'))));
            }),
            const SizedBox(width: 14),
            _iconAction(Icons.share_rounded, qtr(context, 'share'), () => Share.share('${q['id']} — $link')),
            const SizedBox(width: 14),
            _iconAction(Icons.picture_as_pdf_outlined, qtr(context, 'pdf'), () {
              // the website's PDF in the app's language (Arabic: its /ar/ address), the same on every device
              final pdf = Uri.parse('$link/print');
              _open(_ar(context) && !pdf.path.startsWith('/ar/') ? pdf.replace(path: '/ar${pdf.path}').toString() : pdf.toString());
            }),
          ]),
        ]),
      _Card(title: qtr(context, 'parts_title').replaceAll('{n}', '${items.length}'), children: [
        for (final i in items)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(width: 44, height: 44, decoration: BoxDecoration(color: p.chalk, borderRadius: BorderRadius.circular(10)), child: Icon(Icons.settings_outlined, size: 20, color: p.muted)),
              const SizedBox(width: 10),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${i['name']}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                Text('× ${i['quantity']} · ${qtr(context, 'seller')}: ${i['seller'] ?? '—'}', style: TextStyle(color: p.muted, fontSize: 11.5)),
              ])),
              const SizedBox(width: 8),
              Text(_money(context, i['totalUsd'] as num, currency), style: const TextStyle(fontWeight: FontWeight.w800)),
            ]),
          ),
        const Divider(height: 14),
        Row(children: [Expanded(child: Text(qtr(context, 'subtotal'), style: TextStyle(color: p.muted))), Text(_money(context, q['subtotalUsd'] as num, currency))]),
        if ((q['shippingUsd'] as num) > 0) Row(children: [Expanded(child: Text(qtr(context, 'shipping'), style: TextStyle(color: p.muted))), Text(_money(context, q['shippingUsd'] as num, currency))]),
        const SizedBox(height: 6),
        Row(children: [
          Expanded(child: Text(qtr(context, 'total').replaceAll('{code}', '${currency['code']}'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
          Text(_money(context, q['totalUsd'] as num, currency), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: p.ink)),
        ]),
      ]),
      const SizedBox(height: 24),
    ];
  }

}

// patch-quote-my-share: the buyer confirms his own share: name, email, phone and a payment method for the delivery country (no money online).
class _MyShareSheet extends StatefulWidget {
  final Map<String, dynamic> quote;
  final Map<String, dynamic> share;
  final Map<String, dynamic> currency;
  const _MyShareSheet({required this.quote, required this.share, required this.currency});
  @override
  State<_MyShareSheet> createState() => _MyShareSheetState();
}

class _MyShareSheetState extends State<_MyShareSheet> {
  late final TextEditingController _name;
  late final TextEditingController _email;
  final _phone = TextEditingController();
  List<dynamic>? _methods;
  String? _method;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final user = context.read<AuthState>().user ?? const {};
    _name = TextEditingController(text: (user['name'] as String?) ?? '');
    _email = TextEditingController(text: (user['email'] as String?) ?? '');
    final delivery = (widget.quote['delivery'] as Map?) ?? const {};
    final country = (delivery['country'] as String?) ?? '';
    if (country.isEmpty) { _methods = []; return; }
    ApiClient().fetchPaymentMethodsForCountry(country).then((m) {
      if (!mounted) return;
      setState(() { _methods = m; if (m.isNotEmpty) _method = (m.first as Map)['id'] as String?; });
    }).catchError((_) { if (mounted) setState(() => _methods = []); });
  }

  @override
  void dispose() { _name.dispose(); _email.dispose(); _phone.dispose(); super.dispose(); }

  Future<void> _send() async {
    setState(() { _busy = true; _error = null; });
    try {
      final res = await QuotationsApi().confirmShare('${widget.quote['code']}', (widget.share['id'] as num).toInt(), {
        'name': _name.text.trim(), 'email': _email.text.trim(), if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim(), 'paymentMethod': _method ?? '',
      }, _lang(context));
      if (mounted) Navigator.of(context).pop(res);
    } catch (e) {
      if (mounted) setState(() { _busy = false; _error = _errorText(context, e); });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = LeapPalette.of(context);
    final ar = _ar(context);
    final amount = _money(context, widget.share['amountUsd'] as num, widget.currency);
    final methods = _methods;
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 16, 18, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(qtr(context, 'my_share_title').replaceAll('{percent}', '${widget.share['percent']}').replaceAll('{amount}', amount), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: p.ink)),
          const SizedBox(height: 12),
          TextField(controller: _name, decoration: InputDecoration(labelText: qtr(context, 'your_name')), textInputAction: TextInputAction.next),
          const SizedBox(height: 10),
          TextField(controller: _email, decoration: InputDecoration(labelText: qtr(context, 'your_email')), keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, textInputAction: TextInputAction.next),
          const SizedBox(height: 10),
          TextField(controller: _phone, decoration: InputDecoration(labelText: qtr(context, 'your_phone')), keyboardType: TextInputType.phone, textDirection: TextDirection.ltr),
          const SizedBox(height: 14),
          Text(qtr(context, 'pay_method'), style: TextStyle(fontWeight: FontWeight.w700, color: p.ink)),
          const SizedBox(height: 6),
          if (methods == null)
            const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator()))
          else if (methods.isEmpty)
            Text(qtr(context, 'no_methods'), style: TextStyle(color: p.muted))
          else
            for (final raw in methods)
              Builder(builder: (_) {
                final m = raw as Map;
                final id = m['id'] as String;
                return RadioListTile<String>(
                  key: Key('share-method-$id'),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  value: id,
                  groupValue: _method,
                  onChanged: _busy ? null : (v) => setState(() => _method = v),
                  title: Text(ar ? ((m['nameAr'] as String?) ?? (m['nameEn'] as String? ?? id)) : ((m['nameEn'] as String?) ?? id)),
                );
              }),
          const SizedBox(height: 6),
          Text(qtr(context, 'no_online_money'), style: TextStyle(color: p.muted, fontSize: 12)),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Color(0xFFC0362C), fontWeight: FontWeight.w600))),
          const SizedBox(height: 14),
          ElevatedButton(
            key: const Key('share-confirm'),
            onPressed: _busy || methods == null || methods.isEmpty ? null : _send,
            child: _busy ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(qtr(context, 'confirm_share_btn')),
          ),
        ]),
      ),
    );
  }
}

/// patch-quote-round2: a name that does not fit slides slowly to show all of it, waits, and starts again.
class _Marquee extends StatefulWidget {
  final String text;
  final double maxWidth;
  const _Marquee(this.text, {this.maxWidth = 190});
  @override
  State<_Marquee> createState() => _MarqueeState();
}

class _MarqueeState extends State<_Marquee> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 7));

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final style = DefaultTextStyle.of(context).style;
    final painter = TextPainter(text: TextSpan(text: widget.text, style: style), maxLines: 1, textDirection: Directionality.of(context))..layout();
    final extra = painter.width - widget.maxWidth;
    if (extra <= 0 || MediaQuery.of(context).disableAnimations) {
      if (_c.isAnimating) _c.stop();
      return ConstrainedBox(constraints: BoxConstraints(maxWidth: widget.maxWidth), child: Text(widget.text, maxLines: 1, overflow: TextOverflow.ellipsis));
    }
    if (!_c.isAnimating) _c.repeat();
    final rtl = Directionality.of(context) == TextDirection.rtl;
    // patch-quote-marquee-fix: a fixed height too (the line's own): inside a chip the height is not bounded, and the sliding line must not try
    // to be as tall as the space it is given (it took the whole car box down with it)
    return SizedBox(
      width: widget.maxWidth,
      height: painter.height,
      child: ClipRect(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, child) {
            // waits at the start (15%), slides (15%..85%), waits at the end
            final t = ((_c.value - 0.15) / 0.7).clamp(0.0, 1.0);
            return Transform.translate(offset: Offset((rtl ? 1 : -1) * extra * Curves.easeInOut.transform(t), 0), child: child);
          },
          child: OverflowBox(alignment: AlignmentDirectional.centerStart, minWidth: 0, maxWidth: double.infinity, minHeight: 0, maxHeight: painter.height, child: Text(widget.text, maxLines: 1, softWrap: false)),
        ),
      ),
    );
  }
}
