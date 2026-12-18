import 'package:flutter/material.dart';
import '../../widgets/page_menu_button.dart';      // patch-leap-decides-share
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../core/language_state.dart';
import '../../core/auth_state.dart';
import '../../core/app_strings.dart';
import '../../models/product.dart';
import '../../models/vehicle.dart';
import '../../services/api_client.dart';
import '../../widgets/product_card.dart';
import '../../widgets/skeleton.dart';

/// BUY-013: real products for a category, optionally scoped to one
/// exact real Part (see the new CategoryBrowseScreen — tapping a real
/// Part there lands here with both `categoryId` and `part` set, showing
/// exactly that part's products via the backend's real exact-match
/// `part=` filter, not the fuzzy `search=` one).
///
/// Real fitment-based filtering (new, #2) -- closes this file's own
/// previously-flagged gap: fetches the real buyer's own saved default
/// vehicle (same real pattern already established on Home) and, when
/// one exists, filters to genuinely confirmed-fit results only,
/// showing the same real Confirmed Fit badge Search's own "My Car"
/// concept already uses.
class CategoryScreen extends StatefulWidget {
  final String categoryId;
  /// The category's name, ALREADY in the buyer's language (the caller localizes it).
  final String categoryName;
  /// The part's ENGLISH name: this is what the server filters by, so it must not be translated.
  final String? part;
  /// The part's name in the buyer's language, for the page title only. Falls back to [part] when a caller gives none.
  final String? partLabel;
  const CategoryScreen({super.key, required this.categoryId, required this.categoryName, this.part, this.partLabel});

  String get _title => partLabel ?? part ?? categoryName;

  @override
  State<CategoryScreen> createState() => _CategoryScreenState();
}

class _CategoryScreenState extends State<CategoryScreen> {
  Future<List<Product>>? _productsFuture;
  String? _loadedForLanguage;
  Vehicle? _defaultVehicle;
  bool _defaultVehicleChecked = false;

  Future<void> _loadDefaultVehicle() async {
    final auth = context.read<AuthState>();
    if (!auth.isLoggedIn) {
      setState(() => _defaultVehicleChecked = true);
      return;
    }
    try {
      final garage = await ApiClient().fetchMyGarage(auth.token!);
      final defaultVehicle = garage.isEmpty ? null : garage.firstWhere((v) => v.isDefault, orElse: () => garage.first);
      if (mounted) {
        setState(() {
          _defaultVehicle = defaultVehicle;
          _defaultVehicleChecked = true;
          _loadedForLanguage = null; // force a real reload now that the real vehicle is known
        });
      }
    } catch (_) {
      // Real, honest degrade: a real failure fetching the garage just
      // means no real fitment filter applies -- the category still
      // shows its normal, unfiltered real results.
      if (mounted) setState(() => _defaultVehicleChecked = true);
    }
  }

  // patch-category-visibility: the saved car still filters first, but the screen says so and one tap shows every car.
  bool _allCars = false;
  Future<int>? _otherCarsCount;

  // patch-system-load-safe: the category arrives 40 products at a time; the next page loads as the buyer nears the end of the list
  List<Product> _items = const [];
  int _total = 0;
  int _page = 1;
  bool _loadingMore = false;
  int _loadId = 0;      // a page from an older load (language or car changed) is ignored

  // patch-garage-optional-year: a saved car without its year filters by its model
  String? _carGeneration(Vehicle? v) => v == null || !v.hasYear ? null : v.generationId;
  String? _carModel(Vehicle? v) => v == null || v.hasYear ? null : v.modelId;

