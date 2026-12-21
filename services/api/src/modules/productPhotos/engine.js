/**
 * patch-product-photos: improves one product photo, on this server only (no outside service).
 *   1. finds writing in the photo (PP-OCR v3 text finder, Apache-2.0)
 *   2. cuts the part out (IS-Net general use, Apache-2.0)
 *   3. drops pieces that are only writing (names, OE numbers, "left/right" lines) with the background;
 *      writing that sits on the part is kept and the photo is marked "check"
 *   4. mild light and colour correction, measured on the part only
 *   5. puts the part on a grey square (1000 x 1000), centred, with a soft shadow
 * When the cut-out is not clear, nothing is cut or erased: the photo is only lit and framed on grey, and marked "check".
 * Same steps as the test bench the person approved (22 of their photos).
 *
 * improve(buffer, rules, models) -> { result: 'clean' | 'check' | 'tiny' | 'nopart', improved, framed, ownBg, cutout, width, height, notes, removedText, enlarged }
 *   improved / framed: webp buffers (framed = the whole original photo, lit and framed on grey: used for "Keep original").
 * patch-photo-backgrounds: two more results, and nothing is final until an admin approves it (Admin > Products > Photos to check):
 *   ownBg:  the photo improved with its OWN background kept: 1000 x 1000, the part centred, light and colour corrected, writing that is not on the
 *           part painted over with the background around it;
 *   cutout: the part alone (transparent around it, webp with alpha), for placing it on a background from the library (background.js).
 *   When the cut-out is not sure, ownBg is the whole photo, lit and squared (nothing painted over), and cutout is null.
 */
const sharp = require('sharp');

const SIDE = 1000;

/** patch-photo-backgrounds: pixels under `mask` (1) are filled from the pixels around them (a blur that only counts the others), so writing
 *  on a plain background disappears into it */
async function fillFrom(rgb, w, h, mask, sigma) {
  const valid = Buffer.alloc(w * h); const masked = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i += 1) { if (!mask[i]) { valid[i] = 255; masked[i * 3] = rgb[i * 3]; masked[i * 3 + 1] = rgb[i * 3 + 1]; masked[i * 3 + 2] = rgb[i * 3 + 2]; } }
  const s = Math.max(2, Math.min(60, sigma));
  const B = await sharp(masked, { raw: { width: w, height: h, channels: 3 } }).blur(s).raw().toBuffer();
  const V = await sharp(valid, { raw: { width: w, height: h, channels: 1 } }).blur(s).extractChannel(0).raw().toBuffer();
  const out = Buffer.from(rgb);
  for (let i = 0; i < w * h; i += 1) {
    if (!mask[i]) continue;
    const v = V[i] / 255;
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] = v > 0.02 ? Math.max(0, Math.min(255, Math.round(B[i * 3 + c] / v))) : rgb[i * 3 + c];
  }
  return out;
}

/** patch-photo-backgrounds: a 1000 x 1000 square of the photo itself, centred on the part (box) with the part filling `fill` of it; where the square
 *  goes past the photo's edge, the photo is mirrored, so the background simply continues */
async function ownSquare(rgb, w, h, box, fill) {
  let cx = w / 2; let cy = h / 2; let side = Math.max(w, h);
  if (box) { cx = (box.x0 + box.x1) / 2; cy = (box.y0 + box.y1) / 2; side = Math.max(box.x1 - box.x0 + 1, box.y1 - box.y0 + 1) / fill; }
  side = Math.max(16, Math.round(side));
  let left = Math.round(cx - side / 2); let top = Math.round(cy - side / 2);
  const pad = { left: Math.max(0, -left), top: Math.max(0, -top), right: Math.max(0, left + side - w), bottom: Math.max(0, top + side - h) };
  const most = Math.min(w, h) - 1;      // a mirror cannot be wider than the photo: past that the square is smaller
  if (Math.max(pad.left, pad.top, pad.right, pad.bottom) > most) {
    side = Math.min(side, Math.min(w, h) + 2 * most); left = Math.round(cx - side / 2); top = Math.round(cy - side / 2);
    pad.left = Math.max(0, -left); pad.top = Math.max(0, -top); pad.right = Math.max(0, left + side - w); pad.bottom = Math.max(0, top + side - h);
  }
  let img = sharp(rgb, { raw: { width: w, height: h, channels: 3 } });
  if (pad.left || pad.top || pad.right || pad.bottom) img = sharp(await img.extend({ ...pad, extendWith: 'mirror' }).raw().toBuffer(), { raw: { width: w + pad.left + pad.right, height: h + pad.top + pad.bottom, channels: 3 } });
  return img.extract({ left: left + pad.left, top: top + pad.top, width: side, height: side }).resize(SIDE, SIDE, { kernel: side < SIDE ? 'lanczos3' : 'mitchell' })
    .webp({ quality: 86 }).toBuffer();
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  const n = parseInt(m ? m[1] : 'DDE1E6', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

async function decode(buffer) {
  const img = sharp(buffer, { failOn: 'error', limitInputPixels: 60e6 }).rotate().flatten({ background: '#ffffff' }).removeAlpha().toColourspace('srgb');
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { rgb: data, w: info.width, h: info.height };
}

/** RGB (w x h) -> float32 CHW tensor data of size W x H, normalised */
async function toTensor(rgb, w, h, W, H, mean, std, bgr = false) {
  const { data } = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer({ resolveWithObject: true });
  const n = W * H; const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      const src = bgr ? 2 - c : c;
      out[c * n + i] = (data[i * 3 + src] / 255 - mean[c]) / std[c];
    }
  }
  return out;
}

