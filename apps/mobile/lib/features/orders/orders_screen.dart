import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../../core/theme.dart';
import '../../widgets/order_status_timeline.dart';
import '../../core/app_strings.dart';
import '../../core/auth_state.dart';
import '../../core/auto_refresher.dart';
import '../../core/language_state.dart';
import '../../core/currency_state.dart';
import '../../services/api_client.dart';
import '../../widgets/skeleton.dart';
import '../../widgets/slide_in.dart';
import '../../widgets/premium.dart';

/// BUY-050–052: order history. Requires login (GET /order is auth-scoped
/// server-side — see services/api/src/modules/order/routes.js) since guest
/// checkout orders aren't otherwise listable without the buyer creating an
/// account. BUY-053: returns/warranty requests route to the Platform, never
/// directly to the supplier.
///
/// Real status filter tabs — confirmed scope, discussed before building:
/// only 3 of 5 originally-requested tabs (To ship / Shipped / Returns)
/// have a real system behind them today. "To pay" has no meaning yet (no
/// real payment capture exists — every order is already placed the
/// moment it's created) and "To review" has no meaning yet (no review
/// system exists) — both real, honest gaps, not silently faked here with
/// empty tabs that look broken. See services/api/README.md's order
/// module section for the full real bug this filtering is built on:
/// orders.status is frozen at 'to_ship' forever and never reflects real
/// progress — the backend now computes a real `displayStatus` from
/// actual sub-order/return-case state instead, which is what these tabs
/// filter and display.
const List<({String key, String labelKey})> kOrderTabs = [
  (key: 'all', labelKey: 'tab_all'),
  (key: 'to_ship', labelKey: 'status_to_ship'),
  (key: 'shipped', labelKey: 'status_shipped'),
  (key: 'delivered', labelKey: 'status_delivered'),
  (key: 'returns', labelKey: 'status_returns'),
];

class OrdersScreen extends StatefulWidget {
  // patch-account-design-a: the tab to open on ('to_ship', 'shipped', 'delivered', 'returns'), from /orders?tab=...; null = All
  final String? initialTab;
  const OrdersScreen({super.key, this.initialTab});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  String _selectedTab = 'all';
  Future<List<dynamic>>? _ordersFuture;
  String? _loadedForKey;
  // Real annual spend summary (#30) -- fetched once per real logged-
  // in session, separately from the orders list itself (different
  // real backend endpoint).
  Future<Map<String, dynamic>>? _spendSummaryFuture;
  // Real guest order lookup (new) -- closes a real, confirmed gap: a
  // guest who places an order and declines the account-creation
  // prompt (see checkout_screen.dart's own real prompt) had no way
  // back to that order at all -- the confirmation email only ever
  // showed the order ID as plain text, never a trackable link, and
  // this screen only ever offered "log in" with no path for a guest.
  // Mirrors the exact same real pattern already established for
  // Returns (returns_screen.dart), reusing the same real backend
  // guest-email verification (GET /order/:id?guestEmail=...) that
  // already existed but had no discoverable real entry point here.
  final _lookupIdController = TextEditingController();
  final _lookupEmailController = TextEditingController();

  void _ensureLoaded(bool isLoggedIn, String? token) {
    final key = '$_selectedTab|$isLoggedIn';
    if (_loadedForKey != key) {
      _loadedForKey = key;
      if (!isLoggedIn) {
        _ordersFuture = Future.value(const []);
      } else {
        _ordersFuture = ApiClient().fetchMyOrders(token!, status: _selectedTab == 'all' ? null : _selectedTab);
      }
    }
    // Real annual spend summary (#30) -- fetched once per real
    // logged-in session, not re-fetched on every real tab switch.
    if (isLoggedIn && _spendSummaryFuture == null) {
      _spendSummaryFuture = ApiClient().fetchAnnualSpendSummary(token!);
    }
  }

  late final AutoRefresher _refresher = AutoRefresher(_silentRefresh);

  @override
  void initState() {
    super.initState();
    _applyInitialTab();
    _refresher.start();
  }

  // patch-account-design-a: /orders?tab=shipped opens the Shipped tab; going there again with another tab switches to it.
  void _applyInitialTab() {
    final t = widget.initialTab;
    if (t != null && kOrderTabs.any((tab) => tab.key == t)) _selectedTab = t;
  }

