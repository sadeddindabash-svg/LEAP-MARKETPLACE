#!/usr/bin/env node
/**
 * Storefront header on the iPad held upright (768-1023 px wide) only:
 *  - Row 1: the logo, LEAP AUTO PARTS and the search bar beside them (the search gets the full width left).
 *  - Row 2: Home, Products, Sections (opens the list of sections) on one side; Get a quotation, Account, Wishlist,
 *    Alerts and Cart on the other side. The white menu row is hidden there.
 * Landscape iPad, computer and phone are unchanged. Arabic mirrors by itself.
 *   node scripts/patch-ipad-header.js            dry run
 *   node scripts/patch-ipad-header.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/web-storefront/components/SiteHeader.tsx", "what": "iPad upright (768-1023 px): the main bar becomes two rows (logo, name and search; then Home, Products, Sections and the icons); (…) Home, Products and Sections in the navy bar, on the iPad upright only; (…) a thin line between the quotation button and the icons (iPad upright); (…) the white menu row", "done": "max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2", "pairs": [["max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2", "max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:gap-x-2 md:max-lg:relative md:max-lg:grid-cols-[auto_minmax(0,1fr)] md:max-lg:gap-x-3 md:max-lg:gap-y-2", false], ["          <HeaderSearch />\n", "          <HeaderSearch />\n          {/* patch-ipad-header: the iPad upright (768-1023 px) has Home, Products and Sections here, beside the icons (the white menu row is hidden there) */}\n          <div className=\"hidden items-center gap-1 md:max-lg:flex\">\n            <Link href=\"/\" className=\"flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-bold text-white hover:bg-white/10\">{t(lang, \"nav_home\")}</Link>\n            <Link href=\"/search\" className=\"flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-bold text-white hover:bg-white/10\">{t(lang, \"nav_products\")}</Link>\n            <NavDropdown\n              rootClassName=\"\"\n              trigger={<>{t(lang, \"nav_sections\")}<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"transition-transform group-data-[open=true]:rotate-180\"><path d=\"M6 9l6 6 6-6\" /></svg></>}\n              triggerClassName=\"flex min-h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-3 text-[15px] font-bold text-white hover:bg-white/10\"\n              panelClassName=\"absolute inset-x-4 top-full z-30 mt-1 grid max-h-[70vh] grid-cols-3 gap-1 overflow-auto rounded-xl border border-line bg-white p-3 text-ink shadow-lg sm:inset-x-8\"\n            >\n              {categories.map((c) => (\n                <Link key={c.id} href={`/search?category=${encodeURIComponent(c.id)}`} className=\"flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium hover:bg-chalk\"><PhotoBox src={c.photoUrl} className=\"size-10\" sizes=\"40px\" /><span className=\"min-w-0 [overflow-wrap:anywhere]\">{pickName(lang, c.nameEn, c.nameAr)}</span></Link>\n              ))}\n              <Link href=\"/search\" className=\"rounded-lg px-3 py-2.5 text-sm font-bold text-navy underline hover:bg-chalk\">{t(lang, \"all_sections\")}</Link>\n            </NavDropdown>\n          </div>\n", false], ["              <span className=\"max-md:sr-only\">{t(lang, \"get_quotation\")}</span>\n            </Link>\n", "              <span className=\"max-md:sr-only\">{t(lang, \"get_quotation\")}</span>\n            </Link>\n            <span aria-hidden=\"true\" className=\"me-1 hidden h-8 w-px bg-white/20 md:max-lg:block\" />\n", false], ["className=\"border-b border-line bg-white text-ink max-md:hidden\"", "className=\"border-b border-line bg-white text-ink max-md:hidden md:max-lg:hidden\"", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-ipad-header`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. The storefront reloads by itself (npm run dev); refresh the iPad page. No API restart needed.");
