#!/usr/bin/env node
/* patch-side-rails-align (website, wide screens): at the top of the home page the brands and sections columns start level with the first row's three
 *   boxes (numbers, photos, Find parts) instead of under the announcement line, and move with them as the page scrolls until they hide.
 *   Needs patch-side-rails. Website only: push and deploy.
 *   node scripts/patch-side-rails-align.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-side-rails-align";
const FILES = [
{
"path": "apps/web-storefront/components/SideRails.tsx",
"edits": [
{
"old": " * (they slide out in 0.8 s); the two header buttons (SideRailButtons) bring a column back while the mouse is on the button or the column, and a\n * click keeps it open until the page is back at the top. Below 1440 px nothing here is drawn and the home page keeps its rows. */\n",
"new": " * (they slide out in 0.8 s); the two header buttons (SideRailButtons) bring a column back while the mouse is on the button or the column, and a\n * click keeps it open until the page is back at the top. patch-side-rails-align: at the top of the page a column starts level with the first row's three boxes. Below 1440 px nothing here is drawn and the home page keeps its rows. */\n"
},
{
"old": "\nfunction Column({ side, items, title, moreLabel, start }: { side: RailSide; items: RailItem[]; title: string; moreLabel: string; start: boolean }) {\n  const s = useRails();",
"new": "\nfunction Column({ side, items, title, moreLabel, start, top }: { side: RailSide; items: RailItem[]; title: string; moreLabel: string; start: boolean; top: number | null }) {\n  const s = useRails();"
},
{
"old": "      onMouseLeave={() => hoverRail(side, false)}\n      style={{ transitionDuration: RAIL_SPEED, top: s.scrolled ? \"calc(var(--header-h, 0px) + 16px)\" : \"calc(var(--topbar-h, 0px) + var(--header-h, 140px) + 16px)\",\n               [start ? \"insetInlineStart\" : \"insetInlineEnd\"]: \"max(12px, calc((100vw - 80rem) / 4 - 34px))\" }}\n      className={`fixed z-30 hidden transition-[translate,opacity,top] ease-in-out min-[1440px]:block ${shown ? \"\" : `pointer-events-none opacity-0 ${start ? \"-translate-x-[160%] rtl:translate-x-[160%]\" : \"translate-x-[160%] rtl:-translate-x-[160%]\"}`}`}\n    >",
"new": "      onMouseLeave={() => hoverRail(side, false)}\n      style={{ transitionDuration: RAIL_SPEED, // at the top of the page the column starts level with the three boxes of the first row (numbers, photos, Find parts) and moves with them\n               top: s.scrolled || top === null ? \"calc(var(--header-h, 0px) + 16px)\" : `${top}px`,\n               [start ? \"insetInlineStart\" : \"insetInlineEnd\"]: \"max(12px, calc((100vw - 80rem) / 4 - 34px))\" }}\n      className={`fixed z-30 hidden transition-[translate,opacity] ease-in-out min-[1440px]:block ${shown ? \"\" : `pointer-events-none opacity-0 ${start ? \"-translate-x-[160%] rtl:translate-x-[160%]\" : \"translate-x-[160%] rtl:-translate-x-[160%]\"}`}`}\n    >"
},
{
"old": "  { brands: RailItem[]; sections: RailItem[]; brandsTitle: string; sectionsTitle: string; moreBrands: string; moreSections: string }) {\n  useEffect(() => {\n    let scrolled = window.scrollY > 120;\n    setRails((s) => ({ ...s, present: true, scrolled }));\n    const onScroll = () => {\n      const next = scrolled ? window.scrollY > 40 : window.scrollY > 120;   // two thresholds, so it cannot flicker at one spot\n      if (next === scrolled) return;\n      scrolled = next;\n      // back at the top: both columns are there again, and the buttons' \"keep open\" is cleared\n      setRails((s) => ({ ...s, scrolled: next, ...(next ? {} : { pinned: { brands: false, sections: false }, hover: { brands: false, sections: false } }) }));\n    };\n    window.addEventListener(\"scroll\", onScroll, { passive: true });\n    return () => { window.removeEventListener(\"scroll\", onScroll); setRails((s) => ({ ...s, present: false, scrolled: false, pinned: { brands: false, sections: false } })); };\n  }, []);\n  return (\n    <>\n      {brands.length > 0 && <Column side=\"brands\" items={brands} title={brandsTitle} moreLabel={moreBrands} start />}\n      {sections.length > 0 && <Column side=\"sections\" items={sections} title={sectionsTitle} moreLabel={moreSections} start={false} />}\n    </>",
"new": "  { brands: RailItem[]; sections: RailItem[]; brandsTitle: string; sectionsTitle: string; moreBrands: string; moreSections: string }) {\n  const [top, setTop] = useState<number | null>(null);\n  useEffect(() => {\n    // the top of the first row's boxes on the screen (the row's own top plus its 20 px top space), measured again as the page scrolls or resizes\n    const hero = document.querySelector<HTMLElement>(\"section[aria-labelledby=home-h1]\");\n    const measure = () => { if (hero) setTop(Math.round(hero.getBoundingClientRect().top + parseFloat(getComputedStyle(hero).paddingTop || \"0\"))); };\n    let scrolled = window.scrollY > 120;\n    setRails((s) => ({ ...s, present: true, scrolled }));\n    const onScroll = () => {\n      const next = scrolled ? window.scrollY > 40 : window.scrollY > 120;   // two thresholds, so it cannot flicker at one spot\n      measure();\n      if (next === scrolled) return;\n      scrolled = next;\n      // back at the top: both columns are there again, and the buttons' \"keep open\" is cleared\n      setRails((s) => ({ ...s, scrolled: next, ...(next ? {} : { pinned: { brands: false, sections: false }, hover: { brands: false, sections: false } }) }));\n    };\n    measure();\n    window.addEventListener(\"scroll\", onScroll, { passive: true });\n    window.addEventListener(\"resize\", measure);\n    return () => { window.removeEventListener(\"scroll\", onScroll); window.removeEventListener(\"resize\", measure); setRails((s) => ({ ...s, present: false, scrolled: false, pinned: { brands: false, sections: false } })); };\n  }, []);\n  return (\n    <>\n      {brands.length > 0 && <Column side=\"brands\" items={brands} title={brandsTitle} moreLabel={moreBrands} start top={top} />}\n      {sections.length > 0 && <Column side=\"sections\" items={sections} title={sectionsTitle} moreLabel={moreSections} start={false} top={top} />}\n    </>"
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
