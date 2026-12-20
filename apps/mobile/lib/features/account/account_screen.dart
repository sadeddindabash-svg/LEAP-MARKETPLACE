import 'dart:async';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:image_picker/image_picker.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../core/currency_state.dart';
import '../../core/config/app_config.dart';
import '../../core/app_lock_state.dart';
import '../../core/push_state.dart';
import '../../core/theme_state.dart';
import '../../widgets/sun_moon_switch.dart';
import '../../widgets/theme_reveal.dart';
import '../../widgets/slide_in.dart';
import '../../widgets/premium.dart';
import '../../services/api_client.dart';
import 'loyalty_card.dart';
import '../../core/api_error_text.dart';
import '../../core/visit_counter.dart';      // patch-visitors
import '../quotations/quotations_screens.dart';
import '../../services/quotations_api.dart';      // patch-account-numbers: how many quotations are still valid
import 'site_pages.dart';
import '../../widgets/info_dot.dart';      // patch-info-dots
import 'package:url_launcher/url_launcher.dart';      // patch-sell-on-leap

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  int _unreadCount = 0;
  // Real, honestly-computed profile stats (new) -- matches the real
  // Stitch reference's own stats bento concept, but only for the
  // three counts genuinely computable from real data (each fetched
  // fresh here). The reference's fourth stat, "Points," is
  // deliberately NOT shown -- no loyalty-points system exists
  // anywhere in the real backend (Referrals tracks a real reward
  // count, not points, and that's a separate real concept already
  // shown on its own real screen).
  int? _vehicleCount;
  int? _orderCount;
  int? _wishlistCount;
  // patch-account-design-a: how many orders are in the To ship / Shipped / Returns tabs now, for the numbers on the My orders card
  Map<String, int> _orderCounts = const {};
  // patch-account-numbers: a number on every tile that has something to count (hidden when 0)
  Map<String, int> _more = const {};

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _loadUnreadCount();
    _loadStats();
    _loadOrderCounts();
    _loadMore();      // patch-account-numbers
    // Real push registration (new) -- covers the "already logged in,
    // reopening the app" case (the login screen's own call covers a
    // fresh login). Safe to call every time this screen loads: has
    // its own internal one-time guard, and does nothing at all
    // without a real logged-in session (see PushState's own header
    // comment).
    PushState.initialize(context);
  }

  Future<void> _loadUnreadCount() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    try {
      final count = await ApiClient().fetchUnreadNotificationCount(token, lang: context.read<LanguageState>().language);
      if (mounted) setState(() => _unreadCount = count);
    } catch (_) {} // non-critical -- the badge just stays at 0 rather than breaking the page
  }

  // patch-account-design-a: one read per tab, with the same filter the Orders screen uses, so the numbers match its tabs.
  Future<void> _loadOrderCounts() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    try {
      const keys = ['to_ship', 'shipped', 'returns'];
      final lists = await Future.wait(keys.map((k) => ApiClient().fetchMyOrders(token, status: k)));
      if (mounted) setState(() => _orderCounts = {for (var i = 0; i < keys.length; i++) keys[i]: lists[i].length});
    } catch (_) {} // non-critical -- the numbers just stay off rather than breaking the page
  }

  // patch-account-numbers: saved searches, addresses, VALID quotations (not expired, not ordered), return cases still open, friends who
  // joined with your code. Each one alone: one that fails just shows no number.
  Future<void> _loadMore() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    final lang = context.read<LanguageState>().language;
    Future<int?> count(Future<int> Function() f) async { try { return await f(); } catch (_) { return null; } }
    final r = await Future.wait([
      count(() async => (await ApiClient().fetchSavedSearches(token)).length),
      count(() async => (await ApiClient().fetchMyAddresses(token)).length),
      count(() async => (await QuotationsApi().mine(token, lang)).where((q) => (q as Map<String, dynamic>)['state'] == 'open').length),
      count(() async => (await ApiClient().fetchMyReturnCases(token)).where((c) => !const ['completed', 'rejected', 'cancelled', 'canceled', 'closed'].contains((c as Map<String, dynamic>)['status'])).length),
      count(() async => (await ApiClient().fetchReferralHistory(token)).length),
      count(() async => (await ApiClient().fetchMyOrders(token, status: 'delivered')).length),
    ]);
    const keys = ['saved', 'addresses', 'quotations', 'myReturns', 'referrals', 'delivered'];
    if (mounted) setState(() => _more = {for (var i = 0; i < keys.length; i++) if (r[i] != null) keys[i]: r[i]!});
  }

  /// patch-account-numbers: open a tile's screen, and read the numbers again when the person comes back.
  void _open(String path) => context.push(path).then((_) { if (mounted) { _loadStats(); _loadOrderCounts(); _loadMore(); _loadUnreadCount(); } });

  Future<void> _loadStats() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    try {
      final results = await Future.wait([
        ApiClient().fetchMyGarage(token),
        ApiClient().fetchMyOrders(token),
        ApiClient().fetchWishlist(token),
      ]);
      if (mounted) {
        setState(() {
          _vehicleCount = (results[0] as List).length;
          _orderCount = (results[1] as List).length;
          _wishlistCount = (results[2] as List).length;
        });
      }
    } catch (_) {} // non-critical -- stats just stay hidden rather than breaking the page
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    // every part of the screen slides in, one after another from the top (idea B)
    var seq = 0;
    Widget slide(String key, Widget child) => SlideIn(key: ValueKey('account-$key'), index: seq++, child: child);

    // patch-account-design-a (design A, chosen by the person on the canvas): the old one-per-row list is now three cards of icon tiles:
    // the quick ones, My orders with its status counts, and Services. Each tile opens the same screen its row opened before.
    final isAr = context.watch<LanguageState>().isArabic;
    final quickTiles = [
      _AcctTile(Icons.directions_car_outlined, tr(context, 'my_garage'), () => _open('/garage'), badge: _vehicleCount ?? 0),      // patch-account-numbers
      _AcctTile(Icons.favorite_border, tr(context, 'wishlist'), () => _open('/wishlist'), badge: _wishlistCount ?? 0),
      _AcctTile(Icons.bookmark_border, tr(context, 'saved_searches'), () => _open('/saved-searches'), badge: _more['saved'] ?? 0),
      _AcctTile(Icons.location_on_outlined, tr(context, 'addresses'), () => _open('/addresses'), badge: _more['addresses'] ?? 0),
    ];
    // The same tabs as the Orders screen (kOrderTabs): a tap opens Orders on that tab. The number is how many orders are in it now.
    final orderTiles = [
      _AcctTile(Icons.inventory_2_outlined, tr(context, 'status_to_ship'), () => context.go('/orders?tab=to_ship'), badge: _orderCounts['to_ship'] ?? 0),
      _AcctTile(Icons.local_shipping_outlined, tr(context, 'status_shipped'), () => context.go('/orders?tab=shipped'), badge: _orderCounts['shipped'] ?? 0),
      _AcctTile(Icons.check_circle_outline, tr(context, 'status_delivered'), () => context.go('/orders?tab=delivered'), badge: _more['delivered'] ?? 0),      // patch-account-numbers
      _AcctTile(Icons.assignment_return_outlined, tr(context, 'status_returns'), () => context.go('/orders?tab=returns'), badge: _orderCounts['returns'] ?? 0),
    ];
    final serviceTiles = [
      _AcctTile(Icons.description_outlined, qtr(context, 'my_quotations'), () => _open('/quotations'), badge: _more['quotations'] ?? 0),      // patch-account-numbers: valid ones only
      _AcctTile(Icons.assignment_return_outlined, tr(context, 'my_returns'), () => _open('/returns'), badge: _more['myReturns'] ?? 0),
      _AcctTile(Icons.card_giftcard_outlined, tr(context, 'referrals'), () => _open('/referrals'), badge: _more['referrals'] ?? 0),
      _AcctTile(Icons.notifications_none, tr(context, 'notifications'), () => _open('/notifications'), badge: _unreadCount, tone: _Tone.alert),
      _AcctTile(Icons.bug_report_outlined, tr(context, 'report_bug_title'), () => context.push('/report-bug')),
      _AcctTile(Icons.alternate_email, tr(context, 'change_email'), () => context.push('/account/change-email')),
      _AcctTile(Icons.shield_outlined, tr(context, 'two_factor_auth_label'), () => _open('/account/two-factor'),      // patch-account-numbers: On (green) / Off (grey)
          text: (auth.user?['twoFactorEnabled'] as bool? ?? false) ? (isAr ? 'مفعّل' : 'On') : (isAr ? 'متوقف' : 'Off'),
          tone: (auth.user?['twoFactorEnabled'] as bool? ?? false) ? _Tone.on : _Tone.off),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(tr(context, 'account')),
        actions: [
          // Real, compact language dropdown (new), moved here beside
          // the notification bell per request -- was previously a
          // full section further down this same screen; that section
          // below is now removed to avoid showing the same real
          // choice twice.
          PopupMenuButton<String>(
            tooltip: tr(context, 'language'),
            icon: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(context.watch<LanguageState>().isArabic ? 'AR' : 'EN', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                const Icon(Icons.arrow_drop_down, size: 18),
              ],
            ),
            onSelected: (lang) => context.read<LanguageState>().setLanguage(lang),
            itemBuilder: (context) => [
              const PopupMenuItem(value: 'en', child: Text('English')),
              const PopupMenuItem(value: 'ar', child: Text('العربية')),
            ],
          ),
          PopupMenuButton<String?>(
            tooltip: trRead(context, 'currency'),
            icon: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(context.watch<CurrencyState>().currencyCode, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                const Icon(Icons.arrow_drop_down, size: 18),
              ],
            ),
            onSelected: (code) async {
              final currency = context.read<CurrencyState>();
              await currency.setCurrencyCode(code);
              if (code != null && code != 'USD' && !currency.hasConversion && context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(trRead(context, 'currency_rate_unavailable'))));
              }
            },
            itemBuilder: (context) {
              // patch-countries-currencies: the currencies switched on in the admin (they have a rate); before the rates arrive, the old list
              final fromAdmin = context.read<CurrencyState>().availableCurrencies;
              final allCodes = fromAdmin.isNotEmpty ? List<String>.from(fromAdmin.toSet()) : List<String>.from(AppConfig.launchMarkets.map((m) => m.currencyCode).where((c) => c != 'USD').toSet());
              // Real, confirmed fixed order for these 8, requested
              // directly -- everything else falls back to the
              // original alphabetical order.
              const priorityOrder = ['EUR', 'SAR', 'AED', 'GBP', 'JOD', 'BHD', 'QAR', 'KWD'];
              final priority = priorityOrder.where(allCodes.contains).toList();
              final rest = allCodes.where((c) => !priorityOrder.contains(c)).toList()..sort();
              final orderedCodes = [...priority, ...rest];
              return [
                PopupMenuItem(value: null, child: Text(trRead(context, 'currency_automatic'))),
                const PopupMenuDivider(),
                PopupMenuItem(value: 'USD', child: Text('${currencyFlags['USD']} USD')),
                ...orderedCodes.map((code) => PopupMenuItem(value: code, child: Text('${currencyFlags[code] ?? ''} $code'))),
              ];
            },
          ),
          if (auth.isLoggedIn)
            Stack(
              children: [
                IconButton(
                  icon: const Icon(Icons.notifications_none),
                  tooltip: tr(context, 'notifications'),
                  onPressed: () => context.push('/notifications').then((_) => _loadUnreadCount()),
                ),
                if (_unreadCount > 0)
                  Positioned(
                    right: 6,
                    top: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                      decoration: BoxDecoration(color: LeapPalette.of(context).signal, borderRadius: BorderRadius.circular(8)),
                      constraints: const BoxConstraints(minWidth: 16),
                      child: Text(
                        _unreadCount > 9 ? '9+' : '$_unreadCount',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: LeapPalette.of(context).onSignal, fontSize: 10, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
              ],
            ),
        ],
      ),
      body: SlideInScope(child: ListView(
        children: [
          if (auth.isLoading)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (auth.isLoggedIn)
            slide('header', Padding(padding: const EdgeInsets.fromLTRB(16, 6, 16, 6), child: _LoggedInHeader(user: auth.user!)))
          else
            slide('header', PremiumBox(radius: 18, child: _LoggedOutHeader())),
          // patch-account-design-a: under the header, the tier card, then the three cards of tiles (design A).
          if (auth.isLoggedIn) slide('tier', const LoyaltyCard()),
          slide('sell', const _SellOnLeapCard()),      // patch-sell-on-leap: open a shop on the supplier portal
          slide('quick', _AcctCard(tiles: quickTiles)),
          // patch-account-compact: no titles; 4 tiles to a line, and the orders card ends with "All orders" across its foot
          slide('orders', _AcctCard(
            tiles: orderTiles,
            more: isAr ? 'كل الطلبات' : 'All orders',
            onMore: () => context.go('/orders'),
          )),
          slide('services', _AcctCard(tiles: serviceTiles)),
          if (auth.isLoggedIn) slide('about-you', const PremiumBox(margin: EdgeInsets.fromLTRB(16, 0, 16, 6), child: _AboutYouSection())),      // patch-visitors
          slide('appearance', const PremiumBox(margin: EdgeInsets.fromLTRB(16, 0, 16, 6), child: _ThemeSection())),
          if (auth.isLoggedIn) slide('app-lock', const _AppLockSection()),
          if (auth.isLoggedIn)
            slide('log-out', PremiumBox(child: ListTile(
              leading: Icon(Icons.logout, color: LeapPalette.of(context).muted),
              title: Text(tr(context, 'log_out')),
              onTap: () => context.read<AuthState>().logout(),
            ))),
          if (auth.isLoggedIn)
            slide('delete', PremiumBox(child: ListTile(
              leading: const Icon(Icons.delete_forever_outlined, color: Colors.red),
              title: Text(tr(context, 'delete_account_label'), style: const TextStyle(color: Colors.red)),
              onTap: () => context.push('/account/delete'),      // patch-account-delete-steps (was two pop-ups: _confirmDeleteAccount)
            ))),
          slide('footer', const SiteFooterSection()),      // the website footer: Help, Useful links, social media, copyright (admin Settings)
        ],
      )),
    );
  }

  Future<void> _confirmDeleteAccount(BuildContext context) async {
    final confirmedIntent = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(tr(context, 'delete_account_confirm_title')),
        content: Text(tr(context, 'delete_account_confirm_body')),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(tr(context, 'cancel'))),
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(tr(context, 'continue_label'), style: const TextStyle(color: Colors.red))),
        ],
      ),
    );
    if (confirmedIntent != true || !context.mounted) return;

    final passwordController = TextEditingController();
    String? errorMessage;
    final confirmedWithPassword = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: Text(tr(context, 'confirm_password_title')),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: passwordController, obscureText: true, decoration: InputDecoration(labelText: tr(context, 'password_field'))),
              if (errorMessage != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(errorMessage!, style: const TextStyle(color: Colors.red, fontSize: 12))),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(tr(context, 'cancel'))),
            TextButton(
              onPressed: () async {
                if (passwordController.text.isEmpty) return;
                try {
                  final auth = dialogContext.read<AuthState>();
                  await ApiClient().deleteAccount(auth.token!, passwordController.text);
                  if (dialogContext.mounted) Navigator.of(dialogContext).pop(true);
                } on ApiException catch (e) {
                  // Real, honest, narrow mapping: the backend itself
                  // only ever returns this exact English string here
                  // (services/api/src/modules/auth/routes.js) --
                  // translating it client-side for this one known
                  // case, not a general backend-message translation
                  // solution.
                  setDialogState(() => errorMessage = e.message == 'Incorrect password' ? tr(context, 'incorrect_password_error') : e.message);
                }
              },
              child: Text(tr(context, 'delete'), style: const TextStyle(color: Colors.red)),
            ),
          ],
        ),
      ),
    );
    if (confirmedWithPassword == true && context.mounted) {
      // Real logout after real success -- this session's own token is
      // now for a real, already-anonymized account.
      context.read<AuthState>().logout();
    }
  }
}

