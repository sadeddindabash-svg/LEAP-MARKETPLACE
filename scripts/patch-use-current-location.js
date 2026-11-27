#!/usr/bin/env node
/**
 * Mobile app > Add address: a "Use my current location" button at the top of the form.
 *  - Tap: the phone asks for location permission the first time, then finds where it is, turns it into an address
 *    (the same free OpenStreetMap service the address search already uses) and fills Country, City, Street and
 *    Postal code. A green note asks the buyer to check the street and building number. Nothing is saved until Save.
 *  - Location off / not allowed / not found: a clear message, with "Open location settings" or "Open app settings";
 *    the form can still be typed.
 *  - English and Arabic, light and dark. Uses geolocator, which the app already has (no new package).
 *   node scripts/patch-use-current-location.js            dry run
 *   node scripts/patch-use-current-location.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/mobile/lib/features/account/address_form_screen.dart", "what": "Add address: \"Use my current location\" (fills country, city, street, postal code from where the phone is); (…) its state; (…) finding the place and filling the fields; (…) the button at the top of the form, above the address search; (…) the country/city picker shows the filled-in country and city", "done": "import 'package:geolocator/geolocator.dart';      // patch-use-current-location", "pairs": [["import 'package:csc_picker_plus/csc_picker_plus.dart';\n", "import 'package:csc_picker_plus/csc_picker_plus.dart';\nimport 'package:geolocator/geolocator.dart';      // patch-use-current-location\n", false], ["  bool _isSearchingAddress = false;\n", "  bool _isSearchingAddress = false;\n\n  // patch-use-current-location: the \"Use my current location\" button. Only when tapped; nothing is saved until Save.\n  bool _locating = false;\n  bool _filledFromLocation = false;\n  String? _locationProblem;      // 'off' (location turned off) | 'denied' | 'blocked' (denied for good) | 'failed'\n  int _pickerVersion = 0;        // rebuilds the country/city picker so it shows the filled-in country and city\n", false], ["  void _onAddressSearchChanged(String query) {\n", "  // patch-use-current-location: asks the phone where it is (asking permission the first time), turns that into an address with the\n  // same free OpenStreetMap service the search uses (ApiClient.reverseGeocode), and fills the fields. Any problem shows a clear message;\n  // the form can always be typed by hand.\n  Future<void> _useCurrentLocation() async {\n    if (_locating) return;\n    final lang = context.read<LanguageState>().isArabic ? 'ar' : 'en';\n    setState(() { _locating = true; _locationProblem = null; _filledFromLocation = false; _suggestions = []; });\n    String? problem;\n    Map<String, dynamic>? found;\n    try {\n      if (!await Geolocator.isLocationServiceEnabled()) {\n        problem = 'off';\n      } else {\n        var permission = await Geolocator.checkPermission();\n        if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();\n        if (permission == LocationPermission.deniedForever) {\n          problem = 'blocked';\n        } else if (permission == LocationPermission.denied) {\n          problem = 'denied';\n        } else {\n          final position = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)));\n          found = await ApiClient().reverseGeocode(position.latitude, position.longitude, lang: lang);\n          if (found == null) problem = 'failed';\n        }\n      }\n    } catch (_) {\n      problem = 'failed';\n    }\n    if (!mounted) return;\n    final f = found;\n    setState(() {\n      _locating = false;\n      _locationProblem = problem;\n      if (f != null) {\n        String v(String k) => (f[k] as String?)?.trim() ?? '';\n        final countryEn = v('country');\n        var country = countryEn;\n        if (lang == 'ar') {\n          for (final entry in kArabicToEnglishCountryNames.entries) {\n            if (entry.value == countryEn) { country = entry.key; break; }\n          }\n        }\n        if (country.isNotEmpty) { _selectedCountry = country; _countryController.text = country; }\n        if (v('state').isNotEmpty) { _selectedState = v('state'); _stateController.text = v('state'); }\n        if (v('city').isNotEmpty) { _selectedCity = v('city'); _cityController.text = v('city'); }\n        if (v('streetAddress').isNotEmpty) _streetController.text = v('streetAddress');\n        if (v('postalCode').isNotEmpty) _postalController.text = v('postalCode');\n        _pickerVersion++;\n        _filledFromLocation = true;\n      }\n    });\n  }\n\n  Widget _currentLocationBlock(LeapPalette palette) {\n    final error = Theme.of(context).colorScheme.error;\n    final problem = _locationProblem;\n    return Column(\n      crossAxisAlignment: CrossAxisAlignment.stretch,\n      children: [\n        Material(\n          color: palette.card,\n          borderRadius: BorderRadius.circular(14),\n          child: InkWell(\n            key: const ValueKey('use-current-location'),\n            borderRadius: BorderRadius.circular(14),\n            onTap: _locating ? null : _useCurrentLocation,\n            child: Container(\n              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),\n              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: palette.signal, width: 1.5)),\n              child: Row(children: [\n                Container(\n                  width: 36, height: 36,\n                  decoration: BoxDecoration(color: palette.signal, shape: BoxShape.circle),\n                  alignment: Alignment.center,\n                  child: _locating\n                      ? SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.4, color: palette.onSignal))\n                      : Icon(Icons.my_location, size: 20, color: palette.onSignal),\n                ),\n                const SizedBox(width: 12),\n                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [\n                  Text(tr(context, 'addr_loc_use'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: palette.ink)),\n                  const SizedBox(height: 2),\n                  Text(tr(context, _locating ? 'addr_loc_finding' : 'addr_loc_sub'), style: TextStyle(fontSize: 12, color: palette.muted)),\n                ])),\n              ]),\n            ),\n          ),\n        ),\n        if (_filledFromLocation) ...[\n          const SizedBox(height: 10),\n          Container(\n            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),\n            decoration: BoxDecoration(color: palette.gauge.withValues(alpha: 0.10), borderRadius: BorderRadius.circular(12), border: Border.all(color: palette.gauge.withValues(alpha: 0.45))),\n            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [\n              Icon(Icons.check_circle, size: 18, color: palette.gauge),\n              const SizedBox(width: 8),\n              Expanded(child: Text(tr(context, 'addr_loc_filled'), style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: palette.ink))),\n            ]),\n          ),\n        ],\n        if (problem != null) ...[\n          const SizedBox(height: 10),\n          Container(\n            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),\n            decoration: BoxDecoration(color: error.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(12), border: Border.all(color: error.withValues(alpha: 0.4))),\n            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [\n              Text(tr(context, problem == 'off' ? 'addr_loc_off' : problem == 'failed' ? 'addr_loc_failed' : 'addr_loc_denied'), style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: error)),\n              if (problem == 'off' || problem == 'blocked')\n                TextButton(\n                  style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 36), tapTargetSize: MaterialTapTargetSize.shrinkWrap),\n                  onPressed: () => problem == 'off' ? Geolocator.openLocationSettings() : Geolocator.openAppSettings(),\n                  child: Text(tr(context, problem == 'off' ? 'addr_loc_open_location' : 'addr_loc_open_app'), style: TextStyle(fontWeight: FontWeight.w800, decoration: TextDecoration.underline, color: palette.ink)),\n                ),\n            ]),\n          ),\n        ],\n        const SizedBox(height: 14),\n      ],\n    );\n  }\n\n  void _onAddressSearchChanged(String query) {\n", false], ["            PremiumWell(child: TextField(\n              controller: _addressSearchController,\n", "            _currentLocationBlock(palette),      // patch-use-current-location\n            PremiumWell(child: TextField(\n              controller: _addressSearchController,\n", false], ["            CSCPickerPlus(\n", "            CSCPickerPlus(\n              key: ValueKey('csc-$_pickerVersion'),      // patch-use-current-location\n", false]]}, {"file": "apps/mobile/lib/core/app_strings.dart", "what": "Wording, English and Arabic", "done": "    // patch-use-current-location", "pairs": [["    'search_for_address_hint':", "    // patch-use-current-location\n    'addr_loc_use': {'en': 'Use my current location', 'ar': 'استخدم موقعي الحالي'},\n    'addr_loc_sub': {'en': 'Fill the address from where you are now', 'ar': 'املأ العنوان من مكانك الآن'},\n    'addr_loc_finding': {'en': 'Finding where you are…', 'ar': 'جارٍ تحديد موقعك…'},\n    'addr_loc_filled': {'en': 'Filled from your location. Please check the street and building number.', 'ar': 'تمت التعبئة من موقعك. يرجى التحقق من الشارع ورقم المبنى.'},\n    'addr_loc_off': {'en': 'Location is turned off on this phone. You can type the address instead.', 'ar': 'خدمة الموقع متوقفة على هذا الهاتف. يمكنك كتابة العنوان بدلاً من ذلك.'},\n    'addr_loc_denied': {'en': 'LEAP is not allowed to use your location. You can type the address instead.', 'ar': 'لم يُسمح لتطبيق LEAP باستخدام موقعك. يمكنك كتابة العنوان بدلاً من ذلك.'},\n    'addr_loc_failed': {'en': \"We couldn't find an address for where you are. Please type it.\", 'ar': 'تعذّر العثور على عنوان لموقعك. يرجى كتابته.'},\n    'addr_loc_open_location': {'en': 'Open location settings', 'ar': 'فتح إعدادات الموقع'},\n    'addr_loc_open_app': {'en': 'Open app settings', 'ar': 'فتح إعدادات التطبيق'},\n    'search_for_address_hint':", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-use-current-location`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. In the flutter run window press R (capital), or run the app again.");
