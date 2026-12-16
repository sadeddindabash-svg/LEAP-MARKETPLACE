import 'dart:async';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/cart_state.dart';      // patch-card-basket
import 'package:url_launcher/url_launcher.dart';
import '../../core/app_strings.dart';
import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../widgets/premium.dart';

/// patch-card-payment-screens: paying a card order through Amazon Payment Services.
/// Opened right after "Place order and pay" (autoStart: Amazon's page opens at once) and from "Pay now" on an order.
/// Amazon's page opens inside the app; the card is typed there, never in the app. Amazon tells the server the result, and this screen
/// asks the server every few seconds: when the payment is paid or declined, Amazon's page is closed and the result shows here.
class CardPaymentScreen extends StatefulWidget {
  final String orderId;
  final String? guestEmail;
  final bool autoStart;
  const CardPaymentScreen({super.key, required this.orderId, this.guestEmail, this.autoStart = false});

  @override
  State<CardPaymentScreen> createState() => _CardPaymentScreenState();
}

enum _View { loading, topay, waiting, paid, failed, over, error, cancelled }

class _CardPaymentScreenState extends State<CardPaymentScreen> with WidgetsBindingObserver {
  Map<String, dynamic>? _status;
  String? _error;
  bool _opening = false;
  bool _amazonOpen = false;
  bool _cancelled = false;      // patch-card-basket: after "Cancel and back to basket"
  bool _cartRefreshed = false;
  Timer? _poll;
  Timer? _tick;
  Duration _skew = Duration.zero;      // the server's clock minus the phone's, so the time left is right
  DateTime _checkUntil = DateTime.now();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _tick = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted) setState(() {}); });
    _load().then((_) { if (widget.autoStart && _view == _View.topay) _pay(); });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    _tick?.cancel();
    super.dispose();
  }

  // back from Amazon's page (closed by the buyer or by us): ask again at once
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _load();
  }

  Future<void> _load() async {
    try {
      final s = await ApiClient().fetchCardPaymentStatus(widget.orderId, guestEmail: widget.guestEmail);
      final server = DateTime.tryParse('${s['serverTime']}');
      if (server != null) _skew = server.difference(DateTime.now());
      if (!mounted) return;
      setState(() { _status = s; _error = null; });
      final v = _view;
      if (v == _View.paid && !_cartRefreshed) {      // patch-card-basket: the paid lines left the basket on the server
        _cartRefreshed = true;
        context.read<CartState>().refresh(silent: true).catchError((_) {});
      }
      if (_amazonOpen && (v == _View.paid || v == _View.failed || v == _View.over)) {
        _amazonOpen = false;
        closeInAppWebView().catchError((_) {});
      }
      _schedule();
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : trRead(context, 'card_start_error'));
    }
  }

  // while Amazon's page is open or the payment is being confirmed: ask again every 3 seconds (for a few minutes)
  void _schedule() {
    _poll?.cancel();
    final v = _view;
    if ((v == _View.waiting || (v == _View.topay && _amazonOpen)) && DateTime.now().isBefore(_checkUntil)) {
      _poll = Timer(const Duration(seconds: 3), _load);
    }
  }

  Future<void> _pay() async {
    setState(() { _opening = true; _error = null; });
    try {
      final url = await ApiClient().startCardPayment(widget.orderId, guestEmail: widget.guestEmail);
      _checkUntil = DateTime.now().add(const Duration(minutes: 10));
      _amazonOpen = true;
      final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.inAppWebView, webViewConfiguration: const WebViewConfiguration(enableJavaScript: true, enableDomStorage: true));
      if (!ok) throw Exception('launch');
      _schedule();
    } catch (e) {
      _amazonOpen = false;
      if (mounted) setState(() => _error = e is ApiException ? e.message : trRead(context, 'card_start_error'));
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  Map<String, dynamic>? get _payment => _status?['payment'] as Map<String, dynamic>?;
  DateTime? get _due => DateTime.tryParse('${_payment?['dueAt']}');
  Duration get _left { final d = _due; return d == null ? Duration.zero : d.difference(DateTime.now().add(_skew)); }

  // patch-card-basket: cancels the unpaid order (the server asks Amazon first); the basket still has the parts
  Future<void> _cancelBack() async {
    setState(() { _opening = true; _error = null; });
    try {
      await ApiClient().cancelCardPayment(widget.orderId, guestEmail: widget.guestEmail);
      if (!mounted) return;
      setState(() => _cancelled = true);
      context.read<CartState>().refresh(silent: true).catchError((_) {});
    } on ApiException catch (e) {
      if (e.code == 'payment_paid') { await _load(); return; }      // it went through after all: show it as paid
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) setState(() => _error = trRead(context, 'card_start_error'));
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  _View get _view {
    if (_cancelled) return _View.cancelled;
    if (_status == null) return _error != null ? _View.error : _View.loading;
    final p = _payment;
    if (p == null) return _status!['status'] == 'cancelled' ? _View.over : _View.paid;
    final st = p['status'] as String?;
    if (st == 'paid') return _View.paid;
    if (st == 'expired' || st == 'cancelled' || _status!['status'] == 'cancelled') return _View.over;
    if (_due != null && _left <= Duration.zero) return _View.over;
    if (st == 'failed' || p['lastError'] != null) return _View.failed;
    return _amazonOpen ? _View.waiting : _View.topay;
  }

  String get _amount => '${_status?['currencyCode'] ?? 'USD'} ${((_status?['total'] as num?) ?? 0).toStringAsFixed(2)}';
  String _mmss(Duration d) { final s = d.inSeconds < 0 ? 0 : d.inSeconds; return '${s ~/ 60}:${(s % 60).toString().padLeft(2, '0')}'; }
  String get _orderPath => '/orders/${widget.orderId}${widget.guestEmail != null ? '?guestEmail=${Uri.encodeQueryComponent(widget.guestEmail!)}' : ''}';

  Widget _circle(Color bg, Color fg, IconData icon) => Container(
        width: 72, height: 72, decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
        child: Icon(icon, color: fg, size: 38),
      );

  @override
  Widget build(BuildContext context) {
    final pal = LeapPalette.of(context);
    final v = _view;
    final payButton = ElevatedButton(
      onPressed: _opening ? null : _pay,
      child: _opening
          ? Text(tr(context, 'card_taking_you'))
          : Text('${tr(context, v == _View.failed ? 'card_try_again' : 'card_pay_now')} · $_amount'),
    );
    final seeOrder = OutlinedButton(onPressed: _opening ? null : _cancelBack, child: Text(tr(context, 'card_cancel_back')));      // patch-card-basket
    final keptNote = Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Text('🛒 ${tr(context, 'card_basket_kept')}', textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: pal.muted)),
    );
    final timeLeft = Text(tr(context, 'card_time_left').replaceAll('{time}', _mmss(_left)), textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700));
    List<Widget> body;
    switch (v) {
      case _View.loading:
        body = [const Center(child: CircularProgressIndicator(strokeWidth: 2))];
      case _View.error:
        body = [Text(_error ?? tr(context, 'card_start_error'), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFA12A21), fontWeight: FontWeight.w600)), const SizedBox(height: 16), OutlinedButton(onPressed: _load, child: Text(tr(context, 'card_try_again')))];
      case _View.paid:
        final card = _payment?['card'] as Map<String, dynamic>?;
        body = [
          Center(child: _circle(const Color(0xFFE3F2EA), const Color(0xFF0F6B49), Icons.check_rounded)),
          const SizedBox(height: 14),
          Text(tr(context, 'card_paid_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text('${widget.orderId} · $_amount${card != null ? ' · •••• ${card['last4']}' : ''}', textAlign: TextAlign.center, textDirection: TextDirection.ltr, style: TextStyle(color: pal.muted)),
          const SizedBox(height: 10),
          Text(tr(context, 'card_paid_body'), textAlign: TextAlign.center),
          const SizedBox(height: 22),
          ElevatedButton(onPressed: () => context.go(_orderPath), child: Text(tr(context, 'card_see_order'))),
        ];
      case _View.failed:
        body = [
          Center(child: _circle(const Color(0xFFFBEDEC), const Color(0xFFA12A21), Icons.close_rounded)),
          const SizedBox(height: 14),
          Text(tr(context, 'card_failed_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          if (_payment?['lastError'] != null) ...[const SizedBox(height: 6), Text('${_payment!['lastError']}', textAlign: TextAlign.center, style: TextStyle(color: pal.muted))],
          const SizedBox(height: 10),
          Text(tr(context, 'card_failed_body'), textAlign: TextAlign.center),
          const SizedBox(height: 8),
          timeLeft,
          const SizedBox(height: 22),
          payButton,
          const SizedBox(height: 8),
          seeOrder,
          keptNote,
        ];
      case _View.waiting:
        body = [
          const Center(child: SizedBox(width: 44, height: 44, child: CircularProgressIndicator(strokeWidth: 4))),
          const SizedBox(height: 16),
          Text(tr(context, 'card_checking_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          Text(tr(context, 'card_checking_body'), textAlign: TextAlign.center),
          const SizedBox(height: 8),
          timeLeft,
          const SizedBox(height: 22),
          payButton,
          const SizedBox(height: 8),
          seeOrder,
          keptNote,
        ];
      case _View.topay:
        body = [
          Center(child: _circle(const Color(0xFFFDF1D6), const Color(0xFF7A4E00), Icons.credit_card_rounded)),
          const SizedBox(height: 14),
          Text(tr(context, 'card_order_waiting'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text('${widget.orderId} · $_amount', textAlign: TextAlign.center, textDirection: TextDirection.ltr, style: TextStyle(color: pal.muted)),
          const SizedBox(height: 8),
          timeLeft,
          const SizedBox(height: 10),
          Text('🔒 ${tr(context, 'card_pay_note')}', textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: pal.muted)),
          const SizedBox(height: 22),
          payButton,
          const SizedBox(height: 8),
          seeOrder,
          keptNote,
        ];
      case _View.cancelled:
        body = [
          Center(child: _circle(const Color(0xFFE3F2EA), const Color(0xFF0F6B49), Icons.undo_rounded)),
          const SizedBox(height: 14),
          Text(tr(context, 'card_cancelled_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          Text(tr(context, 'card_cancelled_body'), textAlign: TextAlign.center),
          const SizedBox(height: 22),
          ElevatedButton(onPressed: () => context.go('/cart'), child: Text(tr(context, 'nav_cart'))),
        ];
      case _View.over:
        body = [
          Center(child: _circle(const Color(0xFFEEF0F3), const Color(0xFF636B78), Icons.timer_off_outlined)),
          const SizedBox(height: 14),
          Text(tr(context, 'card_over_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          Text(tr(context, 'card_over_body'), textAlign: TextAlign.center),
          const SizedBox(height: 22),
          ElevatedButton(onPressed: () => context.go('/cart'), child: Text(tr(context, 'nav_cart'))),
        ];
    }
    return Scaffold(
      appBar: AppBar(title: Text(tr(context, 'card_payment_title'))),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: Premium.card(context),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                ...body,
                if (_error != null && v != _View.error) ...[const SizedBox(height: 12), Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFA12A21), fontSize: 13))],
              ]),
            ),
          ],
        ),
      ),
    );
  }
}
