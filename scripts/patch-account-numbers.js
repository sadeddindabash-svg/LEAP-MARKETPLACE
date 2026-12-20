#!/usr/bin/env node
/* patch-account-numbers (app):
 *   1. Account: a number on every tile that has something to count (hidden when 0): My Garage (cars), Wishlist, Saved searches, Addresses,
 *      Delivered (the Delivered tab), My quotations (VALID ones: not expired, not ordered), My returns (cases still open), Refer a friend
 *      (friends who joined); Notifications in red; Two-factor shows On (green) / Off (grey). The numbers are read again when you come back.
 *   2. Signing in (and the two-factor code, and signing up) goes BACK to the page you came from, now signed in (Get quotation, Add vehicle,
 *      Orders, Checkout...); only with no page behind it goes to Account.
 *   App only: build and install.
 *   node scripts/patch-account-numbers.js --write
 */
const DONE = 'Then build the app.';
const M = "patch-account-numbers";
const FILES = [
{
"path": "apps/mobile/lib/features/auth/login_screen.dart",
"edits": [
{
"old": "\n  Future<void> _submit() async {",
"new": "\n\n  // patch-account-numbers (sign-in return): after signing in, go back to the page the person came from (Get quotation, Add vehicle, Orders, Checkout...),\n  // now signed in; only when there is no page behind (the app was opened on this screen) go to Account, as before.\n  void _finish() {\n    if (!mounted) return;\n    if (context.canPop()) {\n      context.pop(true);\n    } else {\n      context.go('/account');\n    }\n  }\n\n  Future<void> _submit() async {"
},
{
"old": "        // rather than treating the account as logged in yet.\n        context.push('/login/2fa', extra: result.userId);\n        return;",
"new": "        // rather than treating the account as logged in yet.\n        final ok = await context.push<bool>('/login/2fa', extra: result.userId);      // patch-account-numbers (sign-in return): the code step says when it is done\n        if (ok == true) _finish();\n        return;"
},
{
"old": "      PushState.initialize(context);\n      context.go('/account');\n    } on ApiException catch (e) {",
"new": "      PushState.initialize(context);\n      _finish();      // patch-account-numbers (sign-in return) (was: always to /account)\n    } on ApiException catch (e) {"
},
{
"old": "            TextButton(\n              onPressed: () => context.push('/signup'),\n              child: Text(tr(context, 'no_account_signup')),",
"new": "            TextButton(\n              onPressed: () async { final ok = await context.push<bool>('/signup'); if (ok == true) _finish(); },      // patch-account-numbers (sign-in return): a new account goes back too\n              child: Text(tr(context, 'no_account_signup')),"
}
]
},
{
"path": "apps/mobile/lib/features/auth/login_two_factor_screen.dart",
"edits": [
{
"old": "        PushState.initialize(context);\n        context.go('/account');\n      }",
"new": "        PushState.initialize(context);\n        if (context.canPop()) { context.pop(true); } else { context.go('/account'); }      // patch-account-numbers (sign-in return): back to the sign-in, which goes back to where the person was\n      }"
}
]
},
{
"path": "apps/mobile/lib/features/auth/signup_screen.dart",
"edits": [
{
"old": "        }\n        if (mounted) context.go('/account');\n      }",
"new": "        }\n        if (mounted) { if (context.canPop()) { context.pop(true); } else { context.go('/account'); } }      // patch-account-numbers (sign-in return): back to where the person was (or the sign-in, which goes back too)\n      }"
}
]
},
{
"path": "apps/mobile/lib/features/account/account_screen.dart",
"edits": [
{
"old": "import '../quotations/quotations_screens.dart';\nimport 'site_pages.dart';",
"new": "import '../quotations/quotations_screens.dart';\nimport '../../services/quotations_api.dart';      // patch-account-numbers: how many quotations are still valid\nimport 'site_pages.dart';"
},
{
"old": "  Map<String, int> _orderCounts = const {};\n",
"new": "  Map<String, int> _orderCounts = const {};\n  // patch-account-numbers: a number on every tile that has something to count (hidden when 0)\n  Map<String, int> _more = const {};\n"
},
{
"old": "    _loadOrderCounts();\n    // Real push registration (new) -- covers the \"already logged in,",
"new": "    _loadOrderCounts();\n    _loadMore();      // patch-account-numbers\n    // Real push registration (new) -- covers the \"already logged in,"
},
{
"old": "    } catch (_) {} // non-critical -- the numbers just stay off rather than breaking the page\n  }\n\n  Future<void> _loadStats() async {",
"new": "    } catch (_) {} // non-critical -- the numbers just stay off rather than breaking the page\n  }\n\n  // patch-account-numbers: saved searches, addresses, VALID quotations (not expired, not ordered), return cases still open, friends who\n  // joined with your code. Each one alone: one that fails just shows no number.\n  Future<void> _loadMore() async {\n    final token = context.read<AuthState>().token;\n    if (token == null) return;\n    final lang = context.read<LanguageState>().language;\n    Future<int?> count(Future<int> Function() f) async { try { return await f(); } catch (_) { return null; } }\n    final r = await Future.wait([\n      count(() async => (await ApiClient().fetchSavedSearches(token)).length),\n      count(() async => (await ApiClient().fetchMyAddresses(token)).length),\n      count(() async => (await QuotationsApi().mine(token, lang)).where((q) => (q as Map<String, dynamic>)['state'] == 'open').length),\n      count(() async => (await ApiClient().fetchMyReturnCases(token)).where((c) => !const ['completed', 'rejected', 'cancelled', 'canceled', 'closed'].contains((c as Map<String, dynamic>)['status'])).length),\n      count(() async => (await ApiClient().fetchReferralHistory(token)).length),\n      count(() async => (await ApiClient().fetchMyOrders(token, status: 'delivered')).length),\n    ]);\n    const keys = ['saved', 'addresses', 'quotations', 'myReturns', 'referrals', 'delivered'];\n    if (mounted) setState(() => _more = {for (var i = 0; i < keys.length; i++) if (r[i] != null) keys[i]: r[i]!});\n  }\n\n  /// patch-account-numbers: open a tile's screen, and read the numbers again when the person comes back.\n  void _open(String path) => context.push(path).then((_) { if (mounted) { _loadStats(); _loadOrderCounts(); _loadMore(); _loadUnreadCount(); } });\n\n  Future<void> _loadStats() async {"
},
{
"old": "    final quickTiles = [\n      _AcctTile(Icons.directions_car_outlined, tr(context, 'my_garage'), () => context.push('/garage')),\n      _AcctTile(Icons.favorite_border, tr(context, 'wishlist'), () => context.push('/wishlist')),\n      _AcctTile(Icons.bookmark_border, tr(context, 'saved_searches'), () => context.push('/saved-searches')),\n      _AcctTile(Icons.location_on_outlined, tr(context, 'addresses'), () => context.push('/addresses')),\n    ];\n    // The same tabs as the Orders screen (kOrderTabs): a tap opens Orders on that tab. The number is how many orders are in it now.\n    final orderTiles = [\n      _AcctTile(Icons.inventory_2_outlined, tr(context, 'status_to_ship'), () => context.go('/orders?tab=to_ship'), badge: _orderCounts['to_ship'] ?? 0),\n      _AcctTile(Icons.local_shipping_outlined, tr(context, 'status_shipped'), () => context.go('/orders?tab=shipped'), badge: _orderCounts['shipped'] ?? 0),\n      _AcctTile(Icons.check_circle_outline, tr(context, 'status_delivered'), () => context.go('/orders?tab=delivered')),\n      _AcctTile(Icons.assignment_return_outlined, tr(context, 'status_returns'), () => context.go('/orders?tab=returns'), badge: _orderCounts['returns'] ?? 0),\n    ];\n    final serviceTiles = [\n      _AcctTile(Icons.description_outlined, qtr(context, 'my_quotations'), () => context.push('/quotations')),\n      _AcctTile(Icons.assignment_return_outlined, tr(context, 'my_returns'), () => context.push('/returns')),\n      _AcctTile(Icons.card_giftcard_outlined, tr(context, 'referrals'), () => context.push('/referrals')),\n      _AcctTile(Icons.notifications_none, tr(context, 'notifications'), () => context.push('/notifications').then((_) => _loadUnreadCount()), badge: _unreadCount),\n      _AcctTile(Icons.bug_report_outlined, tr(context, 'report_bug_title'), () => context.push('/report-bug')),\n      _AcctTile(Icons.alternate_email, tr(context, 'change_email'), () => context.push('/account/change-email')),\n      _AcctTile(Icons.shield_outlined, tr(context, 'two_factor_auth_label'), () => context.push('/account/two-factor')),\n    ];",
"new": "    final quickTiles = [\n      _AcctTile(Icons.directions_car_outlined, tr(context, 'my_garage'), () => _open('/garage'), badge: _vehicleCount ?? 0),      // patch-account-numbers\n      _AcctTile(Icons.favorite_border, tr(context, 'wishlist'), () => _open('/wishlist'), badge: _wishlistCount ?? 0),\n      _AcctTile(Icons.bookmark_border, tr(context, 'saved_searches'), () => _open('/saved-searches'), badge: _more['saved'] ?? 0),\n      _AcctTile(Icons.location_on_outlined, tr(context, 'addresses'), () => _open('/addresses'), badge: _more['addresses'] ?? 0),\n    ];\n    // The same tabs as the Orders screen (kOrderTabs): a tap opens Orders on that tab. The number is how many orders are in it now.\n    final orderTiles = [\n      _AcctTile(Icons.inventory_2_outlined, tr(context, 'status_to_ship'), () => context.go('/orders?tab=to_ship'), badge: _orderCounts['to_ship'] ?? 0),\n      _AcctTile(Icons.local_shipping_outlined, tr(context, 'status_shipped'), () => context.go('/orders?tab=shipped'), badge: _orderCounts['shipped'] ?? 0),\n      _AcctTile(Icons.check_circle_outline, tr(context, 'status_delivered'), () => context.go('/orders?tab=delivered'), badge: _more['delivered'] ?? 0),      // patch-account-numbers\n      _AcctTile(Icons.assignment_return_outlined, tr(context, 'status_returns'), () => context.go('/orders?tab=returns'), badge: _orderCounts['returns'] ?? 0),\n    ];\n    final serviceTiles = [\n      _AcctTile(Icons.description_outlined, qtr(context, 'my_quotations'), () => _open('/quotations'), badge: _more['quotations'] ?? 0),      // patch-account-numbers: valid ones only\n      _AcctTile(Icons.assignment_return_outlined, tr(context, 'my_returns'), () => _open('/returns'), badge: _more['myReturns'] ?? 0),\n      _AcctTile(Icons.card_giftcard_outlined, tr(context, 'referrals'), () => _open('/referrals'), badge: _more['referrals'] ?? 0),\n      _AcctTile(Icons.notifications_none, tr(context, 'notifications'), () => _open('/notifications'), badge: _unreadCount, tone: _Tone.alert),\n      _AcctTile(Icons.bug_report_outlined, tr(context, 'report_bug_title'), () => context.push('/report-bug')),\n      _AcctTile(Icons.alternate_email, tr(context, 'change_email'), () => context.push('/account/change-email')),\n      _AcctTile(Icons.shield_outlined, tr(context, 'two_factor_auth_label'), () => _open('/account/two-factor'),      // patch-account-numbers: On (green) / Off (grey)\n          text: (auth.user?['twoFactorEnabled'] as bool? ?? false) ? (isAr ? 'مفعّل' : 'On') : (isAr ? 'متوقف' : 'Off'),\n          tone: (auth.user?['twoFactorEnabled'] as bool? ?? false) ? _Tone.on : _Tone.off),\n    ];"
},
{
"old": "  final int badge;\n  const _AcctTile(this.icon, this.label, this.onTap, {this.badge = 0});\n}\n",
"new": "  final int badge;\n  final String? text;      // patch-account-numbers: a word instead of a number (two-factor: On / Off)\n  final _Tone tone;\n  const _AcctTile(this.icon, this.label, this.onTap, {this.badge = 0, this.text, this.tone = _Tone.normal});\n}\n\n/// patch-account-numbers: the badge's colour: normal (as before), alert (red: unread notifications), on (green), off (grey).\nenum _Tone { normal, alert, on, off }\n"
},
{
"old": "          children: [\n            tile.badge <= 0\n                ? square",
"new": "          children: [\n            tile.badge <= 0 && tile.text == null\n                ? square"
},
{
"old": "                          decoration: BoxDecoration(\n                            color: palette.ink,\n                            borderRadius: BorderRadius.circular(9),\n                            border: Border.all(color: palette.card, width: 2),\n                          ),\n                          alignment: Alignment.center,\n                          child: Text(\n                            tile.badge > 99 ? '99+' : '${tile.badge}',\n                            style: TextStyle(color: palette.card, fontSize: 10, fontWeight: FontWeight.w800, height: 1),\n                          ),",
"new": "                          decoration: BoxDecoration(\n                            color: switch (tile.tone) { _Tone.alert => const Color(0xFFE5484D), _Tone.on => const Color(0xFF1E9D6B), _Tone.off => const Color(0xFF6B7A86), _Tone.normal => palette.ink },      // patch-account-numbers\n                            borderRadius: BorderRadius.circular(9),\n                            border: Border.all(color: palette.card, width: 2),\n                          ),\n                          alignment: Alignment.center,\n                          child: Text(\n                            tile.text ?? (tile.badge > 99 ? '99+' : '${tile.badge}'),\n                            style: TextStyle(color: tile.tone == _Tone.normal ? palette.card : Colors.white, fontSize: 10, fontWeight: FontWeight.w800, height: 1),\n                          ),"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