  Future<List<Product>> _loadFirst(String language, Vehicle? car) async {
    final id = ++_loadId;
    final first = await ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: _carGeneration(car), modelId: _carModel(car), lang: language);
    if (id == _loadId) {
      _items = first.items;
      _total = first.total;
      _page = 1;
      _loadingMore = false;
    }
    return first.items;
  }

  Future<void> _loadMore() async {
    final language = _loadedForLanguage;
    if (_loadingMore || language == null || _items.length >= _total) return;
    final id = _loadId;
    _loadingMore = true;
    try {
      final car = _allCars ? null : _defaultVehicle;
      final next = await ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: _carGeneration(car), modelId: _carModel(car), lang: language, page: _page + 1);
      if (!mounted || id != _loadId) return;
      setState(() {
        _items = [..._items, ...next.items];
        _page += 1;
        if (next.items.isEmpty) _total = _items.length;      // nothing more: stop asking
      });
    } catch (_) {
      // a page that failed: scrolling again tries again
    } finally {
      if (id == _loadId) _loadingMore = false;
    }
  }

  void _ensureLoaded(String language) {
    if (_loadedForLanguage != language) {
      _loadedForLanguage = language;
      final filterCar = _allCars ? null : _defaultVehicle;
      _productsFuture = _loadFirst(language, filterCar);      // patch-system-load-safe      // patch-garage-optional-year: the car itself (year or model)
      // how many there are for every car: offered when none fit the saved car (one product asked for, the total read from the answer)
      _otherCarsCount = filterCar == null
          ? null
          : ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, lang: language, limit: 1).then((p) => p.total).catchError((_) => 0);
    }
  }

  void _setAllCars(bool all) {
    setState(() {
      _allCars = all;
      _loadedForLanguage = null;      // reload with or without the car
    });
  }

  String _carLabel(bool ar) {
    final v = _defaultVehicle!;
    final brand = ar && (v.brandAr ?? '').isNotEmpty ? v.brandAr! : v.brand;
    final model = ar && (v.modelAr ?? '').isNotEmpty ? v.modelAr! : v.model;
    return v.hasYear ? '$brand $model ${v.year}' : '$brand $model';      // patch-garage-optional-year
  }

  Widget _carBar(BuildContext context, bool ar, int? count) {
    final palette = LeapPalette.of(context);
    if (_defaultVehicle == null) return const SizedBox.shrink();
    final filtering = !_allCars;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 10, 8, 10),
        decoration: BoxDecoration(
          color: filtering ? const Color(0xFF0B3146) : palette.card,
          borderRadius: BorderRadius.circular(12),
          border: filtering ? null : Border.all(color: palette.line),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                filtering
                    ? (ar ? 'قطع لسيارتك: ${_carLabel(ar)}' : 'Parts for ${_carLabel(ar)}')
                    : (ar ? 'كل السيارات${count == null ? '' : ' · $count'}' : 'All cars${count == null ? '' : ' · $count parts'}'),
                style: TextStyle(color: filtering ? Colors.white : palette.ink, fontWeight: FontWeight.w700, fontSize: 13),
              ),
            ),
            TextButton(
              key: const Key('category-car-toggle'),
              onPressed: () => _setAllCars(filtering),
              style: TextButton.styleFrom(
                foregroundColor: filtering ? Colors.white : const Color(0xFF0B3146),
                backgroundColor: filtering ? Colors.white.withValues(alpha: 0.14) : const Color(0xFFFFF3D0),
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: 12),
              ),
              child: Text(filtering ? (ar ? 'كل السيارات' : 'Show all cars') : (ar ? 'سيارتي فقط' : 'Only my car'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
            ),
          ],
        ),
      ),
    );
  }

  @override
  void initState() {
    super.initState();
    _loadDefaultVehicle();
  }

  @override
  Widget build(BuildContext context) {
    final language = context.watch<LanguageState>().language;
    final ar = language == 'ar';
    if (!_defaultVehicleChecked) {
      return Scaffold(appBar: AppBar(title: Text(widget._title), actions: const [PageMenuButton()]), body: const ProductGridSkeleton());      // patch-leap-decides-share
    }
    _ensureLoaded(language);
    return Scaffold(
      appBar: AppBar(title: Text(widget._title), actions: const [PageMenuButton()]),      // patch-leap-decides-share
      body: FutureBuilder<List<Product>>(
        future: _productsFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const ProductGridSkeleton();
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text('${tr(context, 'could_not_load_products')}\n${snapshot.error}', textAlign: TextAlign.center, style: TextStyle(color: LeapPalette.of(context).muted)),
              ),
            );
          }
          final products = _items;      // patch-system-load-safe: every page loaded so far
          if (products.isEmpty) {
            // patch-category-visibility: none fit the saved car -> say how many there are for other cars, with "Show all"
            return Column(
              children: [
                _carBar(context, ar, null),
                Expanded(
                  child: Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: (_defaultVehicle != null && !_allCars)
                          ? FutureBuilder<int>(
                              future: _otherCarsCount,
                              builder: (context, countSnap) {
                                final others = countSnap.data ?? 0;
                                return Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(ar ? 'لا توجد قطع لسيارتك ${_carLabel(ar)} بعد' : 'None fit your ${_carLabel(ar)} yet', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                                    if (others > 0) ...[
                                      const SizedBox(height: 6),
                                      Text(ar ? '$others قطعة لسيارات أخرى' : '$others for other cars', style: TextStyle(color: LeapPalette.of(context).muted)),
                                      const SizedBox(height: 12),
                                      FilledButton(
                                        key: const Key('category-show-all'),
                                        onPressed: () => _setAllCars(true),
                                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF9B317), foregroundColor: const Color(0xFF0B3146)),
                                        child: Text(ar ? 'عرض الكل ($others)' : 'Show all $others', style: const TextStyle(fontWeight: FontWeight.w800)),
                                      ),
                                    ],
                                  ],
                                );
                              },
                            )
                          : Text(tr(context, 'no_products_in_category'), textAlign: TextAlign.center, style: TextStyle(color: LeapPalette.of(context).muted)),
                    ),
                  ),
                ),
              ],
            );
          }
          return Column(
            children: [
              _carBar(context, ar, _total > products.length ? _total : products.length),      // patch-system-load-safe: how many there are in all
              Expanded(
                child: LayoutBuilder(
                  builder: (context, gridConstraints) {
                    final cardWidth = (gridConstraints.maxWidth - 16 * 2 - 10) / 2;
                    final cardHeight = productCardHeightFor(cardWidth);
                    return NotificationListener<ScrollNotification>(      // patch-system-load-safe: near the end, the next page
                      onNotification: (n) {
                        if (n.metrics.pixels >= n.metrics.maxScrollExtent - 800) _loadMore();
                        return false;
                      },
                      child: GridView.builder(
                      padding: const EdgeInsets.all(16),
                      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 2,
                        mainAxisSpacing: 10,
                        crossAxisSpacing: 10,
                        childAspectRatio: cardWidth / cardHeight,
                      ),
                      itemCount: products.length,
                      itemBuilder: (context, i) {
                        final p = products[i];
                        return ProductCard(product: p, onTap: () => context.push('/product/${p.id}'), showConfirmedFitBadge: _defaultVehicle != null && _defaultVehicle!.hasYear && !_allCars);      // patch-garage-optional-year: a model alone confirms no year
                      },
                    ));
                  },
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
