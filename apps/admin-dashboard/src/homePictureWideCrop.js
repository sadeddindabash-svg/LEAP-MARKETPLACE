// patch-home-pictures-wide: the crop step of "Home page pictures". The home page tiles are WIDE (about 3.2 : 1), so the admin picks the wide part of any picture: a 960 x 300 frame shape.
// The picture always covers the whole frame (drag it, zoom it, never an empty edge). `offset` is where the picture's top-left corner is, in frame pixels (0 or negative).
export const OUTPUT_W = 960;
export const OUTPUT_H = 300;          // the picture that is saved: 960 x 300 (the server insists on exactly this)
export const MIN_SOURCE_W = 900;
export const MIN_SOURCE_H = 280;      // a smaller picture would look blurry on the tile
export const FRAME_W = 480;
export const FRAME_H = 150;           // the frame on screen: the same shape
export const TEXT_SIDE = 0.4;         // the left 40% of the tile is where the number and the word sit
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

/** The size at which the picture just covers the frame. */
export const baseScale = (width, height) => Math.max(FRAME_W / width, FRAME_H / height);
export const scaleFor = (width, height, zoom) => baseScale(width, height) * zoom;
/** Keeps the picture covering the frame: no empty edge on any side. */
export function clampOffset(offset, width, height, zoom) {
  const s = scaleFor(width, height, zoom);
  return { x: Math.min(0, Math.max(FRAME_W - width * s, offset.x)), y: Math.min(0, Math.max(FRAME_H - height * s, offset.y)) };
}
export function centeredOffset(width, height, zoom) {
  const s = scaleFor(width, height, zoom);
  return clampOffset({ x: (FRAME_W - width * s) / 2, y: (FRAME_H - height * s) / 2 }, width, height, zoom);
}
/** After zooming, the point of the picture that was in the middle of the frame stays in the middle. */
export function zoomKeepingCentre(offset, width, height, oldZoom, newZoom) {
  const before = scaleFor(width, height, oldZoom); const after = scaleFor(width, height, newZoom);
  const cx = (FRAME_W / 2 - offset.x) / before; const cy = (FRAME_H / 2 - offset.y) / before;
  return clampOffset({ x: FRAME_W / 2 - cx * after, y: FRAME_H / 2 - cy * after }, width, height, newZoom);
}
/** The chosen part, in the ORIGINAL picture's pixels: { sx, sy, sw, sh }. */
export function sourceRect(offset, width, height, zoom) {
  const s = scaleFor(width, height, zoom);
  return { sx: (0 - offset.x) / s, sy: (0 - offset.y) / s, sw: FRAME_W / s, sh: FRAME_H / s };
}
