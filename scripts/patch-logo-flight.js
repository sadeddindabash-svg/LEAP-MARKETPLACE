#!/usr/bin/env node
/* patch-logo-flight: the app's moving LEAP logo on Log in and Create account, and its trip from the Orders page.
 *   - Log in / Create account: the gold round logo just before "LEAP" ("ليب" in Arabic), drawing itself when the page opens
 *   - from Orders (not logged in), "Log in" or "New here? Create an account": the page fades over and the big logo travels in one straight
 *     line to its small place beside "LEAP", shrinking on the way (about half a second); it arrives finished. Closing the page sends it back.
 *   - phones set to reduce motion: no trip, the finished logo
 *   App only (a new build). Needs patch-orders-login-only.
 *   node scripts/patch-logo-flight.js --write
 */
const DONE = 'Then commit and build the app.';
const M = "patch-logo-flight";
const FILES = [
{
"path": "apps/mobile/lib/app.dart",
"edits": [
{
"old": "import 'core/theme.dart';\nimport 'core/auth_state.dart';",
"new": "import 'core/theme.dart';\nimport 'widgets/logo_flight.dart';      // patch-logo-flight\nimport 'core/auth_state.dart';"
},
{
"old": "    GoRoute(path: '/support/:id', builder: (context, state) => TicketDetailScreen(ticketId: state.pathParameters['id']!, guestEmail: state.uri.queryParameters['guestEmail'])),\n    GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),\n    GoRoute(path: '/login/2fa', builder: (context, state) => LoginTwoFactorScreen(userId: state.extra as String)),\n    GoRoute(path: '/signup', builder: (context, state) {\n      final extra = state.extra as Map<String, dynamic>?;\n      return SignupScreen(prefillEmail: extra?['prefillEmail'] as String?);\n    }),",
"new": "    GoRoute(path: '/support/:id', builder: (context, state) => TicketDetailScreen(ticketId: state.pathParameters['id']!, guestEmail: state.uri.queryParameters['guestEmail'])),\n    GoRoute(path: '/login', pageBuilder: (context, state) => LogoFlight.page(state, const LoginScreen())),      // patch-logo-flight: fades when the logo travels here\n    GoRoute(path: '/login/2fa', builder: (context, state) => LoginTwoFactorScreen(userId: state.extra as String)),\n    GoRoute(path: '/signup', pageBuilder: (context, state) {      // patch-logo-flight: fades when the logo travels here\n      final extra = state.extra is Map ? state.extra as Map : null;\n      return LogoFlight.page(state, SignupScreen(prefillEmail: extra?['prefillEmail'] as String?));\n    }),"
}
]
},
{
"path": "apps/mobile/lib/features/auth/login_screen.dart",
"edits": [
{
"old": "import '../../widgets/info_dot.dart';      // patch-info-dots\n",
"new": "import '../../widgets/info_dot.dart';      // patch-info-dots\nimport '../../widgets/logo_flight.dart';      // patch-logo-flight\n"
},
{
"old": "            Row(children: [\n              Flexible(child: Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink))),",
"new": "            Row(children: [\n              const FlyingLogo(size: 40),      // patch-logo-flight: the moving logo before \"LEAP\" / \"ليب\" (it draws itself, or arrives from Orders)\n              const SizedBox(width: 10),\n              Flexible(child: Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink))),"
}
]
},
{
"path": "apps/mobile/lib/features/auth/signup_screen.dart",
"edits": [
{
"old": "import '../../widgets/info_dot.dart';      // patch-info-dots\n",
"new": "import '../../widgets/info_dot.dart';      // patch-info-dots\nimport '../../widgets/logo_flight.dart';      // patch-logo-flight\n"
},
{
"old": "            Row(children: [\n              Flexible(child: Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink))),",
"new": "            Row(children: [\n              const FlyingLogo(size: 40),      // patch-logo-flight: the moving logo before \"LEAP\" / \"ليب\" (it draws itself, or arrives from Orders)\n              const SizedBox(width: 10),\n              Flexible(child: Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink))),"
}
]
},
{
"path": "apps/mobile/lib/features/orders/orders_screen.dart",
"edits": [
{
"old": "import '../../widgets/premium.dart';\nimport '../../widgets/leap_logo_animation.dart';      // patch-orders-login-only\n",
"new": "import '../../widgets/premium.dart';\nimport '../../widgets/logo_flight.dart';      // patch-orders-login-only; patch-logo-flight: the logo travels to Log in / Create account\n"
},
{
"old": "              children: [\n                const Center(child: LeapLogoAnimation(size: 112)),\n                const SizedBox(height: 22),",
"new": "              children: [\n                const Center(child: FlyingLogo(size: 112, home: true)),      // patch-logo-flight\n                const SizedBox(height: 22),"
},
{
"old": "                const SizedBox(height: 20),\n                ElevatedButton(key: const Key('orders-log-in'), onPressed: () => context.push('/login'), child: Text(tr(context, 'log_in'))),\n                const SizedBox(height: 6),\n                TextButton(\n                  key: const Key('orders-sign-up'),\n                  onPressed: () => context.push('/signup'),\n                  child: Text(",
"new": "                const SizedBox(height: 20),\n                ElevatedButton(key: const Key('orders-log-in'), onPressed: () => LogoFlight.open(context, '/login'), child: Text(tr(context, 'log_in'))),      // patch-logo-flight\n                const SizedBox(height: 6),\n                TextButton(\n                  key: const Key('orders-sign-up'),\n                  onPressed: () => LogoFlight.open(context, '/signup'),      // patch-logo-flight\n                  child: Text("
}
]
},
{
"path": "apps/mobile/lib/widgets/leap_logo_animation.dart",
"edits": [
{
"old": "class LeapLogoAnimation extends StatefulWidget {\n  const LeapLogoAnimation({super.key, this.size = 240, this.showCircle = true, this.onFinished, this.zoomFrom = 1.0});\n",
"new": "class LeapLogoAnimation extends StatefulWidget {\n  const LeapLogoAnimation({super.key, this.size = 240, this.showCircle = true, this.onFinished, this.zoomFrom = 1.0, this.finished = false});\n\n  /// patch-logo-flight: show the finished logo straight away (no drawing), e.g. after it travelled here from another page.\n  final bool finished;\n"
},
{
"old": "    _started = true;\n    if (MediaQuery.of(context).disableAnimations) {\n      _controller.value = 1;",
"new": "    _started = true;\n    if (widget.finished || MediaQuery.of(context).disableAnimations) {      // patch-logo-flight: + finished\n      _controller.value = 1;"
}
]
},
{
"path": "apps/mobile/lib/widgets/logo_flight.dart",
"create": "import 'package:flutter/material.dart';\nimport 'package:go_router/go_router.dart';\nimport 'leap_logo_animation.dart';\n\n/// patch-logo-flight: the LEAP logo travels in one straight line, point to point, from the middle of the Orders page to its small place\n/// beside \"LEAP\" on Log in / Create account (shrinking on the way, about half a second), and back the same way when that page closes.\n/// The page itself fades. The logo arrives finished, so it does not draw itself again there. Opened from anywhere else, nothing flies.\nclass LogoFlight {\n  LogoFlight._();\n\n  static const duration = Duration(milliseconds: 550);\n  static Rect? _pending;                                   // where the trip starts (on screen), until the next page's logo takes it\n  static final ValueNotifier<bool> _away = ValueNotifier(false);      // the Orders logo is away on the other page\n  static final ValueNotifier<Rect?> _back = ValueNotifier(null);      // a trip back to Orders, starting here\n  static GlobalKey? _homeKey;                              // the Orders logo\n\n  static Rect? _rectOf(GlobalKey? key) {\n    final box = key?.currentContext?.findRenderObject();\n    if (box is! RenderBox || !box.hasSize || !box.attached) return null;\n    return box.localToGlobal(Offset.zero) & box.size;\n  }\n\n  /// Opens Log in or Create account from the Orders page, with the logo travelling there.\n  static void open(BuildContext context, String path) {\n    final from = _rectOf(_homeKey);\n    if (from == null || MediaQuery.of(context).disableAnimations) {\n      context.push(path);\n      return;\n    }\n    _pending = from;\n    _away.value = true;\n    context.push(path, extra: <String, dynamic>{'logoFlight': true});\n  }\n\n  /// The page for /login and /signup: a fade when the logo travels there, the usual page otherwise.\n  static Page<void> page(GoRouterState state, Widget child) {\n    final extra = state.extra;\n    if (extra is Map && extra['logoFlight'] == true) {\n      return CustomTransitionPage<void>(\n        key: state.pageKey,\n        child: child,\n        transitionDuration: const Duration(milliseconds: 350),\n        reverseTransitionDuration: const Duration(milliseconds: 350),\n        transitionsBuilder: (context, animation, secondary, child) => FadeTransition(opacity: animation, child: child),\n      );\n    }\n    return MaterialPage<void>(key: state.pageKey, child: child);\n  }\n\n  static void _fly(BuildContext context, Rect from, Rect to, VoidCallback landed) {\n    final overlay = Overlay.of(context, rootOverlay: true);\n    final controller = AnimationController(vsync: overlay, duration: duration);\n    final curve = CurvedAnimation(parent: controller, curve: Curves.fastOutSlowIn);\n    final entry = OverlayEntry(\n      builder: (_) => AnimatedBuilder(\n        animation: curve,\n        builder: (_, __) {\n          final r = Rect.lerp(from, to, curve.value)!;      // one straight line: place and size change together\n          return Positioned(left: r.left, top: r.top, width: r.width, height: r.height, child: IgnorePointer(child: LeapLogoAnimation(size: r.width, finished: true)));\n        },\n      ),\n    );\n    overlay.insert(entry);\n    controller.forward().whenComplete(() {\n      entry.remove();\n      controller.dispose();\n      landed();\n    });\n  }\n}\n\n/// The LEAP logo in a page that takes part in the trip. [home] = the big logo on the Orders page; otherwise the small one beside \"LEAP\".\nclass FlyingLogo extends StatefulWidget {\n  const FlyingLogo({super.key, required this.size, this.home = false});\n  final double size;\n  final bool home;\n\n  @override\n  State<FlyingLogo> createState() => _FlyingLogoState();\n}\n\nclass _FlyingLogoState extends State<FlyingLogo> {\n  final _key = GlobalKey();\n  bool _hidden = false;\n  bool _arrived = false;      // this small logo came by the trip (so it goes back by it)\n  bool _wentBack = false;\n  Animation<double>? _routeAnimation;\n\n  @override\n  void initState() {\n    super.initState();\n    if (widget.home) {\n      LogoFlight._homeKey = _key;\n      LogoFlight._away.addListener(_onAway);\n      LogoFlight._back.addListener(_onBack);\n      _hidden = LogoFlight._away.value;\n    } else if (LogoFlight._pending != null) {\n      final from = LogoFlight._pending!;\n      LogoFlight._pending = null;\n      _arrived = true;\n      _hidden = true;\n      WidgetsBinding.instance.addPostFrameCallback((_) {\n        final to = LogoFlight._rectOf(_key);\n        if (!mounted || to == null) {\n          if (mounted) setState(() => _hidden = false);\n          return;\n        }\n        LogoFlight._fly(context, from, to, () { if (mounted) setState(() => _hidden = false); });\n      });\n    }\n  }\n\n  @override\n  void didChangeDependencies() {\n    super.didChangeDependencies();\n    if (widget.home || !_arrived) return;\n    final animation = ModalRoute.of(context)?.animation;\n    if (animation != _routeAnimation) {\n      _routeAnimation?.removeStatusListener(_onRouteStatus);\n      _routeAnimation = animation?..addStatusListener(_onRouteStatus);\n    }\n  }\n\n  // the page is closing: the logo travels back to Orders (only if the Orders logo is still there)\n  void _onRouteStatus(AnimationStatus status) {\n    if (status != AnimationStatus.reverse || _wentBack) return;\n    final from = LogoFlight._rectOf(_key);\n    if (from == null || LogoFlight._homeKey?.currentContext == null) return;\n    _wentBack = true;\n    setState(() => _hidden = true);\n    LogoFlight._back.value = from;\n  }\n\n  void _onAway() {\n    if (mounted && LogoFlight._away.value && !_hidden) setState(() => _hidden = true);\n    if (mounted && !LogoFlight._away.value && _hidden && LogoFlight._back.value == null) setState(() => _hidden = false);\n  }\n\n  void _onBack() {\n    final from = LogoFlight._back.value;\n    if (from == null || !mounted) return;\n    LogoFlight._back.value = null;\n    WidgetsBinding.instance.addPostFrameCallback((_) {\n      final to = LogoFlight._rectOf(_key);\n      if (!mounted || to == null) {\n        LogoFlight._away.value = false;\n        return;\n      }\n      LogoFlight._fly(context, from, to, () {\n        LogoFlight._away.value = false;\n        if (mounted) setState(() => _hidden = false);\n      });\n    });\n  }\n\n  @override\n  void dispose() {\n    if (widget.home) {\n      LogoFlight._away.removeListener(_onAway);\n      LogoFlight._back.removeListener(_onBack);\n      if (LogoFlight._homeKey == _key) LogoFlight._homeKey = null;\n      LogoFlight._away.value = false;\n    } else {\n      _routeAnimation?.removeStatusListener(_onRouteStatus);\n      if (_arrived && !_wentBack) LogoFlight._away.value = false;      // closed without the trip back: the Orders logo shows again\n    }\n    super.dispose();\n  }\n\n  @override\n  Widget build(BuildContext context) {\n    return Opacity(\n      key: _key,\n      opacity: _hidden ? 0 : 1,\n      child: LeapLogoAnimation(size: widget.size, finished: _arrived),\n    );\n  }\n}\n"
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