/** float map (W x H, 0..1) -> Uint8 map (w x h), bilinear */
async function resizeMap(map, W, H, w, h) {
  const u8 = Buffer.alloc(W * H);
  for (let i = 0; i < map.length; i += 1) u8[i] = Math.max(0, Math.min(255, Math.round(map[i] * 255)));
  if (W === w && H === h) return u8;
  return sharp(u8, { raw: { width: W, height: H, channels: 1 } }).resize(w, h, { fit: 'fill', kernel: 'linear' }).extractChannel(0).raw().toBuffer();      // sharp gives 3 channels unless asked
}

/** connected components (8-neighbour) of a 0/1 map; returns { labels: Int32Array, sizes: number[] (index = label) } */
function components(bin, w, h) {
  const labels = new Int32Array(w * h); const sizes = [0]; const stack = new Int32Array(w * h);
  let next = 1;
  for (let s = 0; s < w * h; s += 1) {
    if (!bin[s] || labels[s]) continue;
    let top = 0; stack[top++] = s; labels[s] = next; let size = 0;
    while (top) {
      const p = stack[--top]; size += 1; const x = p % w; const y = (p - x) / w;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx; if (bin[q] && !labels[q]) { labels[q] = next; stack[top++] = q; }
        }
      }
    }
    sizes.push(size); next += 1;
  }
  return { labels, sizes };
}

function dilate(bin, w, h, r) {      // square max filter, separable
  const tmp = new Uint8Array(w * h); const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    let last = -1e9;
    for (let x = 0; x < w; x += 1) if (bin[y * w + x]) last = x; else if (x - last <= r) tmp[y * w + x] = 1;
    last = 1e9;
    for (let x = w - 1; x >= 0; x -= 1) { if (bin[y * w + x]) { last = x; tmp[y * w + x] = 1; } else if (last - x <= r) tmp[y * w + x] = 1; }
  }
  for (let x = 0; x < w; x += 1) {
    let last = -1e9;
    for (let y = 0; y < h; y += 1) if (tmp[y * w + x]) { last = y; out[y * w + x] = 1; } else if (y - last <= r) out[y * w + x] = 1;
    last = 1e9;
    for (let y = h - 1; y >= 0; y -= 1) if (tmp[y * w + x]) last = y; else if (last - y <= r) out[y * w + x] = 1;
  }
  return out;
}

