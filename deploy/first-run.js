#!/usr/bin/env node
/**
 * LEAP marketplace -- run ONCE on the live server, after the first deploy (as the user "leap"):
 *   cd /srv/leap/app && OWNER_EMAIL=you@leapautoparts.com OWNER_NAME="Your Name" node deploy/first-run.js
 *  1. creates the OWNER admin account (all admin pages) with a random temporary password, printed ONCE; at the first login you choose your
 *     own password and turn on two-step sign-in.
 *  2. secures the built-in "Leap Supplier" account that an early migration (067) created with a password written in the code: it gets a
 *     random password and must change it, so nobody can use the published one.
 *  3. checks that no demo data (db/seed.js: admin@leap.dev and the demo suppliers / hub staff) is in the live database.
 * Safe to run again: an existing owner email is left alone (only reported).
 */
const path = require('path');
const crypto = require('crypto');
const api = path.join(__dirname, '../services/api');
const fs = require('fs');
for (const line of (fs.existsSync('/etc/leap/api.env') ? fs.readFileSync('/etc/leap/api.env', 'utf8') : '').split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const bcrypt = require(path.join(api, 'node_modules/bcryptjs'));
const db = require(path.join(api, 'db/pool'));
const PUBLISHED_HASH = '$2b$10$aYD1vlThTQLFTTpa6XfDaOKa0dsztvNBSfgU3RzCPfgHASGDUMBHK';      // migration 067's account, its password is written in that file
const email = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();
const name = String(process.env.OWNER_NAME || 'Owner').trim().slice(0, 60);
(async () => {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Set OWNER_EMAIL=you@yourdomain (a real address you read)');
  const temp = () => crypto.randomBytes(12).toString('base64url');
  const { rows: existing } = await db.query('SELECT id, role, is_owner FROM users WHERE lower(email) = $1', [email]);
  if (existing.length) {
    console.log(`1. ${email} already exists (role ${existing[0].role}${existing[0].is_owner ? ', owner' : ''}): left as it is.`);
  } else {
    const password = temp();
    const id = `u_${crypto.randomBytes(12).toString('hex')}`;
    await db.query(`INSERT INTO users (id, email, name, role, password_hash, is_owner, must_change_password) VALUES ($1, $2, $3, 'admin', $4, true, true)`,
      [id, email, name, await bcrypt.hash(password, 12)]);
    console.log(`1. Owner created: ${email}\n   Temporary password (shown once, write it down, then change it at the first login): ${password}`);
  }
  const { rowCount } = await db.query(`UPDATE users SET password_hash = $1, must_change_password = true, tokens_valid_after = date_trunc('second', now())
     WHERE id = 'user_leap_supplier' AND password_hash = $2`, [await bcrypt.hash(temp(), 12), PUBLISHED_HASH]);
  console.log(rowCount ? '2. The built-in Leap Supplier account no longer has the published password (an admin can reset it when it is needed).' : '2. The built-in Leap Supplier account was already secured.');
  const { rows: demo } = await db.query(`SELECT email FROM users WHERE email IN ('admin@leap.dev') OR id IN ('admin_dev_seed') OR email LIKE '%@leap.dev' AND id <> 'user_leap_supplier'`);
  console.log(demo.length ? `3. WARNING: demo accounts are in the live database: ${demo.map((d) => d.email).join(', ')} -- delete them (db/seed.js must never run here).` : '3. No demo accounts found.');
  process.exit(0);
})().catch((e) => { console.error('Stopped:', e.message); process.exit(1); });
