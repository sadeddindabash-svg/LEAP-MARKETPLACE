import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';      // patch-security-fixes: the saved sign-in for a queued order
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';
import '../core/config/app_config.dart';
import '../models/product.dart';
import '../models/category.dart';
import '../models/cart_item.dart';
import '../models/cart_merge.dart';
import '../models/cart.dart';
import '../models/cart_shipping.dart';
import '../models/vehicle.dart';
import '../models/review.dart';
import '../models/saved_search.dart';
import '../models/quote_request.dart';
import '../core/server_messages.dart';
import '../core/language_state.dart';

/// Real, centralized offline/network-failure handling (new). Without
/// this, a real network failure (no internet, DNS lookup failure, a
/// request that times out) throws a raw `SocketException` or
/// `http.ClientException` -- neither is an `ApiException`, so the 65
/// real call sites below that only ever catch `ApiException`
/// specifically would either let a cryptic technical message like
/// "SocketException: Failed host lookup..." reach the screen, or (in
/// a screen with no generic catch-all) crash outright. Wrapping the
/// real `http.Client` here, once, converts those real failures into a
/// clear, friendly `ApiException` at a single point -- every existing
/// call site benefits automatically, none of them needed to change.
/// patch-system-load-safe: one page of a product list and how many there are in all.
class CategoryPage {
  final List<Product> items;
  final int total;
  const CategoryPage(this.items, this.total);
}

class _NetworkAwareClient extends http.BaseClient {
  final http.Client _inner;
  _NetworkAwareClient(this._inner);

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    try {
      // 30s, not a tighter value -- this file also has real multipart
      // photo uploads (uploadReviewPhoto, product-image) that can
      // genuinely take longer than a quick JSON API call on a slower
      // real connection; too tight a timeout would fail a real,
      // still-in-progress upload, not just a genuinely dead connection.
      return await _inner.send(request).timeout(const Duration(seconds: 30));
    } on SocketException {
      throw ApiException('No internet connection. Check your network and try again.', isNetworkError: true);
    } on TimeoutException {
      throw ApiException('The request took too long to respond. Check your connection and try again.', isNetworkError: true);
    } on http.ClientException catch (e) {
      throw ApiException('Could not reach the server: ${e.message}', isNetworkError: true);
    }
  }
}

/// Thin wrapper around services/api. Kept deliberately simple for the MVP —
/// swap in a generated client (e.g. from an OpenAPI spec) once the backend
/// contract stabilizes, rather than hand-maintaining this longer-term.
class ApiClient {
  final String baseUrl;
  final http.Client _client;

  ApiClient({String? baseUrl, http.Client? client})
      : baseUrl = baseUrl ?? AppConfig.apiBaseUrl,
        _client = _NetworkAwareClient(client ?? http.Client());

  /// REAL BUG FOUND AND FIXED HERE (second real bug in this exact spot,
  /// found right after fixing the first): the backend's upload endpoint
  /// (services/api/src/modules/uploads/routes.js) validates the
  /// REQUEST's mimetype against an allow-list (image/jpeg, image/png,
  /// image/webp) -- MultipartFile.fromBytes with no explicit
  /// contentType defaults to application/octet-stream, which that
  /// allow-list correctly rejects. fromPath used to infer this from the
  /// file extension automatically; fromBytes does not, so it has to be
  /// set explicitly here. Prefers the real XFile.mimeType (reliably
  /// populated on web, from the browser's own File.type), falling back
  /// to a real extension-based guess on platforms where that's null.
  static MediaType _mediaTypeFor(XFile file) {
    final reported = file.mimeType;
    if (reported != null && reported.startsWith('image/')) {
      return MediaType.parse(reported);
    }
    final name = file.name.toLowerCase();
    if (name.endsWith('.png')) return MediaType('image', 'png');
    if (name.endsWith('.webp')) return MediaType('image', 'webp');
    return MediaType('image', 'jpeg'); // matches pickImage's own default output format
  }

  /// Turns a relative media path (e.g. "/uploads/abc123.jpg", as returned
  /// by product.images) into a real, fully-qualified URL the app can
  /// actually load — the backend returns relative paths since it doesn't
  /// know its own public hostname at the time it serves the JSON (see
  /// services/api/src/modules/uploads/routes.js).
  static String resolveMediaUrl(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return '${AppConfig.apiBaseUrl}$path';
  }

