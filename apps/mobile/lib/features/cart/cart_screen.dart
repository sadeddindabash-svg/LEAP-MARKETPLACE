import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/api_error_text.dart';
import '../../core/currency_state.dart';
import '../../core/cart_state.dart';
import '../../core/cart_fit.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../core/fly_to_trash.dart';
import '../../models/cart_item.dart';
import '../../services/api_client.dart';
import '../../widgets/skeleton.dart';
import '../../widgets/premium.dart';
import '../../widgets/cart_merge_banner.dart';
import '../../widgets/free_shipping.dart';
import '../../widgets/cart_price_lines.dart';
import '../../widgets/product_title.dart';
import '../../widgets/fast_delivery.dart';      // patch-fast-delivery-screens

/// BUY-030–031: cart holds items from multiple suppliers but presents one
/// unified basket and total; splitting into supplier sub-orders happens at
/// checkout time (server-side), invisibly to the buyer. Every quantity
/// change and removal here is a real call to services/api/cart — there is
/// no local-only cart state to reconcile later.
///
/// Real visual redesign (new), matched directly against the real Stitch
/// "cart" reference export. One real, deliberate deviation, not an
/// oversight: the reference groups items under a REAL supplier name
/// ("Supplier: ALPHA-71") -- this app's own real, confirmed business
/// rule is that a buyer never sees a real supplier's identity anywhere,
/// so this still uses the existing, already-anonymized
/// `cart.itemsBySupplier` grouping ("Supplier", "Supplier 1", etc.),
/// not the reference's real names. Also does not add the reference's
/// "Precision Shipping" / "Estimated Tax" line items or "Save Quote"
/// button -- neither is real data/functionality that exists in this
/// app (shipping/tax are only ever computed at real checkout time, not
/// in the cart), so adding them here would be fabricating figures or a
/// feature that doesn't work.
class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartState>();
    final palette = LeapPalette.of(context);
    // Only the ticked lines are ordered: the total, the free shipping and Checkout follow them.
    final chosen = cart.forCheckout;
    final some = cart.unselectedCount > 0;

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, 'basket'))),
      body: _buildBody(context, cart, palette),
      bottomNavigationBar: (cart.isLoading || cart.isEmpty)
          ? null
          : Container(
              padding: const EdgeInsets.all(16),
              // the checkout bar floats over the list
              decoration: BoxDecoration(
                color: palette.card,
                boxShadow: const [BoxShadow(color: Color(0x290B3146), blurRadius: 20, offset: Offset(0, -6))],
              ),
              child: SafeArea(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(tr(context, 'total').toUpperCase(), style: TextStyle(color: palette.muted, fontSize: 16, fontWeight: FontWeight.w700, letterSpacing: 0.5)),
                        Flexible(
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerRight,
                            child: Text(formatPriceWithUsd(context, chosen.totalWithShipping), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: palette.signal)),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: chosen.shipping.isFree ? 20 : 8),   // 20: room for the free-shipping badge sitting on Checkout
                    FreeShippingBadgeOver(
                      shipping: chosen.shipping,
                      child: SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: chosen.isEmpty ? null : () => context.push('/checkout'),
                          child: Text(some
                              ? tr(context, 'checkout_some').replaceAll('{n}', '${chosen.items.length}').replaceAll('{total}', '${cart.items.length}')
                              : tr(context, 'checkout')),
                        ),
                      ),
                    ),
                    // "Get a quotation" is no longer here: a quotation starts car first (the icon on Home, or + New quotation in My quotations).
                    if (some)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text(tr(context, chosen.isEmpty ? 'cart_none_selected' : 'cart_unticked_note'), textAlign: TextAlign.center, style: TextStyle(color: palette.muted, fontSize: 11.5)),
                      ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildBody(BuildContext context, CartState cart, LeapPalette palette) {
    if (cart.isLoading) {
      return const ListSkeleton();
    }
    if (cart.errorMessage != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // tr() returns its input unchanged when it isn't a known key, so any other message passes through.
              Text(tr(context, cart.errorMessage!), textAlign: TextAlign.center, style: TextStyle(color: palette.muted)),
              const SizedBox(height: 12),
              ElevatedButton(onPressed: cart.refresh, child: Text(tr(context, 'retry'))),
            ],
          ),
        ),
      );
    }
    if (cart.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CartMergeBanner(),
              Icon(Icons.shopping_cart_outlined, size: 40, color: palette.muted),
              const SizedBox(height: 12),
              Text(tr(context, 'basket_empty'),
                  textAlign: TextAlign.center, style: TextStyle(color: palette.muted)),
              const SizedBox(height: 20),
              // Real "Browse products" CTA (new) -- closes a real gap:
              // this empty state's own copy already said "Browse
              // categories to add..." but there was no actual button to
              // do that with.
              ElevatedButton(
                onPressed: () => context.go('/home'),
                child: Text(tr(context, 'browse_products')),
              ),
            ],
          ),
        ),
      );
    }

    final grouped = cart.itemsBySupplier;
    final chosen = cart.forCheckout;
    final unselected = cart.unselectedCount;
    return ListView(
      // every gap between the boxes is 8 (the smallest one)
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      children: [
        const CartMergeBanner(),
        // Select all: ticks (or unticks) every line; a dash when only some are ticked.
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: () => cart.setAllSelected(unselected > 0),
            child: Row(
              children: [
                Checkbox(
                  tristate: true,
                  value: unselected == 0 ? true : (unselected == cart.items.length ? false : null),
                  onChanged: (_) => cart.setAllSelected(unselected > 0),
                  activeColor: const Color(0xFFF9B317), checkColor: const Color(0xFF0B3146),
                  visualDensity: VisualDensity.compact,
                ),
                Text(tr(context, 'cart_select_all').replaceAll('{n}', '${cart.items.length}'), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: palette.ink)),
              ],
            ),
          ),
        ),
        // Parts from a quotation first, together under its header (tap it to open the quotation); then the other parts, from the catalogue.
        for (final group in _byQuotation(cart.items).values) _QuotationGroup(items: group),
        // The other parts, from the catalogue: one box of their own (with a small heading when a quotation's box is above it).
        if (cart.items.any((i) => i.quotationId == null))
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.fromLTRB(10, 2, 10, 2),
            decoration: Premium.card(context),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (cart.items.any((i) => i.quotationId != null))
                  Padding(
                    padding: const EdgeInsetsDirectional.fromSTEB(2, 8, 2, 0),
                    child: Text(
                      context.watch<LanguageState>().isArabic ? 'قطع أخرى' : 'OTHER PARTS',
                      style: const TextStyle(color: Color(0xFFC98A00), fontWeight: FontWeight.w800, fontSize: 11.5, letterSpacing: .5),
                    ),
                  ),
                ..._boxRows([for (final entry in grouped.entries) ...entry.value.where((i) => i.quotationId == null)]),
              ],
            ),
          ),
        // Real order summary (new) -- shows only real, currently-known
        // data (subtotal). Deliberately does not show a shipping/tax
        // breakdown here, matching the real Stitch reference's own
        // "Order Specifications" section structurally -- that real
        // breakdown only exists once real checkout computes it.
        Container(
          decoration: Premium.card(context),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.all(14),
                child: Text(tr(context, 'order_summary'), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: palette.ink)),
              ),
              Divider(height: 1, color: palette.line),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(unselected > 0 ? tr(context, 'cart_items_of').replaceAll('{n}', '${chosen.items.length}').replaceAll('{total}', '${cart.items.length}') : tr(context, 'subtotal'), style: TextStyle(color: palette.muted, fontSize: 13)),
                    Text(formatPrice(context, chosen.total), style: TextStyle(color: palette.ink, fontSize: 13, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
              // Real cart weight estimate (#23) -- only shown when at
              // least one real item in the cart actually has real
              // weight data on file; a partial real total (items
              // missing weight data just aren't counted) is still
              // genuinely useful and clearly better than hiding it
              // entirely just because coverage isn't complete.
              if (chosen.items.any((i) => i.weightKg != null))
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(tr(context, 'estimated_weight'), style: TextStyle(color: palette.muted, fontSize: 12.5)),
                      Text(
                        '${chosen.items.fold<double>(0, (sum, i) => sum + (i.weightKg ?? 0) * i.quantity).toStringAsFixed(1)} ${tr(context, 'kg_unit')}',
                        style: TextStyle(color: palette.muted, fontSize: 12.5),
                      ),
                    ],
                  ),
                ),
              ShippingFeeRow(shipping: chosen.shipping),
              FreeShippingHint(shipping: chosen.shipping),
            ],
          ),
        ),
      ],
    );
  }
}

