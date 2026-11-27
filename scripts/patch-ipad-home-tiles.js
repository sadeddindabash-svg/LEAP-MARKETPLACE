#!/usr/bin/env node
/**
 * Storefront home page, iPad held upright (768-1023 px) only:
 *  - Shop by section: 4 tiles per line (was 3); the tiles a little smaller so the names fit.
 *  - Shop by brand: 7 per line (was 5), 2 full lines when closed (13 brands and the More circle); the circles a little smaller.
 * Landscape iPad, computer and phone unchanged.
 *   node scripts/patch-ipad-home-tiles.js            dry run
 *   node scripts/patch-ipad-home-tiles.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/web-storefront/app/page.tsx", "what": "Home, iPad upright (768-1023 px): Shop by section 4 per line; (…) Shop by brand 7 per line, 2 full lines (13 brands and More)", "done": "gridClassName=\"grid grid-cols-4 gap-x-2 gap-y-3 md:grid-cols-3 md:gap-4 lg:grid-cols-5 md:max-lg:grid-cols-4 md:max-lg:gap-3\"", "pairs": [["gridClassName=\"grid grid-cols-4 gap-x-2 gap-y-3 md:grid-cols-3 md:gap-4 lg:grid-cols-5\"", "gridClassName=\"grid grid-cols-4 gap-x-2 gap-y-3 md:grid-cols-3 md:gap-4 lg:grid-cols-5 md:max-lg:grid-cols-4 md:max-lg:gap-3\"", false], ["maxCollapsed={9} phoneCollapsed={7} gridClassName=\"grid grid-cols-4 gap-x-1.5 gap-y-3 md:grid-cols-5 md:gap-x-4 md:gap-y-4 xl:grid-cols-10\"", "maxCollapsed={9} phoneCollapsed={7} tabletCollapsed={13} gridClassName=\"grid grid-cols-4 gap-x-1.5 gap-y-3 md:grid-cols-5 md:gap-x-4 md:gap-y-4 xl:grid-cols-10 md:max-lg:grid-cols-7 md:max-lg:gap-x-2\"", false]]}, {"file": "apps/web-storefront/components/TileRow.tsx", "what": "Tiles: tabletCollapsed (how many on the iPad upright), and the More tiles sized for it; (…); (…); (…); (…)", "done": "maxCollapsed, phoneCollapsed, tabletCollapsed, phoneSlide = false }: { children: ReactNode; moreLabel: string; fewerLabel: string; gridClassName: string; defaultColumns?: number; maxCollapsed?: number; phoneCollapsed?: number; tabletCollapsed?: number;", "pairs": [["maxCollapsed, phoneCollapsed, phoneSlide = false }: { children: ReactNode; moreLabel: string; fewerLabel: string; gridClassName: string; defaultColumns?: number; maxCollapsed?: number; phoneCollapsed?: number;", "maxCollapsed, phoneCollapsed, tabletCollapsed, phoneSlide = false }: { children: ReactNode; moreLabel: string; fewerLabel: string; gridClassName: string; defaultColumns?: number; maxCollapsed?: number; phoneCollapsed?: number; tabletCollapsed?: number;", false], ["  const [phone, setPhone] = useState(false);      // under 768 px: phoneCollapsed applies\n", "  const [phone, setPhone] = useState(false);      // under 768 px: phoneCollapsed applies\n  const [tablet, setTablet] = useState(false);      // patch-ipad-home-tiles: 768-1023 px (an iPad upright): tabletCollapsed applies\n\n  useEffect(() => {\n    if (tabletCollapsed === undefined || typeof window === \"undefined\" || typeof window.matchMedia !== \"function\") return;\n    const query = window.matchMedia(\"(min-width: 768px) and (max-width: 1023px)\");\n    const update = () => setTablet(query.matches);\n    update();\n    query.addEventListener?.(\"change\", update);\n    return () => query.removeEventListener?.(\"change\", update);\n  }, [tabletCollapsed]);\n", false], ["  const limit = phone && phoneCollapsed !== undefined ? phoneCollapsed : maxCollapsed;\n", "  const limit = phone && phoneCollapsed !== undefined ? phoneCollapsed : tablet && tabletCollapsed !== undefined ? tabletCollapsed : maxCollapsed;\n", false], ["md:h-[104px] lg:h-[84px] md:flex-row md:justify-center md:rounded-[14px] md:border md:border-dashed md:border-[#8696a2] md:px-3 md:text-[17px] lg:text-[15px] md:hover:border-signal\"", "md:h-[104px] lg:h-[84px] md:flex-row md:justify-center md:rounded-[14px] md:border md:border-dashed md:border-[#8696a2] md:px-3 md:text-[17px] lg:text-[15px] md:hover:border-signal md:max-lg:h-[84px] md:max-lg:text-[14px]\"", false], ["min-[400px]:size-[68px] md:size-24 md:text-[26px]\">{open ? \"−\" : \"···\"}</span>\n              <span className=\"w-full min-w-0 text-[12px] font-bold leading-tight text-navy md:text-base\">{label}</span>", "min-[400px]:size-[68px] md:size-24 md:text-[26px] md:max-lg:size-[76px] md:max-lg:text-[22px]\">{open ? \"−\" : \"···\"}</span>\n              <span className=\"w-full min-w-0 text-[12px] font-bold leading-tight text-navy md:text-base md:max-lg:text-sm\">{label}</span>", false]]}, {"file": "apps/web-storefront/components/SectionTile.tsx", "what": "Section tile: smaller on the iPad upright (4 per line); (…)", "done": "md:h-[104px] lg:h-[84px] md:max-lg:h-[84px] md:flex-row", "pairs": [["md:h-[104px] lg:h-[84px] md:flex-row", "md:h-[104px] lg:h-[84px] md:max-lg:h-[84px] md:flex-row", false], ["md:px-5 md:text-[17px] lg:px-3.5 lg:text-[15px]\">{name}", "md:px-5 md:text-[17px] lg:px-3.5 lg:text-[15px] md:max-lg:px-3 md:max-lg:text-[14px]\">{name}", false]]}, {"file": "apps/web-storefront/components/BrandTile.tsx", "what": "Brand tile: smaller on the iPad upright (7 per line); (…); (…)", "done": "min-[400px]:size-[68px] md:size-24 md:max-lg:size-[76px]\">", "pairs": [["min-[400px]:size-[68px] md:size-24\">", "min-[400px]:size-[68px] md:size-24 md:max-lg:size-[76px]\">", false], ["[overflow-wrap:anywhere] md:text-base\">{name}", "[overflow-wrap:anywhere] md:text-base md:max-lg:text-sm\">{name}", false], ["className=\"group flex flex-col items-center gap-2 p-1 text-center md:gap-3 md:p-1.5\">", "className=\"group flex flex-col items-center gap-2 p-1 text-center md:gap-3 md:p-1.5 md:max-lg:gap-2\">", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-ipad-home-tiles`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. The storefront reloads by itself; refresh the iPad page.");