/// One tile of the Account cards (patch-account-design-a): an icon, its name under it, and a gold number when there is one.
class _AcctTile {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final int badge;
  final String? text;      // patch-account-numbers: a word instead of a number (two-factor: On / Off)
  final _Tone tone;
  const _AcctTile(this.icon, this.label, this.onTap, {this.badge = 0, this.text, this.tone = _Tone.normal});
}

/// patch-account-numbers: the badge's colour: normal (as before), alert (red: unread notifications), on (green), off (grey).
enum _Tone { normal, alert, on, off }

/// A white card of tiles, four to a row, with an optional title and an "All" link at the end of the title (patch-account-design-a).
class _AcctCard extends StatelessWidget {
  final String? title;
  final String? action;
  final VoidCallback? onAction;
  final List<_AcctTile> tiles;
  // patch-account-compact: a link across the foot of the card, under a thin line (e.g. "All orders")
  final String? more;
  final VoidCallback? onMore;
  const _AcctCard({this.title, this.action, this.onAction, required this.tiles, this.more, this.onMore});

  static const _columns = 4;

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final rows = <Widget>[];
    for (var i = 0; i < tiles.length; i += _columns) {
      final end = i + _columns < tiles.length ? i + _columns : tiles.length;
      final row = tiles.sublist(i, end);
      rows.add(Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final t in row) Expanded(child: _AcctTileView(tile: t)),
          for (var k = row.length; k < _columns; k++) const Expanded(child: SizedBox()),
        ],
      ));
      if (end < tiles.length) rows.add(const SizedBox(height: 2));
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
      child: Container(
        decoration: Premium.card(context, radius: 16),
        padding: const EdgeInsets.fromLTRB(4, 8, 4, 6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (title != null)
              Padding(
                padding: const EdgeInsetsDirectional.fromSTEB(8, 0, 4, 8),
                child: Row(
                  children: [
                    Expanded(child: Text(title!, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: palette.ink))),
                    if (action != null)
                      InkWell(
                        borderRadius: BorderRadius.circular(8),
                        onTap: onAction,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(action!, style: TextStyle(fontSize: 13, color: palette.muted)),
                              Icon(Icons.chevron_right, size: 16, color: palette.muted),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ...rows,
            if (more != null)
              InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: onMore,
                child: Container(
                  margin: const EdgeInsets.fromLTRB(10, 4, 10, 0),
                  padding: const EdgeInsets.only(top: 6, bottom: 2),
                  decoration: BoxDecoration(border: Border(top: BorderSide(color: palette.line))),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(more!, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: palette.muted)),
                      Icon(Icons.chevron_right, size: 16, color: palette.muted),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _AcctTileView extends StatelessWidget {
  final _AcctTile tile;
  const _AcctTileView({required this.tile});

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    // the same gold icon square as the old rows: solid gold in light mode, a gold tint in dark mode
    final square = Container(
      width: 34,
      height: 34,
      decoration: isDark
          ? BoxDecoration(color: palette.signal.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10))
          : Premium.goldRaised(radius: 10),
      child: Icon(tile.icon, size: 17, color: isDark ? palette.signal : palette.onSignal),
    );
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: tile.onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 2),
        child: Column(
          children: [
            tile.badge <= 0 && tile.text == null
                ? square
                : Stack(
                    clipBehavior: Clip.none,
                    children: [
                      square,
                      PositionedDirectional(
                        top: -5,
                        end: -7,
                        child: Container(
                          constraints: const BoxConstraints(minWidth: 18),
                          height: 18,
                          padding: const EdgeInsets.symmetric(horizontal: 5),
                          decoration: BoxDecoration(
                            color: switch (tile.tone) { _Tone.alert => const Color(0xFFE5484D), _Tone.on => const Color(0xFF1E9D6B), _Tone.off => const Color(0xFF6B7A86), _Tone.normal => palette.ink },      // patch-account-numbers
                            borderRadius: BorderRadius.circular(9),
                            border: Border.all(color: palette.card, width: 2),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            tile.text ?? (tile.badge > 99 ? '99+' : '${tile.badge}'),
                            style: TextStyle(color: tile.tone == _Tone.normal ? palette.card : Colors.white, fontSize: 10, fontWeight: FontWeight.w800, height: 1),
                          ),
                        ),
                      ),
                    ],
                  ),
            const SizedBox(height: 4),
            Text(
              tile.label,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 11.5, height: 1.2, color: palette.ink),
            ),
          ],
        ),
      ),
    );
  }
}

