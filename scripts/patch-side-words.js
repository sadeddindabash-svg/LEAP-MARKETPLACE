#!/usr/bin/env node
/* patch-side-words (API): the left / right side in a supplier's product name.
 *   - L, 左, LH = Left · R, 右, RH = Right · FL FR RL RR, 左前 右前 左后 右后 = Front/Rear Left/Right · L/R, 左右通用 = fits either side ·
 *     L+R, 一对, 成对 = a pair · 左右 alone: the admin is asked to check the side (review window problem).
 *   - These words are taken out before the name is translated, and Leap writes the side itself: "…, Left" / "…، يسار" (يمين / يسار in Arabic).
 *   - Fixed: 1.5L (engine size) and R18 (wheel size) are not sides; 左后视镜 is a left mirror (not rear); LH / RH are read; 上 / 下 = Upper / Lower.
 *   - The automatic description uses the side the name says when no position was chosen.
 *   New products only: saved names stay as they are. Needs patch-describe-part-only. Push and deploy.
 *   node scripts/patch-side-words.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-side-words";
const FILES = [
{
"path": "services/api/src/modules/smartImport/partWords.js",
"edits": [
{
"old": "\n// position words in the item name (the name says where the part goes): longest first\nconst POS = [\n  [/左前|前左|FL\\b/i, 'Front-Left'], [/右前|前右|FR\\b/i, 'Front-Right'], [/左后|后左|RL\\b/i, 'Rear-Left'], [/右后|后右|RR\\b/i, 'Rear-Right'],\n];\n/** \"后杠支架 左\" -> \"Rear-Left\", \"安全带 右前\" -> \"Front-Right\", \"LED大灯 L\" -> \"Left\". Only what the name says; null when it says nothing. */\nfunction positionFromName(name) {\n  const s = String(name || '');\n  for (const [re, p] of POS) if (re.test(s)) return p;\n  const left = /左|(^|[^A-Za-z])L([^A-Za-z]|$)|\\(L\\)|（L）/.test(s);\n  const right = /右|(^|[^A-Za-z])R([^A-Za-z]|$)|\\(R\\)|（R）/.test(s);\n  const front = /^前|前(保|杠|大灯|雾灯|门|叶子板|翼子板|挡|刹车|减震|避震|标|牌照|拖车|中网)|[\\s(（]前([\\s)）]|$)/.test(s);\n  const rear = /^后|后(保|杠|尾|门|叶子板|翼子板|挡|刹车|减震|避震|标|牌照|拖车|雾灯|视镜)|[\\s(（]后([\\s)）]|$)/.test(s);\n  if (/后视镜|倒车镜/.test(s) && !/后视镜.*后|后.*后视镜/.test(s.replace(/后视镜|倒车镜/, ''))) {      // 后视镜 is a mirror, not \"rear\"\n    if (left) return 'Left';\n    if (right) return 'Right';\n    return null;\n  }\n  const fr = front && !rear ? 'Front' : rear && !front ? 'Rear' : null;\n  const lr = left && !right ? 'Left' : right && !left ? 'Right' : null;\n  if (fr && lr) return `${fr}-${lr}`;",
"new": "\n// patch-side-words: the side is read by productFlow/sideWords.js (one reader for the position and the name): LH / RH too, a number next to\n// L / R is not a side (1.5L, R18), 左后视镜 is a left mirror (not rear), and a pair or \"either side\" (L+R, L/R, 左右…) has no one side.\n// 上 / 下 at the start or after a side word = Upper / Lower when the name says nothing about front or rear.\n/** \"后杠支架 左\" -> \"Rear-Left\", \"安全带 右前\" -> \"Front-Right\", \"LED大灯 L\" -> \"Left\". Only what the name says; null when it says nothing. */\nfunction positionFromName(name) {\n  const s = String(name || '');\n  const { readSides } = require('../productFlow/sideWords');\n  const side = readSides(s);\n  const lr = side.kind === 'left' ? 'Left' : side.kind === 'right' ? 'Right' : null;\n  let fr = side.corner;\n  if (!fr) {\n    const front = /^前|前(保|杠|大灯|雾灯|门|叶子板|翼子板|挡|刹车|减震|避震|标|牌照|拖车|中网)|[\\s(（]前([\\s)）]|$)/.test(s);\n    const rear = /^后(?!视镜)|后(保|杠|尾|门|叶子板|翼子板|挡|刹车|减震|避震|标|牌照|拖车|雾灯)|[\\s(（]后([\\s)）]|$)/.test(s.replace(/后视镜|倒车镜/g, ''));\n    fr = front && !rear ? 'Front' : rear && !front ? 'Rear' : null;\n  }\n  if (!fr) {\n    const up = /(^|[\\s左右前后(（])上(?![海])/.test(s); const down = /(^|[\\s左右前后(（])下(?![载单])/.test(s);\n    fr = up && !down ? 'Upper' : down && !up ? 'Lower' : null;\n  }\n  if (fr && lr) return `${fr}-${lr}`;"
}
]
},
{
"path": "services/api/src/modules/productFlow/sideWords.js",
"create": "'use strict';\n// patch-side-words: the left / right side in a supplier's product name. Machine translation often keeps \"L\" / \"R\" as letters or misses \"LH\" / \"RH\",\n// so these words are taken out of the name before it is translated, and Leap writes the side itself:\n//   English \"…, Left\" / \"…, Right\" / \"…, Front Left\" · Arabic \"…، يسار\" / \"…، يمين\" / \"…، أمامي يسار\"\n//   L / 左 / LH = Left · R / 右 / RH = Right · FL FR RL RR, 左前 右前 左后 右后 = Front/Rear Left/Right\n//   L/R, 左/右, 左右通用, 通用 (with 左右) = one part that fits either side · L+R, 左+右, 一对, 成对 = a pair (both sides)\n//   左右 alone = not clear: no side is written and the admin is asked to check the side.\n// A letter next to a number or another letter is never a side: 1.5L is an engine size, R18 a wheel size, LED / LHD / RHD are words.\n// 左舵 / 右舵 (the car's steering side) are not a part's side.\n\nconst L1 = '(?<![A-Za-z0-9.])';      // not after a letter, a digit or a dot\nconst R1 = '(?![A-Za-z0-9])';         // not before a letter or a digit\nconst re = (s, f = '') => new RegExp(s, f);\n\nconst PAIR = [re(`${L1}L\\\\s*\\\\+\\\\s*R${R1}`, 'i'), re(`${L1}R\\\\s*\\\\+\\\\s*L${R1}`, 'i'), /左\\s*\\+\\s*右|右\\s*\\+\\s*左/, /一对|成对|左右一对|一套左右/];\nconst EITHER = [re(`${L1}L\\\\s*/\\\\s*R${R1}`, 'i'), re(`${L1}R\\\\s*/\\\\s*L${R1}`, 'i'), /左\\s*\\/\\s*右|右\\s*\\/\\s*左/, /左右通用|通用左右|左右可用/];\nconst CORNER = [[/左前|前左/, 'Front', 'Left'], [/右前|前右/, 'Front', 'Right'], [/左后(?!视镜)|后左/, 'Rear', 'Left'], [/右后(?!视镜)|后右/, 'Rear', 'Right'],\n  [re(`${L1}FL${R1}`, 'i'), 'Front', 'Left'], [re(`${L1}FR${R1}`, 'i'), 'Front', 'Right'], [re(`${L1}RL${R1}`, 'i'), 'Rear', 'Left'], [re(`${L1}RR${R1}`, 'i'), 'Rear', 'Right']];\nconst LEFT = [re(`${L1}(LH|L)${R1}`), /\\(L\\)|（L）/, /左(?![舵右])/];\nconst RIGHT = [re(`${L1}(RH|R)${R1}`), /\\(R\\)|（R）/, /(?<!左)右(?!舵)/];\n\nconst EN = { Front: 'Front', Rear: 'Rear', Left: 'Left', Right: 'Right' };\nconst AR = { Front: 'أمامي', Rear: 'خلفي', Left: 'يسار', Right: 'يمين' };\n\n/** { kind: 'left'|'right'|'pair'|'either'|'check'|null, corner: 'Front'|'Rear'|null, rest: the name without the side words, en, ar } */\nfunction readSides(name) {\n  const s = String(name || '').normalize('NFKC');\n  let rest = s;\n  const cut = (r) => { rest = rest.replace(new RegExp(r.source, r.flags.includes('g') ? r.flags : `${r.flags}g`), ' '); };\n  let kind = null; let corner = null;\n  if (PAIR.some((r) => r.test(s))) { kind = 'pair'; PAIR.forEach(cut); }\n  else if (EITHER.some((r) => r.test(s))) { kind = 'either'; EITHER.forEach(cut); rest = rest.replace(/通用/g, ' '); }\n  else if (/左右(?![舵])/.test(s)) { kind = 'check'; }\n  if (!kind) {\n    for (const [r, fr, lr] of CORNER) if (r.test(s)) { corner = fr; kind = lr.toLowerCase(); cut(r); break; }\n  }\n  if (!kind) {\n    const left = LEFT.some((r) => r.test(s)); const right = RIGHT.some((r) => r.test(s));\n    if (left && right) kind = 'check';\n    else if (left) { kind = 'left'; LEFT.forEach(cut); }\n    else if (right) { kind = 'right'; RIGHT.forEach(cut); }\n  }\n  rest = rest.replace(/\\(\\s*\\)|（\\s*）/g, ' ').replace(/[\\s,，、/+\\-]+$/g, '').replace(/^[\\s,，、/+\\-]+/g, '').replace(/\\s{2,}/g, ' ').trim();\n  if (kind === 'check' || !kind) rest = s.trim();\n  let en = ''; let ar = '';\n  const c = corner ? `${EN[corner]} ` : ''; const cAr = corner ? `${AR[corner]} ` : '';\n  if (kind === 'left' || kind === 'right') { const k = kind === 'left' ? 'Left' : 'Right'; en = `, ${c}${EN[k]}`; ar = `، ${cAr}${AR[k]}`; }\n  else if (kind === 'pair') { en = ', Left and Right (pair)'; ar = '، يمين ويسار (زوج)'; }\n  else if (kind === 'either') { en = ', fits Left or Right'; ar = '، يناسب اليمين أو اليسار'; }\n  return { kind, corner, rest: rest || s.trim(), en, ar };\n}\n\n/** the translated name with Leap's own side words: drops any left/right words the translation still has, then adds the side once */\nfunction withSide(translated, side, lang) {\n  let t = String(translated || '').trim();\n  if (!side || !side.kind || side.kind === 'check') return t;\n  if (lang === 'en') t = t.replace(/\\b(left|right)(\\s+(hand|side))?\\b|(?<![A-Za-z0-9.])(LH|RH|L|R)(?![A-Za-z0-9])/gi, ' ');\n  else t = t.replace(/(ال)?(يسار|يمين|أيسر|أيمن|يسرى|يمنى)/g, ' ');\n  t = t.replace(/\\s+([,،])/g, '$1').replace(/[\\s,،\\-–]+$/g, '').replace(/\\s{2,}/g, ' ').trim();\n  return `${t}${lang === 'en' ? side.en : side.ar}`;\n}\n\nmodule.exports = { readSides, withSide };\n"
},
{
"path": "services/api/src/modules/productFlow/describe.js",
"edits": [
{
"old": "const POS_EN = { Front: 'front', Rear: 'rear', Left: 'left', Right: 'right', Upper: 'upper', Lower: 'lower' };\nconst POS_AR = { Front: 'الأمامية', Rear: 'الخلفية', Left: 'اليسرى', Right: 'اليمنى', Upper: 'العلوية', Lower: 'السفلية' };\n",
"new": "const POS_EN = { Front: 'front', Rear: 'rear', Left: 'left', Right: 'right', Upper: 'upper', Lower: 'lower' };\nconst POS_AR = { Front: 'الأمامية', Rear: 'الخلفية', Left: 'اليسار', Right: 'اليمين',      // patch-side-words: يسار / يمين (the person's choice)\n  Upper: 'العلوية', Lower: 'السفلية' };\n"
},
{
"old": "  const nounAr = lib ? lib[1] : (p.part_name_ar || p.part || 'قطعة غيار');\n  const pos = String(p.position || '').split('-').filter((x) => POS_EN[x]);\n  const posEn = pos.map((x) => POS_EN[x]).filter((w) => !new RegExp(`\\\\b${w}\\\\b`).test(nounEn)).join(' ');",
"new": "  const nounAr = lib ? lib[1] : (p.part_name_ar || p.part || 'قطعة غيار');\n  // patch-side-words: no position saved: the side the name says (L, R, LH, RH, 左, 右…)\n  const pos = String(p.position || require('../smartImport/partWords').positionFromName(p.name_zh || p.name) || '').split('-').filter((x) => POS_EN[x]);\n  const posEn = pos.map((x) => POS_EN[x]).filter((w) => !new RegExp(`\\\\b${w}\\\\b`).test(nounEn)).join(' ');"
}
]
},
{
"path": "services/api/src/modules/productFlow/service.js",
"edits": [
{
"old": "const { describe, isOldAuto } = require('./describe');      // patch-human-descriptions\nconst HAS_CHINESE = /[㐀-鿿豈-﫿]/;",
"new": "const { describe, isOldAuto } = require('./describe');      // patch-human-descriptions\nconst { readSides, withSide } = require('./sideWords');      // patch-side-words\nconst HAS_CHINESE = /[㐀-鿿豈-﫿]/;"
},
{
"old": "  if (!todo.length) return 0;\n  const source = (p) => clean(p.name_zh || p.name);\n  const fromLang = (p) => (HAS_CHINESE.test(source(p)) ? 'zh' : 'en');",
"new": "  if (!todo.length) return 0;\n  // patch-side-words: the left / right words are taken out before translating, and Leap writes the side itself (sideWords.js)\n  const sides = new Map(todo.map((p) => [p.id, readSides(clean(p.name_zh || p.name))]));\n  const source = (p) => clean(sides.get(p.id).rest);\n  const fromLang = (p) => (HAS_CHINESE.test(source(p)) ? 'zh' : 'en');"
},
{
"old": "    const p = todo[i];\n    const nameEn = (!p.name || HAS_CHINESE.test(p.name)) ? withCar(enNames[i], p, mins.en, false) : null;\n    const nameAr = !p.name_ar ? withCar(arName.get(p.id) || '', p, mins.ar, true) : null;\n    const dEn = !p.description ? descEn[i] : null;",
"new": "    const p = todo[i];\n    const side = sides.get(p.id);      // patch-side-words\n    const nameEn = (!p.name || HAS_CHINESE.test(p.name)) ? withCar(withSide(enNames[i], side, 'en'), p, mins.en, false) : null;\n    const nameAr = !p.name_ar ? withCar(arName.get(p.id) ? withSide(arName.get(p.id), side, 'ar') : '', p, mins.ar, true) : null;\n    const dEn = !p.description ? descEn[i] : null;"
},
{
"old": "  if (!p.category || !p.part) problems.push('No category or part');\n  if (!p.generations.length) problems.push('No car');",
"new": "  if (!p.category || !p.part) problems.push('No category or part');\n  if (readSides(p.name_zh || p.name).kind === 'check') problems.push('Check the side: the name says 左右 (a pair, or one part for either side?)');      // patch-side-words\n  if (!p.generations.length) problems.push('No car');"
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
