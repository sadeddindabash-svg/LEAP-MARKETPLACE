// patch-smart-import: one supplier file in, its products out, ready for the review screen of "Add from a file".
//   1. the file is read in a worker thread (readers.js), at most 120 seconds and 1.5 GB, so a bad file cannot harm the server
//   2. the tables become products (interpret.js): OE number, names in both languages when the file has them, car, price, stock, photos
//   3. each car is found in Leap's car list (cars.js), each name is matched to a category and part (as Bulk upload does)
//   4. each photo is kept like an uploaded one (WebP, at most 1600 px), the same picture once; photos under 100 px are left out
// Nothing is saved as a product here: the supplier reviews, adds what is missing (a price) and saves with the bulk import.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { interpret } = require('./interpret');
const { loadCarList, findCar } = require('./cars');
const { matchName, loadCatalog, positionFromPartName } = require('../supplier/bulkMatch');
const { isCloudStorageConfigured, uploadToCloud } = require('../storage/client');

let sharp = null;
try { sharp = require('sharp'); } catch { sharp = null; }
const UPLOAD_DIR = path.join(__dirname, '../../../uploads');
const MIN_PHOTO_PX = 100;
const KEEP_PX = 1600;
const READ_SECONDS = 120;

function readInWorker(files) {
  return new Promise((resolve) => {
    const w = new Worker(path.join(__dirname, 'worker.js'), { workerData: { files }, resourceLimits: { maxOldGenerationSizeMb: 1536 } });
    let done = false;
    const finish = (v) => { if (done) return; done = true; clearTimeout(timer); w.terminate().catch(() => {}); resolve(v); };
    const timer = setTimeout(() => finish({ tables: [], problems: files.map((f) => ({ file: f.name, error: 'The file took too long to read.' })) }), READ_SECONDS * 1000);
    w.on('message', (m) => finish(m));
    w.on('error', (err) => finish({ tables: [], problems: files.map((f) => ({ file: f.name, error: `The file could not be read: ${err.message}` })) }));
    w.on('exit', (code) => { if (code !== 0) finish({ tables: [], problems: files.map((f) => ({ file: f.name, error: 'The file could not be read (too big or damaged).' })) }); });
  });
}

/** A picture from the file as a kept photo: its address, or null when it is too small or can't be read. The same picture twice: one photo. */
async function keepPhoto(im, seen) {
  if (!sharp) return null;
  const data = Buffer.from(im.data);
  const hash = crypto.createHash('sha1').update(data).digest('hex');
  if (seen.has(hash)) return seen.get(hash);
  let input;
  if (im.kind) {      // a PDF picture: raw pixels (2 = RGB, 3 = RGBA); 1 = black-and-white bits, not kept
    const channels = im.kind === 3 ? 4 : im.kind === 2 ? 3 : 0;
    if (!channels || data.length < im.width * im.height * channels) { seen.set(hash, null); return null; }
    input = sharp(data, { raw: { width: im.width, height: im.height, channels } });
  } else input = sharp(data, { failOn: 'error' }).rotate();
  try {
    const meta = im.kind ? { width: im.width, height: im.height } : await sharp(data).metadata();
    if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < MIN_PHOTO_PX) { seen.set(hash, null); return null; }
    const body = await input.resize({ width: KEEP_PX, height: KEEP_PX, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    const filename = `${crypto.randomBytes(16).toString('hex')}.webp`;
    let url = null;
    if (isCloudStorageConfigured()) { try { url = await uploadToCloud(body, filename, 'image/webp'); } catch (err) { console.error('[smart import] cloud photo failed, kept on disk:', err.message); } }
    if (!url) { if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true }); fs.writeFileSync(path.join(UPLOAD_DIR, filename), body); url = `/uploads/${filename}`; }
    seen.set(hash, url);
    return url;
  } catch (err) {
    seen.set(hash, null);
    return null;
  }
}

/** Runs a list of jobs, a few at a time. */
async function inTurns(list, n, fn) {
  const out = new Array(list.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (next < list.length) { const i = next; next += 1; out[i] = await fn(list[i], i); } }));
  return out;
}

