#!/usr/bin/env node
/* patch-quote-marquee-fix (app): Get a quotation, step 1 was broken (the car box collapsed): the sliding garage-car name inside its chip tried to be
 *   as tall as the space it was given, which is not bounded inside a chip. It now has the line's own height. Needs patch-quote-round2. App only: build.
 *   node scripts/patch-quote-marquee-fix.js --write
 */
const DONE = 'Then build the app.';
const M = "patch-quote-marquee-fix";
const FILES = [
{
"path": "apps/mobile/lib/features/quotations/quotations_screens.dart",
"edits": [
{
"old": "    final rtl = Directionality.of(context) == TextDirection.rtl;\n    return SizedBox(\n      width: widget.maxWidth,\n      child: ClipRect(",
"new": "    final rtl = Directionality.of(context) == TextDirection.rtl;\n    // patch-quote-marquee-fix: a fixed height too (the line's own): inside a chip the height is not bounded, and the sliding line must not try\n    // to be as tall as the space it is given (it took the whole car box down with it)\n    return SizedBox(\n      width: widget.maxWidth,\n      height: painter.height,\n      child: ClipRect("
},
{
"old": "          },\n          child: OverflowBox(alignment: AlignmentDirectional.centerStart, minWidth: 0, maxWidth: double.infinity, child: Text(widget.text, maxLines: 1, softWrap: false)),\n        ),",
"new": "          },\n          child: OverflowBox(alignment: AlignmentDirectional.centerStart, minWidth: 0, maxWidth: double.infinity, minHeight: 0, maxHeight: painter.height, child: Text(widget.text, maxLines: 1, softWrap: false)),\n        ),"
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
