#!/usr/bin/env node
/* patch-chip-text-dark: the buyer app's filter chips (for example "All / sections" in Get a quotation > step 3) showed white text on white chips.
 *   The chip text is now dark (black) on white, and dark on the gold chosen chip; the dark theme gets readable text too. All chips in the app.
 *   Only apps/mobile/lib/core/theme.dart changes. Rebuild the app afterwards.
 *   node scripts/patch-chip-text-dark.js            dry run
 *   node scripts/patch-chip-text-dark.js --write    applies it
 */
const DONE = 'Then rebuild and install the mobile app.';
const M = "patch-chip-text-dark";
const FILES = [
{
"path": "apps/mobile/lib/core/theme.dart",
"edits": [
{
"old": "        pressElevation: 0,\n        shadowColor: const Color(0x330B3146),\n        selectedShadowColor: const Color(0x73E39F0C),\n        labelStyle: GoogleFonts.manrope(fontWeight: FontWeight.w700, fontSize: 12.5),\n      ),\n      bottomSheetTheme: BottomSheetThemeData(\n        backgroundColor: Colors.white,",
"new": "        pressElevation: 0,\n        shadowColor: const Color(0x330B3146),\n        selectedShadowColor: const Color(0x73E39F0C),\n        // patch-chip-text-dark: the chip text was white on the white chip (unreadable). Dark text, navy-on-gold when chosen.\n        labelStyle: GoogleFonts.manrope(fontWeight: FontWeight.w700, fontSize: 12.5,\n            color: WidgetStateColor.resolveWith((s) => s.contains(WidgetState.selected) ? LeapColors.onSignal : LeapColors.ink)),\n        checkmarkColor: LeapColors.onSignal,\n      ),\n      bottomSheetTheme: BottomSheetThemeData(\n        backgroundColor: Colors.white,"
},
{
"old": "        pressElevation: 0,\n        shadowColor: const Color(0x330B3146),\n        selectedShadowColor: const Color(0x73E39F0C),\n        labelStyle: GoogleFonts.manrope(fontWeight: FontWeight.w700, fontSize: 12.5),\n      ),\n      bottomSheetTheme: BottomSheetThemeData(\n        backgroundColor: LeapColorsDark.surface,",
"new": "        pressElevation: 0,\n        shadowColor: const Color(0x330B3146),\n        selectedShadowColor: const Color(0x73E39F0C),\n        // patch-chip-text-dark: readable chip text in the dark theme too (gold text, dark text on the gold chosen chip).\n        labelStyle: GoogleFonts.manrope(fontWeight: FontWeight.w700, fontSize: 12.5,\n            color: WidgetStateColor.resolveWith((s) => s.contains(WidgetState.selected) ? LeapColorsDark.onSignal : LeapColorsDark.onSurface)),\n        checkmarkColor: LeapColorsDark.onSignal,\n      ),\n      bottomSheetTheme: BottomSheetThemeData(\n        backgroundColor: LeapColorsDark.surface,"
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