/** One file (name, bytes) of one supplier -> { file, products: [...], problems } */
async function readSupplierFile(db, supplierId, { name, data, forCar = null }) {      // patch-opp-add-choice: forCar { text, years }: the car chosen in Opportunities, for the rows that name no car
  const { tables, problems } = await readInWorker([{ name, data }]);
  const { items, files } = interpret(tables);
  const list = await loadCarList(db);
  const { catalog } = await loadCatalog(db);
  const guesser = await loadGuesser(db);      // patch-category-from-name
  const { rows: mine } = await db.query('SELECT oem_number FROM products WHERE supplier_id = $1 AND deleted_at IS NULL', [supplierId]);
  const inShop = new Set(mine.map((r) => String(r.oem_number || '').normalize('NFKC').replace(/\s+/g, '').toUpperCase()));
  const seen = new Map();
  const products = await inTurns(items, 4, async (it, i) => {
    const photos = [];
    for (const im of it.images) { const url = await keepPhoto(im, seen); if (url && !photos.includes(url)) photos.push(url); }
    const useFor = Boolean(forCar && forCar.text && !it.carText && !it.carBrand && !(it.carTexts || []).some(Boolean));      // patch-opp-add-choice: a row that names its own car keeps it
    const car = useFor ? findCar(list, { texts: [forCar.text], years: it.years || forCar.years || '' }) : findCar(list, { texts: it.carTexts || [it.carText], brandText: it.carBrand, hint: it.hint, years: it.years });
    if (useFor && car.ok) car.fromChoice = true;
    const nameForMatch = [it.nameZh, it.nameEn].filter(Boolean).join(' ');
    const m = it.category ? { state: 'given', category: it.category, part: it.part, source: 'file' } : guesser.guess(nameForMatch);      // patch-category-from-name
    const missing = [];
    if (!it.oe) missing.push('oe');
    if (!it.nameZh && !it.nameEn) missing.push('name');
    if (!car.ok) missing.push('car');
    return {
      key: `${name}#${i}`, file: name, row: it.row,
      oe: it.oe, rawOe: it.rawOe, oeFixed: it.oeFixed,
      nameZh: it.nameZh, nameEn: it.nameEn, note: it.note,
      car, price: it.price > 0 ? it.price : null, stock: Number.isInteger(it.stock) && it.stock >= 1 ? Math.min(100, it.stock) : null,
      category: m.category || null, part: m.part || null, partMatch: m.state, candidates: m.candidates || [],
      partSource: m.source || null, partKey: m.key || null, words: coreWords(it.nameZh || it.nameEn),      // patch-category-from-name: how it was found, and the words a choice is learned for
      position: it.position || guesser.position(nameForMatch, m.category, m.part),
      photos: photos.slice(0, 4), inShop: Boolean(it.oe && inShop.has(it.oe)), missing,
    };
  });
  const carGroups = await fitHints(db, products).catch((err) => { console.error(`[smart-import] fit hints: ${err.message}`); return []; });      // patch-exact-fit
  const summary = files.find((f) => f.file === name) || { file: name, products: 0, photos: 0, prices: 0 };
  const cars = new Map();
  for (const p of products) { const k = p.car.ok ? p.car.label : `✗ ${p.car.text || '—'}`; cars.set(k, (cars.get(k) || 0) + 1); }
  return {
    file: { ...summary, products: products.length, photos: products.filter((p) => p.photos.length).length, carsMatched: products.filter((p) => p.car.ok).length,
      cars: [...cars.entries()].map(([label, count]) => ({ label, count, ok: !label.startsWith('✗ ') })).sort((a, b) => b.count - a.count).slice(0, 12),
      scanned: Boolean(summary.scanned), noTable: products.length === 0 },
    products,
    carGroups,      // patch-exact-fit
    catalog: catalog.map((c) => ({ id: c.id, nameEn: c.nameEn, nameZh: c.nameZh, parts: c.parts.map((x) => ({ nameEn: x.nameEn, nameZh: x.nameZh })) })),      // patch-category-from-name: for the review's lists: the cars with no years in the file, with their generations, for the review screen
    problems,
  };
}

const { fitHints } = require('./fitHints');      // patch-exact-fit
const { loadGuesser, coreWords } = require('./categoryGuess');      // patch-category-from-name

module.exports = { readSupplierFile, readInWorker, keepPhoto };
