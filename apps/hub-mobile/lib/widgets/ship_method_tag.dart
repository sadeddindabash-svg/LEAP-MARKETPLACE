// patch-fast-delivery-screens: how a parcel is shipped (Admin > Delivery Rules: each rule's shipping method). A parcel with a part the buyer paid faster
// delivery for goes by that faster method: a gold "⚡ Faster (buyer paid)" tag; otherwise a blue "Ship by: ...". The same as the hub portal.
import 'package:flutter/material.dart';

String _methodName(String? en, String? zh, bool chinese) {
  final e = en ?? '';
  final z = zh ?? '';
  if (chinese) return z.isNotEmpty && e.isNotEmpty ? '$z $e' : (z.isNotEmpty ? z : e);
  return e.isNotEmpty && z.isNotEmpty ? '$e $z' : (e.isNotEmpty ? e : z);
}

/// True when this parcel goes faster and is still to be shipped (it goes to the top of the list).
bool fastWaiting(bool fast, String status) => fast && status != 'shipped_to_buyer' && status != 'delivered';

class ShipMethodTag extends StatelessWidget {
  final bool fast;
  final String? method;
  final String? methodZh;
  final bool chinese;
  final bool banner;
  const ShipMethodTag({super.key, required this.fast, this.method, this.methodZh, required this.chinese, this.banner = false});

  @override
  Widget build(BuildContext context) {
    final name = _methodName(method, methodZh, chinese);
    if (!fast && name.isEmpty) return const SizedBox.shrink();
    final fastLabel = chinese ? '⚡ 加急（买家已付费）' : '⚡ Faster (buyer paid)';
    final shipBy = chinese ? '运输方式' : 'Ship by';
    final text = fast ? (name.isEmpty ? fastLabel : '$fastLabel · $name') : '$shipBy: $name';
    final bg = fast ? (banner ? const Color(0xFFFFF4D6) : const Color(0xFFF8B11B)) : const Color(0xFFE8EEF7);
    final ink = fast ? const Color(0xFF07202F) : const Color(0xFF1D3F73);
    if (!banner) {
      return Container(
        margin: const EdgeInsets.only(top: 4),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: ink)),
      );
    }
    final hint = fast
        ? (chinese ? '请使用此方式发货，不要改用更便宜的方式。' : "Use this method; don't send it by the cheaper one.")
        : (chinese ? '标准运输。' : 'Standard delivery.');
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: fast ? const Color(0xFFF8B11B) : const Color(0xFFC9D6EA), width: fast ? 1.5 : 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(fast ? (name.isEmpty ? fastLabel : '$fastLabel · $shipBy: $name') : '$shipBy: $name',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: fast ? const Color(0xFF5B3C00) : ink)),
          const SizedBox(height: 4),
          Text(hint, style: TextStyle(fontSize: 12.5, color: fast ? const Color(0xFF5B3C00) : ink)),
        ],
      ),
    );
  }
}
