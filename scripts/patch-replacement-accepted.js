#!/usr/bin/env node
/**
 * A replacement order starts already accepted. When Leap confirms a replacement for a faulty part, the supplier has already agreed to send
 * it, so the new order (LP-...-R1) is created as "preparing" (accepted), with no second "accept", no 24-hour answer timer, and the
 * Orders > Rules no-answer step can never pass it to another supplier. The supplier portal marks it "Replacement · ship by <date>" in the
 * order list and explains it on the order page (red once the promised date has passed).
 * Needs patch-flags-simple first.
 *   node scripts/patch-replacement-accepted.js            dry run
 *   node scripts/patch-replacement-accepted.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/faultCases/helpers.js", "what": "a replacement order starts already accepted (the supplier agreed to send it)", "done": "patch-replacement-accepted", "pairs": [["    `INSERT INTO supplier_sub_orders (order_id, supplier_id, status, hub_id) VALUES ($1, $2, 'pending', $3) RETURNING id`,", "    // patch-replacement-accepted: the supplier already agreed to send this replacement, so it starts accepted (\"preparing\"): no second \"accept\", no 24-hour\n    // answer timer, and the Orders > Rules no-answer step (which could pass it to another supplier) never touches it\n    `INSERT INTO supplier_sub_orders (order_id, supplier_id, status, hub_id, accepted_at, respond_by) VALUES ($1, $2, 'preparing', $3, now(), NULL) RETURNING id`,", false]]}, {"file": "services/api/src/modules/supplier/routes.js", "what": "the supplier sees which orders are replacements and their ship-by date", "done": "patch-replacement-accepted", "pairs": [["so.refusal_request_status, so.refusal_request_prices, so.refusal_request_days, so.refusal_admin_note, so.refusal_decided_at, so.refusal_no_request      -- patch-refusal-requests", "so.refusal_request_status, so.refusal_request_prices, so.refusal_request_days, so.refusal_admin_note, so.refusal_decided_at, so.refusal_no_request,      -- patch-refusal-requests\n              o.replacement_of, (SELECT fc.supplier_eta FROM fault_cases fc WHERE fc.replacement_order_id = so.order_id ORDER BY fc.id DESC LIMIT 1) AS replacement_ship_by      -- patch-replacement-accepted", false], ["          noRequest: Boolean(so.refusal_no_request),", "          noRequest: Boolean(so.refusal_no_request),\n          // patch-replacement-accepted: a free replacement for a faulty part: the order it replaces and the date the supplier promised to ship it\n          replacementFor: so.replacement_of || null,\n          replacementShipBy: so.replacement_ship_by ? new Date(so.replacement_ship_by).toLocaleDateString('en-CA') : null,", false]]}, {"file": "apps/supplier-portal/src/App.jsx", "what": "replacement orders: already accepted, with the ship-by date", "done": "patch-replacement-accepted", "pairs": [["function leapWhen(d, lang) {", "// patch-replacement-accepted: a replacement order (already accepted): what it replaces and the ship-by date, red once it has passed\nfunction ReplacementNote({ order, compact = false }) {\n  const { lang } = useLang();\n  const font = useBodyFont();\n  if (!order.replacementFor) return null;\n  const by = order.replacementShipBy ? new Date(`${order.replacementShipBy}T23:59:59`) : null;\n  const late = Boolean(by) && order.status === \"preparing\" && by.getTime() < Date.now();\n  const day = by ? by.toLocaleDateString(localeOf(lang), { month: \"short\", day: \"numeric\" }) : null;\n  if (compact) return <span data-testid={`row-replacement-${order.subOrderId}`} style={{ ...font, display: \"inline-flex\", borderRadius: 999, padding: \"3px 10px\", fontSize: 12, fontWeight: 800, whiteSpace: \"nowrap\", background: late ? \"#FDECEA\" : \"#E6EDFC\", color: late ? C.red : \"#2350B8\" }}>{tx(lang, \"补发\", \"Replacement\")}{day && order.status === \"preparing\" ? ` · ${tx(lang, `${day} 前发货`, `ship by ${day}`)}` : \"\"}</span>;\n  return (\n    <div role=\"status\" data-testid=\"replacement-note\" style={{ ...font, fontSize: 13, lineHeight: 1.5, borderRadius: 10, padding: \"10px 12px\", background: late ? \"#FDECEA\" : \"#E6EDFC\", color: late ? \"#7F1D1D\" : \"#1E3A8A\", border: `1px solid ${late ? \"#F3C1BC\" : \"#C8D6F6\"}` }}>\n      <b>{tx(lang, `补发订单（原订单 ${order.replacementFor}）· 已接受`, `Replacement for order ${order.replacementFor} · already accepted`)}</b>\n      <div>{order.status === \"preparing\" ? (day ? tx(lang, `请在 ${day} 前发往质检中心${late ? \"（已超过您承诺的日期）\" : \"\"}。本订单对买家免费。`, `Ship it to the inspection hub by ${day}${late ? \" (the date you promised has passed)\" : \"\"}. It is free for the buyer.`) : tx(lang, \"请尽快发往质检中心。本订单对买家免费。\", \"Ship it to the inspection hub soon. It is free for the buyer.\")) : tx(lang, \"本订单对买家免费。\", \"It is free for the buyer.\")}</div>\n    </div>\n  );\n}\nfunction leapWhen(d, lang) {", false], ["                <RequestDecisionNote order={order} />", "                <ReplacementNote order={order} />      {/* patch-replacement-accepted */}\n                <RequestDecisionNote order={order} />", false], ["      <Badge label={label} statusKey={o.status} />", "      <Badge label={label} statusKey={o.status} />\n      <ReplacementNote order={o} compact />", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-replacement-accepted`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then build the supplier portal (npm run build in apps/supplier-portal), push and deploy.");
