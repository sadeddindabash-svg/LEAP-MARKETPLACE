#!/usr/bin/env node
/**
 * Hub portal: once an order is delivered, its whole family of parcels is green (mockup "Hub parcel colours", step 3).
 *   green  delivered, and a flagged parcel whose replacement (a parcel of the same order and supplier) was delivered; a closed flag (refund) too
 *   red    only a flag still open: not decided, or decided but the part not yet returned / discarded at the hub
 *   yellow every step on the way, and a decided flag whose replacement is on its way
 * The API's hub parcel list and open parcel say where each flag stands (new services/api/src/modules/hub/parcelFamily.js); the cards and header
 * show a short line ("Replaced · LP-… delivered ✓", "Refunded ✓"). Needs patch-hub-parcel-colours first. No migration.
 *   node scripts/patch-hub-family-green.js            dry run
 *   node scripts/patch-hub-family-green.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/src/modules/hub/parcelFamily.js", "what": "where a flagged parcel's story stands (delivered family, open flag, replacement on its way, refunded)", "text": "// patch-hub-family-green: where a flagged parcel's story stands, for the hub's colours (green / red / yellow, mockup \"Hub parcel colours\").\n//   familyDelivered     a parcel of the same order (the same supplier) was delivered: the replacement, or the order itself. The flagged one is done too.\n//   flagOpen            the flag still needs someone: not decided yet, or decided but the part is not yet returned / discarded at the hub.\n//   replacementPending  decided: a replacement is on its way (and nothing is left for the hub to do with the old part).\n//   refunded            decided: the buyer is refunded.\n// Only parcels that are flagged, returned to the supplier or discarded get these; every other parcel keeps its own step.\nconst RED = ['flagged', 'returned_to_supplier', 'discarded_at_hub'];\nconst WAITING = ['awaiting_supplier', 'awaiting_admin'];\n\nconst FAMILY_SQL = `\n  SELECT hs.id, hs.status, hs.resolved_at, hs.resolution,\n         fcx.status AS fc_status, fcx.outcome AS fc_outcome, fcx.hub_return AS fc_hub_return,\n         fcx.replacement_delivered_at AS fc_repl_delivered_at, fcx.replacement_order_id AS fc_repl_order_id,\n         sib.order_id AS sib_order_id\n  FROM hub_shipments hs\n  JOIN supplier_sub_orders so ON so.id = hs.sub_order_id\n  JOIN orders o ON o.id = so.order_id\n  LEFT JOIN LATERAL (SELECT fc.* FROM fault_cases fc WHERE fc.shipment_id = hs.id ORDER BY fc.created_at DESC, fc.id DESC LIMIT 1) fcx ON true\n  LEFT JOIN LATERAL (\n    SELECT so2.order_id FROM hub_shipments h2\n    JOIN supplier_sub_orders so2 ON so2.id = h2.sub_order_id\n    JOIN orders o2 ON o2.id = so2.order_id\n    WHERE h2.id <> hs.id AND h2.status = 'delivered' AND so2.supplier_id = so.supplier_id\n      AND COALESCE(o2.replacement_of, o2.id) = COALESCE(o.replacement_of, o.id)\n    ORDER BY h2.updated_at DESC LIMIT 1\n  ) sib ON hs.status = ANY($2::text[])\n  WHERE hs.id = ANY($1::int[])`;\n\nfunction toFamily(r) {\n  if (!RED.includes(r.status)) return { familyDelivered: false, familyDeliveredOrderId: null, flagOpen: false, replacementPending: false, refunded: false };\n  const familyDelivered = Boolean(r.fc_repl_delivered_at || r.sib_order_id);\n  const decided = r.fc_status ? !WAITING.includes(r.fc_status) : Boolean(r.resolved_at);\n  const partWaiting = Boolean(r.fc_status) && decided && r.fc_status !== 'completed' && !r.fc_hub_return;\n  return {\n    familyDelivered,\n    familyDeliveredOrderId: familyDelivered ? (r.fc_repl_delivered_at && r.fc_repl_order_id) || r.sib_order_id || null : null,\n    flagOpen: !familyDelivered && (!decided || partWaiting),\n    replacementPending: !familyDelivered && decided && (r.fc_outcome === 'replacement' || r.resolution === 'replacement_requested'),\n    refunded: r.fc_outcome === 'refund' || r.resolution === 'fault_refund',\n  };\n}\n\n// one query for many parcels: a Map of parcel id -> the fields above\nasync function parcelFamily(client, ids) {\n  const out = new Map();\n  const list = (ids || []).map(Number).filter(Number.isInteger);\n  if (!list.length) return out;\n  const { rows } = await client.query(FAMILY_SQL, [list, RED]);\n  rows.forEach((r) => out.set(Number(r.id), toFamily(r)));\n  return out;\n}\n\nmodule.exports = { parcelFamily, toFamily, RED };\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/hub/routes.js", "what": "require parcelFamily", "done": "patch-hub-family-green", "pairs": [["const draftPhotos = require('../draftPhotos/service');", "const { parcelFamily } = require('./parcelFamily');      // patch-hub-family-green\nconst draftPhotos = require('../draftPhotos/service');", false], ["      [req.user.hubId]\n    );\n    res.json(rows.map((r) => ({\n      id: r.id, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at,", "      [req.user.hubId]\n    );\n    const family = await parcelFamily(db, rows.map((r) => r.id));      // patch-hub-family-green\n    res.json(rows.map((r) => ({\n      ...(family.get(Number(r.id)) || {}),      // patch-hub-family-green: familyDelivered, flagOpen, replacementPending, refunded (the colours)\n      id: r.id, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at,", false], ["    res.json({\n      id: rows[0].id, status: rows[0].status, createdAt: rows[0].created_at, updatedAt: rows[0].updated_at,\n      orderId: rows[0].order_id, supplierName: rows[0].supplier_name,", "    res.json({\n      ...((await parcelFamily(db, [rows[0].id])).get(Number(rows[0].id)) || {}),      // patch-hub-family-green\n      id: rows[0].id, status: rows[0].status, createdAt: rows[0].created_at, updatedAt: rows[0].updated_at,\n      orderId: rows[0].order_id, supplierName: rows[0].supplier_name,", false]]}, {"file": "apps/hub-portal/src/parcelColor.js", "what": "green for a whole delivered order, red only for an open flag", "done": "patch-hub-family-green", "pairs": [["export const parcelTone = (s) => (!s ? \"yellow\" : s.status === \"delivered\" ? \"green\" : RED_STATUSES.includes(s.status) ? \"red\" : \"yellow\");", "// patch-hub-family-green: once a parcel of the order is delivered (the replacement), the old flagged one is green too; red only while the flag is still\n// open (not decided, or the part not yet returned / discarded); decided with a replacement on its way: yellow; decided and closed (refund): green.\n// (flagOpen missing: an older API, so red as before.)\nexport const parcelTone = (s) => {\n  if (!s) return \"yellow\";\n  if (s.status === \"delivered\" || s.familyDelivered) return \"green\";\n  if (!RED_STATUSES.includes(s.status)) return \"yellow\";\n  if (s.flagOpen !== false) return \"red\";\n  return s.replacementPending ? \"yellow\" : \"green\";\n};\n// the short line under a flagged parcel that is no longer red\nexport const parcelNote = (s, lang) => {\n  if (!s || !RED_STATUSES.includes(s.status)) return null;\n  const zh = lang !== \"en\";\n  if (s.familyDelivered) return zh ? `已换新 · ${s.familyDeliveredOrderId || \"\"} 已送达 ✓` : `Replaced · ${s.familyDeliveredOrderId || \"replacement\"} delivered ✓`;\n  if (s.flagOpen !== false) return null;\n  if (s.replacementPending) return zh ? \"已决定 · 换新件运送中\" : \"Decided · replacement on its way\";\n  if (s.refunded) return zh ? \"买家已退款 ✓\" : \"Refunded ✓\";\n  return zh ? \"已结案 ✓\" : \"Closed ✓\";\n};\n// the step pill: a flagged parcel that is green reads \"Closed\", not \"Flagged\"\nexport const pillStatus = (s, shown) => (RED_STATUSES.includes(s.status) && parcelTone(s) === \"green\" ? \"closed\" : shown);", false]]}, {"file": "apps/hub-portal/src/App.jsx", "what": "import the notes", "done": "patch-hub-family-green", "pairs": [["import { parcelFill, parcelTone, SELECTED_RING } from \"./parcelColor\";", "import { parcelFill, parcelTone, parcelNote, pillStatus, SELECTED_RING } from \"./parcelColor\";      // patch-hub-family-green: parcelNote, pillStatus", false], ["function ShipmentDetailScreen({ shipmentId, onBack }) {\n  const { onSessionExpired } = useHub();\n  const { t } = useLang();", "function ShipmentDetailScreen({ shipmentId, onBack }) {\n  const { onSessionExpired } = useHub();\n  const { t, lang } = useLang();      // patch-hub-family-green: lang for the parcel note", false], ["          const shown = displayStatusOf(s);", "          const shown = pillStatus(s, displayStatusOf(s));      // patch-hub-family-green\n          const note = parcelNote(s, lang);", false], ["{late ? \"⚠ \" : \"\"}{waitedText(s)}</span>\n              </div>", "{late ? \"⚠ \" : \"\"}{waitedText(s)}</span>\n              </div>\n              {note && <div data-testid=\"parcel-note\" style={{ ...body, alignSelf: \"flex-start\", fontSize: 11.5, fontWeight: 800, color: fill.ink, background: fill.chip, borderRadius: 8, padding: \"3px 8px\" }}>↳ {note}</div>}", false], ["        <div style={{ marginLeft: \"auto\", flexShrink: 0 }}><Badge status={displayStatusOf(shipment)} /></div>", "        {parcelNote(shipment, lang) && <div data-testid=\"parcel-head-note\" style={{ ...body, fontSize: 12, fontWeight: 800, color: parcelFill(shipment).ink, background: parcelFill(shipment).chip, borderRadius: 8, padding: \"4px 10px\" }}>{parcelNote(shipment, lang)}</div>}\n        <div style={{ marginLeft: \"auto\", flexShrink: 0 }}><Badge status={pillStatus(shipment, displayStatusOf(shipment))} /></div>", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-hub-family-green`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the hub portal (npm run build in apps/hub-portal), push and deploy (the API restarts).");
