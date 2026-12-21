'use strict';
// patch-side-words: the left / right side in a supplier's product name. Machine translation often keeps "L" / "R" as letters or misses "LH" / "RH",
// so these words are taken out of the name before it is translated, and Leap writes the side itself:
//   English "…, Left" / "…, Right" / "…, Front Left" · Arabic "…، يسار" / "…، يمين" / "…، أمامي يسار"
//   L / 左 / LH = Left · R / 右 / RH = Right · FL FR RL RR, 左前 右前 左后 右后 = Front/Rear Left/Right
//   L/R, 左/右, 左右通用, 通用 (with 左右) = one part that fits either side · L+R, 左+右, 一对, 成对 = a pair (both sides)
//   左右 alone = not clear: no side is written and the admin is asked to check the side.
// A letter next to a number or another letter is never a side: 1.5L is an engine size, R18 a wheel size, LED / LHD / RHD are words.
// 左舵 / 右舵 (the car's steering side) are not a part's side.

const L1 = '(?<![A-Za-z0-9.])';      // not after a letter, a digit or a dot
const R1 = '(?![A-Za-z0-9])';         // not before a letter or a digit
const re = (s, f = '') => new RegExp(s, f);

const PAIR = [re(`${L1}L\\s*\\+\\s*R${R1}`, 'i'), re(`${L1}R\\s*\\+\\s*L${R1}`, 'i'), /左\s*\+\s*右|右\s*\+\s*左/, /一对|成对|左右一对|一套左右/];
const EITHER = [re(`${L1}L\\s*/\\s*R${R1}`, 'i'), re(`${L1}R\\s*/\\s*L${R1}`, 'i'), /左\s*\/\s*右|右\s*\/\s*左/, /左右通用|通用左右|左右可用/];
const CORNER = [[/左前|前左/, 'Front', 'Left'], [/右前|前右/, 'Front', 'Right'], [/左后(?!视镜)|后左/, 'Rear', 'Left'], [/右后(?!视镜)|后右/, 'Rear', 'Right'],
  [re(`${L1}FL${R1}`, 'i'), 'Front', 'Left'], [re(`${L1}FR${R1}`, 'i'), 'Front', 'Right'], [re(`${L1}RL${R1}`, 'i'), 'Rear', 'Left'], [re(`${L1}RR${R1}`, 'i'), 'Rear', 'Right']];
const LEFT = [re(`${L1}(LH|L)${R1}`), /\(L\)|（L）/, /左(?![舵右])/];
const RIGHT = [re(`${L1}(RH|R)${R1}`), /\(R\)|（R）/, /(?<!左)右(?!舵)/];

const EN = { Front: 'Front', Rear: 'Rear', Left: 'Left', Right: 'Right' };
const AR = { Front: 'أمامي', Rear: 'خلفي', Left: 'يسار', Right: 'يمين' };

/** { kind: 'left'|'right'|'pair'|'either'|'check'|null, corner: 'Front'|'Rear'|null, rest: the name without the side words, en, ar } */
function readSides(name) {
  const s = String(name || '').normalize('NFKC');
  let rest = s;
  const cut = (r) => { rest = rest.replace(new RegExp(r.source, r.flags.includes('g') ? r.flags : `${r.flags}g`), ' '); };
  let kind = null; let corner = null;
  if (PAIR.some((r) => r.test(s))) { kind = 'pair'; PAIR.forEach(cut); }
  else if (EITHER.some((r) => r.test(s))) { kind = 'either'; EITHER.forEach(cut); rest = rest.replace(/通用/g, ' '); }
  else if (/左右(?![舵])/.test(s)) { kind = 'check'; }
  if (!kind) {
    for (const [r, fr, lr] of CORNER) if (r.test(s)) { corner = fr; kind = lr.toLowerCase(); cut(r); break; }
  }
  if (!kind) {
    const left = LEFT.some((r) => r.test(s)); const right = RIGHT.some((r) => r.test(s));
    if (left && right) kind = 'check';
    else if (left) { kind = 'left'; LEFT.forEach(cut); }
    else if (right) { kind = 'right'; RIGHT.forEach(cut); }
  }
  rest = rest.replace(/\(\s*\)|（\s*）/g, ' ').replace(/[\s,，、/+\-]+$/g, '').replace(/^[\s,，、/+\-]+/g, '').replace(/\s{2,}/g, ' ').trim();
  if (kind === 'check' || !kind) rest = s.trim();
  let en = ''; let ar = '';
  const c = corner ? `${EN[corner]} ` : ''; const cAr = corner ? `${AR[corner]} ` : '';
  if (kind === 'left' || kind === 'right') { const k = kind === 'left' ? 'Left' : 'Right'; en = `, ${c}${EN[k]}`; ar = `، ${cAr}${AR[k]}`; }
  else if (kind === 'pair') { en = ', Left and Right (pair)'; ar = '، يمين ويسار (زوج)'; }
  else if (kind === 'either') { en = ', fits Left or Right'; ar = '، يناسب اليمين أو اليسار'; }
  return { kind, corner, rest: rest || s.trim(), en, ar };
}

/** the translated name with Leap's own side words: drops any left/right words the translation still has, then adds the side once */
function withSide(translated, side, lang) {
  let t = String(translated || '').trim();
  if (!side || !side.kind || side.kind === 'check') return t;
  if (lang === 'en') t = t.replace(/\b(left|right)(\s+(hand|side))?\b|(?<![A-Za-z0-9.])(LH|RH|L|R)(?![A-Za-z0-9])/gi, ' ');
  else t = t.replace(/(ال)?(يسار|يمين|أيسر|أيمن|يسرى|يمنى)/g, ' ');
  t = t.replace(/\s+([,،])/g, '$1').replace(/[\s,،\-–]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  return `${t}${lang === 'en' ? side.en : side.ar}`;
}

module.exports = { readSides, withSide };
