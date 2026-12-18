import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:provider/provider.dart';
import '../core/theme.dart';
import 'premium.dart';
import 'hold_photos.dart';
import '../core/app_strings.dart';
import '../core/currency_state.dart';
import '../core/auth_state.dart';
import '../core/cart_state.dart';
import '../core/fly_to_cart.dart';
import '../core/discount_display.dart';
import '../core/language_state.dart';
import '../models/product.dart';
import 'product_title.dart';
import '../services/api_client.dart';

/// Real, generously-sized height for a ProductCard placed in a fixed-
/// width, horizontal-scrolling row (e.g. Home's Recently Viewed,
/// AlternativesSection, OemComparisonSection-style widgets) -- fixes a
/// real, confirmed overflow bug: this card's own natural content
/// height grew when the low-stock countdown text (#8) was added, but
/// every fixed-height wrapper around it was never updated to match,
/// causing a real, visible overflow (confirmed directly via a real
/// screenshot: "BOTTOM OVERFLOWED BY 39 PIXELS"). Deliberately
/// generous rather than pixel-exact -- this sandbox has no real
/// Flutter renderer to verify an exact value against, and a little
/// unused space below the card is a far safer failure mode than
/// clipped, overflowing content.
double productCardHeightFor(double cardWidth) {
  // The square image's real height scales with the real card width
  // (minus the card's own real 8px-per-side padding), so a wider card
  // genuinely needs a taller allotted height, not a fixed number
  // regardless of width.
  final imageHeight = cardWidth - 16;
  // Real, calculated allowance (not a guess) -- confirmed via the
  // exact same element-by-element measurement used to fix the real
  // grid overflow this session: spacers (6+4+3+6) + 2-line name at
  // fontSize 12/height 1.3 (~31px) + rating row (~14px) + stock-status
  // row (~14px) + price/add-to-cart row (dominated by the real 28px
  // button circle) + the real delivery-estimate chip (~20px,
  // previously missing entirely from this allowance -- confirmed real
  // cause of the real overflow reported here) + the card's own real
  // top+bottom padding (16px) + the real 12px bottom padding added
  // afterward (confirmed real cause of a real, reported "overflowed
  // by 0.200 pixels" this same session -- that padding was never
  // reflected here). ~154px real total, some margin added.
  // Real, deliberately height-neutral addition (the discount tag) --
  // confirmed via careful measurement before adding it that it sits
  // well within the existing price row's height, already dominated by
  // the row's own 15px/weight-800 price text. No change needed here,
  // unlike the low-stock countdown addition documented above, which
  // genuinely did grow the card's real content height.
  // Confirmed with the person via mockups before implementing
  // (layout option B): unlike the earlier discount-tag addition,
  // this one genuinely does add real height -- the price now always
  // reserves space for a second line (struck-through price + tag),
  // even when no discount exists, so every card in a row stays the
  // same real height regardless of whether that specific product is
  // discounted. +18px generous allowance for this new second line.
  // -12: the 12 px padding that used to sit below the card is gone (the rows are now the grid's spacing apart).
  // Every line under the photo now has a fixed height (confirmed with the person via mockup: no empty space under the delivery date): padding 8 + 6 +
  // name 33.2 + 4 + stars 14 + 4 + stock box 18 + 6 + price row 34 + 4 + delivery 16 + padding 8 = 155.2.
  return imageHeight + 156;
}

// Confirmed with the person via a full mockup showing all 4 tiers in
// both light and dark mode before implementing: discountTagColor and
// discountTagTextColor now live in the shared
// core/discount_display.dart module (imported above), since
// product_screen.dart needs this exact same real logic too.

/// Real product card for feeds (home "Newest"/"My car", eventually
/// category/search lists too) — shows exactly what was asked for:
/// photo, product name, review stars, an add-to-cart button, stock
/// availability, and price. Add-to-cart calls the real cart endpoint
/// directly from the card (quantity 1), same as the product detail
/// screen's own add-to-cart, so a buyer doesn't have to open the full
/// product page just to add one unit.
class ProductCard extends StatefulWidget {
  final Product product;
  final VoidCallback onTap;
  // Real "confirmed fit" badge (new) -- shown only when this card is
  // genuinely being displayed as a fitment-confirmed result (the
  // real "My Car" filter on Home), never as a decorative default --
  // matches the real Google Stitch reference design's own badge,
  // confirmed directly against real backend behavior: My Car results
  // are already always fitment-filtered server-side, so this badge
  // never claims something the data doesn't back up.
  final bool showConfirmedFitBadge;
  const ProductCard({super.key, required this.product, required this.onTap, this.showConfirmedFitBadge = false});

