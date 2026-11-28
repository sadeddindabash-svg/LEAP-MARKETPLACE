#!/usr/bin/env node
/**
 * Adds services/api/scripts/fresh-start.js: after the PC database was copied to the server, keep the SETUP (categories, parts, brands, vehicles,
 * hubs, markets, rules, settings, staff) and remove the activity (orders, buyer accounts, products, tickets). Demo staff accounts are disabled,
 * the owner moves to OWNER_EMAIL. Dry run by default; stops without changing anything if a setup row would be touched.
 *   node scripts/patch-fresh-start.js --write
 */
const DATA = {"created": [{"file": "services/api/scripts/fresh-start.js", "what": "Clean start for the live server: keeps the setup, removes orders, buyers, products, tickets; disables demo staff; sets the owner", "text": "#!/usr/bin/env node\n/**\n * patch-fresh-start: makes the LIVE server's database a clean start after it was copied from the PC. Keeps the SETUP, removes the activity.\n *\n *   KEPT:     categories, parts, brands, vehicles, hubs, markets and countries, currencies, delivery and pricing rules, payment methods, loyalty\n *             tiers, discount and promo rules, platform settings, staff accounts (admin, hub staff, the built-in Leap Supplier) and their pages.\n *   REMOVED:  every order (with shipments, payments, returns, payouts...), every buyer account (with addresses, garage, wishlist, reviews...),\n *             every product (with pictures' records, fitment, reviews...), every support ticket and bug report, catalog import batches.\n *   DEMO STAFF (admin@leap.dev, hub@leap.dev, supplier@leap.dev and any OTHER_DISABLE emails): disabled, password replaced by an unknown one,\n *             signed out. Not deleted, so nothing they once changed in the setup is lost.\n *   OWNER:    moves to OWNER_EMAIL (an existing, active admin).\n *\n *   OWNER_EMAIL=you@example.com node scripts/fresh-start.js            DRY RUN: does it all, prints what changed, then UNDOES it\n *   OWNER_EMAIL=you@example.com node scripts/fresh-start.js --apply    does it for real (make a database copy first)\n *\n * Safety: if removing the activity would also remove a row of any SETUP table (through the database's links), it stops and changes nothing.\n * The picture FILES stay on disk: once the products are gone, Admin -> Unused pictures can clear them.\n */\nrequire('dotenv').config();\nconst crypto = require('crypto');\nconst bcrypt = require('bcryptjs');\nconst db = require('../db/pool');\nconst engine = require('./deleteWithDependents');\n\nconst apply = process.argv.includes('--apply');\nconst ownerEmail = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();\nconst DEMO = ['admin@leap.dev', 'hub@leap.dev', 'supplier@leap.dev',\n  ...String(process.env.OTHER_DISABLE || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)];\nconst SETUP = ['admin_page_permissions', 'attribute_definition_values', 'attribute_definitions', 'category_parts', 'country_group_members',\n  'country_groups', 'delivery_rule_country_prices', 'delivery_rules', 'delivery_settings', 'discount_hold_rules', 'discount_rules',\n  'display_currencies', 'fx_rates', 'hubs', 'loyalty_tiers', 'market_country_settings', 'order_no_answer_rules', 'part_brands',\n  'payment_method_countries', 'payment_methods', 'payment_provider_credentials', 'platform_settings', 'pricing_fee_components',\n  'product_categories', 'promo_codes', 'suppliers', 'supplier_payout_methods', 'supplier_return_addresses', 'vehicle_brands', 'vehicle_models',\n  'vehicle_generations', 'vehicle_engines', 'vehicle_transmissions', 'vehicle_versions', 'vehicles', 'vin_model_patterns', 'vin_wmi_codes'];\n\nasync function exists(client, table) {\n  const { rows } = await client.query('SELECT to_regclass($1) IS NOT NULL AS ok', [table]);\n  return rows[0].ok;\n}\nasync function count(client, table, where = 'true') {\n  if (!(await exists(client, table))) return '-';\n  const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`);\n  return rows[0].n;\n}\nasync function summary(client) {\n  return {\n    orders: await count(client, 'orders'), buyers: await count(client, 'users', \"role = 'buyer'\"), products: await count(client, 'products'),\n    tickets: await count(client, 'support_tickets'), categories: await count(client, 'product_categories'), brands: await count(client, 'vehicle_brands'),\n    hubs: await count(client, 'hubs'), activeStaff: await count(client, 'users', \"role <> 'buyer' AND disabled_at IS NULL AND deleted_at IS NULL\"),\n  };\n}\n\nasync function run() {\n  if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(ownerEmail)) throw new Error('Set OWNER_EMAIL to the admin email that becomes the owner.');\n  if (DEMO.includes(ownerEmail)) throw new Error('OWNER_EMAIL is one of the demo accounts that this script disables.');\n  const client = await db.getPool().connect();\n  try {\n    await client.query('BEGIN');\n    const before = await summary(client);\n\n    const owner = await client.query(`SELECT id FROM users WHERE lower(email) = $1 AND role = 'admin' AND disabled_at IS NULL AND deleted_at IS NULL`, [ownerEmail]);\n    if (owner.rows.length !== 1) throw new Error(`No active admin account with the email ${ownerEmail}. Nothing was changed.`);\n\n    // 1. the activity, with everything that hangs off it\n    const fks = await engine.loadForeignKeys(client);\n    await engine.startMarking(client);\n    await engine.markRows(client, 'orders', 'true');\n    await engine.markRows(client, 'users', \"t.role = 'buyer'\");\n    await engine.markRows(client, 'products', 'true');\n    for (const t of ['support_tickets', 'bug_reports', 'catalog_import_batches']) if (await exists(client, t)) await engine.markRows(client, t, 'true');\n    await engine.markDependents(client, fks);\n    const marked = await engine.markedCounts(client);\n    const touched = SETUP.filter((t) => marked[t]);\n    const staff = await client.query(`SELECT count(*)::int AS n FROM users u WHERE u.role <> 'buyer' AND u.ctid::text IN (SELECT id FROM _marked WHERE tbl = 'users')`);\n    if (touched.length || staff.rows[0].n) {\n      console.log('\\nSTOPPED, nothing was changed: removing the activity would also remove setup rows:');\n      touched.forEach((t) => console.log(`   ${t}: ${marked[t]}`));\n      if (staff.rows[0].n) console.log(`   staff accounts: ${staff.rows[0].n}`);\n      await client.query('ROLLBACK');\n      process.exitCode = 1;\n      return;\n    }\n    const deleted = await engine.deleteMarked(client);\n\n    // 2. the owner\n    await client.query('UPDATE users SET is_owner = false WHERE is_owner AND id <> $1', [owner.rows[0].id]);\n    await client.query('UPDATE users SET is_owner = true WHERE id = $1', [owner.rows[0].id]);\n\n    // 3. demo staff: disabled, unknown password, signed out\n    const unknown = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);\n    const demo = await client.query(\n      `UPDATE users SET disabled_at = COALESCE(disabled_at, now()), is_owner = false, password_hash = $1, tokens_valid_after = date_trunc('second', now())\n       WHERE lower(email) = ANY($2::text[]) RETURNING email, role`, [unknown, DEMO]);\n\n    const after = await summary(client);\n    console.log(`\\n${apply ? 'DONE' : 'DRY RUN (everything below is undone at the end)'}\\n`);\n    console.log('                 before   after');\n    for (const k of Object.keys(before)) console.log(`   ${k.padEnd(13)} ${String(before[k]).padStart(6)}  ${String(after[k]).padStart(6)}`);\n    console.log(`\\n   rows removed in total: ${Object.values(deleted).reduce((a, b) => a + b, 0)} in ${Object.keys(deleted).length} tables`);\n    console.log('   ' + Object.entries(deleted).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', '));\n    console.log(`   owner: ${ownerEmail}`);\n    console.log(`   demo staff disabled: ${demo.rows.map((r) => `${r.email} (${r.role})`).join(', ') || 'none found'}`);\n\n    if (apply) { await client.query('COMMIT'); console.log('\\nSaved. Next: Admin -> Unused pictures, to clear the picture files no product uses.'); }\n    else { await client.query('ROLLBACK'); console.log('\\nNothing was changed. To do it for real, add --apply (after a database copy).'); }\n  } catch (err) {\n    await client.query('ROLLBACK').catch(() => {});\n    throw err;\n  } finally {\n    client.release();\n  }\n}\n\nrun().then(() => db.getPool().end()).catch((err) => { console.error(`\\n${err.message}`); process.exitCode = 1; db.getPool().end().catch(() => {}); });\n"}], "replaced": [], "anchored": []};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-fresh-start`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Commit and push; it runs on the server.");
