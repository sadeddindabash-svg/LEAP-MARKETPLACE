#!/usr/bin/env node
/* patch-proof-fast: the courier's delivery page (the QR on the label) confirms much faster and never looks stuck.
 *   - Photos are made smaller on the courier's phone before sending (longest side 1600 px, JPEG): a 5 MB phone photo becomes about 300 KB.
 *   - The button shows "Preparing photos…", then "Sending… 45%", then "Saving…" (English + Arabic).
 *   - A slow or broken connection gives a clear "Not sent, press Confirm again" after at most 2 minutes, instead of a page that waits forever.
 *   - If the connection broke but the server did save the delivery, the page shows "Delivered" instead of an error.
 *   Same for "Couldn't deliver" with its photo. Only services/api/src/modules/deliveryProof/page.js changes. No migration, no portal build.
 *   node scripts/patch-proof-fast.js            dry run
 *   node scripts/patch-proof-fast.js --write    applies it
 */
const DONE = 'Then push and deploy (no portal build needed).';
const M = "patch-proof-fast";
const FILES = [
{
"path": "services/api/src/modules/deliveryProof/page.js",
"edits": [
{
"old": "}\nfunction addLocation(form) { if (where) { form.append('latitude', where.latitude); form.append('longitude', where.longitude); form.append('accuracy', where.accuracy); } }",
"new": "}\n// patch-proof-fast: phone photos (often 4-10 MB) are made smaller here before sending (longest side 1600 px, JPEG), the courier sees\n// \"Sending… 45%\", a slow or broken connection gives a clear \"not sent\" after 2 minutes, and a delivery the server did save is shown as delivered.\nasync function shrink(file) {\n  try {\n    if (!file || !/^image[/]/.test(file.type)) return file;\n    const url = URL.createObjectURL(file);\n    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });\n    URL.revokeObjectURL(url);\n    const w = img.naturalWidth, h = img.naturalHeight;\n    if (!w || !h) return file;\n    let k = Math.min(1, 1600 / Math.max(w, h));\n    k = Math.max(k, Math.min(1, 600 / Math.min(w, h)));      // never below 600 px on the short side (the server refuses tiny photos)\n    if (k === 1 && file.size < 900000) return file;\n    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);\n    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);\n    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));\n    if (!blob || blob.size >= file.size) return file;\n    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });\n  } catch (e) { return file; }\n}\nfunction post(url, form, onProgress) {\n  return new Promise((resolve, reject) => {\n    const x = new XMLHttpRequest();\n    x.open('POST', url); x.timeout = 120000;\n    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(e.loaded * 100 / e.total)); };\n    x.onload = () => { let data = {}; try { data = JSON.parse(x.responseText); } catch (e) {} resolve({ ok: x.status >= 200 && x.status < 300, status: x.status, data }); };\n    x.onerror = () => reject(new Error('network'));\n    x.ontimeout = () => reject(new Error('timeout'));\n    x.send(form);\n  });\n}\nfunction busy(btn, en, ar) { if (!btn.dataset.html) btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = esc(en) + '<span>' + esc(ar) + '</span>'; }\nfunction idle(btn) { if (btn.dataset.html) btn.innerHTML = btn.dataset.html; btn.disabled = false; }\nfunction progress(btn) { return (p) => (p < 100 ? busy(btn, 'Sending… ' + p + '%', 'جارٍ الإرسال… ' + p + '%') : busy(btn, 'Saving…', 'جارٍ الحفظ…')); }\n// after a broken connection: did the server save it anyway? then show \"Delivered\" instead of an error\nasync function savedAnyway() {\n  try { const r = await fetch('/proof/' + encodeURIComponent(TOKEN), { cache: 'no-store' }); const d = await r.json(); if (d.state === 'delivered') { load(); return true; } } catch (e) {}\n  return false;\n}\nfunction addLocation(form) { if (where) { form.append('latitude', where.latitude); form.append('longitude', where.longitude); form.append('accuracy', where.accuracy); } }"
},
{
"old": "  if (delivering && !/^\\\\d{4}$/.test($('code').value.trim())) { say(\"Enter the buyer's 4-digit code.\", 'أدخل رمز المشتري المكوّن من 4 أرقام.', 'bad'); return; }\n  const form = new FormData();\n  files.forEach((f) => form.append('photos', f));\n  if (delivering) { form.append('receivedBy', receivedBy); form.append('code', $('code').value.trim()); }\n  form.append('note', $('note').value);\n  addCourier(form, 'cname', 'cphone');\n  addLocation(form);\n  $('send').disabled = true;\n  try {\n    const res = await fetch('/proof/' + encodeURIComponent(TOKEN), { method: 'POST', body: form });\n    const data = await res.json();\n    if (!res.ok) {",
"new": "  if (delivering && !/^\\\\d{4}$/.test($('code').value.trim())) { say(\"Enter the buyer's 4-digit code.\", 'أدخل رمز المشتري المكوّن من 4 أرقام.', 'bad'); return; }\n  const btn = $('send');\n  busy(btn, 'Preparing photos…', 'جارٍ تجهيز الصور…');\n  const small = [];\n  for (const f of files) small.push(await shrink(f));\n  const form = new FormData();\n  small.forEach((f) => form.append('photos', f));\n  if (delivering) { form.append('receivedBy', receivedBy); form.append('code', $('code').value.trim()); }\n  form.append('note', $('note').value);\n  addCourier(form, 'cname', 'cphone');\n  addLocation(form);\n  try {\n    const res = await post('/proof/' + encodeURIComponent(TOKEN), form, progress(btn));\n    const data = res.data;\n    if (!res.ok && data.code === 'already_delivered') { load(); return; }\n    if (!res.ok) {"
},
{
"old": "    only('done');\n  } catch (err) { say('Could not send. Check the connection and try again.', 'تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.', 'bad'); }\n  finally { $('send').disabled = false; }\n});",
"new": "    only('done');\n  } catch (err) {\n    if (await savedAnyway()) return;\n    say(err.message === 'timeout' ? 'Not sent: the connection is too slow. Move to better signal and press Confirm again.' : 'Not sent. Check the connection and press Confirm again.', 'لم يتم الإرسال. تحقق من الاتصال واضغط تأكيد مرة أخرى.', 'bad');\n  }\n  finally { idle(btn); }\n});"
},
{
"old": "  form.append('reason', reason); form.append('note', $('failNote').value);\n  if ($('failPhoto').files[0]) form.append('photo', $('failPhoto').files[0]);\n  addCourier(form, 'fname', 'fphone');\n  addLocation(form);\n  $('sendFail').disabled = true;\n  try {\n    const res = await fetch('/proof/' + encodeURIComponent(TOKEN) + '/attempt', { method: 'POST', body: form });\n    const data = await res.json();\n    if (!res.ok) { say(data.error || 'Could not send.', 'تعذّر الإرسال.', 'bad'); return; }\n    $('status').hidden = true;\n    $('doneText').innerHTML = '<b style=\"font-size:18px\">Sent · تم الإرسال</b><div class=\"muted\" style=\"margin-top:6px\">Leap has been told. Keep the parcel and follow your company\\\\'s return steps. · تم إبلاغ ليب. احتفظ بالطرد واتبع إجراءات شركتك.</div>';\n    document.querySelector('#done .tick').textContent = '!'; document.querySelector('#done .tick').style.background = '#b54708';\n    only('done');\n  } catch (err) { say('Could not send. Check the connection and try again.', 'تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.', 'bad'); }\n  finally { $('sendFail').disabled = false; }\n});",
"new": "  form.append('reason', reason); form.append('note', $('failNote').value);\n  const fbtn = $('sendFail');\n  busy(fbtn, 'Preparing…', 'جارٍ التجهيز…');\n  if ($('failPhoto').files[0]) form.append('photo', await shrink($('failPhoto').files[0]));\n  addCourier(form, 'fname', 'fphone');\n  addLocation(form);\n  try {\n    const res = await post('/proof/' + encodeURIComponent(TOKEN) + '/attempt', form, progress(fbtn));\n    const data = res.data;\n    if (!res.ok) { say(data.error || 'Could not send.', 'تعذّر الإرسال.', 'bad'); return; }\n    $('status').hidden = true;\n    $('doneText').innerHTML = '<b style=\"font-size:18px\">Sent · تم الإرسال</b><div class=\"muted\" style=\"margin-top:6px\">Leap has been told. Keep the parcel and follow your company\\\\'s return steps. · تم إبلاغ ليب. احتفظ بالطرد واتبع إجراءات شركتك.</div>';\n    document.querySelector('#done .tick').textContent = '!'; document.querySelector('#done .tick').style.background = '#b54708';\n    only('done');\n  } catch (err) { say(err.message === 'timeout' ? 'Not sent: the connection is too slow. Move to better signal and try again.' : 'Not sent. Check the connection and try again.', 'لم يتم الإرسال. تحقق من الاتصال وحاول مرة أخرى.', 'bad'); }\n  finally { idle(fbtn); }\n});"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