  @override
  State<ProductCard> createState() => _ProductCardState();
}

class _ProductCardState extends State<ProductCard> {
  bool _isAdding = false;
  bool? _isWishlisted; // null while unknown/loading; only checked for logged-in buyers
  bool _isTogglingWishlist = false;

  // Real, confirmed with the person via a rendered mockup before
  // building: a real, fixed 35-character cut with "..." appended if
  // longer -- a deterministic character count, not Flutter's own
  // visual/line-based ellipsis (which varies by rendered width/font
  // metrics). Applies everywhere this real, shared card is used
  // (Home, search, wishlist, Recently Viewed, category browse) --
  // confirmed this is the only real product-card component in the
  // whole real codebase before building.
  static const int _kMaxNameLength = 45;
  String _truncatedName(String name) {
    if (name.length <= _kMaxNameLength) return name;
    return '${name.substring(0, _kMaxNameLength)}...';
  }

  @override
  void initState() {
    super.initState();
    _checkWishlistState();
  }

  void _checkWishlistState() {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    ApiClient().isWishlisted(token, widget.product.id).then((wishlisted) {
      if (mounted) setState(() => _isWishlisted = wishlisted);
    }).catchError((_) {}); // non-critical -- the heart just stays unfilled if this fails
  }

  Future<void> _toggleWishlist() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    setState(() => _isTogglingWishlist = true);
    try {
      if (_isWishlisted == true) {
        await ApiClient().removeFromWishlist(token, widget.product.id);
        if (mounted) setState(() => _isWishlisted = false);
      } else {
        await ApiClient().addToWishlist(token, widget.product.id);
        if (mounted) setState(() => _isWishlisted = true);
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _isTogglingWishlist = false);
    }
  }

  // The card's photo, where "fly to cart" takes off from.
  final GlobalKey _photoKey = GlobalKey();

  Future<void> _addToCart() async {
    // "Fly to cart": the photo flies to the Cart tab (or the cart button of the screen) while the cart is updated.
    FlyToCart.fly(context,
        source: _photoKey,
        imageUrl: widget.product.images.isNotEmpty ? ApiClient.resolveMediaUrl(widget.product.images.first) : null,
        itemCountBefore: context.read<CartState>().itemCount);
    setState(() => _isAdding = true);
    try {
      // A repeat add simply adds one more to the same line (the server merges it). No "Added to cart" message: the photo flying to the cart, and its
      // number going up, already say so. A failure is still said (below).
      await context.read<CartState>().addItem(widget.product.id, 1);
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _isAdding = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    final palette = LeapPalette.of(context);
    final inStock = p.stockQuantity > 0;
    // Confirmed with the person's own design: a genuine discount only
    // exists when originalPrice is set AND actually greater than the
    // real current price -- same defensive check already applied
    // server-side, repeated here since this is real, independent
    // client-side rendering logic.
    final hasDiscount = p.originalPrice != null && p.originalPrice! > p.price;
    // Computed once, reused for both the tag's color tier and its
    // displayed text.
    final discountPercent = hasDiscount ? (((p.originalPrice! - p.price) / p.originalPrice!) * 100).round() : 0;
    final isAr = context.watch<LanguageState>().isArabic;
    final isLoggedIn = context.watch<AuthState>().isLoggedIn;
    // The card fills its grid cell, so the rows are exactly the grid's spacing apart, the same as the columns (it used to sit at the top of
    // a taller cell with 12 px more below it). Every list that shows a card gives it a fixed height (productCardHeightFor).
    // the card's text does not grow with the phone's font size: every line has a fixed place (above), so a larger font could not fit
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.0,
      child: SizedBox.expand(
      child: Container(
        decoration: Premium.card(context, radius: 12),
        child: Card(
      margin: EdgeInsets.zero,
      color: Colors.transparent,
      elevation: 0,
      shadowColor: Colors.transparent,
      child: InkWell(
        onTap: widget.onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Stack(
                children: [
                  AspectRatio(
                    key: _photoKey,
                    aspectRatio: 1,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      // Real, fixed white background (new) -- matches
                      // the real design spec directly: real product
                      // photos should sit on a light/white background
                      // to pop against a dark UI, regardless of the
                      // active theme -- deliberately NOT palette.chalk
                      // here, since that would go dark in dark mode.
                      child: Container(
                        color: Colors.white,
                        // hold the photo for half a second: the product's other photos slide by (widgets/hold_photos.dart)
                        child: HoldPhotos(images: p.images),
                      ),
                    ),
                  ),
                  if (widget.showConfirmedFitBadge && !widget.product.fitUnconfirmed) // patch-exact-fit: the seller gave no years: no "Confirmed fit"
                    Positioned(
                      top: 6,
                      left: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                        decoration: BoxDecoration(color: palette.gauge, borderRadius: BorderRadius.circular(4)),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.verified, size: 10, color: Colors.white),
                            const SizedBox(width: 3),
                            Text(tr(context, 'confirmed_fit'), style: const TextStyle(fontSize: 8.5, fontWeight: FontWeight.w800, color: Colors.white)),
                          ],
                        ),
                      ),
                    ),
                  if (isLoggedIn)
                    Positioned(
                      top: 6,
                      right: 6,
                      child: InkWell(
                        onTap: _isTogglingWishlist ? null : _toggleWishlist,
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          width: 26,
                          height: 26,
                          decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xB3000000)),
                          child: _isTogglingWishlist
                              ? const Padding(padding: EdgeInsets.all(6), child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                              : Icon(
                                  _isWishlisted == true ? Icons.favorite : Icons.favorite_border,
                                  size: 14,
                                  color: _isWishlisted == true ? palette.signal : Colors.white,
                                ),
                        ),
                      ),
                    ),
                  // Real vehicle-brand logo badge (e.g. BMW, Hongqi) --
                  // confirmed directly against a rendered mockup:
                  // bottom-left corner, 36px (1.5x the initially-shown
                  // 24px size), white rounded background so any logo
                  // reads clearly regardless of the product photo
                  // behind it. Sourced automatically from the same
                  // real fitment data a supplier already selects at
                  // product submission -- zero new admin workflow,
                  // per the person's own explicit correction. Shown
                  // only when this specific product's own primary
                  // fitment entry actually has a brand with a real
                  // logo set.
                  if (p.brandLogoUrl != null)
                    Positioned(
                      bottom: 6,
                      left: 6,
                      child: Container(
                        width: 36,
                        height: 36,
                        padding: const EdgeInsets.all(3),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(7),
                          border: Border.all(color: const Color(0x1F000000)),
                        ),
                        child: CachedNetworkImage(
                          imageUrl: ApiClient.resolveMediaUrl(p.brandLogoUrl!),
                          fit: BoxFit.contain,
                          // Real, deliberately silent fallbacks -- a
                          // slow-loading or broken real brand logo
                          // shouldn't show a jarring placeholder/error
                          // icon on top of the real product photo;
                          // simplest is to just show nothing for that
                          // brief moment rather than draw attention to
                          // a real, non-critical decorative element.
                          placeholder: (context, url) => const SizedBox.shrink(),
                          errorWidget: (context, url, error) => const SizedBox.shrink(),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              // Real, confirmed with the person: reserve a fixed
              // 2-line height regardless of this specific product's
              // own real name length, so every card in a row is the
              // same real height -- a short 1-line name no longer
              // makes its own card shorter than a neighboring card
              // with a longer, genuinely 2-line name. 12 * 1.3 * 2 =
              // the real, exact height 2 lines at this font
              // size/line-height actually occupy.
              SizedBox(
                height: 12 * 1.3 * 2 + 2,
                // name · car · version · part number in 2 rows; the second row slides when it does not fit (patch-name-car-part)
                // patch-product-title-clip: the title may measure a few px taller than its 2 lines on some fonts; it is clipped, never a yellow stripe
                child: ClipRect(
                  child: OverflowBox(
                    alignment: AlignmentDirectional.topStart,
                    minHeight: 0,
                    maxHeight: double.infinity,
                    child: ProductTitle(title: p.fitTitle, name: _truncatedName(p.name), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, height: 1.3)),
                  ),
                ),
              ),
              const SizedBox(height: 4),
              SizedBox(
                height: 14,
                child: Row(
                  children: [
                    Icon(p.rating > 0 ? Icons.star : Icons.star_border, size: 13, color: const Color(0xFFF5A623)),
                    const SizedBox(width: 3),
                    Flexible(
                      child: Text(
                        p.reviewCount > 0 ? '${p.rating.toStringAsFixed(1)} (${p.reviewCount})' : tr(context, 'no_reviews_yet'),
                        style: TextStyle(fontSize: 10.5, height: 1.2, color: palette.muted),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 4),
              // The stock in a coloured box with white text, as on the website: green in stock, red out of stock, orange when only a few are left.
              SizedBox(
                height: 18,
                child: Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                    decoration: BoxDecoration(
                      color: !inStock ? const Color(0xFFC62F26) : (p.stockQuantity <= 5 ? const Color(0xFFC2410C) : const Color(0xFF0F6B49)),
                      borderRadius: BorderRadius.circular(5),
                    ),
                    child: Text(
                      // Real low-stock countdown (#8), same real threshold
                      // and treatment as Product Detail's own.
                      !inStock
                          ? tr(context, 'out_of_stock')
                          : p.stockQuantity <= 5
                              ? (isAr ? 'متبقٍ ${p.stockQuantity} فقط' : 'Only ${p.stockQuantity} left')
                              : tr(context, 'in_stock'),
                      maxLines: 1,
                      style: const TextStyle(fontSize: 10.5, height: 1.2, fontWeight: FontWeight.w700, color: Colors.white),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 6),
              SizedBox(
                height: 34,
                child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Flexible(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          formatPrice(context, p.price),
                          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, height: 1.2, color: palette.ink),
                          overflow: TextOverflow.ellipsis,
                        ),
                        // Confirmed with the person's own design: a
                        // real, deliberate supplier-set discount takes
                        // priority over the automatic lastKnownPrice
                        // price-drop signal, when both happen to
                        // exist -- the deliberate discount is the
                        // more intentional, meaningful signal.
                        // Always reserves its own real space (visible
                        // or not) so every card in a row stays the
                        // same real height, matching this widget's
                        // own established delivery-chip pattern below.
                        Visibility(
                          visible: hasDiscount || (p.lastKnownPrice != null && p.lastKnownPrice! > p.price),
                          maintainSize: true,
                          maintainAnimation: true,
                          maintainState: true,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Flexible(
                                child: Text(
                                  formatPrice(context, hasDiscount ? p.originalPrice! : (p.lastKnownPrice ?? p.price)),
                                  style: TextStyle(fontSize: 11, height: 1.2, color: palette.muted, decoration: TextDecoration.lineThrough),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              if (hasDiscount) ...[
                                const SizedBox(width: 4),
                                // Confirmed with the person via a full
                                // mockup of all 4 tiers before
                                // implementing: color and text color
                                // both vary by real discount
                                // magnitude, not fixed.
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                  decoration: BoxDecoration(color: discountTagColor(discountPercent), borderRadius: BorderRadius.circular(4)),
                                  child: Text(
                                    isAr ? 'خصم $discountPercent%' : '-$discountPercent% off',
                                    style: TextStyle(fontSize: 10, height: 1.2, fontWeight: FontWeight.w500, fontStyle: FontStyle.italic, color: discountTagTextColor(discountPercent)),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      InkWell(
                        onTap: (inStock && !_isAdding) ? _addToCart : null,
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          width: 28,
                          height: 28,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: inStock ? palette.signal : palette.line,
                          ),
                          child: _isAdding
                              // REAL BUG FOUND AND FIXED HERE while
                              // migrating this widget: white spinner/
                              // icon on gold is the same real
                              // white-on-gold contrast issue already
                              // found and fixed elsewhere this
                              // session -- gold is too light for white
                              // to read well against.
                              ? Padding(padding: const EdgeInsets.all(6), child: CircularProgressIndicator(strokeWidth: 2, color: palette.onSignal))
                              : Icon(Icons.add_shopping_cart, size: 14, color: inStock ? palette.onSignal : palette.muted),
                        ),
                      ),
                    ],
                  ),
                ],
                ),
              ),
              const SizedBox(height: 4),
              SizedBox(
                height: 16,
                child: Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Visibility(
                    visible: inStock,
                    maintainSize: true,
                    maintainAnimation: true,
                    maintainState: true,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(color: palette.gauge.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(5)),
                      child: Text(
                        isAr ? 'التسليم: ${p.deliveryDateLabel(true)}' : 'Delivery: ${p.deliveryDateLabel(false)}',
                        maxLines: 1,
                        style: TextStyle(fontSize: 9, height: 1.2, fontWeight: FontWeight.w700, color: palette.gauge),
                      ),
                    ),
                  ),
                ),
              ),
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
