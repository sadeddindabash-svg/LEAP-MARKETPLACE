import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/language_state.dart';

/// The product's title in parts (patch-name-car-part, confirmed with the person via mockup):
///   name · brand model · version (years) or All versions (years) · Part No.
/// [full] false (product cards, basket lines): 2 rows. When it does not fit, the first row stays and the second row slides to its end
/// (to the left in English, to the right in Arabic), pauses, and slides back, again and again. "Remove animations" in the phone's settings keeps it still.
/// [full] true (the product page): everything, on as many rows as it needs.
/// Without a fitTitle (an older server) the plain name is shown, as before.
class ProductTitle extends StatelessWidget {
  final Map<String, dynamic>? title;
  final String name;
  final TextStyle style;
  final bool full;
  /// patch-app-navy-product: the product page's part number as a navy pill with the number in gold
  final bool navyPartNo;
  const ProductTitle({super.key, required this.title, required this.name, required this.style, this.full = false, this.navyPartNo = false});

  @override
  Widget build(BuildContext context) {
    final isAr = context.watch<LanguageState>().isArabic;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final toks = _titleTokens(title, name, isAr);
    // the same font the text is drawn with, so the measuring matches what is shown
    final look = _Look(DefaultTextStyle.of(context).style.merge(style), dark, navy: navyPartNo);
    if (full) return Text.rich(_spans(toks, look, isAr));
    return LayoutBuilder(builder: (context, box) => _CardTitle(toks: toks, look: look, isAr: isAr, maxWidth: box.maxWidth));
  }
}

class _Tok {
  final String kind;      // n, fit, yr, more, sep, pn
  final String text;
  const _Tok(this.kind, this.text);
}

List<_Tok> _words(String? text, String kind) =>
    (text ?? '').split(RegExp(r'\s+')).where((w) => w.isNotEmpty).map((w) => _Tok(kind, w)).toList();

String _more(int n, bool isAr) {
  if (!isAr) return n == 1 ? '+ 1 more car' : '+ $n more cars';
  if (n == 1) return '+ سيارة أخرى';
  if (n == 2) return '+ سيارتان أخريان';
  return '+ $n سيارات أخرى';
}

List<_Tok> _titleTokens(Map<String, dynamic>? t, String name, bool isAr) {
  if (t == null) return _words(name, 'n');
  const sep = _Tok('sep', '·');
  final out = <_Tok>[..._words((t['name'] as String?)?.isNotEmpty == true ? t['name'] as String : name, 'n')];
  final brand = t['brand'] as String?;
  final model = t['model'] as String?;
  if (t['allCars'] == true) {
    out..add(sep)..addAll(_words(isAr ? 'جميع السيارات' : 'All cars', 'fit'));
  } else if (t['modelOnly'] == true && (brand != null || model != null)) {
    // patch-model-only-fit: the seller gave no years: "name · NETA U · part number" (no versions, no years)
    out..add(sep)..addAll(_words([brand, model].whereType<String>().join(' '), 'fit'));
    final more = (t['moreCars'] as num?)?.toInt() ?? 0;
    if (more > 0) out.addAll(_words(_more(more, isAr), 'more'));
  } else if (brand != null || model != null) {
    out..add(sep)..addAll(_words([brand, model].whereType<String>().join(' '), 'fit'))..add(sep);
    final listed = (t['versions'] as List?)?.whereType<String>().toList() ?? const <String>[];
    final count = (t['versionCount'] as num?)?.toInt() ?? listed.length;
    final String version;
    if (t['allVersions'] == true || count == 0) {
      version = isAr ? 'جميع الفئات' : 'All versions';
    } else if (count > listed.length) {
      version = isAr ? '$count فئات' : '$count versions';
    } else {
      version = listed.join(' / ');
    }
    out.addAll(_words(version, 'fit'));
    final from = (t['yearFrom'] as num?)?.toInt();
    final to = (t['yearTo'] as num?)?.toInt();
    if (from != null) out.add(_Tok('yr', to != null && to != from ? '($from–$to)' : '($from)'));
    final more = (t['moreCars'] as num?)?.toInt() ?? 0;
    if (more > 0) out.addAll(_words(_more(more, isAr), 'more'));
  }
  final pn = (t['partNumber'] as String?)?.trim();
  if (pn != null && pn.isNotEmpty) out..add(sep)..add(_Tok('pn', pn));
  return out;
}

