import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/theme.dart';
import '../core/app_strings.dart';
import '../core/language_state.dart';
import '../models/product.dart';
import '../services/api_client.dart';
import 'premium.dart';
import 'product_card.dart';

// patch-top-selling-layout: no line under the titles, less space, "Top 10 brands" and "Top 10 models", the models slide (3 in sight).
// patch-top-selling-app: best sellers, top brands and top models of the buyer's country (design confirmed with the person via mockup), the same
// lists as the website (services/api/src/modules/topSelling). Each piece hides itself when its list is switched off, empty, or not answered.

const _rankColors = [Color(0xFFF9B317), Color(0xFFC9D1DA), Color(0xFFC98B58)];
const _rankInk = [Color(0xFF4A3500), Color(0xFF1D2B36), Color(0xFF2E1A0B)];

String _fill(String s, Map<String, String> v) => v.entries.fold(s, (out, e) => out.replaceAll('{${e.key}}', e.value));

/// The buyer's country in their language, or null for the list of all countries.
String? topScopeName(Map<String, dynamic> head, bool isAr) {
  final scope = head['scope'] as String?;
  if (scope == null || scope == 'ALL') return null;
  return countryNameOf(scope, isAr) ?? head['scopeName'] as String?;
}

/// "Best sellers in Saudi Arabia", "Popular now", ...
String topTitle(BuildContext context, Map<String, dynamic> head) {
  final isAr = context.read<LanguageState>().isArabic;
  final c = topScopeName(head, isAr);
  final best = head['mode'] == 'best';
  if (c == null) return tr(context, best ? 'ts_best' : 'ts_popular');
  return _fill(tr(context, best ? 'ts_best_in' : 'ts_popular_in'), {'country': c});
}

/// A few country names in Arabic and English (the rest: the server's English name).
String? countryNameOf(String iso, bool isAr) {
  const names = {
    'SA': ['Saudi Arabia', 'السعودية'], 'AE': ['the UAE', 'الإمارات'], 'JO': ['Jordan', 'الأردن'], 'KW': ['Kuwait', 'الكويت'], 'QA': ['Qatar', 'قطر'],
    'BH': ['Bahrain', 'البحرين'], 'OM': ['Oman', 'عُمان'], 'IQ': ['Iraq', 'العراق'], 'EG': ['Egypt', 'مصر'], 'US': ['the USA', 'الولايات المتحدة'],
  };
  final n = names[iso];
  return n == null ? null : (isAr ? n[1] : n[0]);
}

List<Product> topParts(Map<String, dynamic>? data, [String key = 'parts']) =>
    ((data?[key] as List?) ?? const []).whereType<Map<String, dynamic>>().map(Product.fromJson).toList();
List<int> topRanks(Map<String, dynamic>? data, [String key = 'parts']) =>
    ((data?[key] as List?) ?? const []).whereType<Map<String, dynamic>>().map((e) => (e['topRank'] as num?)?.toInt() ?? 0).toList();
List<int?> topSoldList(Map<String, dynamic>? data, [String key = 'parts']) =>
    ((data?[key] as List?) ?? const []).whereType<Map<String, dynamic>>().map((e) => (e['topSold'] as num?)?.toInt()).toList();

Widget _rankChip(int rank, {double size = 15}) {
  final i = rank - 1;
  final top = i >= 0 && i < 3;
  return Container(
    key: const Key('top-rank'),
    constraints: const BoxConstraints(minWidth: 30),
    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
    decoration: BoxDecoration(color: top ? _rankColors[i] : Colors.white, borderRadius: BorderRadius.circular(9), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 4, offset: Offset(0, 1))]),
    child: Text('$rank', textAlign: TextAlign.center, style: TextStyle(fontSize: size, fontWeight: FontWeight.w800, height: 1, color: top ? _rankInk[i] : const Color(0xFF0B3146))),
  );
}

Widget _heading(BuildContext context, String title, String? subtitle) {
  final palette = LeapPalette.of(context);
  return Padding(
    padding: const EdgeInsets.only(bottom: 2),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, height: 1.2)),
      if (subtitle != null) Text(subtitle, style: TextStyle(fontSize: 12, color: palette.muted, fontWeight: FontWeight.w600)),
    ]),
  );
}

