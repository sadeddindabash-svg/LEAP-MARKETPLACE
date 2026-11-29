#!/usr/bin/env node
/**
 * Supplier portal, the application banner (until Leap approves the supplier): its buttons now open the right place.
 *  - "Payout account > Add" opened Settings, which has no payout account (it is on Finance), and did nothing when Settings was open:
 *    it now opens Finance and brings the payout account card into view (the form is open when none is saved yet).
 *  - "Company details > Fill in" opens Settings on the "Verification documents" tab.
 *   node scripts/patch-banner-links.js            dry run
 *   node scripts/patch-banner-links.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/ApplicationBanner.jsx", "what": "the steps open the documents tab and the payout account", "done": "patch-banner-links", "pairs": [["note: docs ? c.sent(docs.sent, docs.required) : null, go: \"settings\", label: c.fill },", "note: docs ? c.sent(docs.sent, docs.required) : null, go: \"settings:verification\", label: c.fill },      // patch-banner-links: the documents tab", false], ["{ done: Boolean(app && app.hasPayoutMethod), go: \"settings\", label: c.add },", "{ done: Boolean(app && app.hasPayoutMethod), go: \"finance:payout\", label: c.add },      // patch-banner-links: the payout account is on Finance", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "banner links: documents tab, payout account on Finance", "done": "patch-banner-links", "pairs": [["\n  let content;\n  if (openOrder) content", "\n  // patch-banner-links: the application banner's buttons open the right place (\"settings:verification\" = the documents tab, \"finance:payout\" =\n  // the payout account card on Finance), also when that page is already open\n  const [bannerGo, setBannerGo] = useState({ n: 0, sub: null });\n  const goFromBanner = (target) => {\n    const [to, sub] = String(target).split(\":\");\n    setOpenOrder(null);\n    setBannerGo((g) => ({ n: g.n + 1, sub: sub || null }));\n    setPage(to);\n  };\n\n  let content;\n  if (openOrder) content", false], ["  else if (page === \"finance\") content = <FinancePage />;", "  else if (page === \"finance\") content = <FinancePage key={`finance-${bannerGo.n}`} focusPayout={bannerGo.sub === \"payout\"} />;", false], ["  else if (page === \"settings\") content = <SettingsPage />;", "  else if (page === \"settings\") content = <SettingsPage key={`settings-${bannerGo.n}`} startTab={bannerGo.sub === \"verification\" ? \"verification\" : null} />;", false], ["<ApplicationBanner status={profile.verificationStatus} onGo={setPage} />", "<ApplicationBanner status={profile.verificationStatus} onGo={goFromBanner} />", false], ["function SettingsPage() {", "function SettingsPage({ startTab = null } = {}) {", false], ["  const [tab, setTab] = useState(\"company\");", "  const [tab, setTab] = useState(startTab || \"company\");      // patch-banner-links: opened on the documents tab from the banner", false], ["function FinancePage() {", "function FinancePage({ focusPayout = false } = {}) {", false], ["  useAutoRefresh(() => fetchMyFinance(getStoredToken()).then(setIfChanged(setFinance)));\n", "  useAutoRefresh(() => fetchMyFinance(getStoredToken()).then(setIfChanged(setFinance)));\n  // patch-banner-links: opened from the banner's \"Payout account\" step: the payout account card is brought into view once the page has loaded\n  useEffect(() => {\n    if (!focusPayout || finance === undefined || payoutMethod === undefined) return;\n    const row = document.querySelector('[data-testid=\"finance-payouts-row\"]');\n    if (row) row.scrollIntoView({ behavior: \"smooth\", block: \"center\" });\n  }, [focusPayout, finance, payoutMethod]);\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-banner-links`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