class _Look {
  final TextStyle base;
  final bool dark;
  final bool navy;
  const _Look(this.base, this.dark, {this.navy = false});
  TextStyle get name => base.copyWith(fontWeight: FontWeight.w700);
  TextStyle get fit => base.copyWith(fontWeight: FontWeight.w500);
  TextStyle get more => base.copyWith(fontWeight: FontWeight.w500, color: dark ? const Color(0xFF98A2B3) : const Color(0xFF667085));
  TextStyle get sep => base.copyWith(fontWeight: FontWeight.w700, color: const Color(0xFFC9A24A));
  // patch-pn-chip: the part number is ONE rounded chip, as on the website (sand: light #F1ECE0 / dark #3A3222), not a strip behind each word
  Color get chip => navy ? const Color(0xFF0B3146) : dark ? const Color(0xFF3A3222) : const Color(0xFFF1ECE0);
  TextStyle get pnLabel => base.copyWith(fontWeight: FontWeight.w500, fontSize: (base.fontSize ?? 14) * 0.86, color: navy ? const Color(0xFFB9C8D3) : dark ? const Color(0xFFC9A24A) : const Color(0xFF8A7440));
  // patch-product-title-fit: every line of the card title is exactly fontSize x height tall, whatever mix of fonts is in it
  // (bold name, the smaller monospace part number, Arabic, the years). Without it 2 lines came out ~2.8 px taller than their box.
  StrutStyle get strut => StrutStyle(fontSize: base.fontSize, height: base.height, forceStrutHeight: base.height != null, leading: base.height != null ? 0 : null);
  TextStyle get pn => base.copyWith(fontWeight: FontWeight.w500, fontSize: (base.fontSize ?? 14) * 0.86, fontFamily: 'monospace', color: navy ? const Color(0xFF07202F) : dark ? const Color(0xFFF3E6C2) : const Color(0xFF5B4A1D));
}

// LRI ... PDI: years and part numbers read left to right inside Arabic text
const _lri = '\u2066';
const _pdi = '\u2069';

// patch-pn-chip: [measure] true = plain text of the same width (for working out the rows); false = the real chip
TextSpan _spans(List<_Tok> toks, _Look look, bool isAr, {bool measure = false}) {
  final children = <InlineSpan>[];
  for (var i = 0; i < toks.length; i++) {
    final t = toks[i];
    switch (t.kind) {
      case 'sep':
        children.add(TextSpan(text: t.text, style: look.sep));
        break;
      case 'yr':
        children.add(TextSpan(text: '$_lri${t.text}$_pdi', style: look.fit));
        break;
      case 'pn':
        final label = isAr ? 'رقم\u00A0القطعة' : 'Part\u00A0No.';
        if (measure) {
          children.add(TextSpan(text: '\u00A0$label\u00A0', style: look.pnLabel));
          children.add(TextSpan(text: '$_lri${t.text}$_pdi\u00A0', style: look.pn));
        } else {
          children.add(WidgetSpan(      // patch-pn-chip: one rounded chip, never split over two rows
            alignment: PlaceholderAlignment.baseline,
            baseline: TextBaseline.alphabetic,
            child: Container(
              padding: EdgeInsetsDirectional.fromSTEB(look.navy ? 10 : 6, 0, look.navy ? 3 : 6, 0),
              decoration: BoxDecoration(color: look.chip, borderRadius: BorderRadius.circular(look.navy ? 999 : 6)),
              child: Text.rich(
                TextSpan(children: [
                  TextSpan(text: '$label\u00A0', style: look.pnLabel.copyWith(height: 1.3)),
                  if (look.navy)      // patch-app-navy-product: the number in a gold pill inside the navy one
                    WidgetSpan(
                      alignment: PlaceholderAlignment.middle,
                      child: Container(
                        margin: const EdgeInsets.symmetric(vertical: 3),
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                        decoration: BoxDecoration(color: const Color(0xFFF8B11B), borderRadius: BorderRadius.circular(999)),
                        child: Text('$_lri${t.text}$_pdi', style: look.pn.copyWith(height: 1.3, fontWeight: FontWeight.w800), maxLines: 1, softWrap: false),
                      ),
                    )
                  else
                    TextSpan(text: '$_lri${t.text}$_pdi', style: look.pn.copyWith(height: 1.3)),
                ]),
                maxLines: 1,
                softWrap: false,
              ),
            ),
          ));
        }
        break;
      case 'more':
        children.add(TextSpan(text: t.text, style: look.more));
        break;
      case 'n':
        children.add(TextSpan(text: t.text, style: look.name));
        break;
      default:
        children.add(TextSpan(text: t.text, style: look.fit));
    }
    if (i < toks.length - 1) children.add(TextSpan(text: ' ', style: look.fit));
  }
  return TextSpan(children: children, style: look.base);
}

