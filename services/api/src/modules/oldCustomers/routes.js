// patch-old-customers: Settings > Old LEAP customers (the owner only). The old website's contact export (.xlsx) is checked first (preview: nothing
// saved), then imported: each customer becomes a buyer account with NO password and up to 3 addresses marked "From old LEAP". Nobody is emailed.
//   POST /admin/old-customers/preview  (multipart: file)       -> { summary, sample, leftOut, alreadyHere }
//   POST /admin/old-customers/import   (multipart: file, confirm=yes) -> { created, alreadyHere, addresses }
//   GET  /admin/old-customers/status                           -> { imported, setPassword, confirmedAddress }
const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../../../db/pool');
const { requireAuth, requireRole, requireOwner } = require('../auth/middleware');
const { logAdminAction } = require('../audit/helpers');
const { cleanContacts } = require('./clean');

const router = express.Router();
const owner = [requireAuth, requireRole('admin'), requireOwner];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });

async function readRows(file) {
  if (!file) throw Object.assign(new Error('Choose the .xlsx file exported from the old website.'), { status: 400 });
  if (!/\.xlsx$/i.test(file.originalname || '')) throw Object.assign(new Error('The file must be an .xlsx file.'), { status: 400 });
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(file.buffer); } catch { throw Object.assign(new Error('Could not read this file: is it the .xlsx export?'), { status: 400 }); }
  const ws = wb.worksheets[0];
  if (!ws) throw Object.assign(new Error('The file has no sheet.'), { status: 400 });
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (r) => { rows.push(Array.isArray(r.values) ? r.values.slice(1) : []); });
  if (rows.length > 50001) throw Object.assign(new Error('At most 50,000 rows at a time.'), { status: 400 });
  return rows;
}
async function existingEmails(emails) {
  if (!emails.length) return new Set();
  const { rows } = await db.query('SELECT lower(email) AS e FROM users WHERE lower(email) = ANY($1)', [emails]);
  return new Set(rows.map((r) => r.e));
}
const fail = (res, e, next) => (e.status ? res.status(e.status).json({ error: e.message }) : next(e));

router.post('/preview', ...owner, upload.single('file'), async (req, res, next) => {
  try {
    const out = cleanContacts(await readRows(req.file));
    const here = await existingEmails(out.customers.map((c) => c.email));
    res.json({
      summary: { ...out.summary, alreadyHere: here.size, toImport: out.customers.length - here.size },
      sample: out.customers.filter((c) => !here.has(c.email)).slice(0, 25).map((c) => ({ name: c.name, company: c.company, email: c.email, phone: c.phone, checkEmail: c.checkEmail,
        address: c.addresses[0], addresses: c.addresses.length, mergedRows: c.mergedRows })),
      leftOut: out.leftOut,
    });
  } catch (e) { fail(res, e, next); }
});

router.post('/import', ...owner, upload.single('file'), async (req, res, next) => {
  try {
    if ((req.body || {}).confirm !== 'yes') return res.status(400).json({ error: 'Tick the box to confirm first.' });
    const out = cleanContacts(await readRows(req.file));
    let created = 0; let addresses = 0; let alreadyHere = 0;
    const client = await db.getPool().connect();
    try {
      await client.query('BEGIN');
      for (const c of out.customers) {
        const id = `u_${crypto.randomBytes(12).toString('hex')}`;
        const { rows } = await client.query(
          `INSERT INTO users (id, email, name, role, language, legacy_import_at, legacy_company, legacy_check_email)
           VALUES ($1, $2, $3, 'buyer', $4, now(), $5, $6) ON CONFLICT DO NOTHING RETURNING id`,
          [id, c.email, c.name, c.language, c.company, c.checkEmail]);
        if (!rows.length) { alreadyHere += 1; continue; }
        created += 1;
        for (let k = 0; k < c.addresses.length; k++) {
          const a = c.addresses[k];
          await client.query(
            `INSERT INTO buyer_addresses (id, buyer_id, label, recipient_name, phone, country, state, city, street_address, is_default, from_old_leap)
             VALUES ($1, $2, 'From old LEAP', $3, $4, $5, $6, $7, $8, $9, true)`,
            [`addr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`, id, c.name, a.phone, a.country, a.state, a.city, a.street, k === 0]);
          addresses += 1;
        }
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    await logAdminAction(req, 'old_customers_imported', 'users', null, { created, alreadyHere, addresses, rows: out.summary.rows });
    res.json({ created, alreadyHere, addresses });
  } catch (e) { fail(res, e, next); }
});

router.get('/status', ...owner, async (req, res, next) => {
  try {
    const { rows: [s] } = await db.query(
      `SELECT COUNT(*)::int AS imported, COUNT(*) FILTER (WHERE password_hash IS NOT NULL)::int AS "setPassword",
              COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM buyer_addresses a WHERE a.buyer_id = u.id AND a.from_old_leap))::int AS "confirmedAddress"
         FROM users u WHERE u.legacy_import_at IS NOT NULL AND u.deleted_at IS NULL`);
    res.json(s);
  } catch (e) { next(e); }
});

module.exports = router;
