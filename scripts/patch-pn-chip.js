#!/usr/bin/env node
/* patch-pn-chip: the app's part number ("Part No." / "رقم القطعة" + the number) is ONE rounded chip, exactly like the website, instead of a
 *   colour strip behind each word (which broke into pieces with gaps). Sand colours (A): light #F1ECE0 / label #8A7440 / number #5B4A1D;
 *   dark #3A3222 / #C9A24A / #F3E6C2. Never split over two rows. Product page, product cards, basket lines.
 *   App only (a new build). The website already looks like this.
 *   node scripts/patch-pn-chip.js --write
 */
const DONE = 'Then commit and build the app.';
const M = "patch-pn-chip";
const FILES = [
{
"path": "apps/mobile/lib/widgets/product_title.dart",
"edits": [
{
"old": "  TextStyle get sep => base.copyWith(fontWeight: FontWeight.w700, color: const Color(0xFFC9A24A));\n  Paint get chip => Paint()..color = dark ? const Color(0xFF2A2414) : const Color(0xFFF1ECE0);\n  TextStyle get pnLabel => base.copyWith(fontWeight: FontWeight.w500, fontSize: (base.fontSize ?? 14) * 0.86, color: dark ? const Color(0xFFC9A24A) : const Color(0xFF8A7440), background: chip);\n  // patch-product-title-fit: every line of the card title is exactly fontSize x height tall, whatever mix of fonts is in it\n  // (bold name, the smaller monospace part number, Arabic, the years). Without it 2 lines came out ~2.8 px taller than their box.\n  StrutStyle get strut => StrutStyle(fontSize: base.fontSize, height: base.height, forceStrutHeight: base.height != null, leading: base.height != null ? 0 : null);\n  TextStyle get pn => base.copyWith(fontWeight: FontWeight.w500, fontSize: (base.fontSize ?? 14) * 0.86, fontFamily: 'monospace', color: dark ? const Color(0xFFE9CF8A) : const Color(0xFF5B4A1D), background: chip);\n}\n\n// LRI ... PDI: years and part numbers read left to right inside Arabic text\nconst _lri = '\\u2066';\nconst _pdi = '\\u2069';\n\nTextSpan _spans(List<_Tok> toks, _Look look, bool isAr) {\n  final children = <InlineSpan>[];",
"new": "  TextStyle get sep => base.copyWith(fontWeight: FontWeight.w700, color: const Color(0xFFC9A24A));\n  // patch-pn-chip: the part number is ONE rounded chip, as on the website (sand: light #F1ECE0 / dark #3A3222), not a strip behind each word\n  Color get chip => dark ? const Color(0xFF3A3222) : const Color(0xFFF1ECE0);\n  TextStyle get pnLabel => base.copyWith(fontWeight: FontWeight.w500, fontSize: (base.fontSize ?? 14) * 0.86, color: dark ? const Color(0xFFC9A24A) : const Color(0xFF8A7440));\n  // patch-product-title-fit: every line of the card title is exactly fontSize x height tall, whatever mix of fonts is in it\n  // (bold name, the smaller monospace part number, Arabic, the years). Without it 2 lines came out ~2.8 px taller than their box.\n  StrutStyle get strut => StrutStyle(fontSize: base.fontSize, height: base.height, forceStrutHeight: base.height != null, leading: base.height != null ? 0 : null);\n  TextStyle get pn => base.copyWith(fontWeight: FontWeight.w500, fontSize: (base.fontSize ?? 14) * 0.86, fontFamily: 'monospace', color: dark ? const Color(0xFFF3E6C2) : const Color(0xFF5B4A1D));\n}\n\n// LRI ... PDI: years and part numbers read left to right inside Arabic text\nconst _lri = '\\u2066';\nconst _pdi = '\\u2069';\n\n// patch-pn-chip: [measure] true = plain text of the same width (for working out the rows); false = the real chip\nTextSpan _spans(List<_Tok> toks, _Look look, bool isAr, {bool measure = false}) {\n  final children = <InlineSpan>[];"
},
{
"old": "      case 'pn':\n        children.add(TextSpan(text: '\\u00A0${isAr ? 'رقم\\u00A0القطعة' : 'Part\\u00A0No.'}\\u00A0', style: look.pnLabel));\n        children.add(TextSpan(text: '$_lri${t.text}$_pdi\\u00A0', style: look.pn));\n        break;",
"new": "      case 'pn':\n        final label = isAr ? 'رقم\\u00A0القطعة' : 'Part\\u00A0No.';\n        if (measure) {\n          children.add(TextSpan(text: '\\u00A0$label\\u00A0', style: look.pnLabel));\n          children.add(TextSpan(text: '$_lri${t.text}$_pdi\\u00A0', style: look.pn));\n        } else {\n          children.add(WidgetSpan(      // patch-pn-chip: one rounded chip, never split over two rows\n            alignment: PlaceholderAlignment.baseline,\n            baseline: TextBaseline.alphabetic,\n            child: Container(\n              padding: const EdgeInsets.symmetric(horizontal: 6),\n              decoration: BoxDecoration(color: look.chip, borderRadius: BorderRadius.circular(6)),\n              child: Text.rich(\n                TextSpan(children: [\n                  TextSpan(text: '$label\\u00A0', style: look.pnLabel.copyWith(height: 1.3)),\n                  TextSpan(text: '$_lri${t.text}$_pdi', style: look.pn.copyWith(height: 1.3)),\n                ]),\n                maxLines: 1,\n                softWrap: false,\n              ),\n            ),\n          ));\n        }\n        break;"
},
{
"old": "  int _lines(BuildContext context, List<_Tok> part, double width) {\n    final p = TextPainter(text: _spans(part, look, isAr), textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context))..layout(maxWidth: width);\n    final n = p.computeLineMetrics().length;",
"new": "  int _lines(BuildContext context, List<_Tok> part, double width) {\n    final p = TextPainter(text: _spans(part, look, isAr, measure: true), textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context))..layout(maxWidth: width);\n    final n = p.computeLineMetrics().length;"
},
{
"old": "    final restSpan = _spans(rest, look, isAr);\n    final p = TextPainter(text: restSpan, textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context), maxLines: 1)..layout();\n    final restWidth = p.width;\n    final rowHeight = look.base.height != null ? (look.base.fontSize ?? 14) * look.base.height! : p.height;\n    p.dispose();\n    final distance = restWidth - maxWidth + 6;\n    return Semantics(\n      label: all.toPlainText(),\n      excludeSemantics: true,",
"new": "    final restSpan = _spans(rest, look, isAr);\n    final p = TextPainter(text: _spans(rest, look, isAr, measure: true), textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context), maxLines: 1)..layout();\n    final restWidth = p.width;\n    final rowHeight = look.base.height != null ? (look.base.fontSize ?? 14) * look.base.height! : p.height;\n    p.dispose();\n    final distance = restWidth - maxWidth + 6;\n    return Semantics(\n      label: _spans(toks, look, isAr, measure: true).toPlainText(),      // patch-pn-chip: words, not the chip placeholder\n      excludeSemantics: true,"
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
