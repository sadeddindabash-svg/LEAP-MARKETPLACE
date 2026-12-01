/**
 * The delivery address label (patch-labels-redesign: design C, "two languages side by side", chosen by the person from the mockups):
 * 4×6 in (288×432 pt), black and white for a thermal printer.
 *   black band    the Leap circle + LEAP AUTO PARTS · ليب لقطع السيارات
 *   two columns   DELIVER TO (English: name, address) | التوصيل إلى (the name and address as the buyer typed them, when in Arabic)
 *   bold line     the phone · the Saudi address code in a black box
 *   the QR        big, with SCAN TO DELIVER · امسح للتسليم beside it; the driver's step under it (photo + the buyer's 4-digit code)
 *   black band    the order number · PARCEL 1/2 · طرد
 *   footer        "Confidential: contains personal data. Destroy after delivery."
 * Only what the driver needs: no e-mail, no prices, and the driver's link is not printed as text (the QR only).
 */
const { ARABIC, arabicWidth, drawArabic } = require('../shared/arabicPdf');      // Arabic joined and right to left, on any PDFKit version
const SIZE = [288, 432];

/** The Arabic side of the label from getHubAddressRow(): the name and the address as the buyer typed them, only when they are in Arabic. */
function arabicSideOf(addr) {
  const o = addr && addr.original;
  if (!o) return null;
  const isAr = (s) => typeof s === 'string' && ARABIC.test(s);
  const name = isAr(o.recipient_name) ? o.recipient_name : null;
  const lines = [o.street_address, [o.city, o.state].filter(Boolean).join('، ')].filter(isAr);
  return name || lines.length ? { name, lines } : null;
}

/**
 * Draws the label into a PDFKit document created with { size: SIZE, margin: 0 } (it does not end it).
 * data: { orderId, parcel: [i, n], name, phone, addressLines: [string], addressCode, qr: { modules } | null, logoPath | null,
 *         arabic: { name, lines } | null, fonts: { arabicRegular, arabicBold } }
 */
