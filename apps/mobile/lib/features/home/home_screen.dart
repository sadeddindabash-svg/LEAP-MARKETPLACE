import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show ScrollDirection;
import 'package:custom_refresh_indicator/custom_refresh_indicator.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../widgets/premium.dart';
import '../../core/app_strings.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../core/auto_refresher.dart';      // patch-gone-parts-live
import '../../core/garage_state.dart';
import '../../models/category.dart';
import '../../models/product.dart';
import '../../models/vehicle.dart';
import '../../services/api_client.dart';
import '../../widgets/product_card.dart';
import '../../widgets/skeleton.dart';
// patch-app-first-start: the first-run walkthrough (3 screens) is no longer shown (widgets/onboarding_overlay.dart stays, unused)
import '../../widgets/brand_logo_marquee.dart';
import '../../widgets/home_search_bar.dart';
import '../../widgets/home_banner.dart';
import '../../widgets/top_selling.dart';      // patch-top-selling-app
import '../../widgets/leap_logo_animation.dart';
import '../../core/visit_counter.dart';      // patch-visitors

/// Real, admin-managed icon per known category id — a NEW category an
/// admin adds via the admin dashboard's Categories page (see
/// services/api/README.md's "Category + parts reference lists" section)
/// won't have an icon mapping here yet, so it falls back to a generic
/// one rather than crashing or showing nothing. The backend doesn't
/// store icon choices — that's a real, honest scope boundary, not an
/// oversight — so this mapping is maintained here, in the one place
/// that actually renders icons.
IconData _iconForCategory(String categoryId) {
  const known = {
    'brake': Icons.album_outlined,
    'engine': Icons.settings_outlined,
    'electrical': Icons.electrical_services_outlined,
    'filters': Icons.filter_alt_outlined,
    'suspension': Icons.build_outlined,
    'lighting': Icons.lightbulb_outline,
  };
  return known[categoryId] ?? Icons.category_outlined;
}

