#!/usr/bin/env node
/**
 * Product videos made web-sized (patch-video-compress). API only.
 *  - A new product video is turned into 720p H.264 that starts playing at once (sound kept, small): a 37 MB phone clip becomes about 2 MB.
 *    If that fails or would make it bigger, the video is kept as uploaded (as before).
 *  - scripts/compress-videos.js (in services/api): shrinks the videos already uploaded, in place (same names, links keep working).
 *  - Needs the npm package @ffmpeg-installer/ffmpeg in services/api (see the steps). Without it, nothing changes.
 *   node scripts/patch-video-compress.js            dry run
 *   node scripts/patch-video-compress.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/src/modules/uploads/shrinkVideo.js", "what": "makes a video web-sized (ffmpeg)", "text": "// patch-video-compress: one product video -> a web size: H.264 720p (the longer side at most 1280 px), starts playing at once (faststart),\n// sound kept small (mono 64k AAC). ffmpeg comes from the npm package @ffmpeg-installer/ffmpeg (no system install needed).\nconst { execFile } = require('child_process');\n\nlet ffmpegPath = null;\ntry { ffmpegPath = require('@ffmpeg-installer/ffmpeg').path; } catch (e) { console.warn('[videos] @ffmpeg-installer/ffmpeg is not installed: videos are kept as uploaded (run: npm install @ffmpeg-installer/ffmpeg in services/api)'); }\n\nconst SCALE = \"scale=w='if(gte(iw,ih),min(1280,iw),-2)':h='if(gte(iw,ih),-2,min(1280,ih))'\";\n\nfunction shrinkVideo(inPath, outPath) {\n  return new Promise((resolve, reject) => {\n    if (!ffmpegPath) return reject(new Error('ffmpeg is not installed'));\n    execFile(ffmpegPath, [\n      '-y', '-loglevel', 'error', '-i', inPath,\n      '-map', '0:v:0', '-map', '0:a:0?',\n      '-vf', SCALE,\n      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-threads', '2',\n      '-c:a', 'aac', '-b:a', '64k', '-ac', '1',\n      '-movflags', '+faststart',\n      outPath,\n    ], { timeout: 180000 }, (err, stdout, stderr) => (err ? reject(new Error(String(stderr || err.message).trim().split('\\n').pop())) : resolve()));\n  });\n}\n\nmodule.exports = { shrinkVideo, hasFfmpeg: () => Boolean(ffmpegPath) };\n"}, {"file": "services/api/scripts/compress-videos.js", "what": "one-time: shrink the videos already uploaded", "text": "#!/usr/bin/env node\n// patch-video-compress: makes the product videos ALREADY uploaded smaller, in place (same file name, so every link keeps working).\n//   cd /srv/leap/app/services/api\n//   node scripts/compress-videos.js            lists what it would do\n//   node scripts/compress-videos.js --write    does it\n// Only .mp4 files over 3 MB; a file is replaced only when the new one is smaller. Nothing else is touched.\nconst fs = require('fs');\nconst path = require('path');\nconst os = require('os');\nconst { shrinkVideo, hasFfmpeg } = require('../src/modules/uploads/shrinkVideo');\n\nconst DIR = path.join(__dirname, '..', 'uploads');\nconst write = process.argv.includes('--write');\nconst MIN = 3 * 1024 * 1024;\nconst mb = (n) => `${(n / 1048576).toFixed(1)} MB`;\n\n(async () => {\n  if (!hasFfmpeg()) { console.log('ffmpeg is not installed here (npm install @ffmpeg-installer/ffmpeg in services/api). Nothing done.'); process.exit(1); }\n  const files = fs.readdirSync(DIR).filter((f) => /\\.mp4$/i.test(f)).map((f) => ({ f, p: path.join(DIR, f), size: fs.statSync(path.join(DIR, f)).size })).filter((x) => x.size > MIN).sort((a, b) => b.size - a.size);\n  if (!files.length) { console.log('No video over 3 MB. Nothing to do.'); return; }\n  let before = 0; let after = 0;\n  for (const x of files) {\n    if (!write) { console.log(`would shrink  ${x.f}  ${mb(x.size)}`); continue; }\n    const tmp = path.join(os.tmpdir(), `shrink-${process.pid}-${x.f}`);\n    try {\n      await shrinkVideo(x.p, tmp);\n      const n = fs.statSync(tmp).size;\n      if (n > 0 && n < x.size) {\n        fs.copyFileSync(tmp, x.p);\n        before += x.size; after += n;\n        console.log(`shrunk  ${x.f}  ${mb(x.size)} -> ${mb(n)}`);\n      } else console.log(`kept    ${x.f}  (the new one was not smaller)`);\n    } catch (e) {\n      console.log(`FAILED  ${x.f}: ${e.message} (kept as it was)`);\n    } finally {\n      try { fs.unlinkSync(tmp); } catch (e) { /* gone */ }\n    }\n  }\n  if (!write) console.log(`\\n${files.length} video(s). Run again with --write to shrink them.`);\n  else console.log(`\\nDone: ${mb(before)} -> ${mb(after)}.`);\n})();\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/uploads/routes.js", "what": "a new product video is made web-sized", "done": "patch-video-compress", "pairs": [["const { getVideoDurationInSeconds } = require('get-video-duration');\n", "const { getVideoDurationInSeconds } = require('get-video-duration');\nconst { shrinkVideo, hasFfmpeg } = require('./shrinkVideo');      // patch-video-compress\n", false], ["    const filename = `${crypto.randomBytes(16).toString('hex')}${ext}`;\n\n    if (isCloudStorageConfigured()) {\n      try {\n        const url = await uploadToCloud(req.file.buffer, filename, req.file.mimetype);", "    // patch-video-compress: the video is made web-sized (720p, starts playing at once): a 37 MB phone clip becomes about 2 MB.\n    // If that fails (or makes it bigger), it is kept as uploaded, as before.\n    let outBuffer = req.file.buffer; let outExt = ext; let outMime = req.file.mimetype;\n    if (hasFfmpeg()) {\n      const id = crypto.randomBytes(12).toString('hex');\n      const inP = path.join(os.tmpdir(), `${id}-in${ext}`); const outP = path.join(os.tmpdir(), `${id}-out.mp4`);\n      try {\n        fs.writeFileSync(inP, req.file.buffer);\n        await shrinkVideo(inP, outP);\n        const small = fs.readFileSync(outP);\n        if (small.length > 0 && small.length < req.file.buffer.length) { outBuffer = small; outExt = '.mp4'; outMime = 'video/mp4'; }\n      } catch (e) {\n        console.warn('[uploads] video kept as uploaded (could not make it smaller):', e.message);\n      } finally {\n        for (const p of [inP, outP]) { try { fs.unlinkSync(p); } catch (x) { /* gone */ } }\n      }\n    }\n    const filename = `${crypto.randomBytes(16).toString('hex')}${outExt}`;\n\n    if (isCloudStorageConfigured()) {\n      try {\n        const url = await uploadToCloud(outBuffer, filename, outMime);", false], ["    fs.writeFileSync(path.join(UPLOAD_DIR, filename), req.file.buffer);\n    res.status(201).json({ url: `/uploads/${filename}`, durationSeconds, storage: 'local' });", "    fs.writeFileSync(path.join(UPLOAD_DIR, filename), outBuffer);      // patch-video-compress: the web-sized video\n    res.status(201).json({ url: `/uploads/${filename}`, durationSeconds, storage: 'local' });", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-video-compress`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd services\\api, npm install @ffmpeg-installer/ffmpeg@1.1.0, cd ..\\.., push and deploy as usual.");
