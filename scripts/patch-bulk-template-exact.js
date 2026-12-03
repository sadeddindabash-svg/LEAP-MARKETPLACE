#!/usr/bin/env node
/**
 * Add bulk products > Download template: the file is made exactly like Leap's own "Leap_Add_Bulk_Products_Template.xlsx"
 * (columns A 22.4, B 29.4, C 15.6, D-E 19.3; navy header 36.6 high; rows 78.6 high; every cell centred and wrapped; frozen header;
 * "Photo 1 / 照片1 (800x800) px", "Photo 2 / 照片2 (800x800) px"; the "How to 使用说明" sheet).
 * File name: "Leap_批量添加商品模板.xlsx" when the portal is in Chinese, "Leap_Add_Bulk_Products_Template.xlsx" otherwise.
 * Run AFTER patch-bulk-photo-columns. Supplier portal only.
 *   node scripts/patch-bulk-template-exact.js            dry run
 *   node scripts/patch-bulk-template-exact.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "the bulk template exactly as Leap's file, named in the portal's language", "done": "// patch-bulk-template-exact", "pairs": [["async function downloadBulkTemplate() {\n  const ExcelJS = await loadExcelJS();\n  const workbook = new ExcelJS.Workbook();\n  const sheet = workbook.addWorksheet('Products');\n  // patch-lang-currency-fixes: the price column names the supplier's own currency (the reader matches any header with \"price\" in it)\n  const cur = moneyCurrency();\n  const PRICE_HEADER = { SAR: 'Price (SAR) / السعر (ريال سعودي)', TRY: 'Price (TRY) / Fiyat (TL)' };\n  sheet.addRow([...(PRICE_HEADER[cur] ? [BULK_TEMPLATE_HEADERS[0], BULK_TEMPLATE_HEADERS[1], PRICE_HEADER[cur]] : BULK_TEMPLATE_HEADERS), ...BULK_PHOTO_HEADERS]);      // patch-bulk-photo-columns: + Photo 1, Photo 2\n  const header = sheet.getRow(1);\n  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };\n  header.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } }; });\n  sheet.addRow(['34116792217', cur === 'CNY' ? '前刹车盘 300mm' : 'Front brake disc 300mm', 200]);\n  sheet.columns = [{ width: 20 }, { width: 36 }, { width: 14 }, { width: 16 }, { width: 16 }];\n  sheet.views = [{ state: 'frozen', ySplit: 1 }];\n  for (let r = 2; r <= 201; r++) sheet.getRow(r).height = 64;      // patch-bulk-photo-columns: room for a picture in each row\n  // patch-bulk-photo-columns: how to put the photos in (Chinese and English)\n  const help = workbook.addWorksheet('How to 使用说明');\n  [\n    ['照片 / Photos'],\n    ['1. 每个商品最多 2 张照片，放在「照片1」「照片2」列。最短边至少 800 像素（JPG、PNG 或 WebP）。', '1. Up to 2 photos per product, in the \"Photo 1\" and \"Photo 2\" columns. Shortest side at least 800 px (JPG, PNG or WebP).'],\n    ['2. Excel：插入 › 图片 › 放置在单元格上，然后把图片拖到该行的照片单元格（图片左上角所在的行即为该商品）。', '2. Excel: Insert › Pictures › Place over cells, then drag it onto the row\\'s Photo cell (the row where its top-left corner sits).'],\n    ['3. WPS：插入 › 图片。也可以使用「嵌入单元格」的图片。', '3. WPS: Insert › Picture. A picture embedded in the cell (\"Place in cell\" / 嵌入单元格) also works.'],\n    ['4. 也可以填写图片的网址（https://…）。', '4. Or type the photo\\'s web address (https://…).'],\n    ['5. 照片列可以留空，之后在页面上逐行添加照片和视频。', '5. Leave the photo cells empty to add photos and the video on the page, row by row.'],\n  ].forEach((line) => help.addRow(line));\n  help.getRow(1).font = { bold: true };\n  help.columns = [{ width: 80 }, { width: 90 }];\n  const buffer = await workbook.xlsx.writeBuffer();\n  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });\n  const url = URL.createObjectURL(blob);\n  const a = document.createElement('a');\n  a.href = url;\n  a.download = 'leap_bulk_upload_template.xlsx';\n  a.click();\n  URL.revokeObjectURL(url);\n}\n", "// patch-bulk-template-exact: the template exactly as Leap's own file \"Leap_Add_Bulk_Products_Template.xlsx\": navy header 36.6 high, every\n// row 78.6 high (room for a picture), all cells centred and wrapped, the same column widths, the \"How to 使用说明\" sheet. The file is named\n// in Chinese when the portal is in Chinese, otherwise in English.\nasync function downloadBulkTemplate(lang) {\n  const ExcelJS = await loadExcelJS();\n  const workbook = new ExcelJS.Workbook();\n  const sheet = workbook.addWorksheet('Products', { views: [{ state: 'frozen', ySplit: 1, topLeftCell: 'A2', activeCell: 'A2' }], properties: { defaultRowHeight: 78.6 } });\n  // patch-lang-currency-fixes: the price column names the supplier's own currency (the reader matches any header with \"price\" in it)\n  const cur = moneyCurrency();\n  const PRICE_HEADER = { SAR: 'Price (SAR) / السعر (ريال سعودي)', TRY: 'Price (TRY) / Fiyat (TL)' };\n  const centre = { horizontal: 'center', vertical: 'middle', wrapText: true };\n  sheet.columns = [22.44140625, 29.44140625, 15.5546875, 19.33203125, 19.33203125].map((width) => ({ width, style: { alignment: centre } }));\n  sheet.addRow([...(PRICE_HEADER[cur] ? [BULK_TEMPLATE_HEADERS[0], BULK_TEMPLATE_HEADERS[1], PRICE_HEADER[cur]] : BULK_TEMPLATE_HEADERS), ...BULK_PHOTO_HEADERS]);\n  const header = sheet.getRow(1);\n  header.height = 36.6;\n  header.eachCell((cell) => {\n    cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };\n    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };\n    cell.alignment = centre;\n  });\n  const sample = sheet.addRow(['34116792217', cur === 'CNY' ? '前刹车盘 300mm' : 'Front brake disc 300mm', 200]);\n  sample.eachCell((cell) => { cell.alignment = centre; });\n  for (let r = 2; r <= 201; r++) sheet.getRow(r).height = 78.6;      // room for a picture in each row\n  const help = workbook.addWorksheet('How to 使用说明');\n  [\n    ['照片 / Photos'],\n    ['1. 每个商品最多 2 张照片，放在「照片1」「照片2」列。最短边至少 800 像素（JPG、PNG 或 WebP）。', '1. Up to 2 photos per product, in the \"Photo 1\" and \"Photo 2\" columns. Shortest side at least 800 px (JPG, PNG or WebP).'],\n    ['2. Excel：插入 › 图片 › 放置在单元格上，然后把图片拖到该行的照片单元格（图片左上角所在的行即为该商品）。', \"2. Excel: Insert › Pictures › Place over cells, then drag it onto the row's Photo cell (the row where its top-left corner sits).\"],\n    ['3. WPS：插入 › 图片。也可以使用「嵌入单元格」的图片。', '3. WPS: Insert › Picture. A picture embedded in the cell (\"Place in cell\" / 嵌入单元格) also works.'],\n    ['4. 也可以填写图片的网址（https://…）。', \"4. Or type the photo's web address (https://…).\"],\n    ['5. 照片列可以留空，之后在页面上逐行添加照片和视频。', '5. Leave the photo cells empty to add photos and the video on the page, row by row.'],\n  ].forEach((line) => help.addRow(line));\n  help.getRow(1).font = { bold: true };\n  help.columns = [{ width: 80 }, { width: 90 }];\n  const buffer = await workbook.xlsx.writeBuffer();\n  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });\n  const url = URL.createObjectURL(blob);\n  const a = document.createElement('a');\n  a.href = url;\n  a.download = lang === 'zh' ? 'Leap_批量添加商品模板.xlsx' : 'Leap_Add_Bulk_Products_Template.xlsx';\n  a.click();\n  URL.revokeObjectURL(url);\n}\n", false], ["const BULK_PHOTO_HEADERS = ['Photo 1 / 照片1', 'Photo 2 / 照片2'];", "const BULK_PHOTO_HEADERS = ['Photo 1 / 照片1 (800x800) px', 'Photo 2 / 照片2 (800x800) px'];      // patch-bulk-template-exact", false], ["<button onClick={downloadBulkTemplate} style=", "<button onClick={() => downloadBulkTemplate(lang)} style=", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-bulk-template-exact`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build, cd ..\\.., push and deploy as usual.");
