#!/usr/bin/env node
/* patch-logo-no-background: the app's "Active vehicle" card shows the brand's logo without its white background, in the logo's own
 *   colours (black stays black). Only when the picture is the brand's logo; a real photo of the car is unchanged. App build only.
 *   node scripts/patch-logo-no-background.js --write
 */
const DONE = 'Then commit, push and build the app (no deploy needed).';
const M = "patch-logo-no-background";
const FILES = [
{
"path": "apps/mobile/lib/features/home/home_screen.dart",
"edits": [
{
"old": "                          child: photo != null\n                              ? CachedNetworkImage(\n                                  imageUrl: ApiClient.resolveMediaUrl(photo),\n                                  fit: BoxFit.contain,\n                                  fadeInDuration: const Duration(milliseconds: 300),\n                                  errorWidget: (context, url, error) => icon,\n                                )",
"new": "                          child: photo != null\n                              ? _maybeNoWhite(\n                                  // patch-logo-no-background: the brand's logo (no photo of the car): its white background is taken away, the logo keeps its colours\n                                  photo == car?.brandPhotoUrl,\n                                  CachedNetworkImage(\n                                    imageUrl: ApiClient.resolveMediaUrl(photo),\n                                    fit: BoxFit.contain,\n                                    fadeInDuration: const Duration(milliseconds: 300),\n                                    errorWidget: (context, url, error) => icon,\n                                  ),\n                                )"
},
{
"old": "    ));\n  }\n}\n\n",
"new": "    ));\n  }\n}\n\n// patch-logo-no-background: white (and near-white) becomes see-through, every other colour stays as it is: new alpha = 3 x alpha - (R + G + B),\n// so pure white is 0, a light grey edge fades, and black or any strong colour stays fully visible. A real car photo is shown unchanged.\nconst ColorFilter _noWhite = ColorFilter.matrix(<double>[\n  1, 0, 0, 0, 0,\n  0, 1, 0, 0, 0,\n  0, 0, 1, 0, 0,\n  -1, -1, -1, 3, 0,\n]);\nWidget _maybeNoWhite(bool isLogo, Widget child) => isLogo ? ColorFiltered(colorFilter: _noWhite, child: child) : child;\n"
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
