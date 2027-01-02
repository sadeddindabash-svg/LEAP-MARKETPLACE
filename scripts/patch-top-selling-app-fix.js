#!/usr/bin/env node
/* patch-top-selling-app-fix: the app's product page did not build ("The getter '_top' isn't defined for the type '_ProductDetailBody'").
 * The "Best seller" badge and "also bought" are drawn by the page's body widget, which now gets the list from the page.
 * Also: single quotes in the new test (flutter analyze). Needs patch-top-selling-app first.
 *   node scripts/patch-top-selling-app-fix.js --write
 */
const DONE = 'Then commit and push, run flutter analyze in apps\\mobile, then flutter run.';
const M = "patch-top-selling-app-fix";
const FILES = [
{
"path": "apps/mobile/test/top_selling_wiring_test.dart",
"edits": [
{
"old": "// patch-top-selling-app: best sellers, top brands and top models in the app\nimport 'dart:io';\n",
"new": "// patch-top-selling-app (patch-top-selling-app-fix): best sellers, top brands and top models in the app\nimport 'dart:io';\n"
},
{
"old": "      expect(api.contains(\"return body is Map<String, dynamic> && body['on'] == true ? body : null;\"), isTrue);\n      expect(api.contains('} catch (_) {\\n      return null;'), isTrue);\n      expect(widget.contains(\"if (parts.isEmpty) return const SizedBox.shrink();\"), isTrue);\n      expect(widget.contains(\"if (brands.isEmpty) return const SizedBox.shrink();\"), isTrue);\n      expect(widget.contains(\"if (models.isEmpty) return const SizedBox.shrink();\"), isTrue);\n    });\n",
"new": "      expect(api.contains(\"return body is Map<String, dynamic> && body['on'] == true ? body : null;\"), isTrue);\n      expect(api.contains('} catch (_) {\\n      return null;'), isTrue);\n      expect(widget.contains('if (parts.isEmpty) return const SizedBox.shrink();'), isTrue);\n      expect(widget.contains('if (brands.isEmpty) return const SizedBox.shrink();'), isTrue);\n      expect(widget.contains('if (models.isEmpty) return const SizedBox.shrink();'), isTrue);\n    });\n"
},
{
"old": "      expect(product.contains('ProductTopSelling.load(widget.productId'), isTrue);\n      final title = product.indexOf('ProductTitle(title: product.fitTitle');\n      final badge = product.indexOf('ProductTopSelling.badge(context, _top)');\n      expect(badge, greaterThan(title));\n      final also = product.indexOf('ProductTopSelling.alsoBought(context, _top)');\n      expect(also, greaterThan(0));\n      expect(product.indexOf('AlternativesSection(productId: product.id'), greaterThan(also));",
"new": "      expect(product.contains('ProductTopSelling.load(widget.productId'), isTrue);\n      final title = product.indexOf('ProductTitle(title: product.fitTitle');\n      final badge = product.indexOf('ProductTopSelling.badge(context, top)');\n      expect(badge, greaterThan(title));\n      final also = product.indexOf('ProductTopSelling.alsoBought(context, top)');\n      expect(product.contains('top: _top,      // patch-top-selling-app-fix'), isTrue);\n      expect(also, greaterThan(0));\n      expect(product.indexOf('AlternativesSection(productId: product.id'), greaterThan(also));"
}
]
},
{
"path": "apps/mobile/lib/features/catalog/product_screen.dart",
"edits": [
{
"old": "            photoKey: _photoKey,\n            onShare: _shareProduct,\n          );\n        },",
"new": "            photoKey: _photoKey,\n            onShare: _shareProduct,\n            top: _top,      // patch-top-selling-app-fix: the body draws the badge and \"also bought\"\n          );\n        },"
},
{
"old": "  final bool fastOn;\n  final ValueChanged<bool> onFastChanged;\n\n  const _ProductDetailBody({",
"new": "  final bool fastOn;\n  final ValueChanged<bool> onFastChanged;\n  final Map<String, dynamic>? top;      // patch-top-selling-app-fix: the \"Best seller\" badge and \"also bought\" (null: nothing shows)\n\n  const _ProductDetailBody({"
},
{
"old": "    this.fastOn = false,\n    required this.onFastChanged,\n  });\n",
"new": "    this.fastOn = false,\n    required this.onFastChanged,\n    this.top,\n  });\n"
},
{
"old": "            // patch-product-sliver-bar: the photos (and the confirmed-fit badge) are in the top bar now\n            ProductTitle(title: product.fitTitle, name: product.name, full: true, navyPartNo: true, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18, color: _dark(context) ? palette.ink : _navyInk)),      // patch-app-navy-product: dark navy title, navy part-number pill\n            ProductTopSelling.badge(context, _top),      // patch-top-selling-app\n            // patch-all-first-oe-note: the seller gave no years: one short line right under the part number (no more text: the page stays light)\n            if (product.fitUnconfirmed && (product.oemNumber ?? '').trim().isNotEmpty)",
"new": "            // patch-product-sliver-bar: the photos (and the confirmed-fit badge) are in the top bar now\n            ProductTitle(title: product.fitTitle, name: product.name, full: true, navyPartNo: true, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18, color: _dark(context) ? palette.ink : _navyInk)),      // patch-app-navy-product: dark navy title, navy part-number pill\n            ProductTopSelling.badge(context, top),      // patch-top-selling-app\n            // patch-all-first-oe-note: the seller gave no years: one short line right under the part number (no more text: the page stays light)\n            if (product.fitUnconfirmed && (product.oemNumber ?? '').trim().isNotEmpty)"
},
{
"old": "            ReviewsSection(productId: product.id, isAr: _isAr),\n            ProductPhotosSection(images: product.images, isAr: _isAr),\n            ProductTopSelling.alsoBought(context, _top),      // patch-top-selling-app\n            AlternativesSection(productId: product.id, isAr: _isAr),\n            SameBrandSection(productId: product.id, isAr: _isAr),",
"new": "            ReviewsSection(productId: product.id, isAr: _isAr),\n            ProductPhotosSection(images: product.images, isAr: _isAr),\n            ProductTopSelling.alsoBought(context, top),      // patch-top-selling-app\n            AlternativesSection(productId: product.id, isAr: _isAr),\n            SameBrandSection(productId: product.id, isAr: _isAr),"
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