  @override
  void didUpdateWidget(covariant OrdersScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialTab != oldWidget.initialTab && widget.initialTab != null) setState(_applyInitialTab);
  }

  /// Every 5 seconds while the app is open: the orders are read again quietly (no spinner; the list stays until the new one arrives; an error keeps the list).
  Future<void> _silentRefresh() async {
    final auth = context.read<AuthState>();
    if (!mounted || !auth.isLoggedIn || auth.token == null) return;
    final fresh = await ApiClient().fetchMyOrders(auth.token!, status: _selectedTab == 'all' ? null : _selectedTab);
    if (!mounted) return;
    setState(() => _ordersFuture = Future.value(fresh));
  }

  void _selectTab(String tabKey) {
    if (_selectedTab == tabKey) return;
    setState(() => _selectedTab = tabKey);
  }

  @override
  void dispose() {
    _refresher.dispose();
    _lookupIdController.dispose();
    _lookupEmailController.dispose();
    super.dispose();
  }

  void _trackOrder() {
    if (_lookupIdController.text.trim().isEmpty || _lookupEmailController.text.trim().isEmpty) return;
    context.push('/orders/${_lookupIdController.text.trim()}?guestEmail=${Uri.encodeQueryComponent(_lookupEmailController.text.trim())}');
  }

  /// Real pull-to-refresh (new) -- bypasses _ensureLoaded's own cache
  /// key (which deliberately avoids refetching on every rebuild), since
  /// a real pull-to-refresh gesture is an explicit request for fresh
  /// data regardless of whether the tab/login state actually changed.
  Future<void> _handleRefresh() async {
    final auth = context.read<AuthState>();
    setState(() {
      _loadedForKey = null;
    });
    _ensureLoaded(auth.isLoggedIn, auth.token);
    await _ordersFuture;
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final isAr = context.watch<LanguageState>().isArabic;
    _ensureLoaded(auth.isLoggedIn, auth.token);

    if (!auth.isLoggedIn) {
      return Scaffold(
        appBar: AppBar(title: Text(tr(context, 'my_orders'))),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Icon(Icons.inventory_2_outlined, size: 40, color: LeapPalette.of(context).muted),
              const SizedBox(height: 12),
              Text(
                tr(context, 'login_to_see_orders'),
                textAlign: TextAlign.center,
                style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 13),
              ),
              const SizedBox(height: 16),
              ElevatedButton(onPressed: () => context.push('/login'), child: Text(tr(context, 'log_in'))),
              const SizedBox(height: 28),
              const Divider(),
              const SizedBox(height: 12),
              // Real guest order lookup (new) -- see this class's own
              // header comment for the full real gap this closes,
              // mirroring the exact same real pattern already
              // established for Returns.
              Text(tr(context, 'track_an_order'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              const SizedBox(height: 8),
              Text(tr(context, 'track_order_hint'), style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5)),
              const SizedBox(height: 16),
              TextField(controller: _lookupIdController, decoration: InputDecoration(labelText: tr(context, 'order_id_label'))),
              const SizedBox(height: 12),
              TextField(controller: _lookupEmailController, keyboardType: TextInputType.emailAddress, decoration: InputDecoration(labelText: tr(context, 'email_label'))),
              const SizedBox(height: 12),
              OutlinedButton(onPressed: _trackOrder, child: Text(tr(context, 'track'))),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, 'my_orders'))),
      body: SlideInScope(child: Column(
        children: [
          // the tabs: 8 above them, and 8 down to the first box (no line under them)
          SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              children: kOrderTabs.map((t) {
                final selected = _selectedTab == t.key;
                final label = tr(context, t.labelKey);
                final palette = LeapPalette.of(context);
                return SlideIn(index: kOrderTabs.indexOf(t), child: Padding(
                  padding: const EdgeInsetsDirectional.only(end: 6),
                  child: InkWell(
                    onTap: () => _selectTab(t.key),
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),      // hugs its words, so all the tabs fit
                      decoration: selected ? Premium.goldRaised(radius: 20) : Premium.pill(context),
                      child: Text(
                        label,
                        style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: selected ? palette.onSignal : palette.ink),
                      ),
                    ),
                  ),
                ));
              }).toList(),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _handleRefresh,
              child: FutureBuilder<List<dynamic>>(
                future: _ordersFuture,
                builder: (context, snapshot) {
                  final palette = LeapPalette.of(context);
                  if (snapshot.connectionState == ConnectionState.waiting && !snapshot.hasData) {
                    return const ListSkeleton();
                  }
                  if (snapshot.hasError) {
                    return ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 80),
                          child: Center(child: Text('${tr(context, 'could_not_load_orders')} ${snapshot.error}', style: TextStyle(color: palette.muted))),
                        ),
                      ],
                    );
                  }
                  final orders = snapshot.data ?? [];
                  if (orders.isEmpty) {
                    return ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 80),
                          child: Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(tr(context, 'no_orders_yet'), style: TextStyle(color: palette.muted)),
                                const SizedBox(height: 16),
                                ElevatedButton(
                                  onPressed: () => context.go('/home'),
                                  child: Text(tr(context, 'browse_products')),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    );
                  }
                  // Real, honestly-computed stat (new) -- matches the
                  // real Stitch reference's own "stats bento" concept,
                  // but only for the one stat genuinely computable from
                  // real, already-loaded order data. The reference's
                  // other two stats ("Pending Reviews", "Lifetime
                  // Parts") are deliberately NOT shown here -- neither
                  // a review-eligibility count nor a lifetime item
                  // count is available from this real data without
                  // fabricating a number.
                  final activeShipments = orders.where((o) {
                    final status = ((o as Map<String, dynamic>)['displayStatus'] as String?) ?? (o['status'] as String);
                    return status == 'shipped' || status == 'to_ship' || status == 'processing';
                  }).length;
                  // the summary and the orders slide in again on every tab (All, To ship, Shipped, Delivered, Returns)
                  return SlideInScope(key: ValueKey(_selectedTab), child: ListView.separated(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    itemCount: orders.length + (_selectedTab == 'all' ? 1 : 0),
                    separatorBuilder: (_, __) => const SizedBox(height: 8),       // every gap on this page is 8
                    itemBuilder: (context, i) => SlideIn(index: i, child: PressDown(child: Builder(builder: (context) {
                      if (_selectedTab == 'all' && i == 0) {
                        // the two summary tiles: the same size, as short as their content, 8 apart (the same gap as every box on this page)
                        Widget tile(String label, Widget value) => Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                              decoration: Premium.card(context, radius: 12),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(label, textAlign: TextAlign.center, maxLines: 2, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: palette.signalDark, letterSpacing: 0.5)),
                                  const SizedBox(height: 2),
                                  FittedBox(fit: BoxFit.scaleDown, child: value),
                                ],
                              ),
                            );
                        final valueStyle = TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: palette.ink);
                        return IntrinsicHeight(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Expanded(child: tile(tr(context, 'active_shipments').toUpperCase(), _AnimatedCountText(target: activeShipments, style: valueStyle))),
                              if (_spendSummaryFuture != null) ...[
                                const SizedBox(width: 8),
                                Expanded(
                                  child: FutureBuilder<Map<String, dynamic>>(
                                    future: _spendSummaryFuture,
                                    builder: (context, snapshot) {
                                      final summary = snapshot.data;
                                      final year = summary?['year'] ?? DateTime.now().year;
                                      final label = isAr ? '${tr(context, 'annual_spend_label')} $year' : '$year ${tr(context, 'annual_spend_label')}';
                                      // while it loads (or if it cannot): the same tile with a dash, so both tiles keep the same size
                                      if (summary == null) return tile(label, Text('—', style: valueStyle));
                                      final usdTotal = (summary['totalSpent'] as num).toDouble();
                                      final currency = context.watch<CurrencyState>();
                                      final converted = currency.convert(usdTotal);
                                      final displayCurrencyCode = converted != null ? currency.currencyCode : 'USD';
                                      return tile(
                                        label,
                                        _AnimatedCountText(target: (converted ?? usdTotal).round(), formatter: (v) => formatAmount(context, v.toDouble(), displayCurrencyCode), style: valueStyle),
                                      );
                                    },
                                  ),
                                ),
                              ],
                            ],
                          ),
                        );
                      }
                      final o = orders[i - (_selectedTab == 'all' ? 1 : 0)] as Map<String, dynamic>;
                      // displayStatus is the REAL, computed status (see the
                      // backend order module) -- the raw `status` field is
                      // frozen at 'to_ship' forever and never reflects
                      // actual real progress, so it is deliberately NOT
                      // used for display here.
                      final displayStatus = buyerFacingStatus((o['displayStatus'] as String?) ?? (o['status'] as String));
                      // the premium card (A + C): navy header, the parts' photos, the total and the progress; no seller names
                      return _OrderCard(order: o, status: displayStatus);
                    }))),
                  ));
                },
              ),
            ),
          ),
        ],
      )),
    );
  }
}

