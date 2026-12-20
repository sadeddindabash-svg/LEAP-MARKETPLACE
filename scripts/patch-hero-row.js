#!/usr/bin/env node
/* patch-hero-row (website home page, computer): one row of three boxes the same width, 200 px tall: the four numbers as a 2 x 2 navy block,
 *   the banner photos in the middle, Find parts for your car (shorter: less space, 42 px boxes, the button at its foot); mirrored in Arabic.
 *   The separate numbers ribbon under it goes (it stays only when the home page shows the headline instead of the banner). A tablet shows the
 *   numbers under the other two; a phone is unchanged. Needs patch-shorter-bars and patch-picker-navy. Website only: push and deploy.
 *   node scripts/patch-hero-row.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-hero-row";
const FILES = [
{
"path": "apps/web-storefront/components/HomeBanner.tsx",
"edits": [
{
"old": "      data-testid=\"home-banner\"\n      className=\"group relative aspect-[5/2] w-full touch-pan-y select-none overflow-hidden rounded-[14px] bg-line lg:aspect-auto lg:h-full lg:min-h-[241px]\"\n      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}",
"new": "      data-testid=\"home-banner\"\n      className=\"group relative aspect-[5/2] w-full touch-pan-y select-none overflow-hidden rounded-[14px] bg-line lg:aspect-auto lg:h-full lg:min-h-0\"      /* patch-hero-row: as tall as its row (200 px) */\n      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}"
}
]
},
{
"path": "apps/web-storefront/components/StatTile.tsx",
"edits": [
{
"old": " * patch-shorter-bars: shorter (104 -> 78 px), the numbers 30 px.\n */\nexport default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {\n  return (\n    <li data-testid=\"stat-tile\" className=\"group relative flex h-[78px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10\">\n      {picture && (",
"new": " * patch-shorter-bars: shorter (104 -> 78 px), the numbers 30 px.\n * patch-hero-row: in the 2 x 2 block beside the banner it fills its half of the block's height (lg:h-auto).\n */\nexport default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {\n  return (\n    <li data-testid=\"stat-tile\" className=\"group relative flex h-[78px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:odd:before:hidden [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-t [[data-testid=stat-ribbon].grid-rows-2_&]:[&:nth-child(n+3)]:border-white/10 [[data-testid=stat-ribbon].grid-rows-2_&]:lg:h-auto [[data-testid=stat-ribbon].grid-rows-2_&]:px-5\">\n      {picture && ("
}
]
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": "  return (\n    <div data-testid=\"hero-picker\" className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>\n        {t(\"picker_title\")}\n      </h2>\n      <form\n        onSubmit={(e) => {\n          e.preventDefault();\n          if (choice) router.push(modelSearchHref(choice));\n        }}\n      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full max-md:mt-2.5 max-md:min-h-[46px] rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>",
"new": "  return (\n    <div data-testid=\"hero-picker\" className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>\n        {t(\"picker_title\")}\n      </h2>\n      {/* patch-hero-row: on a computer the box is 200 px: less space, 42 px boxes, the button at the foot */}\n      <form\n        className=\"lg:flex lg:flex-1 lg:flex-col\"\n        onSubmit={(e) => {\n          e.preventDefault();\n          if (choice) router.push(modelSearchHref(choice));\n        }}\n      >\n        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 max-md:mt-2.5 max-md:min-h-[46px] rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>"
}
]
},
{
"path": "apps/web-storefront/components/HomeBanner.test.tsx",
"edits": [
{
"old": "  });\n  it(\"the frame is the box's shape on a phone and fills the height of the finder box beside it on a computer\", () => { show(); const c = screen.getByTestId(\"home-banner\").className; expect(c).toContain(\"aspect-[5/2]\"); expect(c).toContain(\"lg:h-full\"); expect(c).toContain(\"lg:min-h-[241px]\"); expect(c).toContain(\"overflow-hidden\"); });\n});",
"new": "  });\n  it(\"the frame is the box's shape on a phone and fills the height of the finder box beside it on a computer\", () => { show(); const c = screen.getByTestId(\"home-banner\").className; expect(c).toContain(\"aspect-[5/2]\"); expect(c).toContain(\"lg:h-full\"); expect(c).toContain(\"lg:min-h-0\"); /* patch-hero-row: as tall as its row */ expect(c).toContain(\"overflow-hidden\"); });\n});"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "      {/* Every block of the page is 20 px (pt-5) below the one above it: the same space as between the product cards (gap-5). */}\n      <section className={`mx-auto grid max-w-7xl px-4 pt-5 max-md:gap-2.5 max-md:pt-2.5 sm:px-8 ${showBanner ? \"gap-5 lg:grid-cols-2 lg:items-stretch\" : \"items-center gap-12 lg:grid-cols-[1.1fr_1fr]\"}`} aria-labelledby=\"home-h1\">\n        {showBanner ? (\n          <>\n            <h1 id=\"home-h1\" className=\"sr-only\">{pickHomeText(homeText?.headline, lang, t(lang, \"hero_title\"))}</h1>\n            <HomeBanner slides={bannerSlides} rtl={lang === \"ar\"} />\n          </>",
"new": "      {/* Every block of the page is 20 px (pt-5) below the one above it: the same space as between the product cards (gap-5). */}\n      <section className={`mx-auto grid max-w-7xl px-4 pt-5 max-md:gap-2.5 max-md:pt-2.5 sm:px-8 ${showBanner ? \"gap-5 lg:h-[200px] lg:grid-cols-3 lg:items-stretch\" : \"items-center gap-12 lg:grid-cols-[1.1fr_1fr]\"}`} aria-labelledby=\"home-h1\">\n        {showBanner ? (\n          <>\n            <h1 id=\"home-h1\" className=\"sr-only\">{pickHomeText(homeText?.headline, lang, t(lang, \"hero_title\"))}</h1>\n            <HomeBanner slides={bannerSlides} rtl={lang === \"ar\"} />\n            {/* patch-hero-row: on a computer the four numbers are the FIRST of three boxes of the same width (numbers, photos, Find parts; mirrored in\n                Arabic), as a 2 x 2 navy block; on a tablet they come under the other two; not on a phone */}\n            {stats.length > 0 && (\n              <ul data-testid=\"stat-ribbon\" className=\"grid grid-cols-2 grid-rows-2 overflow-hidden rounded-[16px] bg-gradient-to-br from-[#0B3146] to-[#07202F] shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:hidden lg:order-first lg:h-full\" aria-label=\"Leap Auto Parts\">\n                {stats.map((s) => <StatTile key={s.icon} n={number(s.n)} label={s.label} paths={STAT_ICONS[s.icon]} picture={s.picture} />)}\n              </ul>\n            )}\n          </>"
},
{
"old": "\n      {stats.length > 0 && (\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:hidden sm:px-8\" aria-label=\"Leap Auto Parts\">          {/* the totals: not on a phone */}",
"new": "\n      {stats.length > 0 && !showBanner && (      /* patch-hero-row: with the banner, the numbers are in the row above */\n        <section className=\"mx-auto max-w-7xl px-4 pt-5 max-md:hidden sm:px-8\" aria-label=\"Leap Auto Parts\">          {/* the totals: not on a phone */}"
}
]
},
{
"path": "apps/web-storefront/app/homeBanner.test.tsx",
"edits": [
{
"old": "  });\n  it(\"two equal columns on a computer, stretched to the height of the finder box, with a smaller gap; the section is still named by the h1\", async () => {\n    m.banner.current = banner(); const { hero } = await show(); expect(hero.className).toContain(\"lg:grid-cols-2\"); expect(hero.className).toContain(\"lg:items-stretch\"); expect(hero.className).toContain(\"gap-5\"); expect(hero.className).not.toContain(\"1.1fr\"); expect(hero.getAttribute(\"aria-labelledby\")).toBe(\"home-h1\");\n  });",
"new": "  });\n  it(\"three equal columns on a computer (patch-hero-row: numbers, photos, Find parts), 200 px tall, with a smaller gap; the section is still named by the h1\", async () => {\n    m.banner.current = banner(); const { hero } = await show(); expect(hero.className).toContain(\"lg:grid-cols-3\"); expect(hero.className).toContain(\"lg:h-[200px]\"); expect(hero.className).toContain(\"lg:items-stretch\"); expect(hero.className).toContain(\"gap-5\"); expect(hero.className).not.toContain(\"1.1fr\"); expect(hero.getAttribute(\"aria-labelledby\")).toBe(\"home-h1\");\n  });"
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
