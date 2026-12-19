#!/usr/bin/env node
/* patch-info-i-drawn: the app's "i" now looks like the website's: the same circle, with the "i" DRAWN (a round dot over a slanted bold
 *   bar), not typed (the app's font drew it thin, off-centre and different on each phone). Needs patch-info-dots first. App build only.
 *   node scripts/patch-info-i-drawn.js --write
 */
const DONE = 'Then commit, push and build the app (no deploy needed).';
const M = "patch-info-i-drawn";
const FILES = [
{
"path": "apps/mobile/lib/widgets/info_dot.dart",
"edits": [
{
"old": "          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c, width: 1.5)),\n          child: Text('i', style: TextStyle(fontSize: size * 0.62, fontWeight: FontWeight.w800, fontStyle: FontStyle.italic, color: c, height: 1)),\n        ),\n      ),\n    );\n  }\n}\n",
"new": "          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c, width: 1.5)),\n          // patch-info-i-drawn: the \"i\" is drawn (a dot over a slanted bar, as on the website), not typed: the app's font drew it thin,\n          // off-centre and different on each phone\n          child: CustomPaint(size: Size.square(size), painter: _ItalicI(c)),\n        ),\n      ),\n    );\n  }\n}\n\n// patch-info-i-drawn: an italic \"i\" (bold): a round dot top right, a slanted bar with round ends, centred in the circle\nclass _ItalicI extends CustomPainter {\n  _ItalicI(this.color);\n  final Color color;\n\n  @override\n  void paint(Canvas canvas, Size sz) {\n    final s = sz.width;\n    final cx = s / 2, cy = s / 2;\n    final paint = Paint()..color = color..isAntiAlias = true;\n    canvas.drawCircle(Offset(cx + 0.055 * s, cy - 0.2 * s), 0.075 * s, paint);\n    final bar = Paint()\n      ..color = color\n      ..isAntiAlias = true\n      ..strokeWidth = 0.125 * s\n      ..strokeCap = StrokeCap.round;\n    canvas.drawLine(Offset(cx + 0.03 * s, cy - 0.045 * s), Offset(cx - 0.035 * s, cy + 0.215 * s), bar);\n  }\n\n  @override\n  bool shouldRepaint(_ItalicI old) => old.color != color;\n}\n"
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
