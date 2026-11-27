#!/usr/bin/env node
/**
 * Storefront > My account, iPad upright (768-1023 px): Vehicles, Orders and Wishlist circles in ONE line with the
 * name, like the iPad sideways. The photo, circles, bell and name a little smaller there so the name still fits
 * (a very long name or email ends with "..."). Needs patch-account-circles first.
 * iPad sideways, computer and phone unchanged.
 *   node scripts/patch-account-circles-upright.js            dry run
 *   node scripts/patch-account-circles-upright.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/web-storefront/app/account/page.tsx", "what": "My account, iPad upright (768-1023 px): the circles in one line with the name, like sideways; (…) the card stays one line there, a little tighter; (…) the photo smaller there; (…); (…); (…) the name and email smaller there; (…); (…) the thin line before the bell: from 1024 px only (room); (…) the be", "done": "<div data-testid=\"account-circles\" className=\"hidden flex-none md:flex md:max-lg:gap-1 lg:gap-3\">", "pairs": [["<div data-testid=\"account-circles\" className=\"hidden md:flex md:max-lg:order-last md:max-lg:basis-full md:max-lg:justify-around md:max-lg:border-t md:max-lg:border-dashed md:max-lg:border-line md:max-lg:pt-4 lg:gap-3\">", "<div data-testid=\"account-circles\" className=\"hidden flex-none md:flex md:max-lg:gap-1 lg:gap-3\">", false], ["<section className=\"flex flex-wrap items-center gap-5 rounded-[14px] border border-line bg-white p-5 max-md:flex-nowrap max-md:gap-3 max-md:p-3 sm:p-6\"", "<section className=\"flex flex-wrap items-center gap-5 rounded-[14px] border border-line bg-white p-5 max-md:flex-nowrap max-md:gap-3 max-md:p-3 sm:p-6 md:max-lg:flex-nowrap md:max-lg:gap-2.5 md:max-lg:p-4\"", false], ["relative block size-[84px] flex-none max-md:size-14 ${", "relative block size-[84px] flex-none max-md:size-14 md:max-lg:size-14 ${", false], ["overflow-hidden rounded-full bg-navy text-[34px] font-extrabold text-white max-md:size-14 max-md:text-[22px]\">", "overflow-hidden rounded-full bg-navy text-[34px] font-extrabold text-white max-md:size-14 max-md:text-[22px] md:max-lg:size-14 md:max-lg:text-[22px]\">", false], ["max-md:size-6 max-md:border-2 [&>svg]:max-md:size-3\">", "max-md:size-6 max-md:border-2 [&>svg]:max-md:size-3 md:max-lg:size-6 md:max-lg:border-2 md:max-lg:[&>svg]:size-3\">", false], ["[overflow-wrap:anywhere] sm:truncate sm:text-2xl\"><bdi>{user.name || user.email}</bdi>", "[overflow-wrap:anywhere] sm:truncate sm:text-2xl md:max-lg:text-[17px]\"><bdi>{user.name || user.email}</bdi>", false], ["<p className=\"truncate text-muted max-md:text-[13px] max-md:leading-tight\"><bdi dir=\"ltr\">{user.email}</bdi>", "<p className=\"truncate text-muted max-md:text-[13px] max-md:leading-tight md:max-lg:text-[12.5px]\"><bdi dir=\"ltr\">{user.email}</bdi>", false], ["<span aria-hidden=\"true\" className=\"hidden w-px self-stretch bg-line lg:block\" />", "<span aria-hidden=\"true\" className=\"hidden w-px flex-none self-stretch bg-line lg:block\" />", false], ["className=\"relative grid size-12 flex-none place-items-center rounded-xl", "className=\"relative grid size-12 flex-none place-items-center rounded-xl md:max-lg:size-10", false], ["className=\"group flex w-[76px] flex-col items-center gap-1.5 text-center\">", "className=\"group flex w-[76px] flex-col items-center gap-1.5 text-center md:max-lg:w-[52px] md:max-lg:gap-1\">", false], ["<span className=\"relative grid size-16 place-items-center rounded-full bg-navy text-white transition-colors group-hover:bg-navy-deep\">", "<span className=\"relative grid size-16 place-items-center rounded-full bg-navy text-white transition-colors group-hover:bg-navy-deep md:max-lg:size-[46px] md:max-lg:[&>svg]:size-[21px]\">", false], ["className=\"absolute -end-1.5 -top-1 grid h-6 min-w-6 place-items-center", "className=\"absolute -end-1.5 -top-1 grid h-6 min-w-6 place-items-center md:max-lg:h-5 md:max-lg:min-w-5 md:max-lg:px-1 md:max-lg:text-[11px]", false], ["className=\"w-full truncate text-[12.5px] font-bold text-navy group-hover:underline\">{label}", "className=\"w-full truncate text-[12.5px] font-bold text-navy group-hover:underline md:max-lg:text-[11px]\">{label}", false]]}]};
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
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (run patch-account-circles first, or send this file)' }));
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-account-circles-upright`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. The storefront reloads by itself; refresh My account on the iPad.");
