import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'core/theme.dart';
import 'widgets/logo_flight.dart';      // patch-logo-flight
import 'core/auth_state.dart';
import 'core/currency_state.dart';
import 'core/cart_state.dart';
import 'core/fly_to_cart.dart';
import 'core/language_state.dart';
import 'core/app_lock_state.dart';
import 'core/theme_state.dart';
import 'core/garage_state.dart';
import 'core/visit_counter.dart';      // patch-visitors
import 'core/product_slide.dart';
import 'widgets/app_lock_gate.dart';
import 'widgets/force_update_gate.dart';
import 'widgets/theme_reveal.dart';
import 'widgets/liquid_nav_bar.dart';
import 'core/app_strings.dart';
import 'services/api_client.dart';
import 'features/splash/splash_screen.dart';
import 'features/home/home_screen.dart';
import 'features/search/search_screen.dart';
import 'features/catalog/shop_by_symptom_screen.dart';
import 'features/catalog/which_part_wizard_screen.dart';
import 'features/catalog/product_comparison_screen.dart';
import 'features/support/report_bug_screen.dart';
import 'features/account/legal_document_screen.dart';
import 'features/account/site_pages.dart';      // the website footer's six pages, from admin Settings
import 'features/support/contact_us_screen.dart';
import 'models/product.dart';
import 'models/vehicle.dart';
import 'features/garage/garage_screen.dart';
import 'features/garage/vehicle_parts_screen.dart';
import 'features/quote_requests/request_quote_screen.dart';
import 'features/quote_requests/my_requests_screen.dart';
import 'features/quote_requests/quote_request_detail_screen.dart';
import 'features/catalog/category_screen.dart';
import 'features/catalog/category_browse_screen.dart';
import 'features/catalog/product_screen.dart';
import 'features/cart/cart_screen.dart';
import 'features/checkout/checkout_screen.dart';
import 'features/checkout/card_payment_screen.dart';      // patch-card-payment-screens
import 'features/orders/orders_screen.dart';
import 'features/orders/order_detail_screen.dart';
import 'features/orders/tracking_screen.dart';
import 'features/orders/returns_screen.dart';
import 'features/orders/return_case_detail_screen.dart';
import 'features/account/account_screen.dart';
import 'features/account/loyalty_detail_screen.dart';
import 'features/account/addresses_screen.dart';
import 'features/account/wishlist_screen.dart';
import 'features/saved_searches/saved_searches_screen.dart';
import 'features/account/notifications_screen.dart';
import 'features/account/referrals_screen.dart';
import 'features/account/address_form_screen.dart';
import 'features/account/change_email_screen.dart';
import 'features/account/two_factor_setup_screen.dart';
import 'features/account/delete_account_screen.dart';
import 'features/support/chat_screen.dart';
import 'features/support/new_ticket_screen.dart';
import 'features/support/ticket_detail_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/login_two_factor_screen.dart';
import 'features/auth/signup_screen.dart';
import 'features/auth/forgot_password_screen.dart';
import 'features/auth/reset_password_screen.dart';
import 'features/quotations/quotations_screens.dart';
import 'widgets/sign_in_gate.dart';      // patch-sign-in-gate

