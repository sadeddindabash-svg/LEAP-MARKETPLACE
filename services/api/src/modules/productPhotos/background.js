/**
 * patch-photo-backgrounds: places a cut-out part (engine.js "cutout", webp with alpha) on a background photo from the library, so it looks like one
 * real photo: the background a little out of focus with a soft fall-off of light, the part slightly turned and off centre (never twice the same),
 * a soft shadow from one light at the top left, the part's colour nudged toward the background's light, and one fine grain over all of it.
 * The same product photo and background always give the same picture (the "seed").
 * patch-photo-bg-size: the part is as big as on the plain grey: Settings > Product photos > Part size (fillPct, of the part's own longer side, before
 * it is turned), with only a little variety (at most 3% either way).
 *   placeOnBackground(cutout, background, { seed, fillPct }) -> webp buffer, 1000 x 1000
 */
const sharp = require('sharp');

const S = 1000;

function rng(seed) {      // mulberry32: small, fast, the same numbers for the same seed
  let a = (Number(seed) >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const seedOf = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

async function placeOnBackground(cutout, background, { seed = 1, fillPct = 62 } = {}) {
  const r = rng(typeof seed === 'number' ? seed : seedOf(seed));
  const between = (a, b) => a + (b - a) * r();
  // the background: square, slightly soft, light falling off toward the edges and the bottom
  const bg = await sharp(background, { failOn: 'error' }).rotate().resize(S, S, { fit: 'cover', kernel: 'lanczos3' }).removeAlpha().blur(1.6).raw().toBuffer();
  const canvas = new Float32Array(S * S * 3);
  let mean = [0, 0, 0];
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const dx = (x / S - 0.5) / 0.75; const dy = (y / S - 0.36) / 0.7; const d = Math.sqrt(dx * dx + dy * dy);
      const k = 1 - 0.22 * Math.max(0, Math.min(1, (d - 0.3) / 0.7));
      const i = (y * S + x) * 3;
      for (let c = 0; c < 3; c += 1) { canvas[i + c] = bg[i + c] * k; mean[c] += canvas[i + c]; }
    }
  }
  mean = mean.map((v) => v / (S * S));
  // the part: sized like on the plain grey (its longer side = fillPct of the square, give or take 3%), then turned a little
  const angle = between(-4.5, 4.5);
  const meta0 = await sharp(cutout).metadata();
  const want = (S * Math.max(0.5, Math.min(0.92, fillPct / 100)) * between(0.97, 1.03)) / Math.max(meta0.width, meta0.height);
  const sized = await sharp(cutout).ensureAlpha().resize(Math.max(1, Math.round(meta0.width * want)), Math.max(1, Math.round(meta0.height * want)), { fit: 'fill', kernel: want > 1 ? 'lanczos3' : 'mitchell' }).png().toBuffer();
  const turned = await sharp(sized).rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pw = turned.info.width; const ph = turned.info.height; const P = turned.data;
  const ox = Math.round((S - pw) / 2 + between(-0.04, 0.04) * S); const oy = Math.round((S - ph) / 2 + between(-0.035, 0.02) * S);
  // the shadow: the part's own outline, moved down and right (light from the top left), very soft
  const sh = Buffer.alloc(S * S); const sx = Math.round(between(0.012, 0.024) * S); const sy = Math.round(between(0.022, 0.034) * S);
  for (let y = 0; y < ph; y += 1) { const yy = oy + y + sy; if (yy < 0 || yy >= S) continue; for (let x = 0; x < pw; x += 1) { const xx = ox + x + sx; if (xx < 0 || xx >= S) continue; sh[yy * S + xx] = P[(y * pw + x) * 4 + 3]; } }
  const soft = await sharp(sh, { raw: { width: S, height: S, channels: 1 } }).blur(S * 0.016).extractChannel(0).raw().toBuffer();
  const depth = between(0.42, 0.55);
  for (let i = 0; i < S * S; i += 1) { if (!soft[i]) continue; const k = 1 - (soft[i] / 255) * depth; canvas[i * 3] *= k; canvas[i * 3 + 1] *= k; canvas[i * 3 + 2] *= k; }
  // the part on top, its colour moved 7% toward the background's light
  for (let y = 0; y < ph; y += 1) {
    const yy = oy + y; if (yy < 0 || yy >= S) continue;
    for (let x = 0; x < pw; x += 1) {
      const xx = ox + x; if (xx < 0 || xx >= S) continue;
      const s = (y * pw + x) * 4; const a = P[s + 3] / 255; if (a <= 0) continue;
      const c = (yy * S + xx) * 3;
      for (let k = 0; k < 3; k += 1) { const v = P[s + k] * 0.93 + mean[k] * 0.07; canvas[c + k] = v * a + canvas[c + k] * (1 - a); }
    }
  }
  // one grain over all of it
  const out = Buffer.alloc(S * S * 3);
  for (let i = 0; i < S * S; i += 1) {
    const g = (r() + r() + r() - 1.5) * 9;
    for (let k = 0; k < 3; k += 1) out[i * 3 + k] = Math.max(0, Math.min(255, Math.round(canvas[i * 3 + k] + g)));
  }
  return sharp(out, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 86 }).toBuffer();
}

/** a library background as uploaded: turned upright, at most 1600 x 1600 (cover), webp */
async function prepareBackground(buffer) {
  const meta = await sharp(buffer, { failOn: 'error' }).rotate().metadata();
  const w = meta.autoOrient ? meta.autoOrient.width : meta.width; const h = meta.autoOrient ? meta.autoOrient.height : meta.height;
  if (!w || !h || Math.min(w, h) < 500) { const e = new Error(`This photo is ${w} × ${h}. A background must be at least 500 × 500 (1000 × 1000 or more is best).`); e.code = 'too_small'; throw e; }
  const side = Math.min(1600, Math.min(w, h));
  return sharp(buffer).rotate().resize(side, side, { fit: 'cover' }).removeAlpha().webp({ quality: 88 }).toBuffer();
}

module.exports = { placeOnBackground, prepareBackground, seedOf, S };
