#!/usr/bin/env node
/* patch-photo-bg-size (API): on a background from the library the part is as big as on the plain grey: Settings > Product photos > Part size
 *   (it was about 62% whatever the setting), with only a little variety (at most 3% either way). Photos already approved keep their picture.
 *   Needs patch-photo-backgrounds. Push and deploy.
 *   node scripts/patch-photo-bg-size.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-photo-bg-size";
const FILES = [
{
"path": "services/api/src/modules/productPhotos/background.js",
"edits": [
{
"old": " * The same product photo and background always give the same picture (the \"seed\").\n *   placeOnBackground(cutout, background, { seed, fillPct }) -> webp buffer, 1000 x 1000",
"new": " * The same product photo and background always give the same picture (the \"seed\").\n * patch-photo-bg-size: the part is as big as on the plain grey: Settings > Product photos > Part size (fillPct, of the part's own longer side, before\n * it is turned), with only a little variety (at most 3% either way).\n *   placeOnBackground(cutout, background, { seed, fillPct }) -> webp buffer, 1000 x 1000"
},
{
"old": "  mean = mean.map((v) => v / (S * S));\n  // the part: turned a little, sized to fill about fillPct of the square\n  const angle = between(-4.5, 4.5);\n  const turned = await sharp(cutout).ensureAlpha().rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();\n  const meta = await sharp(turned).metadata();\n  const want = (S * Math.max(0.45, Math.min(0.8, fillPct / 100)) * between(0.94, 1.02)) / Math.max(meta.width, meta.height);\n  const pw = Math.max(1, Math.round(meta.width * want)); const ph = Math.max(1, Math.round(meta.height * want));\n  const P = await sharp(turned).resize(pw, ph, { fit: 'fill', kernel: want > 1 ? 'lanczos3' : 'mitchell' }).ensureAlpha().raw().toBuffer();\n  const ox = Math.round((S - pw) / 2 + between(-0.04, 0.04) * S); const oy = Math.round((S - ph) / 2 + between(-0.035, 0.02) * S);",
"new": "  mean = mean.map((v) => v / (S * S));\n  // the part: sized like on the plain grey (its longer side = fillPct of the square, give or take 3%), then turned a little\n  const angle = between(-4.5, 4.5);\n  const meta0 = await sharp(cutout).metadata();\n  const want = (S * Math.max(0.5, Math.min(0.92, fillPct / 100)) * between(0.97, 1.03)) / Math.max(meta0.width, meta0.height);\n  const sized = await sharp(cutout).ensureAlpha().resize(Math.max(1, Math.round(meta0.width * want)), Math.max(1, Math.round(meta0.height * want)), { fit: 'fill', kernel: want > 1 ? 'lanczos3' : 'mitchell' }).png().toBuffer();\n  const turned = await sharp(sized).rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });\n  const pw = turned.info.width; const ph = turned.info.height; const P = turned.data;\n  const ox = Math.round((S - pw) / 2 + between(-0.04, 0.04) * S); const oy = Math.round((S - ph) / 2 + between(-0.035, 0.02) * S);"
}
]
},
{
"path": "services/api/src/modules/productPhotos/routes.js",
"edits": [
{
"old": "        if (!bg) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'This background is not in the library (or is switched off)' }); }\n        const pic = await placeOnBackground(await readPhoto(job.cutout_url), await readPhoto(bg.url), { seed: `${job.original_url}|${bg.id}` });\n        newUrl = await savePhoto(pic); backgroundId = Number(bg.id);",
"new": "        if (!bg) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'This background is not in the library (or is switched off)' }); }\n        const pic = await placeOnBackground(await readPhoto(job.cutout_url), await readPhoto(bg.url), { seed: `${job.original_url}|${bg.id}`, fillPct: (await getRules()).fillPct }      /* patch-photo-bg-size: the Part size setting */);\n        newUrl = await savePhoto(pic); backgroundId = Number(bg.id);"
},
{
"old": "    if (!bg) return res.status(404).json({ error: 'No such background' });\n    const key = `${job.cutout_url}|${bg.id}`;\n    let pic = previews.get(key);\n    if (!pic) {\n      pic = await placeOnBackground(await readPhoto(job.cutout_url), await readPhoto(bg.url), { seed: `${job.original_url}|${bg.id}` });\n      previews.set(key, pic); if (previews.size > 60) previews.delete(previews.keys().next().value);",
"new": "    if (!bg) return res.status(404).json({ error: 'No such background' });\n    const key = `${job.cutout_url}|${bg.id}|${(await getRules()).fillPct}`;      // patch-photo-bg-size: a new Part size makes new previews\n    let pic = previews.get(key);\n    if (!pic) {\n      pic = await placeOnBackground(await readPhoto(job.cutout_url), await readPhoto(bg.url), { seed: `${job.original_url}|${bg.id}`, fillPct: (await getRules()).fillPct }      /* patch-photo-bg-size: the Part size setting */);\n      previews.set(key, pic); if (previews.size > 60) previews.delete(previews.keys().next().value);"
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