final GoRouter appRouter = GoRouter(
  initialLocation: '/splash',
  routes: [
    GoRoute(path: '/splash', builder: (context, state) => const SplashScreen()),
    ShellRoute(
      builder: (context, state, child) => RootShell(child: child),
      routes: [
        GoRoute(path: '/home', builder: (context, state) => const HomeScreen()),
        GoRoute(path: '/categories', builder: (context, state) => const CategoryBrowseScreen()),
        GoRoute(path: '/cart', builder: (context, state) => const CartScreen()),
        GoRoute(path: '/orders', builder: (context, state) => OrdersScreen(initialTab: state.uri.queryParameters['tab'])),
        GoRoute(path: '/account', builder: (context, state) => const AccountScreen()),
      ],
    ),
    GoRoute(path: '/garage', builder: (context, state) => const SignInGate(titleEn: 'My Garage', titleAr: 'مركبتي', lineEn: 'Log in to see your cars', lineAr: 'سجّل الدخول لرؤية سياراتك', child: GarageScreen())),      // patch-sign-in-gate
    GoRoute(
      path: '/vehicle-parts',
      builder: (context, state) {
        final vehicle = state.extra;
        return vehicle is Vehicle ? VehiclePartsScreen(vehicle: vehicle) : const GarageScreen();
      },
    ),
    GoRoute(path: '/request-quote', builder: (context, state) => const SignInGate(titleEn: 'Request a quote', titleAr: 'طلب عرض سعر', lineEn: 'Log in to request a part', lineAr: 'سجّل الدخول لطلب قطعة', child: RequestQuoteScreen())),      // patch-sign-in-gate
    GoRoute(path: '/part-requests', builder: (context, state) => const SignInGate(titleEn: 'My Requests', titleAr: 'طلباتي', lineEn: 'Log in to see your part requests', lineAr: 'سجّل الدخول لرؤية طلبات القطع', child: MyRequestsScreen())),      // patch-sign-in-gate
    GoRoute(path: '/part-requests/:id', builder: (context, state) => SignInGate(titleEn: 'My Requests', titleAr: 'طلباتي', lineEn: 'Log in to see your part requests', lineAr: 'سجّل الدخول لرؤية طلبات القطع', child: QuoteRequestDetailScreen(requestId: state.pathParameters['id']!))),      // patch-sign-in-gate
    GoRoute(
      path: '/search',
      builder: (context, state) => SearchScreen(initialQuery: (state.extra as Map?)?['initialQuery'] as String?),
    ),
    GoRoute(path: '/shop-by-symptom', builder: (context, state) => const ShopBySymptomScreen()),
    GoRoute(path: '/which-part-wizard', builder: (context, state) => const WhichPartWizardScreen()),
    GoRoute(
      path: '/compare-products',
      builder: (context, state) => ProductComparisonScreen(products: state.extra as List<Product>),
    ),
    GoRoute(path: '/report-bug', builder: (context, state) => const ReportBugScreen()),
    GoRoute(path: '/terms', builder: (context, state) => const SitePageScreen(pageKey: 'terms')),
    GoRoute(path: '/page/:key', builder: (context, state) => SitePageScreen(pageKey: state.pathParameters['key'] ?? 'about')),
    GoRoute(path: '/contact-us', builder: (context, state) => const ContactUsScreen()),
    GoRoute(path: '/privacy', builder: (context, state) => const SitePageScreen(pageKey: 'privacy')),
    GoRoute(path: '/addresses', builder: (context, state) => const SignInGate(titleEn: 'Addresses', titleAr: 'العناوين', lineEn: 'Log in to see your addresses', lineAr: 'سجّل الدخول لرؤية عناوينك', child: AddressesScreen())),      // patch-sign-in-gate
    GoRoute(path: '/wishlist', builder: (context, state) => const SignInGate(titleEn: 'Wishlist', titleAr: 'المفضلة', lineEn: 'Log in to see the parts you saved', lineAr: 'سجّل الدخول لرؤية القطع التي حفظتها', child: WishlistScreen())),      // patch-sign-in-gate
    GoRoute(path: '/saved-searches', builder: (context, state) => const SignInGate(titleEn: 'Saved Searches', titleAr: 'عمليات البحث المحفوظة', lineEn: 'Log in to see your saved searches', lineAr: 'سجّل الدخول لرؤية عمليات البحث المحفوظة', child: SavedSearchesScreen())),      // patch-sign-in-gate
    GoRoute(path: '/notifications', builder: (context, state) => const SignInGate(titleEn: 'Notifications', titleAr: 'الإشعارات', lineEn: 'Log in to see your notifications', lineAr: 'سجّل الدخول لرؤية إشعاراتك', child: NotificationsScreen())),      // patch-sign-in-gate
    GoRoute(path: '/quotations', builder: (context, state) => const SignInGate(titleEn: 'My quotations', titleAr: 'عروض أسعاري', lineEn: 'Log in to see your quotations', lineAr: 'سجّل الدخول لرؤية عروض الأسعار', child: MyQuotationsScreen())),      // patch-sign-in-gate
    GoRoute(path: '/quotations/new', builder: (context, state) => SignInGate(titleEn: 'Get a quotation', titleAr: 'الحصول على عرض سعر', lineEn: 'Log in to get a quotation', lineAr: 'سجّل الدخول لطلب عرض سعر', child: NewQuotationScreen(fromBasket: state.uri.queryParameters['from'] == 'basket'))),      // patch-sign-in-gate
    GoRoute(path: '/quotations/:id', builder: (context, state) => SignInGate(titleEn: 'My quotations', titleAr: 'عروض أسعاري', lineEn: 'Log in to see your quotations', lineAr: 'سجّل الدخول لرؤية عروض الأسعار', child: QuotationDetailScreen(quotationId: state.pathParameters['id']!))),      // patch-sign-in-gate
    GoRoute(path: '/referrals', builder: (context, state) => const SignInGate(titleEn: 'Refer a friend', titleAr: 'ادعُ صديقًا', lineEn: 'Log in to invite friends and earn rewards', lineAr: 'سجّل الدخول لدعوة أصدقائك وكسب المكافآت', child: ReferralsScreen())),      // patch-sign-in-gate
    GoRoute(path: '/addresses/add', builder: (context, state) => const SignInGate(titleEn: 'Addresses', titleAr: 'العناوين', lineEn: 'Log in to see your addresses', lineAr: 'سجّل الدخول لرؤية عناوينك', child: AddressFormScreen())),      // patch-sign-in-gate
    GoRoute(path: '/account/change-email', builder: (context, state) => const ChangeEmailScreen()),
    GoRoute(path: '/account/two-factor', builder: (context, state) => const TwoFactorSetupScreen()),
    GoRoute(path: '/account/delete', builder: (context, state) => const DeleteAccountScreen()),      // patch-account-delete-steps
    GoRoute(
      path: '/account/loyalty',
      builder: (context, state) => SignInGate(titleEn: 'My tier', titleAr: 'عضويتي', lineEn: 'Log in to see your points', lineAr: 'سجّل الدخول لرؤية نقاطك', child: LoyaltyDetailScreen(status: state.extra as Map<String, dynamic>)),      // patch-sign-in-gate
    ),
    GoRoute(
      path: '/addresses/edit',
      builder: (context, state) => SignInGate(titleEn: 'Addresses', titleAr: 'العناوين', lineEn: 'Log in to see your addresses', lineAr: 'سجّل الدخول لرؤية عناوينك', child: AddressFormScreen(existing: state.extra as Map<String, dynamic>?)),      // patch-sign-in-gate
    ),
    GoRoute(
      path: '/category-browse/:id',
      builder: (context, state) => CategoryBrowseScreen(initialCategoryId: state.pathParameters['id']!),
    ),
    GoRoute(
      path: '/category/:id',
      builder: (context, state) {
        // Real Map extra from CategoryBrowseScreen (categoryName + the
        // exact real Part tapped); falls back to a plain String extra
        // for any caller that just wants the flat category list with
        // no Part filter (none currently do, but kept for robustness
        // rather than assuming the shape).
        final extra = state.extra;
        String? categoryName;
        String? part;
        String? partLabel;
        if (extra is Map) {
          categoryName = extra['categoryName'] as String?;
          part = extra['part'] as String?;
          partLabel = extra['partLabel'] as String?;   // the part's name in the buyer's language (title only)
        } else if (extra is String) {
          categoryName = extra;
        }
        return CategoryScreen(
          categoryId: state.pathParameters['id']!,
          categoryName: categoryName ?? state.pathParameters['id']!,
          part: part,
          partLabel: partLabel,
        );
      },
    ),
    GoRoute(
      path: '/product/:id',
      // the product page slides in from the side (ProductSlide)
      pageBuilder: (context, state) => ProductSlide.page(state, ProductScreen(productId: state.pathParameters['id']!)),
    ),
    // Real alias route (new) -- closes a real, confirmed bug found
    // while extending deep-link scaffolding to product sharing:
    // shared product links point to /products/:id (plural, matching
    // apps/web-storefront's own real URL structure -- see
    // product_screen.dart's own _shareProduct), but this app's own
    // internal route was /product/:id (singular). Even with real
    // domain/signing fully configured for App Links/Universal Links,
    // a real shared link would have failed to route correctly inside
    // this app without this. Kept the original path too, since
    // internal navigation (e.g. from Home, Search, Cart) already
    // calls context.push('/product/$id') directly.
    GoRoute(
      path: '/products/:id',
      pageBuilder: (context, state) => ProductSlide.page(state, ProductScreen(productId: state.pathParameters['id']!)),
    ),
    GoRoute(path: '/checkout', builder: (context, state) => const CheckoutScreen()),
    // patch-card-payment-screens: paying a card order (start=1 right after checkout opens Amazon's page at once)
    GoRoute(path: '/pay/:id', builder: (context, state) => CardPaymentScreen(orderId: state.pathParameters['id']!, guestEmail: state.uri.queryParameters['guestEmail'], autoStart: state.uri.queryParameters['start'] == '1')),
    GoRoute(path: '/orders/:id', builder: (context, state) => OrderDetailScreen(orderId: state.pathParameters['id']!, guestEmail: state.uri.queryParameters['guestEmail'])),
    GoRoute(path: '/orders/:id/tracking', builder: (context, state) => TrackingScreen(orderId: state.pathParameters['id']!)),
    GoRoute(path: '/returns', builder: (context, state) => const SignInGate(titleEn: 'My returns', titleAr: 'مرتجعاتي', lineEn: 'Log in to see your returns', lineAr: 'سجّل الدخول لرؤية مرتجعاتك', child: ReturnsScreen())),      // patch-sign-in-gate
    GoRoute(path: '/returns/:id', builder: (context, state) => ReturnCaseDetailScreen(caseId: state.pathParameters['id']!, guestEmail: state.uri.queryParameters['guestEmail'])),
    GoRoute(path: '/support', builder: (context, state) => const SignInGate(titleEn: 'Leap Support', titleAr: 'دعم Leap', lineEn: 'Log in to see your support messages', lineAr: 'سجّل الدخول لرؤية رسائل الدعم', child: ChatScreen())),      // patch-sign-in-gate
    GoRoute(path: '/support/new', builder: (context, state) => const NewTicketScreen()),
    GoRoute(path: '/support/:id', builder: (context, state) => TicketDetailScreen(ticketId: state.pathParameters['id']!, guestEmail: state.uri.queryParameters['guestEmail'])),
    GoRoute(path: '/login', pageBuilder: (context, state) => LogoFlight.page(state, const LoginScreen())),      // patch-logo-flight: fades when the logo travels here
    GoRoute(path: '/login/2fa', builder: (context, state) => LoginTwoFactorScreen(userId: state.extra as String)),
    GoRoute(path: '/signup', pageBuilder: (context, state) {      // patch-logo-flight: fades when the logo travels here
      final extra = state.extra is Map ? state.extra as Map : null;
      return LogoFlight.page(state, SignupScreen(prefillEmail: extra?['prefillEmail'] as String?));
    }),
    GoRoute(path: '/forgot-password', builder: (context, state) => const ForgotPasswordScreen()),
    GoRoute(
      path: '/reset-password',
      builder: (context, state) => ResetPasswordScreen(initialToken: state.uri.queryParameters['token']),
    ),
  ],
);