/// A row of parts that slides sideways (the same cards as Recently viewed), with their place and, above the admin's minimum, how many sold.
class TopPartsStrip extends StatelessWidget {
  final String title;
  final String? subtitle;
  final List<Product> parts;
  final List<int> ranks;
  final List<int?> sold;
  final bool ranked;
  const TopPartsStrip({super.key, required this.title, this.subtitle, required this.parts, this.ranks = const [], this.sold = const [], this.ranked = true});

  @override
  Widget build(BuildContext context) {
    if (parts.isEmpty) return const SizedBox.shrink();
    final soldWord = tr(context, 'ts_sold');
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _heading(context, title, subtitle),
        SizedBox(
          height: productCardHeightFor(140) + 10,
          child: ListView.separated(
            clipBehavior: Clip.none,
            padding: const EdgeInsets.only(top: 4, bottom: 6),
            scrollDirection: Axis.horizontal,
            itemCount: parts.length,
            separatorBuilder: (context, i) => const SizedBox(width: 10),
            itemBuilder: (context, i) {
              final p = parts[i];
              final rank = ranked && i < ranks.length ? ranks[i] : 0;
              final n = ranked && i < sold.length ? sold[i] : null;
              return PressDown(
                child: SizedBox(
                  width: 140,
                  child: Stack(children: [
                    ProductCard(product: p, onTap: () => context.push('/product/${p.id}')),
                    if (rank > 0)
                      Positioned(      // the top-left corner, in Arabic too: the wishlist heart is top-right and the brand's logo bottom-left
                        left: 14, top: 14,
                        child: IgnorePointer(child: Row(mainAxisSize: MainAxisSize.min, children: [
                          _rankChip(rank),
                          if (n != null) ...[
                            const SizedBox(width: 4),
                            Container(
                              key: const Key('top-sold'),
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(color: const Color(0xFFFDECEA), borderRadius: BorderRadius.circular(99)),
                              child: Text(_fill(soldWord, {'n': '$n'}), style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: Color(0xFFB3261E))),
                            ),
                          ],
                        ])),
                      ),
                  ]),
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}

/// Top brands: a row of logos with their place; a tap searches the brand.
class TopBrandsRow extends StatelessWidget {
  final List<Map<String, dynamic>> brands;
  const TopBrandsRow({super.key, required this.brands});

  @override
  Widget build(BuildContext context) {
    if (brands.isEmpty) return const SizedBox.shrink();
    final palette = LeapPalette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _heading(context, tr(context, 'ts_top10_brands'), null),
        SizedBox(
          height: 100,
          child: ListView.separated(
            clipBehavior: Clip.none,
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.only(top: 6),
            itemCount: brands.length > 10 ? 10 : brands.length,
            separatorBuilder: (context, i) => const SizedBox(width: 8),
            itemBuilder: (context, i) {
              final b = brands[i];
              final name = (b['name'] as String?) ?? '';
              final photo = b['photoUrl'] as String?;
              final up = (b['up'] as num?)?.toInt() ?? 0;
              return PressDown(
                child: InkWell(
                  key: const Key('top-brand'),
                  borderRadius: BorderRadius.circular(14),
                  onTap: () => context.push('/search', extra: {'initialQuery': (b['nameEn'] as String?) ?? name}),
                  child: SizedBox(
                    width: 72,
                    child: Stack(clipBehavior: Clip.none, children: [
                      Column(children: [
                        Container(
                          width: 56, height: 56,
                          decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle, border: Border.all(color: palette.line)),
                          clipBehavior: Clip.antiAlias,
                          alignment: Alignment.center,
                          child: photo != null && photo.isNotEmpty
                              ? Padding(padding: const EdgeInsets.all(6), child: CachedNetworkImage(imageUrl: ApiClient.resolveMediaUrl(photo), fit: BoxFit.contain, errorWidget: (c, u, e) => const SizedBox.shrink()))
                              : Text(name.replaceAll(RegExp(r'[^A-Za-z]'), '').padRight(2).substring(0, 2).trim().toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF0B3146))),
                        ),
                        const SizedBox(height: 4),
                        Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                        if (up > 0) Text('↑ ${_fill(tr(context, 'ts_climbed'), {'n': '$up'})}', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Color(0xFF13714B))),
                      ]),
                      PositionedDirectional(start: 0, top: -4, child: _rankChip((b['rank'] as num?)?.toInt() ?? i + 1, size: 11)),
                    ]),
                  ),
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}

/// Top 10 models: dark cards with the car's photo in one row that slides, three in sight; a tap searches the car.
class TopModelsGrid extends StatelessWidget {
  final List<Map<String, dynamic>> models;
  const TopModelsGrid({super.key, required this.models});

  @override
  Widget build(BuildContext context) {
    if (models.isEmpty) return const SizedBox.shrink();
    final shown = models.take(10).toList();
    const gap = 8.0;
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _heading(context, tr(context, 'ts_top10_models'), null),
        LayoutBuilder(builder: (context, box) {
          final w = (box.maxWidth - 2 * gap) / 3;      // three in sight
          return SizedBox(
            height: 104,
            child: ListView.separated(
              key: const Key('top-models-slider'),
              clipBehavior: Clip.none,
              padding: const EdgeInsets.only(top: 6),
              scrollDirection: Axis.horizontal,
              itemCount: shown.length,
              separatorBuilder: (context, i) => const SizedBox(width: gap),
              itemBuilder: (context, i) {
                final m = shown[i];
                final photo = m['photoUrl'] as String?;
                final name = (m['name'] as String?) ?? '';
                return SizedBox(
                  width: w,
                  child: PressDown(
                    child: InkWell(
                      key: const Key('top-model'),
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => context.push('/search', extra: {'initialQuery': '${m['brandName'] ?? ''} ${m['nameEn'] ?? name}'.trim()}),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: Stack(fit: StackFit.expand, children: [
                          const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF1A4A66), Color(0xFF07202F)]))),
                          if (photo != null && photo.isNotEmpty) Opacity(opacity: 0.8, child: CachedNetworkImage(imageUrl: ApiClient.resolveMediaUrl(photo), fit: BoxFit.cover, errorWidget: (c, u, e) => const SizedBox.shrink())),
                          const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xFF07202F), Color(0x0007202F)]))),
                          PositionedDirectional(start: 6, top: 6, child: _rankChip((m['rank'] as num?)?.toInt() ?? i + 1, size: 12)),
                          PositionedDirectional(
                            start: 8, end: 8, bottom: 7,
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                              Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13)),
                              Text((m['brandName'] as String?) ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFBFD0DC), fontSize: 10.5)),
                            ]),
                          ),
                        ]),
                      ),
                    ),
                  ),
                );
              },
            ),
          );
        }),
      ]),
    );
  }
}

