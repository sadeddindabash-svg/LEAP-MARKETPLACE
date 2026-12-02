#!/usr/bin/env node
/**
 * Supplier portal opens faster: its one 2.1 MB JavaScript file is split.
 *  - Excel (exceljs, about 1 MB) is downloaded only when an Excel file is made or read (export, bulk template, bulk upload).
 *  - React and the charts go in their own files: they rarely change, so after a deploy suppliers keep them in the browser cache
 *    and only download the portal's own file again.
 *  - Nothing on screen changes.
 *   node scripts/patch-supplier-split-files.js            dry run
 *   node scripts/patch-supplier-split-files.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "Excel loaded only when needed", "done": "// patch-supplier-split-files", "pairs": [["import ExcelJS from \"exceljs\";\n", "// patch-supplier-split-files: Excel (exceljs, about 1 MB) is downloaded only when an Excel file is made or read, not when the portal opens\nconst loadExcelJS = () => import(\"exceljs\").then((m) => m.default || m);\n", false], ["  const workbook = new ExcelJS.Workbook();\n", "  const ExcelJS = await loadExcelJS();\n  const workbook = new ExcelJS.Workbook();\n", true]]}, {"file": "apps/supplier-portal/src/exportToExcel.js", "what": "Excel loaded only when needed", "done": "// patch-supplier-split-files", "pairs": [["import ExcelJS from \"exceljs\";\n", "// patch-supplier-split-files: Excel (exceljs, about 1 MB) is downloaded only when an Excel file is made or read, not when the portal opens\nconst loadExcelJS = () => import(\"exceljs\").then((m) => m.default || m);\n", false], ["  const workbook = new ExcelJS.Workbook();\n", "  const ExcelJS = await loadExcelJS();\n  const workbook = new ExcelJS.Workbook();\n", false]]}]};
const VITE_DONE = "// patch-supplier-split-files";
const VITE_FN = "// patch-supplier-split-files: React and the charts go in their own files. They rarely change, so suppliers keep them in the\n// browser cache after a deploy and only download the portal's own (smaller) file again. Excel is loaded only when used.\nfunction leapChunks(id) {\n  if (!id.includes(\"node_modules\")) return undefined;\n  if (/[\\\\/]node_modules[\\\\/](react|react-dom|scheduler)[\\\\/]/.test(id)) return \"react\";\n  if (/[\\\\/]node_modules[\\\\/](recharts|recharts-scale|react-smooth|victory-vendor|d3-[^\\\\/]+|internmap|decimal\\.js-light|eventemitter3|lodash|fast-equals|tiny-invariant|react-transition-group|dom-helpers|clsx|es-toolkit)[\\\\/]/.test(id)) return \"charts\";\n  return undefined;\n}\n";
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
// patch-supplier-split-files: vite.config — the big libraries (React, the charts) in their own files
{
  const names = ['vite.config.js', 'vite.config.mjs', 'vite.config.ts', 'vite.config.mts'].map((n) => `apps/supplier-portal/${n}`);
  const viteFile = names.find((f) => read(f) !== null);
  if (!viteFile) { console.log('MISSING   apps/supplier-portal/vite.config.js: not found. Run this from D:\\LEAP-MARKETPLACE.'); problems++; }
  else edit(viteFile, 'build: React and the charts in their own files (kept in the browser cache across deploys)', VITE_DONE, (s) => {
    if (/manualChunks/.test(s)) return { why: 'it already has its own manualChunks' };
    let out = s;
    const b = out.match(/\bbuild\s*:\s*\{/);
    if (b) {
      if (/rollupOptions/.test(out)) return { why: 'it already has its own rollupOptions' };
      const at = b.index + b[0].length;
      out = out.slice(0, at) + '\n    rollupOptions: { output: { manualChunks: leapChunks } },      // patch-supplier-split-files' + out.slice(at);
    } else {
      const d = out.match(/defineConfig\(\s*(\([^)]*\)\s*=>\s*\(\s*)?\{/) || out.match(/export\s+default\s*\{/);
      if (!d) return { why: 'its defineConfig({ ... }) was not found' };
      const at = d.index + d[0].length;
      out = out.slice(0, at) + '\n  build: { rollupOptions: { output: { manualChunks: leapChunks } } },      // patch-supplier-split-files' + out.slice(at);
    }
    const e = out.indexOf('export default');
    if (e < 0) return { why: '"export default" was not found' };
    const fn = /\.m?ts$/.test(viteFile) ? VITE_FN.replace('leapChunks(id)', 'leapChunks(id: string)') : VITE_FN;
    return out.slice(0, e) + fn + '\n' + out.slice(e);
  });
}
// other files that still load Excel at the start (they keep working; they just keep Excel in the first download)
{
  const dir = path.join(root, 'apps/supplier-portal/src');
  const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? (x.name === 'node_modules' ? [] : walk(path.join(d, x.name))) : [path.join(d, x.name)])) : []);
  for (const f of walk(dir)) {
    if (!/\.(jsx?|tsx?)$/.test(f) || /\.test\./.test(f) || /App\.jsx$|exportToExcel\.js$/.test(f)) continue;
    if (/^import .* from ["']exceljs["']/m.test(fs.readFileSync(f, 'utf8'))) console.log(`note      ${path.relative(root, f)} also loads Excel at the start (send it if you want it changed too)`);
  }
}
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-split-files`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\supplier-portal, npm run build (it must pass; it now lists several files under dist/assets), cd ..\\.., push and deploy as usual.");