/// A premium order card (confirmed with the person via mockup, A + C, kept as short as it can be): a navy header with the order number, the date and the
/// status; under it up to 3 photos of the parts ("+2 more"), the total in gold with the number of parts, and a 4-step progress bar (gold; green once
/// delivered). The whole card opens the order. No seller names.
class _OrderCard extends StatelessWidget {
  final Map<String, dynamic> order;
  final String status;
  const _OrderCard({required this.order, required this.status});

  static const _stages = ['pending', 'preparing', 'shipped', 'delivered'];
  static const _monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  static const _monthsAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  Widget _thumb(String? url, LeapPalette p) => Container(
        width: 34,
        height: 34,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: p.chalk,
          borderRadius: BorderRadius.circular(9),
          border: Border.all(color: p.card, width: 2),
          boxShadow: const [BoxShadow(color: Color(0x260B3146), blurRadius: 6, offset: Offset(0, 2))],
        ),
        child: url == null || url.isEmpty
            ? Icon(Icons.settings_outlined, size: 16, color: p.muted)
            : CachedNetworkImage(imageUrl: ApiClient.resolveMediaUrl(url), fit: BoxFit.cover, errorWidget: (context, u, e) => Icon(Icons.settings_outlined, size: 16, color: p.muted)),
      );

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final isAr = context.watch<LanguageState>().isArabic;
    final o = order;
    final delivered = status == 'delivered';
    final cancelled = status == 'cancelled';
    final step = _stages.indexOf(status); // -1: cancelled (no bar)
    final photos = ((o['photos'] as List?) ?? const []).map((x) => x as String?).toList();
    final lineCount = (o['lineCount'] as num?)?.toInt() ?? photos.length;
    final itemCount = (o['itemCount'] as num?)?.toInt() ?? 0;
    final more = lineCount - photos.length;
    final placed = DateTime.tryParse('${o['placedAt']}')?.toLocal();
    final date = placed == null ? null : '${placed.day} ${(isAr ? _monthsAr : _monthsEn)[placed.month - 1]} ${placed.year}';
    final pill = cancelled
        ? const [Color(0xFFEF5350), Color(0xFFC62828)]
        : delivered
            ? const [Color(0xFF34C785), Color(0xFF0F6B49)]
            : const [Color(0xFFFFD567), Color(0xFFE39F0C)];
    final bar = delivered ? const [Color(0xFF34C785), Color(0xFF0F6B49)] : const [Color(0xFFFFD567), Color(0xFFE39F0C)];
    return Container(
      // no gap of its own: the list puts 8 between the boxes
      clipBehavior: Clip.antiAlias,
      decoration: Premium.card(context, radius: 14),
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: () => context.push('/orders/${o['id']}'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // the navy header: number, date, status
              Container(
                padding: const EdgeInsetsDirectional.fromSTEB(12, 7, 10, 7),
                decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0B3146), Color(0xFF215A78)])),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${o['id']}', textDirection: TextDirection.ltr, style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w800, fontSize: 13, letterSpacing: 0.5, color: Colors.white)),
                          if (date != null) Text(date, style: const TextStyle(color: Color(0xFFF9D77A), fontSize: 10.5)),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                      decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: pill)),
                      child: Text(
                        trStatus(context, status).toUpperCase(),
                        style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w900, letterSpacing: 0.3, color: cancelled || delivered ? Colors.white : const Color(0xFF0B3146)),
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsetsDirectional.fromSTEB(12, 8, 6, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        for (var k = 0; k < photos.length; k++)
                          Align(widthFactor: k < photos.length - 1 ? 0.78 : 1, alignment: AlignmentDirectional.centerStart, child: _thumb(photos[k], palette)),
                        if (more > 0)
                          Padding(
                            padding: const EdgeInsetsDirectional.only(start: 6),
                            child: Text('+$more ${isAr ? 'أخرى' : 'more'}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: palette.muted)),
                          ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: AlignmentDirectional.centerEnd,
                                child: Text(formatPrice(context, (o['total'] as num).toDouble()), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: Color(0xFFC98A00))),
                              ),
                              if (itemCount > 0)
                                Text(isAr ? '$itemCount قطع' : '$itemCount ${itemCount == 1 ? 'part' : 'parts'}', style: TextStyle(fontSize: 10.5, color: palette.muted)),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right, color: Color(0xFFC98A00)),
                      ],
                    ),
                    // the 4 steps: placed, preparing, shipped, delivered (the status pill above names the current one)
                    if (!cancelled) ...[
                      const SizedBox(height: 7),
                      Padding(
                        padding: const EdgeInsetsDirectional.only(end: 6),
                        child: Row(
                          children: [
                            for (var k = 0; k < 4; k++) ...[
                              if (k > 0) const SizedBox(width: 4),
                              Expanded(
                                child: Container(
                                  height: 4,
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(2),
                                    color: k <= step ? null : palette.line,
                                    gradient: k <= step ? LinearGradient(colors: bar) : null,
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AnimatedCountText extends StatelessWidget {
  final int target;
  final String Function(int)? formatter;
  final String prefix;
  final TextStyle style;
  const _AnimatedCountText({required this.target, required this.style, this.prefix = '', this.formatter});

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: target.toDouble()),
      duration: const Duration(milliseconds: 1500),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) => FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        // Real, confirmed -- prefers the real formatter callback
        // (full currency-aware formatting, applied fresh to each
        // intermediate animation frame) when provided, falling back
        // to the older plain prefix+round() for the one remaining
        // real caller (Active Shipments) that isn't a real currency
        // value at all.
        child: Text(formatter != null ? formatter!(value.round()) : '$prefix${value.round()}', style: style, maxLines: 1, softWrap: false),
      ),
    );
  }
}
