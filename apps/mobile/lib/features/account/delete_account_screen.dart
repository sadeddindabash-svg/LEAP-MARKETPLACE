import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../services/api_client.dart';
import 'loyalty_card.dart';

/// Deleting an account in three steps (patch-account-delete-steps, confirmed with the person on a mockup):
///   While anything is still open (an order on its way, an open return, a refund not paid), only one screen shows: "Finish these
///   first", the list with Track / View, "You can come back ... once these are finished" and Back (patch-account-delete-blocked).
///   1 What happens: what is erased, what is kept without the name, and an optional "Why are you leaving?".
///   2 Confirm: a tick box and DELETE (or حذف) typed in a box.
///   3 Verify: the password, and the authenticator code when two-step login is on.
/// Then a goodbye screen; Back to home logs out. The server checks the same things again (POST /auth/me/delete).
class DeleteAccountScreen extends StatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  State<DeleteAccountScreen> createState() => _DeleteAccountScreenState();
}

const _red = Color(0xFFC0362C);
const _redTint = Color(0xFFFAE6E4);
const _amberTint = Color(0xFFFBF0DC);
const _amberLine = Color(0xFFF0D9A8);
const _amberInk = Color(0xFF8A5A12);

const Map<String, Map<String, String>> _w = {
  'en': {
    'title': 'Delete account', 's1': 'What happens', 's2': 'Confirm', 's3': 'Verify',
    'h1': 'Before you delete your account', 'erase': 'These are erased for good',
    'e1': 'Your name, email and phone', 'e2': 'Addresses, garage, wishlist and saved searches', 'e3': 'Your tier and its discount',
    'keep': 'Kept without your name', 'k1': 'Past orders and invoices (required by law)',
    'finish': 'Finish these first', 'block_p': "Your account can't be deleted while you have orders or refunds that are still open.",
    'back_later': 'You can come back and delete your account once these are finished.', 'back': 'Back',
    'order_way': 'Order {id} is on its way', 'order_prep': 'Order {id} is being prepared', 'return_open': 'Return for order {id} is still open',
    'refund': 'Refund for order {id} not paid yet', 'track': 'Track', 'view': 'View',
    'why': 'Why are you leaving? (optional)', 'r_cheaper_elsewhere': 'I found parts cheaper elsewhere', 'r_slow_delivery': 'Delivery took too long',
    'r_no_longer_needed': "I don't need it any more", 'r_too_many_messages': 'Too many messages', 'r_other': 'Other', 'other_hint': 'Tell us more (optional)',
    'cont': 'Continue', 'keepbtn': 'Keep my account',
    'h2': "This can't be undone", 'p2': "Once deleted, your account and its data can't be brought back, and you can't log in with this email again.",
    'tick': "I understand this can't be undone", 'type': 'Type DELETE to confirm',
    'h3': "Confirm it's you", 'p3': 'Enter your password to delete your account.', 'pw': 'Password', 'code': '6-digit code from your authenticator app',
    'del': 'Delete my account', 'wrong_pw': 'Incorrect password', 'wrong_code': 'Incorrect authenticator code. Please try again.',
    'need_code': 'Enter the 6-digit code from your authenticator app.',
    'failed': 'Could not delete your account. Please try again.', 'load_failed': 'Could not check your orders. Pull down to try again.',
    'doneh': 'Your account has been deleted', 'donep': "We're sorry to see you go. You can create a new account at any time.", 'home': 'Back to home',
  },
  'ar': {
    'title': 'حذف الحساب', 's1': 'ماذا سيحدث', 's2': 'التأكيد', 's3': 'التحقق',
    'h1': 'قبل حذف حسابك', 'erase': 'سيُحذف نهائياً',
    'e1': 'اسمك وبريدك ورقم هاتفك', 'e2': 'العناوين والكراج والمفضلة وعمليات البحث المحفوظة', 'e3': 'عضويتك وخصمها',
    'keep': 'يُحتفظ به بدون اسمك', 'k1': 'الطلبات والفواتير السابقة (مطلوب قانونياً)',
    'finish': 'أكمل هذه أولاً', 'block_p': 'لا يمكن حذف حسابك وما زالت لديك طلبات أو مبالغ مستردة مفتوحة.',
    'back_later': 'يمكنك العودة وحذف حسابك بعد إكمالها.', 'back': 'رجوع',
    'order_way': 'الطلب {id} في الطريق', 'order_prep': 'الطلب {id} قيد التجهيز', 'return_open': 'إرجاع الطلب {id} ما زال مفتوحاً',
    'refund': 'استرداد الطلب {id} لم يُدفع بعد', 'track': 'تتبع', 'view': 'عرض',
    'why': 'لماذا تغادر؟ (اختياري)', 'r_cheaper_elsewhere': 'وجدت قطعاً أرخص في مكان آخر', 'r_slow_delivery': 'التوصيل استغرق وقتاً طويلاً',
    'r_no_longer_needed': 'لم أعد بحاجة إليه', 'r_too_many_messages': 'رسائل كثيرة', 'r_other': 'سبب آخر', 'other_hint': 'أخبرنا أكثر (اختياري)',
    'cont': 'متابعة', 'keepbtn': 'الإبقاء على حسابي',
    'h2': 'لا يمكن التراجع عن هذا', 'p2': 'بعد الحذف لا يمكن استعادة حسابك أو بياناته، ولا يمكنك تسجيل الدخول بهذا البريد مرة أخرى.',
    'tick': 'أفهم أنه لا يمكن التراجع عن هذا', 'type': 'اكتب حذف للتأكيد',
    'h3': 'تأكيد هويتك', 'p3': 'أدخل كلمة المرور لحذف حسابك.', 'pw': 'كلمة المرور', 'code': 'رمز من 6 أرقام من تطبيق المصادقة',
    'del': 'حذف حسابي', 'wrong_pw': 'كلمة المرور غير صحيحة', 'wrong_code': 'رمز المصادقة غير صحيح. حاول مرة أخرى.',
    'need_code': 'أدخل الرمز المكون من 6 أرقام من تطبيق المصادقة.',
    'failed': 'تعذر حذف حسابك. حاول مرة أخرى.', 'load_failed': 'تعذر التحقق من طلباتك. اسحب للأسفل للمحاولة مرة أخرى.',
    'doneh': 'تم حذف حسابك', 'donep': 'يؤسفنا رحيلك. يمكنك إنشاء حساب جديد في أي وقت.', 'home': 'العودة إلى الرئيسية',
  },
};

