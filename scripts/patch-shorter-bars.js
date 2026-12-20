#!/usr/bin/env node
/* patch-shorter-bars (website, tablet and computer; phones unchanged): the thin top line 36 -> 30 px; the header shorter (a smaller logo,
 *   a 42 px search box, a 38 px "Get a quotation", Account / Wishlist / Notifications / Cart with the label beside the icon); the gold news
 *   line 40 -> 34 px; the home page numbers ribbon 104 -> 78 px (numbers 30 px). Needs patch-stats-clean. Website only: push and deploy.
 *   node scripts/patch-shorter-bars.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-shorter-bars";
const FILES = [
{
"path": "apps/web-storefront/components/StatTile.test.tsx",
"edits": [
{
"old": "  it(\"has only the big GOLD number and the label\", () => {\n    show(); const tile = screen.getByTestId(\"stat-tile\"); for (const c of [\"h-[104px]\", \"overflow-hidden\", \"group\", \"first:before:hidden\"]) expect(tile.className.split(\" \"), c).toContain(c); expect(tile.className.split(\" \")).not.toContain(\"bg-white\");\n    expect(screen.getByText(\"1,284\").className).toContain(\"text-[#F9B317]\"); expect(screen.getByText(\"1,284\").tagName).toBe(\"B\"); expect(screen.getByText(\"Parts\").className).toContain(\"text-[#C9D6E0]\");",
"new": "  it(\"has only the big GOLD number and the label\", () => {\n    show(); const tile = screen.getByTestId(\"stat-tile\"); /* patch-shorter-bars */ for (const c of [\"h-[78px]\", \"overflow-hidden\", \"group\", \"first:before:hidden\"]) expect(tile.className.split(\" \"), c).toContain(c); expect(tile.className.split(\" \")).not.toContain(\"bg-white\");\n    expect(screen.getByText(\"1,284\").className).toContain(\"text-[#F9B317]\"); expect(screen.getByText(\"1,284\").tagName).toBe(\"B\"); expect(screen.getByText(\"Parts\").className).toContain(\"text-[#C9D6E0]\");"
}
]
},
{
"path": "apps/web-storefront/components/StatTile.tsx",
"edits": [
{
"old": " * patch-stats-clean: no icons and no gold line (paths is no longer drawn).\n */\nexport default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {\n  return (\n    <li data-testid=\"stat-tile\" className=\"group relative flex h-[104px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10\">\n      {picture && (\n        /* eslint-disable-next-line @next/next/no-img-element -- a plain picture behind the number; its size is the part's */\n        <img src={resolveImageUrl(picture)} alt=\"\" className=\"absolute inset-0 size-full object-cover opacity-[0.16] transition-[opacity,transform] duration-700 group-hover:scale-[1.06] group-hover:opacity-[0.28] motion-reduce:transition-none\" />\n      )}\n      <span className=\"relative min-w-0\"><b className=\"block text-[34px] font-extrabold leading-none text-[#F9B317] tabular-nums sm:text-[38px]\"><CountUpText text={n} /></b><span className=\"mt-1.5 block truncate text-[14px] font-semibold text-[#C9D6E0] sm:text-[15px]\">{label}</span></span>\n    </li>",
"new": " * patch-stats-clean: no icons and no gold line (paths is no longer drawn).\n * patch-shorter-bars: shorter (104 -> 78 px), the numbers 30 px.\n */\nexport default function StatTile({ n, label, picture }: { n: string; label: string; paths?: string[]; picture?: string | null }) {\n  return (\n    <li data-testid=\"stat-tile\" className=\"group relative flex h-[78px] items-center overflow-hidden px-6 before:absolute before:start-0 before:top-[20%] before:bottom-[20%] before:z-[1] before:w-px before:bg-white/15 first:before:hidden max-lg:odd:before:hidden max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(n+3)]:border-white/10\">\n      {picture && (\n        /* eslint-disable-next-line @next/next/no-img-element -- a plain picture behind the number; its size is the part's */\n        <img src={resolveImageUrl(picture)} alt=\"\" className=\"absolute inset-0 size-full object-cover opacity-[0.16] transition-[opacity,transform] duration-700 group-hover:scale-[1.06] group-hover:opacity-[0.28] motion-reduce:transition-none\" />\n      )}\n      <span className=\"relative min-w-0\"><b className=\"block text-[28px] font-extrabold leading-none text-[#F9B317] tabular-nums sm:text-[30px]\"><CountUpText text={n} /></b><span className=\"mt-1 block truncate text-[13px] font-semibold text-[#C9D6E0] sm:text-[13.5px]\">{label}</span></span>\n    </li>"
}
]
},
{
"path": "apps/web-storefront/components/HeaderSearch.tsx",
"edits": [
{
"old": "      role=\"search\"\n      className=\"flex min-h-12 w-full items-stretch rounded-[10px] border-[1.5px] border-white bg-white\"\n      onSubmit={(e) => {",
"new": "      role=\"search\"\n      className=\"flex min-h-12 w-full items-stretch rounded-[10px] border-[1.5px] border-white bg-white lg:min-h-[42px]\" /* patch-shorter-bars: 48 -> 42 px on a computer */\n      onSubmit={(e) => {"
}
]
},
{
"path": "apps/web-storefront/components/SiteHeader.tsx",
"edits": [
{
"old": "      <div data-topbar=\"\" className=\"bg-navy-deep text-[13px] text-[#c9d6de]\">\n        <div className=\"mx-auto flex min-h-9 max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 max-md:min-h-7 max-md:justify-end sm:px-8\">\n          {/* the top bar's message: not on a phone (support, currency and language stay) */}",
"new": "      <div data-topbar=\"\" className=\"bg-navy-deep text-[13px] text-[#c9d6de]\">\n        <div className=\"mx-auto flex min-h-[30px] max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 md:text-[12.5px] max-md:min-h-7 max-md:justify-end sm:px-8\">      {/* patch-shorter-bars: the thin line 36 -> 30 px */}\n          {/* the top bar's message: not on a phone (support, currency and language stay) */}"
},
{
"old": "      <div className=\"bg-navy text-white\">\n        <div className=\"mx-auto grid max-w-7xl items-center gap-x-6 gap-y-3 px-4 py-3 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2 max-md:px-3 max-md:py-2 sm:px-8 lg:grid-cols-[auto_minmax(260px,1fr)_auto] lg:transition-[padding] lg:group-data-[scrolled=true]:py-1.5\">\n          <Link href=\"/\" aria-label={t(lang, \"logo_home_label\")} className={`flex items-center gap-3 text-[22px] font-bold ${lang === \"ar\" ? \"tracking-normal\" : \"tracking-tight\"}`}>\n            {/* the logo, drawn like an engraving when the site opens (public/brand/leap-logo-animated.svg: the same as the portals and the apps) */}\n            {/* eslint-disable-next-line @next/next/no-img-element -- an animated SVG is shown as it is (next/image would not play it) */}\n            <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9\" />\n            <span className=\"max-md:sr-only\">{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>",
"new": "      <div className=\"bg-navy text-white\">\n        <div className=\"mx-auto grid max-w-7xl items-center gap-x-6 gap-y-3 px-4 py-3 max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2 max-md:px-3 max-md:py-2 sm:px-8 lg:py-2.5 lg:grid-cols-[auto_minmax(260px,1fr)_auto] lg:transition-[padding] lg:group-data-[scrolled=true]:py-1.5\">\n          <Link href=\"/\" aria-label={t(lang, \"logo_home_label\")} className={`flex items-center gap-3 text-[22px] font-bold lg:text-[19px] ${lang === \"ar\" ? \"tracking-normal\" : \"tracking-tight\"}`}>\n            {/* the logo, drawn like an engraving when the site opens (public/brand/leap-logo-animated.svg: the same as the portals and the apps) */}\n            {/* eslint-disable-next-line @next/next/no-img-element -- an animated SVG is shown as it is (next/image would not play it) */}\n            <img src=\"/brand/leap-logo-animated.svg\" alt=\"\" width={52} height={52} className=\"size-[52px] shrink-0 rounded-full max-md:size-9 lg:size-10\" />      {/* patch-shorter-bars: a smaller logo on a computer */}\n            <span className=\"max-md:sr-only\">{t(lang, \"brand_lead\")}<span className=\"font-medium\"> {t(lang, \"brand_rest\")}</span></span>"
},
{
"old": "          {/* a phone: only the gold quotation icon, so the search is wider (the cart, the account and the alerts are in the bottom menu; the wishlist in Account) */}\n          <nav aria-label={t(lang, \"account_menu\")} className=\"flex items-center justify-end gap-1 max-md:gap-0 max-md:[&>a>span:not([class])]:sr-only\">\n            {/* Get a quotation, car first (a phone: the gold icon) */}\n            <Link href=\"/quotations/new\" aria-label={t(lang, \"get_quotation\")} className=\"me-1 flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0\">\n              <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>",
"new": "          {/* a phone: only the gold quotation icon, so the search is wider (the cart, the account and the alerts are in the bottom menu; the wishlist in Account) */}\n          {/* patch-shorter-bars: on a computer each label sits beside its icon (not under it), and the number sits on the icon */}\n          <nav aria-label={t(lang, \"account_menu\")} className=\"flex items-center justify-end gap-1 max-md:gap-0 max-md:[&>a>span:not([class])]:sr-only lg:[&_.flex-col]:min-h-10 lg:[&_.flex-col]:flex-row lg:[&_.flex-col]:gap-1.5 lg:[&_.flex-col]:px-2.5 lg:[&_.flex-col>.absolute]:-top-1.5 lg:[&_.flex-col>.absolute]:start-4 lg:[&_.flex-col>.absolute]:end-auto\">\n            {/* Get a quotation, car first (a phone: the gold icon) */}\n            <Link href=\"/quotations/new\" aria-label={t(lang, \"get_quotation\")} className=\"me-1 flex min-h-10 items-center lg:min-h-[38px] gap-1.5 rounded-full bg-gradient-to-b from-[#ffd567] to-signal-dark px-3.5 text-sm font-extrabold text-on-signal shadow-[0_4px_10px_rgba(227,159,12,0.4)] hover:brightness-105 max-md:size-10 max-md:justify-center max-md:px-0\">\n              <svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" /><path d=\"M14 3v5h5M9 13h6M9 17h4\" /></svg>"
}
]
},
{
"path": "apps/web-storefront/app/homeTiles.test.tsx",
"edits": [
{
"old": "  it(\"are one NAVY RIBBON of four parts with the real numbers and labels (patch-stats-ribbon), 2 × 2 on a tablet and 4 in a row on a computer\", async () => {\n    await show(); const tiles = screen.getAllByTestId(\"stat-tile\"); expect(tiles).toHaveLength(4); expect(tiles.map((t) => t.textContent)).toEqual([\"1,284Parts\", \"48Brands\", \"312Models\", \"39Countries\"]); for (const t of tiles) expect(t.className).toContain(\"h-[104px]\");\n    const ul = tiles[0].parentElement!; expect(ul.getAttribute(\"data-testid\")).toBe(\"stat-ribbon\"); for (const c of [\"grid-cols-2\", \"lg:grid-cols-4\", \"from-[#07202F]\", \"rounded-[18px]\", \"overflow-hidden\"]) expect(ul.className.split(\" \"), c).toContain(c); expect(ul.className).not.toContain(\"gap-3\");",
"new": "  it(\"are one NAVY RIBBON of four parts with the real numbers and labels (patch-stats-ribbon), 2 × 2 on a tablet and 4 in a row on a computer\", async () => {\n    await show(); const tiles = screen.getAllByTestId(\"stat-tile\"); expect(tiles).toHaveLength(4); expect(tiles.map((t) => t.textContent)).toEqual([\"1,284Parts\", \"48Brands\", \"312Models\", \"39Countries\"]); for (const t of tiles) expect(t.className).toContain(\"h-[78px]\");      // patch-shorter-bars\n    const ul = tiles[0].parentElement!; expect(ul.getAttribute(\"data-testid\")).toBe(\"stat-ribbon\"); for (const c of [\"grid-cols-2\", \"lg:grid-cols-4\", \"from-[#07202F]\", \"rounded-[18px]\", \"overflow-hidden\"]) expect(ul.className.split(\" \"), c).toContain(c); expect(ul.className).not.toContain(\"gap-3\");"
}
]
},
{
"path": "apps/web-storefront/app/globals.css",
"edits": [
{
"old": ".leap-ticker-copy { display: flex; flex: none; align-items: center; gap: 2rem; padding-inline: 1rem; min-width: 100vw; min-height: 2.5rem; }\n.leap-ticker:hover .leap-ticker-track { animation-play-state: paused; }",
"new": ".leap-ticker-copy { display: flex; flex: none; align-items: center; gap: 2rem; padding-inline: 1rem; min-width: 100vw; min-height: 2.5rem; }\n/* patch-shorter-bars: the gold news line is shorter on a tablet and a computer (40 -> 34 px) */\n@media (min-width: 768px) { .leap-ticker-copy { min-height: 2.125rem; } }\n.leap-ticker:hover .leap-ticker-track { animation-play-state: paused; }"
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
