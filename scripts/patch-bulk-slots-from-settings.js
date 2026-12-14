#!/usr/bin/env node
/* patch-bulk-slots-from-settings: Add bulk products, after importing the file. Apply AFTER patch-bulk-car-after.
 *   - Each row shows exactly the number of photo boxes Admin > Settings asks for ("Photos (2 required)"); no Photos column when photos are off.
 *   - The Video column shows only when Settings requires a video.
 *   - The columns share the screen width (the freed space goes to the other columns): no sideways scroll.
 *   - When both are off, the "Add photos and videos for many rows at once" box and the photos from the Excel file are skipped too.
 *   Adding one product is unchanged. Only apps/supplier-portal/src/App.jsx changes. No server change.
 *   node scripts/patch-bulk-slots-from-settings.js            dry run
 *   node scripts/patch-bulk-slots-from-settings.js --write    applies it
 */
const DONE = 'Then build the supplier portal, push and deploy.';
const M = "patch-bulk-slots-from-settings";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "  const photosOk = (r) => r.images.length >= photoMin(requirements) && r.images.length <= photoMax(requirements);      // patch-photos-up-to-4\n  const videoOk = (r) => !requirements.videoRequired || Boolean(r.video);",
"new": "  const photosOk = (r) => r.images.length >= photoMin(requirements) && r.images.length <= photoMax(requirements);      // patch-photos-up-to-4\n  // patch-bulk-slots-from-settings: the table offers exactly the number of photos Settings asks for (none when photos are off), and a\n  // Video column only when Settings requires a video. The columns share the screen width.\n  const bulkSlots = requirements.photosRequired ? Math.max(1, Number(requirements.minPhotos) || 0) : 0;\n  const showVideo = Boolean(requirements.videoRequired);\n  const bulkCols = (() => {\n    const ph = bulkSlots ? Math.max(7, bulkSlots * 3.4 + 2.5) : 0; const vd = showVideo ? 8 : 0;\n    const base = [11, 20, 8, 13, 11, 12]; const sum = base.reduce((a, x) => a + x, 0);\n    return base.map((x) => (x * (100 - ph - vd)) / sum).concat(ph ? [ph] : [], vd ? [vd] : []);\n  })();\n  const videoOk = (r) => !requirements.videoRequired || Boolean(r.video);"
},
{
"old": "        const result = await uploadProductImage(getStoredToken(), file);\n        updateRow(i, (r) => ({ images: r.images.length < photoMax(requirements) ? [...r.images, result.url] : r.images }));\n      }",
"new": "        const result = await uploadProductImage(getStoredToken(), file);\n        updateRow(i, (r) => ({ images: r.images.length < bulkSlots ? [...r.images, result.url] : r.images }));      // patch-bulk-slots-from-settings\n      }"
},
{
"old": "  const importSheetPhotos = async (items, isRepeat) => {\n    const jobs = [];",
"new": "  const importSheetPhotos = async (items, isRepeat) => {\n    if (!bulkSlots) { setXlsPhotos(null); return; }      // patch-bulk-slots-from-settings: photos are off in Settings\n    const jobs = [];"
},
{
"old": "\n            <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1.5px dashed #9DB4D6', background: '#F4F8FD', borderRadius: 10, padding: '12px 14px', marginBottom: 12, flexWrap: 'wrap' }}>\n              <ImagePlus size={22} color={C.torque} />",
"new": "\n            {(bulkSlots > 0 || showVideo) && <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1.5px dashed #9DB4D6', background: '#F4F8FD', borderRadius: 10, padding: '12px 14px', marginBottom: 12, flexWrap: 'wrap' }}>\n              <ImagePlus size={22} color={C.torque} />"
},
{
"old": "              </label>\n            </div>\n            {unplaced.length > 0 && (",
"new": "              </label>\n            </div>}\n            {unplaced.length > 0 && ("
},
{
"old": "              <table>\n                <colgroup><col style={{ width: '11%' }} /><col style={{ width: '20%' }} /><col style={{ width: '8%' }} /><col style={{ width: '13%' }} /><col style={{ width: '11%' }} /><col style={{ width: '12%' }} /><col style={{ width: '16%' }} /><col style={{ width: '9%' }} /></colgroup>\n                <thead><tr>\n                  <Th>OE Number</Th><Th>{L('商品名称', 'Item Name')}</Th><Th align=\"right\">{L('价格 (¥)', 'Price (¥)')}</Th><Th>{L('车型', 'Car')}</Th>      {/* patch-supplier-bulk-cars */}\n                  <Th>{L('分类', 'Category')}</Th><Th>{L('部件类型', 'Part class')}</Th>\n                  <Th>{L('照片', 'Photos')} ({photoRuleText(lang, requirements)})</Th>\n                  <Th>{L(tt`视频（${requirements.videoRequired ? '必填' : '选填'}）`, tt`Video (${requirements.videoRequired ? 'required' : 'optional'})`)}</Th>\n                </tr></thead>",
"new": "              <table>\n                <colgroup>{bulkCols.map((w, k) => <col key={k} style={{ width: `${w}%` }} />)}</colgroup>\n                <thead><tr>\n                  <Th>OE Number</Th><Th>{L('商品名称', 'Item Name')}</Th><Th align=\"right\">{L('价格 (¥)', 'Price (¥)')}</Th><Th>{L('车型', 'Car')}</Th>      {/* patch-supplier-bulk-cars */}\n                  <Th>{L('分类', 'Category')}</Th><Th>{L('部件类型', 'Part class')}</Th>\n                  {bulkSlots > 0 && <Th>{L(tt`照片（需 ${bulkSlots} 张）`, tt`Photos (${bulkSlots} required)`)}</Th>}\n                  {showVideo && <Th>{L('视频（必填）', 'Video (required)')}</Th>}\n                </tr></thead>"
},
{
"old": "                        </Td>\n                        <Td>\n                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>\n                            {Array.from({ length: photoMax(requirements) }, (_, k) => k).map((k) => (r.images[k] ? (\n                              <div key={k} style={{ position: 'relative', width: 30, height: 30, flex: 'none' }}>",
"new": "                        </Td>\n                        {bulkSlots > 0 && <Td>\n                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>\n                            {Array.from({ length: bulkSlots }, (_, k) => k).map((k) => (r.images[k] ? (\n                              <div key={k} style={{ position: 'relative', width: 30, height: 30, flex: 'none' }}>"
},
{
"old": "                          </div>\n                        </Td>\n                        <Td>\n                          {r.video ? (",
"new": "                          </div>\n                        </Td>}\n                        {showVideo && <Td>\n                          {r.video ? ("
},
{
"old": "                          )}\n                        </Td>\n                      </tr>",
"new": "                          )}\n                        </Td>}\n                      </tr>"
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
