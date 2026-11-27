#!/usr/bin/env node
/**
 * Mobile app: asks the buyer for location permission, to get the real location for the delivery address.
 *  - Add address: when the page opens, a short explanation first ("Find your address automatically?" with
 *    "Allow location" / "Not now"), then the phone's own permission question; allowed: the map jumps there and the
 *    address fills in. Already allowed: straight away. Refused for good: no popup (the ◎ button explains how to allow it).
 *  - Android (AndroidManifest.xml): the location permissions are added if missing (ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION).
 *    Without them Android never shows the question.
 *  - iPhone (ios/Runner/Info.plist): the reason text iOS shows in the question is added if missing.
 *  English and Arabic. Needs patch-address-map-hero first.
 *   node scripts/patch-location-permission.js            dry run
 *   node scripts/patch-location-permission.js --write    applies it
 */
const fs = require('fs'); const path = require('path');
const root = process.cwd(); const write = process.argv.includes('--write');
const EDITS = [{"file": "apps/mobile/lib/features/account/address_form_screen.dart", "what": "Add address: asks for the location when the page opens (a short explanation first), then finds the address", "done": "patch-location-permission", "pairs": [["    if (!_isEditing) return;\n", "    if (!_isEditing) { _askOnOpen(); return; }      // patch-location-permission: a new address asks for the location\n"], ["  // ---------------- the address search ----------------\n", "  /// patch-location-permission: a new address asks for the buyer's location as soon as the page opens. If the app has not been\n  /// allowed yet, a short explanation comes first (\"Allow location\" / \"Not now\"), then the phone's own permission question.\n  /// Already allowed: it finds the address straight away. Refused for good: nothing pops up (◎ then explains how to allow it).\n  /// Location turned off on the phone: the red note with \"Open location settings\".\n  Future<void> _askOnOpen() async {\n    try {\n      if (!await Geolocator.isLocationServiceEnabled()) {\n        if (mounted) setState(() => _locationProblem = 'off');\n        return;\n      }\n      final permission = await Geolocator.checkPermission();\n      if (permission == LocationPermission.deniedForever || permission == LocationPermission.unableToDetermine) return;\n      if (permission == LocationPermission.denied) {\n        if (!mounted) return;\n        final allow = await _explainLocation();\n        if (allow != true || !mounted) return;\n      }\n      await _useCurrentLocation();\n    } catch (_) {\n      // only a help: the buyer can still tap ◎, search or type\n    }\n  }\n\n  Future<bool?> _explainLocation() {\n    final palette = LeapPalette.of(context);\n    return showModalBottomSheet<bool>(\n      context: context,\n      backgroundColor: palette.card,\n      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),\n      builder: (sheet) => SafeArea(\n        child: Padding(\n          padding: const EdgeInsets.fromLTRB(22, 14, 22, 18),\n          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [\n            Center(child: Container(width: 42, height: 5, decoration: BoxDecoration(color: palette.line, borderRadius: BorderRadius.circular(3)))),\n            const SizedBox(height: 20),\n            Center(\n              child: Container(\n                width: 72, height: 72,\n                decoration: const BoxDecoration(color: _navy, shape: BoxShape.circle),\n                child: Icon(Icons.my_location, size: 34, color: palette.signal),\n              ),\n            ),\n            const SizedBox(height: 16),\n            Text(tr(sheet, 'aperm_title'), textAlign: TextAlign.center, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: palette.ink)),\n            const SizedBox(height: 8),\n            Text(tr(sheet, 'aperm_body'), textAlign: TextAlign.center, style: TextStyle(fontSize: 13.5, height: 1.4, color: palette.muted)),\n            const SizedBox(height: 20),\n            SizedBox(\n              height: 52,\n              child: ElevatedButton.icon(\n                key: const ValueKey('allow-location'),\n                onPressed: () => Navigator.of(sheet).pop(true),\n                icon: const Icon(Icons.my_location, size: 19),\n                label: Text(tr(sheet, 'aperm_allow'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),\n                style: ElevatedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),\n              ),\n            ),\n            const SizedBox(height: 6),\n            TextButton(onPressed: () => Navigator.of(sheet).pop(false), child: Text(tr(sheet, 'aperm_later'), style: TextStyle(fontWeight: FontWeight.w700, color: palette.muted))),\n          ]),\n        ),\n      ),\n    );\n  }\n\n  // ---------------- the address search ----------------\n"]]}, {"file": "apps/mobile/lib/core/app_strings.dart", "what": "Wording for the location question, English and Arabic", "done": "patch-location-permission", "pairs": [["    'search_for_address_hint':", "    // patch-location-permission\n    'aperm_title': {'en': 'Find your address automatically?', 'ar': 'هل نحدد عنوانك تلقائياً؟'},\n    'aperm_body': {'en': 'LEAP uses your location only to fill in your delivery address. Nothing is tracked, and you can still type it yourself.', 'ar': 'يستخدم LEAP موقعك فقط لتعبئة عنوان التوصيل. لا يتم تتبعك، ويمكنك دائماً كتابة العنوان بنفسك.'},\n    'aperm_allow': {'en': 'Allow location', 'ar': 'السماح بالموقع'},\n    'aperm_later': {'en': 'Not now', 'ar': 'ليس الآن'},\n    'search_for_address_hint':"]]}];
let problems = 0; const plan = [];
const eolOf = (s) => (s.includes('\r\n') ? '\r\n' : '\n');
function read(f) { const p = path.join(root, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; }
for (const e of EDITS) {
  const s = read(e.file);
  if (s === null) { console.log(`MISSING   ${e.file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  const eol = eolOf(s); let out = s.replace(/\r\n/g, '\n');
  if (out.includes(e.done)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
  let bad = null;
  for (const [a, b] of e.pairs) { if (out.split(a).length !== 2) { bad = a.trim().slice(0, 70); break; } out = out.replace(a, () => b); }
  if (bad) { console.log(`PROBLEM   ${e.file}: this part was not found: "${bad}" (run patch-address-map-hero first, or send this file)`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: s, after: out.replace(/\n/g, eol) });
}
// Android: the location permissions, before <application
{
  const f = 'apps/mobile/android/app/src/main/AndroidManifest.xml'; const s = read(f);
  if (s === null) { console.log(`MISSING   ${f}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; }
  else {
    const need = ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION'].filter((n) => !s.includes(`android.permission.${n}`));
    if (!need.length) console.log(`already   ${f}: the location permissions are there`);
    else {
      const m = s.match(/\n([ \t]*)<application\b/);
      if (!m) { console.log(`PROBLEM   ${f}: <application was not found (send this file)`); problems++; }
      else {
        const eol = eolOf(s); const ind = m[1] || '    ';
        const add = need.map((n) => `${ind}<uses-permission android:name="android.permission.${n}" />`).join(eol);
        const at = m.index + 1;
        plan.push({ file: f, what: `Android: adds ${need.join(', ')} (so the phone can ask)`, before: s, after: s.slice(0, at) + `${ind}<!-- patch-location-permission: the delivery address can use the phone's location -->${eol}${add}${eol}` + s.slice(at) });
      }
    }
  }
}
// iPhone: the reason text for the location question, before the last </dict>
{
  const f = 'apps/mobile/ios/Runner/Info.plist'; const s = read(f);
  if (s === null) console.log(`skipped   ${f}: not found (no iPhone project here; nothing to do)`);
  else if (s.includes('NSLocationWhenInUseUsageDescription')) console.log(`already   ${f}: the location reason text is there`);
  else {
    const i = s.lastIndexOf('</dict>');
    if (i < 0) { console.log(`PROBLEM   ${f}: </dict> was not found (send this file)`); problems++; }
    else {
      const eol = eolOf(s);
      const add = `\t<key>NSLocationWhenInUseUsageDescription</key>${eol}\t<string>LEAP uses your location only to fill in your delivery address.</string>${eol}`;
      plan.push({ file: f, what: 'iPhone: the reason shown in the location question', before: s, after: s.slice(0, i) + add + s.slice(i) });
    }
  }
}
if (problems) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    fs.writeFileSync(`${p}.before-patch-location-permission`, c.before);
    fs.writeFileSync(p, c.after);
    console.log(`patched   ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log('\nDone. Stop the app (q in the flutter run window) and start it again with flutter run: the Android permission change needs a new build (R is not enough).');
