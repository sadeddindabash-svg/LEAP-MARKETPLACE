#!/usr/bin/env node
/* patch-describe-part-only (API + database):
 *   - Leap's automatic descriptions are only about the part: what it is, what it does, and which car it is made for (years only when the seller
 *     confirmed them). No more "the seller gave no model years…", "please compare / match the OE number…" or the Leap hub check. A text that
 *     would be too short gets a sentence about the part (a direct replacement that fits in place of the original).
 *   - migration 221: the same sentences (and the older "OE number X.", "Ships from China with tracking", "listed on Leap by a checked
 *     supplier") are removed from every saved description, English and Arabic, live products too. Safe to run twice.
 *   Push and deploy (the deploy runs the migration).
 *   node scripts/patch-describe-part-only.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-describe-part-only";
const FILES = [
{
"path": "services/api/src/modules/productFlow/describe.js",
"edits": [
{
"old": "  const k = v % 2;\n  const closeEn = [\n    confirmed ? null : 'The seller gave no model years, so please check that the OE number matches your car.',\n    'Please compare the OE number with your old part before ordering.',\n    'Every order is checked at the Leap hub before it ships.',\n  ].filter(Boolean);\n  const closeAr = [\n    confirmed ? null : 'لم يحدد البائع سنوات الصنع، لذا يرجى التأكد من مطابقة رقم OE لسيارتك.',\n    'يرجى مطابقة رقم القطعة الأصلي مع القطعة القديمة قبل الطلب.',\n    'يتم فحص كل طلب في مركز ليب قبل الشحن.',\n  ].filter(Boolean);\n  const build = (open, does, close) => {\n    let t = clean(open[v]);\n    for (const s of [does[k], does[1 - k]].filter(Boolean)) { if (`${t} ${s}`.length <= MAX) { t = `${t} ${s}`; break; } }\n    for (const s of close) if (`${t} ${s}`.length <= MAX) t = `${t} ${s}`;\n    if (t.length > MAX) t = t.slice(0, MAX).replace(/[,،]?\\s+\\S*$/, '').replace(/[,،]$/, '') + '.';\n    return t;\n  };\n  let en = build(openEn, doesEn, closeEn);\n  let ar = build(openAr, doesAr, closeAr);\n  if (en.length < MIN) en = clean(`${en} This part is listed on Leap by a checked supplier.`);\n  if (ar.length < MIN) ar = clean(`${ar} هذه القطعة معروضة على ليب من مورّد موثّق.`);\n  return { en, ar, version: v, versions: VERSIONS, from };",
"new": "  const k = v % 2;\n  // patch-describe-part-only: the text is only about the part (what it is, what it does, where it is used): no sentence about model years\n  // the seller did not give, about checking the OE number, or about the hub check\n  const closeEn = [];\n  const closeAr = [];\n  const build = (open, does, close) => {\n    let t = clean(open[v]);\n    for (const s of [does[k], does[1 - k]].filter(Boolean)) { if (`${t} ${s}`.length <= MAX) t = `${t} ${s}`; if (t.length >= MIN) break; }      // patch-describe-part-only: both when the first is not enough\n    for (const s of close) if (`${t} ${s}`.length <= MAX) t = `${t} ${s}`;\n    if (t.length > MAX) t = t.slice(0, MAX).replace(/[,،]?\\s+\\S*$/, '').replace(/[,،]$/, '') + '.';\n    return t;\n  };\n  let en = build(openEn, doesEn, closeEn);\n  let ar = build(openAr, doesAr, closeAr);\n  if (en.length < MIN) en = clean(`${en} ${cap(subjEn)} is a direct replacement for the original part and fits in its place.`);      // patch-describe-part-only\n  if (ar.length < MIN) ar = clean(`${ar} ${subjAr} بديل مباشر للقطعة الأصلية ويُركّب في مكانها.`);\n  return { en, ar, version: v, versions: VERSIONS, from };"
}
]
},
{
"path": "services/api/db/migrations/221_describe_part_only.sql",
"create": "-- patch-describe-part-only: a product's description is only about the part (what it is, what it does, which car it is made for).\n-- This removes, from every saved description (live products too), the sentences Leap's automatic writer used to add:\n-- \"the seller gave no model years…\", \"please compare / match the OE number…\", \"OE number X.\", the Leap hub check, \"ships from China with\n-- tracking\" and \"listed on Leap by a checked supplier\" (English and Arabic). A text that becomes shorter than 100 characters gets one\n-- sentence about the part. Safe to run twice: the second time nothing matches.\nWITH c AS (\n  SELECT id,\n    btrim(regexp_replace(regexp_replace(\n      replace(replace(replace(replace(replace(replace(replace(coalesce(description, ''),\n        'The seller gave no model years, so please check that the OE number matches your car.', ''),\n        'Please compare the OE number with your old part before ordering.', ''),\n        'Please match the OE number with your old part.', ''),\n        'Every order is checked at the Leap hub before it ships.', ''),\n        'Checked at the Leap hub before it ships.', ''),\n        'Ships from China with tracking.', ''),\n        'This part is listed on Leap by a checked supplier.', ''),\n      '\\s*OE number \\S+\\.', '', 'g'), '\\s{2,}', ' ', 'g')) AS en\n  FROM products\n  WHERE description ~ '(model years, so please check|compare the OE number|match the OE number|Leap hub before it ships|Ships from China with tracking|listed on Leap by a checked supplier|OE number \\S+\\.)'\n)\nUPDATE products p\nSET description = CASE WHEN length(c.en) BETWEEN 1 AND 99 THEN c.en || ' This part is a direct replacement for the original and fits in its place.' ELSE c.en END\nFROM c WHERE p.id = c.id;\n\nWITH c AS (\n  SELECT id,\n    btrim(regexp_replace(\n      replace(replace(replace(replace(replace(replace(replace(coalesce(description_ar, ''),\n        'لم يحدد البائع سنوات الصنع، لذا يرجى التأكد من مطابقة رقم OE لسيارتك.', ''),\n        'يرجى مطابقة رقم القطعة الأصلي مع القطعة القديمة قبل الطلب.', ''),\n        'يرجى مطابقة رقم القطعة الأصلي مع القطعة القديمة.', ''),\n        'يتم فحص كل طلب في مركز ليب قبل الشحن.', ''),\n        'يتم فحصه في مركز ليب قبل الشحن.', ''),\n        'يُشحن من الصين مع رقم تتبع.', ''),\n        'هذه القطعة معروضة على ليب من مورّد موثّق.', ''),\n      '\\s{2,}', ' ', 'g')) AS ar\n  FROM products\n  WHERE description_ar ~ '(لم يحدد البائع سنوات الصنع|يرجى مطابقة رقم القطعة الأصلي|في مركز ليب قبل الشحن|يُشحن من الصين مع رقم تتبع|معروضة على ليب من مورّد موثّق)'\n)\nUPDATE products p\nSET description_ar = CASE WHEN length(c.ar) BETWEEN 1 AND 99 THEN c.ar || ' هذه القطعة بديل مباشر للقطعة الأصلية وتُركّب في مكانها.' ELSE c.ar END\nFROM c WHERE p.id = c.id;\n"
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