/// One row of the account list: it slides in with the rest of the screen (see SlideIn in widgets/slide_in.dart).
class _SlideInRow extends StatelessWidget {
  final int index;
  final Widget child;
  const _SlideInRow({required this.index, required this.child});

  @override
  Widget build(BuildContext context) => SlideIn(index: index, child: PressDown(child: child));
}

class _ProfileStat extends StatefulWidget {
  final int value;
  final String label;
  final int index;
  const _ProfileStat({required this.value, required this.label, required this.index});

  @override
  State<_ProfileStat> createState() => _ProfileStatState();
}

class _ProfileStatState extends State<_ProfileStat> {
  int _displayValue = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startCountUp();
  }

  // Real, confirmed timing (approved directly against a real rendered
  // mockup before building this): each card starts counting 450ms
  // after the previous one (index * 450ms), then ticks up one integer
  // at a time every 90ms until it reaches its real target value. Runs
  // once per real screen load -- didChangeDependencies re-fetches the
  // real counts and this widget rebuilds fresh each time the Account
  // tab is opened, so the animation genuinely replays every visit.
  void _startCountUp() {
    _timer?.cancel();
    final target = widget.value;
    if (target <= 0) {
      Future.delayed(Duration(milliseconds: widget.index * 450), () {
        if (mounted) setState(() => _displayValue = target);
      });
      return;
    }
    Future.delayed(Duration(milliseconds: widget.index * 450), () {
      if (!mounted) return;
      var current = 0;
      _timer = Timer.periodic(const Duration(milliseconds: 90), (timer) {
        if (!mounted) {
          timer.cancel();
          return;
        }
        current++;
        setState(() => _displayValue = current > target ? target : current);
        if (current >= target) timer.cancel();
      });
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 14),
      decoration: Premium.card(context, radius: 12),
      child: Column(
        children: [
          Text('$_displayValue', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: palette.signal)),
          const SizedBox(height: 2),
          Text(widget.label.toUpperCase(), style: TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: palette.muted, letterSpacing: 0.5)),
        ],
      ),
    );
  }
}

