// patch-smart-import: reads the uploaded files in a worker thread (time and memory limited by service.js), so a broken or hostile file
// can only stop this worker. Gets [{ name, data }]; answers { tables } or { error }.
const { parentPort, workerData } = require('worker_threads');
const { readFile } = require('./readers');
const { isHeaderWord } = require('./interpret');

(async () => {
  const tables = []; const problems = [];
  for (const f of workerData.files) {
    try {
      const t = await readFile(f, isHeaderWord);
      tables.push(...t);
    } catch (err) {
      problems.push({ file: f.name, error: String(err && err.message ? err.message : err).slice(0, 300) });
    }
  }
  // the pictures' bytes go back without copying (transfer)
  const transfer = [];
  for (const t of tables) for (const im of t.images) { const ab = im.data.buffer.slice(im.data.byteOffset, im.data.byteOffset + im.data.byteLength); im.data = ab; transfer.push(ab); }
  parentPort.postMessage({ tables, problems }, transfer);
})().catch((err) => parentPort.postMessage({ tables: [], problems: [{ file: '', error: String(err && err.message ? err.message : err) }] }));
