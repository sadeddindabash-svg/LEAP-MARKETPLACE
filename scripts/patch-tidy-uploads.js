#!/usr/bin/env node
/**
 * Uploads tidy-up script (patch-tidy-uploads). Adds services/api/scripts/tidy-uploads.js only; nothing else changes.
 *  - report: how many uploads are used (their name is found anywhere in the database) and how many are not
 *  - --shrink: big photos in use (over 500 KB) made smaller in place, same names (documents such as receipts are left as they are)
 *  - --move-unused: uploads nothing uses, older than 7 days, MOVED (not deleted) to services/api/uploads-unused-<date>
 *   node scripts/patch-tidy-uploads.js            dry run
 *   node scripts/patch-tidy-uploads.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/scripts/tidy-uploads.js", "what": "report, shrink the big photos in use, move the unused uploads aside", "text": "#!/usr/bin/env node\n// patch-tidy-uploads: looks after services/api/uploads.\n//   (from services/api, with the database settings loaded)\n//   node scripts/tidy-uploads.js                         report only: nothing changes\n//   node scripts/tidy-uploads.js --shrink                big photos that ARE used get smaller, in place (same names, links keep working)\n//   node scripts/tidy-uploads.js --move-unused           uploads that nothing uses are MOVED (not deleted) to ../uploads-unused-<date>\n// Safe by design:\n//   - \"used\" = its file name appears anywhere in the database (every text column of every table is searched);\n//   - only Leap's own upload names (32 letters/digits + extension) can be moved; any other file is always kept;\n//   - a file newer than 7 days is never moved (a supplier may be in the middle of adding a product);\n//   - receipts, proofs, licences and other documents are never shrunk;\n//   - a photo is replaced only when the new one is at least 20% smaller.\nconst fs = require('fs');\nconst path = require('path');\nconst db = require('../db/pool');\n\nconst DIR = path.join(__dirname, '..', 'uploads');\nconst args = process.argv.slice(2);\nconst SHRINK = args.includes('--shrink');\nconst MOVE = args.includes('--move-unused');\nconst MIN_AGE_DAYS = 7;\nconst BIG = 500 * 1024;\nconst LONGEST = 1600;\nconst DOC_COLUMN = /receipt|proof|invoice|document|licen|passport|id_card|fapiao|certificate|contract/i;\nconst OURS = /^[0-9a-f]{32}\\.[A-Za-z0-9]{2,5}$/;\nconst PHOTO = /\\.(jpe?g|png|webp)$/i;\nconst mb = (n) => `${(n / 1048576).toFixed(1)} MB`;\n\nasync function usedNames() {\n  // every file name found in the database, and the columns it was found in\n  const used = new Map();\n  const { rows: cols } = await db.query(\n    \"SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'jsonb', 'json') ORDER BY 1, 2\"\n  );\n  for (const c of cols) {\n    const t = `\"${c.table_name.replace(/\"/g, '\"\"')}\"`; const k = `\"${c.column_name.replace(/\"/g, '\"\"')}\"`;\n    const { rows } = await db.query(\n      `SELECT DISTINCT m[1] AS f FROM (SELECT regexp_matches(${k}::text, '([0-9A-Za-z_-]+\\\\.(?:jpe?g|png|webp|gif|mp4|mov|webm|pdf))', 'gi') AS m FROM ${t} WHERE ${k}::text ~* '\\\\.(jpe?g|png|webp|gif|mp4|mov|webm|pdf)') x`\n    );\n    for (const r of rows) {\n      const f = String(r.f);\n      if (!used.has(f)) used.set(f, new Set());\n      used.get(f).add(`${c.table_name}.${c.column_name}`);\n    }\n  }\n  return used;\n}\n\nasync function shrinkOne(file) {\n  let sharp;\n  try { sharp = require('sharp'); } catch (e) { throw new Error('sharp is not installed'); }\n  const full = path.join(DIR, file);\n  const before = fs.statSync(full).size;\n  const img = sharp(full, { failOn: 'error' }).rotate().resize({ width: LONGEST, height: LONGEST, fit: 'inside', withoutEnlargement: true });\n  const ext = path.extname(file).toLowerCase();\n  let out;\n  if (ext === '.png') out = await img.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 }).toBuffer();      // keeps transparency\n  else if (ext === '.webp') out = await img.webp({ quality: 82 }).toBuffer();\n  else out = await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();\n  if (out.length > before * 0.8) return { file, before, after: before, kept: true };\n  const tmp = `${full}.shrinking`;\n  fs.writeFileSync(tmp, out);\n  fs.renameSync(tmp, full);\n  return { file, before, after: out.length, kept: false };\n}\n\n(async () => {\n  const files = fs.readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isFile() && !d.name.startsWith('.')).map((d) => {\n    const st = fs.statSync(path.join(DIR, d.name));\n    return { name: d.name, size: st.size, ageDays: (Date.now() - st.mtimeMs) / 86400000 };\n  });\n  console.log(`uploads: ${files.length} files, ${mb(files.reduce((s, f) => s + f.size, 0))}`);\n  console.log('searching the database for the file names (this can take a minute)...');\n  const used = await usedNames();\n\n  const inUse = files.filter((f) => used.has(f.name));\n  const unused = files.filter((f) => !used.has(f.name) && OURS.test(f.name) && f.ageDays >= MIN_AGE_DAYS);\n  const keptOther = files.filter((f) => !used.has(f.name) && (!OURS.test(f.name) || f.ageDays < MIN_AGE_DAYS));\n  console.log(`used: ${inUse.length} files, ${mb(inUse.reduce((s, f) => s + f.size, 0))}`);\n  console.log(`not used (older than ${MIN_AGE_DAYS} days): ${unused.length} files, ${mb(unused.reduce((s, f) => s + f.size, 0))}`);\n  console.log(`not used but kept anyway (newer, or not a Leap upload name): ${keptOther.length} files`);\n\n  const toShrink = inUse.filter((f) => PHOTO.test(f.name) && f.size > BIG && ![...used.get(f.name)].some((col) => DOC_COLUMN.test(col)));\n  const docs = inUse.filter((f) => PHOTO.test(f.name) && f.size > BIG && [...used.get(f.name)].some((col) => DOC_COLUMN.test(col)));\n  console.log(`\\nbig photos in use to shrink: ${toShrink.length}${docs.length ? ` (and ${docs.length} big document photo(s) left as they are)` : ''}`);\n  for (const f of toShrink) console.log(`  ${mb(f.size)}  ${f.name}  (${[...used.get(f.name)].join(', ')})`);\n\n  if (SHRINK) {\n    let b = 0; let a = 0;\n    for (const f of toShrink) {\n      try {\n        const r = await shrinkOne(f.name);\n        b += r.before; a += r.after;\n        console.log(r.kept ? `  kept    ${f.name} (it would not get much smaller)` : `  shrunk  ${f.name}  ${mb(r.before)} -> ${mb(r.after)}`);\n      } catch (e) { console.log(`  FAILED  ${f.name}: ${e.message} (kept as it was)`); }\n    }\n    console.log(`shrinking done: ${mb(b)} -> ${mb(a)}`);\n  }\n\n  if (MOVE && unused.length) {\n    const stamp = new Date().toISOString().slice(0, 10);\n    const to = path.join(DIR, '..', `uploads-unused-${stamp}`);\n    fs.mkdirSync(to, { recursive: true });\n    let n = 0;\n    for (const f of unused) {\n      try { fs.renameSync(path.join(DIR, f.name), path.join(to, f.name)); n += 1; } catch (e) { console.log(`  could not move ${f.name}: ${e.message}`); }\n    }\n    console.log(`\\nmoved ${n} unused file(s) to ${to}`);\n    console.log('Nothing is deleted. If all is well after a week, delete that folder; to undo, move its files back into uploads.');\n  }\n  if (!SHRINK && !MOVE) console.log('\\nReport only: nothing changed. Add --shrink and/or --move-unused to act.');\n  await db.end?.();\n  process.exit(0);\n})().catch((e) => { console.error('Stopped:', e.message); process.exit(1); });\n"}], "replaced": [], "anchored": []};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-tidy-uploads`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual, and run the script on the server (see the steps).");