/// Confirmed exact sequence, top to bottom: search bar -> "Shopping
/// for" -> "Shop by category" -> filter (Newest / My car) -> the real
/// product feed, each card showing photo, name, review stars, an
/// add-to-cart button, stock availability, and price (see ProductCard).
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with SingleTickerProviderStateMixin {
  // The top bar (logo, name, Get a quote, support): 1 = shown, 0 = hidden. It slides away while the buyer scrolls down and comes back on the way up or at the
  // top of the page; the search bar under it always stays (confirmed with the person via mockup).
  late final AnimationController _top = AnimationController(vsync: this, duration: const Duration(milliseconds: 220), value: 1);

  bool _onUserScroll(UserScrollNotification n) {
    if (n.depth != 0 || n.metrics.axis != Axis.vertical) return false;      // only the page itself (not the rows that slide sideways)
    if (n.direction == ScrollDirection.reverse && n.metrics.pixels > 24) {
      if (_top.value > 0 && _top.status != AnimationStatus.reverse) _top.reverse();
    } else if (n.direction == ScrollDirection.forward || n.metrics.pixels <= 0) {
      if (_top.value < 1 && _top.status != AnimationStatus.forward) _top.forward();
    }
    return false;
  }

  @override
  void dispose() {
    _recentRefresher.dispose();      // patch-gone-parts-live
    _top.dispose();
    super.dispose();
  }

  late Future<List<ProductCategory>> _categoriesFuture;
  Future<List<Vehicle>>? _garageFuture;
  // Real, new -- tracks the last GarageState.version this screen has
  // already re-fetched for, so _ensureGarageLoaded can tell "the
  // default vehicle changed somewhere else" apart from "already
  // up to date," regardless of which screen changed it or how the
  // person navigated back here.
  int? _lastSeenGarageVersion;

  String _feedFilter = 'newest'; // 'newest' | 'my_car'
  // the Newest / My Car buttons: tapping one glides the page until they sit just under the search bar (patch-my-car-scroll)
  final GlobalKey _filterKey = GlobalKey();
  Future<List<Product>>? _feedFuture;
  String? _loadedForFeedKey;
  // patch-page-cap: the feed loads 24 products at a time (the server sends at most 48 in one answer); the next 24 load by themselves as the buyer
  // comes near the end of the page
  static const int _feedPageSize = 24;
  Future<List<Product>> Function(int page)? _feedLoader;
  final List<Product> _feedMore = [];
  int _feedPage = 1;
  bool _feedReady = false;
  bool _feedMoreLoading = false;
  bool _feedDone = false;

  // Real recently viewed products (migration 032), synced to the real
  // buyer's account -- confirmed scope: logged-in buyers only.
  Future<List<Product>>? _recentlyViewedFuture;
  // patch-gone-parts-live: "Recently viewed" is read again every 20 seconds while Home is open (quietly, the row stays on screen), so a
  // part the admin deletes leaves it at once
  List<Product>? _recentShown;
  late final AutoRefresher _recentRefresher = AutoRefresher(_refreshRecent, interval: const Duration(seconds: 20));
  Future<void> _refreshRecent() async {
    final auth = context.read<AuthState>();
    if (!auth.isLoggedIn || !mounted) return;
    try {
      final list = await ApiClient().fetchRecentlyViewed(auth.token!, lang: context.read<LanguageState>().language);
      if (mounted) setState(() => _recentShown = list);
    } catch (_) {}
  }

  @override
  void initState() {
    super.initState();
    _recentRefresher.start();      // patch-gone-parts-live
    _categoriesFuture = ApiClient().fetchCategories();
    // Real, first-run onboarding walkthrough (new) -- shown once,
    // after the very first frame so a real BuildContext is safely
    // available to show a dialog with.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // patch-visitors: after the first-run walkthrough, the visit-counting notice (asked once)
      // patch-app-first-start: no walkthrough any more; the visit-counting question is still asked once, straight away
      if (mounted) VisitCounter.instance.askIfNeeded(context);
    });
  }

  void _ensureGarageLoaded(AuthState auth, int currentGarageVersion) {
    final needsInitialLoad = _garageFuture == null && auth.isLoggedIn;
    final changedElsewhere = auth.isLoggedIn && _lastSeenGarageVersion != null && currentGarageVersion != _lastSeenGarageVersion;
    if (needsInitialLoad || changedElsewhere) {
      _garageFuture = ApiClient().fetchMyGarage(auth.token!);
    }
    _lastSeenGarageVersion = currentGarageVersion;
  }

  // Real, new -- fixes a real reported bug: changing the default
  // vehicle in My Garage never updated the "Shopping for" card here,
  // since _garageFuture was only ever fetched once (guarded by "if
  // null" in _ensureGarageLoaded above) and nothing re-fetched it on
  // return from the garage screen. Re-fetches on every real return
  // from '/garage', regardless of whether anything was actually
  // changed there -- simpler and safer than trying to detect whether
  // a real change happened, and this screen already re-fetches its
  // whole garage future on pull-to-refresh the same way.
  void _navigateToGarage(BuildContext context) {
    context.push('/garage').then((_) {
      if (!mounted) return;
      final auth = context.read<AuthState>();
      if (!auth.isLoggedIn) return;
      setState(() {
        _garageFuture = ApiClient().fetchMyGarage(auth.token!);
      });
    });
  }

  void _ensureRecentlyViewedLoaded(AuthState auth, String language) {
    if (_recentlyViewedFuture == null && auth.isLoggedIn) {
      _recentlyViewedFuture = ApiClient().fetchRecentlyViewed(auth.token!, lang: language);
    }
  }

  void _ensureFeedLoaded(String language, Vehicle? myCarVehicle) {
    final key = '$_feedFilter|$language|${myCarVehicle?.id ?? ""}';
    if (_loadedForFeedKey == key) return;
    _loadedForFeedKey = key;
    _feedMore.clear();      // patch-page-cap
    _feedPage = 1;
    _feedReady = false;
    _feedMoreLoading = false;
    _feedDone = false;
    _feedLoader = null;
    if (_feedFilter == 'newest') {
      _feedLoader = (page) => ApiClient().fetchProducts(sort: 'newest', lang: language, limit: _feedPageSize, page: page);
    } else if (myCarVehicle != null) {
      _feedLoader = myCarVehicle.hasYear      // patch-garage-optional-year: a car saved without its year shows its model's parts
          ? (page) => ApiClient().fetchProducts(generationId: myCarVehicle.generationId, year: myCarVehicle.year, lang: language, limit: _feedPageSize, page: page)
          : (page) => ApiClient().fetchProducts(modelId: myCarVehicle.modelId, lang: language, limit: _feedPageSize, page: page);
    }
    final loader = _feedLoader;
    if (loader != null) {
      _feedFuture = loader(1).then((first) {
        if (key == _loadedForFeedKey) {
          _feedReady = true;
          if (first.length < _feedPageSize) _feedDone = true;
        }
        return first;
      });
    } else {
      _feedFuture = Future.value(const []); // no saved vehicle -- real empty state shown separately, not an error
    }
  }

  /// patch-page-cap: the next 24 of the feed, when the buyer comes near the end of the page
  Future<void> _loadMoreFeed() async {
    final loader = _feedLoader;
    if (loader == null || !_feedReady || _feedMoreLoading || _feedDone) return;
    final key = _loadedForFeedKey;
    setState(() => _feedMoreLoading = true);
    try {
      final next = await loader(_feedPage + 1);
      if (!mounted || key != _loadedForFeedKey) return;
      setState(() {
        _feedMore.addAll(next);
        _feedPage += 1;
        if (next.length < _feedPageSize) _feedDone = true;
        _feedMoreLoading = false;
      });
    } catch (_) {
      if (mounted && key == _loadedForFeedKey) setState(() => _feedMoreLoading = false);
    }
  }

  void _scrollToFilters() {
    final ctx = _filterKey.currentContext;
    if (ctx == null) return;
    Scrollable.ensureVisible(ctx, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic, alignment: 0);
  }

  void _setFilter(String filter) {
    _scrollToFilters();
    if (_feedFilter == filter) return;
    setState(() {
      _feedFilter = filter;
      _loadedForFeedKey = null; // force a real refetch under the new filter
    });
  }

  /// Real pull-to-refresh (new) -- resets every real future on this
  /// screen (categories, garage, recently viewed, and the main feed
  /// via the same cache-bypass _setFilter already uses when the filter
  /// changes), rather than just one of them. The feed itself
  /// deliberately isn't awaited directly here -- it depends on the
  /// garage future resolving first (see the nested FutureBuilder
  /// below), the same real dependency chain this screen already had
  /// before pull-to-refresh existed, not something new introduced here.
  Future<void> _handleRefresh() async {
    final auth = context.read<AuthState>();
    final language = context.read<LanguageState>().language;
    setState(() {
      _categoriesFuture = ApiClient().fetchCategories();
      if (auth.isLoggedIn) {
        _garageFuture = ApiClient().fetchMyGarage(auth.token!);
        _recentShown = null;      // patch-gone-parts-live: a pull to refresh shows its own reading
        _recentlyViewedFuture = ApiClient().fetchRecentlyViewed(auth.token!, lang: language);
      }
      _loadedForFeedKey = null;
    });
    final waits = <Future>[_categoriesFuture];
    if (_garageFuture != null) waits.add(_garageFuture!);
    if (_recentlyViewedFuture != null) waits.add(_recentlyViewedFuture!);
    await Future.wait(waits);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final language = context.watch<LanguageState>().language;
    final isAr = context.watch<LanguageState>().isArabic;
    final palette = LeapPalette.of(context);
    _ensureGarageLoaded(auth, context.watch<GarageState>().version);
    _ensureRecentlyViewedLoaded(auth, language);

    // the page is built once; only the top bar follows the slide (_top)
    return AnimatedBuilder(
      animation: _top,
      builder: (context, body) => Scaffold(
      // The top bar slides away while scrolling down; the search bar (its bottom) always stays.
      appBar: AppBar(
        automaticallyImplyLeading: false,
        titleSpacing: 16,
        toolbarHeight: kToolbarHeight * _top.value,
        // The website's search bar (a navy banner with the suggestions sliding up and a gold Search button), docked under the top bar.
        bottom: const PreferredSize(preferredSize: Size.fromHeight(HomeSearchBar.height), child: HomeSearchBar()),
        // while it slides away the bar's content fades with it (nothing is drawn once it is almost gone)
        title: _top.value < 0.05 ? null : Opacity(opacity: _top.value, child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Flexible(
              child: Row(
                children: [
                  // the logo, drawn like an engraving when Home opens (the same as the opening screen, the portals and the website)
                  const LeapLogoAnimation(size: 38),
                  const SizedBox(width: 8),
                  // the name on ONE line, filling the space it has: 17 px, a little smaller on a narrow phone (never two lines, never cut)
                  Flexible(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: AlignmentDirectional.centerStart,
                      child: Text(
                        isAr ? 'ليب لقطع السيارات' : 'LEAP Auto Parts',
                        maxLines: 1,
                        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, height: 1.15, color: palette.ink),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            // Confirmed with the person via mockup (idea C): a gold "Get a quote" button with its words, and support as a navy round button with a headset (both smaller).
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Tooltip(
                  message: isAr ? 'اطلب عرض سعر' : 'Get a quotation',
                  child: InkWell(
                    borderRadius: BorderRadius.circular(99),
                    onTap: () => context.push('/quotations/new'),
                    child: Container(
                      height: 30,
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      decoration: Premium.goldRaised(radius: 99),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.task_outlined, size: 15, color: Color(0xFF0B3146)),
                          const SizedBox(width: 4),
                          Text(isAr ? 'اطلب عرض سعر' : 'Get a quote', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF0B3146))),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Tooltip(
                  message: tr(context, 'support_label'),
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: () => context.push('/support'),
                    child: Container(
                      width: 32,
                      height: 32,
                      decoration: Premium.navyRaised(radius: 16),
                      child: Icon(Icons.headset_mic_outlined, size: 17, color: palette.signal),
                    ),
                  ),
                ),
              ],
            ),
          ],
        )),
      ),
      body: body,
      ),
      child: NotificationListener<ScrollNotification>(
        onNotification: (n) {
          if (n is UserScrollNotification) _onUserScroll(n);
          // patch-page-cap: near the end of the page (the page itself, not the rows that slide sideways): the next part of the feed
          if (n.depth == 0 && n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 700) _loadMoreFeed();
          return false;
        },
        child: SafeArea(
        // Real, branded pull-to-refresh (#121) -- renders the real
        // logo (assets/images/leap_logo.png) instead of Flutter's
        // generic spinner, since RefreshIndicator itself only
        // supports changing the spinner's color, not swapping in a
        // real custom widget.
        child: CustomRefreshIndicator(
          onRefresh: _handleRefresh,
          builder: (context, child, controller) {
            return Stack(
              children: [
                child,
                if (!controller.isIdle)
                  AnimatedBuilder(
                    animation: controller,
                    builder: (context, _) {
                      final progress = controller.value.clamp(0.0, 1.5);
                      return Positioned(
                        top: 16 + (24 * progress.clamp(0.0, 1.0)),
                        left: 0,
                        right: 0,
                        child: Center(
                          child: Opacity(
                            opacity: progress.clamp(0.0, 1.0),
                            child: Transform.rotate(
                              angle: controller.isLoading ? controller.value * 6.28 : 0,
                              child: Image.asset('assets/images/leap_logo.png', width: 32, height: 32),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
              ],
            );
          },
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
            // 1.5. Home banner (new) -- the admin's advertisement photos, above "Shopping for". The same switch as the website's home page:
            // it takes no space at all unless the admin chose the banner (and it has a photo), and it hides itself if the server cannot be read.
            const HomeBanner(),
            // 2. Shopping for -- real garage data
            _ShoppingForCard(garageFuture: _garageFuture, isLoggedIn: auth.isLoggedIn, onNavigateToGarage: () => _navigateToGarage(context)),
            const SizedBox(height: 10),      // every gap on Home: 10 px, the same as between the product cards
            // 2.5. Brand logo marquee (new) -- confirmed exact position
            // with the person: between "Shopping for" and "Recently
            // viewed". A purely decorative, continuously auto-
            // scrolling strip, so it needs no isLoggedIn gate (unlike
            // Recently Viewed below it) and no vehicle-selection
            // dependency (unlike the "Shopping for" card above it).
            // Own its own real spacing internally (matching the
            // established pattern for every other optional section on
            // this page) rather than an external, unconditional
            // spacer here -- confirmed this section can genuinely be
            // empty for a brand-new deployment with no brand logos
            // uploaded yet, in which case an unconditional external
            // spacer would show as an unexplained extra gap.
            const BrandLogoMarquee(),
            // 2.6. Shop by category
            Text(isAr ? 'الأقسام' : 'Categories', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            const SizedBox(height: 10),
            FutureBuilder<List<ProductCategory>>(
              future: _categoriesFuture,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: Center(child: CircularProgressIndicator()));
                }
                if (snapshot.hasError) {
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    child: Text('${tr(context, 'could_not_load_products')}\n${snapshot.error}', style: TextStyle(color: palette.muted), textAlign: TextAlign.center),
                  );
                }
                final categories = snapshot.data ?? [];
                // Real, confirmed with the person via a rendered
                // mockup: only the first 7 real categories show here,
                // followed by an 8th "more" tile -- but only when
                // there's genuinely more to see (more than 7 real
                // categories exist); otherwise every real category
                // already fits and the tile would be pointless.
                // Confirmed with the person via mockup: every category in ONE row that slides sideways, the gold "All" always last (Arabic slides the other way).
                final visibleCategories = categories;
                // every name on ONE line (confirmed with the person via mockup): 66 px for each, and a name still too long gets a little smaller
                return SizedBox(
                  height: 72,
                  child: ListView(
                  scrollDirection: Axis.horizontal,
                  clipBehavior: Clip.none,      // the icons' shadows show, and the row runs on to the screen's edge
                  padding: const EdgeInsets.only(top: 2),
                  children: [
                    ...visibleCategories.map((c) {
                      final label = c.displayName(isAr);
                      return Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: SizedBox(width: 66, child: PressDown(child: GestureDetector(
                        onTap: () => context.push('/category-browse/${c.id}'),
                        child: Column(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              decoration: Premium.round(context),
                              clipBehavior: Clip.antiAlias,
                              // Real category photo (new) -- closes a
                              // real gap: the backend's own real,
                              // admin-uploaded photoUrl field existed
                              // already, this screen just never showed
                              // it. Falls back to the existing icon when
                              // a real category genuinely has none yet.
                              child: c.photoUrl != null
                                  ? ClipOval(child: CachedNetworkImage(imageUrl: ApiClient.resolveMediaUrl(c.photoUrl!), fit: BoxFit.cover, fadeInDuration: const Duration(milliseconds: 300), errorWidget: (context, url, error) => Icon(_iconForCategory(c.id), color: palette.signal, size: 28)))
                                  : Icon(_iconForCategory(c.id), color: palette.signal, size: 28),
                            ),
                            const SizedBox(height: 5),
                            FittedBox(fit: BoxFit.scaleDown, child: Text(label, maxLines: 1, style: const TextStyle(fontSize: 10, height: 1.2), textAlign: TextAlign.center, textScaler: TextScaler.noScaling)),
                          ],
                        ),
                      ))));
                    }),
                    SizedBox(
                      width: 66,
                      child: GestureDetector(
                        onTap: () => context.go('/categories'),
                        child: Column(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              // All sections: a raised gold button with a navy arrow (light and dark mode)
                              decoration: Premium.goldRaised(radius: 24),
                              child: const Icon(Icons.arrow_forward_rounded, color: Color(0xFF0B3146), size: 24),
                            ),
                            const SizedBox(height: 5),
                            Text(isAr ? 'الكل' : 'All', maxLines: 1, style: const TextStyle(fontSize: 10, height: 1.2), textAlign: TextAlign.center, textScaler: TextScaler.noScaling),
                          ],
                        ),
                      ),
                    ),
                  ],
                  ),
                );
              },
            ),
            const SizedBox(height: 10),
            // 2.7. Recently viewed -- real, synced to the buyer's real
            // account (migration 032) -- logged-in buyers only.
            if (auth.isLoggedIn)
              FutureBuilder<List<Product>>(
                future: _recentlyViewedFuture,
                builder: (context, snapshot) {
                  // patch-gone-parts-live: the latest quiet reading wins over the first one
                  final products = _recentShown ?? snapshot.data ?? [];
                  if ((_recentShown == null && snapshot.connectionState != ConnectionState.done) || products.isEmpty) {
                    return const SizedBox.shrink();
                  }
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(isAr ? 'شوهدت مؤخرًا' : 'Recently viewed', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                      const SizedBox(height: 10),
                      SizedBox(
                        height: productCardHeightFor(140) + 10,
                        child: ListView.separated(
                          clipBehavior: Clip.none,      // the cards' shadows show
                          padding: const EdgeInsets.only(bottom: 10),      // the 10 px gap to the buttons below
                          scrollDirection: Axis.horizontal,
                          itemCount: products.length,
                          separatorBuilder: (context, i) => const SizedBox(width: 10),
                          itemBuilder: (context, i) {
                            final p = products[i];
                            return PressDown(child: SizedBox(width: 140, child: ProductCard(product: p, onTap: () => context.push('/product/${p.id}'))));
                          },
                        ),
                      ),
                    ],
                  );
                },
              ),
            // 3.5. patch-top-selling-app: the buyer's main car first, then the best sellers, top brands and top models of their country
            FutureBuilder<List<Vehicle>>(
              future: _garageFuture,
              builder: (context, snapshot) {
                final cars = snapshot.data ?? const <Vehicle>[];
                final main = cars.isEmpty ? null : cars.firstWhere((v) => v.isDefault, orElse: () => cars.first);
                final carName = main == null ? null : '${isAr && (main.brandAr ?? '').isNotEmpty ? main.brandAr : main.brand} ${isAr && (main.modelAr ?? '').isNotEmpty ? main.modelAr : main.model}';
                return HomeTopSelling(myModelId: main?.modelId, myCarName: carName);
              },
            ),
            // 4. Filter: Newest / My car
            Row(
              key: _filterKey,
              children: [
                _FilterChip(label: tr(context, 'filter_newest'), selected: _feedFilter == 'newest', onTap: () => _setFilter('newest')),
                const SizedBox(width: 10),
                _FilterChip(label: tr(context, 'filter_my_car'), selected: _feedFilter == 'my_car', onTap: () => _setFilter('my_car')),
              ],
            ),
            const SizedBox(height: 10),
            // 5. The real product feed.
            FutureBuilder<List<Vehicle>>(
              future: _garageFuture,
              builder: (context, garageSnapshot) {
                // Real fix (new) -- used to just take whichever vehicle
                // happened to be first in an arbitrary list order.
                // Prefers the real default vehicle now (migration 047),
                // falling back to the first one only if somehow none is
                // marked default (a defensive fallback, not the
                // intended real path).
                final garage = garageSnapshot.data;
                final firstVehicle = (garage?.isNotEmpty ?? false)
                    ? garage!.firstWhere((v) => v.isDefault, orElse: () => garage.first)
                    : null;
                if (_feedFilter == 'my_car' && auth.isLoggedIn && garageSnapshot.connectionState == ConnectionState.waiting) {
                  return const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: Center(child: CircularProgressIndicator()));
                }
                _ensureFeedLoaded(language, firstVehicle);
                if (_feedFilter == 'my_car' && firstVehicle == null) {
                  // patch-navy-car-cards: no car saved -- the same navy box, "Add a vehicle ›" (opens My Garage)
                  return _NavyCarCard(vehicle: null, label: isAr ? 'المركبة النشطة' : 'ACTIVE VEHICLE', onTap: () => _navigateToGarage(context));
                }
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Real "Active Vehicle" banner (new) -- matches the
                    // real Stitch reference design directly. Only ever
                    // shown when the My Car filter is genuinely active
                    // AND a real vehicle is selected -- never a
                    // decorative placeholder.
                    // patch-navy-car-cards: "My car" chosen -- the navy box as before (the same design as "Shopping for" at the top)
                    if (_feedFilter == 'my_car' && firstVehicle != null)
                      _NavyCarCard(vehicle: firstVehicle, label: isAr ? 'المركبة النشطة' : 'ACTIVE VEHICLE', onTap: () => _navigateToGarage(context), margin: const EdgeInsets.only(bottom: 12)),
                    FutureBuilder<List<Product>>(
                      future: _feedFuture,
                      builder: (context, feedSnapshot) {
                        if (feedSnapshot.connectionState == ConnectionState.waiting) {
                          return const ProductGridSkeleton();
                        }
                    if (feedSnapshot.hasError) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        child: Text('${tr(context, 'could_not_load_products')}\n${feedSnapshot.error}', style: TextStyle(color: palette.muted), textAlign: TextAlign.center),
                      );
                    }
                    final first = feedSnapshot.data ?? [];
                    final products = [...first, ..._feedMore];      // patch-page-cap: the first page and the ones loaded since
                    if (products.isEmpty) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        child: Text(tr(context, 'no_products_yet'), style: TextStyle(color: palette.muted), textAlign: TextAlign.center),
                      );
                    }
                    return LayoutBuilder(
                      builder: (context, gridConstraints) {
                        final cardWidth = (gridConstraints.maxWidth - 10) / 2;
                        final cardHeight = productCardHeightFor(cardWidth);
                        return Column(children: [      // patch-page-cap: the grid, then a small spinner while the next part loads
                          GridView.builder(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 2,
                            mainAxisSpacing: 10,
                            crossAxisSpacing: 10,
                            childAspectRatio: cardWidth / cardHeight,
                          ),
                          itemCount: products.length,
                          itemBuilder: (context, i) {
                            final p = products[i];
                            return ProductCard(
                              product: p,
                              onTap: () => context.push('/product/${p.id}'),
                              // Real "confirmed fit" badge (new) -- only
                              // ever shown for genuine My Car results,
                              // which are already always fitment-filtered
                              // server-side (see _ensureFeedLoaded).
                              showConfirmedFitBadge: _feedFilter == 'my_car' && (firstVehicle?.hasYear ?? false),      // patch-garage-optional-year
                            );
                      },
                    ),
                          if (_feedMoreLoading)
                            const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))),
                        ]);
                  },
                    );
                  },
                    ),
                  ],
                );
              },
            ),
          ],
          ),
        ),
      ),
      ),
    );
  }
}