class _LoggedInHeader extends StatefulWidget {
  final Map<String, dynamic> user;
  const _LoggedInHeader({required this.user});

  @override
  State<_LoggedInHeader> createState() => _LoggedInHeaderState();
}

class _LoggedInHeaderState extends State<_LoggedInHeader> {
  bool _isUploading = false;

  // patch-edit-name: a sheet with the name in a box, Save and Cancel; the server's reason shows under the box.
  Future<void> _editName() async {
    final auth = context.read<AuthState>();
    final isAr = context.read<LanguageState>().isArabic;
    final w = isAr
        ? {'title': 'تعديل الاسم', 'label': 'الاسم', 'save': 'حفظ', 'cancel': 'إلغاء', 'short': 'يجب أن يكون الاسم حرفين على الأقل.', 'long': 'يمكن أن يكون الاسم 60 حرفاً كحد أقصى.', 'invalid': 'استخدم حروفاً فقط لاسمك، وليس بريداً أو رابطاً.', 'failed': 'تعذر حفظ الاسم. حاول مرة أخرى.', 'saved': 'تم حفظ الاسم'}
        : {'title': 'Edit name', 'label': 'Name', 'save': 'Save', 'cancel': 'Cancel', 'short': 'Your name must be at least 2 characters.', 'long': 'Your name can be at most 60 characters.', 'invalid': 'Use letters only for your name, not an email or a link.', 'failed': 'Could not save your name. Please try again.', 'saved': 'Name saved'};
    final controller = TextEditingController(text: (widget.user['name'] as String?) ?? '');
    final messenger = ScaffoldMessenger.of(context);
    String? error;
    bool saving = false;
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (sheetContext, setSheet) {
          Future<void> save() async {
            final value = controller.text.replaceAll(RegExp(r'\s+'), ' ').trim();
            if (value.length < 2) { setSheet(() => error = w['short']); return; }
            if (value.length > 60) { setSheet(() => error = w['long']); return; }
            setSheet(() { saving = true; error = null; });
            try {
              await ApiClient().updateName(auth.token!, value);
              final updatedUser = await ApiClient().getCurrentUser(auth.token!);
              await auth.updateSession(auth.token!, updatedUser);
              if (sheetContext.mounted) Navigator.of(sheetContext).pop(true);
            } on ApiException catch (e) {
              setSheet(() {
                saving = false;
                error = e.code == 'name_too_short' ? w['short'] : e.code == 'name_too_long' ? w['long'] : e.code == 'name_invalid' ? w['invalid'] : w['failed'];
              });
            } catch (_) {
              setSheet(() { saving = false; error = w['failed']; });
            }
          }
          return Padding(
            padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(sheetContext).viewInsets.bottom),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(w['title']!, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                const SizedBox(height: 14),
                TextField(
                  controller: controller,
                  autofocus: true,
                  maxLength: 60,
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.done,
                  onSubmitted: (_) => saving ? null : save(),
                  decoration: InputDecoration(labelText: w['label'], errorText: error),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: OutlinedButton(onPressed: saving ? null : () => Navigator.of(sheetContext).pop(false), child: Text(w['cancel']!))),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: saving ? null : save,
                        child: saving ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(w['save']!),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
    if (saved == true) messenger.showSnackBar(SnackBar(content: Text(w['saved']!)));
  }

  Future<void> _changePhoto() async {
    final picked = await ImagePicker().pickImage(source: ImageSource.gallery, imageQuality: 85);
    if (picked == null || !mounted) return;
    final auth = context.read<AuthState>();
    setState(() => _isUploading = true);
    try {
      final url = await ApiClient().uploadAvatarPhoto(auth.token!, picked);
      await ApiClient().updateAvatar(auth.token!, url);
      final updatedUser = await ApiClient().getCurrentUser(auth.token!);
      await auth.updateSession(auth.token!, updatedUser);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e is ApiException ? apiErrorText(context, e) : tr(context, 'could_not_update_photo'))));
    } finally {
      if (mounted) setState(() => _isUploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.user;
    final name = (user['name'] as String?) ?? (user['email'] as String);
    final palette = LeapPalette.of(context);
    final avatarUrl = user['avatarUrl'] as String?;
    return Container(
      // Deliberately, always dark regardless of the active theme --
      // a real design choice matching the reference's own dark hero
      // header across both light and dark mode, not a bug. Uses a
      // proper named dark color (LeapColorsDark.background), not
      // palette.ink, which is semantically a text color being misused
      // as a background would be a real mistake.
      // the tab bar's navy, raised: a light edge, a soft shine across the top and a deep shadow
      decoration: Premium.navyRaised(radius: 18),
      foregroundDecoration: Premium.gloss(radius: 18),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),      // patch-account-top-shorter (was 20 all round)
      child: Row(
        children: [
          // Real gold accent ring (existing) matching the reference's
          // own gold-ringed avatar treatment -- now tappable to add or
          // change a real profile photo (#B).
          GestureDetector(
            onTap: _isUploading ? null : _changePhoto,
            child: Stack(
              children: [
                Container(
                  padding: const EdgeInsets.all(2),
                  decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: palette.signal, width: 2)),
                  child: CircleAvatar(
                    radius: 19,
                    backgroundColor: const Color(0xFF2A2F38),
                    backgroundImage: avatarUrl != null ? CachedNetworkImageProvider(ApiClient.resolveMediaUrl(avatarUrl)) : null,
                    child: avatarUrl == null ? const Icon(Icons.person, color: Colors.white) : null,
                  ),
                ),
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    padding: const EdgeInsets.all(2.5),
                    decoration: BoxDecoration(color: palette.signal, shape: BoxShape.circle, border: Border.all(color: const Color(0xFF0B3146), width: 1.5)),
                    child: _isUploading
                        ? SizedBox(width: 10, height: 10, child: CircularProgressIndicator(strokeWidth: 1.5, color: palette.onSignal))
                        : Icon(Icons.camera_alt, size: 10, color: palette.onSignal),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // patch-edit-name: tap the name (or the pencil) to change it
                InkWell(
                  borderRadius: BorderRadius.circular(6),
                  onTap: _editName,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Flexible(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 16))),
                      const SizedBox(width: 6),
                      Icon(Icons.edit_outlined, size: 15, color: palette.signal),
                    ],
                  ),
                ),
                const SizedBox(height: 1),
                Text(user['email'] as String, style: const TextStyle(color: Color(0xFF9AA1AC), fontSize: 12)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _LoggedOutHeader extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(tr(context, 'guest_browsing'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
          const SizedBox(height: 4),
          Text(
            tr(context, 'guest_prompt'),
            style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(onPressed: () => context.push('/login'), child: Text(tr(context, 'log_in'))),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton(onPressed: () => context.push('/signup'), child: Text(tr(context, 'sign_up'))),
              ),
            ],
          ),
        ],
      ),
    );
  }
}


