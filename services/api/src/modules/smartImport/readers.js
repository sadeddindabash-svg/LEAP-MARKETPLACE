// patch-smart-import: reads a supplier's catalogue file into plain tables. Runs inside a worker thread (worker.js), never in the server
// itself: a broken or hostile file can only stop its own worker (time and memory limited), and the libraries' objects stay in that worker.
//   .xlsx  ExcelJS: every sheet, cell text (merged cells read as the top-left value), pictures with the row and column they sit on
//   .xls   SheetJS (the old Excel format): cell text only (pictures in an old .xls file are not read: save it as .xlsx to bring them)
//   .csv   UTF-8 or GB18030 (Chinese Excel), comma, semicolon or tab
//   .pdf   pdf.js: the table on each page rebuilt from the words' positions, and each picture given to the row it sits in
// A table: { file, sheet, rows: [[text]], images: [{ row, col, data, width, height, kind | ext }] } (row and col count from 0)

const MAX_ROWS = 6000;
const MAX_COLS = 40;
const MAX_IMAGES = 4000;
const cellText = (v) => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if (v.result !== undefined) return cellText(v.result);
    if (v.text !== undefined) return cellText(v.text);
    if (v.hyperlink) return String(v.hyperlink);
    return '';
  }
  return String(v);
};
const clean = (s) => String(s).replace(/\r/g, '').replace(/[ \t ]+/g, ' ').trim();

async function readXlsx(buffer, file) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const out = [];
  let imageCount = 0;
  for (const ws of wb.worksheets) {
    if (ws.state && ws.state !== 'visible') continue;      // the hidden "Lists" sheet of Leap's template
    const rows = [];
    const merged = new Map();      // "r,c" -> the top-left cell's value, for every cell of a merged range
    for (const range of (ws.model && ws.model.merges) || []) {
      const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
      if (!m) continue;
      const colN = (s) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
      const r1 = Number(m[2]); const r2 = Number(m[4]); const c1 = colN(m[1]); const c2 = colN(m[3]);
      const top = cellText(ws.getCell(r1, c1).value);
      for (let r = r1; r <= r2; r += 1) for (let c = c1; c <= c2; c += 1) merged.set(`${r},${c}`, top);
    }
    const last = Math.min(ws.rowCount || 0, MAX_ROWS);
    for (let r = 1; r <= last; r += 1) {
      const row = ws.getRow(r); const cells = [];
      const width = Math.min(Math.max(ws.columnCount || 0, row.cellCount || 0), MAX_COLS);
      for (let c = 1; c <= width; c += 1) {
        const key = `${r},${c}`;
        cells.push(clean(merged.has(key) ? merged.get(key) : cellText(row.getCell(c).value)));
      }
      rows.push(cells);
    }
    const images = [];
    for (const im of ws.getImages ? ws.getImages() : []) {
      if (imageCount >= MAX_IMAGES) break;
      const media = wb.getImage(Number(im.imageId));
      if (!media || !media.buffer) continue;
      const tl = im.range && im.range.tl; const br = im.range && im.range.br;
      if (!tl) continue;
      // the cell the picture's middle sits in (a picture a little over a border still belongs to its row)
      const rowMid = br ? (tl.nativeRow + (tl.nativeRowOff || 0) / 1e6 + br.nativeRow + (br.nativeRowOff || 0) / 1e6) / 2 : tl.nativeRow;
      const colMid = br ? (tl.nativeCol + br.nativeCol) / 2 : tl.nativeCol;
      images.push({ row: Math.floor(rowMid + 0.0001), col: Math.floor(colMid + 0.0001), data: Buffer.from(media.buffer), ext: media.extension || 'png' });
      imageCount += 1;
    }
    out.push({ file, sheet: ws.name, rows, images });
  }
  return out;
}

function readXls(buffer, file) {
  const XLSX = require('xlsx');
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true, sheetRows: MAX_ROWS });
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true }).map((r) => r.slice(0, MAX_COLS).map((v) => clean(v)));
    // merged cells: every cell of the range gets the top-left value
    for (const m of ws['!merges'] || []) {
      const top = rows[m.s.r] ? rows[m.s.r][m.s.c] : '';
      for (let r = m.s.r; r <= m.e.r; r += 1) for (let c = m.s.c; c <= m.e.c; c += 1) { if (rows[r]) rows[r][c] = top; }
    }
    return { file, sheet: name, rows, images: [] };
  });
}

function readCsv(buffer, file) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { text = new TextDecoder('gb18030').decode(buffer); }
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const sep = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) { row.push(clean(cell)); cell = ''; }
    else if (ch === '\n') { row.push(clean(cell)); rows.push(row.slice(0, MAX_COLS)); row = []; cell = ''; if (rows.length >= MAX_ROWS) break; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(clean(cell)); rows.push(row.slice(0, MAX_COLS)); }
  return [{ file, sheet: 'CSV', rows, images: [] }];
}

