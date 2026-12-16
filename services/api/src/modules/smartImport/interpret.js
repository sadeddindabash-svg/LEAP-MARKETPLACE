// patch-smart-import: turns the tables read from a supplier's file (readers.js) into products. Finds the header row (column names in
// Chinese or English, any order), fills an empty car cell from the row above (merged cells), takes the car from a title row or the file
// name when there is no car column, joins an English sheet and a Chinese sheet of the same list, and keeps each row's photos.
// A product needs an OE number, a part name and a car (the minimum); everything else the file has is kept.

const FIELDS = {
  index: [/^(序号|no\.?|#|n°)$/i],
  oe: [/oe\s*(号|编码|编号|number|no\.?|码)?$/i, /^oem/i, /物料编码/, /^oe/i, /原厂(编号|号码)/, /零件(编码|号)$/, /part\s*(number|no\.?)$/i],
  name: [/名称/, /品名/, /^(item|part|product)\s*name/i, /name\s*of\s*parts?/i, /^description/i, /^名\s*称/],
  car: [/适用车型/, /^车型$/, /^车型\s*(car\s*model)?$/i, /^car\s*model/i, /^model\b/i, /^vehicle/i, /^application/i, /车型\s*car/i, /^型号$/],
  carBrand: [/^brand\s*\/\s*品牌$/i, /^(汽车|车辆)?品牌$/, /^(car|vehicle)\s*brand/i, /^make$/i],
  fromYear: [/from\s*year/i, /起始年/],
  toYear: [/to\s*year/i, /结束年/],
  years: [/^(年款|年份|years?)$/i],
  price: [/价格/, /单价/, /售价/, /^price/i],
  stock: [/库存/, /^stock/i],
  category: [/^category/i, /分类/],
  part: [/^part\s*\/\s*部件$/i, /^部件$/],
  position: [/^position/i, /位置/],
  photo: [/图片/, /照片/, /^photo/i, /^picture/i, /零件图/, /profile\s*of\s*parts?/i, /实物/],
  carPhoto: [/车型图/, /car\s*image/i],
  note: [/备注/, /^remarks?$/i, /^note/i],
  partBrand: [/brand\s*name/i, /品牌\s*brand/i],
};
const ORDER = ['carPhoto', 'partBrand', 'index', 'fromYear', 'toYear', 'years', 'carBrand', 'oe', 'name', 'car', 'price', 'stock', 'category', 'part', 'position', 'photo', 'note'];

/** The field a header cell names ("OE号", "Name of Parts", "适用车型"...), or null. A two-language header ("OE编码\nOE number") is read whole. */
function fieldOf(header) {
  const h = String(header || '').replace(/\s+/g, ' ').trim();
  if (!h || h.length > 60) return null;
  for (const f of ORDER) if (FIELDS[f].some((re) => re.test(h) || h.split(/\n|\/| (?=[A-Za-z])/).some((part) => re.test(part.trim())))) return f;
  return null;
}
const isHeaderWord = (s) => Boolean(fieldOf(s));

const hasCjk = (s) => /[㐀-鿿]/.test(s);
const hasLatin = (s) => /[A-Za-z]{2,}/.test(s);
// Russian and Greek letters that look like Latin ones (a common slip in OE numbers), and full-width characters
const LOOKALIKE = { А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', К: 'K', М: 'M', О: 'O', Р: 'P', Т: 'T', Х: 'X', У: 'Y', а: 'A', в: 'B', с: 'C', е: 'E', к: 'K', м: 'M', о: 'O', р: 'P', т: 'T', х: 'X', у: 'Y', Α: 'A', Β: 'B', Ε: 'E', Κ: 'K', Μ: 'M', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X' };
function cleanOe(raw) {
  const s = String(raw || '').normalize('NFKC').replace(/[\s​]+/g, '').replace(/[АВСЕНКМОРТХУавсекмортхуΑΒΕΚΜΟΡΤΧ]/g, (c) => LOOKALIKE[c] || c).toUpperCase();
  return /\d/.test(s) && s.length >= 4 && s.length <= 40 && /^[A-Z0-9][A-Z0-9\-._/]*$/.test(s) ? s : null;
}
const fixedOe = (raw, oe) => Boolean(oe) && /[АВСЕНКМОРТХУавсекмортхуΑΒΕΚΜΟΡΤΧ]/.test(String(raw));
/** "前保险杠\nfront bumper" -> { zh: "前保险杠", en: "front bumper" } */
function splitNames(text) {
  const lines = String(text || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const zh = lines.filter(hasCjk).join(' '); const en = lines.filter((l) => !hasCjk(l) && hasLatin(l)).join(' ');
  if (!zh && !en) return { zh: '', en: lines.join(' ') };
  return { zh, en };
}
const num = (s) => { const t = String(s || '').replace(/[,，￥¥$\s]|RMB|CNY|元/gi, ''); const n = Number(t); return t && Number.isFinite(n) ? n : null; };

/** The header row of a table: the first row (of the first 30) that names an OE column and a name column. */
function findHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 30); r += 1) {
    const map = {};
    rows[r].forEach((h, c) => { const f = fieldOf(h); if (f && map[f] === undefined) map[f] = c; });
    if (map.oe !== undefined && map.name !== undefined) return { row: r, map };
  }
  return null;
}

