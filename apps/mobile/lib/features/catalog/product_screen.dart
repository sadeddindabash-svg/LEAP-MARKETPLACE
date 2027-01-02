import 'dart:math' as math;      // patch-product-sliver-bar
import 'package:flutter/material.dart';
import '../../widgets/page_menu_button.dart';      // patch-leap-decides-share
import 'package:flutter/services.dart';
import '../../widgets/premium.dart';
import 'package:go_router/go_router.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:video_player/video_player.dart';      // patch-app-product-video
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/api_error_text.dart';
import '../../core/currency_state.dart';
import '../../core/auth_state.dart';
import '../../core/cart_state.dart';
import '../../core/fly_to_cart.dart';
import '../../core/discount_display.dart';
import '../../widgets/deal_countdown.dart';
import '../../core/config/app_config.dart';
import '../../widgets/fits_spec_row.dart';
import '../../core/language_state.dart';
import '../../models/product.dart';
import '../../models/vehicle.dart';
import '../../models/fit_verdict.dart';
import '../../widgets/fit_version_note.dart';
import '../../widgets/product_title.dart';
import '../../widgets/product_gone_view.dart';
import '../../services/api_client.dart';
import '../../core/visit_counter.dart';      // patch-visitors
import '../../widgets/reviews_section.dart';
import '../../widgets/alternatives_section.dart';
import '../../widgets/oem_comparison_section.dart';
import '../../widgets/product_photos_section.dart';
import '../../widgets/same_brand_section.dart';
import '../../widgets/newest_products_section.dart';
import '../../widgets/fast_delivery.dart';      // patch-fast-delivery-screens
import '../../widgets/top_selling.dart';      // patch-top-selling-app

/// BUY-022: product detail with fitment confirmation, stock, and delivery
/// estimate. BUY-030: adds to a cart that is later split by supplier at
/// checkout (see checkout_screen.dart) — the add-to-cart call below is a
/// real network request to services/api/cart, not local-only state.
///
/// Deliberately shows NO supplier identity anywhere on this screen —
/// buyers should never see who the supplier is; the backend itself never
/// sends that field to a buyer-facing request (see
/// services/api/src/modules/catalog/routes.js's toBuyerProductDto), so
/// this isn't a UI choice hiding data that's still there, the data
/// genuinely never arrives.
///
/// Shows the real name/description in whichever language the buyer has
/// selected in Account settings (see LanguageState) — the backend
/// resolves this server-side via the `lang` query param, so this screen
/// never sees the Chinese original or the "wrong" language's translation.
class ProductScreen extends StatefulWidget {
  final String productId;
  const ProductScreen({super.key, required this.productId});

  @override
  State<ProductScreen> createState() => _ProductScreenState();
}

class _ProductScreenState extends State<ProductScreen> {
  Future<Product>? _productFuture;
  int _qty = 1;
  bool _isAdding = false;
  bool _fast = false;      // patch-fast-delivery-screens: "⚡ Faster delivery" switched on
  String? _loadedForLanguage;
  // Real fitment confirmation (new) -- closes a real gap: the
  // product's own real fitsVehicleIds data was never shown anywhere on
  // this screen before. Fetches the buyer's real garage once, finds
  // their real default vehicle (if any), and checks it directly
  // against this real product's own real fitment list -- only ever
  // shown as confirmed when that real match genuinely exists, never a
  // decorative default.
  Vehicle? _defaultVehicle;
  Map<String, dynamic>? _top;      // patch-top-selling-app: the "Best seller" badge and "also bought"
  bool _visitCounted = false;      // patch-visitors: the product view is counted once, not again when the language changes

  void _ensureLoaded(String language) {
    if (_loadedForLanguage != language) {
      _loadedForLanguage = language;
      _productFuture = ApiClient().fetchProductById(widget.productId, lang: language);
      ProductTopSelling.load(widget.productId, language == 'ar').then((d) { if (mounted) setState(() => _top = d); });      // patch-top-selling-app
      if (!_visitCounted) { _visitCounted = true; VisitCounter.instance.count('product', productId: widget.productId); }      // patch-visitors
      // Real recently viewed products (migration 032), synced to the
      // real buyer's account -- confirmed scope: logged-in buyers
      // only, since a real guest has no account for this to sync to.
      // Real, best-effort, fire-and-forget -- a genuine failure here
      // should never block viewing the actual product.
      final token = context.read<AuthState>().token;
      if (token != null) {
        ApiClient().recordProductView(token, widget.productId).catchError((_) {});
        ApiClient().fetchMyGarage(token).then((vehicles) {
          if (mounted && vehicles.isNotEmpty) {
            setState(() => _defaultVehicle = vehicles.firstWhere((v) => v.isDefault, orElse: () => vehicles.first));
          }
        }).catchError((_) {});
      }
    }
  }

