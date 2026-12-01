// patch-supplier-lock: Admin > Suppliers > Export: every supplier's data in one Excel file, 3 sheets.
//   Suppliers     one row each: identity, documents' details, license, contact, business details, trust, payout account (last 4 digits only)
//   Documents     every document version: the license and premises photos in use, older ones replaced by an approved change, waiting and rejected ones
//   Bank changes  every payout account change: old and new (last 4 digits only), who decided and why
// Written to the audit log by the route. Links to private files are signed and work for a limited time.
const ExcelJS = require('exceljs');
const db = require('../../../db/pool');
const privateFiles = require('../shared/privateFiles');
const verification = require('../supplierVerification/helpers');
const { last4 } = require('./bank');

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const stamp = (d) => (d ? new Date(d).toISOString().replace('T', ' ').slice(0, 16) : '');
const isoDay = (d) => (!d ? '' : d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10));
const PREMISES = { shop: 'Shop', warehouse: 'Warehouse', both: 'Shop and warehouse' };
const LICENSE = { none: '', no_date: 'Expiry date missing', no_expiry: 'No expiry date', valid: 'Valid', soon: 'Expires soon', expired: 'Expired', frozen: 'Frozen (license expired)' };
const ITEMS = { premisesType: 'premises type', licensePhotoUrl: 'license', creditCode: 'credit code', legalRepName: 'legal representative', addressText: 'address', location: 'map position', licenseExpiresOn: 'license expiry', licenseNoExpiry: 'license expiry', photos: 'premises photos' };

function styleSheet(ws) {
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3146' } };
  ws.getRow(1).alignment = { vertical: 'middle' };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
}

