/**
 * The page the COURIER opens after scanning the QR on the label. One small self-contained page (no app to install, no sign-in), in English
 * AND Arabic together, because the courier may read either. It talks to the same server's /proof/:token API.
 *
 * Since migration 121 anybody carrying the parcel can use it: they check the name and address, then either
 *   Delivered         a photo taken now, who received it and the BUYER'S 4-digit code (required: the buyer gives it face to face), their name and
 *                     phone (optional), and the phone's location when it allows; or
 *   Couldn't deliver  the reason (not home, wrong address, refused, other), a note and an optional photo.
 * Without the buyer's code nothing can be confirmed.
 * // patch-hub-delivery-page: redesigned to fit one phone screen (the same fields and the same steps).
 */
const { TOKEN_PATTERN } = require('./helpers');

function renderProofPage(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null; // never put anything but a well-formed token into the page
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Delivery confirmation · تأكيد التسليم</title>
<style>
  /* patch-hub-delivery-page: the whole page fits one phone screen (no scrolling on a usual phone): a navy bar, compact cards, the extra fields folded,
     and the main button always at the bottom of the screen */
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Tahoma, Roboto, sans-serif; margin: 0; background: #f5f6f8; color: #14171c; font-size: 14px; }
  main { max-width: 480px; margin: 0 auto; min-height: 100dvh; display: flex; flex-direction: column; }
  .bar { background: #0B3146; color: #fff; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .bar b { font-size: 15px; } .bar span { font-size: 13px; color: #c7d4de; direction: rtl; }
  .wrap { flex: 1; display: flex; flex-direction: column; padding: 8px 10px 0; min-height: 0; }
  .card { background: #fff; border: 1px solid #e4e6ea; border-radius: 12px; padding: 10px 12px; margin-top: 8px; }
  form.card, #parcel { flex: 1; display: flex; flex-direction: column; gap: 8px; }
  .lbl { font-weight: 800; font-size: 12.5px; color: #0B3146; } .lbl span, .opt span, .chip span { direction: rtl; font-weight: 600; color: #667085; font-size: 11.5px; }
  .lbl span { margin-left: 8px; display: inline-block; }
  .main span { display: block; font-size: 12px; font-weight: 700; direction: rtl; }
  input[type=text], input[type=tel], textarea { width: 100%; padding: 9px 10px; border: 1px solid #c9cfd6; border-radius: 9px; font-size: 16px; font-family: inherit; }
  textarea { resize: none; }
  .code { font-size: 24px !important; letter-spacing: 14px; text-align: center; font-weight: 800; padding: 6px !important; }
  button { font-family: inherit; }
  .main { width: 100%; padding: 14px; font-size: 16px; font-weight: 800; border: 0; border-radius: 12px; background: #F9B317; color: #0B3146; }
  .main.red { background: #b42318; color: #fff; }
  .foot { position: sticky; bottom: 0; background: #f5f6f8; padding: 8px 0 calc(8px + env(safe-area-inset-bottom)); margin-top: auto; display: flex; gap: 8px; align-items: center; }
  .foot .main { flex: 1; }
  button.link { background: none; border: 0; color: #0B3146; font-weight: 700; padding: 8px 6px; font-size: 13px; text-decoration: underline; white-space: nowrap; }
  button:disabled { opacity: .5; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: auto; padding-bottom: calc(8px + env(safe-area-inset-bottom)); }
  .two button { padding: 16px 8px; font-size: 15px; font-weight: 800; border-radius: 12px; border: 0; }
  .two .yes { background: #1e7a34; color: #fff; } .two .no { background: #fff; color: #b42318; border: 2px solid #b42318; }
  .two span { display: block; font-size: 12.5px; font-weight: 600; direction: rtl; margin-top: 2px; }
  .chips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .chip { border: 2px solid #e4e6ea; border-radius: 10px; padding: 7px 4px; font-size: 12.5px; font-weight: 700; background: #fff; text-align: center; color: #14171c; }
  .chip span { display: block; }
  button.chip.on, button.opt.on { border-color: #0B3146; background: #eaf1fa; }
  #reasons { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .opt { border: 2px solid #e4e6ea; border-radius: 10px; padding: 8px; font-weight: 700; font-size: 12.5px; background: #fff; text-align: start; color: #14171c; }
  .opt span { display: block; }
  .msg { padding: 8px 10px; border-radius: 10px; margin-top: 8px; font-weight: 600; font-size: 13px; } .ok { background: #e6f4ea; color: #1e6b34; } .bad { background: #fde8e8; color: #a12222; } .info { background: #eef1f6; color: #0B3146; }
  .parcel b { font-size: 17px; } .parcel div { margin-top: 4px; } .muted { color: #667085; font-size: 12px; }
  .parcel a { color: #0B3146; font-weight: 700; }
  .shot { display: flex; gap: 8px; align-items: center; }
  .shot label { flex: none; width: 86px; height: 70px; border: 2px dashed #9fb3c1; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; color: #0B3146; background: #f7f9fb; text-align: center; line-height: 1.2; }
  .shot label span { font-weight: 600; color: #667085; font-size: 11px; direction: rtl; }
  .shot input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .thumbs { display: flex; gap: 6px; overflow-x: auto; flex: 1; min-width: 0; } .thumbs img { width: 70px; height: 70px; object-fit: cover; border-radius: 10px; flex: none; }
  details { border-top: 1px dashed #e4e6ea; padding-top: 6px; } summary { font-weight: 700; font-size: 12.5px; color: #0B3146; cursor: pointer; }
  details .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px; } details textarea { margin-top: 6px; }
  .big { text-align: center; padding: 28px 10px; flex: 0 0 auto; } .big .tick { width: 64px; height: 64px; border-radius: 50%; background: #1e7a34; color: #fff; font-size: 34px; line-height: 64px; margin: 0 auto 10px; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<main>
  <div class="bar"><b>Delivery confirmation</b><span>تأكيد التسليم</span></div>
  <div class="wrap">
  <div id="status" class="msg info">Loading… / جارٍ التحميل…</div>

  <div id="parcel" class="card parcel" hidden>
    <div id="parcelInfo"></div>
    <div class="muted">Check the name and address, then: · تحقق من الاسم والعنوان، ثم:</div>
    <div class="two">
      <button id="goDeliver" type="button" class="yes">✓ Delivered<span>تم التسليم</span></button>
      <button id="goFail" type="button" class="no">✕ Couldn't deliver<span>تعذّر التسليم</span></button>
    </div>
  </div>

  <form id="deliver" class="card" hidden>
    <div class="shot">
      <label for="photos">📷 Photo<span>صورة الطرد</span></label>
      <input id="photos" type="file" accept="image/*" capture="environment" multiple>
      <div id="thumbs" class="thumbs"></div>
    </div>
    <div id="count" class="muted"></div>
    <div id="receivedBox">
      <div class="lbl">Received by<span>استلمه</span></div>
      <div class="chips" id="receivedBy" style="margin-top:4px">
        <button type="button" class="chip" data-v="buyer">Buyer<span>المشتري</span></button>
        <button type="button" class="chip" data-v="family">Family<span>العائلة</span></button>
        <button type="button" class="chip" data-v="reception">Reception<span>الاستقبال</span></button>
      </div>
      <div class="lbl" style="margin-top:8px"><label for="code">Buyer's 4-digit code</label><span>رمز المشتري (4 أرقام)</span></div>
      <input id="code" class="code" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" style="margin-top:4px">
      <div class="muted" style="margin-top:3px">Ask the buyer face to face. · اطلبه من المشتري وجهاً لوجه.</div>
    </div>
    <details>
      <summary>Your name, phone, note (optional) · اسمك، هاتفك، ملاحظة</summary>
      <div class="grid"><input id="cname" class="cname" type="text" maxlength="80" autocomplete="name" placeholder="Name · الاسم" aria-label="Your name"><input id="cphone" class="cphone" type="tel" maxlength="30" inputmode="tel" autocomplete="tel" placeholder="Phone · الهاتف" aria-label="Your phone"></div>
      <textarea id="note" rows="2" maxlength="300" placeholder="Note · ملاحظة" aria-label="Note"></textarea>
    </details>
    <div id="loc" class="muted"></div>
    <div class="foot"><button type="button" class="link back">← Back</button><button id="send" type="submit" class="main">Confirm delivery<span>تأكيد التسليم</span></button></div>
  </form>

  <form id="fail" class="card" hidden>
    <div class="lbl">Why couldn't you deliver?<span>لماذا تعذّر التسليم؟</span></div>
    <div id="reasons">
      <button type="button" class="opt" data-v="not_home">Not home / no answer<span>غير موجود / لا يرد</span></button>
      <button type="button" class="opt" data-v="wrong_address">Wrong address<span>العنوان خاطئ</span></button>
      <button type="button" class="opt" data-v="refused">Refused the parcel<span>رفض الاستلام</span></button>
      <button type="button" class="opt" data-v="other">Other (write a note)<span>سبب آخر (اكتب ملاحظة)</span></button>
    </div>
    <textarea id="failNote" rows="2" maxlength="300" placeholder="Note · ملاحظة" aria-label="Note"></textarea>
    <div class="shot"><label for="failPhoto">📷 Photo<span>اختياري</span></label><input id="failPhoto" type="file" accept="image/*" capture="environment"><div id="failThumb" class="thumbs"></div></div>
    <details>
      <summary>Your name and phone (optional) · اسمك وهاتفك</summary>
      <div class="grid"><input id="fname" class="cname" type="text" maxlength="80" autocomplete="name" placeholder="Name · الاسم" aria-label="Your name"><input id="fphone" class="cphone" type="tel" maxlength="30" inputmode="tel" autocomplete="tel" placeholder="Phone · الهاتف" aria-label="Your phone"></div>
    </details>
    <div class="foot"><button type="button" class="link back">← Back</button><button id="sendFail" type="submit" class="main red">Send<span>إرسال</span></button></div>
  </form>

  <div id="done" class="card big" hidden><div class="tick">✓</div><div id="doneText"></div></div>
  </div>
</main>
<script>
const TOKEN = ${JSON.stringify(token)};
// the courier's name / phone are remembered on this phone for the next parcel (only here, in the phone's browser)
const KEY = 'leap_courier';
const remembered = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
const remember = (name, phone) => { try { localStorage.setItem(KEY, JSON.stringify({ name, phone })); } catch (e) {} };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = {
  not_shipped_yet: ['This parcel has not been shipped yet.', 'لم يتم شحن هذا الطرد بعد.', 'bad'],
  expired: ['This link has expired.', 'انتهت صلاحية هذا الرابط.', 'bad'],
  unknown: ['Link not found.', 'الرابط غير موجود.', 'bad'],
  delivered: ['This parcel has already been delivered.', 'تم تسليم هذا الطرد بالفعل.', 'ok'],
  ready: ['Order {order}', 'الطلب {order}', 'info'],
};
let info = null, receivedBy = null, reason = null, where = null;
const sections = ['parcel', 'deliver', 'fail', 'done'];
function only(id) { sections.forEach((s) => { $(s).hidden = s !== id; }); }
function say(en, ar, kind) { const box = $('status'); box.hidden = false; box.className = 'msg ' + kind; box.textContent = en + ' / ' + ar; }
function sayKey(key) { const [en, ar, k] = T[key]; say(en.replace('{order}', info && info.orderId || ''), ar.replace('{order}', info && info.orderId || ''), k); }
function fillCourier() { const r = remembered(); document.querySelectorAll('.cname').forEach((i) => { if (!i.value) i.value = r.name || ''; }); document.querySelectorAll('.cphone').forEach((i) => { if (!i.value) i.value = r.phone || ''; }); }
function addCourier(form, nameId, phoneId) { const n = $(nameId).value.trim(), p = $(phoneId).value.trim(); if (n) form.append('courierName', n); if (p) form.append('courierPhone', p); remember(n, p); }

async function load() {
  try {
    const res = await fetch('/proof/' + encodeURIComponent(TOKEN), { cache: 'no-store' });
    info = await res.json();
  } catch (e) { say('Could not load. Check the connection and try again.', 'تعذّر التحميل. تحقق من الاتصال وحاول مرة أخرى.', 'bad'); return; }
  if (['unknown', 'expired', 'not_shipped_yet'].includes(info.state)) { sayKey(info.state); only(null); return; }
  fillCourier();
  // patch-proof-locked: delivered = locked: only "Delivered", the order number and when; no form, no photos
  if (info.state === 'delivered') {
    $('status').hidden = true;
    const when = info.deliveredAt ? new Date(info.deliveredAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    $('doneText').innerHTML = '<b style="font-size:18px">Delivered · تم التسليم</b><div class="muted" style="margin-top:6px">Order ' + esc(info.orderId) + (when ? ' · ' + esc(when) : '') + '</div>'
      + '<div class="muted" style="margin-top:8px">This parcel has already been delivered. Nothing more is needed.</div>'
      + '<div class="muted" dir="rtl" style="margin-top:4px">تم تسليم هذا الطرد. لا حاجة لأي إجراء.</div>';
    only('done');
    return;
  }
  sayKey('ready');
  const p = info.parcel || {};
  $('parcelInfo').innerHTML = '<b>' + esc(p.recipientName || '—') + '</b>'
    + (p.phone ? '<div><a href="tel:' + esc(String(p.phone).replace(/[^0-9+]/g, '')) + '">📞 ' + esc(p.phone) + '</a></div>' : '')
    + '<div class="muted">' + esc([p.street, p.city].filter(Boolean).join(', ')) + '</div>'
    + '<div class="muted">Order ' + esc(p.orderId) + (p.total > 1 ? ' · parcel ' + p.index + ' of ' + p.total + ' · الطرد ' + p.index + ' من ' + p.total : '') + '</div>';
  only('parcel');
}

function locate() {
  where = null;
  const box = $('loc');
  if (!navigator.geolocation) { box.textContent = 'Location not available on this phone. · الموقع غير متاح على هذا الهاتف.'; return; }
  box.textContent = 'Getting location… · جارٍ تحديد الموقع…';
  navigator.geolocation.getCurrentPosition(
    (pos) => { where = pos.coords; box.textContent = '📍 Location captured · تم تحديد الموقع'; },
    () => { box.textContent = 'Location not shared (the delivery can still be confirmed). · لم تتم مشاركة الموقع (يمكن تأكيد التسليم).'; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
  );
}
// patch-proof-fast: phone photos (often 4-10 MB) are made smaller here before sending (longest side 1600 px, JPEG), the courier sees
// "Sending… 45%", a slow or broken connection gives a clear "not sent" after 2 minutes, and a delivery the server did save is shown as delivered.
async function shrink(file) {
  try {
    if (!file || !/^image[/]/.test(file.type)) return file;
    const url = URL.createObjectURL(file);
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    URL.revokeObjectURL(url);
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return file;
    let k = Math.min(1, 1600 / Math.max(w, h));
    k = Math.max(k, Math.min(1, 600 / Math.min(w, h)));      // never below 600 px on the short side (the server refuses tiny photos)
    if (k === 1 && file.size < 900000) return file;
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } catch (e) { return file; }
}
function post(url, form, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', url); x.timeout = 120000;
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(e.loaded * 100 / e.total)); };
    x.onload = () => { let data = {}; try { data = JSON.parse(x.responseText); } catch (e) {} resolve({ ok: x.status >= 200 && x.status < 300, status: x.status, data }); };
    x.onerror = () => reject(new Error('network'));
    x.ontimeout = () => reject(new Error('timeout'));
    x.send(form);
  });
}
function busy(btn, en, ar) { if (!btn.dataset.html) btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = esc(en) + '<span>' + esc(ar) + '</span>'; }
function idle(btn) { if (btn.dataset.html) btn.innerHTML = btn.dataset.html; btn.disabled = false; }
function progress(btn) { return (p) => (p < 100 ? busy(btn, 'Sending… ' + p + '%', 'جارٍ الإرسال… ' + p + '%') : busy(btn, 'Saving…', 'جارٍ الحفظ…')); }
// after a broken connection: did the server save it anyway? then show "Delivered" instead of an error
async function savedAnyway() {
  try { const r = await fetch('/proof/' + encodeURIComponent(TOKEN), { cache: 'no-store' }); const d = await r.json(); if (d.state === 'delivered') { load(); return true; } } catch (e) {}
  return false;
}
function addLocation(form) { if (where) { form.append('latitude', where.latitude); form.append('longitude', where.longitude); form.append('accuracy', where.accuracy); } }
$('goDeliver').onclick = () => { $('receivedBox').hidden = false; only('deliver'); locate(); };
$('goFail').onclick = () => { only('fail'); locate(); };
document.querySelectorAll('.back').forEach((b) => { b.onclick = () => load(); });
document.querySelectorAll('#receivedBy .chip').forEach((b) => { b.onclick = () => { receivedBy = b.dataset.v; document.querySelectorAll('#receivedBy .chip').forEach((x) => x.classList.toggle('on', x === b)); }; });
document.querySelectorAll('#reasons .opt').forEach((b) => { b.onclick = () => { reason = b.dataset.v; document.querySelectorAll('#reasons .opt').forEach((x) => x.classList.toggle('on', x === b)); }; });
$('photos').addEventListener('change', () => {
  const files = [...$('photos').files];
  $('thumbs').innerHTML = '';
  files.forEach((f) => { const img = document.createElement('img'); img.src = URL.createObjectURL(f); $('thumbs').appendChild(img); });
  $('count').textContent = files.length ? files.length + ' photo(s) · صور' : '';
});

$('failPhoto').addEventListener('change', () => {
  const f = $('failPhoto').files[0]; $('failThumb').innerHTML = '';
  if (f) { const img = document.createElement('img'); img.src = URL.createObjectURL(f); $('failThumb').appendChild(img); }
});
$('deliver').addEventListener('submit', async (e) => {
  e.preventDefault();
  const files = [...$('photos').files];
  const delivering = info.state === 'ready';
  if (files.length === 0) { say('Take at least one photo.', 'التقط صورة واحدة على الأقل.', 'bad'); return; }
  if (delivering && !receivedBy) { say('Choose who received the parcel.', 'اختر من استلم الطرد.', 'bad'); return; }
  if (delivering && !/^\\d{4}$/.test($('code').value.trim())) { say("Enter the buyer's 4-digit code.", 'أدخل رمز المشتري المكوّن من 4 أرقام.', 'bad'); return; }
  const btn = $('send');
  busy(btn, 'Preparing photos…', 'جارٍ تجهيز الصور…');
  const small = [];
  for (const f of files) small.push(await shrink(f));
  const form = new FormData();
  small.forEach((f) => form.append('photos', f));
  if (delivering) { form.append('receivedBy', receivedBy); form.append('code', $('code').value.trim()); }
  form.append('note', $('note').value);
  addCourier(form, 'cname', 'cphone');
  addLocation(form);
  try {
    const res = await post('/proof/' + encodeURIComponent(TOKEN), form, progress(btn));
    const data = res.data;
    if (!res.ok && data.code === 'already_delivered') { load(); return; }
    if (!res.ok) {
      const extra = data.triesLeft !== undefined ? ' (' + data.triesLeft + ' tries left · محاولات متبقية)' : '';
      say((data.error || 'Could not send.') + extra, data.code === 'wrong_code' ? 'الرمز غير صحيح. اطلب من المشتري الرمز الظاهر في طلبه.' : data.code === 'code_locked' ? 'محاولات خاطئة كثيرة. حاول لاحقاً.' : 'تعذّر الإرسال.', 'bad');
      return;
    }
    $('status').hidden = true;
    $('doneText').innerHTML = data.delivered
      ? '<b style="font-size:18px">Delivered · تم التسليم</b><div class="muted" style="margin-top:6px">Order ' + esc(info.orderId) + '. Scanning this label again shows "already delivered". · مسح هذا الملصق مرة أخرى يُظهر أنه سُلّم.</div>'
      : '<b style="font-size:18px">Photos added · تمت إضافة الصور</b>';
    only('done');
  } catch (err) {
    if (await savedAnyway()) return;
    say(err.message === 'timeout' ? 'Not sent: the connection is too slow. Move to better signal and press Confirm again.' : 'Not sent. Check the connection and press Confirm again.', 'لم يتم الإرسال. تحقق من الاتصال واضغط تأكيد مرة أخرى.', 'bad');
  }
  finally { idle(btn); }
});

$('fail').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!reason) { say('Choose a reason.', 'اختر سبباً.', 'bad'); return; }
  if (reason === 'other' && !$('failNote').value.trim()) { say('Write a short note.', 'اكتب ملاحظة قصيرة.', 'bad'); return; }
  const form = new FormData();
  form.append('reason', reason); form.append('note', $('failNote').value);
  const fbtn = $('sendFail');
  busy(fbtn, 'Preparing…', 'جارٍ التجهيز…');
  if ($('failPhoto').files[0]) form.append('photo', await shrink($('failPhoto').files[0]));
  addCourier(form, 'fname', 'fphone');
  addLocation(form);
  try {
    const res = await post('/proof/' + encodeURIComponent(TOKEN) + '/attempt', form, progress(fbtn));
    const data = res.data;
    if (!res.ok) { say(data.error || 'Could not send.', 'تعذّر الإرسال.', 'bad'); return; }
    $('status').hidden = true;
    $('doneText').innerHTML = '<b style="font-size:18px">Sent · تم الإرسال</b><div class="muted" style="margin-top:6px">Leap has been told. Keep the parcel and follow your company\\'s return steps. · تم إبلاغ ليب. احتفظ بالطرد واتبع إجراءات شركتك.</div>';
    document.querySelector('#done .tick').textContent = '!'; document.querySelector('#done .tick').style.background = '#b54708';
    only('done');
  } catch (err) { say(err.message === 'timeout' ? 'Not sent: the connection is too slow. Move to better signal and try again.' : 'Not sent. Check the connection and try again.', 'لم يتم الإرسال. تحقق من الاتصال وحاول مرة أخرى.', 'bad'); }
  finally { idle(fbtn); }
});

load();
</script>
</body>
</html>`;
}

module.exports = { renderProofPage };
