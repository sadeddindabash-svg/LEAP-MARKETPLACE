#!/usr/bin/env node
/**
 * The courier's QR page is locked after delivery (patch-proof-locked). API only, no migration. Run after patch-delivery-qr.
 *  - Scanning the label of a delivered parcel now shows only "Delivered · تم التسليم", the order number and when: no form, no photos.
 *  - The server refuses more photos for a delivered parcel (it used to accept up to 8 from anyone holding the label).
 *   node scripts/patch-proof-locked.js            dry run
 *   node scripts/patch-proof-locked.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/deliveryProof/helpers.js", "what": "no more photos for a delivered parcel", "done": "patch-proof-locked", "pairs": [[" *                     delivered      already delivered (by the hub, the carrier or an earlier upload): uploads only ADD photos", " *                     delivered      already delivered (by the hub, the carrier or an earlier upload): LOCKED, the page only says so\n *                                    (patch-proof-locked: it used to accept more photos from anyone who scanned the label)", false], ["  if (state === 'not_shipped_yet') throw new ProofError('This parcel has not been shipped yet.', 409);\n  if (!files || files.length === 0) throw new ProofError('Please add at least one photo.');", "  if (state === 'not_shipped_yet') throw new ProofError('This parcel has not been shipped yet.', 409);\n  if (state === 'delivered') throw new ProofError('This parcel has already been delivered.', 409, 'already_delivered');      // patch-proof-locked\n  if (!files || files.length === 0) throw new ProofError('Please add at least one photo.');", false], ["  const info = { state, orderId: link.order_id, photoCount: Number(rows[0].n), maxPhotos: MAX_PHOTOS };", "  // patch-proof-locked: a delivered parcel tells only that it was delivered (and when), nothing else\n  if (state === 'delivered') return { state, orderId: link.order_id, deliveredAt: link.delivered_at || null };\n  const info = { state, orderId: link.order_id, photoCount: Number(rows[0].n), maxPhotos: MAX_PHOTOS };", false], ["    `SELECT l.shipment_id, l.expires_at, hs.status, hs.sub_order_id, so.order_id\n     FROM delivery_proof_links l JOIN hub_shipments hs ON hs.id = l.shipment_id JOIN supplier_sub_orders so ON so.id = hs.sub_order_id", "    `SELECT l.shipment_id, l.expires_at, hs.status, hs.sub_order_id, so.order_id, hs.delivered_at\n     FROM delivery_proof_links l JOIN hub_shipments hs ON hs.id = l.shipment_id JOIN supplier_sub_orders so ON so.id = hs.sub_order_id", false]]}, {"file": "services/api/src/modules/deliveryProof/page.js", "what": "the courier page shows only \"Delivered\" for a delivered parcel", "done": "patch-proof-locked", "pairs": [["  delivered: ['This parcel is already delivered. You can add more photos.', 'تم تسليم هذا الطرد بالفعل. يمكنك إضافة المزيد من الصور.', 'ok'],", "  delivered: ['This parcel has already been delivered.', 'تم تسليم هذا الطرد بالفعل.', 'ok'],", false], ["  if (info.state === 'delivered') { sayKey('delivered'); $('receivedBox').hidden = true; only('deliver'); return; }", "  // patch-proof-locked: delivered = locked: only \"Delivered\", the order number and when; no form, no photos\n  if (info.state === 'delivered') {\n    $('status').hidden = true;\n    const when = info.deliveredAt ? new Date(info.deliveredAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';\n    $('doneText').innerHTML = '<b style=\"font-size:18px\">Delivered · تم التسليم</b><div class=\"muted\" style=\"margin-top:6px\">Order ' + esc(info.orderId) + (when ? ' · ' + esc(when) : '') + '</div>'\n      + '<div class=\"muted\" style=\"margin-top:8px\">This parcel has already been delivered. Nothing more is needed.</div>'\n      + '<div class=\"muted\" dir=\"rtl\" style=\"margin-top:4px\">تم تسليم هذا الطرد. لا حاجة لأي إجراء.</div>';\n    only('done');\n    return;\n  }", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-proof-locked`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. No build needed (API only): push and deploy as usual; the deploy restarts the API.");
