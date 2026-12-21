// patch-product-photos: the queue. Every product photo (product_images row) gets a job; the worker improves one at a time.
//   * new photos (added after this was installed, or a supplier's replacement) any time; the photos that were there before: at night
//     (1:00 to 7:00 Riyadh) when "night only" is on
//   * patch-photo-backgrounds: every result waits in Admin > Products > Photos to check (the product shows the supplier's photo until then); the
//     admin approves it with its own background or one from the library (final_url), keeps the supplier's photo, or rejects it.
//     Too small or no part -> the supplier's "Photos to improve" list (reminders)
//   * the original file is never deleted (its address stays in the job), so an admin can always go back
//   * the same photo used by several products is improved once; a product edit that saves the improved address again is recognised
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fork } = require('child_process');
const os = require('os');
const db = require('../../../db/pool');
const { getRules } = require('./rules');
const { modelsDir, onnxAvailable } = require('./models');
const { isCloudStorageConfigured, uploadToCloud } = require('../storage/client');
const { createNotification } = require('../notifications/helpers');

const UPLOAD_DIR = () => process.env.LEAP_UPLOADS_DIR || path.join(__dirname, '../../../uploads');
const JOB_TIMEOUT_MS = 3 * 60 * 1000;
const IDLE_MS = 10 * 60 * 1000;
const TICK_BUDGET_MS = 50 * 1000;
const MAX_ATTEMPTS = 3;

function riyadhHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', hour12: false }).format(now)) % 24;
}
function riyadhWeekday(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', weekday: 'short' }).format(now);
}
const isNight = (now) => { const h = riyadhHour(now); return h >= 1 && h < 7; };

// ---------- files ----------
async function readPhoto(url) {
  if (typeof url !== 'string') throw new Error('no photo address');
  if (url.startsWith('/uploads/')) {
    const name = path.basename(url.split('?')[0]);
    return fs.promises.readFile(path.join(UPLOAD_DIR(), name));
  }
  if (/^https?:\/\//i.test(url)) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(`photo download failed (${r.status})`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 25 * 1024 * 1024) throw new Error('photo is larger than 25 MB');
      return buf;
    } finally { clearTimeout(t); }
  }
  throw new Error('unknown photo address');
}
async function savePhoto(buffer) {
  const filename = `${crypto.randomBytes(16).toString('hex')}.webp`;      // 32 letters and digits, like every other picture (see uploads/unusedPictures.js)
  if (isCloudStorageConfigured()) {
    try { return await uploadToCloud(buffer, filename, 'image/webp'); } catch (err) { console.error('[product photos] cloud save failed, kept on disk:', err.message); }
  }
  const dir = UPLOAD_DIR(); if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  await fs.promises.writeFile(path.join(dir, filename), buffer);
  return `/uploads/${filename}`;
}

