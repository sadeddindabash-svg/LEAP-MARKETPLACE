#!/usr/bin/env node
/**
 * Supplier portal > Products > Bulk upload (patch-bulk-like-add): the same design as Add product.
 *  - Step 1 Vehicle in 3 columns (Brand, Model, Year | versions | car photo).
 *  - Steps 2 (name language) and 3 (upload the file) side by side; the Excel template and its Download button are inside step 3
 *    (the navy banner and the 5-step line at the top are gone).
 *  - Step 4 shows the car in its title; Back and Import move into the navy bar at the bottom (Cancel before the file);
 *    a problem (file not read, upload failed) shows right above that bar, not at the top.
 *  Frontend only. Run AFTER patch-addform-layout (it uses its 3-column vehicle picker).
 *   node scripts/patch-bulk-like-add.js            dry run
 *   node scripts/patch-bulk-like-add.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Bulk upload in the Add product design: 3-column vehicle, name language and file side by side (template inside), Back / Import in the navy bar, problems above it", "done": "patch-bulk-like-add", "pairs": [["        {error && <div role=\"alert\" style={{ ...font, fontSize: 12, color: C.red, background: '#FBE7E5', borderRadius: 8, padding: 10, marginBottom: 14 }}>{error}</div>}\n\n", "        {/* patch-bulk-like-add: a problem shows above the navy bar at the bottom (as Add product) */}\n"], ["        <div data-navy-hero=\"\" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 14, marginBottom: 16, boxShadow: SHADOW.navyRaised, flexWrap: 'wrap' }}>\n          <span style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(249,179,23,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><FileSpreadsheet size={22} color={C.signal} /></span>\n          <div style={{ flex: 1 }}>\n            <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{L('Excel 模板：3 列', 'Excel template: 3 columns')}</div>\n            <div style={{ ...font, fontSize: 11.5, color: C.muted }}>{L('OE 编号 · 商品名称 · 价格（人民币）。分类和部件类型将根据商品名称自动识别。', 'OE Number · Item Name · Price (RMB). The category and part class are found from the item name.')}</div>\n          </div>\n          <button onClick={downloadBulkTemplate} style={{ ...font, display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: 'none', background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>\n            <Download size={13} /> {b.download}\n          </button>\n        </div>\n\n        {/* patch-add-bulk-navy: where the upload stands */}\n        <div data-testid=\"bulk-steps\" style={{ ...font, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>\n          {[L('选择车型', 'Choose the car'), L('名称语言', 'Name language'), L('上传文件', 'Upload the file'), L('检查每一行', 'Check the rows'), L('导入', 'Import')].map((name, i) => {\n            const reached = i < (step === 'setup' ? 3 : step === 'preview' ? 4 : 5);\n            return (\n              <React.Fragment key={i}>\n                {i > 0 && <span aria-hidden=\"true\" style={{ width: 40, height: 2, background: reached ? C.signal : C.lineStrong }} />}\n                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, color: reached ? C.navy : C.muted }}>\n                  <span style={{ width: 24, height: 24, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, background: reached ? C.signal : C.line, color: reached ? C.onSignal : C.muted }}>{i + 1}</span>{name}\n                </span>\n              </React.Fragment>\n            );\n          })}\n        </div>\n\n", ""], ["        {step === 'setup' && (\n          <>\n            <div style={box}>\n              <NavyStep n={1} title={L('这批商品适配的车型', 'Vehicle this batch is for')} />\n              <VehiclePicker cascade={cascade} idPrefix=\"bulk\">\n                <VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} />\n              </VehiclePicker>\n            </div>\n\n            <div style={box}>\n            <NavyStep n={2} title={L('商品名称语言', 'Item name language')} />\n            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>\n              <label style={{ ...font, display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>\n                <input type=\"radio\" checked={nameLanguage === 'zh'} onChange={() => setNameLanguage('zh')} /> {L('中文', 'Chinese')}\n              </label>\n              <label style={{ ...font, display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>\n                <input type=\"radio\" checked={nameLanguage === 'en'} onChange={() => setNameLanguage('en')} /> {L('英文', 'English')}\n              </label>\n            </div>\n            </div>\n\n            <div style={box}>\n            <NavyStep n={3} title={L('上传文件', 'Upload the file')} note=\".xlsx\" />\n            <label style={{ display: 'block', border: `2px dashed ${C.navySoft}`, background: '#F4F8FD', borderRadius: 12, padding: 28, textAlign: 'center', color: C.muted, cursor: selectedGenerationId && selectedYear ? 'pointer' : 'default', opacity: selectedGenerationId && selectedYear ? 1 : 0.5 }}>\n              <Upload size={22} style={{ marginBottom: 8 }} />\n              <div style={{ ...font, fontSize: 12.5 }}>{isParsing ? L('正在读取文件…', 'Reading file…') : b.dropHint}</div>\n              <input type=\"file\" accept=\".xlsx\" style={{ display: 'none' }} onChange={handleFileSelect} disabled={!selectedGenerationId || !selectedYear || isParsing} />\n            </label>\n            </div>\n          </>\n        )}\n\n", "        {step === 'setup' && (\n          <>\n            <div style={box}>\n              <NavyStep n={1} title={L('这批商品适配的车型', 'Vehicle this batch is for')} />\n              <VehiclePicker cascade={cascade} idPrefix=\"bulk\" threeCols>\n                <VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} />\n              </VehiclePicker>\n            </div>\n\n            {/* patch-bulk-like-add: the name language and the file side by side (as Photos and Video on Add product); the template is inside the file step */}\n            <div data-testid=\"bulk-lang-file-row\" style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(0, 2fr)', gap: 16, alignItems: 'stretch', marginBottom: 16 }}>\n            <div style={{ ...box, marginBottom: 0 }}>\n            <NavyStep n={2} title={L('商品名称语言', 'Item name language')} />\n            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>\n              <label style={{ ...font, display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>\n                <input type=\"radio\" checked={nameLanguage === 'zh'} onChange={() => setNameLanguage('zh')} /> {L('中文', 'Chinese')}\n              </label>\n              <label style={{ ...font, display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>\n                <input type=\"radio\" checked={nameLanguage === 'en'} onChange={() => setNameLanguage('en')} /> {L('英文', 'English')}\n              </label>\n            </div>\n            <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 8 }}>{L('文件中\"商品名称\"一列使用的语言。', 'The language of the Item Name column in your file.')}</div>\n            </div>\n\n            <div style={{ ...box, marginBottom: 0 }}>\n            <NavyStep n={3} title={L('上传文件', 'Upload the file')} note=\".xlsx\" />\n            <div data-navy-hero=\"\" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, marginBottom: 12, flexWrap: 'wrap' }}>\n              <span style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(249,179,23,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><FileSpreadsheet size={20} color={C.signal} /></span>\n              <div style={{ flex: '1 1 220px' }}>\n                <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{L('Excel 模板：3 列', 'Excel template: 3 columns')}</div>\n                <div style={{ ...font, fontSize: 11.5, color: C.muted }}>{L('OE 编号 · 商品名称 · 价格（人民币）。分类和部件类型将根据商品名称自动识别。', 'OE Number · Item Name · Price (RMB). The category and part class are found from the item name.')}</div>\n              </div>\n              <button onClick={downloadBulkTemplate} style={{ ...font, display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: 'none', background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>\n                <Download size={13} /> {b.download}\n              </button>\n            </div>\n            <label style={{ display: 'block', border: `2px dashed ${C.navySoft}`, background: '#F4F8FD', borderRadius: 12, padding: 22, textAlign: 'center', color: C.muted, cursor: selectedGenerationId && selectedYear ? 'pointer' : 'default', opacity: selectedGenerationId && selectedYear ? 1 : 0.5 }}>\n              <Upload size={20} style={{ marginBottom: 6 }} />\n              <div style={{ ...font, fontSize: 12.5 }}>{isParsing ? L('正在读取文件…', 'Reading file…') : b.dropHint}</div>\n              <input type=\"file\" accept=\".xlsx\" style={{ display: 'none' }} onChange={handleFileSelect} disabled={!selectedGenerationId || !selectedYear || isParsing} />\n            </label>\n            </div>\n            </div>\n          </>\n        )}\n\n"], ["            <NavyStep n={4} title={L('导入前请检查每一行', 'Check the rows before importing')} />", "            <NavyStep n={4} title={L('导入前请检查每一行', 'Check the rows before importing')} note={[cascade.selectedBrand, cascade.selectedModel].map((o) => (o ? (lang === 'zh' && o.nameZh ? o.nameZh : o.name) : null)).concat(selectedYear || null).filter(Boolean).join(' · ')} />"], ["            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>\n              <button onClick={() => setStep('setup')} style={{ ...font, padding: '9px 16px', borderRadius: 8, border: `1px solid ${C.line}`, background: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>\n                {L('返回', 'Back')}\n              </button>\n              <button disabled={isSubmitting || busyAny} onClick={handleSubmitImport} style={{ ...font, padding: '9px 16px', borderRadius: 8, border: 'none', background: isSubmitting || busyAny ? '#D1D5DB' : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSubmitting || busyAny ? 'not-allowed' : 'pointer' }}>\n                {isSubmitting ? L('导入中…', 'Importing…') : busyAny ? L('正在上传…', 'Uploading…') : L(`导入 ${rows.length} 项`, `Import ${rows.length} items`)}\n              </button>\n            </div>\n          </div>\n        )}\n      </div>\n    </Card>", "          </div>\n        )}\n      </div>\n      {/* patch-bulk-like-add: the navy bar (as Add product), a problem shown right above it */}\n      <div style={{ margin: \"0 20px 20px\" }}>\n        {error && <div role=\"alert\" data-testid=\"bulk-message\" style={{ ...font, fontSize: 13, fontWeight: 600, padding: \"10px 16px\", borderRadius: \"14px 14px 0 0\", background: \"#FBE7E5\", color: \"#B42318\", border: \"1px solid #F4C7C1\", borderBottom: \"none\" }}>⚠ {error}</div>}\n        <div style={{ padding: \"12px 16px\", borderRadius: error ? \"0 0 14px 14px\" : 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: \"flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\" }}>\n          <span style={{ ...font, flex: \"1 1 240px\", fontSize: 12.5, color: C.onNavyMuted }}>{step === 'preview' ? L('信息完整的行提交审核；其余保存为草稿。', 'Rows with everything go to review; the others are saved as drafts.') : L('先选择车型，再上传文件。导入前您会逐行检查。', 'Choose the car, then upload the file. You check every row before anything is imported.')}</span>\n          {step === 'preview' ? (\n            <>\n              <button onClick={() => setStep('setup')} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.25)\", background: \"transparent\", color: \"#fff\", fontSize: 13, fontWeight: 700, cursor: \"pointer\" }}>{L('返回', 'Back')}</button>\n              <button disabled={isSubmitting || busyAny} onClick={handleSubmitImport} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: \"none\", background: isSubmitting || busyAny ? \"#D1D5DB\" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: isSubmitting || busyAny ? \"not-allowed\" : \"pointer\" }}>\n                {isSubmitting ? L('导入中…', 'Importing…') : busyAny ? L('正在上传…', 'Uploading…') : L(`导入 ${rows.length} 项`, `Import ${rows.length} items`)}\n              </button>\n            </>\n          ) : (\n            <button onClick={onCancel} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.25)\", background: \"transparent\", color: \"#fff\", fontSize: 13, fontWeight: 700, cursor: \"pointer\" }}>{L('取消', 'Cancel')}</button>\n          )}\n        </div>\n      </div>\n    </Card>"]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-bulk-like-add`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass), cd ..\\.., push and deploy as usual.");
