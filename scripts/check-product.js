#!/usr/bin/env node
// Looks at the newest products and asks the API and the storefront for each one (reads only; changes nothing).
//   node scripts/check-product.js        (from D:\LEAP-MARKETPLACE, with the API and the storefront running)
const path = require('path');
const apiDir = path.join(__dirname, '..', 'services', 'api');
require(path.join(apiDir, 'node_modules', 'dotenv')).config({ path: path.join(apiDir, '.env') });
const { Pool } = require(path.join(apiDir, 'node_modules', 'pg'));

const API = process.env.CHECK_API || 'http://localhost:4000';
const SHOP = process.env.CHECK_SHOP || 'http://localhost:3000';

async function ask(url) {
  try {
    const r = await fetch(url, { redirect: 'manual' });
    let body = '';
    try { body = (await r.text()).slice(0, 160).replace(/\s+/g, ' '); } catch {}
    return `${r.status}${r.ok ? '' : '  ' + body}`;
  } catch (e) {
    return `NOT REACHABLE (${e.cause && e.cause.code ? e.cause.code : e.message})`;
  }
}

(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const { rows } = await pool.query(
    `SELECT id, name, status, deleted_at, category, part, price, currency_code, stock_quantity,
            weight_kg, length_cm, width_cm, height_cm, created_at
       FROM products ORDER BY created_at DESC LIMIT 3`);
  for (const p of rows) {
    console.log('\n==============================================');
    console.log(`Product:  ${p.name}`);
    console.log(`id:       ${p.id}`);
    console.log(`status:   ${p.status}${p.deleted_at ? '   DELETED ' + new Date(p.deleted_at).toISOString() : ''}   added ${new Date(p.created_at).toISOString()}`);
    console.log(`category: ${p.category} / ${p.part}   price: ${p.price} ${p.currency_code}   stock: ${p.stock_quantity}`);
    console.log(`own size: weight ${p.weight_kg} kg, ${p.length_cm} x ${p.width_cm} x ${p.height_cm} cm`);
    const id = encodeURIComponent(p.id);
    console.log(`API      /catalog/products/${p.id}          -> ${await ask(`${API}/catalog/products/${id}`)}`);
    console.log(`API      /catalog/products/${p.id}?lang=ar  -> ${await ask(`${API}/catalog/products/${id}?lang=ar`)}`);
    console.log(`Shop     /products/${p.id}                  -> ${await ask(`${SHOP}/products/${id}`)}`);
    console.log(`Shop     /ar/products/${p.id}               -> ${await ask(`${SHOP}/ar/products/${id}`)}`);
  }
  await pool.end();
  console.log('\nSend all of this to Claude.');
})().catch((e) => { console.error('check-product failed:', e.message); process.exit(1); });