/** Products of one table. hint: text that may name the car when the rows don't (title rows, sheet name, file name). */
function itemsOfTable(table) {
  const head = findHeader(table.rows);
  if (!head) return { items: [], skipped: [], header: null };
  const { row: hr, map } = head;
  const title = table.rows.slice(0, hr).map((r) => r.filter(Boolean).join(' ')).filter(Boolean).join(' ');
  const hint = [title, table.sheet && !/^(sheet\d*|csv|pdf|english|中文)$/i.test(table.sheet) ? table.sheet : '', String(table.file || '').replace(/\.[a-z]+$/i, '').replace(/^copy[ _]of[ _]/i, '')].filter(Boolean).join(' ');
  const items = []; const skipped = []; let lastCar = ''; let lastBrand = '';
  const imagesByRow = new Map();
  for (const im of table.images || []) {
    if (map.carPhoto !== undefined && im.col === map.carPhoto) continue;      // a picture of the car, not of the part
    if (!imagesByRow.has(im.row)) imagesByRow.set(im.row, []);
    imagesByRow.get(im.row).push(im);
  }
  for (let r = hr + 1; r < table.rows.length; r += 1) {
    const cells = table.rows[r]; const get = (f) => (map[f] === undefined ? '' : String(cells[map[f]] || '').trim());
    if (fieldOf(get('oe')) === 'oe' && fieldOf(get('name')) === 'name') continue;      // the header again (a printed page)
    const carCell = get('car'); const brandCell = get('carBrand');
    if (carCell) lastCar = carCell; if (brandCell) lastBrand = brandCell;
    const rawOe = get('oe'); const oe = cleanOe(rawOe);
    const names = splitNames(get('name'));
    if (!oe) { if (rawOe || names.zh || names.en) skipped.push({ row: r + 1, text: [rawOe, names.zh || names.en].filter(Boolean).join(' · ').slice(0, 80) }); continue; }      // no OE number: not a product (a note, a total…)
    const note = get('note');
    const fy = get('fromYear'); const ty = get('toYear'); const yrs = get('years');
    items.push({
      file: table.file, sheet: table.sheet, row: r + 1,
      oe, rawOe: rawOe || '', oeFixed: fixedOe(rawOe, oe),
      nameZh: names.zh, nameEn: names.en, note: note && note !== get('name') ? note : '',
      carText: carCell || lastCar, carBrand: brandCell || (carCell ? '' : lastBrand), hint,
      years: yrs || (fy ? (ty && ty !== fy ? `${fy}-${ty}` : fy) : ''),
      price: num(get('price')), stock: num(get('stock')),
      category: get('category'), part: get('part'), position: get('position'),
      images: (imagesByRow.get(r) || []).sort((a, b) => a.col - b.col).slice(0, 4),
    });
  }
  return { items, skipped, header: map };
}

/** Two sheets of one file with the same OE numbers in the same order (an English and a Chinese list): one product each, both names. */
function joinLanguages(tables) {
  const done = new Set(); const out = [];
  for (let i = 0; i < tables.length; i += 1) {
    if (done.has(i)) continue;
    const a = tables[i];
    for (let j = i + 1; j < tables.length; j += 1) {
      const b = tables[j];
      if (done.has(j) || a.file !== b.file || a.items.length !== b.items.length || !a.items.length) continue;
      if (!a.items.every((it, k) => it.oe && it.oe === b.items[k].oe)) continue;
      a.items.forEach((it, k) => {
        const o = b.items[k];
        it.nameZh = it.nameZh || o.nameZh; it.nameEn = it.nameEn || o.nameEn;
        if (!it.images.length) it.images = o.images;
        it.carTexts = [it.carText, o.carText].filter(Boolean);
        it.price = it.price ?? o.price; it.stock = it.stock ?? o.stock;
        it.hint = `${it.hint} ${o.hint}`;
      });
      done.add(j);
    }
    out.push(a); done.add(i);
  }
  return out;
}

/** Every product of every table, and what was found in each file. */
function interpret(tables) {
  const parsed = tables.map((t) => ({ ...t, ...itemsOfTable(t) }));
  const joined = joinLanguages(parsed);
  const files = new Map();
  for (const t of parsed) {
    if (!files.has(t.file)) files.set(t.file, { file: t.file, sheets: 0, products: 0, photos: 0, prices: 0, noHeader: 0, scanned: false, skipped: [] });
    const f = files.get(t.file); f.sheets += 1; if (!t.header && t.rows.length) f.noHeader += 1; if (t.scanned) f.scanned = true;
    f.skipped.push(...(t.skipped || []).slice(0, 50));
  }
  const items = [];
  for (const t of joined) for (const it of t.items) {
    items.push(it);
    const f = files.get(it.file); f.products += 1; if (it.images.length) f.photos += 1; if (it.price > 0) f.prices += 1;
  }
  return { items, files: [...files.values()] };
}

module.exports = { fieldOf, isHeaderWord, cleanOe, splitNames, findHeader, itemsOfTable, joinLanguages, interpret };
