// patch-info-dots: a title's description is behind a small "i" at the end of the title: a tap shows it (and it closes by itself, or with
// another tap anywhere). Same as the website and the portals.
import 'package:flutter/material.dart';

class InfoDot extends StatelessWidget {
  const InfoDot(this.text, {super.key, this.color, this.size = 18});
  final String text;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    if (text.trim().isEmpty) return const SizedBox.shrink();
    final c = color ?? const Color(0xFF6B7A86);
    return Padding(
      padding: const EdgeInsetsDirectional.only(start: 6),
      child: Tooltip(
        message: text,
        triggerMode: TooltipTriggerMode.tap,
        showDuration: const Duration(seconds: 8),
        preferBelow: true,
        margin: const EdgeInsets.symmetric(horizontal: 16),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        textStyle: const TextStyle(fontSize: 13, height: 1.4, color: Color(0xFF14212B)),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: const Color(0xFFE3E8EC)),
          boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 18, offset: Offset(0, 8))],
        ),
        child: Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c, width: 1.5)),
          // patch-info-i-drawn: the "i" is drawn (a dot over a slanted bar, as on the website), not typed: the app's font drew it thin,
          // off-centre and different on each phone
          child: CustomPaint(size: Size.square(size), painter: _ItalicI(c)),
        ),
      ),
    );
  }
}

// patch-info-i-drawn: an italic "i" (bold): a round dot top right, a slanted bar with round ends, centred in the circle
class _ItalicI extends CustomPainter {
  _ItalicI(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size sz) {
    final s = sz.width;
    final cx = s / 2, cy = s / 2;
    final paint = Paint()..color = color..isAntiAlias = true;
    canvas.drawCircle(Offset(cx + 0.055 * s, cy - 0.2 * s), 0.075 * s, paint);
    final bar = Paint()
      ..color = color
      ..isAntiAlias = true
      ..strokeWidth = 0.125 * s
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(cx + 0.03 * s, cy - 0.045 * s), Offset(cx - 0.035 * s, cy + 0.215 * s), bar);
  }

  @override
  bool shouldRepaint(_ItalicI old) => old.color != color;
}
