#!/usr/bin/env node
/* patch-bulk-stock-shown: Add bulk products shows the stock taken from the file. Apply AFTER patch-bulk-no-sample-row.
 *   - Each row shows the stock that will be saved, under its price: "Stock 25" (from the file), "Stock 10 (below)" (no stock in the file),
 *     or in red "Stock “25 pcs” is not 1–100: uses 10".
 *   - The "Stock each" box shows only when some rows have no (valid) stock, as "Stock for the 3 rows without stock"; when every row has a
 *     stock in the file, it is gone. (The file's stock was always used; the box only fills the empty cells.)
 *   Only apps/supplier-portal/src/App.jsx changes. No server change.
 *   node scripts/patch-bulk-stock-shown.js            dry run
 *   node scripts/patch-bulk-stock-shown.js --write    applies it
 */
const DONE = 'Then build the supplier portal, push and deploy.';
const M = "patch-bulk-stock-shown";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "      photos: rowPhotos(row, rowNumber),      // patch-bulk-photo-columns\n      stock: get('stock') != null && String(get('stock')).trim() !== '' ? Number(get('stock')) : null,      // patch-supplier-mass-ready\n      car: bulkCarOf(get('carBrand'), get('carModel'), bulkCellText(get('carYears')) || bulkFromTo(get('carFrom'), get('carTo'))),      // patch-supplier-bulk-cars      // patch-pick-lists: or From / To",
"new": "      photos: rowPhotos(row, rowNumber),      // patch-bulk-photo-columns\n      // patch-bulk-stock-shown: a Stock cell that is not a whole number from 1 to 100 is kept as text (stockBad) and the row uses \"Stock each\"\n      ...(() => { const v = get('stock'); const t = v != null ? bulkCellText(v) : ''; if (t === '') return { stock: null }; const n = Number(t); return Number.isInteger(n) && n >= 1 && n <= 100 ? { stock: n } : { stock: null, stockBad: t }; })(),      // patch-supplier-mass-ready\n      car: bulkCarOf(get('carBrand'), get('carModel'), bulkCellText(get('carYears')) || bulkFromTo(get('carFrom'), get('carTo'))),      // patch-supplier-bulk-cars      // patch-pick-lists: or From / To"
},
{
"old": "        const sameOe = k && first === i ? items.map((x, j) => j).filter((j) => j !== i && firstRowOf.get(rowKey(items[j])) === j && String(items[j].oemNumber ?? '').trim().toUpperCase() === k && bulkCarKey(items[j].car) === bulkCarKey(it.car)) : [];\n        return { sameOe, exists: !it.car && Boolean(k) && haveOe.has(`${k}|${bulkNameKey(it.itemName)}`), car: it.car || null, carCheck: null, repeatOf: k && first !== i ? first : null, oemNumber: it.oemNumber, itemName: it.itemName, price: it.price, stock: it.stock ?? null, ...(() => { const fp = bulkFilePick(it, found.catalog); return { category: (fp && fp.category) || m.category || '', part: (fp && fp.category ? fp.part : '') || m.part || '', position: bulkPositionOf(it.position) }; })(),      // patch-pick-lists\n         match: m.state || 'none', candidates: m.candidates || [], images: [], video: null, busy: 0, rowError: null };",
"new": "        const sameOe = k && first === i ? items.map((x, j) => j).filter((j) => j !== i && firstRowOf.get(rowKey(items[j])) === j && String(items[j].oemNumber ?? '').trim().toUpperCase() === k && bulkCarKey(items[j].car) === bulkCarKey(it.car)) : [];\n        return { sameOe, exists: !it.car && Boolean(k) && haveOe.has(`${k}|${bulkNameKey(it.itemName)}`), car: it.car || null, carCheck: null, repeatOf: k && first !== i ? first : null, oemNumber: it.oemNumber, itemName: it.itemName, price: it.price, stock: it.stock ?? null, stockBad: it.stockBad || null, ...(() => { const fp = bulkFilePick(it, found.catalog); return { category: (fp && fp.category) || m.category || '', part: (fp && fp.category ? fp.part : '') || m.part || '', position: bulkPositionOf(it.position) }; })(),      // patch-pick-lists\n         match: m.state || 'none', candidates: m.candidates || [], images: [], video: null, busy: 0, rowError: null };"
},
{
"old": "    if ((!selectedGenerationId || !selectedYear) && rows.some((r) => !r.car)) { setError(L('请先选择适配车型（文件中没有填写车型的行使用它）', 'Choose the vehicle this batch is for first (the rows without their own car use it).')); return; }      // patch-supplier-bulk-cars\n    if (!Number.isInteger(Number(stockEach)) || Number(stockEach) < 1 || Number(stockEach) > 100) { setError(L('库存必须是 1 到 100 的整数', 'Stock must be a whole number from 1 to 100.')); return; }      // patch-supplier-mass-ready\n    if (versionChoice.mode === 'some' && versionChoice.ids.length === 0) { setError(L('请至少选择一个版本，或选择\"所有版本\"', 'Tick at least one version, or choose \"All versions\".')); return; }",
"new": "    if ((!selectedGenerationId || !selectedYear) && rows.some((r) => !r.car)) { setError(L('请先选择适配车型（文件中没有填写车型的行使用它）', 'Choose the vehicle this batch is for first (the rows without their own car use it).')); return; }      // patch-supplier-bulk-cars\n    // patch-bulk-stock-shown: \"Stock each\" is checked only when some row uses it\n    if (rows.some((r) => r.stock == null) && (!Number.isInteger(Number(stockEach)) || Number(stockEach) < 1 || Number(stockEach) > 100)) { setError(L('库存必须是 1 到 100 的整数', 'Stock must be a whole number from 1 to 100.')); return; }      // patch-supplier-mass-ready\n    if (versionChoice.mode === 'some' && versionChoice.ids.length === 0) { setError(L('请至少选择一个版本，或选择\"所有版本\"', 'Tick at least one version, or choose \"All versions\".')); return; }"
},
{
"old": "  const busyAny = rows.some((r) => r.busy > 0);\n  const counts = rows.reduce((acc, r) => { const s = rowState(r); acc[s] = (acc[s] || 0) + 1; acc[r.match] = (acc[r.match] || 0) + 1; return acc; }, {});",
"new": "  const busyAny = rows.some((r) => r.busy > 0);\n  const stockMissing = rows.filter((r) => r.stock == null && (r.repeatOf === null || r.repeatOf === undefined)).length;      // patch-bulk-stock-shown\n  const counts = rows.reduce((acc, r) => { const s = rowState(r); acc[s] = (acc[s] || 0) + 1; acc[r.match] = (acc[r.match] || 0) + 1; return acc; }, {});"
},
{
"old": "                        </Td>\n                        <Td align=\"right\">{r.price ?? <span style={{ color: C.red }}>{L('缺失', 'missing')}</span>}</Td>\n                        <Td style={{ fontSize: 12 }} data-testid={`bulk-car-${i}`}>{!r.car ? <span style={{ color: C.muted }}>{L('页面所选车型', 'the car above')}</span>",
"new": "                        </Td>\n                        <Td align=\"right\">\n                          {r.price ?? <span style={{ color: C.red }}>{L('缺失', 'missing')}</span>}\n                          {/* patch-bulk-stock-shown: the stock that will be saved for this row */}\n                          <div data-testid={`bulk-stock-${i}`} style={{ ...font, fontSize: 11, marginTop: 4, color: r.stockBad ? '#B42318' : C.muted, fontWeight: r.stock != null ? 400 : 600 }}>\n                            {r.stockBad ? L(tt`库存“${r.stockBad}”无效（1–100）：用 ${stockEach}`, tt`Stock “${r.stockBad}” is not 1–100: uses ${stockEach}`)\n                              : r.stock != null ? L(tt`库存 ${r.stock}`, tt`Stock ${r.stock}`) : L(tt`库存 ${stockEach}（下方）`, tt`Stock ${stockEach} (below)`)}\n                          </div>\n                        </Td>\n                        <Td style={{ fontSize: 12 }} data-testid={`bulk-car-${i}`}>{!r.car ? <span style={{ color: C.muted }}>{L('页面所选车型', 'the car above')}</span>"
},
{
"old": "              {/* patch-supplier-mass-ready: the stock of rows with none in the file */}\n              <label style={{ ...font, display: \"inline-flex\", alignItems: \"center\", gap: 6, fontSize: 12.5, fontWeight: 700, color: \"#fff\" }} title={L('文件中有“库存”列时，以该列为准', 'A Stock column in the file wins')}>\n                {L('每件库存', 'Stock each')}\n                <input type=\"number\" min={1} max={100} step={1} value={stockEach} data-testid=\"bulk-stock-each\"\n                  onChange={(e) => setStockEach(e.target.value === '' ? '' : Math.round(Number(e.target.value)))}\n                  style={{ ...font, width: 64, padding: \"7px 8px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.35)\", fontSize: 13, fontWeight: 700 }} />\n              </label>\n              <button onClick={() => setStep('setup')} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.25)\", background: \"transparent\", color: \"#fff\", fontSize: 13, fontWeight: 700, cursor: \"pointer\" }}>{L('返回', 'Back')}</button>",
"new": "              {/* patch-supplier-mass-ready: the stock of rows with none in the file */}\n              {/* patch-bulk-stock-shown: only when some rows have no (valid) stock in the file, with how many */}\n              {stockMissing > 0 && <label style={{ ...font, display: \"inline-flex\", alignItems: \"center\", gap: 6, fontSize: 12.5, fontWeight: 700, color: \"#fff\" }} title={L('文件中有“库存”列时，以该列为准', 'A Stock column in the file wins')}>\n                {L(tt`没有库存的 ${stockMissing} 行，每件库存`, tt`Stock for the ${stockMissing} row${stockMissing === 1 ? '' : 's'} without stock`)}\n                <input type=\"number\" min={1} max={100} step={1} value={stockEach} data-testid=\"bulk-stock-each\"\n                  onChange={(e) => setStockEach(e.target.value === '' ? '' : Math.round(Number(e.target.value)))}\n                  style={{ ...font, width: 64, padding: \"7px 8px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.35)\", fontSize: 13, fontWeight: 700 }} />\n              </label>}\n              <button onClick={() => setStep('setup')} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.25)\", background: \"transparent\", color: \"#fff\", fontSize: 13, fontWeight: 700, cursor: \"pointer\" }}>{L('返回', 'Back')}</button>"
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
