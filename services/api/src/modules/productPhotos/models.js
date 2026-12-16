// patch-product-photos: where the two model files are. They are not in git (78 MB): put them in /srv/leap/models/photo on the server
// (or set PHOTO_MODELS_DIR). Without them nothing is changed: the admin page says the models are missing.
const fs = require('fs');
const path = require('path');

const FILES = {
  seg: { name: 'isnet-general-use.onnx', sha256: '60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a' },      // IS-Net general use (Apache-2.0), from github.com/danielgatis/rembg releases
  det: { name: 'ppocr-det-v3.onnx', sha256: '3439588c030faea393a54515f51e983d8e155b19a2e8aba7891934c1cf0de526' },      // PP-OCRv3 text finder (Apache-2.0), from the rapidocr_onnxruntime package
};
const DIRS = () => [process.env.PHOTO_MODELS_DIR, '/srv/leap/models/photo', path.join(__dirname, '../../../models/photo')].filter(Boolean);

function modelsDir() {
  return DIRS().find((d) => Object.values(FILES).every((f) => fs.existsSync(path.join(d, f.name)))) || null;
}
function modelsStatus() {
  const dir = modelsDir();
  return { installed: Boolean(dir), dir, files: Object.values(FILES).map((f) => f.name), looked: DIRS() };
}
let ortLoaded = null;
function onnxAvailable() {
  if (ortLoaded !== null) return ortLoaded;
  try { require.resolve('onnxruntime-node'); ortLoaded = true; } catch { ortLoaded = false; }
  return ortLoaded;
}
async function loadModels() {
  const dir = modelsDir(); if (!dir) throw new Error('photo models are not installed');
  const ort = require('onnxruntime-node');
  const opt = { intraOpNumThreads: 1, interOpNumThreads: 1, graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false };      // 1 core of 2; about 1.1 GB
  return { ort, seg: await ort.InferenceSession.create(path.join(dir, FILES.seg.name), opt), det: await ort.InferenceSession.create(path.join(dir, FILES.det.name), opt) };
}
module.exports = { FILES, modelsDir, modelsStatus, loadModels, onnxAvailable };