// Real dark/light toggle switch (new) -- closes a real, confirmed
// gap, the single most commonly-requested item from this session's
// own suggestions list. A simple switch, per request, rather than
// separate light/dark/system buttons -- see this class's own build()
// for how it still correctly reflects the real system default for a
// first install (#26, an earlier batch) without needing a third,
// explicit "system" option in this simplified UI.
/// patch-visitors: two optional questions, gender and age range (Admin > Visitors shows them only for buyers who answered; never guessed).
class _AboutYouSection extends StatefulWidget {
  const _AboutYouSection();
  @override
  State<_AboutYouSection> createState() => _AboutYouSectionState();
}

class _AboutYouSectionState extends State<_AboutYouSection> {
  static const _ages = ['18-24', '25-34', '35-44', '45-54', '55+'];
  Map<String, String?>? _about;
  String _state = '';

  @override
  void initState() {
    super.initState();
    final token = context.read<AuthState>().token;
    if (token != null) VisitCounter.fetchAbout(token).then((a) { if (mounted && a != null) setState(() => _about = a); });
  }

  Future<void> _save(String? gender, String? ageRange) async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    setState(() { _about = {'gender': gender, 'ageRange': ageRange}; _state = 'saving'; });
    final ok = await VisitCounter.saveAbout(token, gender: gender, ageRange: ageRange);
    if (mounted) setState(() => _state = ok ? 'saved' : 'error');
  }

  @override
  Widget build(BuildContext context) {
    final a = _about;
    if (a == null) return const SizedBox.shrink();
    final muted = LeapPalette.of(context).muted;
    DropdownMenuItem<String> item(String v, String label) => DropdownMenuItem(value: v, child: Text(label));
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [      // patch-info-dots
          Flexible(child: Text(tr(context, 'about_you_title'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
          InfoDot(tr(context, 'about_you_text'), color: muted),
        ]),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: a['gender'] ?? '',
          decoration: InputDecoration(labelText: tr(context, 'about_gender'), border: const OutlineInputBorder()),
          items: [item('', tr(context, 'about_not_set')), item('male', tr(context, 'about_male')), item('female', tr(context, 'about_female')), item('prefer_not', tr(context, 'about_prefer_not'))],
          onChanged: (v) => _save(v == null || v.isEmpty ? null : v, a['ageRange']),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: a['ageRange'] ?? '',
          decoration: InputDecoration(labelText: tr(context, 'about_age'), border: const OutlineInputBorder()),
          items: [item('', tr(context, 'about_not_set')), for (final g in _ages) item(g, g.replaceAll('-', '–'))],
          onChanged: (v) => _save(a['gender'], v == null || v.isEmpty ? null : v),
        ),
        if (_state == 'saved' || _state == 'error') Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(tr(context, _state == 'saved' ? 'about_saved' : 'about_save_failed'),
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: _state == 'saved' ? const Color(0xFF0F6B49) : const Color(0xFFA12A21))),
        ),
      ]),
    );
  }
}

