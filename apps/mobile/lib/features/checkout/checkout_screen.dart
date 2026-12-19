import 'dart:async';
import 'package:flutter/material.dart';
import '../../widgets/premium.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:geolocator/geolocator.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../core/config/app_config.dart';
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/api_error_text.dart';
import '../../core/visit_counter.dart';      // patch-visitors
import '../../core/currency_state.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../core/cart_state.dart';
import '../../core/draft_order_queue.dart';
import '../../services/api_client.dart';
import '../../widgets/step_progress_indicator.dart';
import '../../widgets/free_shipping.dart';
import '../../widgets/cart_price_lines.dart';
import '../../widgets/info_dot.dart';      // patch-info-dots

/// BUY-034: guided checkout flow. Guest checkout is enabled by default per
/// the product decision in the Charter — buyers are prompted to create an
/// account on the confirmation screen instead of being blocked here.
/// BUY-040: payment methods are rendered from a provider-agnostic list so
/// adding a region-specific method (e.g. Mada) is config, not a rewrite.
///
/// IMPORTANT, FLAGGED HONESTLY: "Place order" below calls the real
/// POST /order endpoint and creates a real order with real supplier
/// sub-orders — that part is genuine. It does NOT yet actually charge the
/// selected payment method. services/api's payment module (Stripe/APS/
/// PayPal) exists and is tested independently (see that module's tests),
/// but this screen doesn't call it yet — connecting "the buyer picked
/// Stripe" to "a real PaymentIntent gets created and confirmed before the
/// order is placed" is real remaining work, not done here. Right now this
/// screen places an order the same way regardless of which payment method
/// is selected.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _guestEmailController = TextEditingController();
  final _promoCodeController = TextEditingController();
  String? _selectedPayment;
  // Real, new -- fetched dynamically per country, replacing the old
  // fixed 4-method hardcoded list.
  List<dynamic> _paymentMethods = [];
  bool _isLoadingPaymentMethods = false;
  bool _isPlacingOrder = false;
  // Real shipping consolidation preference (#51) -- defaults to
  // false (ship as available), matching the only real behavior that
  // existed before this.
  bool _waitForAllShipments = false;
  // patch-ship-together: offered only for 2+ suppliers all in China (asked of the server, like the website); the "i" opens the explanation
  Map<String, dynamic>? _together;
  String? _togetherKey;
  bool get _togetherAllowed => _together?['allowed'] == true;
  void _checkTogether(List<String> productIds, String? country) {
    final key = '${([...productIds]..sort()).join(',')}|${country ?? ''}';
    if (key == _togetherKey) return;
    _togetherKey = key;
    ApiClient().fetchShipTogether(productIds, country: country).then((r) {
      if (mounted && _togetherKey == key) setState(() => _together = r);
    }).catchError((_) {
      if (mounted && _togetherKey == key) setState(() => _together = null);
    });
  }
  String? _togetherCountry() {
    final address = _savedAddresses.firstWhere((a) => a['id'] == _selectedAddressId, orElse: () => null);
    return address == null ? null : address['country'] as String?;
  }
  static String _shortDate(String iso, bool ar) {
    final d = DateTime.tryParse(iso);
    if (d == null) return iso;
    const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const arM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return '${d.day} ${(ar ? arM : en)[d.month - 1]}';
  }
  String? _errorMessage;

  // Real checkout step progress (new) -- closes a real gap: no
  // indicator existed showing a buyer how far through checkout they
  // are. This screen is one real scrollable form, not separate wizard
  // pages, so "current step" is tracked by real scroll position
  // (which of the 3 real section headers is closest to the top of the
  // viewport) via GlobalKeys attached to each real section below --
  // the most honest signal for a single-page form, not a guessed or
  // hardcoded step.
  final _scrollController = ScrollController();
  final _addressSectionKey = GlobalKey();
  final _paymentSectionKey = GlobalKey();
  final _summarySectionKey = GlobalKey();
  int _currentStep = 0;

  void _updateCurrentStepFromScroll() {
    final keys = [_addressSectionKey, _paymentSectionKey, _summarySectionKey];
    var newStep = 0;
    for (var i = 0; i < keys.length; i++) {
      final box = keys[i].currentContext?.findRenderObject() as RenderBox?;
      if (box == null) continue;
      // A real section is "reached" once its own top has scrolled to
      // (or past) roughly the top quarter of the real viewport --
      // matches how a buyer would naturally describe "I'm looking at
      // the payment section now" rather than requiring it to be
      // exactly pinned to the very top pixel.
      final position = box.localToGlobal(Offset.zero).dy;
      if (position <= MediaQuery.of(context).size.height * 0.35) {
        newStep = i;
      }
    }
    if (newStep != _currentStep && mounted) {
      setState(() => _currentStep = newStep);
    }
  }

  // Real shipping address state (migration 030) -- a real logged-in
  // buyer must pick a real saved address or add a new one right here;
  // a real guest places an order without one, confirmed afterward
  // instead (see order_detail_screen.dart's pending-address banner).
  List<dynamic> _savedAddresses = [];
  String? _selectedAddressId;
  bool _isLoadingAddresses = false;

  // Real promo code UI state -- the applied code itself now lives in
  // CartState (persisted on the real backend cart), confirmed with
  // the person: survives leaving this screen entirely. Only the
  // in-progress spinner and the transient success/error message stay
  // screen-local here.
  String? _promoMessage;
  bool _isValidatingPromo = false;
  // Confirmed with the person through several rounds of clarification:
  // ticks every second purely to force the ring's display to
  // re-render (the real remaining time is always computed fresh from
  // cart.lockExpiresAt, never tracked separately here). _hasHandledExpiry
  // guards the auto-navigate-back-to-basket behavior below so it only
  // fires once per lock, not repeatedly every second after it fires.
  Timer? _countdownTimer;
  bool _hasHandledExpiry = false;

  @override
  void initState() {
    super.initState();
    VisitCounter.instance.count('checkout');      // patch-visitors
    // Real guest-email autofill (#20) -- device-local only, prefills
    // from a previously-used real guest email so a repeat guest
    // checkout doesn't retype it every time.
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadSavedGuestEmail());
    // Real stock recheck at checkout start (#17) -- refreshes the
    // cart from the real backend (already returns live
    // stockQuantity per item) rather than trusting whatever was
    // already in memory from whenever the cart screen was last
    // loaded, which could be stale by the time checkout opens.
    WidgetsBinding.instance.addPostFrameCallback((_) => _recheckStock());
    // Real saved addresses, fetched once on load -- only meaningful
    // for a real logged-in buyer (migration 030).
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadSavedAddresses());
    // Confirmed with the person: starts (or continues) the real
    // 60-minute checkout price lock the moment this screen loads.
    WidgetsBinding.instance.addPostFrameCallback((_) => context.read<CartState>().forCheckout.lockPrices());
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final cart = context.read<CartState>().forCheckout;
      final expiresAt = cart.lockExpiresAt;
      if (expiresAt != null && DateTime.now().isAfter(expiresAt) && !_hasHandledExpiry) {
        _hasHandledExpiry = true;
        // Confirmed with the person: send the buyer back to the
        // basket and auto-refresh prices the moment the lock
        // genuinely expires, rather than leaving them on checkout
        // staring at a frozen 00:00.
        Navigator.of(context).pop();
        cart.refresh();
        return;
      }
      setState(() {}); // real tick -- forces the ring to re-render each second
    });
    _scrollController.addListener(_updateCurrentStepFromScroll);
  }

  static const _guestEmailStorageKey = 'leap_last_guest_checkout_email';
  final _secureStorage = const FlutterSecureStorage();

  Future<void> _loadSavedGuestEmail() async {
    final auth = context.read<AuthState>();
    if (auth.isLoggedIn) return; // a real logged-in buyer never needs this
    try {
      final saved = await _secureStorage.read(key: _guestEmailStorageKey);
      if (saved != null && saved.isNotEmpty && mounted && _guestEmailController.text.isEmpty) {
        setState(() => _guestEmailController.text = saved);
      }
    } catch (_) {
      // Real, honest no-op -- a real failure reading local storage
      // just means no autofill, never blocks checkout.
    }
  }

  List<String> _stockChangedItemNames = [];

  Future<void> _recheckStock() async {
    final cart = context.read<CartState>().forCheckout;
    final beforeQuantities = {for (final i in cart.items) i.productId: i.quantity};
    await cart.refresh();
    if (!mounted) return;
    final changed = <String>[];
    for (final item in cart.items) {
      final before = beforeQuantities[item.productId];
      // Real, deliberate check: only surfaces a real problem -- the
      // cart quantity now exceeding real current stock -- not every
      // real stock number fluctuation (e.g. stock going up, or
      // staying comfortably above the cart quantity, is never worth
      // interrupting checkout over).
      if (before != null && item.quantity > item.stockQuantity) {
        changed.add(item.name);
      }
    }
    if (changed.isNotEmpty) setState(() => _stockChangedItemNames = changed);
  }

  Future<void> _loadSavedAddresses() async {
    final auth = context.read<AuthState>();
    if (!auth.isLoggedIn) return;
    setState(() => _isLoadingAddresses = true);
    try {
      final addresses = await ApiClient().fetchMyAddresses(auth.token!);
      setState(() {
        _savedAddresses = addresses;
        // patch-hub-checkout-fixes: after an edit the address picked stays picked
        final keep = _selectedAddressId != null && addresses.any((a) => a['id'] == _selectedAddressId);
        if (addresses.isNotEmpty && !keep) {
          final defaultAddr = addresses.firstWhere((a) => a['isDefault'] == true, orElse: () => addresses.first);
          _selectedAddressId = defaultAddr['id'] as String;
        }
        // Real, confirmed with the person -- if there are no real
        // saved addresses, the address section's own empty-state UI
        // (below) shows a real, explicit "add an address" prompt
        // instead of auto-navigating away immediately.
      });
      if (_selectedAddressId != null) _loadPaymentMethods();
    } catch (_) {
      // Real, honest fallback: if this fails, the address section's
      // own empty-state UI (real "add an address" prompt) will show
      // instead, same as if the buyer genuinely had none yet.
    } finally {
      if (mounted) setState(() => _isLoadingAddresses = false);
    }
  }

  // Real, new -- fetches the real payment methods active for whichever
  // real country the buyer's currently-selected address is in.
  // Resets the real selected payment (if it's no longer in the new
  // real list) whenever the buyer switches to a different saved
  // address with a different real country.
  Future<void> _loadPaymentMethods() async {
    final address = _savedAddresses.firstWhere((a) => a['id'] == _selectedAddressId, orElse: () => null);
    if (address == null) return;
    final country = address['country'] as String?;
    if (country == null || country.isEmpty) return;
    setState(() => _isLoadingPaymentMethods = true);
    try {
      final methods = await ApiClient().fetchPaymentMethodsForCountry(country);
      setState(() {
        _paymentMethods = methods;
        final stillAvailable = methods.any((m) => m['id'] == _selectedPayment);
        if (!stillAvailable) _selectedPayment = methods.isNotEmpty ? methods.first['id'] as String : null;
      });
    } catch (_) {
      // Real, honest fallback: if this fails, the payment section's
      // own real empty-state message shows instead, same as if this
      // country genuinely had none active yet.
      setState(() => _paymentMethods = []);
    } finally {
      if (mounted) setState(() => _isLoadingPaymentMethods = false);
    }
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    _scrollController.dispose();
    _guestEmailController.dispose();
    _promoCodeController.dispose();
    super.dispose();
  }

  Widget _buildLockCountdown(CheckoutCart cart) {
    final expiresAt = cart.lockExpiresAt;
    if (!cart.lockActive || expiresAt == null) return const SizedBox.shrink();
    final remaining = expiresAt.difference(DateTime.now());
    if (remaining.isNegative) return const SizedBox.shrink();
    final minutes = remaining.inMinutes;
    final seconds = remaining.inSeconds % 60;
    final progress = (remaining.inSeconds / 3600).clamp(0.0, 1.0);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final palette = LeapPalette.of(context);
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 10),
      child: SizedBox(
        width: 54,
        height: 54,
        child: Stack(
          alignment: Alignment.center,
          children: [
            CircularProgressIndicator(
              value: progress,
              strokeWidth: 5,
              backgroundColor: isDark ? palette.line : const Color(0xFFF0997B),
              valueColor: AlwaysStoppedAnimation(isDark ? const Color(0xFFF0997B) : const Color(0xFFD85A30)),
            ),
            Text(
              '${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: palette.ink),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _applyPromoCode() async {
    final code = _promoCodeController.text.trim();
    if (code.isEmpty) return;
    setState(() { _isValidatingPromo = true; _promoMessage = null; });
    try {
      final cart = context.read<CartState>().forCheckout;
      await cart.applyPromoCode(code);
      // Real, specific "you saved $X" confirmation -- closes a real
      // gap: only a generic "Promo applied" message existed before,
      // even though the exact real amount is already computable.
      // Correctly avoids guessing an amount for free_shipping (that
      // real amount depends on server-side shipping calculation,
      // computed only at real order placement).
      if (mounted) {
        final saved = cart.appliedDiscountUsd;
        final wonByLoyalty = cart.appliedDiscountSource == 'loyalty';
        setState(() => _promoMessage = wonByLoyalty
            ? '${trRead(context, 'loyalty_beats_promo')} (${formatPrice(context, saved)}) ${trRead(context, 'loyalty_beats_promo_suffix')}'
            : saved > 0
                ? '${trRead(context, 'you_saved')} ${formatPrice(context, saved)}!'
                : trRead(context, 'promo_applied'));
      }
    } on ApiException catch (e) {
      setState(() => _promoMessage = e.message);
    } finally {
      if (mounted) setState(() => _isValidatingPromo = false);
    }
  }

  Future<void> _removePromoCode() async {
    await context.read<CartState>().forCheckout.removePromoCode();
    if (mounted) {
      setState(() {
        _promoMessage = null;
        _promoCodeController.clear();
      });
    }
  }

  // patch-card-payment-screens: the chosen method is a card payment (Amazon Payment Services)
  bool get _cardChosen => _paymentMethods.any((m) => m['id'] == _selectedPayment && m['card'] == true);

  Future<void> _placeOrder() async {
    final auth = context.read<AuthState>();
    final cart = context.read<CartState>().forCheckout;

    if (!auth.isLoggedIn && _guestEmailController.text.trim().isEmpty) {
      setState(() => _errorMessage = trRead(context, 'please_enter_email_order'));
      return;
    }
    // Real email FORMAT validation (new) -- closes a real gap: only
    // presence was checked before, not format. A guest who typed
    // something that isn't a real email would never receive their
    // order confirmation, tracking updates, or the real welcome email
    // this session's own backend work added. Uses the exact same
    // regex the backend's own isValidEmail already uses
    // (auth/routes.js), for consistency between what the app accepts
    // and what the server would too.
    if (!auth.isLoggedIn && !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(_guestEmailController.text.trim())) {
      setState(() => _errorMessage = trRead(context, 'please_enter_valid_email'));
      return;
    }

    // Real address validation (migration 030) -- a real logged-in
    // buyer must have picked a saved address; a real guest has no such
    // requirement (their address comes after confirmation instead).
    String? addressId;
    // Real, kept declared (always null now) since it's still passed
    // to the real order-create calls below -- the real inline-
    // address-creation-at-submit-time flow itself is gone, replaced
    // by real navigation to the shared address form screen.
    Map<String, dynamic>? inlineAddress;
    if (auth.isLoggedIn) {
      if (_selectedAddressId == null) {
        setState(() => _errorMessage = trRead(context, 'please_select_address'));
        return;
      }
      addressId = _selectedAddressId;
    }

    setState(() {
      _isPlacingOrder = true;
      _errorMessage = null;
    });

    try {
      final result = await ApiClient().placeOrder(
        lang: context.read<LanguageState>().isArabic ? 'ar' : 'en',
        items: cart.items,
        userId: auth.isLoggedIn ? auth.user!['id'] as String : null,
        guestEmail: auth.isLoggedIn ? null : _guestEmailController.text.trim(),
        promoCode: cart.appliedPromoCode,
        addressId: addressId,
        address: inlineAddress,
        waitForAllShipments: _waitForAllShipments && _togetherAllowed,      // patch-ship-together
        displayCurrency: context.read<CurrencyState>().currencyCode,
        cartId: cart.cartId,
        paymentMethod: _selectedPayment,      // patch-card-payment-screens
      );
      // Real guest-email autofill save (#20) -- device-local only,
      // best-effort, never blocks a real successful order over a
      // real local-storage write failure.
      if (!auth.isLoggedIn) {
        _secureStorage.write(key: _guestEmailStorageKey, value: _guestEmailController.text.trim()).catchError((_) {});
      }
      for (final item in cart.items) {
        VisitCounter.instance.count('order', productId: item.productId, orderId: '${result['id']}');      // patch-visitors
      }
      // patch-card-payment-screens: a card order is paid now, on Amazon's page (opened inside the app)
      // patch-card-basket: the basket keeps its lines until Amazon confirms the payment (the server takes them out then)
      final payment = result['payment'];
      if (payment is Map && payment['method'] == 'card') {
        if (mounted) {
          final guestQuery = auth.isLoggedIn ? '' : '&guestEmail=${Uri.encodeQueryComponent(_guestEmailController.text.trim())}';
          context.go('/pay/${result['id']}?start=1$guestQuery');
        }
        return;
      }
      await cart.clearAfterOrder();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(trRead(context, 'order_placed_with_id').replaceAll('{id}', '${result['id']}'))),
        );
        // Real geolocation-based address suggestion (migration 030) --
        // confirmed design: shown right after a real guest order is
        // placed (they have no address on file yet), before the
        // account-creation prompt. Real, dismissable -- never blocks
        // getting to '/orders' if declined.
        if (!auth.isLoggedIn) {
          await _showAddressSuggestion(result['id'] as String, _guestEmailController.text.trim());
        }
        // Real guest-to-account conversion prompt (migration 029) --
        // shown right after a real guest order is placed, confirmed
        // design: only for a real guest checkout, never a logged-in
        // buyer who obviously already has an account.
        var choseToCreateAccount = false;
        if (!auth.isLoggedIn) {
          choseToCreateAccount = await _showGuestAccountPrompt(_guestEmailController.text.trim());
        }
        // REAL BUG FOUND AND FIXED HERE: this used to always navigate to
        // '/orders' after the prompt closed, regardless of what was
        // chosen -- but when "Create account" was tapped, that real
        // push to '/signup' was racing against this real go('/orders')
        // firing right after, since a dialog's own Future resolves the
        // instant it's popped, not after any navigation triggered by
        // its own button finishes. Skip this navigation entirely when
        // signup was chosen -- the push to '/signup' is the real, final
        // destination in that case, not a stop on the way to '/orders'.
        // Real improvement (new) -- goes straight to the new order's
        // own real detail page (tracking, itemized breakdown, etc.)
        // rather than the general orders list, so a buyer doesn't have
        // to find and tap their own just-placed order themselves.
        // REAL BUG FOUND AND FIXED HERE, related to this same real
        // fix: this used to navigate here with no guestEmail at all
        // for a real guest order -- meaning a real guest landing on
        // their own just-placed order's detail page would have seen
        // an infinite loading spinner (this screen's own _load()
        // returned early for any non-logged-in visitor, with no error
        // shown), even before order_detail_screen.dart's own guest-
        // access fix this same session. Appends the real guestEmail
        // now, matching the exact same real query-param pattern
        // already used for returns/support tracking links.
        if (mounted && !choseToCreateAccount) {
          final guestQuery = auth.isLoggedIn ? '' : '?guestEmail=${Uri.encodeQueryComponent(_guestEmailController.text.trim())}';
          context.go('/orders/${result['id']}$guestQuery');
        }
      }
    } on ApiException catch (e) {
      setState(() => _errorMessage = apiErrorText(context, e));
      // Real draft-order queue offer (#60) -- only for a genuine
      // real network failure (the new typed isNetworkError flag),
      // never for a real validation error or any other real problem
      // that needs the person's own attention right now, not a
      // silent retry.
      if (e.isNetworkError && mounted) {
        final shouldSave = await showDialog<bool>(
          context: context,
          builder: (dialogContext) => AlertDialog(
            title: Text(trRead(context, 'save_order_for_later_title')),
            content: Text(trRead(context, 'save_order_for_later_body')),
            actions: [
              TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(trRead(context, 'no_thanks'))),
              TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(trRead(context, 'save_and_send_later'))),
            ],
          ),
        );
        if (shouldSave == true && mounted) {
          await DraftOrderQueue.save(
            items: cart.items,
            userId: auth.isLoggedIn ? auth.user!['id'] as String : null,
            guestEmail: auth.isLoggedIn ? null : _guestEmailController.text.trim(),
            promoCode: cart.appliedPromoCode,
            addressId: addressId,
            address: inlineAddress,
            waitForAllShipments: _waitForAllShipments && _togetherAllowed,      // patch-ship-together
          );
          if (mounted) {
            setState(() => _errorMessage = null);
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(trRead(context, 'order_saved_for_later'))));
          }
        }
      }
    } catch (e) {
      setState(() => _errorMessage = trRead(context, 'order_placement_error'));
    } finally {
      if (mounted) setState(() => _isPlacingOrder = false);
    }
  }

  // Real geolocation-based address suggestion (migration 030).
  // CONFIRMED design, refined over several rounds before building: a
  // real device location only gives real coordinates, not a full
  // postal address -- reverse-geocoded into a real, editable
  // suggestion (never blindly trusted), shown as a real form the
  // person reviews and adjusts before confirming. Real, dismissable --
  // declining (or denying location permission) leaves the real order
  // in a real, honest "pending address" state instead, with a real
  // "Add address" action always available later from the order detail
  // screen.
  Future<void> _showAddressSuggestion(String orderId, String guestEmail) async {
    if (!mounted) return;
    Map<String, dynamic>? suggested;
    try {
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
        suggested = null;
      } else {
        final serviceEnabled = await Geolocator.isLocationServiceEnabled();
        if (serviceEnabled) {
          final position = await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 8)),
          );
          suggested = await ApiClient().reverseGeocode(position.latitude, position.longitude, lang: context.read<LanguageState>().isArabic ? 'ar' : 'en');
        }
      }
    } catch (_) {
      suggested = null; // Real, honest fallback -- an empty, manually-fillable form instead.
    }

    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (context) => _AddressConfirmationSheet(
        orderId: orderId,
        guestEmail: guestEmail,
        suggestedCity: suggested?['city'] as String? ?? '',
        suggestedCountry: suggested?['country'] as String? ?? '',
        suggestedStreet: suggested?['streetAddress'] as String? ?? '',
        wasSuggested: suggested != null,
      ),
    );
  }

  // Real guest-to-account conversion prompt (migration 029) --
  // confirmed design: shown right on the order confirmation moment,
  // not via a separate email. Real, dismissable -- a guest is never
  // forced into creating an account, just genuinely nudged. Pre-fills
  // the exact real guest email used, since signing up with that exact
  // same email is what genuinely links the just-placed order to it.
  // Returns true if the person chose to create an account, so the
  // caller can skip navigating anywhere else afterward.
  Future<bool> _showGuestAccountPrompt(String guestEmail) async {
    if (!mounted) return false;
    final isAr = context.watch<LanguageState>().isArabic;
    var choseToCreateAccount = false;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(isAr ? 'احفظ سجل طلباتك' : 'Save your order history'),
        content: Text(isAr
            ? 'أنشئ حسابًا لتتبع هذا الطلب وأي طلبات مستقبلية في مكان واحد.'
            : 'Create an account to track this order — and any future ones — in one place.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: Text(isAr ? 'لاحقًا' : 'Maybe later'),
          ),
          FilledButton(
            onPressed: () {
              choseToCreateAccount = true;
              Navigator.of(dialogContext).pop();
            },
            child: Text(isAr ? 'إنشاء حساب' : 'Create account'),
          ),
        ],
      ),
    );
    // The real push to '/signup' happens AFTER the dialog has fully
    // closed, not from inside its own button handler -- avoids the
    // exact real race this fix addresses.
    if (choseToCreateAccount && mounted) {
      context.push('/signup', extra: {'prefillEmail': guestEmail});
    }
    return choseToCreateAccount;
  }

  // Real shipping address picker (migration 030) -- a real logged-in
  // buyer picks a real saved address or fills in a new one right here;
  // required before placing the order.
  // Short (confirmed with the person via mockup): "+ Add" beside the title, and each saved address one tight row (its name and address on one line).
  Widget _buildAddressPicker() {
    if (_isLoadingAddresses) {
      return const Center(child: Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator()));
    }
    final palette = LeapPalette.of(context);
    final isAr = context.watch<LanguageState>().isArabic;
    Future<void> addAddress() async {
      // patch-address-limit-box: 3 saved addresses is the most: first a panel to change one or delete one (on the checkout)
      if (_savedAddresses.length >= 3) {
        final room = await _addressLimitSheet(isAr);
        if (room != true || !mounted) return;
      }
      if (!mounted) return;
      await context.push('/addresses/add');
      if (mounted) _loadSavedAddresses();
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(10, 8, 10, 6),
      decoration: Premium.card(context, radius: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: KeyedSubtree(key: _addressSectionKey, child: Text(tr(context, 'delivery_address'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)))),
              InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: addAddress,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                  child: Text(isAr ? '+ أضف' : '+ Add', style: const TextStyle(color: Color(0xFFC98A00), fontWeight: FontWeight.w800, fontSize: 12)),
                ),
              ),
            ],
          ),
          if (_savedAddresses.isEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 2, bottom: 2),
              child: Text(tr(context, 'no_saved_addresses'), style: TextStyle(fontSize: 12, color: palette.muted)),
            )
          else
            for (final a in _savedAddresses)
              InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: () {
                  setState(() => _selectedAddressId = a['id'] as String);
                  _loadPaymentMethods();
                },
                // patch-hub-checkout-fixes: the whole address shows (phone, district, postcode, national address), with an edit button
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 1),
                        child: Icon(
                          _selectedAddressId == a['id'] ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                          size: 18,
                          color: _selectedAddressId == a['id'] ? const Color(0xFFE39F0C) : palette.muted,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text.rich(
                              TextSpan(children: [
                                TextSpan(text: a['label'] as String? ?? tr(context, 'address_fallback_label'), style: const TextStyle(fontWeight: FontWeight.w700)),
                                TextSpan(text: ' · ${a['recipientName'] ?? ''}'),
                                if (a['isDefault'] == true) TextSpan(text: isAr ? '  · افتراضي' : '  · Default', style: const TextStyle(color: Color(0xFFC98A00), fontWeight: FontWeight.w800, fontSize: 11)),
                              ]),
                              style: const TextStyle(fontSize: 12.5),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              [
                                if ((a['phone'] as String? ?? '').trim().isNotEmpty) '\u200E${(a['phone'] as String).trim()}',
                                [a['streetAddress'], a['city'], a['state'], a['postalCode']].map((v) => (v as String? ?? '').trim()).where((v) => v.isNotEmpty).join(', '),
                                [
                                  a['country'] as String? ?? '',
                                  if ((a['nationalAddress'] as String? ?? '').trim().isNotEmpty) (a['nationalAddress'] as String).trim(),
                                ].where((v) => v.isNotEmpty).join(' · '),
                              ].where((v) => v.isNotEmpty).join('\n'),
                              style: TextStyle(fontSize: 11.5, height: 1.35, color: palette.muted),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: isAr ? 'تعديل' : 'Edit',
                        icon: Icon(Icons.edit_outlined, size: 18, color: palette.muted),
                        onPressed: () async {
                          await context.push('/addresses/edit', extra: Map<String, dynamic>.from(a as Map));
                          if (mounted) _loadSavedAddresses();
                        },
                      ),
                    ],
                  ),
                ),
              ),
        ],
      ),
    );
  }

  // patch-address-limit-box: the panel when the buyer already has 3 addresses: each with Edit (opens it, then back here) and Delete (asks
  // first; not the address chosen for this order). Answers true when there is room again (an address was deleted).
  Future<bool?> _addressLimitSheet(bool isAr) {
    final palette = LeapPalette.of(context);
    String? asking;
    bool busy = false;
    String? error;
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (sheetContext) => StatefulBuilder(builder: (sheetContext, setSheet) {
        Future<void> remove(Map a) async {
          final token = context.read<AuthState>().token;
          if (token == null) return;
          setSheet(() { busy = true; error = null; });
          try {
            await ApiClient().deleteAddress(token, a['id'] as String);
            final list = await ApiClient().fetchMyAddresses(token);
            if (!mounted) return;
            setState(() => _savedAddresses = list);
            if (list.length < 3) {
              Navigator.pop(sheetContext, true);
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(isAr ? '✓ تم حذف العنوان' : '✓ Address deleted')));
              return;
            }
            setSheet(() { asking = null; busy = false; });
          } catch (e) {
            setSheet(() { busy = false; error = e is ApiException ? e.message : (isAr ? 'حدث خطأ، حاول مرة أخرى' : 'Something went wrong, please try again'); });
          }
        }

        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(child: Container(width: 40, height: 4, margin: const EdgeInsets.only(top: 8), decoration: BoxDecoration(color: const Color(0xFFD0D7DD), borderRadius: BorderRadius.circular(9)))),
              Container(
                key: const Key('address-limit-sheet'),
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(colors: [Color(0xFF07202F), Color(0xFF0B3146), Color(0xFF173F57)]),
                  border: Border(bottom: BorderSide(color: Color(0xFFF5B316), width: 3)),
                ),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(isAr ? '📍 لديك 3 عناوين بالفعل' : '📍 You already have 3 addresses', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16.5)),
                  const SizedBox(height: 5),
                  Text(isAr ? '3 هو الحد الأقصى للعناوين المحفوظة. لإضافة عنوان جديد، عدّل أحدها أو احذفه.' : '3 is the most you can save. To add a new one, change one of these or delete it.',
                      style: const TextStyle(color: Color(0xFFC7D4DE), fontSize: 13, height: 1.4)),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 14, 14, 4),
                child: Column(children: [
                  for (final a in _savedAddresses) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                      decoration: BoxDecoration(border: Border.all(color: palette.line), borderRadius: BorderRadius.circular(12)),
                      child: Row(children: [
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('${a['label'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                            Text([a['recipientName'], a['streetAddress'], a['city']].where((x) => x != null && '$x'.isNotEmpty).join(' · '),
                                maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: palette.muted)),
                          ]),
                        ),
                        OutlinedButton(
                          onPressed: busy ? null : () async {
                            Navigator.pop(sheetContext, false);
                            await context.push('/addresses/edit', extra: Map<String, dynamic>.from(a as Map));
                            if (mounted) _loadSavedAddresses();
                          },
                          style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact, padding: const EdgeInsets.symmetric(horizontal: 10)),
                          child: Text(isAr ? 'تعديل' : 'Edit', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
                        ),
                        const SizedBox(width: 6),
                        if (a['id'] == _selectedAddressId)
                          SizedBox(width: 70, child: Text(isAr ? 'المختار لهذا الطلب' : 'chosen for this order', textAlign: TextAlign.center, style: TextStyle(fontSize: 11, color: palette.muted, height: 1.2)))
                        else
                          OutlinedButton(
                            key: Key('address-limit-delete-${a['id']}'),
                            onPressed: busy ? null : () => setSheet(() { asking = a['id'] as String; error = null; }),
                            style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact, padding: const EdgeInsets.symmetric(horizontal: 10), foregroundColor: const Color(0xFFB3261E), side: const BorderSide(color: Color(0xFFF0C9C6))),
                            child: Text(isAr ? 'حذف' : 'Delete', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
                          ),
                      ]),
                    ),
                    if (asking == a['id'])
                      Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(color: const Color(0xFFFBECEB), border: Border.all(color: const Color(0xFFF0C9C6)), borderRadius: BorderRadius.circular(12)),
                        child: Row(children: [
                          Expanded(child: Text(isAr ? 'حذف ${a['label'] ?? ''}؟' : 'Delete ${a['label'] ?? ''}?', style: const TextStyle(fontSize: 13))),
                          TextButton(onPressed: busy ? null : () => setSheet(() => asking = null), child: Text(isAr ? 'إبقاء' : 'Keep')),
                          FilledButton(
                            key: const Key('address-limit-delete-yes'),
                            onPressed: busy ? null : () => remove(a as Map),
                            style: FilledButton.styleFrom(backgroundColor: const Color(0xFFB3261E), visualDensity: VisualDensity.compact),
                            child: Text(busy ? '…' : (isAr ? 'حذف' : 'Delete')),
                          ),
                        ]),
                      ),
                  ],
                  if (error != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(error!, style: const TextStyle(color: Color(0xFFA12A21), fontSize: 12.5))),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                child: OutlinedButton(onPressed: busy ? null : () => Navigator.pop(sheetContext, false), child: Text(isAr ? 'إلغاء' : 'Cancel')),
              ),
            ],
          ),
        );
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final cart = context.watch<CartState>().forCheckout;
    final isAr = context.watch<LanguageState>().isArabic;

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, 'checkout'))),
      body: Column(
        children: [
          // Real checkout step progress (new) -- fixed at the top,
          // doesn't scroll away with the form, so a buyer can always
          // see how far through checkout they are.
          StepProgressIndicator(
            // short labels, so the bar stays one line
            labels: isAr ? const ['العنوان', 'الدفع', 'الملخص'] : const ['Address', 'Payment', 'Summary'],
            currentStep: _currentStep,
          ),
          Expanded(
            child: ListView(
              controller: _scrollController,
              // every gap between the boxes is 8 (the smallest one), the steps bar included
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 16),
              children: [
          // Real stock-change warning (#17) -- only shown when the
          // real recheck above found a real, genuine problem: a cart
          // quantity that now exceeds real current stock.
          if (_stockChangedItemNames.isNotEmpty)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: Colors.orange.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.warning_amber_rounded, color: Colors.orange.shade800, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      tr(context, _stockChangedItemNames.length == 1 ? 'checkout_stock_changed_one' : 'checkout_stock_changed_many').replaceAll('{items}', _stockChangedItemNames.join(', ')),
                      style: TextStyle(color: Colors.orange.shade900, fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
          if (auth.isLoggedIn)
            // one slim line (about 28 px)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(color: LeapPalette.of(context).chalk, borderRadius: BorderRadius.circular(10)),
              child: Row(
                children: [
                  Icon(Icons.check_circle, size: 14, color: LeapPalette.of(context).gauge),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text.rich(
                      TextSpan(children: [
                        TextSpan(text: '${tr(context, 'ordering_as')} '),
                        TextSpan(text: '${auth.user!['email']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      ]),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 11.5),
                    ),
                  ),
                ],
              ),
            )
          else if (AppConfig.guestCheckoutEnabled) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: LeapPalette.of(context).chalk, borderRadius: BorderRadius.circular(10)),
              child: Text(
                tr(context, 'guest_checkout_note'),
                style: TextStyle(fontSize: 12.5, color: LeapPalette.of(context).muted),
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _guestEmailController,
              keyboardType: TextInputType.emailAddress,
              decoration: InputDecoration(labelText: tr(context, 'email_for_confirmation')),
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => context.push('/login'),
              child: Text(tr(context, 'have_account_login_instead')),
            ),
          ],
          if (auth.isLoggedIn) ...[
            const SizedBox(height: 8),
            _buildAddressPicker(),
          ],
          const SizedBox(height: 8),
          KeyedSubtree(key: _paymentSectionKey, child: Row(children: [      // patch-info-dots: the card note is behind the "i"
            Text(tr(context, 'payment_method'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
            if (_cardChosen) InfoDot('🔒 ${tr(context, 'card_pay_note')}', color: LeapPalette.of(context).muted, size: 16),
          ])),
          const SizedBox(height: 8),
          if (_isLoadingPaymentMethods)
            const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Center(child: CircularProgressIndicator(strokeWidth: 2)))
          else if (_paymentMethods.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Text(tr(context, 'no_payment_methods_for_country'), style: TextStyle(fontSize: 12.5, color: LeapPalette.of(context).muted)),
            )
          else
            // patch-hub-checkout-fixes: each payment method one slim row (about half the height)
            ..._paymentMethods.map((m) {
              final on = _selectedPayment == m['id'];
              return Container(
                margin: const EdgeInsets.only(bottom: 6),
                decoration: Premium.card(context, radius: 10, ring: on ? LeapPalette.of(context).signal : null),
                child: InkWell(
                  borderRadius: BorderRadius.circular(10),
                  onTap: () => setState(() => _selectedPayment = m['id'] as String),
                  child: SizedBox(
                    height: 42,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      child: Row(
                        children: [
                          Icon(on ? Icons.radio_button_checked : Icons.radio_button_unchecked, size: 18, color: on ? const Color(0xFFE39F0C) : LeapPalette.of(context).muted),
                          const SizedBox(width: 8),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: CachedNetworkImage(
                              imageUrl: ApiClient.resolveMediaUrl(m['photoUrl'] as String),
                              width: 22,
                              height: 22,
                              fit: BoxFit.contain,
                              fadeInDuration: const Duration(milliseconds: 200),
                              errorWidget: (context, url, error) => const Icon(Icons.credit_card, size: 18),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              isAr ? (m['nameAr'] as String) : (m['nameEn'] as String),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            }),
          // patch-card-payment-screens: paid now on Amazon's secure page (and a tag while LEAP tests it)
          if (_cardChosen)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (_paymentMethods.any((m) => m['id'] == _selectedPayment && m['cardTest'] == true))
                  Container(
                    margin: const EdgeInsets.only(bottom: 6),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                    decoration: BoxDecoration(color: const Color(0xFFFDF1D6), borderRadius: BorderRadius.circular(99)),
                    child: Text(tr(context, 'card_test_mode'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF7A4E00))),
                  ),
              ]),
            ),
          // Real shipping consolidation preference (#51) -- only
          // shown when the real cart genuinely has items from more
          // than one real supplier (via each real CartItem's own
          // supplierName). A single-supplier order has nothing real
          // to consolidate or wait for.
          // patch-ship-together: like the website: the switch only for 2+ suppliers all in China; parts from 2+ countries: the "separate
          // parcels" note instead; the explanation behind an "i"; turned on: the date everything arrives (the latest date of the parts)
          if (cart.items.map((i) => i.supplierName).toSet().length > 1) ...[
            Builder(builder: (context) {
              final isAr = context.watch<LanguageState>().isArabic;
              WidgetsBinding.instance.addPostFrameCallback((_) => _checkTogether(cart.items.map((i) => i.productId).toList(), _togetherCountry()));
              final countries = ((_together?['countries'] as List?) ?? const []).cast<Map>();
              if (!_togetherAllowed) {
                if (countries.length < 2) return const SizedBox.shrink();
                final names = countries.map((c) => (isAr && (c['ar'] ?? '').toString().isNotEmpty ? c['ar'] : c['en']).toString()).join(isAr ? '، ' : ', ');
                return Container(
                  key: const Key('separate-parcels'),
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: Premium.card(context, radius: 10),
                  child: Text('📦 ${tr(context, 'ship_together_countries').replaceAll('{n}', '${countries.length}').replaceAll('{list}', names)}', style: const TextStyle(fontSize: 13)),
                );
              }
              final by = _together?['allBy'] as String?;
              return Container(
                key: const Key('ship-together'),
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.fromLTRB(12, 6, 4, 10),
                decoration: Premium.card(context, radius: 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(child: Text(tr(context, 'wait_for_all_shipments_title'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14))),
                        InfoDot(tr(context, 'ship_together_info_text'), color: LeapPalette.of(context).muted, size: 20),      // patch-info-box-full: the same "i" as everywhere
                        const Spacer(),
                        Switch(value: _waitForAllShipments, onChanged: (v) => setState(() => _waitForAllShipments = v)),
                      ],
                    ),
                    if (_waitForAllShipments && by != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(tr(context, 'ship_together_all_on').replaceAll('{date}', _shortDate(by, isAr)), key: const Key('ship-together-date'), style: const TextStyle(color: Color(0xFF145C33), fontWeight: FontWeight.w600, fontSize: 13)),
                      ),
                  ],
                ),
              );
            }),
          ],
          // (the box above ends with an 8 gap)
          KeyedSubtree(key: _summarySectionKey, child: Text(tr(context, 'order_summary'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
          const SizedBox(height: 8),
          // Real itemized breakdown (new) -- closes a real gap: before
          // this, a buyer reviewing checkout (an irreversible,
          // payment-adjacent action) only ever saw an aggregate count
          // and total, never which real products or how many of each
          // they were actually about to buy.
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            decoration: Premium.card(context, radius: 10),
            child: Column(
              children: [
                for (final item in cart.items)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    // Real, new -- tapping this item opens its own
                    // product page.
                    child: Material(
                      type: MaterialType.transparency,
                      child: InkWell(
                        onTap: () => context.push('/product/${item.productId}'),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                          children: [
                            // Real product thumbnail (new) -- closes a
                            // real gap: only the product's name was shown
                            // as plain text before, no real photo at all.
                            ClipRRect(
                              borderRadius: BorderRadius.circular(6),
                              child: item.imageUrl != null
                                  ? CachedNetworkImage(
                                      fadeInDuration: const Duration(milliseconds: 300),
                                      imageUrl: ApiClient.resolveMediaUrl(item.imageUrl!),
                                      width: 56,
                                      height: 56,
                                      fit: BoxFit.cover,
                                      placeholder: (context, url) => Container(width: 56, height: 56, color: Colors.white),
                                      errorWidget: (context, url, error) => Container(
                                        width: 36,
                                        height: 36,
                                        color: Colors.white,
                                        child: Icon(Icons.broken_image_outlined, size: 14, color: LeapPalette.of(context).muted),
                                      ),
                                    )
                                  : Container(
                                      width: 56,
                                      height: 56,
                                      color: Colors.white,
                                      child: Icon(Icons.inventory_2_outlined, size: 14, color: LeapPalette.of(context).muted),
                                    ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${item.quantity} × ${item.name}',
                                    style: const TextStyle(fontSize: 12.5),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  // during a checkout hold: the held units and the units added later (two prices)
                                  if (item.lines.length > 1) CartPriceLines(item: item, compact: true),
                                  // a part from a quotation (migration 141): its number
                                  if (item.quotationId != null)
                                    Text('📄 ${item.quotationId}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFFC98A00))),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(formatPrice(context, item.price * item.quantity), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                            const SizedBox(width: 4),
                            Icon(Icons.chevron_right, size: 16, color: LeapPalette.of(context).muted),
                          ],
                            ),
                            // Confirmed with the person: shown only for
                            // this specific item, only while its own
                            // real live price has genuinely diverged
                            // from the real locked one -- the charged
                            // amount doesn't change, purely informational.
                            if (item.priceChanged)
                              Padding(
                                padding: const EdgeInsets.only(left: 66, top: 2),
                                child: Text(
                                  tr(context, 'price_updated_since_added'),
                                  style: TextStyle(fontSize: 10.5, fontStyle: FontStyle.italic, color: LeapPalette.of(context).muted),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          // the promo code on a raised card: the field set in, a raised navy Apply
          Container(
            padding: const EdgeInsets.all(8),
            decoration: Premium.card(context, radius: 14),
            child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _promoCodeController,
                  enabled: cart.appliedPromoCode == null,
                  textCapitalization: TextCapitalization.characters,
                  decoration: InputDecoration(labelText: tr(context, 'promo_code_field')),
                ),
              ),
              const SizedBox(width: 8),
              if (cart.appliedPromoCode == null)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF0B3146), foregroundColor: Colors.white),
                  onPressed: _isValidatingPromo ? null : _applyPromoCode,
                  child: _isValidatingPromo
                      ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : Text(tr(context, 'apply')),
                )
              else
                OutlinedButton(onPressed: _removePromoCode, child: Text(tr(context, 'remove'))),
            ],
          )),
          if (_promoMessage != null) ...[
            const SizedBox(height: 6),
            Text(
              _promoMessage!,
              style: TextStyle(fontSize: 12, color: cart.appliedPromoCode != null ? LeapPalette.of(context).gauge : Colors.red),
            ),
          ],
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: Premium.card(context, radius: 10),
            child: Column(
              children: [
                // Confirmed with the person via mockup: shown only
                // when there's a genuine real difference to show --
                // no product-level discount currently active means
                // this line and "You saved" below it are both
                // pointless noise, not just zero.
                if (cart.totalSaved > 0) ...[
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(tr(context, 'total_before_discount'), style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5)),
                      Text(
                        formatPrice(context, cart.totalBeforeDiscount),
                        style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5, decoration: TextDecoration.lineThrough),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                ],
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('${cart.itemCount} ${tr(context, 'item_count_label')} · ${tr(context, 'subtotal')}', style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5)),
                    Text(formatPrice(context, cart.total), style: const TextStyle(fontWeight: FontWeight.w700)),
                  ],
                ),
                // Confirmed with the person: when a promo IS applied,
                // this real discount line now sits BEFORE the final
                // "You saved" line below it, not after -- and "You
                // saved" becomes the real, combined total (product
                // discount + promo discount together), not just the
                // product-level portion alone.
                if (cart.appliedDiscountSource == 'promo') ...[
                  const SizedBox(height: 6),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${tr(context, 'discount')} (${cart.appliedPromoCode})', style: TextStyle(color: LeapPalette.of(context).gauge, fontSize: 12.5)),
                      Text('-${formatPrice(context, cart.appliedDiscountUsd)}', style: TextStyle(color: LeapPalette.of(context).gauge, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ],
                // Confirmed with the person: shown whenever the real
                // loyalty discount is the one actually applied --
                // whether or not a promo code is also present, so a
                // buyer always sees exactly which real discount their
                // order is getting, not just an unlabeled total.
                if (cart.appliedDiscountSource == 'loyalty') ...[
                  const SizedBox(height: 6),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${tr(context, 'loyalty_discount_label')} (${cart.loyaltyDiscountPercentage.toStringAsFixed(0)}% ${tr(context, 'loyalty_off_suffix')})', style: TextStyle(color: LeapPalette.of(context).gauge, fontSize: 12.5)),
                      Text('-${formatPrice(context, cart.appliedDiscountUsd)}', style: TextStyle(color: LeapPalette.of(context).gauge, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ],
                ShippingFeeRow(shipping: cart.shipping, padding: const EdgeInsets.only(top: 6)),
                if (cart.totalSaved + cart.appliedDiscountUsd + cart.shippingSaved > 0) ...[
                  const SizedBox(height: 6),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(tr(context, 'you_saved'), style: TextStyle(color: LeapPalette.of(context).gauge, fontSize: 12.5, fontWeight: FontWeight.w600)),
                          if (cart.shippingSaved > 0)
                            Text(
                              cart.totalSaved + cart.appliedDiscountUsd > 0
                                  ? tr(context, 'saved_breakdown').replaceAll('{discount}', formatPrice(context, cart.totalSaved + cart.appliedDiscountUsd)).replaceAll('{shipping}', formatPrice(context, cart.shippingSaved))
                                  : tr(context, 'saved_free_shipping'),
                              style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 11.5),
                            ),
                        ],
                      ),
                      Text(formatPrice(context, cart.totalSaved + cart.appliedDiscountUsd + cart.shippingSaved), style: TextStyle(color: LeapPalette.of(context).gauge, fontSize: 12.5, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ],
              ],
            ),
          ),
          if (_errorMessage != null) ...[
            const SizedBox(height: 8),
            Text(_errorMessage!, style: const TextStyle(color: Colors.red, fontSize: 12.5)),
          ],
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            _buildLockCountdown(cart),
            Expanded(
              child: ElevatedButton(
                onPressed: (cart.isEmpty || _isPlacingOrder || _stockChangedItemNames.isNotEmpty) ? null : _placeOrder,
                child: _isPlacingOrder
                    ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text('${tr(context, _cardChosen ? 'place_order_and_pay' : 'place_order')} · ${formatPriceWithUsd(context, cart.totalWithShipping - cart.appliedDiscountUsd)}'),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// Real, editable address confirmation sheet (migration 030) -- shown
// after a real guest order is placed, pre-filled from real reverse
// geocoding when available (never blindly trusted -- always editable),
// or a real empty form when location wasn't available/granted.
class _AddressConfirmationSheet extends StatefulWidget {
  final String orderId;
  final String guestEmail;
  final String suggestedCity;
  final String suggestedCountry;
  final String suggestedStreet;
  final bool wasSuggested;

  const _AddressConfirmationSheet({
    required this.orderId,
    required this.guestEmail,
    required this.suggestedCity,
    required this.suggestedCountry,
    required this.suggestedStreet,
    required this.wasSuggested,
  });

  @override
  State<_AddressConfirmationSheet> createState() => _AddressConfirmationSheetState();
}

class _AddressConfirmationSheetState extends State<_AddressConfirmationSheet> {
  late final _recipientController = TextEditingController();
  late final _phoneController = TextEditingController();
  late final _countryController = TextEditingController(text: widget.suggestedCountry);
  late final _cityController = TextEditingController(text: widget.suggestedCity);
  late final _streetController = TextEditingController(text: widget.suggestedStreet);
  bool _isSaving = false;
  String? _error;

  @override
  void dispose() {
    _recipientController.dispose();
    _phoneController.dispose();
    _countryController.dispose();
    _cityController.dispose();
    _streetController.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    if (_recipientController.text.trim().isEmpty ||
        _phoneController.text.trim().isEmpty ||
        _countryController.text.trim().isEmpty ||
        _cityController.text.trim().isEmpty ||
        _streetController.text.trim().isEmpty) {
      setState(() => _error = trRead(context, 'fill_every_field'));
      return;
    }
    setState(() { _isSaving = true; _error = null; });
    try {
      await ApiClient().confirmOrderAddress(
        widget.orderId,
        {
          'recipientName': _recipientController.text.trim(),
          'phone': _phoneController.text.trim(),
          'country': _countryController.text.trim(),
          'city': _cityController.text.trim(),
          'streetAddress': _streetController.text.trim(),
        },
        guestEmail: widget.guestEmail,
        source: widget.wasSuggested ? 'geolocation' : 'manual',
      );
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20, right: 20, top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              tr(context, widget.wasSuggested ? 'address_confirm_title' : 'address_prompt_title'),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(
              widget.wasSuggested
                  ? tr(context, 'address_found_hint')
                    : tr(context, 'address_undetected_hint'),
              style: TextStyle(fontSize: 12.5, color: LeapPalette.of(context).muted),
            ),
            const SizedBox(height: 16),
            TextField(controller: _recipientController, decoration: InputDecoration(labelText: tr(context, 'recipient_name_field'))),
            const SizedBox(height: 10),
            TextField(controller: _phoneController, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr(context, 'phone_field'))),
            const SizedBox(height: 10),
            TextField(controller: _countryController, decoration: InputDecoration(labelText: tr(context, 'country_field'))),
            const SizedBox(height: 10),
            TextField(controller: _cityController, decoration: InputDecoration(labelText: tr(context, 'city_field'))),
            const SizedBox(height: 10),
            TextField(controller: _streetController, decoration: InputDecoration(labelText: tr(context, 'street_address_field'))),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(_error!, style: const TextStyle(color: Colors.red, fontSize: 12.5)),
            ],
            const SizedBox(height: 18),
            Row(
              children: [
                Expanded(
                  child: TextButton(
                    onPressed: _isSaving ? null : () => Navigator.of(context).pop(),
                    child: Text(tr(context, 'address_add_later')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FilledButton(
                    onPressed: _isSaving ? null : _confirm,
                    child: _isSaving
                        ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : Text(tr(context, 'confirm_label')),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
