#!/usr/bin/env node
/**
 * Storefront "Ships from": the flag, and all in Arabic (patch-ships-from-arabic-flag). Storefront only.
 *  - Flags for 13 more countries: Saudi Arabia, Kuwait, Qatar, Bahrain, Oman, Jordan, Egypt, South Korea, Spain, Netherlands, Belgium, Poland, Sweden
 *    (drawn as small pictures, so they look right on Windows too). Any other country keeps the globe, as before.
 *  - Arabic site: "يشحن من مستودع السعودية": the Arabic name the admin typed for the country, else Leap's list of about 60 country names
 *    in Arabic; only a country in neither stays in English. The compare page's "Ships from" row too.
 *   node scripts/patch-ships-from-arabic-flag.js            dry run
 *   node scripts/patch-ships-from-arabic-flag.js --write    applies it
 */
const DATA = {"created": [{"file": "apps/web-storefront/lib/countryNames.ts", "what": "country names in Arabic", "text": "/**\n * patch-ships-from-arabic-flag: a country's name in Arabic, from its English name (or two-letter code) as the supplier's profile has it,\n * so \"Ships from\" is all Arabic on the Arabic site (\"يشحن من مستودع السعودية\", never \"... Saudi Arabia\"). The Arabic name the admin typed\n * for the country always wins (countryNameFor); this list is the fallback. A country in neither keeps its English name.\n */\nconst AR: Record<string, string> = {\n  \"saudi arabia\": \"السعودية\", ksa: \"السعودية\", sa: \"السعودية\",\n  \"united arab emirates\": \"الإمارات\", uae: \"الإمارات\", ae: \"الإمارات\",\n  kuwait: \"الكويت\", kw: \"الكويت\", qatar: \"قطر\", qa: \"قطر\", bahrain: \"البحرين\", bh: \"البحرين\", oman: \"عُمان\", om: \"عُمان\",\n  jordan: \"الأردن\", jo: \"الأردن\", egypt: \"مصر\", eg: \"مصر\", iraq: \"العراق\", iq: \"العراق\", lebanon: \"لبنان\", lb: \"لبنان\",\n  syria: \"سوريا\", morocco: \"المغرب\", ma: \"المغرب\", algeria: \"الجزائر\", tunisia: \"تونس\", libya: \"ليبيا\", yemen: \"اليمن\", sudan: \"السودان\",\n  china: \"الصين\", cn: \"الصين\", prc: \"الصين\", \"hong kong\": \"هونغ كونغ\", taiwan: \"تايوان\", japan: \"اليابان\", jp: \"اليابان\",\n  \"south korea\": \"كوريا الجنوبية\", korea: \"كوريا الجنوبية\", kr: \"كوريا الجنوبية\", india: \"الهند\", in: \"الهند\", pakistan: \"باكستان\",\n  thailand: \"تايلاند\", th: \"تايلاند\", vietnam: \"فيتنام\", \"viet nam\": \"فيتنام\", vn: \"فيتنام\", malaysia: \"ماليزيا\", indonesia: \"إندونيسيا\",\n  singapore: \"سنغافورة\", philippines: \"الفلبين\", turkey: \"تركيا\", \"türkiye\": \"تركيا\", turkiye: \"تركيا\", tr: \"تركيا\", iran: \"إيران\",\n  germany: \"ألمانيا\", de: \"ألمانيا\", france: \"فرنسا\", fr: \"فرنسا\", italy: \"إيطاليا\", it: \"إيطاليا\", spain: \"إسبانيا\", es: \"إسبانيا\",\n  portugal: \"البرتغال\", netherlands: \"هولندا\", nl: \"هولندا\", belgium: \"بلجيكا\", be: \"بلجيكا\", poland: \"بولندا\", pl: \"بولندا\",\n  sweden: \"السويد\", se: \"السويد\", austria: \"النمسا\", switzerland: \"سويسرا\", \"czech republic\": \"التشيك\", czechia: \"التشيك\",\n  hungary: \"المجر\", romania: \"رومانيا\", russia: \"روسيا\", \"united kingdom\": \"المملكة المتحدة\", uk: \"المملكة المتحدة\", gb: \"المملكة المتحدة\",\n  \"united states\": \"الولايات المتحدة\", \"united states of america\": \"الولايات المتحدة\", usa: \"الولايات المتحدة\", us: \"الولايات المتحدة\",\n  canada: \"كندا\", mexico: \"المكسيك\", brazil: \"البرازيل\", argentina: \"الأرجنتين\", \"south africa\": \"جنوب أفريقيا\", australia: \"أستراليا\",\n};\n\n/** The Arabic name for a country written in English (or its code); null when it is not in the list. \"China Warehouse\" counts as China. */\nexport function arabicCountryName(name: string | null | undefined): string | null {\n  const key = (name ?? \"\").trim().toLowerCase().replace(/\\s+warehouse$/, \"\").replace(/\\s+/g, \" \");\n  return AR[key] ?? null;\n}\n\n/** The country as the buyer reads it: Arabic site = the admin's Arabic name, else the list above, else the English one; English site = English. */\nexport function countryNameFor(lang: string, name: string | null | undefined, nameAr?: string | null): string {\n  const en = (name ?? \"\").trim();\n  if (lang !== \"ar\") return en;\n  return (nameAr ?? \"\").trim() || arabicCountryName(en) || en;\n}\n"}], "replaced": [], "anchored": [{"file": "apps/web-storefront/lib/countryFlags.ts", "what": "more countries recognised for a flag", "done": "patch-ships-from-arabic-flag", "pairs": [["export type FlagCode = \"CN\" | \"JP\" | \"DE\" | \"FR\" | \"IT\" | \"AE\" | \"TR\" | \"VN\" | \"TH\" | \"IN\" | \"US\" | \"GB\";", "export type FlagCode = \"CN\" | \"JP\" | \"DE\" | \"FR\" | \"IT\" | \"AE\" | \"TR\" | \"VN\" | \"TH\" | \"IN\" | \"US\" | \"GB\"\n  | \"SA\" | \"KW\" | \"QA\" | \"BH\" | \"OM\" | \"JO\" | \"EG\" | \"KR\" | \"ES\" | \"NL\" | \"BE\" | \"PL\" | \"SE\";      // patch-ships-from-arabic-flag: + the Gulf, Jordan, Egypt, Korea and more of Europe", false], ["  [\"GB\", /\\bunited kingdom\\b|\\bgreat britain\\b|\\bengland\\b|المملكة المتحدة|بريطانيا/i],\n];", "  [\"GB\", /\\bunited kingdom\\b|\\bgreat britain\\b|\\bengland\\b|المملكة المتحدة|بريطانيا/i],\n  // patch-ships-from-arabic-flag\n  [\"SA\", /\\bsaudi arabia\\b|\\bksa\\b|\\bsaudi\\b|السعودية/i],\n  [\"KW\", /\\bkuwait\\b|الكويت/i],\n  [\"QA\", /\\bqatar\\b|قطر/i],\n  [\"BH\", /\\bbahrain\\b|البحرين/i],\n  [\"OM\", /\\boman\\b|عمان|عُمان/i],\n  [\"JO\", /\\bjordan\\b|الأردن|الاردن/i],\n  [\"EG\", /\\begypt\\b|مصر/i],\n  [\"KR\", /\\bsouth korea\\b|\\bkorea\\b|كوريا/i],\n  [\"ES\", /\\bspain\\b|إسبانيا|اسبانيا/i],\n  [\"NL\", /\\bnetherlands\\b|\\bholland\\b|هولندا/i],\n  [\"BE\", /\\bbelgium\\b|بلجيكا/i],\n  [\"PL\", /\\bpoland\\b|بولندا/i],\n  [\"SE\", /\\bsweden\\b|السويد/i],\n];", false]]}, {"file": "apps/web-storefront/components/CountryFlag.tsx", "what": "13 more flags (Saudi Arabia, the Gulf, ...)", "done": "patch-ships-from-arabic-flag", "pairs": [["  GB: (<><rect width=\"30\" height=\"20\" fill=\"#012169\" /><path d=\"M0 0L30 20M30 0L0 20\" stroke=\"#fff\" strokeWidth=\"3.4\" /><path d=\"M0 0L30 20M30 0L0 20\" stroke=\"#c8102e\" strokeWidth=\"1.2\" /><path d=\"M15 0V20M0 10H30\" stroke=\"#fff\" strokeWidth=\"5.6\" /><path d=\"M15 0V20M0 10H30\" stroke=\"#c8102e\" strokeWidth=\"3.2\" /></>),\n};", "  GB: (<><rect width=\"30\" height=\"20\" fill=\"#012169\" /><path d=\"M0 0L30 20M30 0L0 20\" stroke=\"#fff\" strokeWidth=\"3.4\" /><path d=\"M0 0L30 20M30 0L0 20\" stroke=\"#c8102e\" strokeWidth=\"1.2\" /><path d=\"M15 0V20M0 10H30\" stroke=\"#fff\" strokeWidth=\"5.6\" /><path d=\"M15 0V20M0 10H30\" stroke=\"#c8102e\" strokeWidth=\"3.2\" /></>),\n  // patch-ships-from-arabic-flag: more flags, each a simple shape in its official colours\n  SA: (<><rect width=\"30\" height=\"20\" fill=\"#006c35\" /><path d=\"M8 7.2q1.2-1.4 2.4 0t2.4 0 2.4 0 2.4 0 2.4 0 2.4 0\" fill=\"none\" stroke=\"#fff\" strokeWidth=\"1.1\" /><path d=\"M8.5 13h12.5l1.5-.9\" fill=\"none\" stroke=\"#fff\" strokeWidth=\"1\" /><rect x=\"9.6\" y=\"12.3\" width=\"0.8\" height=\"1.6\" fill=\"#fff\" /></>),\n  KW: (<><rect width=\"30\" height=\"20\" fill=\"#fff\" /><rect width=\"30\" height=\"6.67\" fill=\"#007a3d\" /><rect y=\"13.33\" width=\"30\" height=\"6.67\" fill=\"#ce1126\" /><path d=\"M0 0L7.5 6.67V13.33L0 20Z\" fill=\"#000\" /></>),\n  QA: (<><rect width=\"30\" height=\"20\" fill=\"#8a1538\" /><path d=\"M0 0H8.5L11 1.11L8.5 2.22L11 3.33L8.5 4.44L11 5.56L8.5 6.67L11 7.78L8.5 8.89L11 10L8.5 11.11L11 12.22L8.5 13.33L11 14.44L8.5 15.56L11 16.67L8.5 17.78L11 18.89L8.5 20H0Z\" fill=\"#fff\" /></>),\n  BH: (<><rect width=\"30\" height=\"20\" fill=\"#ce1126\" /><path d=\"M0 0H7.5L10.5 2L7.5 4L10.5 6L7.5 8L10.5 10L7.5 12L10.5 14L7.5 16L10.5 18L7.5 20H0Z\" fill=\"#fff\" /></>),\n  OM: (<><rect width=\"30\" height=\"20\" fill=\"#db161b\" /><rect x=\"7.5\" width=\"22.5\" height=\"6.67\" fill=\"#fff\" /><rect x=\"7.5\" y=\"13.33\" width=\"22.5\" height=\"6.67\" fill=\"#008000\" /></>),\n  JO: (<><rect width=\"30\" height=\"20\" fill=\"#fff\" /><rect width=\"30\" height=\"6.67\" fill=\"#000\" /><rect y=\"13.33\" width=\"30\" height=\"6.67\" fill=\"#007a3d\" /><path d=\"M0 0L15 10L0 20Z\" fill=\"#ce1126\" /><circle cx=\"5\" cy=\"10\" r=\"1.3\" fill=\"#fff\" /></>),\n  EG: (<><rect width=\"30\" height=\"20\" fill=\"#fff\" /><rect width=\"30\" height=\"6.67\" fill=\"#ce1126\" /><rect y=\"13.33\" width=\"30\" height=\"6.67\" fill=\"#000\" /><rect x=\"13.6\" y=\"7.6\" width=\"2.8\" height=\"4.8\" rx=\"0.6\" fill=\"#c09300\" /></>),\n  KR: (<><rect width=\"30\" height=\"20\" fill=\"#fff\" /><circle cx=\"15\" cy=\"10\" r=\"5\" fill=\"#0047a0\" /><path d=\"M10 10a5 5 0 0 1 10 0a2.5 2.5 0 0 1-5 0a2.5 2.5 0 0 0-5 0Z\" fill=\"#cd2e3a\" /><g stroke=\"#000\" strokeWidth=\"1\"><path d=\"M4 4l2.5-1.8M4.6 4.9l2.5-1.8M5.2 5.8l2.5-1.8\" /><path d=\"M22.3 14l2.5 1.8M22.9 13.1l2.5 1.8M23.5 12.2l2.5 1.8\" /><path d=\"M4 16l2.5 1.8M4.6 15.1l2.5 1.8M5.2 14.2l2.5 1.8\" /><path d=\"M22.3 6l2.5-1.8M22.9 6.9l2.5-1.8M23.5 7.8l2.5-1.8\" /></g></>),\n  ES: (<><rect width=\"30\" height=\"20\" fill=\"#aa151b\" /><rect y=\"5\" width=\"30\" height=\"10\" fill=\"#f1bf00\" /></>),\n  NL: (<><rect width=\"30\" height=\"20\" fill=\"#fff\" /><rect width=\"30\" height=\"6.67\" fill=\"#ae1c28\" /><rect y=\"13.33\" width=\"30\" height=\"6.67\" fill=\"#21468b\" /></>),\n  BE: (<><rect width=\"30\" height=\"20\" fill=\"#fdda24\" /><rect width=\"10\" height=\"20\" fill=\"#000\" /><rect x=\"20\" width=\"10\" height=\"20\" fill=\"#ef3340\" /></>),\n  PL: (<><rect width=\"30\" height=\"20\" fill=\"#fff\" /><rect y=\"10\" width=\"30\" height=\"10\" fill=\"#dc143c\" /></>),\n  SE: (<><rect width=\"30\" height=\"20\" fill=\"#006aa7\" /><rect x=\"9\" width=\"3.5\" height=\"20\" fill=\"#fecc00\" /><rect y=\"8.25\" width=\"30\" height=\"3.5\" fill=\"#fecc00\" /></>),\n};", false]]}, {"file": "apps/web-storefront/components/SellerSignals.tsx", "what": "Ships from: the country in Arabic on the Arabic site", "done": "patch-ships-from-arabic-flag", "pairs": [["import { pickName, t, type Lang } from \"@/lib/i18n\";", "import { t, type Lang } from \"@/lib/i18n\";", false], ["import { flagCodeFor } from \"@/lib/countryFlags\";\n", "import { flagCodeFor } from \"@/lib/countryFlags\";\nimport { countryNameFor } from \"@/lib/countryNames\";      // patch-ships-from-arabic-flag\n", false], ["{t(lang, \"ships_from_warehouse\", { country: pickName(lang, shipsFromCountry, shipsFromCountryAr) })}", "{t(lang, \"ships_from_warehouse\", { country: countryNameFor(lang, shipsFromCountry, shipsFromCountryAr) })}      {/* patch-ships-from-arabic-flag: all Arabic on the Arabic site */}", false]]}, {"file": "apps/web-storefront/app/compare/page.tsx", "find": "export default async function ComparePage(", "findIn": "apps/web-storefront/app", "findName": "page.tsx", "what": "compare page: Ships from in Arabic", "done": "patch-ships-from-arabic-flag", "pairs": [["import { pickName, t, type Lang } from \"@/lib/i18n\";", "import { t, type Lang } from \"@/lib/i18n\";", false], ["import { deliveryDateLabel } from \"@/lib/delivery\";\n", "import { deliveryDateLabel } from \"@/lib/delivery\";\nimport { countryNameFor } from \"@/lib/countryNames\";      // patch-ships-from-arabic-flag\n", false], ["(p.shipsFromCountry ? pickName(lang, p.shipsFromCountry, p.shipsFromCountryAr) : dash)", "(p.shipsFromCountry ? countryNameFor(lang, p.shipsFromCountry, p.shipsFromCountryAr) : dash)", false]]}]};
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

// patch-ships-from-arabic-flag: a page that is not where expected is looked for by its name and what it contains
for (const e of DATA.anchored) {
  if (!e.find || fs.existsSync(path.join(root, e.file))) continue;
  const walk = (dir) => { let out = []; for (const d of fs.readdirSync(dir, { withFileTypes: true })) { if (['node_modules', '.next'].includes(d.name)) continue; const p = path.join(dir, d.name); if (d.isDirectory()) out = out.concat(walk(p)); else if (d.name === e.findName) out.push(p); } return out; };
  const base = path.join(root, e.findIn);
  const hits = fs.existsSync(base) ? walk(base).filter((p) => { const t = fs.readFileSync(p, 'utf8'); return t.includes(e.find) || t.includes(e.done); }) : [];
  if (hits.length === 1) e.file = path.relative(root, hits[0]).split(path.sep).join('/');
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-ships-from-arabic-flag`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\web-storefront, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
