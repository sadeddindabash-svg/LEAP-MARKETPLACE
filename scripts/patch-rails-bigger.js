#!/usr/bin/env node
/* patch-rails-bigger (website): three changes.
 *   1. The back-to-top button is golden yellow with a navy arrow (was navy).
 *   2. The product page side boxes start level with the page (below its top padding), not above it.
 *   3. The home page's brands and sections columns are 1.6 times bigger (108 px wide, icons 70 px), centred in the side space.
 *   Needs patch-side-boxes-square first.   node scripts/patch-rails-bigger.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-rails-bigger";
const FILES = [
{
"path": "apps/web-storefront/components/BackToTop.tsx",
"edits": [
{
"old": "    <button type=\"button\" onClick={toTop} aria-label={LABEL[lang] ?? LABEL.en}\n      className=\"fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] end-6 z-40 grid size-12 place-items-center rounded-full bg-navy text-white shadow-lg hover:bg-[#0d3a52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal\">\n      <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M12 19V5M5 12l7-7 7 7\" /></svg>\n    </button>\n  );\n}\n",
"new": "    <button type=\"button\" onClick={toTop} aria-label={LABEL[lang] ?? LABEL.en}\n      data-look=\"gold\" className=\"fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] end-6 z-40 grid size-12 place-items-center rounded-full bg-gradient-to-br from-[#ffd567] to-[#f5b21b] text-navy shadow-lg hover:to-[#e39f0c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal\">\n      <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M12 19V5M5 12l7-7 7 7\" /></svg>\n    </button>\n  );\n}\n// patch-rails-bigger: the back-to-top button is golden yellow with a navy arrow (was navy)\n"
}
]
},
{
"path": "apps/web-storefront/components/ProductSideBoxes.tsx",
"edits": [
{
"old": "      {recent.length > 0 && (\n        <aside className=\"absolute inset-y-0 end-full me-4 w-[150px]\" data-testid=\"rail-left\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]\">",
"new": "      {recent.length > 0 && (\n        <aside className=\"absolute bottom-0 top-3 end-full me-4 w-[150px] sm:top-4\" data-testid=\"rail-left\">{/* patch-rails-bigger: level with the page (below its top padding) */}\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]\">"
},
{
"old": "      {forCar && forCar.items.length > 0 && (\n        <aside className=\"absolute inset-y-0 start-full ms-4 w-[150px]\" data-testid=\"rail-right\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]\">",
"new": "      {forCar && forCar.items.length > 0 && (\n        <aside className=\"absolute bottom-0 top-3 start-full ms-4 w-[150px] sm:top-4\" data-testid=\"rail-right\">\n          <div className=\"sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]\">"
}
]
},
{
"path": "apps/web-storefront/components/SideRails.tsx",
"edits": [
{
"old": "  return round ? (\n    <span className=\"relative grid size-11 place-items-center overflow-hidden rounded-full bg-chalk text-[#8696a2]\">\n      {item.photo\n        ? <SafeImage src={resolveImageUrl(item.photo)} alt=\"\" fill sizes=\"44px\" className=\"object-cover mix-blend-multiply\" unoptimized />\n        : <span className=\"text-[11px] font-black uppercase\">{item.name.slice(0, 3)}</span>}\n    </span>\n  ) : <PhotoBox src={item.photo} className=\"size-11\" sizes=\"44px\" />;\n}",
"new": "  return round ? (\n    <span className=\"relative grid size-[70px] place-items-center overflow-hidden rounded-full bg-chalk text-[#8696a2]\">\n      {item.photo\n        ? <SafeImage src={resolveImageUrl(item.photo)} alt=\"\" fill sizes=\"70px\" className=\"object-cover mix-blend-multiply\" unoptimized />\n        : <span className=\"text-[17px] font-black uppercase\">{item.name.slice(0, 3)}</span>}\n    </span>\n  ) : <PhotoBox src={item.photo} className=\"size-[70px]\" sizes=\"70px\" />;\n}"
},
{
"old": "               top: s.scrolled || top === null ? \"calc(var(--header-h, 0px) + 16px)\" : `${top}px`,\n               [start ? \"insetInlineStart\" : \"insetInlineEnd\"]: \"max(12px, calc((100vw - 80rem) / 4 - 34px))\" }}\n      className={`fixed z-30 hidden transition-[translate,opacity] ease-in-out min-[1440px]:block ${top === null && !s.scrolled ? \"invisible\" : \"\"} ${shown ? \"\" : `pointer-events-none opacity-0 ${start ? \"-translate-x-[160%] rtl:translate-x-[160%]\" : \"translate-x-[160%] rtl:-translate-x-[160%]\"}`}`}\n    >\n      <ul className=\"grid w-[68px] gap-1.5 rounded-2xl border border-line bg-white p-2 shadow-[0_10px_26px_-14px_rgba(7,32,47,0.45)]\">\n        {items.slice(0, RAIL_ICONS).map((item) => (\n          <li key={item.id}>\n            <Link href={item.href} aria-label={item.name} className=\"group relative grid place-items-center rounded-xl p-[3px] hover:bg-chalk\">\n              <Icon item={item} round={round} />",
"new": "               top: s.scrolled || top === null ? \"calc(var(--header-h, 0px) + 16px)\" : `${top}px`,\n               [start ? \"insetInlineStart\" : \"insetInlineEnd\"]: \"max(4px, calc((100vw - 80rem) / 4 - 54px))\" }}      // patch-rails-bigger: centred in the side space, 108 px wide\n      className={`fixed z-30 hidden transition-[translate,opacity] ease-in-out min-[1440px]:block ${top === null && !s.scrolled ? \"invisible\" : \"\"} ${shown ? \"\" : `pointer-events-none opacity-0 ${start ? \"-translate-x-[160%] rtl:translate-x-[160%]\" : \"translate-x-[160%] rtl:-translate-x-[160%]\"}`}`}\n    >\n      <ul className=\"grid w-[108px] gap-2.5 rounded-3xl border border-line bg-white p-3 shadow-[0_10px_26px_-14px_rgba(7,32,47,0.45)]\">{/* patch-rails-bigger: 1.6 times the size (68 -> 108 px, icons 44 -> 70 px) */}\n        {items.slice(0, RAIL_ICONS).map((item) => (\n          <li key={item.id}>\n            <Link href={item.href} aria-label={item.name} className=\"group relative grid place-items-center rounded-2xl p-[5px] hover:bg-chalk\">\n              <Icon item={item} round={round} />"
},
{
"old": "          <li>\n            <button type=\"button\" aria-label={moreLabel} aria-haspopup=\"dialog\" aria-expanded={all} onClick={() => setAll(true)} className=\"group relative grid h-11 w-full place-items-center rounded-xl border border-dashed border-line text-lg font-bold text-muted hover:bg-chalk\">\n              ⋯",
"new": "          <li>\n            <button type=\"button\" aria-label={moreLabel} aria-haspopup=\"dialog\" aria-expanded={all} onClick={() => setAll(true)} className=\"group relative grid h-[70px] w-full place-items-center rounded-2xl border border-dashed border-line text-2xl font-bold text-muted hover:bg-chalk\">\n              ⋯"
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