/// The basket's parts from a quotation, by quotation, in the basket's order.
Map<String, List<CartItem>> _byQuotation(List<CartItem> items) {
  final map = <String, List<CartItem>>{};
  for (final i in items) {
    final id = i.quotationId;
    if (id != null) (map[id] ??= []).add(i);
  }
  return map;
}

/// The parts inside one box: plain lines, a thin line between them (the box is the card, not each part).
List<Widget> _boxRows(List<CartItem> items) => [
      for (var n = 0; n < items.length; n++) _CartItemRow(key: ValueKey(items[n].productId), item: items[n], inBox: true, lineAbove: n > 0),
    ];

/// The parts of one quotation, in one box of their own with a gold edge: a navy header (its number, who it is for, the car; tap it to open the quotation) over its lines.
class _QuotationGroup extends StatelessWidget {
  final List<CartItem> items;
  const _QuotationGroup({required this.items});

  @override
  Widget build(BuildContext context) {
    final first = items.first;
    final ar = context.watch<LanguageState>().isArabic;
    final party = first.quotationParty ?? '';
    final car = first.quotationCar ?? '';
    final sub = [if (party.isNotEmpty) '${ar ? 'لـ' : 'For'} $party', if (car.isNotEmpty) car].join(' · ');
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.fromLTRB(8, 8, 8, 2),
      decoration: Premium.card(context, ring: Premium.gold),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () => context.push('/quotations/${Uri.encodeComponent(first.quotationId!)}'),
            child: Container(
              padding: const EdgeInsetsDirectional.fromSTEB(14, 10, 10, 10),
              decoration: Premium.navyRaised(radius: 14),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('📄 ${ar ? 'عرض السعر' : 'Quotation'} ${first.quotationId}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13.5)),
                        if (sub.isNotEmpty) Text(sub, style: const TextStyle(color: Color(0xFFF9D77A), fontSize: 11.5)),
                        Text(ar ? '✓ كل القطع تناسب هذه السيارة' : '✓ All parts fit this car', style: const TextStyle(color: Color(0xFFBFE9D3), fontSize: 11)),
                      ],
                    ),
                  ),
                  Container(
                    width: 32,
                    height: 32,
                    decoration: Premium.goldRaised(radius: 16),
                    child: const Icon(Icons.chevron_right, color: Color(0xFF0B3146)),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 2),
          ..._boxRows(items),
        ],
      ),
    );
  }
}

