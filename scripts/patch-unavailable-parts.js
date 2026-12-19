#!/usr/bin/env node
/* patch-unavailable-parts: a part that is deleted, unpublished (draft) or hidden could still show in "Recently viewed" and be put in the
 *   basket from there, although its page said "not found". Now:
 *   - Recently viewed lists only parts that can be opened and bought; the wishlist never shows a deleted or unpublished part
 *   - the basket refuses such a part ("This part is no longer available")
 *   - an order is refused if the basket still holds one ("No longer available: …. Please remove it from your basket")
 *   Server only: push and deploy.
 *   node scripts/patch-unavailable-parts.js --write
 */
const DONE = 'Then push and deploy (no app build needed).';
const M = "patch-unavailable-parts";
const FILES = [
{
"path": "services/api/src/modules/order/routes.js",
"edits": [
{
"old": "    const { rows: products } = await client.query(\n      `SELECT id, price, currency_code, supplier_id, category, part, weight_kg, length_cm, width_cm, height_cm FROM products WHERE id = ANY($1::text[])`,\n      [productIds]",
"new": "    const { rows: products } = await client.query(\n      `SELECT id, price, currency_code, supplier_id, category, part, weight_kg, length_cm, width_cm, height_cm, status, deleted_at, name FROM products WHERE id = ANY($1::text[])`,\n      [productIds]"
},
{
"old": "        throw Object.assign(new Error(`Unknown product: ${item.productId}`), { status: 400 });\n      }\n    }\n    // patch-supplier-freeze: a frozen supplier gets no new orders (its products are hidden; this also stops one still in an old basket)",
"new": "        throw Object.assign(new Error(`Unknown product: ${item.productId}`), { status: 400 });\n      }\n    }\n    // patch-unavailable-parts: a deleted, unpublished or hidden part is never ordered (one could still be in an old basket)\n    {\n      const gone = products.filter((p) => p.deleted_at || p.status !== 'active');\n      if (gone.length) throw Object.assign(new Error(`No longer available: ${gone.map((p) => p.name).join(', ')}. Please remove ${gone.length === 1 ? 'it' : 'them'} from your basket and try again.`), { status: 409, apiCode: 'part_unavailable', apiDetails: { productIds: gone.map((p) => p.id) } });\n    }\n    // patch-supplier-freeze: a frozen supplier gets no new orders (its products are hidden; this also stops one still in an old basket)"
}
]
},
{
"path": "services/api/src/modules/cart/routes.js",
"edits": [
{
"old": "async function checkStockAvailable(productId, requestedQuantity, lang) {\n  const { rows } = await db.query(`SELECT p.stock_quantity, p.name, p.name_ar, ${CAR_COLUMNS} FROM products p ${CAR_JOIN} WHERE p.id = $1`, [productId]);\n  if (rows.length === 0) return { ok: false, error: 'Product not found' };\n  if (requestedQuantity > rows[0].stock_quantity) {",
"new": "async function checkStockAvailable(productId, requestedQuantity, lang) {\n  const { rows } = await db.query(`SELECT p.stock_quantity, p.status, p.deleted_at, p.name, p.name_ar, ${CAR_COLUMNS} FROM products p ${CAR_JOIN} WHERE p.id = $1`, [productId]);\n  if (rows.length === 0) return { ok: false, error: 'Product not found' };\n  // patch-unavailable-parts: a deleted, unpublished or hidden part cannot go into a basket (it could, from \"Recently viewed\")\n  if (rows[0].deleted_at || rows[0].status !== 'active') return { ok: false, error: 'This part is no longer available', code: 'part_unavailable', productName: buyerName(rows[0], lang) };\n  if (requestedQuantity > rows[0].stock_quantity) {"
}
]
},
{
"path": "services/api/src/modules/recentlyViewed/routes.js",
"edits": [
{
"old": "       WHERE rv.buyer_id = $1\n       ORDER BY rv.viewed_at DESC",
"new": "       WHERE rv.buyer_id = $1\n         AND p.deleted_at IS NULL AND p.status = 'active'      -- patch-unavailable-parts: only parts that can be opened and bought\n       ORDER BY rv.viewed_at DESC"
}
]
},
{
"path": "services/api/src/modules/wishlist/routes.js",
"edits": [
{
"old": "       WHERE w.buyer_id = $1\n       ORDER BY w.created_at DESC`,",
"new": "       WHERE w.buyer_id = $1\n         AND p.deleted_at IS NULL AND p.status <> 'draft'      -- patch-unavailable-parts: never a deleted or unpublished part\n       ORDER BY w.created_at DESC`,"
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