/** text boxes in image pixels: [{ x0, y0, x1, y1 }] (PP-OCR DB detector, as RapidOCR runs it) */
async function findText(models, rgb, w, h) {
  let k = 736 / Math.min(w, h); if (Math.max(w, h) * k > 1600) k = 1600 / Math.max(w, h);
  const W = Math.max(32, Math.round((w * k) / 32) * 32); const H = Math.max(32, Math.round((h * k) / 32) * 32);
  const x = await toTensor(rgb, w, h, W, H, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225], true);
  const s = models.det; const out = await s.run({ [s.inputNames[0]]: new models.ort.Tensor('float32', x, [1, 3, H, W]) });
  const prob = out[s.outputNames[0]].data;      // 1 x 1 x H x W
  const bin = new Uint8Array(W * H); for (let i = 0; i < W * H; i += 1) bin[i] = prob[i] > 0.3 ? 1 : 0;
  const d = dilate(bin, W, H, 1);
  const { labels, sizes } = components(d, W, H);
  const box = sizes.map(() => ({ x0: 1e9, y0: 1e9, x1: -1, y1: -1, sum: 0, n: 0 }));
  for (let i = 0; i < W * H; i += 1) {
    const l = labels[i]; if (!l) continue; const b = box[l]; const xx = i % W; const yy = (i - xx) / W;
    if (xx < b.x0) b.x0 = xx; if (xx > b.x1) b.x1 = xx; if (yy < b.y0) b.y0 = yy; if (yy > b.y1) b.y1 = yy; b.sum += prob[i]; b.n += 1;
  }
  const res = [];
  for (let l = 1; l < box.length; l += 1) {
    const b = box[l]; const bw = b.x1 - b.x0 + 1; const bh = b.y1 - b.y0 + 1;
    let sum = 0; for (let yy = b.y0; yy <= b.y1; yy += 1) for (let xx = b.x0; xx <= b.x1; xx += 1) sum += prob[yy * W + xx];
    if (Math.min(bw, bh) < 3 || sum / (bw * bh) < 0.5) continue;      // the score over the whole box, as RapidOCR's "fast" mode
    const grow = (bw * bh * 1.6) / (2 * (bw + bh)) / 2;      // unclip 1.6, as a margin round the box
    res.push({ x0: Math.max(0, Math.floor((b.x0 - grow) / (W / w))), y0: Math.max(0, Math.floor((b.y0 - grow) / (H / h))),
      x1: Math.min(w, Math.ceil((b.x1 + 1 + grow) / (W / w))), y1: Math.min(h, Math.ceil((b.y1 + 1 + grow) / (H / h))) });
  }
  return res;
}

async function cutout(models, rgb, w, h) {
  const x = await toTensor(rgb, w, h, 1024, 1024, [0.5, 0.5, 0.5], [1, 1, 1]);
  const s = models.seg; const out = await s.run({ [s.inputNames[0]]: new models.ort.Tensor('float32', x, [1, 3, 1024, 1024]) });
  const raw = out[s.outputNames[0]].data; const n = 1024 * 1024;
  let mi = Infinity; let ma = -Infinity; for (let i = 0; i < n; i += 1) { if (raw[i] < mi) mi = raw[i]; if (raw[i] > ma) ma = raw[i]; }
  const m = new Float32Array(n); const span = Math.max(ma - mi, 1e-6); for (let i = 0; i < n; i += 1) m[i] = (raw[i] - mi) / span;
  return resizeMap(m, 1024, 1024, w, h);      // Uint8 0..255
}

/** mild levels + grey-world, measured where alpha > 0.5 (alpha Uint8 0..255 or null = whole photo) */
function autoLight(rgb, alpha) {
  const hist = new Uint32Array(256); let n = 0; const sum = [0, 0, 0];
  for (let i = 0, p = 0; p < rgb.length; i += 1, p += 3) {
    if (alpha && alpha[i] < 128) continue;
    hist[rgb[p]] += 1; hist[rgb[p + 1]] += 1; hist[rgb[p + 2]] += 1; n += 1;
  }
  if (n < 500) return Buffer.from(rgb);
  const pct = (q) => { let acc = 0; const target = q * n * 3; for (let v = 0; v < 256; v += 1) { acc += hist[v]; if (acc >= target) return v; } return 255; };
  const lo = Math.min(pct(0.01), 40); const hi = Math.max(pct(0.993), 200);
  const k = 255 / Math.max(hi - lo, 1);
  const out = Buffer.alloc(rgb.length);
  for (let p = 0; p < rgb.length; p += 1) out[p] = Math.max(0, Math.min(255, Math.round((rgb[p] - lo) * k)));
  for (let i = 0, p = 0; p < out.length; i += 1, p += 3) { if (alpha && alpha[i] < 128) continue; sum[0] += out[p]; sum[1] += out[p + 1]; sum[2] += out[p + 2]; }
  const mean = (sum[0] + sum[1] + sum[2]) / 3; const g = sum.map((v) => Math.max(0.94, Math.min(1.06, mean / Math.max(v, 1))));
  for (let p = 0; p < out.length; p += 3) for (let c = 0; c < 3; c += 1) out[p + c] = Math.max(0, Math.min(255, Math.round(out[p + c] * g[c])));
  return out;
}