/// Bottom-nav tabs matching the reference prototype: Home, Shop, Cart,
/// Orders, Account.
class RootShell extends StatelessWidget {
  final Widget child;
  const RootShell({super.key, required this.child});

  static const _tabs = ['/home', '/categories', '/cart', '/orders', '/account'];

  int _indexForLocation(String location) {
    final i = _tabs.indexWhere((t) => location.startsWith(t));
    return i == -1 ? 0 : i;
  }

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.toString();
    // Real cart item-count badge (new) -- closes a real, common gap:
    // the bottom nav had no badges at all. context.watch is genuinely
    // safe here -- this is a real build() method (StatelessWidget's
    // own build, not an event-handler callback), the exact distinction
    // that mattered for the earlier real bugs found in this session.
    final cartItemCount = context.watch<CartState>().itemCount;
    final auth = context.watch<AuthState>();
    return Scaffold(
      body: child,
      bottomNavigationBar: LiquidNavBar(
        currentIndex: _indexForLocation(location),
        onTap: (i) {
          // Real fix: dismiss any currently-showing SnackBar the
          // instant a real tab switch happens. Confirmed root cause:
          // this Scaffold is shared across all 5 real tabs (only
          // body: content swaps underneath) -- a real message shown
          // on one tab would otherwise genuinely persist as an
          // overlay after switching to a different tab entirely,
          // since it's the same real Scaffold/ScaffoldMessenger the
          // whole time.
          ScaffoldMessenger.of(context).clearSnackBars();
          context.go(_tabs[i]);
        },
        items: [
          LiquidNavItem(icon: const Icon(Icons.home_outlined), label: tr(context, 'nav_home')),
          LiquidNavItem(icon: const Icon(Icons.grid_view_outlined), label: tr(context, 'nav_shop')),
          LiquidNavItem(
            // "Fly to cart" (core/fly_to_cart.dart): an added part lands here; its number waits while the part is in the air, then the tab bounces.
            icon: FlyCartTarget(
              child: FlyCartCount(
                itemCount: cartItemCount,
                builder: (context, count) => count > 0
                    ? Badge(
                        label: Text(count > 99 ? '99+' : '$count'),
                        child: const Icon(Icons.shopping_cart_outlined),
                      )
                    : const Icon(Icons.shopping_cart_outlined),
              ),
            ),
            label: tr(context, 'nav_cart'),
          ),
          LiquidNavItem(icon: const Icon(Icons.inventory_2_outlined), label: tr(context, 'nav_orders')),
          LiquidNavItem(
            // Real unread-notification badge (new) -- deliberately a
            // simple FutureBuilder, refetched on each real navigation
            // (this whole build() reruns then), rather than converting
            // RootShell to a StatefulWidget with its own polling timer
            // -- lower risk given recent history, accepting some
            // redundant real network calls in exchange for not adding
            // new persistent state to the app's own root shell.
            icon: !auth.isLoggedIn
                ? const Icon(Icons.person_outline)
                : FutureBuilder<int>(
                    future: ApiClient().fetchUnreadNotificationCount(auth.token!, lang: context.read<LanguageState>().language),
                    builder: (context, snapshot) {
                      final count = snapshot.data ?? 0;
                      return count > 0
                          ? Badge(
                              label: Text(count > 99 ? '99+' : '$count'),
                              child: const Icon(Icons.person_outline),
                            )
                          : const Icon(Icons.person_outline);
                    },
                  ),
            label: tr(context, 'nav_account'),
          ),
        ],
      ),
    );
  }
}

