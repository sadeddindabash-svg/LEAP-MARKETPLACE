#!/usr/bin/env node
/* patch-gone-parts-live: a part the admin (or its supplier) deletes leaves every basket and "Recently viewed" list at once — the server
 *   already removes it; now the screens catch up by themselves, without a reload:
 *   - website: a guest's basket is read again every 20 seconds (a signed-in buyer's already every 5)
 *   - app: a guest's basket every ~20 seconds (signed-in already every 5); Home's "Recently viewed" every 20 seconds while open
 *   Needs patch-unavailable-parts. Website: push and deploy; app: a new build.
 *   node scripts/patch-gone-parts-live.js --write
 */
const DONE = 'Then push, deploy, and build the app.';
const M = "patch-gone-parts-live";
const FILES = [
{
"path": "apps/web-storefront/components/CartProvider.tsx",
"edits": [
{
"old": "  }, { enabled: !!userId && !!cartId });\n",
"new": "  }, { enabled: !!userId && !!cartId });\n  // patch-gone-parts-live: a guest's basket is read again too (every 20 seconds), so a part the admin deletes leaves it without a reload\n  useAutoRefresh(async () => {\n    const before = adoptions.current;\n    const fresh = await fetchCart(cartIdRef.current, who());\n    if (adoptions.current === before) adopt(fresh);\n  }, { enabled: !userId && !!cartId, intervalMs: 20000 });\n"
}
]
},
{
"path": "apps/mobile/lib/features/home/home_screen.dart",
"edits": [
{
"old": "import '../../core/language_state.dart';\nimport '../../core/garage_state.dart';",
"new": "import '../../core/language_state.dart';\nimport '../../core/auto_refresher.dart';      // patch-gone-parts-live\nimport '../../core/garage_state.dart';"
},
{
"old": "  void dispose() {\n    _top.dispose();",
"new": "  void dispose() {\n    _recentRefresher.dispose();      // patch-gone-parts-live\n    _top.dispose();"
},
{
"old": "  Future<List<Product>>? _recentlyViewedFuture;\n\n  @override\n  void initState() {\n    super.initState();\n    _categoriesFuture = ApiClient().fetchCategories();",
"new": "  Future<List<Product>>? _recentlyViewedFuture;\n  // patch-gone-parts-live: \"Recently viewed\" is read again every 20 seconds while Home is open (quietly, the row stays on screen), so a\n  // part the admin deletes leaves it at once\n  List<Product>? _recentShown;\n  late final AutoRefresher _recentRefresher = AutoRefresher(_refreshRecent, interval: const Duration(seconds: 20));\n  Future<void> _refreshRecent() async {\n    final auth = context.read<AuthState>();\n    if (!auth.isLoggedIn || !mounted) return;\n    try {\n      final list = await ApiClient().fetchRecentlyViewed(auth.token!, lang: context.read<LanguageState>().language);\n      if (mounted) setState(() => _recentShown = list);\n    } catch (_) {}\n  }\n\n  @override\n  void initState() {\n    super.initState();\n    _recentRefresher.start();      // patch-gone-parts-live\n    _categoriesFuture = ApiClient().fetchCategories();"
},
{
"old": "        _garageFuture = ApiClient().fetchMyGarage(auth.token!);\n        _recentlyViewedFuture = ApiClient().fetchRecentlyViewed(auth.token!, lang: language);",
"new": "        _garageFuture = ApiClient().fetchMyGarage(auth.token!);\n        _recentShown = null;      // patch-gone-parts-live: a pull to refresh shows its own reading\n        _recentlyViewedFuture = ApiClient().fetchRecentlyViewed(auth.token!, lang: language);"
},
{
"old": "                builder: (context, snapshot) {\n                  final products = snapshot.data ?? [];\n                  if (snapshot.connectionState != ConnectionState.done || products.isEmpty) {\n                    return const SizedBox.shrink();",
"new": "                builder: (context, snapshot) {\n                  // patch-gone-parts-live: the latest quiet reading wins over the first one\n                  final products = _recentShown ?? snapshot.data ?? [];\n                  if ((_recentShown == null && snapshot.connectionState != ConnectionState.done) || products.isEmpty) {\n                    return const SizedBox.shrink();"
}
]
},
{
"path": "apps/mobile/lib/core/cart_state.dart",
"edits": [
{
"old": "\n  Future<void> _quietRefresh() async {\n    if (_token == null) return; // a guest's cart is for this device only: nothing else changes it\n    await refresh(silent: true);",
"new": "\n  // patch-gone-parts-live: a guest's basket is read again too (every 4th tick, ~20 s): a part the admin deletes leaves it straight away\n  int _guestTicks = 0;\n  Future<void> _quietRefresh() async {\n    if (_token == null) {\n      _guestTicks = (_guestTicks + 1) % 4;\n      if (_guestTicks != 0 || _cartId == null) return;\n    }\n    await refresh(silent: true);"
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
