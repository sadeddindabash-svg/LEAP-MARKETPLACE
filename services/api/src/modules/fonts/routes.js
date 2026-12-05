const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * patch-fonts-self-hosted: the portals and the website take their fonts from here, not from Google. Google (fonts.googleapis.com / fonts.gstatic.com)
 * is blocked in China, where the suppliers and the hub staff work: a page waiting for a Google font there sat blank or without text for many seconds.
 * The server (where Google works) fetches each stylesheet and font file from Google the first time it is asked for, keeps a copy on its own disk,
 * and serves the copy from then on. The font addresses inside a stylesheet are rewritten to point here. Same fonts, same look.
 *   GET /fonts/css2?family=...&display=swap      the same question Google's css2 takes
 *   GET /fonts/file/<path>.woff2                 the font files those stylesheets name
 * Copies live in FONT_CACHE_DIR (default services/api/font-cache), kept for good: a font file's address never changes. Delete the folder to refresh.
 */
const router = express.Router();
const CACHE_DIR = process.env.FONT_CACHE_DIR || path.join(__dirname, '../../../font-cache');
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';      // Google answers woff2 with small per-script pieces
const YEAR = 'public, max-age=31536000, immutable';
const pending = new Map();

function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }

async function fetchWithTimeout(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { headers: { 'User-Agent': CHROME, Accept: 'text/css,*/*;q=0.1' }, signal: ctl.signal }); }
  finally { clearTimeout(t); }
}

/** Fetches once (several visitors at the same moment share one download), writes the copy, returns the bytes. */
function once(key, work) {
  if (!pending.has(key)) pending.set(key, work().finally(() => pending.delete(key)));
  return pending.get(key);
}

function cors(res) {
  res.set('Access-Control-Allow-Origin', '*');      // fonts are read by the portals' and the website's own addresses
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
}

router.get('/css2', async (req, res) => {
  try {
    const raw = String(req.originalUrl.split('?')[1] || '');
    if (!raw || raw.length > 800 || !/^[A-Za-z0-9+:;@,&=%._~-]+$/.test(raw) || !/(^|&)family=/.test(raw)) return res.status(400).type('text/plain').send('bad font request');
    const file = path.join(CACHE_DIR, 'css', `${crypto.createHash('sha1').update(raw).digest('hex')}.css`);
    let css;
    if (fs.existsSync(file)) css = fs.readFileSync(file, 'utf8');
    else {
      css = await once(file, async () => {
        const r = await fetchWithTimeout(`https://fonts.googleapis.com/css2?${raw}`, 15000);
        if (!r.ok) throw Object.assign(new Error(`Google answered ${r.status}`), { status: r.status === 400 ? 400 : 502 });
        const text = (await r.text()).replace(/https:\/\/fonts\.gstatic\.com\/s\//g, '/fonts/file/');
        ensureDir(path.dirname(file));
        fs.writeFileSync(`${file}.tmp`, text);
        fs.renameSync(`${file}.tmp`, file);
        return text;
      });
    }
    cors(res);
    res.set('Cache-Control', 'public, max-age=86400');      // a day: the stylesheet is small, the files it names are kept for a year
    res.type('text/css').send(css);
  } catch (err) {
    console.error('[fonts] stylesheet failed:', err.message);
    res.status(err.status || 502).type('text/css').send('/* font stylesheet unavailable */');
  }
});

router.get(/^\/file\/(.+)$/, async (req, res) => {
  try {
    const rel = req.params[0];
    if (!/^[A-Za-z0-9_\-/.]+\.(woff2|woff|ttf|otf)$/.test(rel) || rel.includes('..')) return res.status(404).end();
    const file = path.join(CACHE_DIR, 'files', rel);
    if (!fs.existsSync(file)) {
      await once(file, async () => {
        const r = await fetchWithTimeout(`https://fonts.gstatic.com/s/${rel}`, 20000);
        if (!r.ok) throw Object.assign(new Error(`Google answered ${r.status}`), { status: r.status === 404 ? 404 : 502 });
        const buf = Buffer.from(await r.arrayBuffer());
        ensureDir(path.dirname(file));
        fs.writeFileSync(`${file}.tmp`, buf);
        fs.renameSync(`${file}.tmp`, file);
      });
    }
    cors(res);
    res.set('Cache-Control', YEAR);
    const ext = path.extname(file).slice(1);
    res.type(ext === 'woff2' ? 'font/woff2' : ext === 'woff' ? 'font/woff' : ext === 'otf' ? 'font/otf' : 'font/ttf');
    res.sendFile(file);
  } catch (err) {
    console.error('[fonts] font file failed:', err.message);
    res.status(err.status || 502).end();
  }
});

module.exports = router;