// ---- PDF: the catalogue tables suppliers print (a header row, then one numbered row per part, a photo in the row)
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const objGet = (page, name) => new Promise((resolve) => {
  const t = setTimeout(() => resolve(null), 5000);
  try { page.objs.get(name, (o) => { clearTimeout(t); resolve(o); }); } catch { clearTimeout(t); resolve(null); }
});
async function readPdf(buffer, file, isHeaderWord) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  const OPS = pdfjs.OPS;
  const rows = []; const images = [];
  let columns = null;      // [{ x, text }] from the header row, kept from page to page (a page without its own header uses the last one)
  let textPages = 0;
  for (let p = 1; p <= Math.min(doc.numPages, 300); p += 1) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    // a text piece may hold several words ("128 F08-…", or a whole header line): each word gets its own place, in proportion to its letters
    const words = [];
    for (const i of tc.items) {
      if (!i.str || !i.str.trim()) continue;
      const x0 = i.transform[4]; const y = i.transform[5]; const w = i.width || 0; const h = Math.abs(i.transform[3]) || 8; const len = i.str.length || 1;
      const re = /\S+/g; let m;
      while ((m = re.exec(i.str))) words.push({ s: m[0], x: x0 + (w * m.index) / len, y, w: (w * m[0].length) / len, h });
    }
    // some PDFs place every character on its own: letters that touch on one line make one word again ("1","2","6" -> "126")
    words.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
    for (let k = words.length - 1; k > 0; k -= 1) {
      const a = words[k - 1]; const b = words[k];
      if (Math.abs(a.y - b.y) <= 2 && b.x - (a.x + a.w) < 1.5 && b.x >= a.x) { a.s += b.s; a.w = b.x + b.w - a.x; words.splice(k, 1); }
    }
    if (words.length) textPages += 1;
    // the header line: the line with the most header words
    const lines = new Map();
    for (const w of words) { const k = Math.round(w.y / 3); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(w); }
    let header = null; let best = 1;
    for (const ws of lines.values()) { const n = ws.filter((w) => isHeaderWord(w.s)).length; if (n > best) { best = n; header = ws; } }
    if (header) {
      const hs = header.slice().sort((a, b) => a.x - b.x);
      columns = hs.map((w) => ({ x: w.x, end: w.x + w.w, text: w.s.trim() }));
      if (p === 1 || !rows.length) rows.push(columns.map((c) => c.text));
    }
    if (!columns) continue;
    const headerY = header ? header[0].y : Infinity;
    // the column a word belongs to: the header whose span is nearest (a header and its cells are about centred)
    const colOf = (w) => {
      const mid = w.x + w.w / 2; let bestI = 0; let bestD = Infinity;
      columns.forEach((c, i) => { const cm = (c.x + c.end) / 2; const lo = i ? (columns[i - 1].x + columns[i - 1].end) / 2 : -Infinity; const hi = i < columns.length - 1 ? (columns[i + 1].x + columns[i + 1].end) / 2 : Infinity; if (mid > lo && mid < hi) { const d = Math.abs(mid - cm); if (d < bestD) { bestD = d; bestI = i; } } });
      return bestI;
    };
    const body = words.filter((w) => w.y < headerY - 2);
    // each row starts at its number in the first column ("1", "2"...)
    const anchors = body.filter((w) => colOf(w) === 0 && /^\d{1,5}$/.test(w.s.trim())).sort((a, b) => b.y - a.y);
    if (!anchors.length) continue;
    const bands = anchors.map((a, i) => {
      const top = i === 0 ? headerY - 2 : (anchors[i - 1].y + a.y) / 2;
      const bottom = i === anchors.length - 1 ? -Infinity : (a.y + anchors[i + 1].y) / 2;
      return { top, bottom };
    });
    const firstRow = rows.length;
    const cells = anchors.map(() => columns.map(() => []));
    for (const w of body) {
      const b = bands.findIndex((band) => w.y + w.h * 0.3 <= band.top && w.y + w.h * 0.3 > band.bottom);
      if (b >= 0) cells[b][colOf(w)].push(w);
    }
    for (const row of cells) {
      rows.push(row.map((ws) => {
        ws.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
        let s = ''; let prev = null;
        for (const w of ws) {
          if (prev) s += Math.abs(prev.y - w.y) > 2 ? '' : (w.x - (prev.x + prev.w) > 1.5 ? ' ' : '');
          s += w.s; prev = w;
        }
        return clean(s);
      }));
    }
    // the pictures: each one to the row whose band holds its middle
    if (images.length < MAX_IMAGES) {
      const ol = await page.getOperatorList();
      let ctm = [1, 0, 0, 1, 0, 0]; const st = [];
      for (let k = 0; k < ol.fnArray.length; k += 1) {
        const fn = ol.fnArray[k]; const a = ol.argsArray[k];
        if (fn === OPS.save) st.push(ctm);
        else if (fn === OPS.restore) ctm = st.pop() || ctm;
        else if (fn === OPS.transform) ctm = mul(ctm, a);
        else if (fn === OPS.paintImageXObject) {
          const mid = ctm[5] + ctm[3] / 2; const b = bands.findIndex((band) => mid <= band.top && mid > band.bottom);
          if (b < 0 || Math.abs(ctm[0]) < 20 || Math.abs(ctm[3]) < 20) continue;      // not in a row, or a tiny mark
          const img = await objGet(page, a[0]);
          if (!img || !img.data || !img.width || !img.height) continue;
          const col = colOf({ x: ctm[4], w: ctm[0] });
          images.push({ row: firstRow + b, col, data: Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), width: img.width, height: img.height, kind: img.kind });
          if (images.length >= MAX_IMAGES) break;
        }
      }
    }
    page.cleanup();
  }
  await doc.destroy();
  return [{ file, sheet: 'PDF', rows, images, scanned: textPages === 0 }];
}

async function readFile({ name, data }, isHeaderWord) {
  const buffer = Buffer.from(data);
  const lower = String(name || '').toLowerCase();
  const head = buffer.subarray(0, 8);
  if (lower.endsWith('.pdf') || head.toString('latin1', 0, 4) === '%PDF') return readPdf(buffer, name, isHeaderWord);
  if (head[0] === 0x50 && head[1] === 0x4b) return readXlsx(buffer, name);      // a zip: .xlsx
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) return readXls(buffer, name);      // the old .xls
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) return readCsv(buffer, name);
  throw new Error('This file type cannot be read: use Excel (.xlsx, .xls), CSV or PDF.');
}

module.exports = { readFile, readXlsx, readXls, readCsv, readPdf };
