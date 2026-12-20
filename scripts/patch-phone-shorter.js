#!/usr/bin/env node
/* patch-phone-shorter (website, phone only): the "Shopping for" line 72 -> 46 px (smaller car picture), the home banner 110 px high,
 *   the navy Find parts box tighter (40 px brand field and button). Needs patch-tablet-line. Website only: push and deploy.
 *   node scripts/patch-phone-shorter.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-phone-shorter";
const FILES = [
{
"path": "apps/web-storefront/components/HomeBanner.tsx",
"edits": [
{
"old": "      data-testid=\"home-banner\"\n      className=\"group relative aspect-[5/2] w-full touch-pan-y select-none overflow-hidden rounded-[14px] bg-line lg:aspect-auto lg:h-full lg:min-h-0 md:max-lg:col-span-2 md:max-lg:aspect-auto md:max-lg:h-[150px]\"      /* patch-tablet-home: 150 px high and across on a tablet */      /* patch-hero-row: as tall as its row (200 px) */\n      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}",
"new": "      data-testid=\"home-banner\"\n      className=\"group relative aspect-[5/2] w-full touch-pan-y select-none overflow-hidden rounded-[14px] bg-line lg:aspect-auto lg:h-full lg:min-h-0 md:max-lg:col-span-2 md:max-lg:aspect-auto md:max-lg:h-[150px] max-md:aspect-auto max-md:h-[110px]\"      /* patch-phone-shorter: 110 px on a phone */      /* patch-tablet-home: 150 px high and across on a tablet */      /* patch-hero-row: as tall as its row (200 px) */\n      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}"
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": " */\n// patch-tablet-line: the tablet's smaller title is set from the box (the title keeps its own classes)\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div data-testid=\"hero-picker\" className=\"md:max-lg:[&_h2]:mb-1.5 md:max-lg:[&_h2]:text-base md:max-lg:flex md:max-lg:h-[170px] md:max-lg:flex-col md:max-lg:p-3.5 md:max-lg:[&_label]:mb-0.5 md:max-lg:[&_label]:text-xs md:max-lg:[&_select]:min-h-[38px] md:max-lg:[&_select]:text-sm rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">",
"new": " */\n// patch-phone-shorter: a shorter box on a phone (40 px brand field and button, tighter spacing). patch-tablet-line: the tablet's smaller title is set from the box (the title keeps its own classes)\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div data-testid=\"hero-picker\" className=\"md:max-lg:[&_h2]:mb-1.5 md:max-lg:[&_h2]:text-base md:max-lg:flex md:max-lg:h-[170px] md:max-lg:flex-col md:max-lg:p-3.5 md:max-lg:[&_label]:mb-0.5 md:max-lg:[&_label]:text-xs md:max-lg:[&_select]:min-h-[38px] md:max-lg:[&_select]:text-sm rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:px-3 max-md:py-2 max-md:[&_h2]:mb-1.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-10 max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">"
},
{
"old": "        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 md:max-lg:mt-auto md:max-lg:min-h-10 max-md:mt-2.5 max-md:min-h-[46px] rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>",
"new": "        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 md:max-lg:mt-auto md:max-lg:min-h-10 max-md:mt-1.5 max-md:min-h-10 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>"
}
]
},
{
"path": "apps/web-storefront/components/VehicleBar.tsx",
"edits": [
{
"old": "\nconst CARD = \"group flex h-12 w-full min-w-0 items-center justify-end gap-3 text-ink md:max-lg:h-9\";      // patch-tablet-home: a shorter line on a tablet\nconst CAR_BOX = \"relative h-12 w-40 shrink-0 md:max-lg:h-9 md:max-lg:w-28\";                                                       // the car's place in the row (48 px high, like the row)\n// patch-model-only-fit (the header car): the car (or the brand's logo) is exactly as tall as the row: top to top, bottom to bottom, never cut (it reached",
"new": "\nconst CARD = \"group flex h-12 w-full min-w-0 items-center justify-end gap-3 text-ink md:max-lg:h-9 max-md:h-[38px]\";      // patch-phone-shorter: 38 px on a phone      // patch-tablet-home: a shorter line on a tablet\nconst CAR_BOX = \"relative h-12 w-40 shrink-0 md:max-lg:h-9 md:max-lg:w-28 max-md:h-[38px] max-md:w-24\";                                                       // the car's place in the row (48 px high, like the row)\n// patch-model-only-fit (the header car): the car (or the brand's logo) is exactly as tall as the row: top to top, bottom to bottom, never cut (it reached"
},
{
"old": "    ) : (\n      <div data-where=\"row\" className=\"border-b border-line bg-white lg:hidden\"><div className=\"mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8 md:max-lg:py-1\"><div className=\"min-w-0 flex-1 md:max-lg:basis-1/2\">{card}</div>{after}</div></div>\n    );",
"new": "    ) : (\n      <div data-where=\"row\" className=\"border-b border-line bg-white lg:hidden\"><div className=\"mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8 md:max-lg:py-1 max-md:py-1\"><div className=\"min-w-0 flex-1 md:max-lg:basis-1/2\">{card}</div>{after}</div></div>\n    );"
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
