#!/usr/bin/env node
/* patch-one-price-formula (API + admin): one price formula for every supplier, in every country.
 *   The supplier's price (its own money, turned into RMB at the exchange rates) -> the fee components in order (Financial > Pricing) ->
 *   shipping from Delivery Rules (by the supplier's country, the fee weight and the buyer's country; no rule fits: the general price) ->
 *   exchange rate -> discounts -> buyer pays. Suppliers pay nothing: every fee is added to the buyer's price.
 *   Local sales, Saudi -> Gulf and the Preview calculator are removed from Pricing. Migration 230 switches Local sales off (that also turns
 *   Saudi -> Gulf off); their numbers stay saved. Buyer countries are decided only by Delivery Rules > Where suppliers sell.
 *   Saudi suppliers' prices change: they now go through the same fees as Chinese suppliers.
 *   Needs patch-sell-rules first (patch-sell-rules-prices is not needed).   node scripts/patch-one-price-formula.js --write
 */
const DONE = 'Then commit, push and deploy (the deploy runs migration 230).';
const M = "patch-one-price-formula";
const FILES = [
{
"path": "services/api/src/modules/pricing/engine.js",
"edits": [
{
"old": "  await checkSellRule({ supplierId, warehouseCountry, destinationIsoCode });      // patch-sell-rules: where suppliers sell\n  // patch-local-sales: a supplier in a country with Local sales ON is priced with that country's numbers, in its money (never the China fees)\n  const localRule = await localRouteFor({ supplierId, warehouseCountry, destinationIsoCode });\n  if (localRule && localRule.exportTo) return priceForExport(localRule, { supplierCostCny, supplierCurrency, weightKg, lengthCm, widthCm, heightCm });      // patch-gulf-route\n  if (localRule) return priceLocally(localRule, { supplierCostCny, supplierCurrency, weightKg, lengthCm, widthCm, heightCm });\n",
"new": "  await checkSellRule({ supplierId, warehouseCountry, destinationIsoCode });      // patch-sell-rules: where suppliers sell\n  // patch-one-price-formula: every supplier, in every country, is priced the same way: its price in RMB, the fees in order, shipping from\n  // Delivery Rules (by the supplier's country, the fee weight and the buyer's country). Local sales and Saudi -> Gulf are no longer used.\n"
}
]
},
{
"path": "services/api/db/migrations/230_one_price_formula.sql",
"create": "-- patch-one-price-formula: every supplier, in every country, is priced with the same formula (Financial > Pricing > Fee components, shipping\n-- from Delivery Rules). Local sales and Saudi -> Gulf are switched off (their tabs are gone); their numbers stay saved in their tables.\n-- Switching Local sales off also turns off the Saudi -> Gulf route (it only works while its supplier country has Local sales ON).\nUPDATE local_sale_rules SET enabled = false, updated_at = now() WHERE enabled;\n"
},
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "const PRICING_SECTIONS = [\n  { id: \"fx\", label: \"Exchange rates\" }, { id: \"fees\", label: \"Fee components (applied in order, top to bottom)\" }, { id: \"preview\", label: \"Preview calculator\" },\n  { id: \"local\", label: \"Local sales\" },      // patch-local-sales: supplier and buyer in the same country\n  { id: \"gulf\", label: \"Saudi → Gulf\" },      // patch-gulf-route: Saudi suppliers to buyers in Kuwait, UAE, Bahrain, Qatar, Oman\n  { id: \"discounts\", label: \"Discount rules\" }, { id: \"loyalty\", label: \"Loyalty tiers\" },",
"new": "const PRICING_SECTIONS = [\n  // patch-one-price-formula: one formula for every supplier: Preview calculator, Local sales and Saudi → Gulf are gone (their settings stay saved)\n  { id: \"fx\", label: \"Exchange rates\" }, { id: \"fees\", label: \"Fee components (applied in order, top to bottom)\" },\n  { id: \"discounts\", label: \"Discount rules\" }, { id: \"loyalty\", label: \"Loyalty tiers\" },"
},
{
"old": "            {[\n              [\"Supplier's price\", \"¥ in RMB\", null, null],\n              [\"+ Fees\", `${fees.filter((f) => f.isActive).length} active, in order`, \"fees\", null],\n              [\"× Exchange rate\", `1 CNY = ${fxRate.rate} USD · ${fxRateMode === \"automatic\" ? \"automatic\" : \"set by hand\"}`, \"fx\", null],\n              [\"− Discounts\", \"rules, loyalty tiers\", \"discounts\", null],\n              [\"= Buyer pays\", \"in US dollars\", \"preview\", \"gold\"],\n            ].map(([title, sub, target, tone], i, all) => (",
"new": "            {[\n              [\"Supplier's price\", \"any country · its money → ¥ RMB\", null, null],      // patch-one-price-formula\n              [\"+ Fees\", `${fees.filter((f) => f.isActive).length} active, in order · every supplier`, \"fees\", null],\n              [\"× Exchange rate\", `1 CNY = ${fxRate.rate} USD · ${fxRateMode === \"automatic\" ? \"automatic\" : \"set by hand\"}`, \"fx\", null],\n              [\"− Discounts\", \"rules, loyalty tiers\", \"discounts\", null],\n              [\"= Buyer pays\", \"in US dollars\", null, \"gold\"],      // patch-one-price-formula: no Preview calculator\n            ].map(([title, sub, target, tone], i, all) => ("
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
