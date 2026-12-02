// patch-video-compress: one product video -> a web size: H.264 720p (the longer side at most 1280 px), starts playing at once (faststart),
// sound kept small (mono 64k AAC). ffmpeg comes from the npm package @ffmpeg-installer/ffmpeg (no system install needed).
const { execFile } = require('child_process');

let ffmpegPath = null;
try { ffmpegPath = require('@ffmpeg-installer/ffmpeg').path; } catch (e) { console.warn('[videos] @ffmpeg-installer/ffmpeg is not installed: videos are kept as uploaded (run: npm install @ffmpeg-installer/ffmpeg in services/api)'); }

const SCALE = "scale=w='if(gte(iw,ih),min(1280,iw),-2)':h='if(gte(iw,ih),-2,min(1280,ih))'";

function shrinkVideo(inPath, outPath) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error('ffmpeg is not installed'));
    execFile(ffmpegPath, [
      '-y', '-loglevel', 'error', '-i', inPath,
      '-map', '0:v:0', '-map', '0:a:0?',
      '-vf', SCALE,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-threads', '2',
      '-c:a', 'aac', '-b:a', '64k', '-ac', '1',
      '-movflags', '+faststart',
      outPath,
    ], { timeout: 180000 }, (err, stdout, stderr) => (err ? reject(new Error(String(stderr || err.message).trim().split('\n').pop())) : resolve()));
  });
}

module.exports = { shrinkVideo, hasFfmpeg: () => Boolean(ffmpegPath) };