/// On Home: "Top parts for your <car>" (the buyer's main car), then the best sellers, top brands and top models of their country.
class HomeTopSelling extends StatefulWidget {
  final String? myModelId;
  final String? myCarName;
  const HomeTopSelling({super.key, this.myModelId, this.myCarName});
  @override
  State<HomeTopSelling> createState() => _HomeTopSellingState();
}

class _HomeTopSellingState extends State<HomeTopSelling> {
  Map<String, dynamic>? _home;
  Map<String, dynamic>? _car;
  String? _lang;

  void _load(String lang) {
    _lang = lang;
    ApiClient().fetchTopSelling('home', lang: lang).then((d) { if (mounted) setState(() => _home = d); });
    final id = widget.myModelId;
    if (id != null && id.isNotEmpty) {
      ApiClient().fetchTopSelling('car?modelId=${Uri.encodeComponent(id)}', lang: lang).then((d) { if (mounted) setState(() => _car = d); });
    } else {
      _car = null;
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final lang = Provider.of<LanguageState>(context).isArabic ? 'ar' : 'en';      // (watch is for build only)
    if (lang != _lang) _load(lang);
  }

  @override
  void didUpdateWidget(HomeTopSelling old) {
    super.didUpdateWidget(old);
    if (old.myModelId != widget.myModelId && _lang != null) _load(_lang!);
  }

  @override
  Widget build(BuildContext context) {
    final carName = (_car?['carName'] as String?) ?? widget.myCarName;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_car != null && carName != null)
        TopPartsStrip(
          key: const Key('top-for-car'),
          title: _fill(tr(context, 'ts_for_car'), {'car': carName}),
          parts: topParts(_car), ranks: topRanks(_car), sold: topSoldList(_car),
        ),
      if (_home != null) ...[
        TopPartsStrip(
          key: const Key('top-parts'),
          title: topTitle(context, _home!),
          parts: topParts(_home), ranks: topRanks(_home), sold: topSoldList(_home),
        ),
        TopBrandsRow(brands: ((_home!['brands'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList()),
        TopModelsGrid(models: ((_home!['models'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList()),
      ],
    ]);
  }
}

/// On the product page: the "Best seller · #1 in Bumper Bracket in Saudi Arabia" badge, then "<car> owners also bought" at the bottom.
class ProductTopSelling {
  static Future<Map<String, dynamic>?> load(String productId, bool isAr) => ApiClient().fetchTopSelling('product/${Uri.encodeComponent(productId)}', lang: isAr ? 'ar' : 'en');

  static Widget badge(BuildContext context, Map<String, dynamic>? data) {
    final b = data?['badge'] as Map<String, dynamic>?;
    if (b == null) return const SizedBox.shrink();
    final isAr = context.read<LanguageState>().isArabic;
    final c = topScopeName(data!, isAr);
    final text = _fill(tr(context, b['best'] == true ? 'ts_badge_best' : 'ts_badge_popular'), {'n': '${b['rank']}', 'part': '${b['part'] ?? ''}'}) +
        (c != null ? ' ${_fill(tr(context, 'ts_badge_country'), {'country': c})}' : '');
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        child: Container(
          key: const Key('best-seller-badge'),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(color: const Color(0xFFFFF4CC), borderRadius: BorderRadius.circular(99), border: Border.all(color: const Color(0xFFF3D58A))),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.local_fire_department, size: 14, color: Color(0xFF6B4E00)),
            const SizedBox(width: 4),
            Flexible(child: Text(text, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFF6B4E00)))),
          ]),
        ),
      ),
    );
  }

  static Widget alsoBought(BuildContext context, Map<String, dynamic>? data) {
    final parts = topParts(data, 'also');
    if (parts.isEmpty) return const SizedBox.shrink();
    final car = data?['modelName'] as String?;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: TopPartsStrip(key: const Key('also-bought'), title: car != null ? _fill(tr(context, 'ts_also'), {'car': car}) : tr(context, 'ts_also_any'), parts: parts, ranked: false),
    );
  }
}

/// In the Garage: "Top parts for your <car>" for the buyer's main car.
class CarTopSelling extends StatefulWidget {
  final String modelId;
  final String carName;
  const CarTopSelling({super.key, required this.modelId, required this.carName});
  @override
  State<CarTopSelling> createState() => _CarTopSellingState();
}

class _CarTopSellingState extends State<CarTopSelling> {
  Map<String, dynamic>? _data;
  String? _lang;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final lang = Provider.of<LanguageState>(context).isArabic ? 'ar' : 'en';      // (watch is for build only)
    if (lang == _lang) return;
    _lang = lang;
    ApiClient().fetchTopSelling('car?modelId=${Uri.encodeComponent(widget.modelId)}', lang: lang).then((d) { if (mounted) setState(() => _data = d); });
  }

  @override
  Widget build(BuildContext context) {
    if (_data == null) return const SizedBox.shrink();
    final name = (_data!['carName'] as String?) ?? widget.carName;
    return TopPartsStrip(
      key: const Key('garage-top'),
      title: _fill(tr(context, 'ts_for_car'), {'car': name}),
      parts: topParts(_data), ranks: topRanks(_data), sold: topSoldList(_data),
    );
  }
}
