import { OUTPUT_W, OUTPUT_H } from "./homePictureWideCrop";

// patch-home-pictures-wide: cuts the chosen wide part out of the picture and returns it as a 960 x 300 JPEG (usually 60 to 150 KB).
export function renderWideCrop(image, rect) {
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_W; canvas.height = OUTPUT_H;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, OUTPUT_W, OUTPUT_H);          // a transparent PNG becomes white, not black, in a JPEG
  ctx.drawImage(image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, OUTPUT_W, OUTPUT_H);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be prepared. Please try again."))), "image/jpeg", 0.86));
}
