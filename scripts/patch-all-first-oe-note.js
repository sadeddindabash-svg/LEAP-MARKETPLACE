#!/usr/bin/env node
/* patch-all-first-oe-note
 *   App, category page: opens with EVERY product of the category; two buttons on top, "All products (N parts)" and "My car (the car · N)".
 *   "My car" with nothing for the car: "None fit your … yet · N parts for other cars" and an "All products" button. No car saved:
 *   "My car · add a car" opens the garage. The dark "Parts for … · Show all cars" band is gone.
 *   A part whose seller gave no years: ONE short line right under the part number, on the website and in the app:
 *   "Please check that the OE number S30-5000430 matches your car." (the app's note in Technical Specifications is gone).
 *   Needs patch-model-only-fit first. Website: push and deploy; app: a new build.
 *   node scripts/patch-all-first-oe-note.js --write
 */
const DONE = 'Then push, deploy, and build the app.';
const M = "patch-all-first-oe-note";
const FILES = [
{
"path": "apps/web-storefront/components/UnconfirmedFitNote.tsx",
"edits": [
{
"old": "export default function UnconfirmedFitNote({ car, oe, lang }: { car: string; oe?: string | null; lang: Lang }) {\n  if (!car.trim()) return null;\n  return (\n    <div role=\"note\" data-testid=\"fit-unconfirmed\" className=\"mt-3 shrink-0 rounded-xl border border-[#f0d9a0] bg-[#fff8e5] px-4 py-3 text-sm leading-relaxed text-[#7a4e00]\">\n      <p><strong><bdi>{t(lang, \"fit_unconfirmed_title\", { car })}</bdi></strong></p>\n      <p>{oe ? t(lang, \"fit_unconfirmed_check_oe\", { oe }) : t(lang, \"fit_unconfirmed_check\")}</p>",
"new": "export default function UnconfirmedFitNote({ car, oe, lang }: { car: string; oe?: string | null; lang: Lang }) {\n  if (!car.trim() && !oe) return null;      // patch-all-first-oe-note\n  return (\n    <div role=\"note\" data-testid=\"fit-unconfirmed\" className=\"mt-2 shrink-0 rounded-xl md:-mt-3 border border-[#f0d9a0] bg-[#fff8e5] px-4 py-2.5 text-sm leading-relaxed text-[#7a4e00]\">\n      {/* patch-all-first-oe-note: one short line only (the page stays light); the car is in the name band above */}\n      <p>{oe ? t(lang, \"fit_unconfirmed_check_oe\", { oe }) : t(lang, \"fit_unconfirmed_check\")}</p>"
}
]
},
{
"path": "apps/web-storefront/app/products/[id]/page.tsx",
"edits": [
{
"old": "          </h1>\n          {/* In this order (confirmed with the person via mockup): the name, the description, then the chips (the part class and the car it fits), then the stock box. */}",
"new": "          </h1>\n          {/* patch-all-first-oe-note: the \"check the OE number\" line right under the name band with the part number */}\n          {product.fitUnconfirmed && (\n            <UnconfirmedFitNote lang={lang} oe={product.oemNumber} car={(product.fitGroups ?? []).map((g) => [pickName(lang, g.brand ?? \"\", g.brandAr), pickName(lang, g.model ?? \"\", g.modelAr)].filter(Boolean).join(\" \")).filter(Boolean).slice(0, 3).join(\", \") || [product.brand, product.model].filter(Boolean).join(\" \")} />\n          )}\n          {/* In this order (confirmed with the person via mockup): the name, the description, then the chips (the part class and the car it fits), then the stock box. */}"
},
{
"old": "          </div>\n          {product.fitUnconfirmed && (\n            <UnconfirmedFitNote lang={lang} oe={product.oemNumber} car={(product.fitGroups ?? []).map((g) => [pickName(lang, g.brand ?? \"\", g.brandAr), pickName(lang, g.model ?? \"\", g.modelAr)].filter(Boolean).join(\" \")).filter(Boolean).slice(0, 3).join(\", \") || [product.brand, product.model].filter(Boolean).join(\" \")} />\n          )}\n          {/* Like the mobile app: the stock box with the delivery date, who ships it, then the price (with the old price and the discount when there is one). The description is under the name here AND in the specifications card (with the part number). */}",
"new": "          </div>\n          {/* Like the mobile app: the stock box with the delivery date, who ships it, then the price (with the old price and the discount when there is one). The description is under the name here AND in the specifications card (with the part number). */}"
}
]
},
{
"path": "apps/mobile/lib/features/catalog/category_screen.dart",
"edits": [
{
"old": "\n  // patch-category-visibility: the saved car still filters first, but the screen says so and one tap shows every car.\n  bool _allCars = false;\n  Future<int>? _otherCarsCount;\n",
"new": "\n  // patch-all-first-oe-note (category): the page opens with EVERY product of the category; \"My car\" (the garage's default car) is one tap away.\n  bool _allCars = true;\n  Future<int>? _otherCarsCount;      // every product (shown when none fit the car)\n  Future<int>? _carCount;            // the products for the car (under the \"My car\" button)\n"
},
{
"old": "          : ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, lang: language, limit: 1).then((p) => p.total).catchError((_) => 0);\n    }",
"new": "          : ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, lang: language, limit: 1).then((p) => p.total).catchError((_) => 0);\n      // patch-all-first-oe-note (category): how many fit the car, for the \"My car\" button (one product asked for, the total read from the answer)\n      final car = _defaultVehicle;\n      _carCount = car == null\n          ? null\n          : ApiClient().fetchCategoryPage(widget.categoryId, part: widget.part, generationId: _carGeneration(car), modelId: _carModel(car), lang: language, limit: 1).then((p) => p.total).catchError((_) => 0);\n    }"
},
{
"old": "\n  Widget _carBar(BuildContext context, bool ar, int? count) {\n    final palette = LeapPalette.of(context);\n    if (_defaultVehicle == null) return const SizedBox.shrink();\n    final filtering = !_allCars;\n    return Padding(\n      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),\n      child: Container(\n        padding: const EdgeInsets.fromLTRB(14, 10, 8, 10),\n        decoration: BoxDecoration(\n          color: filtering ? const Color(0xFF0B3146) : palette.card,\n          borderRadius: BorderRadius.circular(12),\n          border: filtering ? null : Border.all(color: palette.line),\n        ),\n        child: Row(\n          children: [\n            Expanded(\n              child: Text(\n                filtering\n                    ? (ar ? 'قطع لسيارتك: ${_carLabel(ar)}' : 'Parts for ${_carLabel(ar)}')\n                    : (ar ? 'كل السيارات${count == null ? '' : ' · $count'}' : 'All cars${count == null ? '' : ' · $count parts'}'),\n                style: TextStyle(color: filtering ? Colors.white : palette.ink, fontWeight: FontWeight.w700, fontSize: 13),\n              ),\n            ),\n            TextButton(\n              key: const Key('category-car-toggle'),\n              onPressed: () => _setAllCars(filtering),\n              style: TextButton.styleFrom(\n                foregroundColor: filtering ? Colors.white : const Color(0xFF0B3146),\n                backgroundColor: filtering ? Colors.white.withValues(alpha: 0.14) : const Color(0xFFFFF3D0),\n                shape: const StadiumBorder(),\n                padding: const EdgeInsets.symmetric(horizontal: 12),\n              ),\n              child: Text(filtering ? (ar ? 'كل السيارات' : 'Show all cars') : (ar ? 'سيارتي فقط' : 'Only my car'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),\n            ),",
"new": "\n  // patch-all-first-oe-note (category): two buttons on top, \"All products\" (with how many) and \"My car\" (the car and how many fit it). With no car\n  // saved, \"My car\" says \"add a car\" and opens the garage.\n  Widget _carBar(BuildContext context, bool ar, int? count) {\n    final palette = LeapPalette.of(context);\n    Widget seg({required Key key, required bool on, required String title, required Widget sub, required VoidCallback onTap}) => Expanded(\n          child: Material(\n            color: on ? const Color(0xFF0B3146) : Colors.transparent,\n            borderRadius: BorderRadius.circular(11),\n            child: InkWell(\n              key: key,\n              borderRadius: BorderRadius.circular(11),\n              onTap: onTap,\n              child: Padding(\n                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),\n                child: Column(\n                  mainAxisSize: MainAxisSize.min,\n                  children: [\n                    Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: on ? Colors.white : palette.muted)),\n                    const SizedBox(height: 2),\n                    DefaultTextStyle(style: TextStyle(fontWeight: FontWeight.w600, fontSize: 11, color: on ? Colors.white70 : palette.muted), maxLines: 1, overflow: TextOverflow.ellipsis, child: sub),\n                  ],\n                ),\n              ),\n            ),\n          ),\n        );\n    final car = _defaultVehicle;\n    return Padding(\n      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),\n      child: Container(\n        padding: const EdgeInsets.all(4),\n        decoration: BoxDecoration(color: palette.line.withValues(alpha: 0.6), borderRadius: BorderRadius.circular(14)),\n        child: Row(\n          children: [\n            seg(\n              key: const Key('category-all-products'),\n              on: _allCars,\n              title: ar ? 'كل المنتجات' : 'All products',\n              sub: FutureBuilder<int>(\n                future: _allCars ? Future.value(count ?? 0) : _otherCarsCount,\n                builder: (context, s) => Text(s.data == null ? ' ' : (ar ? '${s.data} قطعة' : '${s.data} parts')),\n              ),\n              onTap: () { if (!_allCars) _setAllCars(true); },\n            ),\n            const SizedBox(width: 4),\n            seg(\n              key: const Key('category-my-car'),\n              on: !_allCars && car != null,\n              title: ar ? 'سيارتي' : 'My car',\n              sub: car == null\n                  ? Text(ar ? 'أضف سيارة' : 'add a car')\n                  : FutureBuilder<int>(\n                      future: !_allCars ? Future.value(count ?? 0) : _carCount,\n                      builder: (context, s) => Text('${_carLabel(ar)}${s.data == null ? '' : ' · ${s.data}'}'),\n                    ),\n              onTap: () {\n                if (car == null) {\n                  context.push('/garage').then((_) { if (mounted) _loadDefaultVehicle(); });\n                } else if (_allCars) {\n                  _setAllCars(false);\n                }\n              },\n            ),"
},
{
"old": "                                      const SizedBox(height: 6),\n                                      Text(ar ? '$others قطعة لسيارات أخرى' : '$others for other cars', style: TextStyle(color: LeapPalette.of(context).muted)),\n                                      const SizedBox(height: 12),\n                                      FilledButton(\n                                        key: const Key('category-show-all'),\n                                        onPressed: () => _setAllCars(true),\n                                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF9B317), foregroundColor: const Color(0xFF0B3146)),\n                                        child: Text(ar ? 'عرض الكل ($others)' : 'Show all $others', style: const TextStyle(fontWeight: FontWeight.w800)),\n                                      ),",
"new": "                                      const SizedBox(height: 6),\n                                      Text(ar ? '$others قطعة لسيارات أخرى في هذا القسم' : '$others parts for other cars in this category', textAlign: TextAlign.center, style: TextStyle(color: LeapPalette.of(context).muted)),\n                                      const SizedBox(height: 12),\n                                      FilledButton(\n                                        key: const Key('category-show-all'),\n                                        onPressed: () => _setAllCars(true),\n                                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF9B317), foregroundColor: const Color(0xFF0B3146)),\n                                        child: Text(ar ? 'كل المنتجات' : 'All products', style: const TextStyle(fontWeight: FontWeight.w800)),      // patch-all-first-oe-note (category)\n                                      ),"
}
]
},
{
"path": "apps/mobile/lib/features/catalog/product_screen.dart",
"edits": [
{
"old": "            ProductTitle(title: product.fitTitle, name: product.name, full: true, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18, color: palette.ink)),\n            FitVersionNote(verdict: fitResult, vehicle: defaultVehicle, versionNames: product.fitVersionNames, onChooseVersion: () => context.push('/garage')),",
"new": "            ProductTitle(title: product.fitTitle, name: product.name, full: true, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18, color: palette.ink)),\n            // patch-all-first-oe-note: the seller gave no years: one short line right under the part number (no more text: the page stays light)\n            if (product.fitUnconfirmed && (product.oemNumber ?? '').trim().isNotEmpty)\n              Container(\n                key: const Key('fit-unconfirmed-note'),\n                width: double.infinity,\n                margin: const EdgeInsets.only(top: 8),\n                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),\n                decoration: BoxDecoration(color: const Color(0xFFFFF8E5), border: Border.all(color: const Color(0xFFF0D9A0)), borderRadius: BorderRadius.circular(10)),\n                child: Text(tr(context, 'fit_check_oe').replaceAll('{oe}', product.oemNumber!.trim()), style: const TextStyle(fontSize: 12.5, height: 1.4, color: Color(0xFF7A4E00))),\n              ),\n            FitVersionNote(verdict: fitResult, vehicle: defaultVehicle, versionNames: product.fitVersionNames, onChooseVersion: () => context.push('/garage')),"
},
{
"old": "                          _SpecRow(index: fitGroups != null ? 1 : 3, label: _lPartNo, value: product.oemNumber ?? _lNotSpecified),\n                          // patch-model-only-fit: the seller gave no years: say so, and ask the buyer to compare the part number (like the website)\n                          if (product.fitUnconfirmed && fitGroups != null && fitGroups.isNotEmpty)\n                            Container(\n                              width: double.infinity,\n                              margin: const EdgeInsets.symmetric(vertical: 8),\n                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),\n                              decoration: BoxDecoration(color: const Color(0xFFFFF8E5), border: Border.all(color: const Color(0xFFF0D9A0)), borderRadius: BorderRadius.circular(10)),\n                              child: Text(\n                                tr(context, 'fit_unconfirmed_note')\n                                    .replaceAll('{car}', fitGroups.take(3).map((g) => g.name(_isAr)).join(', '))\n                                    .replaceAll('{oe}', product.oemNumber ?? ''),\n                                style: const TextStyle(fontSize: 12.5, height: 1.4, color: Color(0xFF7A4E00)),\n                              ),\n                            ),\n                        ];",
"new": "                          _SpecRow(index: fitGroups != null ? 1 : 3, label: _lPartNo, value: product.oemNumber ?? _lNotSpecified),\n                        ];"
}
]
},
{
"path": "apps/mobile/lib/core/app_strings.dart",
"edits": [
{
"old": "    'fit_years_not_given': {'en': 'years not given', 'ar': 'لم تُحدد السنوات'},\n    'fit_unconfirmed_note': {'en': 'For {car} · years not given by the seller. Compare the part number {oe} with your old part before you buy.', 'ar': 'مخصصة لـ {car} · لم يحدد البائع سنوات الصنع. قارن رقم القطعة {oe} مع قطعتك القديمة قبل الشراء.'},\n    'fits_more_model_one': {'en': '+1 more model', 'ar': '+1 موديل آخر'},",
"new": "    'fit_years_not_given': {'en': 'years not given', 'ar': 'لم تُحدد السنوات'},\n    'fit_check_oe': {'en': 'Please check that the OE number {oe} matches your car.', 'ar': 'يرجى التأكد من أن رقم OE \\u200f{oe} يطابق سيارتك.'},      // patch-all-first-oe-note\n    'fits_more_model_one': {'en': '+1 more model', 'ar': '+1 موديل آخر'},"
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