class _ThemeSection extends StatelessWidget {
  const _ThemeSection();

  @override
  Widget build(BuildContext context) {
    final themeState = context.watch<ThemeState>();
    // Real effective-theme check (new) -- when mode is still
    // ThemeMode.system (the real default for a first install, #26,
    // last batch), the switch needs to reflect the real, current
    // system brightness, not silently show as "off" regardless of
    // what dark/light the device is actually in right now.
    final isDarkNow = themeState.mode == ThemeMode.dark ||
        (themeState.mode == ThemeMode.system && MediaQuery.platformBrightnessOf(context) == Brightness.dark);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Row(
        children: [
          Expanded(
            child: Text(tr(context, 'appearance'), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: LeapPalette.of(context).ink)),
          ),
          Text(tr(context, isDarkNow ? 'dark_mode' : 'light_mode'), style: TextStyle(fontSize: 12.5, color: LeapPalette.of(context).muted)),
          const SizedBox(width: 8),
          // the animated sun / moon switch; the new theme spreads from it over the whole app (widgets/theme_reveal.dart)
          SunMoonSwitch(
            value: isDarkNow,
            semanticLabel: tr(context, isDarkNow ? 'dark_mode' : 'light_mode'),
            onChanged: (wantsDark, center) => ThemeReveal.switchTheme(context, wantsDark ? ThemeMode.dark : ThemeMode.light, center),
          ),
        ],
      ),
    );
  }
}

