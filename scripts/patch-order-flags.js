#!/usr/bin/env node
/**
 * Admin > Orders: the flag of the country each order is delivered to (before the buyer's name) and a new "Supplier" column with the flag of each
 * supplier's country. Also in the side panel and the overview's "Recent orders". The flags are SVG pictures in apps/admin-dashboard/public/flags
 * (every country, from the open-source flag-icons set; see the reply for how to add them). A missing picture shows the 2-letter code.
 *   node scripts/patch-order-flags.js            dry run
 *   node scripts/patch-order-flags.js --write    applies it
 */
const DATA = {"created": [{"file": "apps/admin-dashboard/src/Flag.jsx", "what": "the flag picture (new)", "text": "// patch-order-flags: a country flag in the admin portal, drawn from the flag pictures kept in public/flags (one SVG per country code, from the\n// open-source \"flag-icons\" set, MIT licence). No emoji: Windows shows emoji flags as two letters. A missing picture shows the 2-letter code.\nimport React, { useState } from \"react\";\nimport { C, body } from \"./theme\";\n\nconst BASE = (typeof import.meta !== \"undefined\" && import.meta.env && import.meta.env.BASE_URL) || \"/\";\n\nexport default function Flag({ code, title }) {\n  const [broken, setBroken] = useState(false);\n  const c = String(code || \"\").trim().toLowerCase();\n  if (!/^[a-z]{2}$/.test(c)) return null;\n  if (broken) {\n    return <span title={title} style={{ ...body, display: \"inline-block\", minWidth: 21, fontSize: 10, fontWeight: 800, lineHeight: \"14px\", textAlign: \"center\", color: C.muted, background: \"#EEF0F3\", borderRadius: 3, flexShrink: 0 }}>{c.toUpperCase()}</span>;\n  }\n  return (\n    <img src={`${BASE}flags/${c}.svg`} alt=\"\" title={title} width={21} height={14} onError={() => setBroken(true)} data-flag={c.toUpperCase()}\n      style={{ width: 21, height: 14, objectFit: \"cover\", borderRadius: 2, boxShadow: \"0 0 0 1px #d7e0e6\", flexShrink: 0, display: \"inline-block\", verticalAlign: \"middle\" }} />\n  );\n}\n\n/** The flag of the country an order is delivered to, then the buyer's name. */\nexport function BuyerWithFlag({ delivery, children }) {\n  const where = delivery ? [delivery.city, delivery.country].filter(Boolean).join(\", \") : \"\";\n  return (\n    <span style={{ display: \"inline-flex\", alignItems: \"center\", gap: 7 }}>\n      {delivery && delivery.isoCode && <Flag code={delivery.isoCode} title={`Delivers to ${where}`} />}\n      <span>{children}</span>\n    </span>\n  );\n}\n\n/** Each supplier's flag, the first supplier's name and \"+N\" for the others (hover: every supplier and its country). */\nexport function SupplierFlags({ list }) {\n  const all = Array.isArray(list) ? list : [];\n  if (all.length === 0) return <span style={{ color: C.muted }}>—</span>;\n  const tip = all.map((s) => (s.country ? `${s.name} (${s.country})` : s.name)).join(\"\\n\");\n  return (\n    <span title={tip} style={{ display: \"inline-flex\", alignItems: \"center\", gap: 5, whiteSpace: \"nowrap\" }}>\n      {all.map((s, i) => (s.isoCode ? <Flag key={i} code={s.isoCode} title={s.country || \"\"} /> : null))}\n      <span style={{ marginLeft: 2 }}>{all[0].name}</span>\n      {all.length > 1 && <span style={{ ...body, fontSize: 11, fontWeight: 700, color: C.muted }}>+{all.length - 1}</span>}\n    </span>\n  );\n}\n\n/** The side panel: where the order goes and who supplies it, each with its flag. */\nexport function OrderPlaces({ order }) {\n  const lbl = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: \"0.08em\", textTransform: \"uppercase\", color: C.muted };\n  const row = { ...body, display: \"flex\", alignItems: \"center\", gap: 8, fontSize: 13, color: C.ink, marginTop: 6 };\n  const d = order.delivery;\n  const sups = Array.isArray(order.supplierFlags) ? order.supplierFlags : [];\n  if (!d && sups.length === 0) return null;\n  return (\n    <div data-testid=\"order-places\">\n      {d && <><div style={lbl}>Delivers to</div><div style={row}><Flag code={d.isoCode} title={d.country || \"\"} /><span>{[d.city, d.country].filter(Boolean).join(\", \") || \"—\"}</span></div></>}\n      {sups.length > 0 && <><div style={{ ...lbl, marginTop: d ? 12 : 0 }}>{sups.length > 1 ? \"Suppliers\" : \"Supplier\"}</div>\n        {sups.map((s, i) => <div key={i} style={row}><Flag code={s.isoCode} title={s.country || \"\"} /><span>{s.name}{s.country ? ` · ${s.country}` : \"\"}</span></div>)}</>}\n    </div>\n  );\n}\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/order/routes.js", "what": "admin list: delivery country and supplier countries with their codes", "done": "patch-order-flags", "pairs": [["        `SELECT DISTINCT sso.order_id, sso.supplier_id, s.name\n", "        `SELECT DISTINCT sso.order_id, sso.supplier_id, s.name, s.country\n", false], ["        suppliersByOrder[row.order_id].push({ supplierId: row.supplier_id, name: row.name });", "        suppliersByOrder[row.order_id].push({ supplierId: row.supplier_id, name: row.name, country: row.country || null });", false], ["    const endingsByOrder = await faultEndingsByOrder(orderIds);", "    // patch-order-flags: the admin list shows the flag of the delivery country and of each supplier's country\n    const flagIso = (name) => (() => { const v = String(name || '').trim(); return require('../shared/countries').isoCodeForName(v) || (/^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : null); })();\n    const deliveryByOrder = {};\n    if (isAdmin && orderIds.length > 0) {\n      const { rows: addrRows } = await db.query('SELECT order_id, country, city FROM order_addresses WHERE order_id::text = ANY($1::text[])', [orderIds.map(String)]);\n      for (const a of addrRows) deliveryByOrder[a.order_id] = { country: a.country || null, city: a.city || null, isoCode: flagIso(a.country) };\n    }\n    const endingsByOrder = await faultEndingsByOrder(orderIds);", false], ["answerWindowHours: answerWindow, awaitingHub: answerByOrder[o.id]?.hubWait || 0 }", "answerWindowHours: answerWindow, awaitingHub: answerByOrder[o.id]?.hubWait || 0, delivery: deliveryByOrder[o.id] || null, supplierFlags: suppliers.map((s) => ({ name: s.name, country: s.country || null, isoCode: flagIso(s.country) })) }", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "Orders: delivery and supplier flags (list, side panel, overview)", "done": "patch-order-flags", "pairs": [["import { PhotoCheckSection, DirectPartPanel, usePhotoCheckCount } from \"./PhotoCheck\";      // patch-direct-inspection\n", "import { PhotoCheckSection, DirectPartPanel, usePhotoCheckCount } from \"./PhotoCheck\";      // patch-direct-inspection\nimport { BuyerWithFlag, SupplierFlags, OrderPlaces } from \"./Flag\";      // patch-order-flags\n", false], ["<Th>Order</Th><Th>Buyer</Th><Th align=\"right\">Total</Th>", "<Th>Order</Th><Th>Buyer · delivers to</Th><Th>Supplier</Th><Th align=\"right\">Total</Th>", false], ["colSpan={10}", "colSpan={11}", false], ["<Td>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : (o.userId || \"—\"))}</Td>", "<Td><BuyerWithFlag delivery={o.delivery}>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : (o.userId || \"—\"))}</BuyerWithFlag></Td>\n                      <Td><SupplierFlags list={o.supplierFlags} /></Td>", false], ["<Td>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : \"—\")}</Td>", "<Td><BuyerWithFlag delivery={o.delivery}>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : \"—\")}</BuyerWithFlag></Td>", false], ["{fact(\"Buyer\", o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : \"—\"))}", "{fact(\"Buyer\", <BuyerWithFlag delivery={o.delivery}>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : \"—\")}</BuyerWithFlag>)}", false], ["      <div><div style={lbl}>Supplier answer</div>", "      <OrderPlaces order={o} />\n      <div><div style={lbl}>Supplier answer</div>", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-order-flags`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Add the flag pictures (see the reply), then push and deploy as usual.");
