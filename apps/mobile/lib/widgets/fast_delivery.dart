// patch-fast-delivery-screens: "⚡ Faster delivery" for heavy parts, design C (confirmed with the person via mockup), the same as the website:
// a row with a switch under the stock box on the product page, and a tag on the basket line (one tap to switch).
import 'package:flutter/material.dart';
import '../core/currency_state.dart';
import '../core/theme.dart';
import '../models/product.dart';

/// The whole row can be tapped, not only the small switch.
class FastSwitchRow extends StatelessWidget {
  final bool on;
  final ValueChanged<bool> onChanged;
  final double extraUsd;
  final int sooner;
  final bool isAr;
  const FastSwitchRow({super.key, required this.on, required this.onChanged, required this.extraUsd, required this.sooner, required this.isAr});

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final String? sub = sooner <= 0
        ? null
        : isAr
            ? (on ? 'مفعّل: تصلك أسرع بحوالي $sooner أيام' : 'قطعة ثقيلة: تصلك أسرع بحوالي $sooner أيام')
            : (on ? 'On: it arrives about $sooner days sooner' : 'Heavy part: get it about $sooner days sooner');
    return Material(
      color: Colors.transparent,
      child: InkWell(
        key: const Key('fast-switch-row'),
        borderRadius: BorderRadius.circular(10),
        onTap: () => onChanged(!on),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(
            children: [
              Switch(value: on, onChanged: onChanged, activeTrackColor: const Color(0xFFF8B11B)),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(isAr ? '⚡ توصيل أسرع' : '⚡ Faster delivery', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: palette.ink)),
                    if (sub != null) Text(sub, style: TextStyle(fontSize: 12, color: palette.muted)),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(color: const Color(0xFFFFF4D6), borderRadius: BorderRadius.circular(999)),
                child: Text('+${formatPrice(context, extraUsd)}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5, color: Color(0xFF7A5300))),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The basket line's choice: "⚡ Faster · date  [Standard]" or "Standard · date  [⚡ Faster +$X]".
class CartFastTag extends StatelessWidget {
  final FastDeliveryOffer offer;
  final ValueChanged<bool> onSwitch;
  final bool isAr;
  final bool busy;
  const CartFastTag({super.key, required this.offer, required this.onSwitch, required this.isAr, this.busy = false});

  @override
  Widget build(BuildContext context) {
    final on = offer.on;
    final int? days = on ? offer.days : offer.standardDays;
    final String? date = days == null ? null : Product.dateLabelFor(days, offer.range, isAr);
    final fastWord = isAr ? '⚡ أسرع' : '⚡ Faster';
    final stdWord = isAr ? 'عادي' : 'Standard';
    final label = on ? fastWord : stdWord;
    final action = on ? stdWord : '$fastWord +${formatPrice(context, offer.extraUsd)}';
    return Container(
      key: const Key('cart-fast-tag'),
      margin: const EdgeInsets.only(top: 6),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: on ? const Color(0xFFFFF4D6) : const Color(0xFFEEF0F3), borderRadius: BorderRadius.circular(999)),
      child: Wrap(
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 6,
        children: [
          Text(date == null ? label : '$label · $date', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: on ? const Color(0xFF7A5300) : const Color(0xFF4B5563))),
          GestureDetector(
            key: const Key('cart-fast-switch'),
            onTap: busy ? null : () => onSwitch(!on),
            child: Text(action, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: Color(0xFF0B3146), decoration: TextDecoration.underline)),
          ),
        ],
      ),
    );
  }
}