  /// Real, admin-managed categories — replaces what used to be a
  /// hardcoded list in home_screen.dart. Fetched once; which language's
  /// name is shown is resolved locally (see ProductCategory.displayName),
  /// not via a ?lang= param, since the raw list itself doesn't change.
  Future<List<ProductCategory>> fetchCategories() async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/categories'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load categories (${response.statusCode})');
    }
    final body = jsonDecode(response.body) as List;
    return body.map((e) => ProductCategory.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<ProductCategory>> fetchPartsForCategory(String categoryId) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/categories/$categoryId/parts'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load parts (${response.statusCode})');
    }
    final body = jsonDecode(response.body) as List;
    return body.map((e) => ProductCategory.fromJson(e as Map<String, dynamic>)).toList();
  }

  /// patch-system-load-safe: one page of a category (40 products) and how many there are in all (the X-Total-Count header). The category
  /// screen loads the next page as the buyer scrolls, instead of the whole category at once.
  // patch-category-like-search: + sort and price (the search page's Filter)
  Future<CategoryPage> fetchCategoryPage(String categoryId, {String? part, String? generationId, String? modelId, String lang = 'en', int page = 1, int limit = 40, String? sort, num? minPrice, num? maxPrice, int? maxDeliveryDays}) async {
    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {
      'category': categoryId,
      if (part != null) 'part': part,
      if (generationId != null) 'generationId': generationId,
      if (modelId != null) 'modelId': modelId,      // patch-garage-optional-year: a garage car saved without its year
      'lang': lang,
      'page': '$page',
      'limit': '$limit',
      if (page > 1) 'more': '1',
      if (sort != null) 'sort': sort,      // patch-category-like-search
      if (minPrice != null) 'minPrice': '$minPrice',
      if (maxPrice != null) 'maxPrice': '$maxPrice',
      if (maxDeliveryDays != null) 'maxDeliveryDays': '$maxDeliveryDays',
    });
    final response = await _client.get(uri);
    if (response.statusCode != 200) {
      throw ApiException('Failed to load products (${response.statusCode})');
    }
    final body = jsonDecode(response.body) as List;
    final items = body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();
    final total = int.tryParse(response.headers['x-total-count'] ?? '') ?? items.length;
    return CategoryPage(items, total);
  }

  Future<List<Product>> fetchProductsByCategory(String categoryId, {String? part, String? vehicleId, String? generationId, String lang = 'en'}) async {
    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {
      'category': categoryId,
      if (part != null) 'part': part,
      if (vehicleId != null) 'vehicleId': vehicleId,
      if (generationId != null) 'generationId': generationId,
      'lang': lang,
    });
    final response = await _client.get(uri);
    if (response.statusCode != 200) {
      throw ApiException('Failed to load products (${response.statusCode})');
    }
    final body = jsonDecode(response.body) as List;
    return body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();
  }

  /// The home feed's real "Newest" / "My car" filter — no category
  /// scoping, browses across everything. `sort: 'newest'` orders by
  /// real creation time (see services/api/README.md's "Product
  /// search" section for why this endpoint previously had no explicit
  /// ordering at all).
  ///
  /// REAL BUG FOUND AND FIXED HERE (backend migration 044): "My car"
  /// used to pass `vehicleId`, joining a table nothing in this
  /// codebase ever wrote a real row into -- it silently returned
  /// nothing meaningful this whole time. Now takes generationId/year,
  /// the same real, populated filter the search vehicle picker uses.
  /// patch-top-selling-app: best sellers, top brands and top models of the buyer's country ([path]: home, car?modelId=, product/<id>). The shop
  /// works out the country from where the phone is, as for prices. Null when the list is switched off in the admin, empty, from an older shop,
  /// or the shop does not answer: the screen then looks as before.
  Future<Map<String, dynamic>?> fetchTopSelling(String path, {String lang = 'en'}) async {
    try {
      final base = Uri.parse('$baseUrl/top-selling/$path');
      final uri = base.replace(queryParameters: {...base.queryParameters, 'lang': lang});
      final response = await _client.get(uri).timeout(const Duration(seconds: 12));
      if (response.statusCode != 200) return null;
      final body = jsonDecode(response.body);
      return body is Map<String, dynamic> && body['on'] == true ? body : null;
    } catch (_) {
      return null;
    }
  }

  Future<List<Product>> fetchProducts({String? sort, String? generationId, int? year, String? modelId, String lang = 'en', int? limit, int? page}) async {
    // patch-page-cap: one answer holds at most 48 products; more than that (the garage asks for up to 200) is read page by page
    if (page == null && limit != null && limit > pageCap) {
      final out = <Product>[];
      for (var p = 1; out.length < limit; p++) {
        final part = await fetchProducts(sort: sort, generationId: generationId, year: year, modelId: modelId, lang: lang, limit: pageCap, page: p);
        out.addAll(part);
        if (part.length < pageCap) break;
      }
      return out.length > limit ? out.sublist(0, limit) : out;
    }
    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {
      if (sort != null) 'sort': sort,
      if (generationId != null) 'generationId': generationId,
      if (year != null) 'year': '$year',
      if (modelId != null) 'modelId': modelId,      // patch-garage-optional-year: a garage car saved without its year
      if (limit != null) 'limit': '$limit',
      if (page != null) 'page': '$page',
      'lang': lang,
    });
    final response = await _client.get(uri);
    if (response.statusCode != 200) {
      throw ApiException('Failed to load products (${response.statusCode})');
    }
    final body = jsonDecode(response.body) as List;
    return body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();
  }

  /// Real product search — matches part name, OEM number, category, or
  /// the vehicle brand/model this product fits (see
  /// services/api/src/modules/catalog/routes.js's GET /catalog/products
  /// for the full multi-word matching logic). Empty/whitespace-only
  /// queries are the caller's responsibility to avoid; this method
  /// doesn't special-case that.
  Future<List<Product>> searchProducts(String query, {String lang = 'en', String? generationId, int? year, String? brandId, String? modelId, String? sort, num? minPrice, num? maxPrice, int? maxDeliveryDays, int searchPage = 1}) async {
    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {
      if (query.isNotEmpty) 'search': query,
      'lang': lang,
      if (generationId != null) 'generationId': generationId,
      if (year != null) 'year': '$year',
      if (brandId != null) 'brandId': brandId,      // patch-search-no-year: a brand and model, every year
      if (modelId != null) 'modelId': modelId,
      if (sort != null) 'sort': sort,
      if (minPrice != null) 'minPrice': '$minPrice',
      if (maxPrice != null) 'maxPrice': '$maxPrice',
      if (maxDeliveryDays != null) 'maxDeliveryDays': '$maxDeliveryDays',
      'page': '$searchPage',      // patch-system-load-safe: the first results, in the same order (a common word could match thousands)
      'limit': '$pageCap',      // patch-page-cap: two pages of 48 (96 results, as the 100 before)
    });
    final response = await _client.get(uri);
    if (response.statusCode != 200) {
      throw ApiException('Search failed (${response.statusCode})');
    }
    final body = jsonDecode(response.body) as List;
    final found = body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();
    if (searchPage == 1 && found.length == pageCap) {
      found.addAll(await searchProducts(query, lang: lang, generationId: generationId, year: year, brandId: brandId, modelId: modelId, sort: sort, minPrice: minPrice, maxPrice: maxPrice, maxDeliveryDays: maxDeliveryDays, searchPage: 2));
    }
    return found;
  }

  /// patch-page-cap: the most products one answer of GET /catalog/products holds (the server's cap for buyers)
  static const int pageCap = 48;

  // ---------------- Structured Brand -> Model -> Generation cascade
  // (migration 010) -- the SAME reference data the supplier portal uses
  // to submit real fitment claims, now also exposed here for the
  // buyer-facing search filter (see search_screen.dart). Deliberately
  // NOT the flat GET /fitment/makes|vehicles pair used by My Garage --
  // that flat table is never actually referenced by any real product's
  // fitment (confirmed directly), so a Garage-style filter here would
  // silently match nothing real. Raw maps, not a typed model, matching
  // the same lightweight pattern already used for orders/notifications.

  Future<List<dynamic>> fetchVehicleBrands() async {
    final response = await _client.get(Uri.parse('$baseUrl/fitment/brands'));
    if (response.statusCode != 200) throw ApiException('Failed to load brands (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  // Real, new -- checkout's own real payment methods, filtered to
  // whichever real country the buyer's own selected shipping address
  // is in. The backend itself resolves either a real 2-letter country
  // code or a real full country name (what a saved address actually
  // stores), so this can be passed straight through unchanged.
  Future<List<dynamic>> fetchPaymentMethodsForCountry(String country) async {
    // patch-card-payment-screens: with the buyer's sign-in, so card payment shows for test buyers in test mode
    final signIn = await const FlutterSecureStorage().read(key: 'leap_auth_token').catchError((_) => null);
    final response = await _client.get(Uri.parse('$baseUrl/payment-methods/for-country/${Uri.encodeComponent(country)}'), headers: signIn != null ? {'Authorization': 'Bearer $signIn'} : null);
    if (response.statusCode != 200) throw ApiException('Failed to load payment methods (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  // patch-ship-together: can these parts wait and ship together (2+ suppliers, all in China)? { suppliers, countries: [{en, ar}], allowed, allBy }
  Future<Map<String, dynamic>> fetchShipTogether(List<String> productIds, {String? country}) async {
    final ids = [...productIds]..sort();
    final uri = Uri.parse('$baseUrl/order/ship-together').replace(queryParameters: {
      'productIds': ids.join(','),
      if (country != null && country.isNotEmpty) 'country': country,
    });
    final response = await _client.get(uri);
    if (response.statusCode != 200) throw ApiException('Failed to check shipping together (${response.statusCode})');
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  Future<List<dynamic>> fetchModelsForBrand(String brandId) async {
    final response = await _client.get(Uri.parse('$baseUrl/fitment/brands/$brandId/models'));
    if (response.statusCode != 200) throw ApiException('Failed to load models (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  Future<List<dynamic>> fetchGenerationsForModel(String modelId) async {
    final response = await _client.get(Uri.parse('$baseUrl/fitment/models/$modelId/generations'));
    if (response.statusCode != 200) throw ApiException('Failed to load generations (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  /// Real trending searches (new) -- genuinely aggregated from real,
  /// logged search queries platform-wide (see
  /// services/api/src/modules/catalog/routes.js's own real
  /// GET /trending-searches), not a hardcoded example list.
  Future<List<String>> fetchTrendingSearches() async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/trending-searches'));
    if (response.statusCode != 200) throw ApiException('Failed to load trending searches (${response.statusCode})');
    return (jsonDecode(response.body) as List).cast<String>();
  }

  /// Real search autocomplete (#28) -- calls the new real backend
  /// endpoint, matching on real, previously-searched terms.
  Future<List<String>> fetchAutocompleteSuggestions(String prefix) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/search-autocomplete?prefix=${Uri.encodeQueryComponent(prefix)}'));
    if (response.statusCode != 200) throw ApiException('Failed to load suggestions (${response.statusCode})');
    return (jsonDecode(response.body) as List).cast<String>();
  }

  /// Real minimum-supported app version (new) -- calls the new real,
  /// genuinely public backend endpoint (no auth required, since a
  /// real guest hasn't logged in yet and the whole point is to catch
  /// an outdated real app before it gets that far). Returns null when
  /// no real minimum has ever been configured.
  Future<String?> fetchMinAppVersion() async {
    final response = await _client.get(Uri.parse('$baseUrl/platform-settings/min-app-version'));
    if (response.statusCode != 200) throw ApiException('Failed to load minimum app version (${response.statusCode})');
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['minVersion'] as String?;
  }

  /// Real VIN decoding via NHTSA's own free, public vPIC API --
  /// genuinely free US government vehicle data, no API key or paid
  /// account required (confirmed directly: https://vpic.nhtsa.dot.gov
  /// is a real, no-auth, no-cost REST API). Returns the decoded real
  /// Make/Model/ModelYear as a simple map; the caller is responsible
  /// for fuzzy-matching these real values against this app's own
  /// real brand/model/generation records, since NHTSA's own naming
  /// won't always exactly match this app's (see
  /// vehicle_filter_sheet.dart's own _tryVinLookup for that real
  /// matching logic).
  ///
  /// HONEST LIMITATION: this is a real, direct third-party HTTP call
  /// made from the app itself, not proxied through the real backend.
  /// On a real Android/iOS build this works exactly like any other
  /// real HTTP call. On Flutter Web specifically (e.g. testing via
  /// `flutter run -d chrome`), this could be blocked by the browser's
  /// own CORS policy if NHTSA's API doesn't set permissive CORS
  /// headers -- genuinely untested here, since this sandbox has no
  /// real Flutter/Dart SDK to run it against. Worth confirming
  /// directly the first time this is tested for real.
  /// Real VIN decode (make + model year only) -- calls the real
  /// backend endpoint (GET /fitment/vin-decode/:vin), which checks
  /// the real vin_wmi_codes table (Chinese brands) first, then falls
  /// back to NHTSA's free API server-side. Deliberately does NOT
  /// return a model -- that genuinely needs a licensed provider this
  /// doesn't have, discussed directly with the person; the caller
  /// hands off to the brand/model/generation picker from here.
  Future<Map<String, String>> decodeVin(String vin) async {
    final trimmed = vin.trim().toUpperCase();
    if (trimmed.length != 17) {
      throw ApiException('A VIN is always 17 characters — please check and try again.');
    }
    final response = await _client.get(Uri.parse('$baseUrl/fitment/vin-decode/$trimmed'));
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200) {
      throw ApiException(body['error'] as String? ?? 'Could not reach the VIN decoder (${response.statusCode})');
    }
    final make = body['make'] as String?;
    if (make == null || make.isEmpty) {
      throw ApiException('This VIN could not be recognized. Try entering your vehicle manually instead.');
    }
    final model = body['model'] as String?;
    final modelYear = body['modelYear'];
    return {'make': make, 'model': model ?? '', 'year': modelYear == null ? '' : modelYear.toString()};
  }

  /// Real address autocomplete via OpenStreetMap's own free, public
  /// Nominatim API -- no API key or paid account required (confirmed
  /// directly: nominatim.openstreetmap.org is a real, no-auth REST
  /// API, per its own real, published usage policy).
  ///
  /// HONEST, IMPORTANT LIMITATION, stated directly: Nominatim's own
  /// real usage policy explicitly caps public-instance use at a
  /// maximum of 1 request/second and asks callers not to use it for
  /// real, sustained autocomplete-style traffic in production --
  /// see address_form_screen.dart's own real debounce (roughly 600ms
  /// between keystrokes) for how this stays within that real limit
  /// for one person typing, but a real app with meaningful real
  /// traffic should move to a real paid provider (Google Places,
  /// Mapbox) or self-host Nominatim rather than rely on the free
  /// public instance long-term.
  ///
  /// Requests structured `addressdetails=1` specifically so a
  /// selected real suggestion can auto-fill this form's own separate
  /// street/city/country/postal fields, not just show one flat
  /// display string with nothing to parse it back out of.
  Future<List<Map<String, dynamic>>> searchAddresses(String query) async {
    if (query.trim().length < 3) return [];
    final uri = Uri.parse('https://nominatim.openstreetmap.org/search').replace(queryParameters: {
      'q': query.trim(),
      'format': 'jsonv2',
      'addressdetails': '1',
      'limit': '5',
    });
    // Nominatim's own real usage policy requires a real, identifying
    // User-Agent on every real request -- not optional, a request
    // without one can be real refused or real rate-limited harder.
    final response = await _client.get(uri, headers: {'User-Agent': 'LeapAutoPartsApp/1.0 (contact: support@leapautoparts.com)'});
    if (response.statusCode != 200) throw ApiException('Could not search addresses (${response.statusCode})');
    return (jsonDecode(response.body) as List).cast<Map<String, dynamic>>();
  }

  Future<Product> fetchProductById(String productId, {String lang = 'en'}) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/products/$productId?lang=$lang'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load product (${response.statusCode})');
    }
    return Product.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  /// Confirmed with the person: merged what used to be two separate
  /// real sections (this one, plus a separate "same-model" one) into
  /// one. Now genuinely requires BOTH the same real vehicle model AND
  /// the same real category, always in-stock -- a real narrowing, not
  /// a broadening.
  Future<List<Product>> fetchProductAlternatives(String productId, {String lang = 'en'}) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/products/$productId/alternatives?lang=$lang'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load alternatives (${response.statusCode})');
    }
    return (jsonDecode(response.body) as List).map((j) => Product.fromJson(j as Map<String, dynamic>)).toList();
  }

  /// Real multi-supplier price comparison for the identical real OEM
  /// part number (#78) -- calls the new real backend endpoint.
  Future<List<Product>> fetchOemAlternatives(String productId, {String lang = 'en'}) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/products/$productId/oem-alternatives?lang=$lang'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load OEM comparison (${response.statusCode})');
    }
    return (jsonDecode(response.body) as List).map((j) => Product.fromJson(j as Map<String, dynamic>)).toList();
  }

  /// Same real idea as fetchProductAlternatives above, broadened to
  /// the whole real vehicle brand -- the real backend already
  /// excludes anything shown there, so these two real lists never
  /// overlap.
  Future<List<Product>> fetchSameBrandProducts(String productId, {String lang = 'en', int page = 1}) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/products/$productId/same-brand?lang=$lang&page=$page'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load same-brand products (${response.statusCode})');
    }
    return (jsonDecode(response.body) as List).map((j) => Product.fromJson(j as Map<String, dynamic>)).toList();
  }

  // ---------------- Garage — buyer's own saved vehicles (BUY-004/010-012) ----------------
  // REAL BUG FOUND AND FIXED HERE (backend migration 044): this used
  // to also expose fetchMakes()/fetchVehiclesByMake() for the old
  // add_vehicle_screen.dart flow, built on the flat, unpopulated-for-
  // matching `vehicles` reference table -- removed along with that
  // screen. My Garage now reuses vehicle_filter_sheet.dart's real
  // Brand->Model->Generation->Year cascade instead (see
  // garage_screen.dart), against the real, populated structured
  // fitment system.

  Future<List<Vehicle>> fetchMyGarage(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/garage/me'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to load your garage (${response.statusCode})');
    final list = jsonDecode(response.body) as List;
    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();
  }

  /// Real loyalty status (new) -- confirmed with the person through
  /// several rounds of design: the buyer's own real lifetime spend,
  /// current tier, next tier, and the full real tier list, all
  /// admin-editable server-side, nothing hardcoded here.
  Future<Map<String, dynamic>> fetchLoyaltyStatus(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/loyalty/me'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to load your loyalty status (${response.statusCode})');
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  Future<List<Vehicle>> addVehicleToGarage(String token, String generationId, int year, {String? versionId}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/garage/me'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'generationId': generationId, 'year': year, if (versionId != null) 'versionId': versionId}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to save vehicle (${response.statusCode})');
    }
    return fetchMyGarage(token);
  }

  /// patch-garage-optional-year: saves a car as just its brand and model (no year). Answers the whole garage.
  Future<List<Vehicle>> addModelToGarage(String token, String modelId) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/garage/me'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'modelId': modelId}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to save vehicle (${response.statusCode})');
    }
    return fetchMyGarage(token);
  }

  /// patch-garage-optional-year: removing / making the default a car saved without its year (found by its model)
  Future<List<Vehicle>> removeModelFromGarage(String token, String modelId) async {
    final response = await _client.delete(Uri.parse('$baseUrl/garage/me/model/${Uri.encodeComponent(modelId)}'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to remove vehicle (${response.statusCode})');
    final list = jsonDecode(response.body) as List;
    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();
  }

  Future<List<Vehicle>> setDefaultModel(String token, String modelId) async {
    final response = await _client.patch(Uri.parse('$baseUrl/garage/me/model/${Uri.encodeComponent(modelId)}/default'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to set default vehicle (${response.statusCode})');
    final list = jsonDecode(response.body) as List;
    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();
  }

  Future<List<Vehicle>> removeVehicleFromGarage(String token, String generationId, int year, {String? versionId}) async {
    final query = versionId == null ? '' : '?versionId=${Uri.encodeQueryComponent(versionId)}';
    final response = await _client.delete(Uri.parse('$baseUrl/garage/me/$generationId/$year$query'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to remove vehicle (${response.statusCode})');
    final list = jsonDecode(response.body) as List;
    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();
  }

  /// Real "set as default" (new, migration 047) -- already returns the
  /// real, updated full list directly (mirrors add/removeVehicleFromGarage
  /// above), so a caller can use it directly rather than fetching again.
  Future<List<Vehicle>> setDefaultVehicle(String token, String generationId, int year, {String? versionId}) async {
    final query = versionId == null ? '' : '?versionId=${Uri.encodeQueryComponent(versionId)}';
    final response = await _client.patch(Uri.parse('$baseUrl/garage/me/$generationId/$year/default$query'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to set default vehicle (${response.statusCode})');
    final list = jsonDecode(response.body) as List;
    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();
  }

  /// The versions of a vehicle year (an empty list when it has none).
  Future<List<dynamic>> fetchVersionsForGeneration(String generationId) async {
    final response = await _client.get(Uri.parse('$baseUrl/fitment/generations/$generationId/versions'));
    if (response.statusCode != 200) throw ApiException('Failed to load versions (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  /// Gives a car saved before versions existed its version. Answers the whole garage.
  Future<List<Vehicle>> chooseGarageVersion(String token, String generationId, int year, String versionId) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/garage/me/$generationId/$year/version'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'versionId': versionId}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to save the version (${response.statusCode})');
    }
    final list = jsonDecode(response.body) as List;
    return list.map((v) => Vehicle.fromJson(v as Map<String, dynamic>)).toList();
  }

  // ---------------- Password reset ----------------
  // NOTE: no real email is sent yet (no email provider is connected in
  // this backend) — the reset link is logged to the SERVER's console as
  // a stand-in. See services/api/src/modules/auth/routes.js for details.
  // The token/expiry/one-time-use logic itself is fully real.

  Future<void> forgotPassword(String email) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/forgot-password'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Request failed (${response.statusCode})');
    }
  }

  Future<void> resetPassword({required String token, required String newPassword}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/reset-password'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'token': token, 'newPassword': newPassword}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Request failed (${response.statusCode})');
    }
  }

  Future<Map<String, dynamic>> healthCheck() async {
    final response = await _client.get(Uri.parse('$baseUrl/health'));
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  // ---------------- Auth (BUY-001–003) ----------------

  Future<Map<String, dynamic>> signup(String email, String password, {String? name, String? referralCode}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/signup'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'email': email, 'password': password,
        if (name != null) 'name': name,
        if (referralCode != null && referralCode.isNotEmpty) 'referralCode': referralCode,
      }),
    );
    return _decodeAuthResponse(response);
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );
    return _decodeAuthResponse(response);
  }

  /// Real completion of a 2FA login (new) -- calls the new real
  /// POST /auth/login/2fa (see AuthState.verifyTwoFactorLogin, the
  /// real caller).
  Future<Map<String, dynamic>> verifyTwoFactorLogin(String userId, String code, {String? twoFactorToken}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/login/2fa'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'userId': userId, 'code': code, if (twoFactorToken != null) 'twoFactorToken': twoFactorToken}),      // patch-security-fixes
    );
    return _decodeAuthResponse(response);
  }

  /// Real 2FA setup, step 1 of 2 (new) -- returns a real, fresh QR
  /// code (as a data URL) plus the real raw secret as a fallback for
  /// manual entry.
  Future<Map<String, dynamic>> setupTwoFactor(String token) async {
    final response = await _client.post(Uri.parse('$baseUrl/auth/2fa/setup'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to start 2FA setup (${response.statusCode})');
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// Real 2FA setup, step 2 of 2 (new) -- proves the real pending
  /// secret from step 1 was genuinely scanned/entered correctly.
  Future<void> confirmTwoFactor(String token, String code) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/2fa/confirm'),
      headers: _authHeaders(token),
      body: jsonEncode({'code': code}),
    );
    if (response.statusCode != 200) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to confirm 2FA (${response.statusCode})');
    }
  }

  /// Real 2FA disable (new) -- requires the real current password.
  Future<void> disableTwoFactor(String token, String password) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/2fa/disable'),
      headers: _authHeaders(token),
      body: jsonEncode({'password': password}),
    );
    if (response.statusCode != 200) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to disable 2FA (${response.statusCode})');
    }
  }

  /// Real "change email" (new) -- closes a real gap: no self-service
  /// way to change your account email existed at all before this,
  /// only display-only. Returns a real, fresh token+user (email is a
  /// real JWT claim) -- the caller (AuthState.updateSession) stores it
  /// the same way a real login does.
  Future<Map<String, dynamic>> changeEmail(String token, String newEmail, String currentPassword) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/auth/me/email'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'newEmail': newEmail, 'currentPassword': currentPassword}),
    );
    return _decodeAuthResponse(response);
  }

  Future<Map<String, dynamic>> getCurrentUser(String token) async {
    final response = await _client.get(
      Uri.parse('$baseUrl/auth/me'),
      headers: {'Authorization': 'Bearer $token'},
    );
    if (response.statusCode != 200) {
      throw ApiException('Session expired or invalid (${response.statusCode})');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  Map<String, dynamic> _decodeAuthResponse(http.Response response) {
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400) {
      // Surfaces the API's actual error message (e.g. "Invalid email or
      // password", "An account with this email already exists") rather
      // than a generic failure — these are meant to be shown to the user.
      throw ApiException(body['error'] as String? ?? 'Request failed (${response.statusCode})');
    }
    return body;
  }

  // ---------------- Orders (requires auth — see BUY-050) ----------------

  Future<List<dynamic>> fetchMyOrders(String token, {String? status}) async {
    final uri = Uri.parse('$baseUrl/order').replace(queryParameters: status != null ? {'status': status} : null);
    final response = await _client.get(
      uri,
      headers: {'Authorization': 'Bearer $token'},
    );
    if (response.statusCode != 200) {
      throw ApiException('Failed to load orders (${response.statusCode})');
    }
    return jsonDecode(response.body) as List<dynamic>;
  }

  /// Real annual spend summary (#30) -- calls the new real backend
  /// endpoint, aggregating a real buyer's own real order history for
  /// one real year. Defaults to the real current year.
  Future<Map<String, dynamic>> fetchAnnualSpendSummary(String token, {int? year}) async {
    final uri = Uri.parse('$baseUrl/order/me/annual-summary').replace(queryParameters: year != null ? {'year': '$year'} : null);
    final response = await _client.get(uri, headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) {
      throw ApiException('Failed to load annual summary (${response.statusCode})');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// Real buyer-facing display currency rates (new) -- public, no auth
  /// needed, matching the backend route's own public access. Returns
  /// { currencyCode: rate } -- 1 USD = `rate` units of currencyCode.
  Future<Map<String, dynamic>> fetchDisplayRates() async {
    final response = await _client.get(Uri.parse('$baseUrl/pricing/display-rates'));
    if (response.statusCode != 200) {
      throw ApiException('Failed to load display rates (${response.statusCode})');
    }
    return (jsonDecode(response.body) as Map<String, dynamic>)['rates'] as Map<String, dynamic>;
  }

  /// Fetches full detail for one order, including per-supplier sub-orders
  /// (needed to know which subOrderId to attach a return request to).
  /// Uses the real logged-in buyer's token — GET /order/:id is
  /// ownership-checked server-side (see services/api/src/modules/order/routes.js;
  /// this endpoint used to be a real security hole, fixed in a later pass).
  /// [token] is now optional -- the real backend endpoint uses
  /// `optionalAuth` and accepts a real guest via `?guestEmail=`
  /// instead (see that endpoint's own real header comment). Closes a
  /// real gap: this method previously required a token unconditionally,
  /// so a real guest-checkout buyer could never actually call it at
  /// all, even though the backend was already built to allow it.
  Future<Map<String, dynamic>> fetchOrderDetail(String? token, String orderId, {String? guestEmail, String? lang}) async {
    final uri = Uri.parse('$baseUrl/order/$orderId').replace(
      queryParameters: (guestEmail != null || lang == 'ar') ? {if (guestEmail != null) 'guestEmail': guestEmail, if (lang == 'ar') 'lang': 'ar'} : null,
    );
    final response = await _client.get(
      uri,
      headers: token != null ? {'Authorization': 'Bearer $token'} : {},
    );
    if (response.statusCode != 200) {
      throw ApiException('Failed to load order (${response.statusCode})');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// Real live tracking timeline (new) -- merges our own real hub
  /// milestones with real live carrier events from 17TRACK's query
  /// API, for the hub's own final-leg tracking number.
  Future<Map<String, dynamic>> fetchOrderTracking(String token, String orderId, {String? lang}) async {
    // [lang] ('ar' / 'en'): the hub's own steps ("Received at hub"...) are written by the server, in that language.
    final response = await _client.get(
      Uri.parse('$baseUrl/order/$orderId/tracking${lang != null ? '?lang=$lang' : ''}'),
      headers: {'Authorization': 'Bearer $token'},
    );
    if (response.statusCode != 200) {
      throw ApiException('Failed to load tracking (${response.statusCode})');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// Real order cancellation (migration 029) -- only allowed by the
  /// real backend while every real sub-order is still pending or
  /// preparing; throws the real backend's own message otherwise (e.g.
  /// once something has genuinely shipped).
  Future<void> cancelOrder(String token, String orderId) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/order/$orderId/cancel'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({}),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200) {
      throw ApiException(body['error'] as String? ?? 'Failed to cancel order (${response.statusCode})');
    }
  }

  /// The buyer confirms the automatic ENGLISH version of their delivery address as it is (no [edits]), or corrects it ([edits]: recipientName, country,
  /// city, streetAddress and optionally state; all in English letters). The inspection hub reads this English version (migration 094). Returns the
  /// English address as the server now holds it.
  Future<Map<String, dynamic>> confirmOrderAddressEnglish(String token, String orderId, {Map<String, String>? edits}) async {
    final response = await _client.put(
      Uri.parse('$baseUrl/order/$orderId/address-english/confirm'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode(edits ?? <String, String>{}),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200) {
      throw ApiException(body['error'] as String? ?? 'Failed to confirm the address (${response.statusCode})');
    }
    return body;
  }

  /// Confirmed with the person: cancels just one real supplier's
  /// part of a real order (matching the confirmed real partial-
  /// cancellation scenario), leaving the rest of the real order
  /// intact.
  Future<void> cancelSubOrder(String token, String orderId, String subOrderId) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/order/$orderId/sub-orders/$subOrderId/cancel'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({}),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200) {
      throw ApiException(body['error'] as String? ?? 'Failed to cancel this part (${response.statusCode})');
    }
  }

  // ---------------- Cart (BUY-030–032) ----------------
  // All three cart endpoints below return the same full-item shape (see
  // services/api/src/modules/cart/routes.js header comment) — every
  // method here just decodes that shared shape into List<CartItem>.

  /// The shipping answer of the last cart the server sent (free shipping above a limit); CartState reads it right after each cart call.
  CartShipping lastCartShipping = CartShipping.off;
  /// ONE CART PER ACCOUNT: the cart id the server answered with (the account cart's, which may not be the id that was asked), and what it combined (only in the answer that did); CartState reads both right after each cart call.
  String? lastCartId;
  CartMerge? lastCartMerge;

  Cart _decodeCart(http.Response response) {
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Cart request failed (${response.statusCode})', code: body['code'] as String?, details: body);
    }
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    lastCartShipping = CartShipping.fromJson(body['shipping']);
    lastCartId = body['cartId'] as String?;
    lastCartMerge = CartMerge.fromJson(body['merge']);
    return Cart.fromJson(body);
  }

  Future<Cart> fetchCart(String cartId, {String? token, String lang = 'en'}) async {
    final response = await _client.get(Uri.parse('$baseUrl/cart/$cartId?lang=$lang'), headers: _authHeaders(token));
    return _decodeCart(response);
  }

  /// Adds to whatever quantity is already in the cart for this product
  /// (the backend merges quantities on repeat adds — see that module).
  Future<Cart> addCartItem(String cartId, String productId, int quantity, {String? token, String lang = 'en', bool? fastDelivery}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/cart/$cartId/items?lang=$lang'),
      headers: _authHeaders(token),
      body: jsonEncode({'productId': productId, 'quantity': quantity, if (fastDelivery != null) 'fastDelivery': fastDelivery}),      // patch-fast-delivery-screens
    );
    return _decodeCart(response);
  }

  /// patch-fast-delivery-screens: turns faster delivery on or off for a heavy part in the basket.
  Future<Cart> setCartItemFastDelivery(String cartId, String productId, bool on, {String? token, String lang = 'en'}) async {
    final response = await _client.put(
      Uri.parse('$baseUrl/cart/$cartId/items/$productId/fast-delivery?lang=$lang'),
      headers: _authHeaders(token),
      body: jsonEncode({'on': on}),
    );
    return _decodeCart(response);
  }

  /// Sets the EXACT quantity (unlike addCartItem, which adds to the
  /// existing amount) — used by a +/- quantity stepper. quantity <= 0
  /// removes the item entirely.
  /// [quotationId]: the part comes from that quotation of the buyer's (the basket groups it under the quotation).
  Future<Cart> setCartItemQuantity(String cartId, String productId, int quantity, {String? token, String lang = 'en', String? quotationId}) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/cart/$cartId/items/$productId?lang=$lang'),
      headers: _authHeaders(token),
      body: jsonEncode({'quantity': quantity, if (quotationId != null) 'quotationId': quotationId}),
    );
    return _decodeCart(response);
  }

  Future<Cart> removeCartItem(String cartId, String productId, {String? token, String lang = 'en'}) async {
    final response = await _client.delete(Uri.parse('$baseUrl/cart/$cartId/items/$productId?lang=$lang'), headers: _authHeaders(token));
    return _decodeCart(response);
  }

  /// Confirmed with the person: applies (or clears, when [code] is
  /// null) a persisted promo code on this cart -- survives leaving
  /// the checkout screen entirely, even closing and reopening the
  /// app, since it's stored on the real cart record itself.
  Future<Cart> applyPromoCode(String cartId, String? code, {String? token, String lang = 'en'}) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/cart/$cartId/promo-code?lang=$lang'),
      headers: _authHeaders(token),
      body: jsonEncode({'code': code}),
    );
    return _decodeCart(response);
  }

  /// Confirmed with the person: called when the buyer genuinely
  /// enters checkout, not when an item is added to the cart. Starts
  /// a fresh 60-minute price lock, or does nothing (continues the
  /// existing countdown) if one's already active.
  Future<Cart> lockPrices(String cartId, {String? token, String lang = 'en'}) async {
    final response = await _client.post(Uri.parse('$baseUrl/cart/$cartId/lock-prices?lang=$lang'), headers: _authHeaders(token));
    return _decodeCart(response);
  }

  // ---------------- Order placement (BUY-031, guest checkout) ----------------

  /// Places an order for the given cart items. Exactly one of [userId] or
  /// [guestEmail] must be provided, matching the backend's guest-checkout
  /// rule (see services/api/src/modules/order/routes.js).
  Future<Map<String, dynamic>> placeOrder({
    required List<CartItem> items,
    String? userId,
    String? guestEmail,
    String? promoCode,
    Map<String, dynamic>? address,
    String? addressId,
    // Real shipping consolidation preference (#51) -- defaults to
    // false (ship as available), matching the only real behavior
    // that existed before this.
    bool waitForAllShipments = false,
    // Real idempotency key (#60) -- lets a real retry (e.g. from
    // DraftOrderQueue) safely resubmit without creating a real
    // duplicate order if an earlier attempt already succeeded
    // server-side.
    String? idempotencyKey,
    // 'ar' makes the backend name a product in a stock error in Arabic (when it has an
    // Arabic name); anything else keeps the default name.
    String lang = 'en',
    // the currency the buyer sees prices in, saved with the order for the receipt (migration 123)
    String? displayCurrency,
    // the basket the order comes from: the order keeps the prices held at checkout (Pricing > Discount rules > Rules)
    String? cartId,
    String? token,
    // patch-card-payment-screens: the payment method chosen at checkout (a card method makes a card order, paid on Amazon's page)
    String? paymentMethod,
  }) async {
    // patch-security-fixes: an order for an account goes with that account's sign-in (the server requires it). Not given (e.g. a queued
    // order sent later): the saved sign-in is used.
    final signIn = token ?? (userId != null ? await const FlutterSecureStorage().read(key: 'leap_auth_token') : null);
    final response = await _client.post(
      Uri.parse('$baseUrl/order?lang=$lang'),
      headers: {'Content-Type': 'application/json', if (signIn != null) 'Authorization': 'Bearer $signIn'},
      body: jsonEncode({
        'items': items.map((i) => {'productId': i.productId, 'quantity': i.quantity, if (i.quotationId != null) 'quotationId': i.quotationId}).toList(),
        if (userId != null) 'userId': userId,
        if (guestEmail != null) 'guestEmail': guestEmail,
        if (promoCode != null && promoCode.isNotEmpty) 'promoCode': promoCode,
        if (address != null) 'address': address,
        if (addressId != null) 'addressId': addressId,
        'waitForAllShipments': waitForAllShipments,
        if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
        if (displayCurrency != null) 'displayCurrency': displayCurrency,
        if (cartId != null) 'cartId': cartId,
        if (paymentMethod != null) 'paymentMethod': paymentMethod,
      }),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400) {
      throw ApiException(body['error'] as String? ?? 'Failed to place order (${response.statusCode})', code: body['code'] as String?, details: body);
    }
    return body;
  }

  /// Real, post-confirmation address (migration 030) -- lets a real
  /// guest (or a logged-in buyer correcting one) set the real shipping
  /// address on an order that doesn't have one yet, or replace an
  /// existing one. `source` is 'manual' or 'geolocation'.
  Future<void> confirmOrderAddress(String orderId, Map<String, dynamic> address, {String? guestEmail, String? token, String source = 'manual'}) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/order/$orderId/address'),
      headers: {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      },
      body: jsonEncode({
        'address': address,
        'source': source,
        if (guestEmail != null) 'guestEmail': guestEmail,
      }),
    );
    if (response.statusCode != 200) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to save address (${response.statusCode})');
    }
  }

  /// Reverse geocoding via OpenStreetMap's free Nominatim service (no API key; a real, identifying User-Agent, one human-triggered lookup at a time).
  /// Each piece in its own field, the same rules as the website (lib/nominatim.ts): the street is house number and road, then the district
  /// (neighbourhood, suburb, quarter...); with no road and no district it is what is left of the full name once the city, region, postcode and
  /// country are taken out (never the whole line again). Names come in [lang]; the country stays English (from its code) so the rest of the app
  /// still recognises it. Asks at building level (zoom 18). Returns null on any failure: it is only an aid.
  Future<Map<String, dynamic>?> reverseGeocode(double latitude, double longitude, {String lang = 'en'}) async {
    try {
      final uri = Uri.parse('https://nominatim.openstreetmap.org/reverse?format=json&lat=$latitude&lon=$longitude&addressdetails=1&zoom=18&accept-language=$lang');
      final response = await _client.get(uri, headers: {'User-Agent': 'LeapAutoPartsMarketplace/1.0'});
      if (response.statusCode != 200) return null;
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final addr = (body['address'] as Map?)?.cast<String, dynamic>();
      if (addr == null) return null;
      String first(List<String> keys) {
        for (final k in keys) {
          final v = addr[k];
          if (v is String && v.trim().isNotEmpty) return v.trim();
        }
        return '';
      }
      final sep = lang == 'ar' ? '، ' : ', ';
      final city = first(['city', 'town', 'village', 'municipality', 'county']);
      final state = first(['state', 'region', 'province', 'state_district']);
      final postalCode = first(['postcode']);
      final code = first(['country_code']).toUpperCase();
      final country = _kCountryEnglishByCode[code] ?? first(['country']);
      final road = [addr['house_number'], addr['road']].whereType<String>().where((v) => v.trim().isNotEmpty).join(' ');
      final district = first(['neighbourhood', 'suburb', 'quarter', 'city_district', 'residential', 'hamlet']);
      var street = [road, if (district != city) district].where((v) => v.isNotEmpty).join(sep);
      if (street.isEmpty && body['display_name'] is String) {
        final taken = {city, state, postalCode, first(['country']), first(['county']), first(['municipality']), first(['state_district'])}.where((v) => v.isNotEmpty).map((v) => v.toLowerCase()).toSet();
        street = (body['display_name'] as String).split(RegExp(r'[,،]\s*')).map((p) => p.trim()).where((p) => p.isNotEmpty && !taken.contains(p.toLowerCase())).take(2).join(sep);
      }
      return {'streetAddress': street, 'city': city, 'state': state, 'postalCode': postalCode, 'country': country, 'countryCode': code};
    } catch (_) {
      return null;
    }
  }

  /// The English names of the countries the shop serves, by their two-letter code (Nominatim names them in the asked language).
  static const Map<String, String> _kCountryEnglishByCode = {
    'SA': 'Saudi Arabia', 'AE': 'United Arab Emirates', 'OM': 'Oman', 'KW': 'Kuwait', 'BH': 'Bahrain', 'QA': 'Qatar', 'JO': 'Jordan', 'BE': 'Belgium',
    'BG': 'Bulgaria', 'HR': 'Croatia', 'CZ': 'Czech Republic', 'DK': 'Denmark', 'FI': 'Finland', 'DE': 'Germany', 'HU': 'Hungary', 'IE': 'Ireland',
    'IT': 'Italy', 'LV': 'Latvia', 'LT': 'Lithuania', 'NL': 'Netherlands', 'PL': 'Poland', 'PT': 'Portugal', 'RO': 'Romania', 'SK': 'Slovakia',
    'SI': 'Slovenia', 'ES': 'Spain', 'SE': 'Sweden', 'GB': 'United Kingdom', 'US': 'United States', 'MX': 'Mexico', 'PA': 'Panama', 'DO': 'Dominican Republic',
  };

  // ---------------- Support tickets (BUY-060/061) ----------------

  // patch-card-payment-screens: card payment through Amazon Payment Services (the card is typed on Amazon's page, never in the app)
  /// The address of the page that takes the buyer to Amazon for this order (starts the payment again after a decline).
  Future<String> startCardPayment(String orderId, {String? guestEmail}) async {
    final signIn = guestEmail == null ? await const FlutterSecureStorage().read(key: 'leap_auth_token') : null;
    final response = await _client.post(
      Uri.parse('$baseUrl/payment/aps/start'),
      headers: _authHeaders(signIn),
      body: jsonEncode({'orderId': orderId, if (guestEmail != null) 'guestEmail': guestEmail}),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400 || body['url'] is! String) {
      throw ApiException(body['error'] as String? ?? 'Failed to start the payment (${response.statusCode})', code: body['code'] as String?, details: body);
    }
    return body['url'] as String;
  }

  /// patch-card-basket: "Cancel and back to basket": cancels an order still waiting for its card payment (the server asks Amazon first).
  /// Throws an ApiException with code 'payment_paid' when it turned out to be paid, 'payment_check_later' when Amazon could not be asked.
  Future<void> cancelCardPayment(String orderId, {String? guestEmail}) async {
    final signIn = guestEmail == null ? await const FlutterSecureStorage().read(key: 'leap_auth_token') : null;
    final response = await _client.post(
      Uri.parse('$baseUrl/payment/aps/cancel'),
      headers: _authHeaders(signIn),
      body: jsonEncode({'orderId': orderId, if (guestEmail != null) 'guestEmail': guestEmail}),
    );
    if (response.statusCode < 400) return;
    Map<String, dynamic> body = {};
    try { body = jsonDecode(response.body) as Map<String, dynamic>; } catch (_) {}
    throw ApiException(body['error'] as String? ?? 'Failed to cancel (${response.statusCode})', code: body['code'] as String?);
  }

  /// Where an order's card payment stands: { orderId, total, currencyCode, status, payment: { status, dueAt, card, lastError }, serverTime }.
  Future<Map<String, dynamic>> fetchCardPaymentStatus(String orderId, {String? guestEmail}) async {
    final signIn = guestEmail == null ? await const FlutterSecureStorage().read(key: 'leap_auth_token') : null;
    final q = guestEmail != null ? '?guestEmail=${Uri.encodeQueryComponent(guestEmail)}' : '';
    final response = await _client.get(Uri.parse('$baseUrl/payment/aps/status/${Uri.encodeComponent(orderId)}$q'), headers: _authHeaders(signIn));
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400) throw ApiException(body['error'] as String? ?? 'Failed to load the payment (${response.statusCode})', code: body['code'] as String?);
    return body;
  }

  Map<String, String> _authHeaders(String? token) =>
      token != null ? {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'} : {'Content-Type': 'application/json'};

  Map<String, dynamic> _decodeOrThrow(http.Response response) {
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400) {
      // Real, temporary diagnostic aid -- surfaces the real
      // debugMessage (a development-only field the backend adds for
      // a genuinely unexpected error) directly in the app's own
      // error message, so it shows up wherever this exception is
      // displayed rather than requiring the backend's own terminal.
      final debugMessage = body['debugMessage'] as String?;
      final baseMessage = body['error'] as String? ?? 'Request failed (${response.statusCode})';
      throw ApiException(debugMessage != null ? '$baseMessage: $debugMessage' : baseMessage);
    }
    return body;
  }

  /// Creates a ticket. Works for both a logged-in buyer (send [token]) or
  /// a guest (send [guestEmail] instead) — matches guest checkout.
  Future<Map<String, dynamic>> createTicket({String? token, required String subject, required String message, String? guestEmail, String? orderId}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/support/tickets'),
      headers: _authHeaders(token),
      body: jsonEncode({'subject': subject, 'message': message, if (guestEmail != null) 'guestEmail': guestEmail, if (orderId != null) 'orderId': orderId}),
    );
    return _decodeOrThrow(response);
  }

  /// Only works for a logged-in buyer — guest tickets aren't listable
  /// without an account, same limitation as guest order history.
  Future<List<dynamic>> fetchMyTickets(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/support/my-tickets'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load tickets (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  /// Real gap closed here (mirrors the same fix already made for
  /// returns -- see returns_screen.dart's own comment): the backend's
  /// GET /support/my-tickets/:id now supports a real guest lookup via
  /// a matching ?guestEmail=, the same optionalAuth pattern
  /// GET /order/:id and GET /returns/my-cases/:id already use. This
  /// was only ever called with a real logged-in token before.
  Future<Map<String, dynamic>> fetchTicketDetail(String ticketId, {String? token, String? guestEmail}) async {
    final uri = Uri.parse('$baseUrl/support/my-tickets/$ticketId').replace(
      queryParameters: guestEmail != null ? {'guestEmail': guestEmail} : null,
    );
    final response = await _client.get(uri, headers: _authHeaders(token));
    return _decodeOrThrow(response);
  }

  Future<Map<String, dynamic>> sendTicketMessage(String ticketId, String message, {String? token, String? guestEmail}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/support/my-tickets/$ticketId/messages'),
      headers: _authHeaders(token),
      body: jsonEncode({'message': message, if (guestEmail != null) 'guestEmail': guestEmail}),
    );
    return _decodeOrThrow(response);
  }

  /// Real ticket-helpfulness feedback (#100) -- calls the new real
  /// backend endpoint, only accepted once a ticket is genuinely
  /// resolved/closed.
  Future<void> submitTicketFeedback(String ticketId, bool helpful, {String? token, String? guestEmail}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/support/my-tickets/$ticketId/feedback'),
      headers: _authHeaders(token),
      body: jsonEncode({'helpful': helpful, if (guestEmail != null) 'guestEmail': guestEmail}),
    );
    _decodeOrThrow(response);
  }

  // ---------------- Return/dispute cases (BUY-053) ----------------

  Future<Map<String, dynamic>> createReturnCase({String? token, required int subOrderId, required String reason, required String message, String? guestEmail, List<String>? photos}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/returns'),
      headers: _authHeaders(token),
      body: jsonEncode({
        'subOrderId': subOrderId, 'reason': reason, 'message': message,
        if (guestEmail != null) 'guestEmail': guestEmail,
        if (photos != null && photos.isNotEmpty) 'photos': photos,
      }),
    );
    return _decodeOrThrow(response);
  }

  /// Real, optional evidence photo upload for a return request (migration
  /// 043), reusing the same real backend endpoint as review/hub photos --
  /// see uploadReviewPhoto's own comment for why. Requires a real logged-
  /// in buyer token, same as that endpoint's role check -- a guest return
  /// (this app never actually reaches that path today; see
  /// order_detail_screen.dart's header comment) couldn't attach one.
  ///
  /// REAL BUG FOUND AND FIXED HERE (confirmed live in a real browser, not
  /// just reasoned about): MultipartFile.fromPath reads via dart:io,
  /// which does not work on Flutter Web -- an XFile's .path there is a
  /// blob URL, not a real filesystem path. That threw an exception that
  /// wasn't an ApiException, so it was never caught, and the picker
  /// silently did nothing with no visible error at all. Fixed by reading
  /// real bytes via XFile.readAsBytes() (works identically on web and
  /// native) and using MultipartFile.fromBytes instead.
  Future<String> uploadReturnPhoto(String token, XFile file) async {
    final request = http.MultipartRequest('POST', Uri.parse('$baseUrl/uploads/product-image'));
    request.headers['Authorization'] = 'Bearer $token';
    final bytes = await file.readAsBytes();
    request.files.add(http.MultipartFile.fromBytes('image', bytes, filename: file.name, contentType: _mediaTypeFor(file)));
    final streamedResponse = await request.send();
    final response = await http.Response.fromStream(streamedResponse);
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 201) {
      throw ApiException(body['error'] as String? ?? 'Failed to upload photo (${response.statusCode})');
    }
    return body['url'] as String;
  }

  Future<List<dynamic>> fetchMyReturnCases(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/returns/my-cases'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load return cases (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  /// Real gap closed here (mirrors the same fix already made for
  /// support tickets): the backend's GET /returns/my-cases/:id already
  /// supported a real guest lookup via a matching ?guestEmail= this
  /// whole time (built earlier this session for web-storefront's own
  /// /returns page) -- this was just never wired up on mobile. This was
  /// only ever called with a real logged-in token before.
  /// patch-return-limits: the buyer (or the guest, by e-mail) cancels their return while Leap has not decided.
  Future<Map<String, dynamic>> cancelReturnCase(String caseId, {String? token, String? guestEmail}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/returns/my-cases/${Uri.encodeComponent(caseId)}/cancel'),
      headers: _authHeaders(token),
      body: jsonEncode({if (guestEmail != null) 'guestEmail': guestEmail}),
    );
    return _decodeOrThrow(response);
  }

  Future<Map<String, dynamic>> fetchReturnCaseDetail(String caseId, {String? token, String? guestEmail}) async {
    final uri = Uri.parse('$baseUrl/returns/my-cases/$caseId').replace(
      queryParameters: guestEmail != null ? {'guestEmail': guestEmail} : null,
    );
    final response = await _client.get(uri, headers: _authHeaders(token));
    return _decodeOrThrow(response);
  }

  Future<Map<String, dynamic>> sendReturnCaseMessage(String caseId, String message, {String? token, String? guestEmail}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/returns/my-cases/$caseId/messages'),
      headers: _authHeaders(token),
      body: jsonEncode({'message': message, if (guestEmail != null) 'guestEmail': guestEmail}),
    );
    return _decodeOrThrow(response);
  }

  /// Real buyer address book — up to 3 real saved addresses (see
  /// services/api/src/modules/addresses/routes.js). "Addresses" was a
  /// genuinely dead nav row before this.
  Future<List<dynamic>> fetchMyAddresses(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/addresses/me'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load addresses (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  Future<Map<String, dynamic>> createAddress(String token, Map<String, dynamic> address) async {
    final response = await _client.post(Uri.parse('$baseUrl/addresses/me'), headers: _authHeaders(token), body: jsonEncode(address));
    return _decodeOrThrow(response);
  }

  Future<Map<String, dynamic>> updateAddress(String token, String id, Map<String, dynamic> updates) async {
    final response = await _client.patch(Uri.parse('$baseUrl/addresses/me/$id'), headers: _authHeaders(token), body: jsonEncode(updates));
    return _decodeOrThrow(response);
  }

  /// patch-old-customers: "Yes, it's right" on an address brought from the old LEAP website (it becomes a normal address named Home).
  Future<Map<String, dynamic>> confirmOldAddress(String token, String id) async {
    final response = await _client.post(Uri.parse('$baseUrl/addresses/me/$id/confirm'), headers: _authHeaders(token));
    return _decodeOrThrow(response);
  }

  Future<void> deleteAddress(String token, String id) async {
    final response = await _client.delete(Uri.parse('$baseUrl/addresses/me/$id'), headers: _authHeaders(token));
    if (response.statusCode != 204) throw ApiException('Failed to delete address (${response.statusCode})');
  }

  /// Real wishlist — a buyer saves real products for later (see
  /// services/api/src/modules/wishlist/routes.js). Add/remove are both
  /// real, idempotent backend operations — safe to call again on a
  /// double-tap or slow-network retry without it being a real error.
  Future<List<Product>> fetchWishlist(String token, {String lang = 'en'}) async {
    final uri = Uri.parse('$baseUrl/wishlist/me').replace(queryParameters: {'lang': lang});
    final response = await _client.get(uri, headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load wishlist (${response.statusCode})');
    final body = jsonDecode(response.body) as List;
    return body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<bool> isWishlisted(String token, String productId) async {
    final response = await _client.get(Uri.parse('$baseUrl/wishlist/me/$productId'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to check wishlist (${response.statusCode})');
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['wishlisted'] as bool;
  }

  Future<void> addToWishlist(String token, String productId) async {
    final response = await _client.post(Uri.parse('$baseUrl/wishlist/me/$productId'), headers: _authHeaders(token));
    if (response.statusCode != 201) throw ApiException('Failed to add to wishlist (${response.statusCode})');
  }

  Future<void> removeFromWishlist(String token, String productId) async {
    final response = await _client.delete(Uri.parse('$baseUrl/wishlist/me/$productId'), headers: _authHeaders(token));
    if (response.statusCode != 204) throw ApiException('Failed to remove from wishlist (${response.statusCode})');
  }

  /// Real saved searches (new) — see
  /// services/api/src/modules/savedSearches/routes.js. A real,
  /// periodic backend sweep notifies the buyer when a genuinely new
  /// product matches later; this app's own job is just real CRUD.
  Future<List<SavedSearch>> fetchSavedSearches(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/saved-searches/me'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load saved searches (${response.statusCode})');
    final body = jsonDecode(response.body) as List;
    return body.map((e) => SavedSearch.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<SavedSearch> createSavedSearch(String token, {String? searchTerm, String? category, required String label}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/saved-searches/me'),
      headers: {..._authHeaders(token), 'Content-Type': 'application/json'},
      body: jsonEncode({'searchTerm': searchTerm, 'category': category, 'label': label}),
    );
    if (response.statusCode != 201) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to save search (${response.statusCode})');
    }
    return SavedSearch.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<void> deleteSavedSearch(String token, int id) async {
    final response = await _client.delete(Uri.parse('$baseUrl/saved-searches/me/$id'), headers: _authHeaders(token));
    if (response.statusCode != 204) throw ApiException('Failed to delete saved search (${response.statusCode})');
  }

  /// Real product reviews (new) — see
  /// services/api/src/modules/reviews/routes.js. Public: only ever
  /// returns real 'approved' reviews and a real average computed
  /// strictly from those — a pending or rejected review never shows or
  /// counts here, even briefly.
  Future<ReviewsSummary> fetchProductReviews(String productId) async {
    final response = await _client.get(Uri.parse('$baseUrl/catalog/products/$productId/reviews'));
    if (response.statusCode != 200) throw ApiException('Failed to load reviews (${response.statusCode})');
    return ReviewsSummary.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  /// Real submit-or-edit — a buyer's second submission for the same
  /// real product is a real edit of their existing review (sent back
  /// to 'pending' for re-review), never a second row. Throws
  /// ApiException with the real backend message on failure — including
  /// the real "only buyers who have received this product" message when
  /// verified purchase is required and this buyer hasn't received it.
  /// Real photo upload for a review (migration 031), reusing the same
  /// real backend endpoint already built for supplier product photos
  /// and hub evidence photos -- the actual work there (validate real
  /// dimensions/type, save, return a real URL) is identical regardless
  /// of what the photo is evidence of.
  ///
  /// REAL BUG FOUND AND FIXED HERE (found while fixing the identical
  /// copy-pasted bug in uploadReturnPhoto, confirmed live in a real
  /// browser): MultipartFile.fromPath reads via dart:io, which does not
  /// work on Flutter Web -- an XFile's .path there is a blob URL, not a
  /// real filesystem path. The photo picker silently did nothing on web
  /// with no visible error, since the resulting exception wasn't an
  /// ApiException and was never caught anywhere. Fixed by reading real
  /// bytes via XFile.readAsBytes() (works identically on web and
  /// native) and using MultipartFile.fromBytes instead.
  Future<String> uploadReviewPhoto(String token, XFile file) async {
    final request = http.MultipartRequest('POST', Uri.parse('$baseUrl/uploads/product-image'));
    request.headers['Authorization'] = 'Bearer $token';
    final bytes = await file.readAsBytes();
    request.files.add(http.MultipartFile.fromBytes('image', bytes, filename: file.name, contentType: _mediaTypeFor(file)));
    final streamedResponse = await request.send();
    final response = await http.Response.fromStream(streamedResponse);
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 201) {
      throw ApiException(body['error'] as String? ?? 'Failed to upload photo (${response.statusCode})');
    }
    return body['url'] as String;
  }

  /// Real profile photo upload -- reuses the exact same real generic
  /// upload endpoint already used for review/product photos (its own
  /// header comment already states it's meant to be reused this way).
  Future<String> uploadAvatarPhoto(String token, XFile file) async {
    final request = http.MultipartRequest('POST', Uri.parse('$baseUrl/uploads/product-image'));
    request.headers['Authorization'] = 'Bearer $token';
    final bytes = await file.readAsBytes();
    request.files.add(http.MultipartFile.fromBytes('image', bytes, filename: file.name, contentType: _mediaTypeFor(file)));
    final streamedResponse = await request.send();
    final response = await http.Response.fromStream(streamedResponse);
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 201) {
      throw ApiException(body['error'] as String? ?? 'Failed to upload photo (${response.statusCode})');
    }
    return body['url'] as String;
  }

  /// Real profile photo save/remove -- calls the new real
  /// PATCH /auth/me/avatar. Pass null to remove the real photo.
  // patch-edit-name: change the name on the account. The server's reason comes back with its code (name_too_short, name_too_long, name_invalid).
  Future<void> updateName(String token, String name) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/auth/me/name'),
      headers: _authHeaders(token),
      body: jsonEncode({'name': name}),
    );
    if (response.statusCode != 200) {
      Map<String, dynamic>? body;
      try { body = jsonDecode(response.body) as Map<String, dynamic>; } catch (_) {}
      throw ApiException(body?['error'] as String? ?? 'Failed to update your name (${response.statusCode})', code: body?['code'] as String?);
    }
  }

  Future<void> updateAvatar(String token, String? avatarUrl) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/auth/me/avatar'),
      headers: _authHeaders(token),
      body: jsonEncode({'avatarUrl': avatarUrl}),
    );
    if (response.statusCode != 200) {
      throw ApiException('Failed to update profile photo (${response.statusCode})');
    }
  }

  /// Real bug report submission (#139) -- calls the new real backend
  /// endpoint. No required auth -- a real guest can submit too
  /// (optionalAuth on the backend), but an available real token is
  /// still sent so the report can be tied to a real account.
  Future<void> submitBugReport({required String description, String? screenshotUrl, String? deviceInfo, String? token}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/bug-reports'),
      headers: token != null ? _authHeaders(token) : {'Content-Type': 'application/json'},
      body: jsonEncode({
        'description': description,
        if (screenshotUrl != null) 'screenshotUrl': screenshotUrl,
        if (deviceInfo != null) 'deviceInfo': deviceInfo,
      }),
    );
    if (response.statusCode != 201) {
      throw ApiException('Failed to submit report (${response.statusCode})');
    }
  }

  /// Real account deletion (#147) -- calls the new real backend
  /// endpoint, which anonymizes rather than hard-deletes.
  // patch-account-delete-steps: what has to be finished before deleting (orders on their way, open returns, refunds not paid),
  // and whether the authenticator code is needed.
  Future<Map<String, dynamic>> fetchDeleteCheck(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/auth/me/delete-check'), headers: _authHeaders(token));
    final body = jsonDecode(response.body);
    if (response.statusCode != 200) {
      throw ApiException((body is Map ? body['error'] as String? : null) ?? 'Failed to check your account (${response.statusCode})');
    }
    return Map<String, dynamic>.from(body as Map);
  }

  Future<void> deleteAccount(String token, String password, {String? code, String? reason, String? note}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/auth/me/delete'),
      headers: _authHeaders(token),
      body: jsonEncode({
        'password': password,
        if (code != null && code.isNotEmpty) 'code': code,
        if (reason != null) 'reason': reason,
        if (note != null && note.isNotEmpty) 'note': note,
      }),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200) {
      throw ApiException(body['error'] as String? ?? 'Failed to delete account (${response.statusCode})', code: body['code'] as String?, details: body);
    }
  }

  /// Real per-referral detail history (#149) -- calls the new real
  /// backend endpoint.
  Future<List<Map<String, dynamic>>> fetchReferralHistory(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/referrals/me/history'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load referral history (${response.statusCode})');
    return (jsonDecode(response.body) as List).cast<Map<String, dynamic>>();
  }

  Future<MyReview> submitReview(String token, {required String productId, required int rating, String? comment, List<String>? photos}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/reviews'),
      headers: _authHeaders(token),
      body: jsonEncode({
        'productId': productId, 'rating': rating,
        if (comment != null && comment.isNotEmpty) 'comment': comment,
        if (photos != null) 'photos': photos,
      }),
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 201) throw ApiException(body['error'] as String? ?? 'Failed to submit review (${response.statusCode})', code: body['code'] as String?);
    return MyReview.fromJson(body);
  }

  /// This buyer's own real reviews, any real status — used to show a
  /// real "your review is pending" state on the product page, and to
  /// pre-fill the write-a-review form if they already reviewed this
  /// product.
  Future<List<MyReview>> fetchMyReviews(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/reviews/me'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load your reviews (${response.statusCode})');
    final body = jsonDecode(response.body) as List;
    return body.map((e) => MyReview.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> deleteReview(String token, int reviewId) async {
    final response = await _client.delete(Uri.parse('$baseUrl/reviews/$reviewId'), headers: _authHeaders(token));
    if (response.statusCode != 204) throw ApiException('Failed to delete review (${response.statusCode})');
  }

  /// Real report/flag a review (migration 033) -- requires a real
  /// short reason; re-flagging the same real review is a genuine
  /// no-op server-side, never an error.
  Future<void> flagReview(String token, int reviewId, String reason) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/reviews/$reviewId/flag'),
      headers: _authHeaders(token),
      body: jsonEncode({'reason': reason}),
    );
    if (response.statusCode != 201) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to report review (${response.statusCode})');
    }
  }

  /// Real recently viewed products (migration 032), synced to the
  /// buyer's real account. Best-effort, real-fire-and-forget from the
  /// caller's point of view -- a genuine failure here should never
  /// block viewing the actual product.
  Future<void> recordProductView(String token, String productId) async {
    await _client.post(Uri.parse('$baseUrl/recently-viewed/$productId'), headers: _authHeaders(token));
  }

  Future<List<Product>> fetchRecentlyViewed(String token, {String lang = 'en'}) async {
    final uri = Uri.parse('$baseUrl/recently-viewed/me').replace(queryParameters: {'lang': lang});
    final response = await _client.get(uri, headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load recently viewed products (${response.statusCode})');
    final body = jsonDecode(response.body) as List;
    return body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();
  }

  /// Real notifications — triggered by real order changes and message/
  /// ticket replies (see services/api/src/modules/notifications/).
  ///
  /// [lang] is the app's current language ('en' or 'ar'): the server returns each notification's text in that language (falling back to
  /// English for one that has no Arabic text), and remembers it so a push notification, which is sent when an event happens, uses it too.
  Future<List<dynamic>> fetchNotifications(String token, {String? lang}) async {
    final query = lang == null ? '' : '?lang=$lang';
    final response = await _client.get(Uri.parse('$baseUrl/notifications/me$query'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load notifications (${response.statusCode})');
    return jsonDecode(response.body) as List<dynamic>;
  }

  /// [lang] keeps the server's remembered language current (this is called often), see [fetchNotifications].
  Future<int> fetchUnreadNotificationCount(String token, {String? lang}) async {
    final query = lang == null ? '' : '?lang=$lang';
    final response = await _client.get(Uri.parse('$baseUrl/notifications/me/unread-count$query'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load unread count (${response.statusCode})');
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['count'] as int;
  }

  // patch-notify-sound: the person's "Sound" choice (saved on the account: every device and the portals)
  Future<bool> fetchNotificationSound(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/notifications/me/sound'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to load the sound setting (${response.statusCode})');
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['sound'] != false;
  }

  Future<bool> saveNotificationSound(String token, bool sound) async {
    final response = await _client.put(Uri.parse('$baseUrl/notifications/me/sound'), headers: _authHeaders(token), body: jsonEncode({'sound': sound}));
    if (response.statusCode != 200) throw ApiException('Failed to save the sound setting (${response.statusCode})');
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['sound'] != false;
  }

  Future<void> markNotificationRead(String token, int id) async {
    final response = await _client.patch(Uri.parse('$baseUrl/notifications/me/$id/read'), headers: _authHeaders(token));
    if (response.statusCode != 200) throw ApiException('Failed to mark notification read (${response.statusCode})');
  }

  Future<void> markAllNotificationsRead(String token) async {
    final response = await _client.patch(Uri.parse('$baseUrl/notifications/me/read-all'), headers: _authHeaders(token));
    if (response.statusCode != 204) throw ApiException('Failed to mark all notifications read (${response.statusCode})');
  }

  /// Real device-token registration for push notifications (see
  /// services/api/src/modules/push/routes.js's own real endpoint).
  /// Called from PushState once a real FCM token exists.
  Future<void> registerDeviceToken(String authToken, String deviceToken, String platform) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/notifications/register-device'),
      headers: _authHeaders(authToken),
      body: jsonEncode({'token': deviceToken, 'platform': platform}),
    );
    if (response.statusCode != 204) throw ApiException('Failed to register device token (${response.statusCode})');
  }

  /// Real device-token removal on logout -- a device that's no longer
  /// signed in as this real user shouldn't keep receiving this real
  /// user's own push notifications (see PushState.unregister, the
  /// real caller).
  Future<void> unregisterDeviceToken(String authToken, String deviceToken) async {
    final response = await _client.delete(
      Uri.parse('$baseUrl/notifications/register-device'),
      headers: _authHeaders(authToken),
      body: jsonEncode({'token': deviceToken}),
    );
    if (response.statusCode != 204) throw ApiException('Failed to unregister device token (${response.statusCode})');
  }

  /// Real referral rewards + general promo codes (see
  /// services/api/src/modules/promotions/ and referrals/). Confirmed
  /// scope: a general promotions engine, not just referral rewards --
  /// referral codes are one real source of promo codes within it.
  Future<Map<String, dynamic>> fetchMyReferralInfo(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/referrals/me'), headers: _authHeaders(token));
    return _decodeOrThrow(response);
  }

  // ============================================================
  // Real "request a part we don't carry" (RFQ), confirmed with the
  // person through several rounds of design discussion before
  // building.
  // ============================================================

  Future<QuoteRequest> createQuoteRequest(String token, {required String generationId, required int year}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/quote-requests'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'generationId': generationId, 'year': year}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to create the request (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<List<QuoteRequest>> fetchMyQuoteRequests(String token) async {
    final response = await _client.get(Uri.parse('$baseUrl/quote-requests/mine'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to load your requests (${response.statusCode})');
    final list = jsonDecode(response.body) as List;
    return list.map((r) => QuoteRequest.fromJson(r as Map<String, dynamic>)).toList();
  }

  Future<QuoteRequest> fetchQuoteRequest(String token, String requestId) async {
    final response = await _client.get(Uri.parse('$baseUrl/quote-requests/$requestId'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode != 200) throw ApiException('Failed to load this request (${response.statusCode})');
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<QuoteRequest> addQuoteRequestItem(
    String token,
    String requestId, {
    required String name,
    String? description,
    String? referencePhotoUrl,
    int quantity = 1,
  }) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/quote-requests/$requestId/items'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'name': name, 'description': description, 'referencePhotoUrl': referencePhotoUrl, 'quantity': quantity}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to add this item (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<QuoteRequest> updateQuoteRequestItem(
    String token,
    String requestId,
    String itemId, {
    String? name,
    String? description,
    String? referencePhotoUrl,
    int? quantity,
  }) async {
    final response = await _client.patch(
      Uri.parse('$baseUrl/quote-requests/$requestId/items/$itemId'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({
        if (name != null) 'name': name,
        if (description != null) 'description': description,
        if (referencePhotoUrl != null) 'referencePhotoUrl': referencePhotoUrl,
        if (quantity != null) 'quantity': quantity,
      }),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to update this item (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<QuoteRequest> deleteQuoteRequestItem(String token, String requestId, String itemId) async {
    final response = await _client.delete(Uri.parse('$baseUrl/quote-requests/$requestId/items/$itemId'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to remove this item (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<QuoteRequest> submitQuoteRequest(String token, String requestId) async {
    final response = await _client.post(Uri.parse('$baseUrl/quote-requests/$requestId/submit'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to submit this request (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<QuoteRequest> cancelQuoteRequest(String token, String requestId) async {
    final response = await _client.post(Uri.parse('$baseUrl/quote-requests/$requestId/cancel'), headers: {'Authorization': 'Bearer $token'});
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to cancel this request (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<QuoteRequest> placeQuoteRequestOrder(String token, String requestId, {required String cartId}) async {
    final response = await _client.post(
      Uri.parse('$baseUrl/quote-requests/$requestId/place-order'),
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
      body: jsonEncode({'cartId': cartId}),
    );
    if (response.statusCode >= 400) {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      throw ApiException(body['error'] as String? ?? 'Failed to place this order (${response.statusCode})');
    }
    return QuoteRequest.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }
}

class ApiException implements Exception {
  final String message;
  // Real, typed flag (#60) -- set at the actual real throw site
  // (_NetworkAwareClient) where the real cause is genuinely known,
  // rather than fragile string-matching against exact wording later
  // to distinguish a real network failure from a real business-logic
  // error (e.g. "items is required").
  final bool isNetworkError;
  // Stable, machine-readable backend error code (e.g. 'review_requires_purchase')
  // -- lets the UI show its own translated text instead of the backend's
  // English message, without string-matching that message. Null when the
  // backend didn't send one.
  final String? code;
  // The full error body the backend sent (e.g. { available: 3, productName: "..." } alongside
  // code 'insufficient_stock'), so a translated sentence can fill in its blanks. Null when
  // the error didn't come from a backend response.
  final Map<String, dynamic>? details;
  // The message is put in the buyer's language HERE, once, so every screen that shows an error gets it (in English it is returned untouched).
  ApiException(String message, {this.isNetworkError = false, this.code, this.details})
      : message = LanguageState.arabicNow ? localizeServerMessage(message) : message;
  @override
  String toString() => 'ApiException: $message';
}