// Real biometric app lock toggle (new) -- closes a real gap: no
// optional security setting existed to lock the app behind Face ID/
// fingerprint before showing real account/order info. Only ever
// rendered at all when AppLockState.isSupported is genuinely true --
// no dead toggle shown on a real platform (like web) or a real device
// with no enrolled biometrics AND no device passcode set, where it
// couldn't do anything anyway.
class _AppLockSection extends StatelessWidget {
  const _AppLockSection();

  Future<void> _handleToggle(BuildContext context, bool wantsEnabled) async {
    final lockState = context.read<AppLockState>();
    if (wantsEnabled) {
      // Real, required authentication check before turning this ON --
      // see AppLockState.enable()'s own header comment for why.
      final success = await lockState.enable(reason: trRead(context, 'app_lock_enable_reason'));
      if (!success && context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(trRead(context, 'app_lock_enable_failed'))),
        );
      }
    } else {
      await lockState.disable();
    }
  }

  @override
  Widget build(BuildContext context) {
    final lockState = context.watch<AppLockState>();
    if (!lockState.isReady || !lockState.isSupported) return const SizedBox.shrink();

    return PremiumBox(child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(tr(context, 'app_lock_title'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                const SizedBox(height: 2),
                Text(tr(context, 'app_lock_subtitle'), style: TextStyle(fontSize: 11.5, color: LeapPalette.of(context).muted)),
              ],
            ),
          ),
          Switch(
            value: lockState.isEnabled,
            onChanged: (value) => _handleToggle(context, value),
          ),
        ],
      ),
    ));
  }
}