  // Real shareable product link -- see AppConfig.storefrontUrl's own
  // comment for the fix: this used to point at a domain that never
  // existed. Now points at the real, working product page
  // apps/web-storefront actually serves. Deep-linking (tapping this
  // link reopening THIS app directly to the product, rather than a
  // browser) is a real, separate, larger follow-up -- it needs real
  // platform config (Android App Links / iOS Universal Links, each
  // requiring a real hosted verification file on a real production
  // domain) that can't be meaningfully built or verified without one.
  // A real, working web link that opens in any browser and shows the
  // real product is still a genuine improvement over a dead domain.
  Future<void> _shareProduct() async {
    try {
      final product = await _productFuture;
      if (product == null) return;
      final url = '${AppConfig.storefrontUrl}/products/${widget.productId}?s=sheet';      // patch-visitors: ?s= counts who opens the shared link
      // REAL BUG FOUND AND FIXED HERE: this originally called
      // SharePlus.instance.share(ShareParams(...)) -- a real, wrong
      // assumption about which share_plus API version was in use.
      // The real installed version (10.1.4, per pubspec's ^10.1.2
      // constraint) does not have that class at all -- confirmed by
      // the real compile error. Reverted to the long-stable, classic
      // static Share.share(...) method instead.
      // patch-leap-decides-share: the name, the price and the shop's name above the link (the link itself shows the photo, name and description
      // in WhatsApp and other apps: the product page's preview card)
      if (!mounted) return;
      final currency = context.read<CurrencyState>();
      final converted = currency.convert(product.price);
      final priceText = '${(converted ?? product.price).round()} ${converted == null ? 'USD' : currency.currencyCode}';
      final shared = await Share.share('${product.name}\n$priceText · Leap Auto Parts\n$url', subject: product.name);
      // patch-visitors: counted unless the share menu was closed (the app picked is known only when the phone says it)
      if (shared.status != ShareResultStatus.dismissed) VisitCounter.instance.count('share', productId: widget.productId, channel: VisitCounter.channelOf(shared.raw));
    } catch (_) {
      // Real, honest fallback -- if the product hasn't loaded yet or
      // failed to load, there's nothing meaningful to share.
    }
  }

  // The product's photo, where "fly to cart" takes off from.
  final GlobalKey _photoKey = GlobalKey();

  Future<void> _addToCart(Product product) async {
    final cart = context.read<CartState>();
    // "Fly to cart": the photo flies to the cart button at the top of this screen while the cart is updated.
    FlyToCart.fly(context, source: _photoKey, imageUrl: product.images.isNotEmpty ? ApiClient.resolveMediaUrl(product.images.first) : null, itemCountBefore: cart.itemCount);
    setState(() => _isAdding = true);
    try {
      await cart.addItem(product.id, _qty, fastDelivery: product.fastDelivery != null ? _fast : null);      // patch-fast-delivery-screens
      // No "Added to cart" message: the photo flying to the cart, and its number going up, already say so. A failure is still said (below).
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(apiErrorText(context, e))));
      }
    } finally {
      if (mounted) setState(() => _isAdding = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final language = context.watch<LanguageState>().language;
    _ensureLoaded(language);

    // patch-product-sliver-bar: this plain bar only while the product loads or when it cannot be shown; a loaded product has its own bar (_ProductSliverBar)
    final plainBar = AppBar(
        title: Text(language == 'ar' ? 'تفاصيل المنتج' : 'Item details'),
        actions: [
          // The cart, with its number: where an added part lands ("fly to cart"), and a way to the cart from here.
          FlyCartTarget(
            child: IconButton(
              tooltip: tr(context, 'nav_cart'),
              onPressed: () => context.go('/cart'),
              icon: FlyCartCount(
                itemCount: context.watch<CartState>().itemCount,
                builder: (context, count) => count > 0
                    ? Badge(label: Text(count > 99 ? '99+' : '$count'), child: const Icon(Icons.shopping_cart_outlined))
                    : const Icon(Icons.shopping_cart_outlined),
              ),
            ),
          ),
          IconButton(icon: const Icon(Icons.share_outlined), onPressed: _shareProduct, tooltip: language == 'ar' ? 'مشاركة' : 'Share'),
          const PageMenuButton(),      // patch-leap-decides-share
        ],
      );
    return Scaffold(
      backgroundColor: Theme.of(context).brightness == Brightness.dark ? null : const Color(0xFFEEF2F6),      // patch-app-navy-product: light navy-grey page
      body: FutureBuilder<Product>(
        future: _productFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return Scaffold(appBar: plainBar, body: const Center(child: CircularProgressIndicator()));
          }
          // deleted by the admin: an old order, a notification or a shared link can still lead here
          if (snapshot.hasError && ProductGoneView.isGone(snapshot.error)) {
            return Scaffold(appBar: plainBar, body: ProductGoneView(language: language));
          }
          if (snapshot.hasError) {
            return Scaffold(appBar: plainBar, body: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text('${tr(context, 'could_not_load_product')}\n${snapshot.error}', textAlign: TextAlign.center, style: TextStyle(color: LeapPalette.of(context).muted)),
              ),
            ));
          }
          final product = snapshot.data!;
          return _ProductDetailBody(
            product: product,
            language: language,
            qty: _qty,
            isAdding: _isAdding,
            defaultVehicle: _defaultVehicle,
            onQtyChanged: (q) => setState(() => _qty = q),
            onAddToCart: () => _addToCart(product),
            fastOn: _fast,
            onFastChanged: (v) => setState(() => _fast = v),      // patch-fast-delivery-screens
            photoKey: _photoKey,
            onShare: _shareProduct,
            top: _top,      // patch-top-selling-app-fix: the body draws the badge and "also bought"
          );
        },
      ),
    );
  }
}

class _ProductDetailBody extends StatelessWidget {
  final Product product;
  final String language;
  final int qty;
  final bool isAdding;
  final Vehicle? defaultVehicle;
  final ValueChanged<int> onQtyChanged;
  final VoidCallback onAddToCart;
  final GlobalKey photoKey;
  final VoidCallback onShare;
  // patch-fast-delivery-screens
  final bool fastOn;
  final ValueChanged<bool> onFastChanged;
  final Map<String, dynamic>? top;      // patch-top-selling-app-fix: the "Best seller" badge and "also bought" (null: nothing shows)

  const _ProductDetailBody({
    required this.product,
    required this.language,
    required this.qty,
    required this.isAdding,
    required this.defaultVehicle,
    required this.onQtyChanged,
    required this.onAddToCart,
    required this.photoKey,
    required this.onShare,
    this.fastOn = false,
    required this.onFastChanged,
    this.top,
  });

  bool get _isAr => language == 'ar';

