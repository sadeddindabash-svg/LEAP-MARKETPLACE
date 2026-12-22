#!/usr/bin/env node
/* patch-row-cards-five (website): on a product page, the "More parts for this model" and "More parts from this brand" rows now show the same
 *   cards per line as every other list of parts: 5 on a computer, 4 at 1024-1279 px and on a phone held sideways, 3 on a tablet, 2 on a phone.
 *   They still show only full lines. Push and deploy.
 *   node scripts/patch-row-cards-five.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-row-cards-five";
const FILES = [
{
"path": "apps/web-storefront/components/LazyProductRow.test.tsx",
"edits": [
{
"old": "vi.mock(\"./InfiniteProductGrid\", () => ({ default: (props: Record<string, unknown>) => { m.grid(props); return <div data-testid=\"grid\" />; } }));\nimport LazyProductRow from \"./LazyProductRow\";\n",
"new": "vi.mock(\"./InfiniteProductGrid\", () => ({ default: (props: Record<string, unknown>) => { m.grid(props); return <div data-testid=\"grid\" />; } }));\nimport LazyProductRow, { FULL_ROWS_GRID, NORMAL_GRID } from \"./LazyProductRow\";      // patch-row-cards-five: the two grids\n"
},
{
"old": "  });\n});\n",
"new": "  });\n});\n\n// patch-row-cards-five\ndescribe(\"the 'same model' and 'same brand' rows: the same cards per line as everywhere else\", () => {\n  it(\"CRITICAL: the same columns as every other list (5 on a computer, 4 at 1024-1279 and on a phone held sideways, 3 on a tablet, 2 on a phone)\", () => {\n    const columns = (s: string) => s.split(\" \").filter((c) => /grid-cols-|gap-/.test(c)).sort();\n    expect(columns(FULL_ROWS_GRID)).toEqual(columns(NORMAL_GRID.replace(/\\s+/g, \" \")));\n    expect(FULL_ROWS_GRID).not.toMatch(/(^| )md:grid-cols-4( |$)/);\n  });\n  it(\"only full lines: each size hides its own unfinished last line\", () => {\n    expect(FULL_ROWS_GRID).toContain(\"xl:[&>*:nth-child(5n+1):nth-last-child(-n+4)]:hidden\");\n    expect(FULL_ROWS_GRID).toContain(\"lg:max-xl:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden\");\n    expect(FULL_ROWS_GRID).toContain(\"[@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\");\n    expect(FULL_ROWS_GRID).toContain(\"[@media(min-width:768px)_and_(max-width:1023px)_and_(orientation:portrait)]:[&>*:nth-child(3n+1):nth-last-child(-n+2)]:hidden\");\n    expect(FULL_ROWS_GRID).toContain(\"[@media(max-width:767px)_and_(orientation:portrait)]:[&>*:last-child:nth-child(odd)]:hidden\");\n  });\n});\n"
}
]
},
{
"path": "apps/web-storefront/components/LazyProductRow.tsx",
"edits": [
{
"old": " */\n// fullRows (same model, same brand; confirmed with the person via mockup): only full lines are shown. Tablet and computer: 4 per line and a\n// multiple of 4 (an unfinished last line is hidden); phone: 2 per line and a multiple of 2 (an odd last card is hidden). Fewer than one line\n// shows nothing. Done by the page's styles, so it also holds for the batches that load while scrolling.\nconst FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4!\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways\n",
"new": " */\n// fullRows (same model, same brand; confirmed with the person via mockup): only full lines are shown (an unfinished last line is hidden; fewer\n// than one line shows nothing). Done by the page's styles, so it also holds for the batches that load while scrolling.\n// patch-row-cards-five: the SAME cards per line as every other list of parts (NORMAL_GRID): 5 on a computer, 4 at 1024-1279 px and on a phone\n// held sideways, 3 on a tablet, 2 on a phone. Each size hides its own unfinished last line; the phone-sideways size (any width up to 1023 px,\n// at most 500 px high) is kept apart from the phone and tablet sizes, which therefore apply only when upright or taller than 500 px.\n// Every class is written out in full (Tailwind finds only whole class names in the files).\nconst FULL_ROWS_GRID = [\n  \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4!\",\n  \"[@media(max-width:767px)_and_(orientation:portrait)]:[&>*:last-child:nth-child(odd)]:hidden [@media(max-width:767px)_and_(min-height:501px)]:[&>*:last-child:nth-child(odd)]:hidden\",\n  \"[@media(min-width:768px)_and_(max-width:1023px)_and_(orientation:portrait)]:[&>*:nth-child(3n+1):nth-last-child(-n+2)]:hidden [@media(min-width:768px)_and_(max-width:1023px)_and_(orientation:portrait)]:[&>*:nth-child(3n+1):nth-last-child(-n+2)~*]:hidden\",\n  \"[@media(min-width:768px)_and_(max-width:1023px)_and_(min-height:501px)]:[&>*:nth-child(3n+1):nth-last-child(-n+2)]:hidden [@media(min-width:768px)_and_(max-width:1023px)_and_(min-height:501px)]:[&>*:nth-child(3n+1):nth-last-child(-n+2)~*]:hidden\",\n  \"[@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\",\n  \"lg:max-xl:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden lg:max-xl:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\",\n  \"xl:[&>*:nth-child(5n+1):nth-last-child(-n+4)]:hidden xl:[&>*:nth-child(5n+1):nth-last-child(-n+4)~*]:hidden\",\n].join(\" \");\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4!\";      // patch-cards-five: 5 cards in a row on a computer; patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways\n\nexport { FULL_ROWS_GRID, NORMAL_GRID };      // patch-row-cards-five: for the test\n"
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
