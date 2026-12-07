#!/usr/bin/env node
/**
 * Hub portal: parcel cards filled with the colour of where they stand (mockup "Hub parcel colours", strong fill), on computer, tablet and phone:
 *   green = delivered, red = flagged (or its part returned to the supplier / discarded), yellow = every other step.
 * The Shipments list (and Shipping costs, Flagged, Delivered), the Board, the phone's "Needs you" cards and the open parcel's header.
 * The selected card gets a navy ring; a parcel waiting too long keeps its "⚠ days" text. Hub portal only, no API change.
 *   node scripts/patch-hub-parcel-colours.js            dry run
 *   node scripts/patch-hub-parcel-colours.js --write    applies it
 */
const DATA = {"created": [{"file": "apps/hub-portal/src/parcelColor.js", "what": "the parcel colours: green delivered, red flagged, yellow the rest", "text": "// patch-hub-parcel-colours: every parcel card is filled with the colour of where it stands (mockup \"Hub parcel colours\", strong fill):\n//   green   delivered to the buyer: done\n//   red     flagged, or its part returned to the supplier / discarded at the hub (a fault case)\n//   yellow  every other step: awaiting receipt, received, opened, inspected, packed, shipped to the buyer (still moving)\n// The open parcel's header takes the same colour; the selected card gets a navy ring; a parcel waiting too long keeps its \"⚠ days\" text.\nexport const RED_STATUSES = [\"flagged\", \"returned_to_supplier\", \"discarded_at_hub\"];\nexport const parcelTone = (s) => (!s ? \"yellow\" : s.status === \"delivered\" ? \"green\" : RED_STATUSES.includes(s.status) ? \"red\" : \"yellow\");\n// the green is a little deeper than the mockup's so white text on it stays easy to read (contrast 4.5:1)\nexport const PARCEL_FILL = {\n  green: { bg: \"#15805A\", ink: \"#FFFFFF\", soft: \"rgba(255,255,255,0.86)\", chip: \"rgba(255,255,255,0.20)\", line: \"rgba(255,255,255,0.35)\" },\n  red: { bg: \"#C0362C\", ink: \"#FFFFFF\", soft: \"rgba(255,255,255,0.86)\", chip: \"rgba(255,255,255,0.20)\", line: \"rgba(255,255,255,0.35)\" },\n  yellow: { bg: \"#F9B317\", ink: \"#0B3146\", soft: \"rgba(11,49,70,0.80)\", chip: \"rgba(255,255,255,0.45)\", line: \"rgba(11,49,70,0.22)\" },\n};\nexport const parcelFill = (s) => PARCEL_FILL[parcelTone(s)];\n// the selected card: a white gap, then a navy ring, so it stands out among cards of the same colour\nexport const SELECTED_RING = \"0 0 0 2px #FFFFFF, 0 0 0 5px #0B3146\";\n"}], "replaced": [], "anchored": [{"file": "apps/hub-portal/src/App.jsx", "what": "import the parcel colours", "done": "patch-hub-parcel-colours", "pairs": [["import HubScanner, { CameraButton, canUseCamera } from \"./HubScanner\";", "import { parcelFill, parcelTone, SELECTED_RING } from \"./parcelColor\";      // patch-hub-parcel-colours\nimport HubScanner, { CameraButton, canUseCamera } from \"./HubScanner\";", false], ["          const tone = (STATUS_COLOR[shown] || [C.muted])[0];\n          const late = lateNow(s);", "          const fill = parcelFill(s);      // patch-hub-parcel-colours: green delivered, red flagged, yellow the rest\n          const late = lateNow(s);", false], ["                background: selected ? \"#FDF3D8\" : C.card, border: `1px solid ${selected ? \"#E39F0C\" : C.line}`, borderLeft: `4px solid ${selected ? C.signal : tone}`, borderRadius: 12,\n                boxShadow: selected ? \"0 2px 10px rgba(227,159,12,0.2)\" : \"0 1px 2px rgba(11,49,70,0.06)\", padding: \"12px 14px\", cursor: \"pointer\", display: \"flex\", flexDirection: \"column\", gap: 6,", "                background: fill.bg, border: `1px solid ${fill.bg}`, borderRadius: 12,      // patch-hub-parcel-colours\n                boxShadow: selected ? SELECTED_RING : \"0 1px 2px rgba(11,49,70,0.10)\", margin: selected ? \"3px 4px\" : 0, padding: \"12px 14px\", cursor: \"pointer\", display: \"flex\", flexDirection: \"column\", gap: 6,", false], ["                <div style={{ ...body, fontWeight: 800, fontSize: 14.5, color: C.ink, letterSpacing: \"0.01em\", fontFamily: \"'JetBrains Mono', monospace\" }}>\n                  {s.orderId}", "                <div style={{ ...body, fontWeight: 800, fontSize: 14.5, color: fill.ink, letterSpacing: \"0.01em\", fontFamily: \"'JetBrains Mono', monospace\" }}>\n                  {s.orderId}", false], ["              <div style={{ ...body, display: \"flex\", alignItems: \"center\", justifyContent: \"space-between\", gap: 10, fontSize: 12, color: C.muted }}>\n                <span style={{ overflow: \"hidden\", textOverflow: \"ellipsis\", whiteSpace: \"nowrap\" }}>{s.supplierName}</span>\n                <span style={{ flexShrink: 0, fontWeight: late ? 800 : 600, color: late ? C.redInk : C.muted }}>{late ? \"● \" : \"\"}{waitedText(s)}</span>", "              <div style={{ ...body, display: \"flex\", alignItems: \"center\", justifyContent: \"space-between\", gap: 10, fontSize: 12, color: fill.soft }}>\n                <span style={{ overflow: \"hidden\", textOverflow: \"ellipsis\", whiteSpace: \"nowrap\" }}>{s.supplierName}</span>\n                <span style={{ flexShrink: 0, fontWeight: late ? 800 : 600, color: late ? fill.ink : fill.soft }}>{late ? \"⚠ \" : \"\"}{waitedText(s)}</span>", false], ["      <div data-leap-header=\"\" data-hub-head=\"\" style={{ display: \"flex\", alignItems: \"center\", gap: 14, padding: \"20px 24px\", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 60%, ${C.navySoft} 140%)` }}>\n        <button onClick={onBack} aria-label=\"Back\" style={{ width: 38, height: 38, borderRadius: 10, border: \"1px solid rgba(255,255,255,0.18)\", background: \"rgba(255,255,255,0.08)\", cursor: \"pointer\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}><ChevronLeft size={20} color=\"#fff\" /></button>\n        <div style={{ minWidth: 0 }}>\n          <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: \"#fff\", letterSpacing: \"0.01em\", fontFamily: \"'JetBrains Mono', monospace\" }}>{shipment.orderId}</div>\n          <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 2 }}>{shipment.supplierName}</div>", "      {/* patch-hub-parcel-colours: the header takes the parcel's colour (green delivered, red flagged, yellow the rest) */}\n      <div data-leap-header=\"\" data-hub-head=\"\" data-parcel-tone={parcelTone(shipment)} style={{ display: \"flex\", alignItems: \"center\", gap: 14, padding: \"20px 24px\", background: parcelFill(shipment).bg }}>\n        <button onClick={onBack} aria-label=\"Back\" style={{ width: 38, height: 38, borderRadius: 10, border: `1px solid ${parcelFill(shipment).line}`, background: parcelFill(shipment).chip, cursor: \"pointer\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}><ChevronLeft size={20} color={parcelFill(shipment).ink} /></button>\n        <div style={{ minWidth: 0 }}>\n          <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: parcelFill(shipment).ink, letterSpacing: \"0.01em\", fontFamily: \"'JetBrains Mono', monospace\" }}>{shipment.orderId}</div>\n          <div style={{ ...body, fontSize: 12.5, color: parcelFill(shipment).soft, marginTop: 2 }}>{shipment.supplierName}</div>", false]]}, {"file": "apps/hub-portal/src/HubWorkspace.jsx", "what": "import the parcel colours", "done": "patch-hub-parcel-colours", "pairs": [["import { useHub } from \"./hubContext\";\n", "import { useHub } from \"./hubContext\";\nimport { parcelFill } from \"./parcelColor\";      // patch-hub-parcel-colours\n", false], ["                const late = isLate(s);\n                return (\n                  <button key={s.id} type=\"button\" data-testid=\"board-card\" onClick={() => onOpen(s.id)} title={late ? x.late : undefined}\n                    style={{ ...body, textAlign: \"left\", background: C.card, border: `1px solid ${C.line}`, borderLeft: `4px solid ${late ? C.red : col === \"shipped_to_buyer\" ? C.line : C.gold}`, borderRadius: 10, padding: \"10px 11px\", cursor: \"pointer\", boxShadow: \"0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)\" }}>\n                    <div style={{ fontWeight: 800, fontSize: 13, color: C.ink }}>{s.orderId}</div>\n                    <div style={{ fontSize: 11, color: late ? C.red : C.muted, marginTop: 2, fontWeight: late ? 700 : 400 }}>{s.supplierName} · {x.days(waitedDays(s))}</div>", "                const late = isLate(s);\n                const fill = parcelFill(s);      // patch-hub-parcel-colours: the Board's steps are all still moving, so yellow\n                return (\n                  <button key={s.id} type=\"button\" data-testid=\"board-card\" onClick={() => onOpen(s.id)} title={late ? x.late : undefined}\n                    style={{ ...body, textAlign: \"left\", background: fill.bg, border: `1px solid ${fill.bg}`, borderRadius: 10, padding: \"10px 11px\", cursor: \"pointer\", boxShadow: \"0 1px 2px rgba(11,49,70,0.10), 0 4px 12px rgba(11,49,70,0.08)\" }}>\n                    <div style={{ fontWeight: 800, fontSize: 13, color: fill.ink }}>{s.orderId}</div>\n                    <div style={{ fontSize: 11, color: late ? fill.ink : fill.soft, marginTop: 2, fontWeight: late ? 800 : 500 }}>{s.supplierName} · {late ? \"⚠ \" : \"\"}{x.days(waitedDays(s))}</div>", false]]}, {"file": "apps/hub-portal/src/HubMobile.jsx", "what": "import the parcel colours", "done": "patch-hub-parcel-colours", "pairs": [["import { PersonAvatar } from \"./HubProfile\";      // patch-flags-simple\n", "import { PersonAvatar } from \"./HubProfile\";      // patch-flags-simple\nimport { parcelFill } from \"./parcelColor\";      // patch-hub-parcel-colours\n", false], ["            style={{ ...card, ...body, display: \"flex\", alignItems: \"center\", gap: 12, padding: \"12px 14px\", cursor: \"pointer\", textAlign: \"left\", borderLeft: `4px solid ${tone === \"red\" ? C.red : C.amber}` }}>\n            <span style={{ width: 40, height: 40, borderRadius: 10, background: tone === \"red\" ? C.redBg : C.amberBg, color: tone === \"red\" ? C.redInk : C.amberInk, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}><Icon name={icon} size={20} /></span>\n            <span style={{ flex: 1, minWidth: 0 }}>\n              <span style={{ ...mono, display: \"block\", fontSize: 14.5, fontWeight: 700, color: C.ink }}>{s.orderId}</span>\n              <span style={{ display: \"block\", fontSize: 12.5, fontWeight: 700, color: tone === \"red\" ? C.redInk : C.amberInk, marginTop: 2 }}>{sub}</span>\n            </span>\n            <span style={{ color: C.muted }}><Icon name=\"chev\" size={18} /></span>", "            style={{ ...card, ...body, display: \"flex\", alignItems: \"center\", gap: 12, padding: \"12px 14px\", cursor: \"pointer\", textAlign: \"left\", background: parcelFill(s).bg, border: `1px solid ${parcelFill(s).bg}` }}>      {/* patch-hub-parcel-colours */}\n            <span style={{ width: 40, height: 40, borderRadius: 10, background: parcelFill(s).chip, color: parcelFill(s).ink, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }}><Icon name={icon} size={20} /></span>\n            <span style={{ flex: 1, minWidth: 0 }}>\n              <span style={{ ...mono, display: \"block\", fontSize: 14.5, fontWeight: 700, color: parcelFill(s).ink }}>{s.orderId}</span>\n              <span style={{ display: \"block\", fontSize: 12.5, fontWeight: 700, color: parcelFill(s).soft, marginTop: 2 }}>{sub}</span>\n            </span>\n            <span style={{ color: parcelFill(s).soft }}><Icon name=\"chev\" size={18} /></span>", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-hub-parcel-colours`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the hub portal (npm run build in apps/hub-portal), push and deploy.");