  // The exact field labels requested, bilingual. Only these product-page
  // labels are translated in this pass — see LanguageState's header
  // comment for the honest scope boundary on the rest of the app's UI.
  String get _lBrand => _isAr ? 'الماركة' : 'Brand';
  String get _lModel => _isAr ? 'الموديل' : 'Model';
  String get _lYear => _isAr ? 'السنة' : 'Year';
  String get _lPartNo => _isAr ? 'رقم القطعة' : 'Part No.';
  String get _lDescription => _isAr ? 'الوصف' : 'Description';
  String get _lDimensions => _isAr ? 'الأبعاد' : 'Dimensions';
  String get _lWeight => _isAr ? 'الوزن' : 'Weight';
  String get _lNotSpecified => _isAr ? 'غير محدد' : 'Not specified';

  // Real, deliberate fallback-only map now -- confirmed with the
  // person: a supplier's own real country is now admin-editable to
  // any real value (both English and Arabic, via the admin portal),
  // so shipsFromCountryAr (the real, admin-provided translation) is
  // always checked FIRST. This map only remains as a fallback for
  // existing real suppliers who haven't had that new real field
  // filled in yet -- 'China' already has a real, confirmed-correct
  // translation, so it's kept rather than showing raw English to an
  // Arabic buyer in the meantime.
  static const _arabicCountryNames = {'China': 'الصين'};
  String _countryName(String? country, String? countryAr) {
    if (country == null) return '';
    if (!_isAr) return country;
    return countryAr?.isNotEmpty == true ? countryAr! : (_arabicCountryNames[country] ?? country);
  }

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    // Confirmed with the person's own design (already established for
    // ProductCard): a genuine discount only exists when originalPrice
    // is set AND actually greater than the real current price.
    final hasDiscount = product.originalPrice != null && product.originalPrice! > product.price;
    // patch-fast-delivery-screens: a heavy part that can go faster (Delivery Rules > Faster delivery): the switch, its date and its price
    final FastDeliveryOffer? fast = product.fastDelivery != null && product.stockQuantity > 0 && !product.deliveryHidden ? product.fastDelivery : null;
    final fastActive = fast != null && fastOn;
    final shownPrice = product.price + (fastActive ? fast.extraUsd : 0);      // patch-fast-delivery-app-fix: no '!' (Dart knows it is set)
    String shownDate(bool isAr) => fastActive ? Product.dateLabelFor(fast.days, fast.range, isAr) : product.deliveryDateLabel(isAr);
    final discountPercent = hasDiscount ? (((product.originalPrice! - product.price) / product.originalPrice!) * 100).round() : 0;
    // Real fitment confirmation check (new) -- only ever true when a
    // real default vehicle exists AND this real product's own real
    // fitsVehicleIds genuinely includes it.
    // The buyer's VERSION counts when the part is narrowed to some versions (a part that is not narrowed fits every version, as before).
    final fitResult = defaultVehicle == null || !defaultVehicle!.hasYear      // patch-garage-optional-year: no exact check without the year
        ? null
        : fitVerdict(generationId: defaultVehicle!.generationId, year: defaultVehicle!.year, versionId: defaultVehicle!.versionId, fitsVehicleIds: product.fitsVehicleIds, fitVersions: product.fitVersions);
    final isConfirmedFit = fitResult != null && fitResult.confirmed;