/** place an RGB part with its alpha (pw x ph) on a grey square; shadow optional */
async function compose(part, alpha, pw, ph, rules, { shadow, sharpen }) {
  const grey = hexToRgb(rules.background);
  const fill = Math.max(0.7, Math.min(0.92, (rules.fillPct || 84) / 100));
  const k = (SIDE * fill) / Math.max(pw, ph);
  const nw = Math.max(1, Math.round(pw * k)); const nh = Math.max(1, Math.round(ph * k));
  let img = sharp(part, { raw: { width: pw, height: ph, channels: 3 } }).resize(nw, nh, { fit: 'fill', kernel: k > 1 ? 'lanczos3' : 'mitchell' });
  if (k > 1 && sharpen) img = img.sharpen({ sigma: 1.0, m1: 0.5, m2: 1.5 });
  const P = await img.raw().toBuffer();
  const A = alpha ? await sharp(alpha, { raw: { width: pw, height: ph, channels: 1 } }).resize(nw, nh, { fit: 'fill', kernel: 'linear' }).extractChannel(0).raw().toBuffer() : null;
  const ox = Math.floor((SIDE - nw) / 2); const oy = Math.floor((SIDE - nh) / 2);
  const canvas = new Float32Array(SIDE * SIDE * 3);
  for (let i = 0; i < SIDE * SIDE; i += 1) { canvas[i * 3] = grey[0]; canvas[i * 3 + 1] = grey[1]; canvas[i * 3 + 2] = grey[2]; }
  if (shadow && A) {
    const sh = Buffer.alloc(SIDE * SIDE); const drop = Math.round(SIDE * 0.012);
    for (let y = 0; y < nh; y += 1) { const yy = oy + y + drop; if (yy >= SIDE) break; for (let x = 0; x < nw; x += 1) sh[yy * SIDE + ox + x] = A[y * nw + x]; }
    const blurred = await sharp(sh, { raw: { width: SIDE, height: SIDE, channels: 1 } }).blur(SIDE * 0.012).extractChannel(0).raw().toBuffer();
    for (let i = 0; i < SIDE * SIDE; i += 1) { const d = 1 - (blurred[i] / 255) * 0.16; canvas[i * 3] *= d; canvas[i * 3 + 1] *= d; canvas[i * 3 + 2] *= d; }
  }
  for (let y = 0; y < nh; y += 1) {
    for (let x = 0; x < nw; x += 1) {
      const a = A ? A[y * nw + x] / 255 : 1; if (a <= 0) continue;
      const c = ((oy + y) * SIDE + ox + x) * 3; const s = (y * nw + x) * 3;
      canvas[c] = P[s] * a + canvas[c] * (1 - a); canvas[c + 1] = P[s + 1] * a + canvas[c + 1] * (1 - a); canvas[c + 2] = P[s + 2] * a + canvas[c + 2] * (1 - a);
    }
  }
  const out = Buffer.alloc(SIDE * SIDE * 3); for (let i = 0; i < out.length; i += 1) out[i] = Math.max(0, Math.min(255, Math.round(canvas[i])));
  return { webp: await sharp(out, { raw: { width: SIDE, height: SIDE, channels: 3 } }).webp({ quality: 86 }).toBuffer(), enlarged: k };
}

