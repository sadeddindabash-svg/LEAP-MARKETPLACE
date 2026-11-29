#!/usr/bin/env node
/**
 * Supplier portal > Products > "Add product" and "Bulk upload" with navy (English and Chinese). The fields and what they do do not change.
 *  - Add product: 4 numbered steps (car, details, photos, video), each with a navy title strip and a gold number; "Weight and size" in a
 *    navy box; a navy bar at the bottom with the gold Submit button.
 *  - Bulk upload: the Excel template box in navy with a gold Download button; a progress line (car, name language, file, check, import);
 *    numbered steps with navy strips; the file box outlined in navy.
 *   node scripts/patch-add-bulk-navy.js            dry run
 *   node scripts/patch-add-bulk-navy.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Add product and Bulk upload with navy steps", "done": "patch-add-bulk-navy", "pairs": [["function AddProductForm(", "// patch-add-bulk-navy: a numbered step's title: a navy strip with a gold number (Add product, Bulk upload)\nfunction NavyStep({ n, title, note }) {\n  const font = useBodyFont();\n  return (\n    <div style={{ ...font, display: \"flex\", alignItems: \"center\", gap: 12, margin: \"-18px -18px 16px\", padding: \"12px 18px\", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: \"#fff\" }}>\n      <span aria-hidden=\"true\" style={{ width: 28, height: 28, borderRadius: \"50%\", background: C.signal, color: C.onSignal, fontWeight: 900, fontSize: 13.5, display: \"inline-flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}>{n}</span>\n      <b style={{ fontSize: 15 }}>{title}</b>\n      {note && <span style={{ marginLeft: \"auto\", fontSize: 12, color: C.onNavyMuted, textAlign: \"right\" }}>{note}</span>}\n    </div>\n  );\n}\nconst NAVY_FORM_CSS = \"[data-navy-form] div[style*=\\\"border-radius: 12px\\\"][style*=\\\"padding: 18px\\\"]{border-radius:14px!important;overflow:hidden;background:#fff;box-shadow:0 1px 2px rgba(11,49,70,.06),0 4px 12px rgba(11,49,70,.06)}\"\n  + \"[data-testid=weight-size-square]>*{background:linear-gradient(135deg,#07202F,#0B3146 55%,#1F5574)!important;border-color:#07202F!important;color:#C9D6E0;border-radius:12px!important;box-shadow:0 3px 6px rgba(11,49,70,.2),0 10px 24px rgba(11,49,70,.18)}\"\n  + \"[data-testid=weight-size-square] [style*=\\\"color: rgb(20, 23, 28)\\\"]{color:#fff!important}[data-testid=weight-size-square] [style*=\\\"color: rgb(99, 107, 120)\\\"]{color:#9FB4C3!important}\"\n  + \"[data-testid=weight-size-square] [style*=\\\"background: rgb(255, 255, 255)\\\"],[data-testid=weight-size-square] [style*=\\\"background: rgb(249, 250, 251)\\\"],[data-testid=weight-size-square] [style*=\\\"background: rgb(245, 246, 248)\\\"]{background:rgba(255,255,255,.08)!important}\"\n  + \"[data-testid=weight-size-square] [style*=\\\"border: 1px solid rgb(228, 230, 234)\\\"]{border-color:rgba(255,255,255,.12)!important}\"\n  + \"[data-navy-hero] [style*=\\\"color: rgb(20, 23, 28)\\\"]{color:#fff!important}[data-navy-hero] [style*=\\\"color: rgb(99, 107, 120)\\\"]{color:#C9D6E0!important}\";\n\nfunction AddProductForm(", false], ["    <Card title={f.title} action={<button onClick={onCancel} style={{ background: \"none\", border: \"none\", cursor: \"pointer\" }}><X size={17} color={C.muted} /></button>}>\n      <div style={{ padding: 20, display: \"flex\", flexDirection: \"column\", gap: 20 }}>\n", "    <Card title={f.title} action={<button onClick={onCancel} style={{ background: \"none\", border: \"none\", cursor: \"pointer\" }}><X size={17} color={C.muted} /></button>}>\n      <style>{NAVY_FORM_CSS}</style>\n      <div data-navy-form=\"\" style={{ padding: 20, display: \"flex\", flexDirection: \"column\", gap: 20 }}>\n", false], ["          <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 14 }}>\n            {cascadeLabel(\"适配车型\", \"Vehicle Fitment\")}\n          </div>", "          <NavyStep n={1} title={cascadeLabel(\"适配车型\", \"Vehicle Fitment\")} />", false], ["          <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 14 }}>\n            {cascadeLabel(\"商品详情\", \"Product Details\")}\n          </div>", "          <NavyStep n={2} title={cascadeLabel(\"商品详情\", \"Product Details\")} note={cascadeLabel(\"名称 · 类别 · 部件 · OEM · 价格 · 库存\", \"Name · category · part · OEM · price · stock\")} />", false], ["            <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 4 }}>\n              {cascadeLabel(\n                `商品照片（${requirements.minPhotos} 张${requirements.photosRequired ? \"，必填\" : \"，选填\"}，高清）`,\n                `Product Photos (${requirements.minPhotos}${requirements.photosRequired ? \", required\" : \", optional\"}, high resolution)`\n              )}\n            </div>\n", "            <NavyStep n={3} title={cascadeLabel(\"商品照片\", \"Product photos\")} note={cascadeLabel(`${requirements.minPhotos} 张${requirements.photosRequired ? \"，必填\" : \"，选填\"}，高清`, `${requirements.minPhotos}${requirements.photosRequired ? \", required\" : \", optional\"}, high resolution`)} />\n", false], ["            <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 4 }}>\n              {cascadeLabel(\n                `商品视频（${requirements.videoRequired ? \"必填\" : \"选填\"}，最长 ${requirements.maxVideoDurationSeconds} 秒）`,\n                `Product Video (${requirements.videoRequired ? \"required\" : \"optional\"}, max ${requirements.maxVideoDurationSeconds}s)`\n              )}\n            </div>\n", "            <NavyStep n={4} title={cascadeLabel(\"商品视频\", \"Product video\")} note={cascadeLabel(`${requirements.videoRequired ? \"必填\" : \"选填\"}，最长 ${requirements.maxVideoDurationSeconds} 秒`, `${requirements.videoRequired ? \"required\" : \"optional\"}, max ${requirements.maxVideoDurationSeconds}s`)} />\n", false], ["      <div style={{ padding: \"0 20px 20px\", display: \"flex\", gap: 10, justifyContent: \"flex-end\" }}>\n        <button onClick={onCancel} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 13, fontWeight: 600, cursor: \"pointer\" }}>{f.cancel}</button>\n        <button onClick={handleSubmit} disabled={isSubmitting}", "      <div style={{ margin: \"0 20px 20px\", padding: \"12px 16px\", borderRadius: 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: \"flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\" }}>      {/* patch-add-bulk-navy: the navy bar */}\n        <span style={{ ...font, flex: \"1 1 240px\", fontSize: 12.5, color: C.onNavyMuted }}>{cascadeLabel(\"提交后由 Leap 审核，通过后上架。\", \"Checked by Leap before it goes on sale.\")}</span>\n        <button onClick={onCancel} style={{ ...font, padding: \"10px 18px\", borderRadius: 8, border: \"1px solid rgba(255,255,255,0.25)\", background: \"transparent\", color: \"#fff\", fontSize: 13, fontWeight: 700, cursor: \"pointer\" }}>{f.cancel}</button>\n        <button onClick={handleSubmit} disabled={isSubmitting}", false], ["  const box = { border: `1px solid ${C.line}`, borderRadius: 12, padding: 18, marginBottom: 16 };", "  const box = { border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, marginBottom: 16, background: \"#fff\", overflow: \"hidden\", boxShadow: SHADOW.card };      // patch-add-bulk-navy", false], ["        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, background: C.canvas, borderRadius: 10, marginBottom: 16 }}>\n          <FileSpreadsheet size={22} color={C.torque} />", "        <style>{NAVY_FORM_CSS}</style>\n        <div data-navy-hero=\"\" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 14, marginBottom: 16, boxShadow: SHADOW.navyRaised, flexWrap: 'wrap' }}>\n          <span style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(249,179,23,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><FileSpreadsheet size={22} color={C.signal} /></span>", false], ["          <button onClick={downloadBulkTemplate} style={{ ...font, display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.line}`, background: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>", "          <button onClick={downloadBulkTemplate} style={{ ...font, display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: 'none', background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>", false], ["        {step === 'setup' && (\n          <>\n            <div style={box}>\n              <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 14 }}>{L('这批商品适配的车型', 'Vehicle this batch is for')}</div>", "        {/* patch-add-bulk-navy: where the upload stands */}\n        <div data-testid=\"bulk-steps\" style={{ ...font, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>\n          {[L('选择车型', 'Choose the car'), L('名称语言', 'Name language'), L('上传文件', 'Upload the file'), L('检查每一行', 'Check the rows'), L('导入', 'Import')].map((name, i) => {\n            const reached = i < (step === 'setup' ? 3 : step === 'preview' ? 4 : 5);\n            return (\n              <React.Fragment key={i}>\n                {i > 0 && <span aria-hidden=\"true\" style={{ width: 40, height: 2, background: reached ? C.signal : C.lineStrong }} />}\n                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, color: reached ? C.navy : C.muted }}>\n                  <span style={{ width: 24, height: 24, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, background: reached ? C.signal : C.line, color: reached ? C.onSignal : C.muted }}>{i + 1}</span>{name}\n                </span>\n              </React.Fragment>\n            );\n          })}\n        </div>\n\n        {step === 'setup' && (\n          <>\n            <div style={box}>\n              <NavyStep n={1} title={L('这批商品适配的车型', 'Vehicle this batch is for')} />", false], ["            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16, flexWrap: 'wrap' }}>\n              <span style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{L('商品名称语言', 'Item name language')}</span>", "            <div style={box}>\n            <NavyStep n={2} title={L('商品名称语言', 'Item name language')} />\n            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>", false], ["            </div>\n\n            <label style={{ display: 'block', border: `1.5px dashed ${C.line}`, borderRadius: 10, padding: 28, textAlign: 'center', color: C.muted, cursor: selectedGenerationId && selectedYear ? 'pointer' : 'default', opacity: selectedGenerationId && selectedYear ? 1 : 0.5 }}>", "            </div>\n            </div>\n\n            <div style={box}>\n            <NavyStep n={3} title={L('上传文件', 'Upload the file')} note=\".xlsx\" />\n            <label style={{ display: 'block', border: `2px dashed ${C.navySoft}`, background: '#F4F8FD', borderRadius: 12, padding: 28, textAlign: 'center', color: C.muted, cursor: selectedGenerationId && selectedYear ? 'pointer' : 'default', opacity: selectedGenerationId && selectedYear ? 1 : 0.5 }}>", false], ["              <input type=\"file\" accept=\".xlsx\" style={{ display: 'none' }} onChange={handleFileSelect} disabled={!selectedGenerationId || !selectedYear || isParsing} />\n            </label>\n          </>", "              <input type=\"file\" accept=\".xlsx\" style={{ display: 'none' }} onChange={handleFileSelect} disabled={!selectedGenerationId || !selectedYear || isParsing} />\n            </label>\n            </div>\n          </>", false], ["            <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 10 }}>{L('导入前请检查每一行', 'Check the rows before importing')}</div>", "            <NavyStep n={4} title={L('导入前请检查每一行', 'Check the rows before importing')} />", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-add-bulk-navy`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual.");