class _ShoppingForCard extends StatelessWidget {
  final Future<List<Vehicle>>? garageFuture;
  final bool isLoggedIn;
  final VoidCallback onNavigateToGarage;
  const _ShoppingForCard({required this.garageFuture, required this.isLoggedIn, required this.onNavigateToGarage});

  // patch-navy-car-cards: "Shopping for" in the navy design (the one "My car" has), with the saved car or "Add a vehicle ›"
  @override
  Widget build(BuildContext context) {
    final label = tr(context, 'shopping_for').toUpperCase();
    if (!isLoggedIn || garageFuture == null) {
      return _NavyCarCard(vehicle: null, label: label, onTap: onNavigateToGarage);
    }
    return FutureBuilder<List<Vehicle>>(
      future: garageFuture,
      builder: (context, snapshot) {
        final vehicles = snapshot.data ?? [];
        final vehicle = vehicles.isNotEmpty ? vehicles.firstWhere((v) => v.isDefault, orElse: () => vehicles.first) : null;
        return _NavyCarCard(vehicle: vehicle, label: label, onTap: onNavigateToGarage);
      },
    );
  }
}

/// Real diagonal-edge clip -- the slanted photo panel of the car boxes. The top edge starts 25% in from the left, the bottom edge runs
/// the full width. Set mirrored: true for RTL (Arabic), where the photo panel sits on the left instead of the right.
class _DiagonalClipper extends CustomClipper<Path> {
  final bool mirrored;
  const _DiagonalClipper({this.mirrored = false});

