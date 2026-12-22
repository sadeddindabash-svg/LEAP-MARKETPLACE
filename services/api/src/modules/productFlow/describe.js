// patch-human-descriptions: English and Arabic product descriptions written like a person would, with no outside service.
//   1. An opening sentence: what the part is, with the side, section, colour and extras the supplier's name gives, and the car
//      ("Upper section of the front bumper cover in white for the new-style BAIC EU5 (2020–2022).")
//   2. What the part does or where it fits, from the description library (describeBody/Lights/Mech.js) or the category's fallback
//   3. Short closing lines until the text is about 250 characters (never longer, never shorter than 100)
// 4 versions per product (the opening sentence and the library sentence change); a product's own version comes from its id, so
// two suppliers selling the same part usually get different wording. Model years are only written when the fit is confirmed.
const BODY = require('./describeBody');
const LIGHTS = require('./describeLights');
const { PARTS: MECH, CATEGORIES } = require('./describeMech');

const LIBRARY = { ...BODY, ...LIGHTS, ...MECH };
const VERSIONS = 4;
const MIN = 100;
const MAX = 250;

const COLOURS = [
  [/亮黑|黑亮|钢琴黑/, 'gloss black', 'باللون الأسود اللامع'],
  [/哑黑|磨砂黑|亚黑/, 'matte black', 'باللون الأسود المطفي'],
  [/黑色|黑(?!底)/, 'black', 'باللون الأسود'],
  [/白/, 'white', 'باللون الأبيض'],
  [/银/, 'silver', 'باللون الفضي'],
  [/灰/, 'grey', 'باللون الرمادي'],
  [/红(?!外)/, 'red', 'باللون الأحمر'],
  [/蓝/, 'blue', 'باللون الأزرق'],
  [/电镀|镀铬/, 'chrome', 'بطلاء الكروم'],
];
const SECTIONS = [
  [/上体|上部|上段/, 'upper section', 'الجزء العلوي'],
  [/下体|下部|下段/, 'lower section', 'الجزء السفلي'],
  [/中部|中段|中间/, 'middle section', 'الجزء الأوسط'],
  [/前端|前段/, 'front section', 'الجزء الأمامي'],
  [/后端|后段/, 'rear section', 'الجزء الخلفي'],
];
const EXTRAS = [
  [/(带|有)雷达孔/, 'with parking-sensor holes', 'مع فتحات حساسات الركن'],
  [/(不带|无)雷达孔/, 'without sensor holes', 'بدون فتحات حساسات'],
  [/黑底/, 'with a black background', 'بخلفية سوداء'],
  [/(?<!不|雷达)(带孔|有孔)/, 'with holes', 'مع فتحات'],
  [/无孔|不带孔/, 'without holes', 'بدون فتحات'],
  [/素材|底漆|电泳/, 'in primer, ready to paint', 'بطبقة أساس جاهزة للطلاء'],
  [/原厂/, 'original factory part', 'قطعة أصلية من المصنع'],
  [/高配|顶配/, 'for higher trim levels', 'للفئات العليا'],
  [/中配/, 'for mid trim levels', 'للفئة المتوسطة'],
  [/低配|标配/, 'for base trim levels', 'للفئة الأساسية'],
  [/两驱|2WD/i, 'for 2WD versions', 'لنسخ الدفع الثنائي'],
  [/四驱|4WD|AWD/i, 'for 4WD versions', 'لنسخ الدفع الرباعي'],
  [/带电机|含电机/, 'with motor', 'مع الموتور'],
  [/加热/, 'heated', 'مع خاصية التسخين'],
];
const POS_EN = { Front: 'front', Rear: 'rear', Left: 'left', Right: 'right', Upper: 'upper', Lower: 'lower' };
const POS_AR = { Front: 'الأمامية', Rear: 'الخلفية', Left: 'اليسار', Right: 'اليمين',      // patch-side-words: يسار / يمين (the person's choice)
  Upper: 'العلوية', Lower: 'السفلية' };

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
// a library line that only names the thing ("The handle on the outside of the door that you pull.") becomes a sentence: "It is the handle …"
const VERBS = /\b(is|are|makes|causes?|can|will|should|holds|keeps|lets|takes|sits|runs|bolts|fits|carries|joins|gives|helps|protects|cleans|cools|opens|closes|flashes|blinks|presses|pulls|sends|measures|squeezes|controls|drives|lifts|sprays|shows|warns|reduces|absorbs|uses|loses|softens|guides|spreads|screws|comes|stays|hangs|slows|clips onto|sticks)\b/;
const sentence = (s) => {
  if (!s || !/^(The|A|An|One) /.test(s)) return s;
  const head = s.split(/[,;]/)[0].replace(/\b(that|which|who)\b.*$/, '');
  return VERBS.test(head) ? s : `It is ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
};
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** what the supplier's name says beyond the part: { colour, section, style, extras: [[en, ar, chinese]] } */
function nameDetails(name) {
  const s = String(name || '').normalize('NFKC');
  const out = { colour: null, section: null, style: null, extras: [] };
  for (const [re, en, ar] of COLOURS) { const m = s.match(re); if (m) { out.colour = [en, ar, m[0]]; break; } }
  for (const [re, en, ar] of SECTIONS) { const m = s.match(re); if (m) { out.section = [en, ar, m[0]]; break; } }
  if (/新款|改款|新版/.test(s)) out.style = ['new', 'الطراز الجديد', (s.match(/新款|改款|新版/) || [])[0]];
  else if (/老款|旧款/.test(s)) out.style = ['old', 'الطراز القديم', (s.match(/老款|旧款/) || [])[0]];
  for (const [re, en, ar] of EXTRAS) { const m = s.match(re); if (m) out.extras.push([en, ar, m[0]]); }
  let m = s.match(/(\d{1,2})\s*\+\s*(\d)\s*线/);
  if (m) out.extras.push([`with ${/^(8|11|18)/.test(m[1]) ? 'an' : 'a'} ${m[1]}+${m[2]} wire connector`, `بموصل ${m[1]}+${m[2]} سلك`, m[0]]);
  else if ((m = s.match(/(\d{1,2})\s*线/))) {
    const n = Number(m[1]);
    out.extras.push([`with a ${n}-wire connector`, n >= 3 && n <= 10 ? `بموصل من ${n} أسلاك` : `بموصل ${n} سلك`, m[0]]);
  }
  if ((m = s.match(/(\d{2})\s*(寸|英寸|inch)/i))) out.extras.push([`${m[1]}-inch`, `مقاس ${m[1]} بوصة`, m[0]]);
  if ((m = s.match(/(\d\.\d)\s*T(?![A-Za-z])/))) out.extras.push([`for the ${m[1]}T engine`, `لمحرك ${m[1]}T`, m[0]]);
  if (/(^|[^A-Za-z])AT([^A-Za-z]|$)|自动挡|自动变速/.test(s)) out.extras.push(['for automatic gearboxes', 'لناقل الحركة الأوتوماتيكي', 'AT']);
  else if (/(^|[^A-Za-z])MT([^A-Za-z]|$)|手动挡|手动变速/.test(s)) out.extras.push(['for manual gearboxes', 'لناقل الحركة اليدوي', 'MT']);
  return out;
}

function yearsText(years) {
  const ys = [...new Set((years || []).map(Number).filter(Boolean))].sort((a, b) => a - b);
  if (!ys.length) return '';
  const parts = []; let start = ys[0]; let prev = ys[0];
  for (const y of ys.slice(1)) { if (y === prev + 1) { prev = y; continue; } parts.push(start === prev ? `${start}` : `${start}–${prev}`); start = y; prev = y; }
  parts.push(start === prev ? `${start}` : `${start}–${prev}`);
  return parts.join(', ');
}

/** "the new-style BAIC EU5 (2020–2022)" / "BAIC EU5 (2020–2022) للطراز الجديد" (years only for a confirmed fit) */
function carText(cars, { confirmed, style }) {
  const list = (cars || []).slice(0, 2);
  if (!list.length) return null;
  const en = list.map((c) => { const y = confirmed ? yearsText(c.years) : ''; return `${c.brand} ${c.model}${y ? ` (${y})` : ''}`; });
  const ar = list.map((c, i) => { const y = confirmed ? yearsText(c.years) : ''; return `${c.brandAr || c.brand} ${c.modelAr || c.model}${style && i === 0 ? ` ب${style[1]}` : ''}${y ? ` (${y})` : ''}`; });
  const more = (cars || []).length > 2;
  return {
    en: `${style ? `${style[0]}-style ` : ''}${en.join(' and ')}${more ? ' and other models' : ''}`,
    ar: `${ar.join(' و')}${more ? ' وطرازات أخرى' : ''}`,
    label: en.join(', '),
  };
}

/** a stable number for a product id (its own version) */
function seedOf(id) { let h = 0; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }

/**
 * p: { id, name_zh, name, part, part_name_ar, category_name, position, fit_unconfirmed, cars: [{ brand, model, brandAr, modelAr, years }] }
 * Returns { en, ar, version, versions, from: [{ text, kind }] }
 */
function describe(p, version = null) {
  const v = ((version == null ? seedOf(p.id) : Number(version)) % VERSIONS + VERSIONS) % VERSIONS;
  const lib = LIBRARY[p.part] || null;
  const cat = CATEGORIES[p.category_name] || null;
  const d = nameDetails(p.name_zh || p.name);
  const from = [];
  if (lib) from.push({ text: p.part, kind: 'library' });
  else if (p.part && cat) from.push({ text: `${p.part} · ${p.category_name}`, kind: 'category' });
  else from.push({ text: 'no category', kind: 'none' });

  // what it is
  let nounEn = lib ? lib[0] : (p.part ? p.part.toLowerCase() : 'car part');
  const nounAr = lib ? lib[1] : (p.part_name_ar || p.part || 'قطعة غيار');
  // patch-side-words: no position saved: the side the name says (L, R, LH, RH, 左, 右…)
  const pos = String(p.position || require('../smartImport/partWords').positionFromName(p.name_zh || p.name) || '').split('-').filter((x) => POS_EN[x]);
  const posEn = pos.map((x) => POS_EN[x]).filter((w) => !new RegExp(`\\b${w}\\b`).test(nounEn)).join(' ');
  const posAr = pos.length ? ` للجهة ${pos.map((x) => POS_AR[x]).join(' ')}` : '';
  let subjEn = `${posEn ? `${posEn} ` : ''}${nounEn}`;
  let subjAr = `${nounAr}${posAr}`;
  if (d.section && !/lip|grille|badge|glass/.test(nounEn)) {
    subjEn = `${d.section[0]} of the ${subjEn}`; subjAr = `${d.section[1]} من ${subjAr}`;
    from.push({ text: `${d.section[2]} → ${d.section[0]}`, kind: 'name' });
  }
  const colEn = d.colour ? ` in ${d.colour[0]}` : '';
  const colAr = d.colour ? ` ${d.colour[1]}` : '';
  if (d.colour) from.push({ text: `${d.colour[2]} → ${d.colour[0]}`, kind: 'name' });
  if (pos.length) from.push({ text: pos.join('-'), kind: 'name' });      // patch-moderation-classify: the side read from the name (was "null" when the product had none saved)
  const exEn = d.extras.map((x) => `, ${x[0]}`).join('');
  const exAr = d.extras.map((x) => `، ${x[1]}`).join('');
  d.extras.forEach((x) => from.push({ text: `${x[2]} → ${x[0]}`, kind: 'name' }));
  if (d.style) from.push({ text: `${d.style[2]} → ${d.style[0]} style`, kind: 'name' });
  const confirmed = !p.fit_unconfirmed;
  const car = carText(p.cars, { confirmed, style: d.style });
  if (car) from.push({ text: car.label + (confirmed ? '' : ' · years not given'), kind: confirmed ? 'fit' : 'nofit' });

  const openEn = car ? [
    `${cap(subjEn)}${colEn}${exEn} for the ${car.en}.`,
    `Replacement ${subjEn}${colEn}${exEn}, made for the ${car.en}.`,
    `This ${subjEn}${colEn} is made for the ${car.en}${exEn}.`,
    `${cap(car.en)} ${subjEn}${colEn}${exEn}.`,
  ] : [
    `${cap(subjEn)}${colEn}${exEn}.`, `Replacement ${subjEn}${colEn}${exEn}.`, `This is a ${subjEn}${colEn}${exEn}.`, `${cap(subjEn)}${colEn}${exEn}.`,
  ];
  const openAr = car ? [
    `${subjAr}${colAr}${exAr} لسيارة ${car.ar}.`,
    `قطعة بديلة: ${subjAr}${colAr}${exAr}، مصنوعة لسيارة ${car.ar}.`,
    `لسيارة ${car.ar}: ${subjAr}${colAr}${exAr}.`,
    `${subjAr}${colAr}${exAr}، وهي قطعة مخصّصة لسيارة ${car.ar}.`,
  ] : [
    `${subjAr}${colAr}${exAr}.`, `قطعة بديلة: ${subjAr}${colAr}${exAr}.`, `${subjAr}${colAr}${exAr}.`, `${subjAr}${colAr}${exAr}.`,
  ];

  // what it does
  const doesEn = (lib ? [lib[2], lib[3]] : cat ? [cat[0], cat[1]] : []).map(sentence);
  const doesAr = lib ? [lib[4], lib[5]] : cat ? [cat[2], cat[3]] : [];
  const k = v % 2;
  // patch-describe-part-only: the text is only about the part (what it is, what it does, where it is used): no sentence about model years
  // the seller did not give, about checking the OE number, or about the hub check
  const closeEn = [];
  const closeAr = [];
  const build = (open, does, close) => {
    let t = clean(open[v]);
    for (const s of [does[k], does[1 - k]].filter(Boolean)) { if (`${t} ${s}`.length <= MAX) t = `${t} ${s}`; if (t.length >= MIN) break; }      // patch-describe-part-only: both when the first is not enough
    for (const s of close) if (`${t} ${s}`.length <= MAX) t = `${t} ${s}`;
    if (t.length > MAX) t = t.slice(0, MAX).replace(/[,،]?\s+\S*$/, '').replace(/[,،]$/, '') + '.';
    return t;
  };
  let en = build(openEn, doesEn, closeEn);
  let ar = build(openAr, doesAr, closeAr);
  if (en.length < MIN) en = clean(`${en} ${cap(subjEn)} is a direct replacement for the original part and fits in its place.`);      // patch-describe-part-only
  if (ar.length < MIN) ar = clean(`${ar} ${subjAr} بديل مباشر للقطعة الأصلية ويُركّب في مكانها.`);
  return { en, ar, version: v, versions: VERSIONS, from };
}

/** Leap's old automatic English text ("Bumper Cover for … OE number …. Checked at the Leap hub before it ships.") */
const isOldAuto = (text) => /\bOE number \S+\./.test(String(text || '')) && /Checked at the Leap hub before it ships\./.test(String(text || ''));

module.exports = { describe, nameDetails, isOldAuto, LIBRARY, CATEGORIES, MIN, MAX, VERSIONS };
