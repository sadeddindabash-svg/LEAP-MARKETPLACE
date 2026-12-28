// patch-side-twin
// patch-side-twin: the other side of a part (Left ↔ Right, or Front ↔ Rear) and the same text with only the side words changed.
// The same code runs in the API (services/api/src/modules/catalog/sideSwap.js) and in the admin (apps/admin-dashboard/src/sideSwap.js).
const LR_ZH = /(?<![A-Za-z])[LR](?![A-Za-z])|[左右]/g;
// sideOfZh("雾灯框亮条（高光黑） L") -> { kind: 'LR', side: 'L', base: '雾灯框亮条（高光黑）' }; '前…' / '后…' -> kind 'FR' when it has no left/right
function sideOfZh(zh) {
  const t = String(zh || '').replace(/LED/g, '\u0001');
  const lr = t.match(LR_ZH) || [];
  const l = lr.some((x) => x === 'L' || x === '左'); const r = lr.some((x) => x === 'R' || x === '右');
  if (l !== r) return { kind: 'LR', side: l ? 'L' : 'R', base: t.replace(LR_ZH, '').replace(/\s+/g, '').replace(/\u0001/g, 'LED') };
  if (l && r) return null;
  const f = t.includes('前'); const b = t.includes('后');
  if (f === b) return null;
  return { kind: 'FR', side: f ? 'F' : 'B', base: t.replace(/\s+/g, '').replace(/\u0001/g, 'LED') };
}
// is b the other side of a? (same kind, opposite side, the same name otherwise)
function isTwin(a, b) {
  const x = sideOfZh(a); const y = sideOfZh(b);
  if (!x || !y || x.kind !== y.kind || x.side === y.side) return false;
  if (x.kind === 'LR') return x.base === y.base;
  const flip = (s) => s.replace(/[前后]/g, (c) => (c === '前' ? '后' : '前'));
  return flip(x.base) === y.base;
}
const PAIRS = {
  LR: {
    en: [['Driver-Side', 'Passenger-Side'], ['Driver-side', 'Passenger-side'], ['driver-side', 'passenger-side'], ['Driver Side', 'Passenger Side'], ['driver side', 'passenger side'],
      ['Left', 'Right'], ['left', 'right'], ['LEFT', 'RIGHT'], ['LH', 'RH']],
    ar: [['جهة السائق', 'جهة الراكب'], ['أيسر', 'أيمن'], ['يسرى', 'يمنى'], ['يسار', 'يمين']],
  },
  FR: {
    en: [['Front', 'Rear'], ['front', 'rear'], ['FRONT', 'REAR']],
    ar: [['أمامية', 'خلفية'], ['أمامي', 'خلفي']],
  },
};
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// swapSides(text, 'LR' | 'FR') -> { text, changed: [[start, end], ...] } — every side word to the other one, nothing else
function swapSides(text, kind) {
  const p = PAIRS[kind]; const s = String(text || '');
  if (!p) return { text: s, changed: [] };
  const map = new Map();
  [...p.en, ...p.ar].forEach(([a, b]) => { map.set(a, b); map.set(b, a); });
  const keys = [...map.keys()].sort((a, b) => b.length - a.length);
  const latin = (k) => /^[A-Za-z]/.test(k);
  const re = new RegExp(keys.map((k) => (latin(k) ? `(?<![A-Za-z])${escRe(k)}(?![a-z])` : escRe(k))).join('|'), 'g');
  let out = ''; let last = 0; const changed = [];
  s.replace(re, (m, at) => { out += s.slice(last, at); const to = map.get(m); changed.push([out.length, out.length + to.length]); out += to; last = at + m.length; return m; });
  out += s.slice(last);
  return { text: out, changed };
}
const SIDE_WORD = { L: 'Left', R: 'Right', F: 'Front', B: 'Rear' };
module.exports = { sideOfZh, isTwin, swapSides, SIDE_WORD };
