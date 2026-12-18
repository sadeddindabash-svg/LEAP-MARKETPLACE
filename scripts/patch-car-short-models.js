#!/usr/bin/env node
/* patch-car-short-models: "Add from a file" finds cars whose model name is one letter or only digits, written after the brand:
 *   "NETA U" / "哪吒U" -> NETA U (was "Car not in Leap's list"), and NETA V and X, Lynk & Co 01-06 and 900, MG3/6/7, ZEEKR 001/007/009/X,
 *   AION V, Baojun 510, ROX 01, M-Hero 817/917, eπ 007/008. Checked on all 970 models of the car list: 23 more found, none changed.
 *   Such a short name alone ("U") is still not taken as a car. A brand written "Hozon (Neta)" is also found by "Neta".
 *   node scripts/patch-car-short-models.js --write
 */
const DONE = 'Then push and deploy (no app build needed), and read the file again.';
const M = "patch-car-short-models";
const FILES = [
{
"path": "services/api/src/modules/smartImport/cars.js",
"edits": [
{
"old": "const BRAND_ALIASES = { 'li auto': ['lixiang', '理想', 'li'], 'mercedes-benz': ['mercedes', 'benz', '奔驰', 'mercedesbenz'], 'great wall': ['长城', 'gwm'],\n  haval: ['哈弗', '哈佛'], jetour: ['捷途'], chery: ['奇瑞'], geely: ['吉利'], byd: ['比亚迪'], changan: ['长安'], tesla: ['特斯拉'], volkswagen: ['vw', '大众'] };\n",
"new": "const BRAND_ALIASES = { 'li auto': ['lixiang', '理想', 'li'], 'mercedes-benz': ['mercedes', 'benz', '奔驰', 'mercedesbenz'], 'great wall': ['长城', 'gwm'],\n  haval: ['哈弗', '哈佛'], neta: ['哪吒', 'hozon', '合众'], jetour: ['捷途'], chery: ['奇瑞'], geely: ['吉利'], byd: ['比亚迪'], changan: ['长安'], tesla: ['特斯拉'], volkswagen: ['vw', '大众'] };\n"
},
{
"old": "  const brandKeys = brands.map((b) => {\n    const keys = new Set([b.name, b.name_zh].filter(Boolean).flatMap((n) => String(n).split('/')).map(compact).filter((k) => k.length >= 2));\n    for (const [k, extra] of Object.entries(BRAND_ALIASES)) if (keys.has(compact(k)) || extra.some((e) => keys.has(compact(e)))) extra.forEach((e) => keys.add(compact(e)));",
"new": "  const brandKeys = brands.map((b) => {\n    // patch-car-short-models: \"Hozon (Neta)\" -> \"hozon\" and \"neta\" too (the name in brackets is a name of its own)\n    const keys = new Set([b.name, b.name_zh].filter(Boolean).flatMap((n) => String(n).split('/')).flatMap((n) => [n, ...String(n).split(/[()（）]/)]).map(compact).filter((k) => k.length >= 2));\n    for (const [k, extra] of Object.entries(BRAND_ALIASES)) if (keys.has(compact(k)) || extra.some((e) => keys.has(compact(e)))) extra.forEach((e) => keys.add(compact(e)));"
},
{
"old": "    const usable = [...aliases].filter((a) => a.length >= 2 && !/^\\d+$/.test(a));\n    return { model: m, brand: b, aliases: usable, years: [...(yearsOf.get(m.id) || [])].sort((x, y) => x - y) };\n  });",
"new": "    const usable = [...aliases].filter((a) => a.length >= 2 && !/^\\d+$/.test(a));\n    // patch-car-short-models: a one-letter or digits-only name (\"U\", \"V\", \"S\", \"01\", \"5\") is matched only right after the brand's name\n    // (\"NETA U\" -> Neta U, \"Lynk & Co 01\"), never on its own; a model whose own name starts with the brand (\"Neta U\") gives \"u\" too\n    const short = new Set([...aliases].filter((a) => a && !usable.includes(a)));\n    for (const n of [m.name, m.name_zh].filter(Boolean).flatMap((x) => String(x).split('/'))) {\n      const c = compact(n);\n      for (const k of bk) if (c.startsWith(k) && c.length > k.length && c.length <= k.length + 1) short.add(c.slice(k.length));\n    }\n    return { model: m, brand: b, aliases: usable, short: [...short], years: [...(yearsOf.get(m.id) || [])].sort((x, y) => x - y) };\n  });"
},
{
"old": "  if (brands.length) found = pick(list.models.filter((m) => brands.some((b) => b.id === m.brand.id)));\n  if (!found.length) {",
"new": "  if (brands.length) found = pick(list.models.filter((m) => brands.some((b) => b.id === m.brand.id)));\n  if (!found.length && brands.length) {      // patch-car-short-models: \"NETA U\": the brand's name, then a one-letter or number model\n    const tokens = base.split(/\\|+/).filter(Boolean);\n    const after = base.startsWith('|') || base !== ctext ? tokens : [];\n    found = list.models.filter((m) => brands.some((b) => b.id === m.brand.id) && (m.short || []).some((a) => after.includes(a)));\n  }\n  if (!found.length) {"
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