async function buildSupplierWorkbook(baseUrl = '') {
  const link = (u) => { if (!u) return ''; const v = privateFiles.viewUrl(u); return /^https?:/.test(v) ? v : `${baseUrl}${v}`; };
  const { rows: sups } = await db.query(
    `SELECT s.*, v.premises_type, v.license_photo_url, v.credit_code, v.legal_rep_name, v.address_text, v.latitude, v.longitude, v.contact_name AS v_contact_name,
       v.contact_role, v.contact_phone AS v_contact_phone, v.year_founded, v.staff_count, v.warehouse_size_m2, v.main_brands, v.main_categories, v.submitted_at, v.updated_at AS docs_updated_at,
       m.bank_name, m.account_number, m.account_holder_name, m.updated_at AS bank_updated_at
     FROM suppliers s LEFT JOIN supplier_verification v ON v.supplier_id = s.id LEFT JOIN supplier_payout_methods m ON m.supplier_id = s.id
     ORDER BY s.name`);
  const sums = await verification.summaries();
  const { rows: photos } = await db.query('SELECT supplier_id, kind, url, created_at FROM supplier_verification_photos ORDER BY supplier_id, kind, sort_order, id');
  const { rows: reqs } = await db.query('SELECT * FROM supplier_change_requests ORDER BY supplier_id, created_at');
  const nameOf = Object.fromEntries(sups.map((s) => [s.id, s.name]));
  const { rows: verLic } = await db.query('SELECT supplier_id, license_expires_on, license_no_expiry FROM supplier_verification');
  const licOf = Object.fromEntries(verLic.map((r) => [r.supplier_id, r]));

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Leap'; wb.created = new Date();

  // 1. Suppliers
  const ws1 = wb.addWorksheet('Suppliers');
  ws1.columns = [
    ['Supplier ID', 'id', 16], ['Supplier', 'name', 30], ['Country', 'country', 14], ['Status', 'status', 12], ['Frozen', 'frozen', 30], ['Joined', 'joined', 12], ['Login email', 'email', 28],
    ['Premises', 'premises', 16], ['Credit / registration code', 'code', 24], ['Legal representative', 'rep', 20], ['Address', 'address', 40], ['Latitude', 'lat', 11], ['Longitude', 'lng', 11],
    ['License valid until', 'licUntil', 16], ['License', 'licState', 22], ['Documents sent', 'sent', 14], ['Trust', 'trust', 22],
    ['Contact person', 'cname', 20], ['Contact role', 'crole', 16], ['Contact phone', 'cphone', 18], ['Year founded', 'year', 12], ['Staff', 'staff', 9], ['Size (m²)', 'size', 10],
    ['Main brands', 'brands', 28], ['Main categories', 'cats', 28], ['Payout bank', 'bank', 24], ['Account (last 4)', 'acct', 14], ['Account holder', 'holder', 24], ['Account since', 'acctSince', 13],
    ['Changes waiting', 'pending', 14],
  ].map(([header, key, width]) => ({ header, key, width }));
  for (const s of sups) {
    const sum = sums.get(s.id) || {};
    const lic = licOf[s.id] || {};
    ws1.addRow({
      id: s.id, name: s.name, country: s.country, status: s.verification_status, frozen: s.frozen_at ? `${day(s.frozen_at)} · ${s.frozen_reason || ''}` : '', joined: day(s.created_at), email: s.contact_email || '',
      premises: PREMISES[s.premises_type] || '', code: s.credit_code || '', rep: s.legal_rep_name || '', address: s.address_text || '',
      lat: s.latitude === null || s.latitude === undefined ? '' : Number(s.latitude), lng: s.longitude === null || s.longitude === undefined ? '' : Number(s.longitude),
      licUntil: lic.license_no_expiry ? 'No expiry' : isoDay(lic.license_expires_on), licState: sum.license ? (LICENSE[sum.license.status] || '') + (sum.license.review ? ' · new one waiting' : '') : '',
      sent: sum.required ? `${sum.sent} of ${sum.required}` : '', trust: sum.trust ? sum.trust.label : '',
      cname: s.v_contact_name || s.contact_name || '', crole: s.contact_role || '', cphone: s.v_contact_phone || s.contact_phone || '', year: s.year_founded || '', staff: s.staff_count || '', size: s.warehouse_size_m2 || '',
      brands: s.main_brands || '', cats: s.main_categories || '',
      bank: s.bank_name || '', acct: s.account_number ? `•••• ${last4(s.account_number)}` : '', holder: s.account_holder_name || '', acctSince: day(s.bank_updated_at),
      pending: sum.pendingChanges || 0,
    });
  }
  styleSheet(ws1);

  // 2. Documents: every version
  const ws2 = wb.addWorksheet('Documents');
  ws2.columns = [['Supplier', 'supplier', 30], ['Supplier ID', 'id', 16], ['Document', 'doc', 18], ['Version', 'version', 26], ['Valid until', 'until', 13], ['Date', 'date', 17], ['Decided by', 'by', 24], ['Reason', 'reason', 30], ['File', 'file', 60]]
    .map(([header, key, width]) => ({ header, key, width }));
  let documents = 0;
  const addDoc = (row) => { const r = ws2.addRow(row); if (row.file) r.getCell('file').value = { text: row.file, hyperlink: row.file }; documents++; };
  for (const s of sups) {
    const lic = licOf[s.id] || {};
    if (s.license_photo_url) addDoc({ supplier: s.name, id: s.id, doc: 'Business license', version: 'In use', until: lic.license_no_expiry ? 'No expiry' : isoDay(lic.license_expires_on), date: stamp(s.docs_updated_at), file: link(s.license_photo_url) });
    for (const p of photos.filter((x) => x.supplier_id === s.id)) addDoc({ supplier: s.name, id: s.id, doc: p.kind === 'outside' ? 'Photo outside' : 'Photo inside', version: 'In use', date: stamp(p.created_at), file: link(p.url) });
  }
  const key = (u) => privateFiles.key(u);
  for (const r of reqs.filter((x) => x.kind === 'verification')) {
    const name = nameOf[r.supplier_id] || r.supplier_id;
    const reqd = r.requested || {}; const prev = r.previous || {};
    const base = { supplier: name, id: r.supplier_id, by: r.decided_by_email || '', reason: r.reason || '' };
    if (r.status === 'approved') {
      // what this approval replaced: the old license and any photo no longer there
      if (prev.licensePhotoUrl && key(prev.licensePhotoUrl) !== key(reqd.licensePhotoUrl)) addDoc({ ...base, doc: 'Business license', version: `Old (replaced ${day(r.decided_at)})`, until: prev.licenseNoExpiry ? 'No expiry' : (prev.licenseExpiresOn || ''), date: stamp(r.decided_at), file: link(prev.licensePhotoUrl) });
    } else if (r.status === 'pending' || r.status === 'rejected' || r.status === 'cancelled') {
      const label = r.status === 'pending' ? 'Waiting for approval' : r.status === 'rejected' ? 'Rejected' : 'Cancelled';
      if (reqd.licensePhotoUrl && key(reqd.licensePhotoUrl) !== key(prev.licensePhotoUrl)) addDoc({ ...base, doc: 'Business license', version: label, until: reqd.licenseNoExpiry ? 'No expiry' : (reqd.licenseExpiresOn || ''), date: stamp(r.status === 'pending' ? r.updated_at : r.decided_at), file: link(reqd.licensePhotoUrl) });
      for (const kind of ['outside', 'inside']) {
        const had = new Set(((prev.photos || {})[kind] || []).map(key));
        for (const u of ((reqd.photos || {})[kind] || []).filter((x) => !had.has(key(x)))) addDoc({ ...base, doc: kind === 'outside' ? 'Photo outside' : 'Photo inside', version: label, date: stamp(r.status === 'pending' ? r.updated_at : r.decided_at), file: link(u) });
      }
      if (r.status === 'pending' || r.status === 'rejected') {
        const other = (r.changed || []).filter((c) => !['licensePhotoUrl', 'photos'].includes(c)).map((c) => ITEMS[c] || c);
        if (other.length) addDoc({ ...base, doc: 'Details', version: `${label}: ${[...new Set(other)].join(', ')}`, until: reqd.licenseNoExpiry ? 'No expiry' : (reqd.licenseExpiresOn || ''), date: stamp(r.status === 'pending' ? r.updated_at : r.decided_at), file: '' });
      }
    }
  }
  styleSheet(ws2);

  // 3. Bank changes (last 4 digits only)
  const ws3 = wb.addWorksheet('Bank changes');
  ws3.columns = [['Supplier', 'supplier', 30], ['Supplier ID', 'id', 16], ['Asked on', 'asked', 17], ['Status', 'status', 12], ['Old bank', 'oldBank', 22], ['Old account', 'oldAcct', 13], ['Old holder', 'oldHolder', 22],
    ['New bank', 'newBank', 22], ['New account', 'newAcct', 13], ['New holder', 'newHolder', 22], ['Decided on', 'decided', 17], ['Decided by', 'by', 26], ['Reason', 'reason', 30]].map(([header, key, width]) => ({ header, key, width }));
  const bankRows = reqs.filter((x) => x.kind === 'bank');
  for (const r of bankRows) {
    const p = r.previous || {}; const n = r.requested || {};
    ws3.addRow({ supplier: nameOf[r.supplier_id] || r.supplier_id, id: r.supplier_id, asked: stamp(r.created_at), status: r.status, oldBank: p.bankName || '', oldAcct: p.accountNumber ? `•••• ${last4(p.accountNumber)}` : '', oldHolder: p.accountHolderName || '',
      newBank: n.bankName || '', newAcct: n.accountNumber ? `•••• ${last4(n.accountNumber)}` : '', newHolder: n.accountHolderName || '', decided: stamp(r.decided_at),
      by: r.decided_by_email || (r.status === 'approved' && !r.decided_by ? 'automatic (first account)' : ''), reason: r.reason || '' });
  }
  styleSheet(ws3);

  return { buffer: await wb.xlsx.writeBuffer(), fileName: `Leap_Suppliers_${new Date().toISOString().slice(0, 10)}.xlsx`, counts: { suppliers: sups.length, documents, bank: bankRows.length } };
}

module.exports = { buildSupplierWorkbook };
