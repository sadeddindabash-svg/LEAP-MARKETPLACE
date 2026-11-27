#!/usr/bin/env node
/**
 * Storefront > My account, computer and iPad (design C): Vehicles, Orders and Wishlist become navy circles with an icon
 * (car, box, heart), the number in a gold badge, inside the name and email card. Each circle opens its page
 * (My garage, My orders, Wishlist).
 *  - iPad upright (768-1023 px): under the name, spread across the card, a dashed line above.
 *  - iPad sideways and computer (1024 px up): in the same line as the name, then a thin line, then the bell.
 * The phone keeps its 3 boxes. Arabic mirrors by itself. The account test is updated if it is there.
 *   node scripts/patch-account-circles.js            dry run
 *   node scripts/patch-account-circles.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/web-storefront/app/account/page.tsx", "what": "My account (computer and iPad): Vehicles, Orders, Wishlist as navy circles in the name card (design C); (…) the circles: under the name on the iPad upright, beside it from the iPad sideways up; (…) the 3 boxes: only on the phone now", "done": "// patch-account-circles (design C): computer and iPad. A navy circle with its icon, the number in a gold badge, the name under it; it opens its page.", "pairs": [["function Stat({ value, label }: { value: number | null; label: string }) {", "// patch-account-circles (design C): computer and iPad. A navy circle with its icon, the number in a gold badge, the name under it; it opens its page.\nfunction Circle({ href, value, label, icon }: { href: string; value: number | null; label: string; icon: React.ReactNode }) {\n  return (\n    <Link href={href} aria-label={value === null ? label : `${label}: ${value}`} className=\"group flex w-[76px] flex-col items-center gap-1.5 text-center\">\n      <span className=\"relative grid size-16 place-items-center rounded-full bg-navy text-white transition-colors group-hover:bg-navy-deep\">\n        {icon}\n        <span aria-hidden=\"true\" className=\"absolute -end-1.5 -top-1 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-signal px-1.5 text-[12.5px] font-extrabold tabular-nums text-on-signal\">{value === null ? \"–\" : value > 999 ? \"999+\" : value}</span>\n      </span>\n      <span aria-hidden=\"true\" className=\"w-full truncate text-[12.5px] font-bold text-navy group-hover:underline\">{label}</span>\n    </Link>\n  );\n}\nconst circleIcon = { width: 26, height: 26, viewBox: \"0 0 24 24\", fill: \"none\", stroke: \"currentColor\", strokeWidth: 1.8, strokeLinecap: \"round\" as const, strokeLinejoin: \"round\" as const, \"aria-hidden\": true };\n\nfunction Stat({ value, label }: { value: number | null; label: string }) {", false], ["        <Link href=\"/notifications\" aria-label={`${t(\"notifications\")}", "        {/* patch-account-circles: under the name (a dashed line above) on the iPad upright; in the same line, then a thin line, from 1024 px up */}\n        <div data-testid=\"account-circles\" className=\"hidden md:flex md:max-lg:order-last md:max-lg:basis-full md:max-lg:justify-around md:max-lg:border-t md:max-lg:border-dashed md:max-lg:border-line md:max-lg:pt-4 lg:gap-3\">\n          <Circle href=\"/garage\" value={counts?.vehicles ?? null} label={t(\"vehicles_stat\")} icon={<svg {...circleIcon}><path d=\"M5 17h14v-4l-2-5H7l-2 5z\" /><path d=\"M3 13h18\" /><circle cx=\"7.5\" cy=\"17\" r=\"1.6\" /><circle cx=\"16.5\" cy=\"17\" r=\"1.6\" /></svg>} />\n          <Circle href=\"/orders\" value={counts?.orders ?? null} label={t(\"orders_stat\")} icon={<svg {...circleIcon}><path d=\"M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z\" /><path d=\"M3 7.5 12 12l9-4.5M12 12v9\" /></svg>} />\n          <Circle href=\"/wishlist\" value={counts?.wishlist ?? null} label={t(\"wishlist_stat\")} icon={<svg {...circleIcon}><path d=\"M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z\" /></svg>} />\n        </div>\n        <span aria-hidden=\"true\" className=\"hidden w-px self-stretch bg-line lg:block\" />\n        <Link href=\"/notifications\" aria-label={`${t(\"notifications\")}", false], ["<ul className=\"grid grid-cols-3 gap-4 max-md:!gap-2\" aria-label={t(\"account_settings_header\")}>", "<ul data-testid=\"account-stats\" className=\"grid grid-cols-3 gap-4 max-md:!gap-2 md:hidden\" aria-label={t(\"account_settings_header\")}>", false]]}, {"file": "apps/web-storefront/app/stage4-pages.test.tsx", "what": "(if there) Test: the numbers in the phone boxes and in the circles (computer and iPad), each circle opening its page", "done": "    const stats = within(screen.getByTestId(\"account-stats\"));      // patch-account-circles: the phone's 3 boxes", "pairs": [["    expect(await screen.findByText(\"3\")).toBeInTheDocument();                                              // 3 orders\n    expect(screen.getByText(\"Vehicles\").previousElementSibling).toHaveTextContent(\"2\");\n    expect(screen.getByText(\"Orders\").previousElementSibling).toHaveTextContent(\"3\");\n    expect(screen.getByText(\"Wishlist\").previousElementSibling).toHaveTextContent(\"1\");\n", "    const stats = within(screen.getByTestId(\"account-stats\"));      // patch-account-circles: the phone's 3 boxes\n    expect(await stats.findByText(\"3\")).toBeInTheDocument();                                              // 3 orders\n    expect(stats.getByText(\"Vehicles\").previousElementSibling).toHaveTextContent(\"2\");\n    expect(stats.getByText(\"Orders\").previousElementSibling).toHaveTextContent(\"3\");\n    expect(stats.getByText(\"Wishlist\").previousElementSibling).toHaveTextContent(\"1\");\n    const circles = within(screen.getByTestId(\"account-circles\"));      // the computer and the iPad: the circles in the name card\n    expect(circles.getByRole(\"link\", { name: \"Vehicles: 2\" }).getAttribute(\"href\")).toBe(\"/garage\");\n    expect(circles.getByRole(\"link\", { name: \"Orders: 3\" }).getAttribute(\"href\")).toBe(\"/orders\");\n    expect(circles.getByRole(\"link\", { name: \"Wishlist: 1\" }).getAttribute(\"href\")).toBe(\"/wishlist\");\n", "maybe"]], "optional": true}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-account-circles`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. The storefront reloads by itself; refresh My account.");