const _reasons = ['cheaper_elsewhere', 'slow_delivery', 'no_longer_needed', 'too_many_messages', 'other'];

class _DeleteAccountScreenState extends State<DeleteAccountScreen> {
  int _step = 0;
  bool _done = false;
  bool _loading = true;
  bool _loadFailed = false;
  bool _busy = false;
  List<Map<String, dynamic>> _blockers = const [];
  bool _twoFactor = false;
  String? _tierLine;
  String? _reason;
  bool _understood = false;
  bool _showPassword = false;
  String? _error;
  final _otherNote = TextEditingController();
  final _typed = TextEditingController();
  final _password = TextEditingController();
  final _code = TextEditingController();

  bool get _ar => context.read<LanguageState>().isArabic;
  String _t(String key, [String? id]) {
    final s = _w[_ar ? 'ar' : 'en']![key] ?? key;
    return id == null ? s : s.replaceAll('{id}', id);
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _otherNote.dispose();
    _typed.dispose();
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final auth = context.read<AuthState>();
    final token = auth.token;
    if (token == null) return;
    setState(() { _loading = true; _loadFailed = false; });
    try {
      final check = await ApiClient().fetchDeleteCheck(token);
      if (!mounted) return;
      setState(() {
        _blockers = ((check['blockers'] as List?) ?? const []).whereType<Map>().map((b) => Map<String, dynamic>.from(b)).toList();
        _twoFactor = check['twoFactorEnabled'] == true || auth.user?['twoFactorEnabled'] == true;
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() { _loading = false; _loadFailed = true; });
    }
    try {
      final status = await ApiClient().fetchLoyaltyStatus(token);
      final tier = status['currentTier'] as Map<String, dynamic>?;
      if (tier != null && mounted) {
        final name = resolveLoyaltyName(tier, _ar);
        final pct = tier['discountPercentage'] as num? ?? 0;
        setState(() => _tierLine = pct > 0 ? (_ar ? 'عضويتك $name وخصم $pct%' : 'Your $name tier and its $pct% discount') : (_ar ? 'عضويتك $name' : 'Your $name tier'));
      }
    } catch (_) {} // the general line stays
  }

  bool get _typedOk {
    final v = _typed.text.trim();
    return v.toUpperCase() == 'DELETE' || v == 'حذف';
  }

  Future<void> _delete() async {
    final auth = context.read<AuthState>();
    if (auth.token == null || _password.text.isEmpty) return;
    setState(() { _busy = true; _error = null; });
    try {
      await ApiClient().deleteAccount(
        auth.token!,
        _password.text,
        code: _twoFactor ? _code.text.trim() : null,
        reason: _reason,
        note: _reason == 'other' ? _otherNote.text.trim() : null,
      );
      if (mounted) setState(() { _done = true; _busy = false; });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'deletion_blocked') {
        final list = (e.details?['blockers'] as List?) ?? const [];
        setState(() {
          _blockers = list.whereType<Map>().map((b) => Map<String, dynamic>.from(b)).toList();
          _step = 0;
          _busy = false;
          _error = null;
        });
        return;
      }
      setState(() {
        _busy = false;
        _error = e.code == 'two_factor_code_wrong'
            ? _t('wrong_code')
            : e.code == 'two_factor_code_required'
                ? _t('need_code')
                : e.message == 'Incorrect password' || e.message == 'كلمة المرور غير صحيحة'
                    ? _t('wrong_pw')
                    : _t('failed');
      });
    } catch (_) {
      if (mounted) setState(() { _busy = false; _error = _t('failed'); });
    }
  }