  @override
  Path getClip(Size size) {
    final path = Path();
    if (mirrored) {
      path.moveTo(0, 0);
      path.lineTo(size.width * 0.75, 0);
      path.lineTo(size.width, size.height);
      path.lineTo(0, size.height);
    } else {
      path.moveTo(size.width * 0.25, 0);
      path.lineTo(size.width, 0);
      path.lineTo(size.width, size.height);
      path.lineTo(0, size.height);
    }
    path.close();
    return path;
  }

  @override
  bool shouldReclip(covariant _DiagonalClipper oldClipper) => oldClipper.mirrored != mirrored;
}

/// The car box on Home ("Shopping for" at the top, and the box under "My car"): LEAP navy (a navy gradient, a shine across the top, a deep
/// shadow), the gold label, the car's name in white, and the car's real photo in the slanted panel (Vehicle.heroPhotoUrl), or a car icon when it
/// has none. With no car: "Add a vehicle ›". Tapping it opens My Garage (patch-navy-car-cards; the design of patch-active-vehicle-navy).
class _NavyCarCard extends StatelessWidget {
  final Vehicle? vehicle;
  final String label;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry margin;
  const _NavyCarCard({required this.vehicle, required this.label, this.onTap, this.margin = EdgeInsets.zero});

  @override
  Widget build(BuildContext context) {
    final isAr = context.watch<LanguageState>().isArabic;
    final car = vehicle;
    final photo = car?.heroPhotoUrl;
    const icon = Icon(Icons.directions_car, size: 20, color: Color(0xB3FFFFFF));
    return Container(
      margin: margin,
      height: 76,
      clipBehavior: Clip.antiAlias,
      decoration: Premium.navyRaised(radius: 12),
      foregroundDecoration: Premium.gloss(radius: 12),
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: onTap,
          child: Stack(
            children: [
              Positioned.fill(
                child: FractionallySizedBox(
                  widthFactor: 0.315,
                  alignment: isAr ? Alignment.centerLeft : Alignment.centerRight,
                  child: ClipPath(
                    clipper: _DiagonalClipper(mirrored: isAr),
                    child: Container(
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF1F5574), Color(0xFF2D6F92)]),
                      ),
                      child: Center(
                        child: Container(
                          width: 75,
                          height: 75,
                          padding: const EdgeInsets.all(5),
                          child: photo != null
                              ? _maybeNoWhite(
                                  // patch-logo-no-background: the brand's logo (no photo of the car): its white background is taken away, the logo keeps its colours
                                  photo == car?.brandPhotoUrl,
                                  CachedNetworkImage(
                                    imageUrl: ApiClient.resolveMediaUrl(photo),
                                    fit: BoxFit.contain,
                                    fadeInDuration: const Duration(milliseconds: 300),
                                    errorWidget: (context, url, error) => icon,
                                  ),
                                )
                              : icon,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              Positioned(
                left: isAr ? 100 : 14,
                right: isAr ? 8 : 100,
                top: 14,
                child: Directionality(
                  textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(label, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: isAr ? 0 : 1, color: const Color(0xFFF2C14A))),
                      const SizedBox(height: 4),
                      car != null
                          ? Text(
                              car.hasYear ? '${car.labelFor(isAr)} · ${car.subLabel}' : car.labelFor(isAr),      // patch-garage-optional-year
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w700, fontSize: 10.5, letterSpacing: 0.6, color: Colors.white),
                            )
                          : Text('${tr(context, 'add_a_vehicle')} ›', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: Colors.white)),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;
  const _FilterChip({required this.label, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    // raised: the chosen one raised gold; it sinks while pressed
    return PressDown(child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
        decoration: selected ? Premium.goldRaised(radius: 20) : Premium.pill(context),
        child: Text(
          label,
          // REAL BUG FOUND AND FIXED HERE while migrating this widget
          // to be theme-aware: selected text used hardcoded white,
          // the same real white-on-gold contrast issue already found
          // and fixed elsewhere earlier this session -- gold is too
          // light for white text to read well against.
          style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: selected ? const Color(0xFF0B3146) : palette.ink),
        ),
      ),
    ));
  }
}

// patch-logo-no-background: white (and near-white) becomes see-through, every other colour stays as it is: new alpha = 3 x alpha - (R + G + B),
// so pure white is 0, a light grey edge fades, and black or any strong colour stays fully visible. A real car photo is shown unchanged.
const ColorFilter _noWhite = ColorFilter.matrix(<double>[
  1, 0, 0, 0, 0,
  0, 1, 0, 0, 0,
  0, 0, 1, 0, 0,
  -1, -1, -1, 3, 0,
]);
Widget _maybeNoWhite(bool isLogo, Widget child) => isLogo ? ColorFiltered(colorFilter: _noWhite, child: child) : child;
