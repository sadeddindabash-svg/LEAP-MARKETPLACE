#!/usr/bin/env node
/* patch-page-cap (API + website + app): protection step 1, one page at a time.
 *   - API: a visitor's product list answer holds at most 48 products (asking for none = the first 48). Leap's own servers (the website server's
 *     sitemap and Google feed) keep the full answer.
 *   - App: the home feed loads 24 at a time and the next 24 by itself near the end of the page; My car's parts and search read their results
 *     page by page (up to 200 and 96, as before); Get a quotation shows 48. Website: Get a quotation asks for 48.
 *   Push and deploy; then build the app (build 48).
 *   node scripts/patch-page-cap.js --write
 */
const DONE = 'Then push and deploy, and build the app.';
const M = "patch-page-cap";
const FILES = [
{
"path": "services/api/src/modules/catalog/routes.js",
"edits": [
{
"old": "    }\n    if (page !== undefined || limit !== undefined) {\n      const limitNum = Math.min(Math.max(Number(limit) || 24, 1), 100);\n      const pageNum = Math.max(Number(page) || 1, 1);",
"new": "    }\n    // patch-page-cap: a visitor gets one page of at most 48 products (asking for none = the first 48), so the whole catalogue never leaves in one\n    // answer. Leap's own servers (the website's server builds the sitemap and the Google feed) keep the old answer: everything, or pages up to 100.\n    const ownServer = require('../../middleware/rateLimit').isOwnAddress(req.ip);\n    if (page !== undefined || limit !== undefined || !ownServer) {\n      const limitNum = Math.min(Math.max(Number(limit) || (ownServer ? 24 : 48), 1), ownServer ? 100 : 48);\n      const pageNum = Math.max(Number(page) || 1, 1);"
}
]
},
{
"path": "apps/web-storefront/lib/quotations.ts",
"edits": [
{
"old": "export async function fetchFittingParts(vehicle: NewQuoteVehicle, opts: { search?: string; category?: string | null; lang: Lang }): Promise<ProductSummary[]> {\n  const q = new URLSearchParams({ generationId: vehicle.generationId, year: String(vehicle.year), limit: \"60\" });\n  if (vehicle.versionId) q.set(\"versionId\", vehicle.versionId);",
"new": "export async function fetchFittingParts(vehicle: NewQuoteVehicle, opts: { search?: string; category?: string | null; lang: Lang }): Promise<ProductSummary[]> {\n  const q = new URLSearchParams({ generationId: vehicle.generationId, year: String(vehicle.year), limit: \"48\" });      // patch-page-cap: 48, the most one answer holds\n  if (vehicle.versionId) q.set(\"versionId\", vehicle.versionId);"
}
]
},
{
"path": "apps/mobile/lib/services/api_client.dart",
"edits": [
{
"old": "  Future<List<Product>> fetchProducts({String? sort, String? generationId, int? year, String? modelId, String lang = 'en', int? limit, int? page}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {",
"new": "  Future<List<Product>> fetchProducts({String? sort, String? generationId, int? year, String? modelId, String lang = 'en', int? limit, int? page}) async {\n    // patch-page-cap: one answer holds at most 48 products; more than that (the garage asks for up to 200) is read page by page\n    if (page == null && limit != null && limit > pageCap) {\n      final out = <Product>[];\n      for (var p = 1; out.length < limit; p++) {\n        final part = await fetchProducts(sort: sort, generationId: generationId, year: year, modelId: modelId, lang: lang, limit: pageCap, page: p);\n        out.addAll(part);\n        if (part.length < pageCap) break;\n      }\n      return out.length > limit ? out.sublist(0, limit) : out;\n    }\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {"
},
{
"old": "  /// doesn't special-case that.\n  Future<List<Product>> searchProducts(String query, {String lang = 'en', String? generationId, int? year, String? brandId, String? modelId, String? sort, num? minPrice, num? maxPrice, int? maxDeliveryDays}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {",
"new": "  /// doesn't special-case that.\n  Future<List<Product>> searchProducts(String query, {String lang = 'en', String? generationId, int? year, String? brandId, String? modelId, String? sort, num? minPrice, num? maxPrice, int? maxDeliveryDays, int searchPage = 1}) async {\n    final uri = Uri.parse('$baseUrl/catalog/products').replace(queryParameters: {"
},
{
"old": "      if (maxDeliveryDays != null) 'maxDeliveryDays': '$maxDeliveryDays',\n      'page': '1',      // patch-system-load-safe: the first 100 results, in the same order (a common word could match thousands)\n      'limit': '100',\n    });\n    final response = await _client.get(uri);\n    if (response.statusCode != 200) {\n      throw ApiException('Search failed (${response.statusCode})');\n    }\n    final body = jsonDecode(response.body) as List;\n    return body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();\n  }\n",
"new": "      if (maxDeliveryDays != null) 'maxDeliveryDays': '$maxDeliveryDays',\n      'page': '$searchPage',      // patch-system-load-safe: the first results, in the same order (a common word could match thousands)\n      'limit': '$pageCap',      // patch-page-cap: two pages of 48 (96 results, as the 100 before)\n    });\n    final response = await _client.get(uri);\n    if (response.statusCode != 200) {\n      throw ApiException('Search failed (${response.statusCode})');\n    }\n    final body = jsonDecode(response.body) as List;\n    final found = body.map((e) => Product.fromJson(e as Map<String, dynamic>)).toList();\n    if (searchPage == 1 && found.length == pageCap) {\n      found.addAll(await searchProducts(query, lang: lang, generationId: generationId, year: year, brandId: brandId, modelId: modelId, sort: sort, minPrice: minPrice, maxPrice: maxPrice, maxDeliveryDays: maxDeliveryDays, searchPage: 2));\n    }\n    return found;\n  }\n\n  /// patch-page-cap: the most products one answer of GET /catalog/products holds (the server's cap for buyers)\n  static const int pageCap = 48;\n"
}
]
},
{
"path": "apps/mobile/lib/services/quotations_api.dart",
"edits": [
{
"old": "      if (category != null) 'category': category,\n      'limit': '60',\n      'lang': lang,",
"new": "      if (category != null) 'category': category,\n      'limit': '48',      // patch-page-cap: 48, the most one answer holds\n      'lang': lang,"
}
]
},
{
"path": "apps/mobile/lib/features/home/home_screen.dart",
"edits": [
{
"old": "  String? _loadedForFeedKey;\n",
"new": "  String? _loadedForFeedKey;\n  // patch-page-cap: the feed loads 24 products at a time (the server sends at most 48 in one answer); the next 24 load by themselves as the buyer\n  // comes near the end of the page\n  static const int _feedPageSize = 24;\n  Future<List<Product>> Function(int page)? _feedLoader;\n  final List<Product> _feedMore = [];\n  int _feedPage = 1;\n  bool _feedReady = false;\n  bool _feedMoreLoading = false;\n  bool _feedDone = false;\n"
},
{
"old": "    _loadedForFeedKey = key;\n    if (_feedFilter == 'newest') {\n      _feedFuture = ApiClient().fetchProducts(sort: 'newest', lang: language);\n    } else if (myCarVehicle != null) {\n      _feedFuture = myCarVehicle.hasYear      // patch-garage-optional-year: a car saved without its year shows its model's parts\n          ? ApiClient().fetchProducts(generationId: myCarVehicle.generationId, year: myCarVehicle.year, lang: language)\n          : ApiClient().fetchProducts(modelId: myCarVehicle.modelId, lang: language);\n    } else {\n      _feedFuture = Future.value(const []); // no saved vehicle -- real empty state shown separately, not an error\n    }",
"new": "    _loadedForFeedKey = key;\n    _feedMore.clear();      // patch-page-cap\n    _feedPage = 1;\n    _feedReady = false;\n    _feedMoreLoading = false;\n    _feedDone = false;\n    _feedLoader = null;\n    if (_feedFilter == 'newest') {\n      _feedLoader = (page) => ApiClient().fetchProducts(sort: 'newest', lang: language, limit: _feedPageSize, page: page);\n    } else if (myCarVehicle != null) {\n      _feedLoader = myCarVehicle.hasYear      // patch-garage-optional-year: a car saved without its year shows its model's parts\n          ? (page) => ApiClient().fetchProducts(generationId: myCarVehicle.generationId, year: myCarVehicle.year, lang: language, limit: _feedPageSize, page: page)\n          : (page) => ApiClient().fetchProducts(modelId: myCarVehicle.modelId, lang: language, limit: _feedPageSize, page: page);\n    }\n    final loader = _feedLoader;\n    if (loader != null) {\n      _feedFuture = loader(1).then((first) {\n        if (key == _loadedForFeedKey) {\n          _feedReady = true;\n          if (first.length < _feedPageSize) _feedDone = true;\n        }\n        return first;\n      });\n    } else {\n      _feedFuture = Future.value(const []); // no saved vehicle -- real empty state shown separately, not an error\n    }\n  }\n\n  /// patch-page-cap: the next 24 of the feed, when the buyer comes near the end of the page\n  Future<void> _loadMoreFeed() async {\n    final loader = _feedLoader;\n    if (loader == null || !_feedReady || _feedMoreLoading || _feedDone) return;\n    final key = _loadedForFeedKey;\n    setState(() => _feedMoreLoading = true);\n    try {\n      final next = await loader(_feedPage + 1);\n      if (!mounted || key != _loadedForFeedKey) return;\n      setState(() {\n        _feedMore.addAll(next);\n        _feedPage += 1;\n        if (next.length < _feedPageSize) _feedDone = true;\n        _feedMoreLoading = false;\n      });\n    } catch (_) {\n      if (mounted && key == _loadedForFeedKey) setState(() => _feedMoreLoading = false);\n    }"
},
{
"old": "      ),\n      child: NotificationListener<UserScrollNotification>(\n        onNotification: _onUserScroll,\n        child: SafeArea(",
"new": "      ),\n      child: NotificationListener<ScrollNotification>(\n        onNotification: (n) {\n          if (n is UserScrollNotification) _onUserScroll(n);\n          // patch-page-cap: near the end of the page (the page itself, not the rows that slide sideways): the next part of the feed\n          if (n.depth == 0 && n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 700) _loadMoreFeed();\n          return false;\n        },\n        child: SafeArea("
},
{
"old": "                    }\n                    final products = feedSnapshot.data ?? [];\n                    if (products.isEmpty) {",
"new": "                    }\n                    final first = feedSnapshot.data ?? [];\n                    final products = [...first, ..._feedMore];      // patch-page-cap: the first page and the ones loaded since\n                    if (products.isEmpty) {"
},
{
"old": "                        final cardHeight = productCardHeightFor(cardWidth);\n                        return GridView.builder(\n                          shrinkWrap: true,",
"new": "                        final cardHeight = productCardHeightFor(cardWidth);\n                        return Column(children: [      // patch-page-cap: the grid, then a small spinner while the next part loads\n                          GridView.builder(\n                          shrinkWrap: true,"
},
{
"old": "                      },\n                    );\n                  },",
"new": "                      },\n                    ),\n                          if (_feedMoreLoading)\n                            const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))),\n                        ]);\n                  },"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
