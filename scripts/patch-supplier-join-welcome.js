#!/usr/bin/env node
/* patch-supplier-join-welcome: supplier.leapautoparts.com/?join=1 (the invitation QR code) shows LEAP's greeting first (Chinese, English with the
 *   language button), then "Sign up now" opens the sign-up page and "I already have an account" opens the login page.
 *   node scripts/patch-supplier-join-welcome.js            dry run
 *   node scripts/patch-supplier-join-welcome.js --write    applies it
 */
const DATA = {"created": [{"file": "apps/supplier-portal/src/JoinWelcome.jsx", "what": "the welcome page after the invitation QR code (?join=1)", "text": "// patch-supplier-join-welcome: the page a supplier sees after scanning the invitation QR code (supplier.leapautoparts.com/?join=1):\n// LEAP's greeting first, then \"Sign up\" (the sign-up page) or \"I already have an account\" (the login page).\n// Chinese first; English with the language button. No outside fonts, images or services (works in China and inside WeChat).\nimport React from \"react\";\nimport { useLang } from \"./langContext\";\n\nconst NAVY = \"#0B3146\", DEEP = \"#07202F\", SOFT = \"#1F5574\", GOLD = \"#F9B317\", INK = \"#14171C\", MUTED = \"#636B78\";\nconst TEXT = {\n  zh: {\n    title1: \"诚邀您成为\", title2: \"创始供应商\",\n    hello: \"您好！\",\n    body: [\n      [\"LEAP Auto Parts\", true], [\" 是面向全球市场的中国汽车配件平台，覆盖长安、哈弗、奇瑞/捷途、名爵、吉利等 \", false], [\"50多个汽车品牌\", true],\n      [\"。您只需在平台上架产品，并把货送到我们在\", false], [\"中国广州的仓库\", true], [\"；出口、质检、运输、收款和退货都由我们负责。\", false],\n      [\"前30家供应商\", true], [\"可享受“创始供应商”待遇。注册只需10分钟。\", false],\n    ],\n    brands: [\"长安\", \"哈弗\", \"奇瑞/捷途\", \"名爵\", \"吉利\", \"50+ 品牌\"],\n    steps: [[\"上架产品\", \"在平台上添加您的配件\"], [\"送货到广州仓库\", \"订单确认后送到我们的仓库\"], [\"其余由我们负责\", \"出口、质检、运输、收款和退货\"]],\n    signUp: \"立即注册（10分钟）\", login: \"已有账号？登录\",\n  },\n  en: {\n    title1: \"Become a\", title2: \"founding supplier\",\n    hello: \"Hello! \",\n    body: [\n      [\"LEAP Auto Parts\", true], [\" is a Chinese auto parts platform for the global market, covering \", false], [\"more than 50 car brands\", true],\n      [\", including Changan, Haval, Chery/Jetour, MG and Geely. You list your parts and deliver them to our \", false], [\"warehouse in Guangzhou, China\", true],\n      [\"; we handle export, inspection, shipping, payment and returns. \", false], [\"The first 30 suppliers\", true], [\" get founding-supplier terms. Sign-up takes only 10 minutes.\", false],\n    ],\n    brands: [\"Changan\", \"Haval\", \"Chery/Jetour\", \"MG\", \"Geely\", \"50+ brands\"],\n    steps: [[\"List your parts\", \"Add your parts on the platform\"], [\"Deliver to Guangzhou\", \"Bring each order to our warehouse\"], [\"We do the rest\", \"Export, inspection, shipping, payment, returns\"]],\n    signUp: \"Sign up now (10 minutes)\", login: \"I already have an account\",\n  },\n};\n\nexport default function JoinWelcome({ onSignUp, onLogin }) {\n  const { lang, toggle, setLang } = useLang();\n  const flip = () => { if (setLang) setLang(lang === \"zh\" ? \"en\" : \"zh\"); else toggle(); };\n  const t = lang === \"zh\" ? TEXT.zh : TEXT.en;\n  const font = { fontFamily: lang === \"zh\" ? \"'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif\" : \"'Inter', system-ui, sans-serif\" };\n  return (\n    <div data-testid=\"join-welcome\" style={{ ...font, minHeight: \"100vh\", background: \"#F4F6F8\", color: INK }}>\n      <div style={{ background: `linear-gradient(135deg, ${DEEP} 0%, ${NAVY} 55%, ${SOFT} 100%)`, color: \"#fff\", padding: \"28px 22px 86px\", position: \"relative\", overflow: \"hidden\" }}>\n        <div style={{ maxWidth: 560, margin: \"0 auto\", position: \"relative\" }}>\n          <div style={{ display: \"flex\", alignItems: \"center\", justifyContent: \"space-between\", gap: 12 }}>\n            <span style={{ fontSize: 14, fontWeight: 900, letterSpacing: \"0.16em\", color: GOLD }}>LEAP AUTO PARTS</span>\n            <button type=\"button\" onClick={flip} data-testid=\"join-lang\" style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 999, border: \"1px solid rgba(255,255,255,0.3)\", background: \"rgba(255,255,255,0.08)\", color: \"#fff\", fontSize: 13, fontWeight: 700, cursor: \"pointer\" }}>{lang === \"zh\" ? \"English\" : \"中文\"}</button>\n          </div>\n          <h1 style={{ fontSize: 34, lineHeight: 1.2, fontWeight: 900, margin: \"22px 0 0\" }}>{t.title1}<br /><span style={{ color: GOLD }}>{t.title2}</span></h1>\n        </div>\n      </div>\n      <div style={{ maxWidth: 560, margin: \"-62px auto 0\", padding: \"0 16px 32px\", position: \"relative\" }}>\n        <div style={{ background: \"#fff\", borderRadius: 20, padding: \"22px 20px\", boxShadow: \"0 14px 36px rgba(11,49,70,0.14)\" }}>\n          <p style={{ fontSize: 16, lineHeight: 1.8, margin: 0 }}>\n            <b>{t.hello}</b>{t.body.map(([s, strong], i) => (strong ? <b key={i} style={{ color: NAVY }}>{s}</b> : <span key={i}>{s}</span>))}\n          </p>\n          <div style={{ display: \"flex\", flexWrap: \"wrap\", gap: 8, marginTop: 16 }}>\n            {t.brands.map((b, i) => <span key={b} style={{ fontSize: 13, fontWeight: 700, borderRadius: 999, padding: \"5px 12px\", background: i === t.brands.length - 1 ? GOLD : NAVY, color: i === t.brands.length - 1 ? NAVY : \"#fff\" }}>{b}</span>)}\n          </div>\n        </div>\n        <div style={{ display: \"flex\", flexDirection: \"column\", gap: 10, marginTop: 16 }}>\n          {t.steps.map(([h, s], i) => (\n            <div key={h} style={{ display: \"flex\", alignItems: \"center\", gap: 14, background: \"#fff\", borderRadius: 16, padding: \"14px 16px\", boxShadow: \"0 4px 12px rgba(11,49,70,0.06)\" }}>\n              <span style={{ width: 36, height: 36, borderRadius: \"50%\", background: GOLD, color: NAVY, fontWeight: 900, fontSize: 17, display: \"grid\", placeItems: \"center\", flex: \"none\" }}>{i + 1}</span>\n              <span><b style={{ display: \"block\", fontSize: 15.5, color: NAVY }}>{h}</b><span style={{ display: \"block\", fontSize: 13, color: MUTED, marginTop: 2 }}>{s}</span></span>\n            </div>\n          ))}\n        </div>\n        <button type=\"button\" data-testid=\"join-signup\" onClick={onSignUp}\n          style={{ ...font, width: \"100%\", height: 54, marginTop: 22, borderRadius: 14, border: \"none\", background: GOLD, color: NAVY, fontSize: 17, fontWeight: 900, cursor: \"pointer\", boxShadow: \"0 6px 16px rgba(249,179,23,0.35)\" }}>{t.signUp}</button>\n        <button type=\"button\" data-testid=\"join-login\" onClick={onLogin}\n          style={{ ...font, width: \"100%\", height: 48, marginTop: 10, borderRadius: 14, border: `1.5px solid ${NAVY}`, background: \"transparent\", color: NAVY, fontSize: 15, fontWeight: 800, cursor: \"pointer\" }}>{t.login}</button>\n        <div style={{ textAlign: \"center\", fontSize: 12.5, color: MUTED, marginTop: 18 }}>supplier.leapautoparts.com</div>\n      </div>\n    </div>\n  );\n}\n"}], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/LoginPage.jsx", "what": "?join=1 shows the welcome page first", "done": "patch-supplier-join-welcome", "pairs": [["import SignUp from \"./SignUp\";      // patch-supplier-signup", "import SignUp from \"./SignUp\";      // patch-supplier-signup\nimport JoinWelcome from \"./JoinWelcome\";      // patch-supplier-join-welcome", false], ["  const [note, setNote] = useState(null);\n", "  const [note, setNote] = useState(null);\n  const [joinWelcome, setJoinWelcome] = useState(() => { try { return /[?&]join=1\\b/.test(window.location.search); } catch { return false; } });      // patch-supplier-join-welcome: ?join=1 (the invitation QR code)\n", false], ["  // patch-supplier-signup: the sign-up page (or only its email code step); back here with the email filled in once it is confirmed\n  if (signUp) {", "  // patch-supplier-join-welcome: the invitation QR code opens LEAP's greeting first, then Sign up or Log in\n  if (joinWelcome) {\n    return <JoinWelcome onSignUp={() => { setJoinWelcome(false); setSignUp({ codeFor: null }); }} onLogin={() => setJoinWelcome(false)} />;\n  }\n\n  // patch-supplier-signup: the sign-up page (or only its email code step); back here with the email filled in once it is confirmed\n  if (signUp) {", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-join-welcome`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal, push and deploy.");
