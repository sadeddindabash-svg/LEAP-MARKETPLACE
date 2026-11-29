#!/usr/bin/env node
/**
 * Mobile app, Home: "Shopping for" (at the top) and the box under "My car" are both the navy car box ("My car"'s design from
 * patch-active-vehicle-navy): navy gradient with a shine and a deep shadow, the gold label, the car's name in white, the car's photo in the
 * slanted blue panel (left in Arabic). The labels stay: "SHOPPING FOR" on top, "ACTIVE VEHICLE" under My car. With no car, or not signed in,
 * the same navy box with "Add a vehicle ›". Tapping either opens My Garage. Works on the file with or without patch-my-car-card.
 *   node scripts/patch-navy-car-cards.js            dry run
 *   node scripts/patch-navy-car-cards.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/mobile/lib/features/home/home_screen.dart", "what": "\"Shopping for\" and \"My car\": both the navy car box", "done": "// patch-navy-car-cards: no car saved", "pairs": [[[["                if (_feedFilter == 'my_car' && firstVehicle == null) {\n                  return Padding(\n                    padding: const EdgeInsets.symmetric(vertical: 16),\n                    child: Column(\n                      children: [\n                        Text(tr(context, 'add_a_vehicle_for_my_car_filter'), style: TextStyle(color: palette.muted), textAlign: TextAlign.center),\n                        const SizedBox(height: 12),\n                        // Real CTA (new) -- closes a real gap: just\n                        // text before, no way to act on it from here.\n                        OutlinedButton.icon(\n                          onPressed: () => _navigateToGarage(context),\n                          icon: const Icon(Icons.add, size: 18),\n                          label: Text(tr(context, 'add_a_vehicle')),\n                        ),\n                      ],\n                    ),\n                  );\n                }\n", "                if (_feedFilter == 'my_car' && firstVehicle == null) {\n                  // patch-navy-car-cards: no car saved -- the same navy box, \"Add a vehicle ›\" (opens My Garage)\n                  return _NavyCarCard(vehicle: null, label: isAr ? 'المركبة النشطة' : 'ACTIVE VEHICLE', onTap: () => _navigateToGarage(context));\n                }\n"], ["                if (_feedFilter == 'my_car' && firstVehicle == null) {\n                  // patch-my-car-card: no car saved -- the same \"Shopping for\" container as at the top (\"Add a vehicle\", opens My Garage)\n                  return _ShoppingForCard(garageFuture: _garageFuture, isLoggedIn: auth.isLoggedIn, onNavigateToGarage: () => _navigateToGarage(context));\n                }\n", "                if (_feedFilter == 'my_car' && firstVehicle == null) {\n                  // patch-navy-car-cards: no car saved -- the same navy box, \"Add a vehicle ›\" (opens My Garage)\n                  return _NavyCarCard(vehicle: null, label: isAr ? 'المركبة النشطة' : 'ACTIVE VEHICLE', onTap: () => _navigateToGarage(context));\n                }\n"]], null, "alts"], [[["                    if (_feedFilter == 'my_car' && firstVehicle != null)\n                      // Active vehicle: built exactly like \"Shopping for\" (same height, text place, slanted photo panel with the car's real photo), in navy 3D\n                      // (patch-active-vehicle-navy, confirmed with the person via mockup)\n                      _ActiveVehicleCard(vehicle: firstVehicle, isAr: isAr),\n", "                    // patch-navy-car-cards: \"My car\" chosen -- the navy box as before (the same design as \"Shopping for\" at the top)\n                    if (_feedFilter == 'my_car' && firstVehicle != null)\n                      _NavyCarCard(vehicle: firstVehicle, label: isAr ? 'المركبة النشطة' : 'ACTIVE VEHICLE', onTap: () => _navigateToGarage(context), margin: const EdgeInsets.only(bottom: 12)),\n"], ["                    // patch-my-car-card: \"My car\" chosen -- the very same \"Shopping for\" container as at the top (identical design, colours and tap)\n                    if (_feedFilter == 'my_car' && firstVehicle != null) ...[\n                      _ShoppingForCard(garageFuture: _garageFuture, isLoggedIn: auth.isLoggedIn, onNavigateToGarage: () => _navigateToGarage(context)),\n                      const SizedBox(height: 10),\n                    ],\n", "                    // patch-navy-car-cards: \"My car\" chosen -- the navy box as before (the same design as \"Shopping for\" at the top)\n                    if (_feedFilter == 'my_car' && firstVehicle != null)\n                      _NavyCarCard(vehicle: firstVehicle, label: isAr ? 'المركبة النشطة' : 'ACTIVE VEHICLE', onTap: () => _navigateToGarage(context), margin: const EdgeInsets.only(bottom: 12)),\n"]], null, "alts"]], "block": {"from": "class _ShoppingForCard extends StatelessWidget {", "to": "class _FilterChip extends StatelessWidget {", "text": "class _ShoppingForCard extends StatelessWidget {\n  final Future<List<Vehicle>>? garageFuture;\n  final bool isLoggedIn;\n  final VoidCallback onNavigateToGarage;\n  const _ShoppingForCard({required this.garageFuture, required this.isLoggedIn, required this.onNavigateToGarage});\n\n  // patch-navy-car-cards: \"Shopping for\" in the navy design (the one \"My car\" has), with the saved car or \"Add a vehicle ›\"\n  @override\n  Widget build(BuildContext context) {\n    final label = tr(context, 'shopping_for').toUpperCase();\n    if (!isLoggedIn || garageFuture == null) {\n      return _NavyCarCard(vehicle: null, label: label, onTap: onNavigateToGarage);\n    }\n    return FutureBuilder<List<Vehicle>>(\n      future: garageFuture,\n      builder: (context, snapshot) {\n        final vehicles = snapshot.data ?? [];\n        final vehicle = vehicles.isNotEmpty ? vehicles.firstWhere((v) => v.isDefault, orElse: () => vehicles.first) : null;\n        return _NavyCarCard(vehicle: vehicle, label: label, onTap: onNavigateToGarage);\n      },\n    );\n  }\n}\n\n/// Real diagonal-edge clip -- the slanted photo panel of the car boxes. The top edge starts 25% in from the left, the bottom edge runs\n/// the full width. Set mirrored: true for RTL (Arabic), where the photo panel sits on the left instead of the right.\nclass _DiagonalClipper extends CustomClipper<Path> {\n  final bool mirrored;\n  const _DiagonalClipper({this.mirrored = false});\n\n  @override\n  Path getClip(Size size) {\n    final path = Path();\n    if (mirrored) {\n      path.moveTo(0, 0);\n      path.lineTo(size.width * 0.75, 0);\n      path.lineTo(size.width, size.height);\n      path.lineTo(0, size.height);\n    } else {\n      path.moveTo(size.width * 0.25, 0);\n      path.lineTo(size.width, 0);\n      path.lineTo(size.width, size.height);\n      path.lineTo(0, size.height);\n    }\n    path.close();\n    return path;\n  }\n\n  @override\n  bool shouldReclip(covariant _DiagonalClipper oldClipper) => oldClipper.mirrored != mirrored;\n}\n\n/// The car box on Home (\"Shopping for\" at the top, and the box under \"My car\"): LEAP navy (a navy gradient, a shine across the top, a deep\n/// shadow), the gold label, the car's name in white, and the car's real photo in the slanted panel (Vehicle.heroPhotoUrl), or a car icon when it\n/// has none. With no car: \"Add a vehicle ›\". Tapping it opens My Garage (patch-navy-car-cards; the design of patch-active-vehicle-navy).\nclass _NavyCarCard extends StatelessWidget {\n  final Vehicle? vehicle;\n  final String label;\n  final VoidCallback? onTap;\n  final EdgeInsetsGeometry margin;\n  const _NavyCarCard({required this.vehicle, required this.label, this.onTap, this.margin = EdgeInsets.zero});\n\n  @override\n  Widget build(BuildContext context) {\n    final isAr = context.watch<LanguageState>().isArabic;\n    final car = vehicle;\n    final photo = car?.heroPhotoUrl;\n    const icon = Icon(Icons.directions_car, size: 20, color: Color(0xB3FFFFFF));\n    return Container(\n      margin: margin,\n      height: 76,\n      clipBehavior: Clip.antiAlias,\n      decoration: Premium.navyRaised(radius: 12),\n      foregroundDecoration: Premium.gloss(radius: 12),\n      child: Material(\n        type: MaterialType.transparency,\n        child: InkWell(\n          onTap: onTap,\n          child: Stack(\n            children: [\n              Positioned.fill(\n                child: FractionallySizedBox(\n                  widthFactor: 0.315,\n                  alignment: isAr ? Alignment.centerLeft : Alignment.centerRight,\n                  child: ClipPath(\n                    clipper: _DiagonalClipper(mirrored: isAr),\n                    child: Container(\n                      decoration: const BoxDecoration(\n                        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF1F5574), Color(0xFF2D6F92)]),\n                      ),\n                      child: Center(\n                        child: Container(\n                          width: 75,\n                          height: 75,\n                          padding: const EdgeInsets.all(5),\n                          child: photo != null\n                              ? CachedNetworkImage(\n                                  imageUrl: ApiClient.resolveMediaUrl(photo),\n                                  fit: BoxFit.contain,\n                                  fadeInDuration: const Duration(milliseconds: 300),\n                                  errorWidget: (context, url, error) => icon,\n                                )\n                              : icon,\n                        ),\n                      ),\n                    ),\n                  ),\n                ),\n              ),\n              Positioned(\n                left: isAr ? 100 : 14,\n                right: isAr ? 8 : 100,\n                top: 14,\n                child: Directionality(\n                  textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,\n                  child: Column(\n                    crossAxisAlignment: CrossAxisAlignment.start,\n                    mainAxisSize: MainAxisSize.min,\n                    children: [\n                      Text(label, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: isAr ? 0 : 1, color: const Color(0xFFF2C14A))),\n                      const SizedBox(height: 4),\n                      car != null\n                          ? Text(\n                              '${car.labelFor(isAr)} · ${car.subLabel}',\n                              maxLines: 2,\n                              overflow: TextOverflow.ellipsis,\n                              style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w700, fontSize: 10.5, letterSpacing: 0.6, color: Colors.white),\n                            )\n                          : Text('${tr(context, 'add_a_vehicle')} ›', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: Colors.white)),\n                    ],\n                  ),\n                ),\n              ),\n            ],\n          ),\n        ),\n      ),\n    );\n  }\n}\n\n"}}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-navy-car-cards`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the app as usual (flutter build apk ...).");
