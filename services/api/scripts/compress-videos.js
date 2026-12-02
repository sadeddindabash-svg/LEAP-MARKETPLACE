#!/usr/bin/env node
// patch-video-compress: makes the product videos ALREADY uploaded smaller, in place (same file name, so every link keeps working).
//   cd /srv/leap/app/services/api
//   node scripts/compress-videos.js            lists what it would do
//   node scripts/compress-videos.js --write    does it
// Only .mp4 files over 3 MB; a file is replaced only when the new one is smaller. Nothing else is touched.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { shrinkVideo, hasFfmpeg } = require('../src/modules/uploads/shrinkVideo');

const DIR = path.join(__dirname, '..', 'uploads');
const write = process.argv.includes('--write');
const MIN = 3 * 1024 * 1024;
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

(async () => {
  if (!hasFfmpeg()) { console.log('ffmpeg is not installed here (npm install @ffmpeg-installer/ffmpeg in services/api). Nothing done.'); process.exit(1); }
  const files = fs.readdirSync(DIR).filter((f) => /\.mp4$/i.test(f)).map((f) => ({ f, p: path.join(DIR, f), size: fs.statSync(path.join(DIR, f)).size })).filter((x) => x.size > MIN).sort((a, b) => b.size - a.size);
  if (!files.length) { console.log('No video over 3 MB. Nothing to do.'); return; }
  let before = 0; let after = 0;
  for (const x of files) {
    if (!write) { console.log(`would shrink  ${x.f}  ${mb(x.size)}`); continue; }
    const tmp = path.join(os.tmpdir(), `shrink-${process.pid}-${x.f}`);
    try {
      await shrinkVideo(x.p, tmp);
      const n = fs.statSync(tmp).size;
      if (n > 0 && n < x.size) {
        fs.copyFileSync(tmp, x.p);
        before += x.size; after += n;
        console.log(`shrunk  ${x.f}  ${mb(x.size)} -> ${mb(n)}`);
      } else console.log(`kept    ${x.f}  (the new one was not smaller)`);
    } catch (e) {
      console.log(`FAILED  ${x.f}: ${e.message} (kept as it was)`);
    } finally {
      try { fs.unlinkSync(tmp); } catch (e) { /* gone */ }
    }
  }
  if (!write) console.log(`\n${files.length} video(s). Run again with --write to shrink them.`);
  else console.log(`\nDone: ${mb(before)} -> ${mb(after)}.`);
})();
