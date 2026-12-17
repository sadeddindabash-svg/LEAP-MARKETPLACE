#!/usr/bin/env node
/* patch-app-first-start: the buyer app's first start (confirmed with the person via mockups).
 *   - a new install starts in the LIGHT theme whatever the phone's setting (a buyer's own light/dark choice still wins)
 *   - the 3-screen welcome walkthrough is no longer shown; the visit-counting question is still asked once (and the location question, as before)
 *   - the opening logo grows from 85% to full size while the pen writes it
 *   - the app icon: a full gold square with the LEAP logo (pubspec settings; the two icon pictures come with the reply)
 *   node scripts/patch-app-first-start.js            dry run
 *   node scripts/patch-app-first-start.js --write    applies it
 */
const DONE = 'Then copy the two icon pictures, make the icons, and build the app (build 18).';
const M = "patch-app-first-start";
const FILES = [
{
"path": "apps/mobile/pubspec.yaml",
"edits": [
{
"old": "  min_sdk_android: 21\n",
"new": "  min_sdk_android: 21\n  # patch-app-first-start: a full gold square icon (no more round logo on a white tile). Android draws the gold background and the\n  # logo separately, so every phone shapes the corners itself; iOS gets the square without transparency.\n  adaptive_icon_background: \"#F9B317\"\n  adaptive_icon_foreground: \"assets/icon/icon_foreground.png\"\n  remove_alpha_ios: true\n"
}
]
},
{
"path": "apps/mobile/lib/features/splash/splash_screen.dart",
"edits": [
{
"old": "            showCircle: false,\n            onFinished: _finished,",
"new": "            showCircle: false,\n            zoomFrom: 0.85,      // patch-app-first-start: grows from 85% to full size while it is written\n            onFinished: _finished,"
}
]
},
{
"path": "apps/mobile/lib/features/home/home_screen.dart",
"edits": [
{
"old": "import '../../widgets/skeleton.dart';\nimport '../../widgets/onboarding_overlay.dart';\nimport '../../widgets/brand_logo_marquee.dart';",
"new": "import '../../widgets/skeleton.dart';\n// patch-app-first-start: the first-run walkthrough (3 screens) is no longer shown (widgets/onboarding_overlay.dart stays, unused)\nimport '../../widgets/brand_logo_marquee.dart';"
},
{
"old": "      // patch-visitors: after the first-run walkthrough, the visit-counting notice (asked once)\n      if (mounted) OnboardingOverlay.showIfFirstRun(context).then((_) { if (mounted) VisitCounter.instance.askIfNeeded(context); });\n    });",
"new": "      // patch-visitors: after the first-run walkthrough, the visit-counting notice (asked once)\n      // patch-app-first-start: no walkthrough any more; the visit-counting question is still asked once, straight away\n      if (mounted) VisitCounter.instance.askIfNeeded(context);\n    });"
}
]
},
{
"path": "apps/mobile/lib/core/theme_state.dart",
"edits": [
{
"old": "  // genuinely exists.\n  ThemeMode _mode = ThemeMode.system;\n  bool _isReady = false;",
"new": "  // genuinely exists.\n  // patch-app-first-start: a new install starts LIGHT, whatever the phone's own setting (confirmed with the person via mockup).\n  // A stored choice (light, dark, or system) still wins, as before.\n  ThemeMode _mode = ThemeMode.light;\n  bool _isReady = false;"
}
]
},
{
"path": "apps/mobile/lib/widgets/leap_logo_animation.dart",
"edits": [
{
"old": "class LeapLogoAnimation extends StatefulWidget {\n  const LeapLogoAnimation({super.key, this.size = 240, this.showCircle = true, this.onFinished});\n",
"new": "class LeapLogoAnimation extends StatefulWidget {\n  const LeapLogoAnimation({super.key, this.size = 240, this.showCircle = true, this.onFinished, this.zoomFrom = 1.0});\n\n  /// patch-app-first-start: the logo grows from this share of its size to full size while it is written (1.0 = no zoom, as before).\n  final double zoomFrom;\n"
},
{
"old": "          animation: _controller,\n          builder: (context, _) => CustomPaint(painter: _LeapLogoPainter(seconds: _controller.value * _total.inMilliseconds / 1000, showCircle: widget.showCircle)),\n        ),",
"new": "          animation: _controller,\n          builder: (context, _) => CustomPaint(painter: _LeapLogoPainter(seconds: _controller.value * _total.inMilliseconds / 1000, showCircle: widget.showCircle, zoomFrom: widget.zoomFrom)),\n        ),"
},
{
"old": "class _LeapLogoPainter extends CustomPainter {\n  _LeapLogoPainter({required this.seconds, required this.showCircle});\n\n  final double seconds;\n  final bool showCircle;\n",
"new": "class _LeapLogoPainter extends CustomPainter {\n  _LeapLogoPainter({required this.seconds, required this.showCircle, this.zoomFrom = 1.0});\n\n  final double seconds;\n  final bool showCircle;\n  final double zoomFrom;      // patch-app-first-start\n"
},
{
"old": "    canvas.save();\n    canvas.scale(size.width / _frame);",
"new": "    canvas.save();\n    if (zoomFrom < 1) {      // patch-app-first-start: zooms in while the word is written, fast at first, settling at full size as it ends\n      final z = zoomFrom + (1 - zoomFrom) * _easeOut((seconds / (_start + _draw + 0.6)).clamp(0.0, 1.0));\n      canvas.translate(size.width / 2, size.height / 2);\n      canvas.scale(z);\n      canvas.translate(-size.width / 2, -size.height / 2);\n    }\n    canvas.scale(size.width / _frame);"
},
{
"old": "  @override\n  bool shouldRepaint(_LeapLogoPainter old) => old.seconds != seconds || old.showCircle != showCircle;\n}",
"new": "  @override\n  bool shouldRepaint(_LeapLogoPainter old) => old.seconds != seconds || old.showCircle != showCircle || old.zoomFrom != zoomFrom;\n}"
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
