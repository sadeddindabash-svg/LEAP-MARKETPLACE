#!/usr/bin/env node
/* patch-readable-lists: supplier portal
 *   - Overview: the Today / Last 7 days / Last month menu is our own small list (white, dark navy text, the chosen one light gold with a tick)
 *   - Orders > Export: the window opens above the page, so its preview keeps dark text on white rows (no empty-looking rows)
 *   - Opportunities: the top box's title is just "Opportunities" with an "i"; no count line; no "Sorted by demand" row (the cars start right under)
 *   Needs patch-orders-export. Supplier portal only: push and deploy.
 *   node scripts/patch-readable-lists.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-readable-lists";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "}\nfunction RangeSelect({ value, onChange, lang, testId }) {\n  return (\n    <label style={{ position: \"relative\", display: \"inline-flex\", flexShrink: 0 }}>\n      <select data-testid={testId} value={value} onChange={(e) => onChange(e.target.value)} aria-label={tx(lang, \"时间范围\", \"Time range\")}\n        style={{ appearance: \"none\", WebkitAppearance: \"none\", background: \"rgba(255,255,255,0.1)\", color: \"#fff\", border: \"1px solid rgba(255,255,255,0.25)\", borderRadius: 8, padding: \"5px 28px 5px 10px\", fontSize: 12.5, fontWeight: 700, cursor: \"pointer\", fontFamily: \"inherit\" }}>\n        {RANGES.map((k) => <option key={k} value={k} style={{ color: \"#14171C\" }}>{rangeName(lang, k)}</option>)}\n      </select>\n      <span aria-hidden=\"true\" style={{ position: \"absolute\", insetInlineEnd: 10, top: \"50%\", transform: \"translateY(-52%)\", color: \"#F9B317\", fontSize: 12, pointerEvents: \"none\" }}>▾</span>\n    </label>\n  );",
"new": "}\n// patch-readable-lists: our own small list (white, dark navy text, the chosen one light gold with a tick): the browser's own list took the navy page's white text\nfunction RangeSelect({ value, onChange, lang, testId }) {\n  const [open, setOpen] = useState(false);\n  const boxRef = useRef(null);\n  useEffect(() => {\n    if (!open) return undefined;\n    const away = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };\n    const esc = (e) => { if (e.key === \"Escape\") setOpen(false); };\n    document.addEventListener(\"mousedown\", away);\n    document.addEventListener(\"keydown\", esc);\n    return () => { document.removeEventListener(\"mousedown\", away); document.removeEventListener(\"keydown\", esc); };\n  }, [open]);\n  return (\n    <span ref={boxRef} style={{ position: \"relative\", display: \"inline-flex\", flexShrink: 0 }}>\n      <button type=\"button\" data-testid={testId} aria-haspopup=\"listbox\" aria-expanded={open} aria-label={tx(lang, \"时间范围\", \"Time range\")} onClick={() => setOpen((x) => !x)}\n        style={{ display: \"inline-flex\", alignItems: \"center\", gap: 8, background: \"rgba(255,255,255,0.1)\", color: \"#fff\", border: \"1px solid rgba(255,255,255,0.25)\", borderRadius: 8, padding: \"5px 10px\", fontSize: 12.5, fontWeight: 700, cursor: \"pointer\", fontFamily: \"inherit\" }}>\n        {rangeName(lang, value)}<span aria-hidden=\"true\" style={{ color: \"#F9B317\", fontSize: 12 }}>▾</span>\n      </button>\n      {open && (\n        <span role=\"listbox\" style={{ position: \"absolute\", top: \"calc(100% + 6px)\", insetInlineEnd: 0, minWidth: 170, background: \"#FFFFFF\", borderRadius: 10, boxShadow: \"0 12px 26px -8px rgba(0,0,0,0.45)\", padding: 5, zIndex: 20, display: \"flex\", flexDirection: \"column\" }}>\n          {RANGES.map((k) => (\n            <button key={k} type=\"button\" role=\"option\" aria-selected={k === value} data-testid={`${testId}-${k}`} onClick={() => { onChange(k); setOpen(false); }}\n              style={{ display: \"flex\", justifyContent: \"space-between\", alignItems: \"center\", gap: 10, padding: \"8px 10px\", borderRadius: 7, border: \"none\", background: k === value ? \"#FDF1D3\" : \"#FFFFFF\", color: \"#0B3146\", fontSize: 13.5, fontWeight: k === value ? 800 : 600, cursor: \"pointer\", fontFamily: \"inherit\", textAlign: \"start\", whiteSpace: \"nowrap\" }}>\n              {rangeName(lang, k)}{k === value && <span aria-hidden=\"true\" style={{ color: \"#B07D00\" }}>✓</span>}\n            </button>\n          ))}\n        </span>\n      )}\n    </span>\n  );"
},
{
"old": "  const th = { textAlign: \"start\", padding: \"7px 8px\", background: \"#E8F1EA\", color: \"#1D4D2B\", border: \"1px solid #CFDCD2\", fontWeight: 800, whiteSpace: \"nowrap\" };\n  const td = { padding: \"6px 8px\", border: `1px solid ${C.line}`, whiteSpace: \"nowrap\" };\n  return (\n    <div data-testid=\"orders-export-dialog\" role=\"dialog\" aria-modal=\"true\" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}",
"new": "  const th = { textAlign: \"start\", padding: \"7px 8px\", background: \"#E8F1EA\", color: \"#1D4D2B\", border: \"1px solid #CFDCD2\", fontWeight: 800, whiteSpace: \"nowrap\" };\n  const td = { padding: \"6px 8px\", border: \"1px solid #E3E8EC\", whiteSpace: \"nowrap\", color: \"#0B3146\", background: \"#FFFFFF\" };      // patch-readable-lists\n  return createPortal(      // patch-readable-lists: above the page (outside the navy list, whose white text reached the preview)\n    <div data-testid=\"orders-export-dialog\" role=\"dialog\" aria-modal=\"true\" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}"
},
{
"old": "            ⬇ {busy ? tx(lang, \"导出中…\", \"Exporting…\") : tx(lang, `导出 ${picked.length} 个订单`, `Export ${picked.length} orders`)}\n          </button>\n        </div>\n      </div>\n    </div>\n  );\n}\n\nfunction OrdersPage({ onOpen }) {",
"new": "            ⬇ {busy ? tx(lang, \"导出中…\", \"Exporting…\") : tx(lang, `导出 ${picked.length} 个订单`, `Export ${picked.length} orders`)}\n          </button>\n        </div>\n      </div>\n    </div>,\n    document.body\n  );\n}\n\nfunction OrdersPage({ onOpen }) {"
}
]
},
{
"path": "apps/supplier-portal/src/OpportunitiesPage.jsx",
"edits": [
{
"old": "      <div style={{ flex: \"1 1 420px\", minWidth: 0 }}>\n      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: \"0.08em\", textTransform: \"uppercase\", color: C.signal }}>{say(lang, \"机会 · 您的主营品牌\", \"Opportunities · your main brands\", \"Fırsatlar · ana markalarınız\", \"فرص · ماركاتك الرئيسية\")}</div>\n      <div style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.25, marginTop: 4 }}>\n        {t.models === 0 ? say(lang, \"您的品牌目前没有空缺：每个车型都有供应商。\", \"No gaps in your brands right now: every model has suppliers.\", \"Markalarınızda şu an boşluk yok: her modelin tedarikçisi var.\", \"لا توجد فجوات في ماركاتك الآن: لكل موديل موردون.\")\n          : say(lang, `您的品牌中有 ${t.models} 个车型需要更多配件`, `${t.models} models in your brands need more parts on Leap`, `Markalarınızda ${t.models} model için Leap'te daha fazla parça gerekiyor`, `${t.models} موديلاً في ماركاتك تحتاج قطعاً أكثر على Leap`)}\n      </div>\n      <div data-opp-who=\"\" style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 8, display: \"flex\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }}>      {/* patch-tab-names-brand-logos */}\n        <span data-opp-cap=\"\">{say(lang, \"根据您的主营品牌：\", \"Based on your main brands: \", \"Ana markalarınıza göre: \", \"بناءً على ماركاتك الرئيسية: \")}</span><span data-opp-tiles=\"\" style={{ display: \"contents\" }}><MainBrandLogos data={data} /></span>\n        {data.unmatched.length > 0 && <span> · {say(lang, `未在 Leap 车型库中找到：${data.unmatched.join(\"、\")}`, `not in Leap's vehicle list: ${data.unmatched.join(\", \")}`, `Leap araç listesinde yok: ${data.unmatched.join(\", \")}`, `غير موجودة في قائمة سيارات Leap: ${data.unmatched.join(\"، \")}`)}</span>}",
"new": "      <div style={{ flex: \"1 1 420px\", minWidth: 0 }}>\n      {/* patch-readable-lists: just \"Opportunities\" (the same as the other boxes' titles) with an \"i\"; no count line */}\n      <div style={{ display: \"flex\", alignItems: \"center\", gap: 8, fontSize: 15, fontWeight: 800 }}>\n        {say(lang, \"商机\", \"Opportunities\", \"Fırsatlar\", \"الفرص\")}\n        <InfoTip dark testId=\"opportunities-info\" text={say(lang, \"您主营品牌中需要更多配件的车型：暂无供应商、配件很少或缺少类别。买家最需要的车型排在前面。点“添加配件”即可为该车型添加配件。\", \"Car models in your main brands that need more parts on Leap: no supplier yet, only a few parts, or missing categories. The cars buyers want most come first. “+ Add parts” adds parts for that car.\", \"Ana markalarınızda Leap'te daha fazla parçaya ihtiyaç duyan araç modelleri: henüz tedarikçi yok, az parça veya eksik kategoriler. Alıcıların en çok istediği araçlar önce gelir. “+ Parça ekle” o araç için parça ekler.\", \"موديلات السيارات في ماركاتك الرئيسية التي تحتاج إلى قطع أكثر على Leap: لا مورّد بعد، أو قطع قليلة، أو فئات ناقصة. السيارات الأكثر طلبًا أولًا. «+ أضف قطعًا» يضيف قطعًا لتلك السيارة.\")} />\n      </div>\n      <div data-opp-who=\"\" style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 10, display: \"flex\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }}>      {/* patch-tab-names-brand-logos */}\n        <span data-opp-cap=\"\">{say(lang, \"您的主营品牌：\", \"Your main brands: \", \"Ana markalarınız: \", \"ماركاتك الرئيسية: \")}</span><span data-opp-tiles=\"\" style={{ display: \"contents\" }}><MainBrandLogos data={data} /></span>\n        {data.unmatched.length > 0 && <span> · {say(lang, `未在 Leap 车型库中找到：${data.unmatched.join(\"、\")}`, `not in Leap's vehicle list: ${data.unmatched.join(\", \")}`, `Leap araç listesinde yok: ${data.unmatched.join(\", \")}`, `غير موجودة في قائمة سيارات Leap: ${data.unmatched.join(\"، \")}`)}</span>}"
},
{
"old": "      {bonusBox}\n      <div style={{ display: \"flex\", gap: 6, flexWrap: \"wrap\", alignItems: \"center\" }}>\n        {/* patch-opp-tidy: no All / Leap is hiring / No supplier yet / Few parts / Missing categories buttons: every car shows */}\n        <span style={{ marginInlineStart: \"auto\", fontSize: 12, color: C.muted }}>{say(lang, \"按需求排序\", \"Sorted by demand\", \"Talebe göre sıralı\", \"مرتبة حسب الطلب\")}</span>{/* patch-remove-change-brands-2: no \"Change main brands\" link here */}\n      </div>\n      {data.brands.map((b) => {",
"new": "      {bonusBox}\n      {/* patch-readable-lists: no \"Sorted by demand\" row: the cars start right under the box */}\n      {data.brands.map((b) => {"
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
