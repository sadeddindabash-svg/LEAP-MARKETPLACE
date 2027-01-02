// patch-top-selling-app (patch-top-selling-app-fix, patch-top-selling-layout): best sellers, top brands and top models in the app
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

String _read(String path) => File(path).readAsStringSync();

void main() {
  final widget = _read('lib/widgets/top_selling.dart');
  final api = _read('lib/services/api_client.dart');
  final home = _read('lib/features/home/home_screen.dart');
  final product = _read('lib/features/catalog/product_screen.dart');
  final garage = _read('lib/features/garage/garage_screen.dart');
  final strings = _read('lib/core/app_strings.dart');

  group('top selling in the app', () {
    test('CRITICAL: the lists come from /top-selling and hide themselves when off, empty or not answered', () {
      expect(api.contains("Uri.parse('\$baseUrl/top-selling/\$path')"), isTrue);
      expect(api.contains("return body is Map<String, dynamic> && body['on'] == true ? body : null;"), isTrue);
      expect(api.contains('} catch (_) {\n      return null;'), isTrue);
      expect(widget.contains('if (parts.isEmpty) return const SizedBox.shrink();'), isTrue);
      expect(widget.contains('if (brands.isEmpty) return const SizedBox.shrink();'), isTrue);
      expect(widget.contains('if (models.isEmpty) return const SizedBox.shrink();'), isTrue);
    });

    test('Home: the main car first, then best sellers, top brands, top models; before the Newest / My car filter', () {
      final block = home.indexOf('HomeTopSelling(myModelId: main?.modelId');
      expect(block, greaterThan(0));
      expect(home.indexOf('// 4. Filter: Newest / My car'), greaterThan(block));
      expect(home.contains('cars.firstWhere((v) => v.isDefault, orElse: () => cars.first)'), isTrue);
      final car = widget.indexOf("key: const Key('top-for-car')");
      final parts = widget.indexOf("key: const Key('top-parts')");
      expect(car, greaterThan(0));
      expect(parts, greaterThan(car));
      expect(widget.indexOf('TopBrandsRow(brands:'), greaterThan(parts));
      expect(widget.indexOf('TopModelsGrid(models:'), greaterThan(widget.indexOf('TopBrandsRow(brands:')));
    });

    test('the product page: the badge under the name, "also bought" before the other rows', () {
      expect(product.contains('ProductTopSelling.load(widget.productId'), isTrue);
      final title = product.indexOf('ProductTitle(title: product.fitTitle');
      final badge = product.indexOf('ProductTopSelling.badge(context, top)');
      expect(badge, greaterThan(title));
      final also = product.indexOf('ProductTopSelling.alsoBought(context, top)');
      expect(product.contains('top: _top,      // patch-top-selling-app-fix'), isTrue);
      expect(also, greaterThan(0));
      expect(product.indexOf('AlternativesSection(productId: product.id'), greaterThan(also));
    });

    test('the Garage: the main car\'s best sellers under the cars', () {
      expect(garage.contains('CarTopSelling(key: ValueKey(id), modelId: id, carName: name)'), isTrue);
      expect(garage.indexOf('CarTopSelling('), greaterThan(garage.indexOf("tr(context, 'add_a_vehicle')")));
    });

    test('ranks 1, 2, 3 in gold, silver, bronze; the rank never covers the heart or the brand logo', () {
      expect(widget.contains('const _rankColors = [Color(0xFFF9B317), Color(0xFFC9D1DA), Color(0xFFC98B58)];'), isTrue);
      expect(widget.contains('left: 14, top: 14,'), isTrue);
    });

    test('patch-top-selling-layout: no line under the titles; Top 10 brands and Top 10 models; the models slide, three in sight', () {
      for (final key in ['ts_parts_sub', 'ts_popular_sub', 'ts_top_brands_sub', 'ts_top_models_sub', 'ts_for_car_sub']) {
        expect(widget.contains("'$key'"), isFalse, reason: key);
      }
      expect(widget.contains("_heading(context, tr(context, 'ts_top10_brands'), null)"), isTrue);
      expect(widget.contains("_heading(context, tr(context, 'ts_top10_models'), null)"), isTrue);
      expect(widget.contains("key: const Key('top-models-slider')"), isTrue);
      expect(widget.contains('final w = (box.maxWidth - 2 * gap) / 3;      // three in sight'), isTrue);
      expect(widget.contains('GridView.count('), isFalse);
      expect(widget.contains('models.take(10)'), isTrue);
    });

    test('patch-top-selling-layout: Home has no Categories any more (every section is in the Shop tab)', () {
      expect(home.contains("isAr ? 'الأقسام' : 'Categories'"), isFalse);
      expect(home.contains('fetchCategories()'), isFalse);
      expect(home.contains("context.push('/category-browse/"), isFalse);
      expect(home.contains('// 2.7. Recently viewed'), isTrue);
    });

    test('every text in English and Arabic', () {
      for (final key in ['ts_best_in', 'ts_best', 'ts_popular_in', 'ts_popular', 'ts_top10_brands', 'ts_top10_models',
          'ts_for_car', 'ts_sold', 'ts_climbed', 'ts_badge_best', 'ts_badge_popular', 'ts_badge_country', 'ts_also', 'ts_also_any']) {
        expect(RegExp("'$key': \\{'en': '[^']+', 'ar': '[^']+'\\}").hasMatch(strings), isTrue, reason: key);
        expect(widget.contains("'$key'"), isTrue, reason: 'used: $key');
      }
    });
  });
}