    return Stack(
      children: [
        CustomScrollView(
          slivers: [
            _ProductSliverBar(product: product, isAr: _isAr, isConfirmedFit: isConfirmedFit, photoKey: photoKey, onShare: onShare),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
              sliver: SliverList(
                delegate: SliverChildListDelegate([
            // B (confirmed with the person via mockup): the photo and the part's details (name, stock and delivery, seller, price) in ONE raised card, with the
            // same 3D look as every card in the app.
            Container(
              padding: const EdgeInsets.all(10),
              decoration: Premium.cardFor(palette, radius: 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
            // patch-product-sliver-bar: the photos (and the confirmed-fit badge) are in the top bar now
            ProductTitle(title: product.fitTitle, name: product.name, full: true, navyPartNo: true, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18, color: _dark(context) ? palette.ink : _navyInk)),      // patch-app-navy-product: dark navy title, navy part-number pill
            ProductTopSelling.badge(context, top),      // patch-top-selling-app
            // patch-all-first-oe-note: the seller gave no years: one short line right under the part number (no more text: the page stays light)
            if (product.fitUnconfirmed && (product.oemNumber ?? '').trim().isNotEmpty)
              Container(
                key: const Key('fit-unconfirmed-note'),
                width: double.infinity,
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
                decoration: BoxDecoration(color: _dark(context) ? palette.chalk : const Color(0xFFEEF3F7), border: Border.all(color: _dark(context) ? palette.line : const Color(0xFFD6E1EA)), borderRadius: BorderRadius.circular(10)),
                // patch-app-navy-product: light navy-grey, a navy "!" circle, no gold edge
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 18,
                      height: 18,
                      margin: const EdgeInsetsDirectional.only(end: 8, top: 1),
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(color: _navyInk, shape: BoxShape.circle),
                      child: const Text('!', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w900, height: 1)),
                    ),
                    Expanded(child: Text(tr(context, 'fit_check_oe').replaceAll('{oe}', product.oemNumber!.trim()), style: TextStyle(fontSize: 12.5, height: 1.4, color: _dark(context) ? palette.ink : const Color(0xFF29465B)))),
                  ],
                ),
              ),
            FitVersionNote(verdict: fitResult, vehicle: defaultVehicle, versionNames: product.fitVersionNames, onChooseVersion: () => context.push('/garage')),
            const SizedBox(height: 12),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // patch-app-navy-product: ONE navy delivery card: "Expected delivery", the glowing stock pill (A), the date large,
                // standard or faster under it, and the faster switch inside (design C). Low stock: an amber "Only N left" pill.
                DeliveryCard(
                  stockQuantity: product.stockQuantity,
                  dateText: shownDate(_isAr),
                  isAr: _isAr,
                  fast: fast,
                  fastOn: fastActive,
                  sooner: fast == null ? 0 : product.estimatedDeliveryDays - fast.days,
                  onFastChanged: onFastChanged,
                ),
                // Real, anonymous supplier signals (#73, #74) -- never
                // the supplier's own name or identity.
                if (product.isVerifiedSeller || product.shipsFromCountry != null) ...[
                  const SizedBox(height: 6),
                  const SizedBox(height: 4),
                  Wrap(      // patch-app-navy-product: soft chips: verified on gold, ships-from on mist
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      if (product.isVerifiedSeller)
                        _InfoChip(
                          gold: true,
                          children: [
                            const Icon(Icons.verified, size: 14, color: Color(0xFFB7860F)),
                            const SizedBox(width: 4),
                            Text(_isAr ? 'بائع موثّق' : 'Verified seller', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: _dark(context) ? palette.ink : const Color(0xFF6B4E00))),
                          ],
                        ),
                      if (product.shipsFromCountry != null)
                        _InfoChip(
                          children: [
                            // the flag of the supplier's country (confirmed with the person via mockup); a country not in the list keeps the globe
                            supplierFlagIcon(product.shipsFromCountry) ?? Icon(Icons.public, size: 14, color: palette.muted),
                            const SizedBox(width: 4),
                            Text(
                              _isAr
                                  ? 'يشحن من مستودع ${_countryName(product.shipsFromCountry, product.shipsFromCountryAr)}'
                                  : 'Ships from ${product.shipsFromCountry} Warehouse',
                              style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: _dark(context) ? palette.muted : const Color(0xFF29465B)),
                            ),
                          ],
                        ),
                    ],
                  ),
                ],
              ],
            ),
            const SizedBox(height: 16),
            // patch-app-navy-product: the price row has its label; a gold tag when faster delivery is on
            Text(_isAr ? 'السعر' : 'Price', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: palette.muted)),
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 10,
              runSpacing: 4,
              children: [
                Text(formatPrice(context, shownPrice), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 26, color: _dark(context) ? palette.signal : _navyInk)),      // patch-fast-delivery-screens: + the extra when on
                if (fastActive)
                  Container(
                    key: const Key('price-fast-tag'),
                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                    decoration: BoxDecoration(color: const Color(0xFFFFF4D6), border: Border.all(color: const Color(0xFFF8B11B)), borderRadius: BorderRadius.circular(999)),
                    child: Text(_isAr ? '⚡ شامل التوصيل الأسرع' : '⚡ incl. faster delivery', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: Color(0xFF7A5300))),
                  ),
                if (hasDiscount) ...[
                  Text(
                    formatPrice(context, product.originalPrice!),
                    style: TextStyle(fontSize: 15, color: palette.muted, decoration: TextDecoration.lineThrough),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: discountTagColor(discountPercent), borderRadius: BorderRadius.circular(5)),
                    child: Text(
                      _isAr ? 'خصم $discountPercent%' : '-$discountPercent% off',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, fontStyle: FontStyle.italic, color: discountTagTextColor(discountPercent)),
                    ),
                  ),
                ],
              ],
            ),
            // the deal countdown, while a discount with an end is running (confirmed with the person via mockup, option B)
            if (hasDiscount && product.discountEndsAt != null)
              Padding(padding: const EdgeInsets.only(top: 10), child: DealCountdown(endsAt: product.discountEndsAt!, isAr: _isAr)),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Container(
              decoration: Premium.cardFor(palette, radius: 12),
              clipBehavior: Clip.antiAlias,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    color: palette.card,
                    child: Row(
                      children: [
                        Icon(Icons.settings_suggest_outlined, size: 16, color: palette.signal),
                        const SizedBox(width: 8),
                        Text(_isAr ? 'المواصفات الفنية' : 'Technical Specifications', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: palette.ink)),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Column(
                      children: (() {
                        // A part that fits many vehicles: ONE "Fits" row with every model and its years, instead of the first car's brand, model and year. An older server (no fitGroups) keeps the three old rows.
                        final fitGroups = product.fitGroups;
                        final rows = <Widget>[
                          if (fitGroups != null)
                            FitsSpecRow(index: 0, groups: fitGroups, groupCount: product.fitGroupCount, vehicleCount: product.fitVehicleCount)
                          else ...[
                            _SpecRow(index: 0, label: _lBrand, value: product.brand ?? _lNotSpecified),
                            _SpecRow(index: 1, label: _lModel, value: product.model ?? _lNotSpecified),
                            _SpecRow(index: 2, label: _lYear, value: product.year?.toString() ?? _lNotSpecified),
                          ],
                          _SpecRow(index: fitGroups != null ? 1 : 3, label: _lPartNo, value: product.oemNumber ?? _lNotSpecified),
                        ];
                        // Confirmed with the person, seeded from their
                        // own real spreadsheet: every real attribute
                        // that's been added, listed right here.
                        for (final attr in product.attributes) {
                          rows.add(_SpecRow(index: rows.length, label: attr.name, value: attr.value));
                        }
                        rows.add(_SpecRow(
                          index: rows.length,
                          label: _lDimensions,
                          value: (product.lengthCm != null && product.widthCm != null && product.heightCm != null)
                              ? '${product.lengthCm} × ${product.widthCm} × ${product.heightCm} ${_isAr ? "سم" : "cm"}'
                              : _lNotSpecified,
                        ));
                        rows.add(_SpecRow(index: rows.length, label: _lWeight, value: product.weightKg != null ? '${product.weightKg} ${_isAr ? "كغم" : "kg"}' : _lNotSpecified));
                        rows.add(_SpecRow(
                          index: rows.length,
                          label: _lDescription,
                          value: (product.description?.isNotEmpty ?? false) ? product.description! : _lNotSpecified,
                          isLast: true,
                        ));
                        return rows;
                      })(),
                    ),
                  ),
                ],
              ),
            ),
            OemComparisonSection(productId: product.id, isAr: _isAr),
            ReviewsSection(productId: product.id, isAr: _isAr),
            ProductPhotosSection(images: product.images, isAr: _isAr),
            ProductTopSelling.alsoBought(context, top),      // patch-top-selling-app
            AlternativesSection(productId: product.id, isAr: _isAr),
            SameBrandSection(productId: product.id, isAr: _isAr),
            NewestProductsSection(productId: product.id, isAr: _isAr),
                ]),
              ),
            ),
          ],
        ),
        Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: _navyInk, borderRadius: const BorderRadius.vertical(top: Radius.circular(18)), boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.18), blurRadius: 16, offset: const Offset(0, -4))]),      // patch-app-navy-product: navy bar
            child: SafeArea(
              top: false,
              child: Row(
                children: [
                  // Real pill-shaped quantity stepper (new), matching
                  // the same style already used on Cart.
                  Container(
                    decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.10), border: Border.all(color: Colors.white.withValues(alpha: 0.18)), borderRadius: BorderRadius.circular(999)),
                    child: Row(
                      children: [
                        IconButton(onPressed: () => onQtyChanged(qty > 1 ? qty - 1 : 1), icon: const Icon(Icons.remove, size: 16, color: Colors.white), tooltip: tr(context, 'decrease_quantity')),
                        Text('$qty', style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white)),
                        IconButton(
                          onPressed: qty >= product.stockQuantity ? null : () => onQtyChanged(qty + 1),
                          icon: Icon(Icons.add, size: 16, color: qty >= product.stockQuantity ? Colors.white38 : Colors.white),
                          tooltip: tr(context, 'increase_quantity'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: product.stockQuantity > 0
                        ? ElevatedButton(
                            onPressed: isAdding ? null : onAddToCart,
                            child: isAdding
                                ? SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: palette.onSignal))
                                : Text('${_isAr ? "أضف إلى السلة" : "Add to cart"} · ${formatPrice(context, shownPrice * qty)}'),
                          )
                        // Real "notify when back in stock" entry
                        // point (#46) -- reuses the existing real
                        // wishlist mechanism, which already triggers
                        // real back-in-stock alerts (migration 045).
                        // Just needed clearer, discoverable messaging
                        // at the exact moment it matters: right where
                        // Add to Cart would normally be.
                        : _NotifyWhenInStockButton(productId: product.id, isAr: _isAr),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

// patch-product-sliver-bar (confirmed with the person via a mockup and a motion preview): the product page's top bar.
// The page opens with the photos big under a see-through bar (round white back, cart and share buttons); scrolling up,
// the photos move up slower than the page, shrink and fade, the bar fills with navy, and a slim bar stays pinned at the
// top: back, a small photo, the name, the price, the cart (with its number; where "fly to cart" lands) and share.
class _ProductSliverBar extends StatelessWidget {
  final Product product;
  final bool isAr;
  final bool isConfirmedFit;
  final GlobalKey photoKey;
  final VoidCallback onShare;
  const _ProductSliverBar({required this.product, required this.isAr, required this.isConfirmedFit, required this.photoKey, required this.onShare});

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final dark = Theme.of(context).brightness == Brightness.dark;
    final navy = dark ? LeapColorsDark.surface : const Color(0xFF0B3146);
    final media = MediaQuery.of(context);
    final top = media.padding.top;
    final expanded = math.min(media.size.width, 460.0);
    return SliverAppBar(
      pinned: true,
      automaticallyImplyLeading: false,
      expandedHeight: expanded,
      toolbarHeight: kToolbarHeight,
      backgroundColor: palette.chalk,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      shadowColor: Colors.transparent,
      flexibleSpace: LayoutBuilder(builder: (context, box) {
        final range = math.max(1.0, expanded - kToolbarHeight);
        // 0: open (big photo) .. 1: closed (slim navy bar)
        final double t = (1 - (box.maxHeight - top - kToolbarHeight) / range).clamp(0.0, 1.0).toDouble();
        double between(double from, double to) => ((t - from) / (to - from)).clamp(0.0, 1.0).toDouble();
        final navyIn = between(0.35, 0.85);
        final buttonsOnNavy = between(0.4, 0.8);
        final titleIn = between(0.75, 1.0);
        final onNavy = buttonsOnNavy > 0.5;
        final iconColor = onNavy ? Colors.white : const Color(0xFF0B3146);
        Widget roundButton({required Widget child}) => Stack(
              alignment: Alignment.center,
              children: [
                Opacity(
                  opacity: 1 - buttonsOnNavy,
                  child: Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.94), shape: BoxShape.circle, boxShadow: const [BoxShadow(color: Color(0x2E000000), blurRadius: 8, offset: Offset(0, 2))]),
                  ),
                ),
                child,
              ],
            );
        final cartCount = context.watch<CartState>().itemCount;
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: onNavy || dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
          child: Stack(
            fit: StackFit.expand,
            children: [
              // the photos: move up slower than the page, shrink and fade
              Positioned(
                left: 0,
                right: 0,
                top: -t * expanded * 0.25,
                height: expanded + top,
                child: Opacity(
                  opacity: (1 - t * 0.95).clamp(0.0, 1.0).toDouble(),
                  child: Transform.scale(
                    scale: 1 - 0.2 * t,
                    alignment: Alignment.topCenter,
                    child: Padding(
                      padding: EdgeInsets.only(top: top),
                      child: KeyedSubtree(key: photoKey, child: _HeroGallery(images: product.images, isConfirmedFit: isConfirmedFit, hideExtras: t > 0.15, videoUrl: product.videoUrl, videoMuted: product.videoMuted)),
                    ),
                  ),
                ),
              ),
              Positioned.fill(child: IgnorePointer(child: Opacity(opacity: navyIn, child: DecoratedBox(decoration: BoxDecoration(color: navy, boxShadow: [if (navyIn > 0.9) const BoxShadow(color: Color(0x5907202F), blurRadius: 10, offset: Offset(0, 3))]))))),
              Positioned(
                left: 0,
                right: 0,
                top: top,
                height: kToolbarHeight,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: Row(
                    children: [
                      roundButton(child: IconButton(
                        tooltip: MaterialLocalizations.of(context).backButtonTooltip,
                        icon: Icon(Icons.adaptive.arrow_back, color: iconColor, size: 20),
                        onPressed: () => context.canPop() ? context.pop() : context.go('/'),
                      )),
                      const SizedBox(width: 4),
                      Expanded(
                        child: IgnorePointer(
                          ignoring: titleIn < 0.5,
                          child: Opacity(
                            opacity: titleIn,
                            child: Transform.translate(
                              offset: Offset(0, 8 * (1 - titleIn)),
                              child: Row(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: Container(
                                      width: 34,
                                      height: 34,
                                      color: Colors.white,
                                      child: product.images.isEmpty
                                          ? Icon(Icons.album_outlined, size: 18, color: palette.muted)
                                          : CachedNetworkImage(imageUrl: ApiClient.resolveMediaUrl(product.images.first), fit: BoxFit.cover, errorWidget: (c, u, e) => const SizedBox()),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),
                                        Text(formatPrice(context, product.price), maxLines: 1, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFFF2CA50))),      // patch-fast-delivery-app-fix: the small bar keeps the base price (shownPrice is only on the page)
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 4),
                      roundButton(child: FlyCartTarget(
                        child: IconButton(
                          tooltip: tr(context, 'nav_cart'),
                          onPressed: () => context.go('/cart'),
                          icon: FlyCartCount(
                            itemCount: cartCount,
                            builder: (context, count) => count > 0
                                ? Badge(label: Text(count > 99 ? '99+' : '$count'), child: Icon(Icons.shopping_cart_outlined, color: iconColor, size: 20))
                                : Icon(Icons.shopping_cart_outlined, color: iconColor, size: 20),
                          ),
                        ),
                      )),
                      const SizedBox(width: 6),
                      roundButton(child: IconButton(icon: Icon(Icons.share_outlined, color: iconColor, size: 20), onPressed: onShare, tooltip: isAr ? 'مشاركة' : 'Share')),
                      const SizedBox(width: 6),
                      roundButton(child: PageMenuButton(iconColor: iconColor, iconSize: 20)),      // patch-leap-decides-share
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}

/// The photos under the product page's top bar: full width, swipe between them, the dots and "2 / 5", and the "confirmed fit" badge.
/// patch-app-product-video: the supplier's video is the LAST page (after the photos; the first photo stays first): its dot is a small ▶ and the
/// counter says "5 / 5 ▶". It loads only when the buyer reaches it, then plays by itself, looping; a tap pauses or plays. Swiping away or
/// scrolling the page up stops it. videoMuted (the product's "Buyers see it muted", on by default): no sound and no sound button; otherwise it
/// starts muted and a speaker button turns the sound on.
class _HeroGallery extends StatefulWidget {
  final List<String> images;
  final bool isConfirmedFit;
  final bool hideExtras;      // scrolling: the badge, the counter and the dots step aside
  final String? videoUrl;
  final bool videoMuted;
  const _HeroGallery({required this.images, required this.isConfirmedFit, this.hideExtras = false, this.videoUrl, this.videoMuted = true});

  @override
  State<_HeroGallery> createState() => _HeroGalleryState();
}

class _HeroGalleryState extends State<_HeroGallery> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final photos = widget.images.length;
    final hasVideo = (widget.videoUrl ?? '').isNotEmpty;
    final n = photos + (hasVideo ? 1 : 0);
    final onVideo = hasVideo && _index == photos;
    return Container(
      color: onVideo ? Colors.black : Colors.white,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (n == 0)
            Center(child: Icon(Icons.album_outlined, size: 72, color: palette.ink))
          else
            PageView.builder(
              itemCount: n,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (context, i) => i >= photos
                  ? _HeroVideo(url: ApiClient.resolveMediaUrl(widget.videoUrl!), muted: widget.videoMuted, active: _index == photos && !widget.hideExtras)
                  : CachedNetworkImage(
                      fadeInDuration: const Duration(milliseconds: 300),
                      imageUrl: ApiClient.resolveMediaUrl(widget.images[i]),
                      fit: BoxFit.contain,
                      placeholder: (context, url) => Container(color: Colors.white),
                      errorWidget: (context, url, error) => Center(child: Icon(Icons.broken_image_outlined, size: 40, color: palette.muted)),
                    ),
            ),
          AnimatedOpacity(
            opacity: widget.hideExtras ? 0 : 1,
            duration: const Duration(milliseconds: 180),
            child: IgnorePointer(
              child: Stack(
                children: [
                  if (widget.isConfirmedFit && !onVideo)
                    PositionedDirectional(
                      start: 14,
                      bottom: 30,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(color: palette.gauge, borderRadius: BorderRadius.circular(20)),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.check_circle, size: 14, color: Colors.white),
                            const SizedBox(width: 4),
                            Text(tr(context, 'confirmed_fit'), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: 0.5)),
                          ],
                        ),
                      ),
                    ),
                  if (n > 1)
                    PositionedDirectional(
                      end: 14,
                      bottom: 30,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(color: const Color(0xB807202F), borderRadius: BorderRadius.circular(8)),
                        child: Text('${_index + 1} / $n${onVideo ? ' ▶' : ''}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white)),
                      ),
                    ),
                  if (n > 1)
                    Positioned(
                      left: 0,
                      right: 0,
                      bottom: 12,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: List.generate(
                          n,
                          (i) => i >= photos
                              ? Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 3),
                                  child: Icon(Icons.play_arrow_rounded, size: 12, color: i == _index ? palette.signal : palette.line),
                                )
                              : AnimatedContainer(
                                  duration: const Duration(milliseconds: 200),
                                  margin: const EdgeInsets.symmetric(horizontal: 3),
                                  width: i == _index ? 20 : 6,
                                  height: 5,
                                  decoration: BoxDecoration(borderRadius: BorderRadius.circular(3), color: i == _index ? palette.signal : palette.line),
                                ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// patch-app-product-video: the product's video inside the photos. Made only when the buyer first reaches it (not when the screen opens);
/// plays while [active], looping; a tap pauses or plays. [muted]: no sound at all and no sound button.
class _HeroVideo extends StatefulWidget {
  final String url;
  final bool muted;
  final bool active;
  const _HeroVideo({required this.url, required this.muted, required this.active});

  @override
  State<_HeroVideo> createState() => _HeroVideoState();
}

class _HeroVideoState extends State<_HeroVideo> {
  VideoPlayerController? _controller;
  bool _failed = false;
  bool _soundOn = false;

  @override
  void initState() {
    super.initState();
    _sync();
  }

  @override
  void didUpdateWidget(_HeroVideo old) {
    super.didUpdateWidget(old);
    _sync();
  }

  void _sync() {
    final c = _controller;
    if (c == null) {
      if (!widget.active || _failed) return;
      // mixWithOthers: a silent product video never stops the buyer's own music
      final created = VideoPlayerController.networkUrl(Uri.parse(widget.url), videoPlayerOptions: VideoPlayerOptions(mixWithOthers: true));
      _controller = created;
      created.initialize().then((_) async {
        if (!mounted || _controller != created) return;
        await created.setLooping(true);
        await created.setVolume(0);
        if (widget.active) await created.play();
        if (mounted) setState(() {});
      }).catchError((Object _) {
        if (mounted) setState(() => _failed = true);
      });
      return;
    }
    if (!c.value.isInitialized) return;
    if (widget.active && !c.value.isPlaying) c.play();
    if (!widget.active && c.value.isPlaying) c.pause();
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = _controller;
    if (_failed) return const Center(child: Icon(Icons.videocam_off_outlined, size: 40, color: Colors.white54));
    if (c == null || !c.value.isInitialized) return const Center(child: SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white70)));
    return Stack(
      fit: StackFit.expand,
      children: [
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {
            if (c.value.isPlaying) {
              c.pause();
            } else {
              c.play();
            }
          },
          child: Center(child: AspectRatio(aspectRatio: c.value.aspectRatio <= 0 ? 16 / 9 : c.value.aspectRatio, child: VideoPlayer(c))),
        ),
        // paused: a big gold play button in the middle
        ValueListenableBuilder<VideoPlayerValue>(
          valueListenable: c,
          builder: (context, v, _) => v.isPlaying
              ? const SizedBox.shrink()
              : IgnorePointer(
                  child: Center(
                    child: Container(
                      width: 56,
                      height: 56,
                      decoration: const BoxDecoration(color: Color(0xF2F9B317), shape: BoxShape.circle),
                      child: const Icon(Icons.play_arrow_rounded, size: 34, color: Color(0xFF1C1300)),
                    ),
                  ),
                ),
        ),
        PositionedDirectional(
          end: 12,
          top: 70,
          child: widget.muted
              ? IgnorePointer(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: const Color(0x8C000000), borderRadius: BorderRadius.circular(8)),
                    child: const Icon(Icons.volume_off_rounded, size: 16, color: Colors.white),
                  ),
                )
              : Material(
                  color: const Color(0x8C000000),
                  shape: const CircleBorder(),
                  child: IconButton(
                    icon: Icon(_soundOn ? Icons.volume_up_rounded : Icons.volume_off_rounded, size: 18, color: Colors.white),
                    onPressed: () {
                      setState(() => _soundOn = !_soundOn);
                      c.setVolume(_soundOn ? 1 : 0);
                    },
                  ),
                ),
        ),
      ],
    );
  }
}

class _NotifyWhenInStockButton extends StatefulWidget {
  final String productId;
  final bool isAr;
  const _NotifyWhenInStockButton({required this.productId, required this.isAr});

  @override
  State<_NotifyWhenInStockButton> createState() => _NotifyWhenInStockButtonState();
}

class _NotifyWhenInStockButtonState extends State<_NotifyWhenInStockButton> {
  bool? _isWishlisted;
  bool _isBusy = false;

  @override
  void initState() {
    super.initState();
    final token = context.read<AuthState>().token;
    if (token != null) {
      ApiClient().isWishlisted(token, widget.productId).then((w) {
        if (mounted) setState(() => _isWishlisted = w);
      }).catchError((_) {});
    }
  }

  Future<void> _toggle() async {
    final auth = context.read<AuthState>();
    if (!auth.isLoggedIn) {
      context.push('/login');
      return;
    }
    setState(() => _isBusy = true);
    try {
      if (_isWishlisted == true) {
        await ApiClient().removeFromWishlist(auth.token!, widget.productId);
        if (mounted) setState(() => _isWishlisted = false);
      } else {
        await ApiClient().addToWishlist(auth.token!, widget.productId);
        if (mounted) {
          setState(() => _isWishlisted = true);
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(widget.isAr ? 'سنُعلمك عند توفر المنتج مجددًا' : 'We\'ll let you know when this is back in stock'),
          ));
        }
      }
    } catch (_) {
      // Real, honest no-op on failure -- the button just stays as it
      // was; a real retry via tapping again is the real recovery path.
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final subscribed = _isWishlisted == true;
    return OutlinedButton.icon(
      onPressed: _isBusy ? null : _toggle,
      icon: _isBusy
          ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
          : Icon(subscribed ? Icons.notifications_active : Icons.notifications_none, color: palette.signal),
      // always on ONE line: on a narrow phone the words get a little smaller instead of wrapping
      label: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          subscribed
              ? (widget.isAr ? 'سنُعلمك عند التوفر' : 'We\'ll notify you')
              : (widget.isAr ? 'أعلمني عند التوفر' : 'Notify when in stock'),
          maxLines: 1,
        ),
      ),
    );
  }
}

// The supplier's country, as its flag (the country comes from the server as its English name, or as its two-letter code).
const Map<String, String> _countryCodes = {
  'china': 'CN', 'japan': 'JP', 'south korea': 'KR', 'korea': 'KR', 'taiwan': 'TW', 'hong kong': 'HK', 'singapore': 'SG', 'thailand': 'TH',
  'malaysia': 'MY', 'indonesia': 'ID', 'vietnam': 'VN', 'philippines': 'PH', 'india': 'IN', 'pakistan': 'PK',
  'germany': 'DE', 'france': 'FR', 'italy': 'IT', 'spain': 'ES', 'portugal': 'PT', 'united kingdom': 'GB', 'uk': 'GB', 'netherlands': 'NL',
  'belgium': 'BE', 'austria': 'AT', 'switzerland': 'CH', 'sweden': 'SE', 'poland': 'PL', 'czech republic': 'CZ', 'czechia': 'CZ', 'hungary': 'HU',
  'romania': 'RO', 'russia': 'RU', 'turkey': 'TR', 'türkiye': 'TR', 'turkiye': 'TR',
  'united states': 'US', 'usa': 'US', 'united states of america': 'US', 'canada': 'CA', 'mexico': 'MX', 'brazil': 'BR', 'argentina': 'AR',
  'united arab emirates': 'AE', 'uae': 'AE', 'saudi arabia': 'SA', 'kuwait': 'KW', 'qatar': 'QA', 'bahrain': 'BH', 'oman': 'OM', 'jordan': 'JO',
  'egypt': 'EG', 'morocco': 'MA', 'south africa': 'ZA', 'australia': 'AU',
};

Widget? supplierFlagIcon(String? country) {
  final name = country?.trim().toLowerCase() ?? '';
  if (name.isEmpty) return null;
  final code = name.length == 2 ? name.toUpperCase() : _countryCodes[name];
  if (code == null || !RegExp(r'^[A-Z]{2}$').hasMatch(code)) return null;
  final flag = String.fromCharCodes(code.codeUnits.map((c) => 0x1F1E6 + c - 65));
  return Text(flag, style: const TextStyle(fontSize: 14, height: 1));
}

class _SpecRow extends StatelessWidget {
  final int index;
  final String label;
  final String value;
  final bool isLast;
  const _SpecRow({required this.index, required this.label, required this.value, this.isLast = false});

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
      decoration: BoxDecoration(
        // Real, confirmed via a rendered mockup: alternating row fill
        // -- even rows keep the real current look (no fill), odd rows
        // use palette.chalk, the same real light fill already
        // established elsewhere in this app for subtle backgrounds.
        color: index.isOdd ? palette.chalk : null,
        border: isLast ? null : Border(bottom: BorderSide(color: palette.line)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text('$label:', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: palette.muted)),
          ),
          Expanded(child: Text(value, style: TextStyle(fontSize: 13, color: palette.ink))),
        ],
      ),
    );
  }
}

