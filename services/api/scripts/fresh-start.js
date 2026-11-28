#!/usr/bin/env node
/**
 * patch-fresh-start: makes the LIVE server's database a clean start after it was copied from the PC. Keeps the SETUP, removes the activity.
 *
 *   KEPT:     categories, parts, brands, vehicles, hubs, markets and countries, currencies, delivery and pricing rules, payment methods, loyalty
 *             tiers, discount and promo rules, platform settings, staff accounts (admin, hub staff, the built-in Leap Supplier) and their pages.
 *   REMOVED:  every order (with shipments, payments, returns, payouts...), every buyer account (with addresses, garage, wishlist, reviews...),
 *             every product (with pictures' records, fitment, reviews...), every support ticket and bug report, catalog import batches.
 *   DEMO STAFF (admin@leap.dev, hub@leap.dev, supplier@leap.dev and any OTHER_DISABLE emails): disabled, password replaced by an unknown one,
 *             signed out. Not deleted, so nothing they once changed in the setup is lost.
 *   OWNER:    moves to OWNER_EMAIL (an existing, active admin).
 *
 *   OWNER_EMAIL=you@example.com node scripts/fresh-start.js            DRY RUN: does it all, prints what changed, then UNDOES it
 *   OWNER_EMAIL=you@example.com node scripts/fresh-start.js --apply    does it for real (make a database copy first)
 *
 * Safety: if removing the activity would also remove a row of any SETUP table (through the database's links), it stops and changes nothing.
 * The picture FILES stay on disk: once the products are gone, Admin -> Unused pictures can clear them.
 */
require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db/pool');
const engine = require('./deleteWithDependents');

const apply = process.argv.includes('--apply');
const ownerEmail = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();
const DEMO = ['admin@leap.dev', 'hub@leap.dev', 'supplier@leap.dev',
  ...String(process.env.OTHER_DISABLE || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)];
const SETUP = ['admin_page_permissions', 'attribute_definition_values', 'attribute_definitions', 'category_parts', 'country_group_members',
  'country_groups', 'delivery_rule_country_prices', 'delivery_rules', 'delivery_settings', 'discount_hold_rules', 'discount_rules',
  'display_currencies', 'fx_rates', 'hubs', 'loyalty_tiers', 'market_country_settings', 'order_no_answer_rules', 'part_brands',
  'payment_method_countries', 'payment_methods', 'payment_provider_credentials', 'platform_settings', 'pricing_fee_components',
  'product_categories', 'promo_codes', 'suppliers', 'supplier_payout_methods', 'supplier_return_addresses', 'vehicle_brands', 'vehicle_models',
  'vehicle_generations', 'vehicle_engines', 'vehicle_transmissions', 'vehicle_versions', 'vehicles', 'vin_model_patterns', 'vin_wmi_codes'];

async function exists(client, table) {
  const { rows } = await client.query('SELECT to_regclass($1) IS NOT NULL AS ok', [table]);
  return rows[0].ok;
}
async function count(client, table, where = 'true') {
  if (!(await exists(client, table))) return '-';
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`);
  return rows[0].n;
}
async function summary(client) {
  return {
    orders: await count(client, 'orders'), buyers: await count(client, 'users', "role = 'buyer'"), products: await count(client, 'products'),
    tickets: await count(client, 'support_tickets'), categories: await count(client, 'product_categories'), brands: await count(client, 'vehicle_brands'),
    hubs: await count(client, 'hubs'), activeStaff: await count(client, 'users', "role <> 'buyer' AND disabled_at IS NULL AND deleted_at IS NULL"),
  };
}

async function run() {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail)) throw new Error('Set OWNER_EMAIL to the admin email that becomes the owner.');
  if (DEMO.includes(ownerEmail)) throw new Error('OWNER_EMAIL is one of the demo accounts that this script disables.');
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    const before = await summary(client);

    const owner = await client.query(`SELECT id FROM users WHERE lower(email) = $1 AND role = 'admin' AND disabled_at IS NULL AND deleted_at IS NULL`, [ownerEmail]);
    if (owner.rows.length !== 1) throw new Error(`No active admin account with the email ${ownerEmail}. Nothing was changed.`);

    // 1. the activity, with everything that hangs off it
    const fks = await engine.loadForeignKeys(client);
    await engine.startMarking(client);
    await engine.markRows(client, 'orders', 'true');
    await engine.markRows(client, 'users', "t.role = 'buyer'");
    await engine.markRows(client, 'products', 'true');
    for (const t of ['support_tickets', 'bug_reports', 'catalog_import_batches']) if (await exists(client, t)) await engine.markRows(client, t, 'true');
    await engine.markDependents(client, fks);
    const marked = await engine.markedCounts(client);
    const touched = SETUP.filter((t) => marked[t]);
    const staff = await client.query(`SELECT count(*)::int AS n FROM users u WHERE u.role <> 'buyer' AND u.ctid::text IN (SELECT id FROM _marked WHERE tbl = 'users')`);
    if (touched.length || staff.rows[0].n) {
      console.log('\nSTOPPED, nothing was changed: removing the activity would also remove setup rows:');
      touched.forEach((t) => console.log(`   ${t}: ${marked[t]}`));
      if (staff.rows[0].n) console.log(`   staff accounts: ${staff.rows[0].n}`);
      await client.query('ROLLBACK');
      process.exitCode = 1;
      return;
    }
    const deleted = await engine.deleteMarked(client);

    // 2. the owner
    await client.query('UPDATE users SET is_owner = false WHERE is_owner AND id <> $1', [owner.rows[0].id]);
    await client.query('UPDATE users SET is_owner = true WHERE id = $1', [owner.rows[0].id]);

    // 3. demo staff: disabled, unknown password, signed out
    const unknown = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const demo = await client.query(
      `UPDATE users SET disabled_at = COALESCE(disabled_at, now()), is_owner = false, password_hash = $1, tokens_valid_after = date_trunc('second', now())
       WHERE lower(email) = ANY($2::text[]) RETURNING email, role`, [unknown, DEMO]);

    const after = await summary(client);
    console.log(`\n${apply ? 'DONE' : 'DRY RUN (everything below is undone at the end)'}\n`);
    console.log('                 before   after');
    for (const k of Object.keys(before)) console.log(`   ${k.padEnd(13)} ${String(before[k]).padStart(6)}  ${String(after[k]).padStart(6)}`);
    console.log(`\n   rows removed in total: ${Object.values(deleted).reduce((a, b) => a + b, 0)} in ${Object.keys(deleted).length} tables`);
    console.log('   ' + Object.entries(deleted).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', '));
    console.log(`   owner: ${ownerEmail}`);
    console.log(`   demo staff disabled: ${demo.rows.map((r) => `${r.email} (${r.role})`).join(', ') || 'none found'}`);

    if (apply) { await client.query('COMMIT'); console.log('\nSaved. Next: Admin -> Unused pictures, to clear the picture files no product uses.'); }
    else { await client.query('ROLLBACK'); console.log('\nNothing was changed. To do it for real, add --apply (after a database copy).'); }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

run().then(() => db.getPool().end()).catch((err) => { console.error(`\n${err.message}`); process.exitCode = 1; db.getPool().end().catch(() => {}); });
