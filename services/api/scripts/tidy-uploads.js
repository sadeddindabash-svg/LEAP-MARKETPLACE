#!/usr/bin/env node
// patch-tidy-uploads: looks after services/api/uploads.
//   (from services/api, with the database settings loaded)
//   node scripts/tidy-uploads.js                         report only: nothing changes
//   node scripts/tidy-uploads.js --shrink                big photos that ARE used get smaller, in place (same names, links keep working)
//   node scripts/tidy-uploads.js --move-unused           uploads that nothing uses are MOVED (not deleted) to ../uploads-unused-<date>
// Safe by design:
//   - "used" = its file name appears anywhere in the database (every text column of every table is searched);
//   - only Leap's own upload names (32 letters/digits + extension) can be moved; any other file is always kept;
//   - a file newer than 7 days is never moved (a supplier may be in the middle of adding a product);
//   - receipts, proofs, licences and other documents are never shrunk;
//   - a photo is replaced only when the new one is at least 20% smaller.
const fs = require('fs');
const path = require('path');
const db = require('../db/pool');

const DIR = path.join(__dirname, '..', 'uploads');
const args = process.argv.slice(2);
const SHRINK = args.includes('--shrink');
const MOVE = args.includes('--move-unused');
const MIN_AGE_DAYS = 7;
const BIG = 500 * 1024;
const LONGEST = 1600;
const DOC_COLUMN = /receipt|proof|invoice|document|licen|passport|id_card|fapiao|certificate|contract/i;
const OURS = /^[0-9a-f]{32}\.[A-Za-z0-9]{2,5}$/;
const PHOTO = /\.(jpe?g|png|webp)$/i;
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

async function usedNames() {
  // every file name found in the database, and the columns it was found in
  const used = new Map();
  const { rows: cols } = await db.query(
    "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'jsonb', 'json') ORDER BY 1, 2"
  );
  for (const c of cols) {
    const t = `"${c.table_name.replace(/"/g, '""')}"`; const k = `"${c.column_name.replace(/"/g, '""')}"`;
    const { rows } = await db.query(
      `SELECT DISTINCT m[1] AS f FROM (SELECT regexp_matches(${k}::text, '([0-9A-Za-z_-]+\\.(?:jpe?g|png|webp|gif|mp4|mov|webm|pdf))', 'gi') AS m FROM ${t} WHERE ${k}::text ~* '\\.(jpe?g|png|webp|gif|mp4|mov|webm|pdf)') x`
    );
    for (const r of rows) {
      const f = String(r.f);
      if (!used.has(f)) used.set(f, new Set());
      used.get(f).add(`${c.table_name}.${c.column_name}`);
    }
  }
  return used;
}

async function shrinkOne(file) {
  let sharp;
  try { sharp = require('sharp'); } catch (e) { throw new Error('sharp is not installed'); }
  const full = path.join(DIR, file);
  const before = fs.statSync(full).size;
  const img = sharp(full, { failOn: 'error' }).rotate().resize({ width: LONGEST, height: LONGEST, fit: 'inside', withoutEnlargement: true });
  const ext = path.extname(file).toLowerCase();
  let out;
  if (ext === '.png') out = await img.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 }).toBuffer();      // keeps transparency
  else if (ext === '.webp') out = await img.webp({ quality: 82 }).toBuffer();
  else out = await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  if (out.length > before * 0.8) return { file, before, after: before, kept: true };
  const tmp = `${full}.shrinking`;
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, full);
  return { file, before, after: out.length, kept: false };
}

(async () => {
  const files = fs.readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isFile() && !d.name.startsWith('.')).map((d) => {
    const st = fs.statSync(path.join(DIR, d.name));
    return { name: d.name, size: st.size, ageDays: (Date.now() - st.mtimeMs) / 86400000 };
  });
  console.log(`uploads: ${files.length} files, ${mb(files.reduce((s, f) => s + f.size, 0))}`);
  console.log('searching the database for the file names (this can take a minute)...');
  const used = await usedNames();

  const inUse = files.filter((f) => used.has(f.name));
  const unused = files.filter((f) => !used.has(f.name) && OURS.test(f.name) && f.ageDays >= MIN_AGE_DAYS);
  const keptOther = files.filter((f) => !used.has(f.name) && (!OURS.test(f.name) || f.ageDays < MIN_AGE_DAYS));
  console.log(`used: ${inUse.length} files, ${mb(inUse.reduce((s, f) => s + f.size, 0))}`);
  console.log(`not used (older than ${MIN_AGE_DAYS} days): ${unused.length} files, ${mb(unused.reduce((s, f) => s + f.size, 0))}`);
  console.log(`not used but kept anyway (newer, or not a Leap upload name): ${keptOther.length} files`);

  const toShrink = inUse.filter((f) => PHOTO.test(f.name) && f.size > BIG && ![...used.get(f.name)].some((col) => DOC_COLUMN.test(col)));
  const docs = inUse.filter((f) => PHOTO.test(f.name) && f.size > BIG && [...used.get(f.name)].some((col) => DOC_COLUMN.test(col)));
  console.log(`\nbig photos in use to shrink: ${toShrink.length}${docs.length ? ` (and ${docs.length} big document photo(s) left as they are)` : ''}`);
  for (const f of toShrink) console.log(`  ${mb(f.size)}  ${f.name}  (${[...used.get(f.name)].join(', ')})`);

  if (SHRINK) {
    let b = 0; let a = 0;
    for (const f of toShrink) {
      try {
        const r = await shrinkOne(f.name);
        b += r.before; a += r.after;
        console.log(r.kept ? `  kept    ${f.name} (it would not get much smaller)` : `  shrunk  ${f.name}  ${mb(r.before)} -> ${mb(r.after)}`);
      } catch (e) { console.log(`  FAILED  ${f.name}: ${e.message} (kept as it was)`); }
    }
    console.log(`shrinking done: ${mb(b)} -> ${mb(a)}`);
  }

  if (MOVE && unused.length) {
    const stamp = new Date().toISOString().slice(0, 10);
    const to = path.join(DIR, '..', `uploads-unused-${stamp}`);
    fs.mkdirSync(to, { recursive: true });
    let n = 0;
    for (const f of unused) {
      try { fs.renameSync(path.join(DIR, f.name), path.join(to, f.name)); n += 1; } catch (e) { console.log(`  could not move ${f.name}: ${e.message}`); }
    }
    console.log(`\nmoved ${n} unused file(s) to ${to}`);
    console.log('Nothing is deleted. If all is well after a week, delete that folder; to undo, move its files back into uploads.');
  }
  if (!SHRINK && !MOVE) console.log('\nReport only: nothing changed. Add --shrink and/or --move-unused to act.');
  await db.end?.();
  process.exit(0);
})().catch((e) => { console.error('Stopped:', e.message); process.exit(1); });