async function improve(buffer, rules, models) {
  const { rgb, w, h } = await decode(buffer);
  const tinyPx = rules.tinyPx || 200; const enlargeCheck = Number(rules.enlargeCheck || 2.5);
  const notes = [];
  const lit = autoLight(rgb, null);
  const framed = (await compose(lit, null, w, h, rules, { shadow: false, sharpen: true })).webp;
  if (Math.min(w, h) < tinyPx) return { result: 'tiny', framed, improved: null, width: w, height: h, notes: ['too small'], removedText: 0, enlarged: null };

  const boxes = await findText(models, rgb, w, h);
  const soft = await cutout(models, rgb, w, h);
  const n = w * h;
  const hard = new Uint8Array(n); for (let i = 0; i < n; i += 1) hard[i] = soft[i] > 127 ? 1 : 0;
  const { labels, sizes } = components(hard, w, h);
  const tmask = new Uint8Array(n);
  for (const b of boxes) {
    const pad = Math.max(4, Math.round(0.15 * (b.y1 - b.y0)));
    for (let y = Math.max(0, b.y0 - pad); y < Math.min(h, b.y1 + pad); y += 1) for (let x = Math.max(0, b.x0 - pad); x < Math.min(w, b.x1 + pad); x += 1) tmask[y * w + x] = 1;
  }
  const inText = new Array(sizes.length).fill(0); for (let i = 0; i < n; i += 1) if (labels[i] && tmask[i]) inText[labels[i]] += 1;
  const big = Math.max(0, ...sizes.slice(1));
  const keepLabel = sizes.map((a, l) => l > 0 && a >= 0.02 * big && !(inText[l] / a > 0.5 && a < 0.5 * big));
  let keep = new Uint8Array(n); let kept = 0;
  for (let i = 0; i < n; i += 1) if (keepLabel[labels[i]]) { keep[i] = 1; kept += 1; }
  if (kept === 0) { keep = hard; kept = hard.reduce((a, v) => a + v, 0); }
  if (kept < 0.005 * n) return { result: 'nopart', framed, improved: null, width: w, height: h, notes: ['no part found'], removedText: boxes.length, enlarged: null };

  let unsure = 0; for (let i = 0; i < n; i += 1) if (soft[i] > 38 && soft[i] < 217) unsure += 1;
  if (unsure / kept > 0.25) {
    notes.push('cut-out not sure: photo only framed');
    const ownBg = await ownSquare(lit, w, h, null, 1);      // patch-photo-backgrounds
    return { result: 'check', framed, improved: framed, ownBg, cutout: null, width: w, height: h, notes, removedText: 0, enlarged: null };
  }
  let onPart = 0; let removed = 0;
  const offPart = [];      // patch-photo-backgrounds: the writing boxes that are not on the part (painted over in ownBg)
  for (const b of boxes) {
    let cov = 0; for (let y = b.y0; y < b.y1; y += 1) for (let x = b.x0; x < b.x1; x += 1) cov += keep[y * w + x];
    if (cov / Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0)) > 0.35) onPart += 1; else { removed += 1; offPart.push(b); }
  }
  if (onPart) notes.push('writing on the part');
  const dk = dilate(keep, w, h, 3);
  let alpha = Buffer.alloc(n); for (let i = 0; i < n; i += 1) alpha[i] = dk[i] ? soft[i] : 0;
  alpha = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).blur(0.6).extractChannel(0).raw().toBuffer();
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let i = 0; i < n; i += 1) if (alpha[i] > 25) { const x = i % w; const y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { result: 'nopart', framed, improved: null, width: w, height: h, notes: ['no part found'], removedText: removed, enlarged: null };
  const pw = x1 - x0 + 1; const ph = y1 - y0 + 1;
  const litPart = autoLight(rgb, alpha);
  const part = Buffer.alloc(pw * ph * 3); const pa = Buffer.alloc(pw * ph);
  for (let y = 0; y < ph; y += 1) { litPart.copy(part, y * pw * 3, ((y0 + y) * w + x0) * 3, ((y0 + y) * w + x0 + pw) * 3); alpha.copy(pa, y * pw, (y0 + y) * w + x0, (y0 + y) * w + x0 + pw); }
  const { webp, enlarged } = await compose(part, pa, pw, ph, rules, { shadow: rules.shadow !== false, sharpen: true });
  if (enlarged > enlargeCheck) notes.push(`enlarged ${enlarged.toFixed(1)} times`);
  // patch-photo-backgrounds: the photo with its own background (writing off the part painted over), and the part alone
  const fill = Math.max(0.7, Math.min(0.92, (rules.fillPct || 84) / 100));
  let ownRgb = lit;      // the light measured on the whole photo, so its own background keeps its colour
  if (offPart.length) {
    const tm = new Uint8Array(n); let tallest = 0;
    for (const b of offPart) {
      const pad = Math.max(3, Math.round(0.25 * (b.y1 - b.y0))); tallest = Math.max(tallest, b.y1 - b.y0);
      for (let y = Math.max(0, b.y0 - pad); y < Math.min(h, b.y1 + pad); y += 1) for (let x = Math.max(0, b.x0 - pad); x < Math.min(w, b.x1 + pad); x += 1) if (!dk[y * w + x]) tm[y * w + x] = 1;
    }
    ownRgb = await fillFrom(lit, w, h, tm, tallest * 0.9);
  }
  const ownBg = await ownSquare(ownRgb, w, h, { x0, y0, x1, y1 }, fill);
  const rgba = Buffer.alloc(pw * ph * 4); for (let i = 0; i < pw * ph; i += 1) { rgba[i * 4] = part[i * 3]; rgba[i * 4 + 1] = part[i * 3 + 1]; rgba[i * 4 + 2] = part[i * 3 + 2]; rgba[i * 4 + 3] = pa[i]; }
  const cut = await sharp(rgba, { raw: { width: pw, height: ph, channels: 4 } }).resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
  return { result: notes.length ? 'check' : 'clean', improved: webp, framed, ownBg, cutout: cut, width: w, height: h, notes, removedText: removed, enlarged: Math.round(enlarged * 10) / 10 };
}

module.exports = { improve, hexToRgb, components, dilate, fillFrom, ownSquare, SIDE };