function drawAddressLabel(doc, data) {
  const W = SIZE[0];
  const H = SIZE[1];
  const side = 12;
  const w = W - side * 2;
  doc.registerFont('Ar', data.fonts.arabicRegular);
  doc.registerFont('Ar-Bold', data.fonts.arabicBold);
  const ar = (bold, size) => doc.font(bold ? 'Ar-Bold' : 'Ar').fontSize(size);
  // Arabic, wrapped to a width (word by word), right-aligned; returns the height used
  function arabicBlock(text, x, y, width, { size = 9, bold = false, gap = 1.5 } = {}) {
    ar(bold, size).fillColor('#000');
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const word of words) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && arabicWidth(doc, next) > width) { lines.push(cur); cur = word; } else cur = next;
    }
    if (cur) lines.push(cur);
    const lh = doc.currentLineHeight(true) + gap;
    lines.forEach((line, i) => drawArabic(doc, line, x, y + i * lh, { width, align: 'right' }));
    return lines.length * lh;
  }
  // English (or Arabic, when the text has Arabic letters) wrapped to a width; returns the height used
  function put(text, x, y, width, { size = 9, bold = false, align = 'left' } = {}) {
    const raw = text === null || text === undefined ? '' : String(text);
    if (ARABIC.test(raw)) return arabicBlock(raw, x, y, width, { size, bold });
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor('#000');
    const h = doc.heightOfString(raw || ' ', { width });
    doc.text(raw, x, y, { width, align });
    return h;
  }

  // ---- top band: the Leap circle, the name in English and Arabic
  const topH = 34;
  doc.rect(0, 0, W, topH).fill('#000');
  const circle = 24;
  const cy = topH / 2;
  if (data.logoPath) doc.image(data.logoPath, side, cy - circle / 2, { width: circle, height: circle });
  else {
    doc.circle(side + circle / 2, cy, circle / 2).fill('#fff');
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#000').text('LEAP', side, cy - 3.5, { width: circle, align: 'center', lineBreak: false });
  }
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#fff').text('LEAP AUTO PARTS', side + circle + 7, cy - 5.5, { lineBreak: false });
  ar(true, 10).fillColor('#fff');
  drawArabic(doc, 'ليب لقطع السيارات', side, cy - 8, { width: w, align: 'right' });

  // ---- two columns: English | Arabic (as the buyer typed it). No Arabic: the English column takes the whole width.
  const arSide = data.arabic && (data.arabic.name || (data.arabic.lines || []).length) ? data.arabic : null;
  const top = topH + 7;
  const colW = arSide ? (w - 12) / 2 : w;
  let yl = top;
  doc.font('Helvetica-Bold').fontSize(6.3).fillColor('#444').text('DELIVER TO', side, yl, { characterSpacing: 0.6, lineBreak: false });
  yl += 9;
  yl += put(data.name, side, yl, colW, { size: 12, bold: true }) + 2;
  for (const line of data.addressLines || []) yl += put(line, side, yl, colW, { size: 8.2 }) + 0.5;
  let yr = top;
  if (arSide) {
    const xr = side + colW + 12;
    doc.moveTo(side + colW + 6, top - 2).lineTo(side + colW + 6, Math.max(yl, top + 40)).lineWidth(0.8).strokeColor('#000').stroke();
    ar(true, 6.8).fillColor('#444');
    drawArabic(doc, 'التوصيل إلى', xr, yr - 2, { width: colW, align: 'right' });
    yr += 10;
    if (arSide.name) yr += arabicBlock(arSide.name, xr, yr, colW, { size: 12, bold: true }) + 1;
    for (const line of arSide.lines || []) yr += arabicBlock(line, xr, yr, colW, { size: 8.4 });
  }
  let y = Math.max(yl, yr) + 5;
  doc.moveTo(0, y).lineTo(W, y).lineWidth(2).strokeColor('#000').stroke();

  // ---- the phone and the address code on one bold line
  y += 6;
  const rowH = 20;
  if (data.phone) doc.font('Helvetica-Bold').fontSize(13).fillColor('#000').text(`Tel ${data.phone}`, side, y + 3.5, { lineBreak: false });
  if (data.addressCode) {
    doc.font('Helvetica-Bold').fontSize(13);
    const cw = doc.widthOfString(String(data.addressCode)) + 14;
    doc.roundedRect(W - side - cw, y, cw, rowH, 3).fill('#000');
    doc.fillColor('#fff').text(String(data.addressCode), W - side - cw + 7, y + 3.5, { lineBreak: false });
  }
  y += rowH + 6;
  doc.moveTo(0, y).lineTo(W, y).lineWidth(2).strokeColor('#000').stroke();

  // ---- bottom band and footer first (the QR fills what is left between)
  const footH = 14;
  const bandH = 26;
  const bandTop = H - footH - bandH;
  doc.rect(0, bandTop, W, bandH).fill('#000');
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#fff').text(data.orderId || '', side, bandTop + 7.5, { width: w / 2, lineBreak: false });
  const parcelEn = `PARCEL ${data.parcel[0]}/${data.parcel[1]} · `;
  ar(true, 11);
  const arP = 'طرد';
  const arPW = arabicWidth(doc, arP);
  doc.font('Helvetica-Bold').fontSize(12);
  const enPW = doc.widthOfString(parcelEn);
  const px = W - side - arPW - enPW;
  doc.fillColor('#fff').text(parcelEn, px, bandTop + 7.5, { lineBreak: false });
  ar(true, 11).fillColor('#fff');
  drawArabic(doc, arP, px + enPW, bandTop + 4.5, { width: arPW, align: 'left' });
  doc.font('Helvetica').fontSize(5.6).fillColor('#333').text('Confidential: contains personal data. Use only to deliver this parcel. Destroy after delivery.', side, bandTop + bandH + 4.5, { width: w, align: 'center', lineBreak: false });

  // ---- the QR with "SCAN TO DELIVER" beside it, the driver's step under both
  const stepH = 22;
  const room = bandTop - y - 10 - stepH;
  const qrSize = Math.max(90, Math.min(165, room));
  const besideW = 92;
  const groupW = qrSize + 14 + besideW;
  const qrLeft = Math.max(side, (W - groupW) / 2);
  const qrTop = y + 6 + Math.max(0, (room - qrSize) / 2);
  if (data.qr && data.qr.modules) {
    const cells = data.qr.modules.size;
    const cell = qrSize / cells;
    doc.rect(qrLeft - 4, qrTop - 4, qrSize + 8, qrSize + 8).fill('#fff');
    for (let r = 0; r < cells; r += 1) {
      for (let c = 0; c < cells; c += 1) {
        if (data.qr.modules.get(r, c)) doc.rect(qrLeft + c * cell, qrTop + r * cell, cell + 0.05, cell + 0.05).fill('#000');
      }
    }
  } else {
    doc.rect(qrLeft, qrTop, qrSize, qrSize).lineWidth(1).dash(4, { space: 3 }).strokeColor('#999').stroke().undash();
    doc.font('Helvetica').fontSize(8).fillColor('#666').text('QR not available', qrLeft, qrTop + qrSize / 2 - 4, { width: qrSize, align: 'center' });
  }
  const bx = qrLeft + qrSize + 14;
  const by = qrTop + qrSize / 2 - 30;
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#000').text('SCAN TO', bx, by, { width: besideW, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#000').text('DELIVER', bx, by + 16, { width: besideW, align: 'center', lineBreak: false });
  ar(true, 13).fillColor('#000');
  drawArabic(doc, 'امسح للتسليم', bx, by + 34, { width: besideW, align: 'center' });
  const sy = bandTop - stepH;
  doc.font('Helvetica').fontSize(7).fillColor('#000').text("Photo + the buyer's 4-digit code, face to face", side, sy, { width: w, align: 'center', lineBreak: false });
  ar(false, 7).fillColor('#000');
  drawArabic(doc, 'صورة + رمز المشتري المكوّن من 4 أرقام، وجهًا لوجه', side, sy + 8, { width: w, align: 'center' });
}

module.exports = { SIZE, drawAddressLabel, arabicSideOf };