/// Real uploaded product photos — the whole point of this feature was
/// that buyers actually see the real photos a supplier uploaded during
/// submission (and a hub inspected), not a placeholder icon. Falls back
/// to a placeholder only if a product genuinely has none (shouldn't
/// happen for anything live, since at least 3 photos are mandatory to
/// submit — see services/api/README.md's structured submission section
/// — but real defensive handling regardless of that guarantee).
class _PhotoGallery extends StatefulWidget {
  final List<String> images;
  const _PhotoGallery({required this.images});

  @override
  State<_PhotoGallery> createState() => _PhotoGalleryState();
}

class _PhotoGalleryState extends State<_PhotoGallery> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    if (widget.images.isEmpty) {
      return AspectRatio(
        aspectRatio: 1,
        child: Container(
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
          child: Center(child: Icon(Icons.album_outlined, size: 64, color: palette.ink)),
        ),
      );
    }
    return Column(
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: AspectRatio(
            aspectRatio: 1,
            child: PageView.builder(
              itemCount: widget.images.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (context, i) => CachedNetworkImage(
                fadeInDuration: const Duration(milliseconds: 300),
                imageUrl: ApiClient.resolveMediaUrl(widget.images[i]),
                fit: BoxFit.cover,
                placeholder: (context, url) => Container(color: Colors.white),
                errorWidget: (context, url, error) => Container(
                  color: Colors.white,
                  child: Center(child: Icon(Icons.broken_image_outlined, size: 40, color: palette.muted)),
                ),
              ),
            ),
          ),
        ),
        if (widget.images.length > 1) ...[
          const SizedBox(height: 8),
          // Real pill-shaped gallery indicators (new), matching the
          // real Stitch reference exactly (a wider active pill, not a
          // circle).
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(
              widget.images.length,
              (i) => AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                margin: const EdgeInsets.symmetric(horizontal: 3),
                width: i == _index ? 20 : 6,
                height: 5,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(3),
                  color: i == _index ? palette.signal : palette.line,
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

// patch-app-navy-product: the navy of the product page, and a soft chip for the seller line
const _navyInk = Color(0xFF07202F);
bool _dark(BuildContext context) => Theme.of(context).brightness == Brightness.dark;

class _InfoChip extends StatelessWidget {
  final bool gold;
  final List<Widget> children;
  const _InfoChip({required this.children, this.gold = false});
  @override
  Widget build(BuildContext context) {
    final dark = _dark(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: dark ? Colors.white.withValues(alpha: 0.06) : (gold ? const Color(0xFFFFF4D6) : const Color(0xFFE6EDF3)),
        border: Border.all(color: dark ? Colors.white12 : (gold ? const Color(0xFFF3D58A) : const Color(0xFFD6E1EA))),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: children),
    );
  }
}