class LeapApp extends StatelessWidget {
  const LeapApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthState()),
        // LanguageState must be declared BEFORE CartState: the cart now needs
        // the current language (to fetch Arabic product names), and a provider
        // can only read providers declared above it.
        ChangeNotifierProvider(create: (_) => LanguageState()),
        ChangeNotifierProxyProvider2<AuthState, LanguageState, CartState>(
          create: (_) => CartState(),
          update: (_, auth, language, cart) {
            cart!.updateToken(auth.token);
            cart.updateLanguage(language.language);
            return cart;
          },
        ),
        ChangeNotifierProvider(create: (_) => CurrencyState()),
        ChangeNotifierProvider(create: (_) => AppLockState()),
        ChangeNotifierProvider(create: (_) => ThemeState()),
        ChangeNotifierProvider(create: (_) => GarageState()),
        // patch-visitors: keeps the visit counter's sign-in up to date, so Admin > Visitors knows which buyer it is
        ProxyProvider<AuthState, VisitCounter>(lazy: false, update: (_, auth, __) { VisitCounter.instance.token = auth.token; return VisitCounter.instance; }),
      ],
      child: Consumer2<LanguageState, ThemeState>(
        builder: (context, languageState, themeState, _) {
          return MaterialApp.router(
            title: 'LEAP Auto Parts',
            debugShowCheckedModeBanner: false,
            theme: LeapTheme.light(),
            darkTheme: LeapTheme.dark(),
            themeMode: themeState.mode,
            routerConfig: appRouter,
            // Real RTL layout when Arabic is selected — Flutter's standard
            // Material widgets mirror automatically under Directionality.rtl
            // (padding, icons, row order, etc.). See LanguageState's header
            // comment for the honest scope boundary: this makes the LAYOUT
            // correctly RTL app-wide, but most existing screen text/labels
            // outside the product detail page are not yet translated into
            // Arabic — that's a real, separate follow-up, not hidden here.
            builder: (context, child) => Directionality(
              textDirection: languageState.isArabic ? TextDirection.rtl : TextDirection.ltr,
              // Real force-update gate (new) -- checked before the
              // real biometric app lock below: blocking a genuinely
              // outdated app should take priority over asking for
              // biometric auth (see widgets/force_update_gate.dart's
              // own header comment for the honest scope).
              // the animated theme change (Account > Appearance): the new theme spreads from the switch in a growing circle
              child: ThemeReveal(
                child: ForceUpdateGate(
                  child: AppLockGate(child: child ?? const SizedBox.shrink()),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