// ---------- the worker process ----------
let child = null; let childReady = null; let idleTimer = null; const pending = new Map(); let seq = 0;
function stopWorker() { if (child) { try { child.kill(); } catch { /* gone */ } } child = null; childReady = null; }
function startWorker() {
  if (child) return childReady;
  child = fork(path.join(__dirname, 'worker.js'), [], { serialization: 'advanced', stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  try { os.setPriority(child.pid, 19); } catch { /* not allowed: still runs on one core */ }
  childReady = new Promise((resolve, reject) => {
    const onMsg = (m) => { if (m && m.type === 'ready') { child.off('message', onMsg); resolve(); } };
    child.on('message', onMsg); child.once('error', reject);
  });
  child.on('message', (m) => { if (m && m.id != null && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer); p.resolve(m); } });
  child.on('exit', () => { for (const [, p] of pending) { clearTimeout(p.timer); p.resolve({ ok: false, error: 'the photo worker stopped (memory?)' }); } pending.clear(); child = null; childReady = null; });
  return childReady;
}
async function runInWorker(data, rules) {
  await startWorker();
  if (idleTimer) clearTimeout(idleTimer);
  const id = ++seq;
  const res = await new Promise((resolve) => {
    const timer = setTimeout(() => { pending.delete(id); stopWorker(); resolve({ ok: false, error: 'took longer than 3 minutes' }); }, JOB_TIMEOUT_MS);
    pending.set(id, { resolve, timer });
    child.send({ type: 'improve', id, data, rules });
  });
  idleTimer = setTimeout(stopWorker, IDLE_MS); if (idleTimer.unref) idleTimer.unref();      // frees its memory when there is nothing to do
  return res;
}

// ---------- finding the photos ----------
async function scan(q = db) {
  const rules = await getRules(q);
  let mark = rules.backlogMark;
  if (mark == null) {
    const { rows: [m] } = await q.query('SELECT COALESCE(MAX(id), 0)::bigint AS m FROM product_images');
    await q.query('UPDATE product_photo_rules SET backlog_mark = $1 WHERE id = 1 AND backlog_mark IS NULL', [m.m]);
    mark = Number(m.m);
  }
  // 1. photos with no job yet
  const { rows: fresh } = await q.query(
    `SELECT pi.id, pi.product_id, pi.url, p.supplier_id FROM product_images pi JOIN products p ON p.id = pi.product_id
     WHERE p.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM product_photo_jobs j WHERE j.image_id = pi.id) ORDER BY pi.id DESC LIMIT 1000`);
  let added = 0;
  for (const r of fresh) {
    const { rows: [same] } = await q.query(
      `SELECT * FROM product_photo_jobs WHERE (improved_url = $1 OR framed_url = $1 OR original_url = $1 OR final_url = $1 OR own_bg_url = $1) AND status NOT IN ('waiting', 'working', 'gone')
       ORDER BY (final_url = $1) DESC NULLS LAST, (decided_by IS NOT NULL) DESC, (improved_url = $1 OR framed_url = $1) DESC, id LIMIT 1`, [r.url]);      // patch-photo-backgrounds: an admin's decision first
    if (same) {
      // the same photo again (another product, or a product edit that saved it again): copy what was found
      let status = same.status;
      if (same.improved_url === r.url && same.status !== 'check') status = 'done';
      if (same.framed_url === r.url && same.framed_url !== same.improved_url) status = 'kept';
      if (same.final_url && same.final_url === r.url && ['done', 'kept'].includes(same.status)) status = same.status;      // patch-photo-backgrounds
      await q.query(
        `INSERT INTO product_photo_jobs (image_id, product_id, supplier_id, original_url, improved_url, framed_url, status, notes, removed_text, enlarged, width, height, seconds,
                                         own_bg_url, cutout_url, final_url, background_id, decided_by, decided_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 0, $13, $14, $15, $16, $17, $18) ON CONFLICT (image_id) DO NOTHING`,
        [r.id, r.product_id, r.supplier_id, same.original_url, same.improved_url, same.framed_url, status, JSON.stringify(same.notes || []), same.removed_text, same.enlarged, same.width, same.height,
          same.own_bg_url, same.cutout_url, ['done', 'kept'].includes(status) ? same.final_url : null, same.background_id, ['done', 'kept'].includes(status) ? same.decided_by : null, ['done', 'kept'].includes(status) ? same.decided_at : null]);
      // patch-photo-backgrounds: the same photo on another product shows what the admin chose for it (nothing before an admin decided)
      if (r.url === same.original_url && ['done', 'kept'].includes(status) && same.final_url && same.final_url !== r.url) await q.query('UPDATE product_images SET url = $2 WHERE id = $1 AND url = $3', [r.id, same.final_url, r.url]);
    } else {
      await q.query(`INSERT INTO product_photo_jobs (image_id, product_id, supplier_id, original_url, urgent) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (image_id) DO NOTHING`,
        [r.id, r.product_id, r.supplier_id, r.url, Number(r.id) > mark]);
    }
    added += 1;
  }
  // 2. a photo changed in place (not to one of ours): start again, soon
  await q.query(
    `UPDATE product_photo_jobs j SET original_url = pi.url, improved_url = NULL, framed_url = NULL, own_bg_url = NULL, cutout_url = NULL, final_url = NULL, background_id = NULL,
            returned = false, status = 'waiting', notes = '[]'::jsonb, removed_text = 0,
            enlarged = NULL, width = NULL, height = NULL, attempts = 0, error = NULL, urgent = true, decided_by = NULL, decided_at = NULL, updated_at = now()
     FROM product_images pi WHERE pi.id = j.image_id AND j.status <> 'working'
       AND pi.url IS DISTINCT FROM j.original_url AND pi.url IS DISTINCT FROM j.improved_url AND pi.url IS DISTINCT FROM j.framed_url
       AND pi.url IS DISTINCT FROM j.final_url AND pi.url IS DISTINCT FROM j.own_bg_url`);      // patch-photo-backgrounds: the admin's choice is ours too
  // 3. photos that were removed: their job goes (the original file is then free for the usual clean-up)
  await q.query('DELETE FROM product_photo_jobs j WHERE NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.id = j.image_id) AND j.status <> \'working\'');
  return { added, mark };
}

// ---------- telling people ----------
async function admins(q = db) { return (await q.query("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL")).rows; }
async function tellAdmins(title, body, q = db) {
  for (const u of await admins(q)) await createNotification({ userId: u.id, type: 'supplier_message', title, body, titleAr: title, bodyAr: body, linkType: null, linkId: null }).catch(() => {});
}
async function tellSupplier(supplierId, count, q = db) {
  const { rows } = await q.query("SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL", [supplierId]);
  const title = `请上传更清晰的商品照片 · ${count} product photo${count === 1 ? '' : 's'} need a better photo`;
  const body = '产品 › 待改进照片：请上传至少 800 × 800 的照片。Leap 会为您处理背景。 · Products › Photos to improve: upload one of at least 800 × 800. Leap does the background for you.';
  for (const u of rows) await createNotification({ userId: u.id, type: 'supplier_message', title, body, titleAr: title, bodyAr: body, linkType: null, linkId: null }).catch(() => {});
  await q.query('INSERT INTO product_photo_reminders (supplier_id, last_sent_at) VALUES ($1, now()) ON CONFLICT (supplier_id) DO UPDATE SET last_sent_at = now()', [supplierId]);
}

// ---------- one job ----------
async function claimNext(rules, now = new Date()) {
  const anyTime = !rules.nightOnly || isNight(now);
  const { rows: [job] } = await db.query(
    `UPDATE product_photo_jobs SET status = 'working', attempts = attempts + 1, updated_at = now()
     WHERE id = (SELECT j.id FROM product_photo_jobs j JOIN products p ON p.id = j.product_id
                 WHERE j.status = 'waiting' AND p.deleted_at IS NULL AND ($1 OR j.urgent)
                 ORDER BY j.urgent DESC, j.image_id DESC LIMIT 1 FOR UPDATE OF j SKIP LOCKED)
     RETURNING *`, [anyTime]);
  return job || null;
}

async function applyResult(job, r, rules) {
  const notes = r.notes || [];
  if (!r.ok) {
    const failed = job.attempts >= MAX_ATTEMPTS;
    await db.query(`UPDATE product_photo_jobs SET status = $2, error = $3, updated_at = now() WHERE id = $1`, [job.id, failed ? 'failed' : 'waiting', r.error || 'unknown error']);
    if (failed) await tellAdmins('A product photo could not be improved', `Product ${job.product_id}: ${r.error || 'unknown error'}. The original photo is still shown.`);
    return failed ? 'failed' : 'retry';
  }
  const improved = r.improved ? await savePhoto(Buffer.from(r.improved)) : null;
  const framed = r.framed ? (r.improved && Buffer.from(r.framed).equals(Buffer.from(r.improved)) ? improved : await savePhoto(Buffer.from(r.framed))) : null;
  // patch-photo-backgrounds: every improved photo waits for an admin (clean or not); its own-background version and the part alone are kept for that
  const ownBg = r.ownBg ? await savePhoto(Buffer.from(r.ownBg)) : null;
  const cutout = r.cutout ? await savePhoto(Buffer.from(r.cutout)) : null;
  const status = r.result === 'clean' || r.result === 'check' ? 'check' : 'tiny';
  if (r.result === 'nopart') notes.splice(0, notes.length, 'no part found');
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    // this job and every waiting job for the same photo
    const { rows: same } = await client.query(
      `UPDATE product_photo_jobs SET status = $2, improved_url = $3, framed_url = $4, notes = $5, removed_text = $6, enlarged = $7, width = $8, height = $9, seconds = $10, error = NULL,
              own_bg_url = $12, cutout_url = $13, updated_at = now()
       WHERE (id = $1 OR (original_url = $11 AND status = 'waiting')) RETURNING image_id`,
      [job.id, status, improved, framed, JSON.stringify(notes), r.removedText || 0, r.enlarged, r.width, r.height, r.seconds || null, job.original_url, ownBg, cutout]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  if (status === 'check' && rules.tell === 'every') await tellAdmins('A product photo needs checking', `Admin › Products › Photos to check: ${notes.join(', ')}`);
  return status;
}

let busy = false;
async function tick({ now = new Date(), budgetMs = TICK_BUDGET_MS, runner = runInWorker } = {}) {
  if (busy) return { skipped: 'busy' };
  if (!modelsDir() || !onnxAvailable()) return { skipped: 'models not installed' };
  busy = true; const started = Date.now(); const done = [];
  try {
    await scan();
    const rules = await getRules();
    while (Date.now() - started < budgetMs) {
      const job = await claimNext(rules, now); if (!job) break;
      let r;
      try { r = await runner(await readPhoto(job.original_url), { background: rules.background, fillPct: rules.fillPct, shadow: rules.shadow, tinyPx: rules.tinyPx, enlargeCheck: rules.enlargeCheck }); } catch (err) { r = { ok: false, error: err.message }; }
      done.push(await applyResult(job, r, rules));
    }
  } catch (err) {
    console.error('[product photos]', err.message);
  } finally { busy = false; }
  return { done };
}

// ---------- reminders and the weekly summary ----------
async function remind(now = new Date()) {
  const rules = await getRules();
  const { rows } = await db.query(
    `SELECT j.supplier_id, COUNT(*)::int AS n, r.last_sent_at FROM product_photo_jobs j JOIN products p ON p.id = j.product_id
     LEFT JOIN product_photo_reminders r ON r.supplier_id = j.supplier_id
     WHERE j.status IN ('tiny', 'asked') AND p.deleted_at IS NULL AND j.supplier_id IS NOT NULL GROUP BY j.supplier_id, r.last_sent_at`);
  let sent = 0;
  for (const s of rows) {
    if (s.last_sent_at && now - new Date(s.last_sent_at) < rules.remindDays * 86400000) continue;
    await tellSupplier(s.supplier_id, s.n); sent += 1;
  }
  if (rules.tell === 'weekly' && riyadhWeekday(now) === 'Mon' && riyadhHour(now) >= 9 && (!rules.lastSummaryAt || now - new Date(rules.lastSummaryAt) > 6 * 86400000)) {
    const { rows: c } = await db.query(
      `SELECT status, COUNT(*)::int AS n FROM product_photo_jobs WHERE updated_at > now() - interval '7 days' AND status IN ('done', 'check', 'tiny', 'asked', 'failed', 'kept') GROUP BY status`);
    const n = Object.fromEntries(c.map((x) => [x.status, x.n]));
    const { rows: [w] } = await db.query("SELECT COUNT(*)::int AS waiting FROM product_photo_jobs WHERE status IN ('waiting', 'working')");
    const { rows: [k] } = await db.query("SELECT COUNT(*)::int AS n FROM product_photo_jobs WHERE status = 'check'");
    await tellAdmins('Product photos this week',
      `${n.done || 0} approved, ${k.n} waiting for you in Products › Photos to check, ${(n.tiny || 0) + (n.asked || 0)} sent to suppliers, ${n.failed || 0} failed, ${w.waiting} still in the queue.`);
    await db.query('UPDATE product_photo_rules SET last_summary_at = now() WHERE id = 1');
  }
  return { sent };
}

function startScheduledProductPhotos() {
  db.query("UPDATE product_photo_jobs SET status = 'waiting' WHERE status = 'working'").catch(() => {});      // after a restart
  const t = setInterval(() => { tick().catch((err) => console.error('[product photos]', err.message)); }, 60 * 1000); if (t.unref) t.unref();
  const r = setInterval(() => { remind().catch((err) => console.error('[product photos reminders]', err.message)); }, 60 * 60 * 1000); if (r.unref) r.unref();
}

module.exports = { scan, tick, applyResult, claimNext, remind, tellSupplier, readPhoto, savePhoto, isNight, riyadhHour, startScheduledProductPhotos, stopWorker };