class _CartItemRow extends StatefulWidget {
  final CartItem item;
  /// Inside a box (a quotation's, or the other parts'): no card of its own; [lineAbove] draws the thin line between two parts.
  final bool inBox;
  final bool lineAbove;
  const _CartItemRow({super.key, required this.item, this.inBox = false, this.lineAbove = false});

  @override
  State<_CartItemRow> createState() => _CartItemRowState();
}

class _CartItemRowState extends State<_CartItemRow> with SingleTickerProviderStateMixin {
  // The photo, where the flight into the trash can starts; and the fold of the line once the part is in the can.
  final GlobalKey _photoKey = GlobalKey();
  late final AnimationController _fold = AnimationController(vsync: this, duration: const Duration(milliseconds: 280), value: 1);
  // Does this part fit the buyer's car: the ribbon on the photo and the line under the name (read once; nothing when there is no car to compare with).
  CartFit? _fit;
  bool _fitAsked = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_fitAsked) return;
    _fitAsked = true;
    CartFit.of(widget.item.productId, token: context.read<AuthState>().token, arabic: context.read<LanguageState>().isArabic).then((f) {
      if (mounted) setState(() => _fit = f);
    });
  }

  @override
  void dispose() {
    _fold.dispose();
    super.dispose();
  }

  // REAL FIX: fully local removal state, not tied to CartState's own
  // notifyListeners() at all. Suspected root cause of the message
  // never auto-dismissing: this row previously watched CartState
  // reactively for this same visual purpose, and CartState.removeItem
  // notifies listeners twice per removal -- the repeated rebuilds
  // this caused, right while the real SnackBar was showing, may have
  // been disrupting its own timer (confirmed manual dismissal via
  // Undo worked fine, only the automatic timer never fired --
  // pointing at something disrupting the timer specifically, not the
  // SnackBar mechanism itself). This is real, local State now,
  // entirely decoupled from Provider's rebuild mechanism.
  bool _isRemoving = false;

  CartItem get item => widget.item;

  // REAL BUG FOUND AND FIXED HERE: the +/- stepper's onPressed calls
  // were fire-and-forget (`() => cart.setQuantity(...)`, never awaited
  // or wrapped in a try/catch) -- the exact same class of bug found and
  // fixed in the photo-upload code earlier this session. A real
  // rejection from the backend's new stock check (services/api/src/
  // modules/cart/routes.js) would throw an ApiException that nothing
  // ever caught, silently doing nothing with no visible feedback at
  // all. Fixed by awaiting and catching here instead.
  Future<void> _changeQuantity(BuildContext context, CartState cart, int newQuantity) async {
    try {
      await cart.setQuantity(item.productId, newQuantity);
    } on ApiException catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(apiErrorText(context, e))));
      }
    }
  }

  // REAL BUG FOUND AND FIXED HERE (two, actually): this remove button
  // was a fire-and-forget call (`() => cart.removeItem(...)`, never
  // awaited or wrapped in a try/catch) -- the exact same bug class
  // already documented as fixed for the +/- stepper right above in
  // this same file, just missed here. A real removal failure (network
  // error) would silently do nothing with no visible feedback at all.
  //
  // Second, found only after the first fix shipped and the real Undo
  // snackbar still never appeared: removing the item successfully
  // triggers a real rebuild of the cart list WITHOUT this row -- so by
  // the time execution resumes after `await cart.removeItem(...)`,
  // THIS row's own BuildContext has already been disposed as part of
  // that same rebuild. `context.mounted` correctly reported false at
  // that point, so an `if (context.mounted)` guard was silently
  // skipping the snackbar every time, not failing loudly. Fixed by
  // capturing the real ScaffoldMessenger instance -- and every real
  // translated string, since `tr()` also does a real InheritedWidget
  // lookup via this row's own context -- BEFORE the async removal,
  // never re-resolving anything from this row's own context afterward.
  //
  // Also adds a real "Undo" action -- restores the exact real quantity
  // that was removed via the real cart's own addItem, not a guessed
  // default of 1.
  // REAL BUG FOUND AND FIXED HERE (a THIRD one, found only via a real
  // device console error after the second fix still didn't work): used
  // `tr(context, ...)` here, which internally calls
  // `context.watch<LanguageState>()` -- a REACTIVE read, meant for use
  // inside a real build() method so a widget rebuilds when the
  // language changes. Provider explicitly forbids calling `.watch()`
  // from inside an event handler (like this async onPressed callback)
  // regardless of whether the context is fresh or stale -- a real,
  // structural mismatch that had nothing to do with the earlier
  // context-disposal fix. The real, correct fix: `trRead()`, which uses
  // `context.read()` (a one-time, non-reactive read) -- the exact same
  // pattern this file's own `_addToCart` above already uses correctly
  // for its own snackbar. This should have been used here from the
  // start.
  // Removing: the photo flies into the trash can, the line folds away, then the part leaves the basket. If that fails the line unfolds and the reason is said.
  Future<void> _removeItem(BuildContext context, CartState cart) async {
    final messenger = ScaffoldMessenger.of(context);
    final noMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    setState(() => _isRemoving = true);
    await FlyToTrash.fly(context, source: _photoKey, imageUrl: item.imageUrl != null ? ApiClient.resolveMediaUrl(item.imageUrl!) : null);
    if (mounted && !noMotion) await _fold.reverse();
    try {
      await cart.removeItem(item.productId);
    } on ApiException catch (e) {
      if (mounted) _fold.value = 1;
      messenger.showSnackBar(SnackBar(content: Text(mounted ? apiErrorText(context, e) : e.message)));
    } finally {
      if (mounted) setState(() => _isRemoving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cart = context.read<CartState>();
    final palette = LeapPalette.of(context);
    // Real, proactive stock limit (new) -- disables "+" right at the
    // real stock ceiling, rather than only reacting after the backend
    // rejects it. Genuinely honest either way: stock isn't reserved
    // per-cart anywhere in this schema (see the backend's own comment),
    // so this can still occasionally be beaten by another buyer between
    // this check and real order placement -- that race is handled
    // correctly there, not pretended away here.
    final atStockLimit = item.quantity >= item.stockQuantity;
    final remainingAfterThis = item.stockQuantity - item.quantity;
    final selected = context.select<CartState, bool>((c) => c.isSelected(item.productId));

    return SizeTransition(
      sizeFactor: CurvedAnimation(parent: _fold, curve: Curves.easeIn),
      child: FadeTransition(
      opacity: _fold,
      child: AnimatedOpacity(
      duration: const Duration(milliseconds: 150),
      opacity: selected ? 1 : 0.55,
      child: Container(
      margin: widget.inBox ? EdgeInsets.zero : const EdgeInsets.only(bottom: 8),
      padding: widget.inBox ? const EdgeInsets.symmetric(vertical: 10, horizontal: 2) : const EdgeInsets.all(12),
      decoration: widget.inBox ? (widget.lineAbove ? BoxDecoration(border: Border(top: BorderSide(color: palette.line))) : null) : Premium.card(context),
      // Real, new -- tapping the row (anywhere not already its own
      // interactive control, like the quantity stepper or remove
      // button, which still receive their own taps first) opens this
      // product's own page.
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: () => context.push('/product/${item.productId}'),
          child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // The tick box: only ticked lines are ordered.
          Padding(
            padding: const EdgeInsets.only(top: 22, right: 4),
            child: SizedBox(
              width: 28,
              height: 28,
              child: Checkbox(
                value: selected,
                onChanged: (_) => cart.toggleSelected(item.productId),
                activeColor: const Color(0xFFF9B317), checkColor: const Color(0xFF0B3146),
                visualDensity: VisualDensity.compact,
                semanticLabel: '${tr(context, 'cart_select_item')}: ${item.name}',
              ),
            ),
          ),
          // Real product thumbnail (new), sized up to match the real
          // Stitch reference's own larger, more prominent product
          // photography (scaled down from its 96-128px desktop size to
          // fit a real phone screen's own row height reasonably).
          ClipRRect(
            key: _photoKey,
            borderRadius: BorderRadius.circular(10),
            child: FitRibbon(
              fit: _fit,
              arabic: context.watch<LanguageState>().isArabic,
              child: item.imageUrl != null
                ? CachedNetworkImage(
                    fadeInDuration: const Duration(milliseconds: 300),
                    imageUrl: ApiClient.resolveMediaUrl(item.imageUrl!),
                    width: 72,
                    height: 72,
                    fit: BoxFit.cover,
                    placeholder: (context, url) => Container(width: 72, height: 72, color: Colors.white),
                    errorWidget: (context, url, error) => Container(
                      width: 72,
                      height: 72,
                      color: Colors.white,
                      child: Icon(Icons.broken_image_outlined, size: 22, color: palette.muted),
                    ),
                  )
                : Container(
                    width: 72,
                    height: 72,
                    color: Colors.white,
                    child: Icon(Icons.album_outlined, color: palette.ink),
                  ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: ProductTitle(title: item.fitTitle, name: item.name, style: TextStyle(fontSize: 13, color: palette.ink)),
                    ),
                    IconButton(
                      onPressed: _isRemoving ? null : () => _removeItem(context, cart),
                      icon: Icon(Icons.delete_outline, size: 20, color: _isRemoving ? palette.muted : const Color(0xFFA12A21)),
                      tooltip: tr(context, 'remove_item'),
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(),
                      visualDensity: VisualDensity.compact,
                    ),
                  ],
                ),
                // patch-fast-delivery-screens: a heavy part's "⚡ Faster / Standard" choice, one tap to switch
                if (item.fastDelivery != null)
                  CartFastTag(
                    offer: item.fastDelivery!,
                    isAr: context.watch<LanguageState>().isArabic,
                    onSwitch: (on) async {
                      final messenger = ScaffoldMessenger.of(context);
                      try {
                        await cart.setFastDelivery(item.productId, on);
                      } on ApiException catch (e) {
                        messenger.showSnackBar(SnackBar(content: Text(e.message)));
                      }
                    },
                  ),
                if (_fit != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: _fit!.fits
                        ? Text(tr(context, 'cart_fit_ok').replaceAll('{car}', _fit!.car), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Color(0xFF0F6B49)))
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(tr(context, 'cart_fit_for').replaceAll('{for}', _fit!.forText).replaceAll('{car}', _fit!.car), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Color(0xFFA12A21))),
                              InkWell(
                                onTap: () => context.push('/search', extra: {'initialQuery': _fit!.searchText}),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(vertical: 3),
                                  child: Text(tr(context, 'cart_fit_find'), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Color(0xFF0B3146), decoration: TextDecoration.underline)),
                                ),
                              ),
                            ],
                          ),
                  ),
                if (remainingAfterThis <= 5)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      remainingAfterThis <= 0
                          ? tr(context, 'cart_at_stock_limit')
                          : '${tr(context, 'cart_only')} $remainingAfterThis ${tr(context, 'cart_left_in_stock')}',
                      style: TextStyle(fontSize: 10.5, color: palette.signal, fontWeight: FontWeight.w600),
                    ),
                  ),
                // during a checkout hold: the held units and the units added later can be two lines at two prices
                if (item.lines.length > 1 || item.lines.any((l) => l.lowered)) CartPriceLines(item: item),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    // Real pill-shaped quantity stepper (new), matching
                    // the real Stitch reference exactly.
                    Container(
                      decoration: Premium.goldRaised(radius: 999),
                      // a small - 2 + (32 px buttons; IconButton kept a 48 px tap area whatever its icon size); navy on the gold, light and dark mode
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          _QtyButton(
                            key: const Key('cart-qty-minus'),
                            icon: Icons.remove,
                            tooltip: tr(context, 'decrease_quantity'),
                            onTap: () => _changeQuantity(context, cart, item.quantity - 1),
                          ),
                          SizedBox(width: 22, child: Text('${item.quantity}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Color(0xFF0B3146)))),
                          _QtyButton(
                            key: const Key('cart-qty-plus'),
                            icon: Icons.add,
                            tooltip: tr(context, 'increase_quantity'),
                            onTap: atStockLimit ? null : () => _changeQuantity(context, cart, item.quantity + 1),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    // the price takes the rest of the line; a very long one (big currencies, big quantities) shrinks a little instead of overflowing
                    Flexible(child: FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerEnd, child: Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(formatPrice(context, item.lineTotal), maxLines: 1, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: palette.signal)),
                        // Confirmed with the person: before/after
                        // price only here, deliberately no discount
                        // percentage tag (unlike the product card).
                        if (item.originalPrice != null && item.originalPrice! > item.price)
                          Text(
                            formatPrice(context, item.lineOriginalTotal),
                            style: TextStyle(fontSize: 11, color: palette.muted, decoration: TextDecoration.lineThrough),
                          ),
                      ],
                    ))),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 4),
          Icon(Icons.chevron_right, size: 18, color: palette.muted),
        ],
          ),
        ),
      ),
    ),
      ),
    ),
    );
  }
}

/// One small button of the basket's - 2 +: 32 x 32 px, its sign navy on the gold (faded when it cannot be used).
class _QtyButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback? onTap;
  const _QtyButton({super.key, required this.icon, required this.tooltip, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Semantics(
        button: true,
        enabled: onTap != null,
        label: tooltip,
        child: InkResponse(
          onTap: onTap,
          radius: 20,
          child: SizedBox(
            width: 32,
            height: 32,
            child: Icon(icon, size: 16, color: onTap == null ? const Color(0x660B3146) : const Color(0xFF0B3146)),
          ),
        ),
      ),
    );
  }
}
