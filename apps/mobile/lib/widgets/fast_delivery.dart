// patch-fast-delivery-screens: "⚡ Faster delivery" for heavy parts, design C (confirmed with the person via mockup), the same as the website:
// a row with a switch under the stock box on the product page, and a tag on the basket line (one tap to switch).
// patch-app-navy-product: the product page's delivery block is ONE navy card (design C + availability A, confirmed with the person via mockup):
// "Expected delivery" with a glowing green "In stock now" pill, the date large, and the faster switch inside it, gold when on.
import 'package:flutter/material.dart';
import '../core/currency_state.dart';
import '../core/theme.dart';
import '../models/product.dart';

const _navyDeep = Color(0xFF07202F);
const _navy = Color(0xFF0B3146);
const _navySoft = Color(0xFF1D4F6E);
const _gold = Color(0xFFF8B11B);
const _onNavyMuted = Color(0xFFB9C8D3);

String _soonerText(int sooner, bool on, bool isAr) {
  // Arabic: أيام for 3 to 10, يومًا from 11, يومين for 2, يوم for 1
  String days(int n) => n == 1 ? 'يوم' : n == 2 ? 'يومين' : (n <= 10 ? '$n أيام' : '$n يومًا');
  if (isAr) return on ? 'مفعّل: تصلك أسرع بحوالي ${days(sooner)}' : 'قطعة ثقيلة: تصلك أسرع بحوالي ${days(sooner)}';
  return on ? 'On: it arrives about $sooner days sooner' : 'Heavy part: get it about $sooner days sooner';
}

/// The whole row can be tapped, not only the small switch. [dark]: inside the navy delivery card.
class FastSwitchRow extends StatelessWidget {
  final bool on;
  final ValueChanged<bool> onChanged;
  final double extraUsd;
  final int sooner;
  final bool isAr;
  final bool dark;
  const FastSwitchRow({super.key, required this.on, required this.onChanged, required this.extraUsd, required this.sooner, required this.isAr, this.dark = false});

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final String? sub = sooner <= 0 ? null : _soonerText(sooner, on, isAr);
    final titleColor = dark ? Colors.white : palette.ink;
    final subColor = dark ? _onNavyMuted : palette.muted;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        key: const Key('fast-switch-row'),
        borderRadius: BorderRadius.circular(12),
        onTap: () => onChanged(!on),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: dark
              ? BoxDecoration(
                  color: on ? _gold.withValues(alpha: 0.12) : Colors.white.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: on ? _gold : Colors.white.withValues(alpha: 0.14)),
                )
              : null,
          child: Row(
            children: [
              Switch(
                value: on,
                onChanged: onChanged,
                activeTrackColor: _gold,
                thumbColor: dark ? const WidgetStatePropertyAll(Colors.white) : null,
                inactiveTrackColor: dark ? Colors.white.withValues(alpha: 0.25) : null,
                trackOutlineColor: dark ? const WidgetStatePropertyAll(Colors.transparent) : null,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(isAr ? '⚡ توصيل أسرع' : '⚡ Faster delivery', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: titleColor)),
                    if (sub != null) Text(sub, style: TextStyle(fontSize: 12, color: subColor)),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(color: dark ? _gold : const Color(0xFFFFF4D6), borderRadius: BorderRadius.circular(999)),
                child: Text('+${formatPrice(context, extraUsd)}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5, color: dark ? _navyDeep : const Color(0xFF7A5300))),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// patch-app-navy-product: the glowing "In stock now" pill (a white dot that softly pulses), amber "Only N left", red "out of stock".
class StockPill extends StatefulWidget {
  final int stockQuantity;
  final bool isAr;
  const StockPill({super.key, required this.stockQuantity, required this.isAr});
  @override
  State<StockPill> createState() => _StockPillState();
}

class _StockPillState extends State<StockPill> with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final q = widget.stockQuantity;
    final isAr = widget.isAr;
    final out = q <= 0;
    final low = !out && q <= 5;
    final bg = out ? const Color(0xFFC62F26) : low ? _gold : const Color(0xFF16A36A);
    final ink = low ? _navyDeep : Colors.white;
    final text = out
        ? (isAr ? 'غير متوفر حاليًا' : 'Out of stock')
        : low
            ? (isAr ? 'متبقٍ $q فقط' : 'Only $q left')
            : (isAr ? 'متوفر الآن' : 'In stock now');
    final still = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    return Container(
      key: const Key('stock-pill'),
      padding: const EdgeInsetsDirectional.fromSTEB(10, 5, 12, 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        boxShadow: out ? null : [BoxShadow(color: bg.withValues(alpha: 0.45), blurRadius: 12, offset: const Offset(0, 4)), BoxShadow(color: bg.withValues(alpha: 0.25), spreadRadius: 3)],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (!out)
            SizedBox(
              width: 16,
              height: 16,
              child: AnimatedBuilder(
                animation: _pulse,
                builder: (context, _) {
                  final t = still ? 0.0 : _pulse.value;
                  return Stack(
                    alignment: Alignment.center,
                    children: [
                      Opacity(
                        opacity: (1 - t) * 0.8,
                        child: Container(width: 8 + 8 * t, height: 8 + 8 * t, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: ink, width: 2))),
                      ),
                      Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: ink)),
                    ],
                  );
                },
              ),
            ),
          if (!out) const SizedBox(width: 6),
          Text(text, style: TextStyle(color: ink, fontWeight: FontWeight.w900, fontSize: 12.5)),
        ],
      ),
    );
  }
}

/// patch-app-navy-product: the navy delivery card of the product page.
class DeliveryCard extends StatelessWidget {
  final int stockQuantity;
  final String dateText;
  final bool isAr;
  final FastDeliveryOffer? fast;
  final bool fastOn;
  final int sooner;
  final ValueChanged<bool> onFastChanged;
  const DeliveryCard({super.key, required this.stockQuantity, required this.dateText, required this.isAr, this.fast, this.fastOn = false, this.sooner = 0, required this.onFastChanged});

  @override
  Widget build(BuildContext context) {
    final out = stockQuantity <= 0;
    final offer = fast;
    return Container(
      key: const Key('delivery-card'),
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        gradient: const LinearGradient(colors: [_navyDeep, _navy, _navySoft], stops: [0, 0.6, 1], begin: AlignmentDirectional.topStart, end: AlignmentDirectional.bottomEnd),
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: _navy.withValues(alpha: 0.28), blurRadius: 18, offset: const Offset(0, 8))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(isAr ? 'التسليم المتوقع' : 'Expected delivery', style: const TextStyle(color: _onNavyMuted, fontSize: 13, fontWeight: FontWeight.w700))),
              StockPill(stockQuantity: stockQuantity, isAr: isAr),
            ],
          ),
          const SizedBox(height: 8),
          if (!out) ...[
            Text(dateText, key: const Key('delivery-date'), style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w900)),
            const SizedBox(height: 2),
            Text(
              fastOn ? (isAr ? '⚡ توصيل أسرع' : '⚡ Faster delivery') : (isAr ? 'توصيل عادي' : 'Standard delivery'),
              style: const TextStyle(color: _onNavyMuted, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ] else
            Text(isAr ? 'سنُعلمك عند توفرها مجددًا' : "We'll let you know when it's back", style: const TextStyle(color: _onNavyMuted, fontSize: 13)),
          if (!out && offer != null) ...[
            const SizedBox(height: 12),
            FastSwitchRow(on: fastOn, onChanged: onFastChanged, extraUsd: offer.extraUsd, sooner: sooner, isAr: isAr, dark: true),
          ],
        ],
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
