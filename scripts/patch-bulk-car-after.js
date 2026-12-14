#!/usr/bin/env node
/* patch-bulk-car-after: Add bulk products no longer starts with "Vehicle this batch is for". Apply AFTER patch-bulk-stock-shown.
 *   - Step 1 is "Upload the file": each row's car comes from its Brand, Model and From / To years in the sheet.
 *   - After the import, only if some rows have no car: a yellow box "3 rows have no car in the file: choose their car" (rows listed) with
 *     brand, model, year and versions; those rows show "From the choice above: …" (or "Choose the car above"). The "already yours" check
 *     for those rows runs once their car is chosen. When every row has its own car, no car is asked at all.
 *   - Adding one product is unchanged. Only apps/supplier-portal/src/App.jsx changes. No server change.
 *   node scripts/patch-bulk-car-after.js            dry run
 *   node scripts/patch-bulk-car-after.js --write    applies it
 */
const DONE = 'Then build the supplier portal, push and deploy.';
const M = "patch-bulk-car-after";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "  useEffect(() => { fetchProductRequirements().then(setRequirements).catch(() => {}); }, []);\n",
"new": "  useEffect(() => { fetchProductRequirements().then(setRequirements).catch(() => {}); }, []);\n  // patch-bulk-car-after: the car chosen for the rows without one, as text, and the \"already yours\" check for those rows once it is chosen\n  const pageCarText = selectedGenerationId && selectedYear ? [cascade.selectedBrand, cascade.selectedModel].map((o) => (o ? (lang === 'zh' && o.nameZh ? o.nameZh : o.name) : null)).filter(Boolean).concat(String(selectedYear)).join(' ') + (versionChoice.mode === 'some' ? L(tt`（${versionChoice.ids.length} 个版本）`, tt` (${versionChoice.ids.length} version${versionChoice.ids.length === 1 ? '' : 's'})`) : L('（所有版本）', ', all versions')) : '';\n  const versionKey = versionChoice.mode === 'some' ? versionChoice.ids.join(',') : 'all';\n  useEffect(() => {\n    if (step !== 'preview' || !selectedGenerationId || !selectedYear) return undefined;\n    const idx = rows.map((r, k) => (!r.car ? k : -1)).filter((k) => k >= 0);\n    if (!idx.length) return undefined;\n    let live = true;\n    const batchCar = { generationId: selectedGenerationId, year: Number(selectedYear), ...(versionChoice.mode === 'some' ? { versionIds: versionChoice.ids } : {}) };\n    matchBulkItemNames(getStoredToken(), idx.map((k) => rows[k].itemName), idx.map((k) => rows[k].oemNumber), batchCar).then((found) => {\n      if (!live) return;\n      const have = new Set(found.existingOeNames || []);\n      setRows((prev) => prev.map((r) => (r.car ? r : { ...r, exists: Boolean(String(r.oemNumber ?? '').trim()) && have.has(`${String(r.oemNumber ?? '').trim().toUpperCase()}|${bulkNameKey(r.itemName)}`) })));\n    }).catch(() => {});\n    return () => { live = false; };\n  }, [step, selectedGenerationId, selectedYear, versionKey, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps\n"
},
{
"old": "  const handleSubmitImport = async () => {\n    if ((!selectedGenerationId || !selectedYear) && rows.some((r) => !r.car)) { setError(L('请先选择适配车型（文件中没有填写车型的行使用它）', 'Choose the vehicle this batch is for first (the rows without their own car use it).')); return; }      // patch-supplier-bulk-cars\n    // patch-bulk-stock-shown: \"Stock each\" is checked only when some row uses it",
"new": "  const handleSubmitImport = async () => {\n    if ((!selectedGenerationId || !selectedYear) && rows.some((r) => !r.car)) { setError(L('请在上方黄色框中为没有车型的行选择车型', 'Choose the car for the rows without one, in the yellow box above.')); return; }      // patch-supplier-bulk-cars\n    // patch-bulk-stock-shown: \"Stock each\" is checked only when some row uses it"
},
{
"old": "          <>\n            <div style={box}>\n              <NavyStep n={1} title={L('这批商品适配的车型', 'Vehicle this batch is for')} note={L('文件中填写了品牌/车型/年份的行使用自己的车型', 'rows with Brand, Model and Years in the file use their own')} />\n              <VehiclePicker cascade={cascade} idPrefix=\"bulk\" threeCols>\n                <VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} />\n              </VehiclePicker>\n            </div>\n\n            {/* patch-bulk-like-add: the name language and the file side by side (as Photos and Video on Add product); the template is inside the file step */}\n            {/* patch-supplier-phone-fixes: no \"Item name language\" step: the server tells it from each name (Chinese characters = Chinese) */}\n            <div data-testid=\"bulk-lang-file-row\" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, alignItems: 'stretch', marginBottom: 16 }}>\n            <div style={{ ...box, marginBottom: 0 }}>\n            <NavyStep n={2} title={L('上传文件', 'Upload the file')} note=\".xlsx\" />\n            <div data-navy-hero=\"\" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, marginBottom: 12, flexWrap: 'wrap' }}>",
"new": "          <>\n            {/* patch-bulk-car-after: no vehicle step first: each row's car comes from the sheet; a car is asked after the import, only for rows without one */}\n\n            {/* patch-bulk-like-add: the name language and the file side by side (as Photos and Video on Add product); the template is inside the file step */}\n            {/* patch-supplier-phone-fixes: no \"Item name language\" step: the server tells it from each name (Chinese characters = Chinese) */}\n            <div data-testid=\"bulk-lang-file-row\" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, alignItems: 'stretch', marginBottom: 16 }}>\n            <div style={{ ...box, marginBottom: 0 }}>\n            <NavyStep n={1} title={L('上传文件', 'Upload the file')} note={L('每行的车型取自表格中的品牌、车型和起止年份；没有车型的行在上传后选择', \"each row's car comes from its Brand, Model and From / To years in the sheet; rows without one: you choose after the upload\")} />\n            <div data-navy-hero=\"\" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, marginBottom: 12, flexWrap: 'wrap' }}>"
},
{
"old": "          <div style={box}>\n            <NavyStep n={3} title={L('导入前请检查每一行', 'Check the rows before importing')} note={[cascade.selectedBrand, cascade.selectedModel].map((o) => (o ? (lang === 'zh' && o.nameZh ? o.nameZh : o.name) : null)).concat(selectedYear || null).filter(Boolean).join(' · ')} />\n            {xlsPhotos && (      /* patch-bulk-photo-columns */",
"new": "          <div style={box}>\n            <NavyStep n={2} title={L('导入前请检查每一行', 'Check the rows before importing')} note={[cascade.selectedBrand, cascade.selectedModel].map((o) => (o ? (lang === 'zh' && o.nameZh ? o.nameZh : o.name) : null)).concat(selectedYear || null).filter(Boolean).join(' · ')} />\n            {(() => {      /* patch-bulk-car-after: the car for the rows that have none in the file */\n              const noCar = rows.map((r, k) => (!r.car && (r.repeatOf === null || r.repeatOf === undefined) ? k + 1 : null)).filter(Boolean);\n              if (!noCar.length) return null;\n              const list = noCar.length > 12 ? `${noCar.slice(0, 12).join(', ')}…` : noCar.join(', ');\n              return (\n                <div data-testid=\"bulk-nocar-panel\" style={{ background: '#FFF9EC', border: '1.5px solid #F2C46D', borderRadius: 12, padding: '14px 16px', marginBottom: 14 }}>\n                  <div style={{ ...font, fontSize: 14.5, fontWeight: 800, color: '#7A4E0A' }}>{L(tt`文件中有 ${noCar.length} 行没有车型：请为它们选择车型`, tt`${noCar.length} row${noCar.length === 1 ? ' has' : 's have'} no car in the file: choose their car`)}</div>\n                  <div style={{ ...font, fontSize: 12.5, color: '#7A4E0A', margin: '2px 0 10px' }}>{L(tt`第 ${list} 行。其他行使用表格中的车型。`, tt`Row${noCar.length === 1 ? '' : 's'} ${list}. The other rows keep the car from the sheet.`)}</div>\n                  <VehiclePicker cascade={cascade} idPrefix=\"bulk\" threeCols>\n                    <VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} />\n                  </VehiclePicker>\n                </div>\n              );\n            })()}\n            {xlsPhotos && (      /* patch-bulk-photo-columns */"
},
{
"old": "                        </Td>\n                        <Td style={{ fontSize: 12 }} data-testid={`bulk-car-${i}`}>{!r.car ? <span style={{ color: C.muted }}>{L('页面所选车型', 'the car above')}</span>\n                          : !r.carCheck ? <span style={{ color: C.muted }}>{r.car.brand} {r.car.model} {r.car.years}</span>",
"new": "                        </Td>\n                        <Td style={{ fontSize: 12 }} data-testid={`bulk-car-${i}`}>{!r.car ? (pageCarText ? <span style={{ color: '#8A5A12', fontWeight: 700 }}>{L(tt`上方所选：${pageCarText}`, tt`From the choice above: ${pageCarText}`)}</span> : <span style={{ color: '#B26A00', fontWeight: 700 }}>{L('请在上方选择车型', 'Choose the car above')}</span>)\n                          : !r.carCheck ? <span style={{ color: C.muted }}>{r.car.brand} {r.car.model} {r.car.years}</span>"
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