class _CardTitle extends StatelessWidget {
  final List<_Tok> toks;
  final _Look look;
  final bool isAr;
  final double maxWidth;
  const _CardTitle({required this.toks, required this.look, required this.isAr, required this.maxWidth});

  int _lines(BuildContext context, List<_Tok> part, double width) {
    final p = TextPainter(text: _spans(part, look, isAr, measure: true), textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context))..layout(maxWidth: width);
    final n = p.computeLineMetrics().length;
    p.dispose();
    return n;
  }

  @override
  Widget build(BuildContext context) {
    final all = _spans(toks, look, isAr);
    if (!maxWidth.isFinite || toks.length < 2 || _lines(context, toks, maxWidth) <= 2) {
      return Text.rich(all, maxLines: 2, overflow: TextOverflow.ellipsis, strutStyle: look.strut);
    }
    // the words that fill the first row, as the browser would wrap them
    var first = 1;
    while (first < toks.length && _lines(context, toks.sublist(0, first + 1), maxWidth) == 1) {
      first++;
    }
    final rest = toks.sublist(first);
    final restSpan = _spans(rest, look, isAr);
    final p = TextPainter(text: _spans(rest, look, isAr, measure: true), textDirection: Directionality.of(context), textScaler: MediaQuery.textScalerOf(context), maxLines: 1)..layout();
    final restWidth = p.width;
    final rowHeight = look.base.height != null ? (look.base.fontSize ?? 14) * look.base.height! : p.height;
    p.dispose();
    final distance = restWidth - maxWidth + 6;
    return Semantics(
      label: _spans(toks, look, isAr, measure: true).toPlainText(),      // patch-pn-chip: words, not the chip placeholder
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text.rich(_spans(toks.sublist(0, first), look, isAr), maxLines: 1, softWrap: false, overflow: TextOverflow.clip, strutStyle: look.strut),
          _SlidingRow(
            key: ValueKey('${restSpan.toPlainText()}|${maxWidth.round()}'),
            width: maxWidth,
            height: rowHeight,
            distance: distance > 6 ? distance : 0,
            rtl: Directionality.of(context) == TextDirection.rtl,
            child: Text.rich(restSpan, maxLines: 1, softWrap: false, strutStyle: look.strut),
          ),
        ],
      ),
    );
  }
}

class _SlidingRow extends StatefulWidget {
  final double width;
  final double height;
  final double distance;
  final bool rtl;
  final Widget child;
  const _SlidingRow({super.key, required this.width, required this.height, required this.distance, required this.rtl, required this.child});

  @override
  State<_SlidingRow> createState() => _SlidingRowState();
}

class _SlidingRowState extends State<_SlidingRow> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: Duration(milliseconds: ((4 + widget.distance / 25) * 1000).round()));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final still = MediaQuery.of(context).disableAnimations || widget.distance <= 0;
    if (still) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  // 0-18% still, 18-50% slide to the end, 50-68% still, 68-100% slide back (the same as the website)
  double _at(double t) {
    if (t < 0.18) return 0;
    if (t < 0.5) return Curves.easeInOut.transform((t - 0.18) / 0.32);
    if (t < 0.68) return 1;
    return 1 - Curves.easeInOut.transform((t - 0.68) / 0.32);
  }

  @override
  Widget build(BuildContext context) {
    final row = ClipRect(
      child: SizedBox(
        width: widget.width,
        height: widget.height,
        child: OverflowBox(
          alignment: AlignmentDirectional.centerStart,
          minWidth: 0,
          maxWidth: double.infinity,
          child: AnimatedBuilder(
            animation: _c,
            builder: (context, child) => Transform.translate(offset: Offset((widget.rtl ? 1 : -1) * widget.distance * _at(_c.value), 0), child: child),
            child: widget.child,
          ),
        ),
      ),
    );
    if (widget.distance <= 0) return row;
    return ShaderMask(
      blendMode: BlendMode.dstIn,
      shaderCallback: (rect) => LinearGradient(
        begin: widget.rtl ? Alignment.centerRight : Alignment.centerLeft,
        end: widget.rtl ? Alignment.centerLeft : Alignment.centerRight,
        colors: const [Colors.white, Colors.white, Colors.transparent],
        stops: const [0, 0.85, 1],
      ).createShader(rect),
      child: row,
    );
  }
}
