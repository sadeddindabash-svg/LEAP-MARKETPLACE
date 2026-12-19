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
          child: Text('i', style: TextStyle(fontSize: size * 0.62, fontWeight: FontWeight.w800, fontStyle: FontStyle.italic, color: c, height: 1)),
        ),
      ),
    );
  }
}