// patch-sell-on-leap: "Sell on Leap · Free" ("افتح متجرك في ليب · مجانًا"), a navy card at the top of Account; it opens the supplier portal in the browser.
const String _supplierPortalUrl = String.fromEnvironment('SUPPLIER_PORTAL_URL', defaultValue: 'https://supplier.leapautoparts.com/');

class _SellOnLeapCard extends StatelessWidget {
  const _SellOnLeapCard();

  @override
  Widget build(BuildContext context) {
    final isAr = context.watch<LanguageState>().isArabic;
    const gold = Color(0xFFF9B317);
    const deep = Color(0xFF07202F);
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => launchUrl(Uri.parse(_supplierPortalUrl), mode: LaunchMode.externalApplication),
          child: Ink(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              gradient: LinearGradient(colors: dark ? const [Color(0xFF123A52), Color(0xFF1A4C69)] : const [Color(0xFF0B3146), Color(0xFF13405C)]),
            ),
            child: Row(
              children: [
                Container(
                  width: 44, height: 44,
                  decoration: BoxDecoration(color: gold, borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.storefront_outlined, color: deep, size: 24),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(child: Text(isAr ? 'افتح متجرك في ليب' : 'Sell on Leap', overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800))),
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(color: gold, borderRadius: BorderRadius.circular(6)),
                            child: Text(isAr ? 'مجانًا' : 'Free', style: const TextStyle(color: deep, fontSize: 11, fontWeight: FontWeight.w900)),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(isAr ? 'افتح متجرك مجانًا وبِع قطعك على ليب' : 'Open your shop for free and sell your parts on Leap',
                          style: const TextStyle(color: Color(0xFFC9D6DE), fontSize: 12)),
                    ],
                  ),
                ),
                Icon(isAr ? Icons.chevron_left : Icons.chevron_right, color: gold),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