  Future<void> _finish() async {
    final auth = context.read<AuthState>();
    final router = GoRouter.of(context);
    await auth.logout();
    router.go('/home');
  }

  @override
  Widget build(BuildContext context) {
    context.watch<LanguageState>();
    final p = LeapPalette.of(context);
    if (_done) {
      return PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) { if (!didPop) _finish(); },
        child: Scaffold(
          appBar: AppBar(title: Text(_t('title')), automaticallyImplyLeading: false),
          body: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  const Spacer(),
                  Container(
                    width: 72, height: 72,
                    decoration: BoxDecoration(color: p.signal, shape: BoxShape.circle),
                    child: Icon(Icons.check, size: 38, color: p.onSignal),
                  ),
                  const SizedBox(height: 18),
                  Text(_t('doneh'), textAlign: TextAlign.center, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: p.ink)),
                  const SizedBox(height: 8),
                  Text(_t('donep'), textAlign: TextAlign.center, style: TextStyle(fontSize: 13.5, height: 1.5, color: p.muted)),
                  const Spacer(),
                  _button(_t('home'), p.signal, p.onSignal, _finish),
                ],
              ),
            ),
          ),
        ),
      );
    }
    if (!_loading && !_loadFailed && _blockers.isNotEmpty) return _blockedScreen(p);
    return Scaffold(
      appBar: AppBar(title: Text(_t('title'))),
      body: SafeArea(
        child: Column(
          children: [
            _stepBar(p),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
                  children: [
                    if (_step == 0) ..._stepOne(p),
                    if (_step == 1) ..._stepTwo(p),
                    if (_step == 2) ..._stepThree(p),
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 12),
                        child: Text(_error!, style: const TextStyle(color: _red, fontSize: 13, fontWeight: FontWeight.w600)),
                      ),
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 6, 14, 14),
              child: Column(
                children: [
                  _primary(p),
                  const SizedBox(height: 8),
                  _button(_t('keepbtn'), p.card, p.ink, () => context.pop(), border: p.line),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  // ---- patch-account-delete-blocked: while anything is open, only this: what to finish, and Back
  Widget _blockedScreen(LeapPalette p) {
    return Scaffold(
      appBar: AppBar(title: Text(_t('title'))),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(14, 26, 14, 12),
                  children: [
                    Center(
                      child: Container(
                        width: 60, height: 60,
                        decoration: BoxDecoration(color: _amberTint, shape: BoxShape.circle, border: Border.all(color: _amberLine)),
                        child: const Icon(Icons.warning_rounded, color: _amberInk, size: 28),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(_t('finish'), textAlign: TextAlign.center, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: p.ink)),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(10, 6, 10, 16),
                      child: Text(_t('block_p'), textAlign: TextAlign.center, style: TextStyle(fontSize: 13, height: 1.5, color: p.muted)),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
                      decoration: BoxDecoration(color: _amberTint, borderRadius: BorderRadius.circular(14), border: Border.all(color: _amberLine)),
                      child: Column(
                        children: [
                          for (var i = 0; i < _blockers.length; i++)
                            Container(
                              decoration: BoxDecoration(border: i == 0 ? null : const Border(top: BorderSide(color: _amberLine))),
                              child: _blockerRow(_blockers[i]),
                            ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(4, 10, 4, 0),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(Icons.info_outline, size: 16, color: p.muted),
                          const SizedBox(width: 8),
                          Expanded(child: Text(_t('back_later'), style: TextStyle(fontSize: 13, height: 1.5, color: p.muted))),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 6, 14, 14),
              child: _button(_t('back'), p.signal, p.onSignal, () => context.pop()),
            ),
          ],
        ),
      ),
    );
  }

  // ---- the step bar: 1 What happens, 2 Confirm, 3 Verify (done steps gold with a tick)
  Widget _stepBar(LeapPalette p) {
    final labels = [_t('s1'), _t('s2'), _t('s3')];
    final items = <Widget>[];
    for (var i = 0; i < 3; i++) {
      final done = i < _step;
      final on = i == _step;
      items.add(Expanded(
        child: Column(
          children: [
            Container(
              width: 26, height: 26,
              decoration: BoxDecoration(shape: BoxShape.circle, color: done || on ? p.signal : p.line),
              alignment: Alignment.center,
              child: done
                  ? Icon(Icons.check, size: 15, color: p.onSignal)
                  : Text('${i + 1}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: on ? p.onSignal : p.muted)),
            ),
            const SizedBox(height: 4),
            Text(labels[i], textAlign: TextAlign.center, style: TextStyle(fontSize: 11, fontWeight: on ? FontWeight.w700 : FontWeight.w500, color: on ? p.ink : p.muted)),
          ],
        ),
      ));
      if (i < 2) {
        items.add(Container(width: 28, height: 2, margin: const EdgeInsets.only(bottom: 18), color: i < _step ? p.signal : p.line));
      }
    }
    return Padding(padding: const EdgeInsets.fromLTRB(14, 6, 14, 12), child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: items));
  }

  Widget _card(LeapPalette p, List<Widget> children, {Color? color, Color? border}) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          color: color ?? p.card,
          borderRadius: BorderRadius.circular(14),
          border: border == null ? null : Border.all(color: border),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
      );

  Widget _line(String mark, Color markColor, String text, LeapPalette p) => Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(width: 16, child: Text(mark, style: TextStyle(color: markColor, fontWeight: FontWeight.w800))),
            const SizedBox(width: 6),
            Expanded(child: Text(text, style: TextStyle(fontSize: 13, color: p.ink))),
          ],
        ),
      );

  // ---- step 1: what happens
  List<Widget> _stepOne(LeapPalette p) {
    return [
      Text(_t('h1'), style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: p.ink)),
      const SizedBox(height: 10),
      _card(p, [
        Text(_t('erase'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: _red)),
        _line('✕', _red, _t('e1'), p),
        _line('✕', _red, _t('e2'), p),
        _line('✕', _red, _tierLine ?? _t('e3'), p),
        const SizedBox(height: 10),
        Text(_t('keep'), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: p.muted)),
        _line('•', p.muted, _t('k1'), p),
      ]),
      if (_loading)
        const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator()))
      else if (_loadFailed)
        Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(_t('load_failed'), style: const TextStyle(color: _red, fontSize: 13))),
      Padding(
        padding: const EdgeInsets.only(top: 4, bottom: 8),
        child: Text(_t('why'), style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: p.ink)),
      ),
      Wrap(
        spacing: 6,
        runSpacing: 6,
        children: [
          for (final r in _reasons)
            ChoiceChip(
              label: Text(_t('r_$r'), style: TextStyle(fontSize: 12, color: _reason == r ? Colors.white : p.ink)),
              selected: _reason == r,
              showCheckmark: false,
              selectedColor: const Color(0xFF0B3146),
              backgroundColor: p.card,
              side: BorderSide(color: _reason == r ? const Color(0xFF0B3146) : p.line),
              onSelected: (on) => setState(() => _reason = on ? r : null),
            ),
        ],
      ),
      if (_reason == 'other')
        Padding(
          padding: const EdgeInsets.only(top: 10),
          child: TextField(controller: _otherNote, maxLength: 500, maxLines: 2, decoration: InputDecoration(hintText: _t('other_hint'))),
        ),
    ];
  }

  Widget _blockerRow(Map<String, dynamic> b) {
    final isOrder = b['kind'] == 'order';
    final id = (isOrder ? b['id'] : b['orderId'])?.toString() ?? '';
    final text = isOrder
        ? _t(b['shipped'] == true ? 'order_way' : 'order_prep', id)
        : _t(b['refundPending'] == true ? 'refund' : 'return_open', id);
    final route = isOrder ? '/orders/${b['id']}/tracking' : '/returns/${b['id']}';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Expanded(child: Text(text, style: const TextStyle(fontSize: 13.5, color: Color(0xFF14212B)))),
          InkWell(
            onTap: () => context.push(route).then((_) => _load()),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
              child: Text(
                isOrder ? _t('track') : _t('view'),
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Color(0xFF0B3146), decoration: TextDecoration.underline, decorationColor: Color(0xFFF9B317), decorationThickness: 2),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // ---- step 2: confirm
  List<Widget> _stepTwo(LeapPalette p) {
    return [
      const SizedBox(height: 6),
      Center(
        child: Container(
          width: 56, height: 56,
          decoration: const BoxDecoration(color: _redTint, shape: BoxShape.circle),
          alignment: Alignment.center,
          child: const Text('!', style: TextStyle(color: _red, fontSize: 28, fontWeight: FontWeight.w800)),
        ),
      ),
      const SizedBox(height: 10),
      Text(_t('h2'), textAlign: TextAlign.center, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: p.ink)),
      Padding(
        padding: const EdgeInsets.fromLTRB(6, 6, 6, 16),
        child: Text(_t('p2'), textAlign: TextAlign.center, style: TextStyle(fontSize: 13, height: 1.5, color: p.muted)),
      ),
      Container(
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(color: p.card, borderRadius: BorderRadius.circular(14)),
        child: CheckboxListTile(
          value: _understood,
          onChanged: (v) => setState(() => _understood = v ?? false),
          controlAffinity: ListTileControlAffinity.leading,
          title: Text(_t('tick'), style: TextStyle(fontSize: 13.5, color: p.ink)),
          dense: true,
        ),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(2, 0, 2, 6),
        child: Text(_t('type'), style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: p.ink)),
      ),
      TextField(
        controller: _typed,
        autocorrect: false,
        enableSuggestions: false,
        textCapitalization: TextCapitalization.characters,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(hintText: _ar ? 'حذف' : 'DELETE'),
      ),
    ];
  }

  // ---- step 3: verify
  List<Widget> _stepThree(LeapPalette p) {
    return [
      Text(_t('h3'), style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: p.ink)),
      Padding(
        padding: const EdgeInsets.only(top: 4, bottom: 14),
        child: Text(_t('p3'), style: TextStyle(fontSize: 13, color: p.muted)),
      ),
      TextField(
        controller: _password,
        obscureText: !_showPassword,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(
          labelText: _t('pw'),
          suffixIcon: IconButton(
            icon: Icon(_showPassword ? Icons.visibility_off_outlined : Icons.visibility_outlined),
            onPressed: () => setState(() => _showPassword = !_showPassword),
          ),
        ),
      ),
      if (_twoFactor) ...[
        const SizedBox(height: 14),
        TextField(
          controller: _code,
          keyboardType: TextInputType.number,
          maxLength: 6,
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(labelText: _t('code'), counterText: ''),
        ),
      ],
    ];
  }

  // ---- the main button of each step
  Widget _primary(LeapPalette p) {
    final canGo = switch (_step) {
      0 => !_loading && !_loadFailed && _blockers.isEmpty,
      1 => _understood && _typedOk,
      _ => !_busy && _password.text.isNotEmpty && (!_twoFactor || _code.text.trim().length == 6),
    };
    final onPressed = !canGo
        ? null
        : () {
            if (_step < 2) {
              setState(() { _step += 1; _error = null; });
            } else {
              _delete();
            }
          };
    final red = _step > 0;
    return _button(
      _step == 2 ? _t('del') : _t('cont'),
      canGo ? (red ? _red : p.signal) : p.line,
      canGo ? (red ? Colors.white : p.onSignal) : p.muted,
      onPressed,
      busy: _busy,
    );
  }

  Widget _button(String label, Color bg, Color fg, VoidCallback? onPressed, {Color? border, bool busy = false}) => SizedBox(
        width: double.infinity,
        height: 48,
        child: ElevatedButton(
          onPressed: onPressed,
          style: ElevatedButton.styleFrom(
            backgroundColor: bg,
            foregroundColor: fg,
            disabledBackgroundColor: bg,
            disabledForegroundColor: fg,
            elevation: 0,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: border == null ? BorderSide.none : BorderSide(color: border)),
          ),
          child: busy
              ? SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: fg))
              : Text(label, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
        ),
      );
}
