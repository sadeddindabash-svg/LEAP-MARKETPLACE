const db = require('../../../db/pool');
const privateFiles = require('../shared/privateFiles');      // patch-security-fixes-2
const { createNotification } = require('../notifications/helpers');
const license = require('./license');      // patch-license-expiry (migration 173)

/**
 * Supplier verification (migration 152, patch-supplier-verification): what a supplier sends so Leap can trust it is a real shop or warehouse,
 * and Leap's checklist on it. Nothing here blocks Approve (confirmed with the person: optional); the admin sees what is missing.
 *
 *   REQUIRED (counted as "sent"): license photo, registration / credit code, at least one outside photo, at least one inside photo, the location.
 *   EXTRA: legal representative, contact person + phone, business details (year founded, staff, size, brands, categories).
 *   CHECKLIST (Leap): license, code, outside photos, inside photos, location, contact (the phone was answered), business details.
 *   TRUST: every checklist item ticked = "verified" (Verified shop / warehouse / shop & warehouse); some = "partial"; none = "none".
 */
const PHOTO_KINDS = ['outside', 'inside'];
const MAX_PHOTOS_PER_KIND = 6;
const PREMISES = ['shop', 'warehouse', 'both'];
const CHECK_ITEMS = ['license', 'creditCode', 'outsidePhotos', 'insidePhotos', 'location', 'contact', 'business'];
const REQUIRED = ['license', 'creditCode', 'outsidePhotos', 'insidePhotos', 'location', 'contact', 'business'];      // patch-verify-contact-required: + the contact person and the business details

class VerificationError extends Error { constructor(message) { super(message); this.statusCode = 400; } }

// China's 18-character Unified Social Credit Code (统一社会信用代码) has a check character: GB 32100-2015.
const USCC_CHARS = '0123456789ABCDEFGHJKLMNPQRTUWXY';
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28];
function creditCodeCheck(code) {
  if (!code) return null;
  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(code)) return 'not_uscc';           // another country's number, or a typo: shown to the admin, not refused
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += USCC_CHARS.indexOf(code[i]) * USCC_WEIGHTS[i];
  const expected = USCC_CHARS[(31 - (sum % 31)) % 31];
  return code[17] === expected ? 'valid' : 'check_digit_wrong';
}

const text = (v, max) => {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw new VerificationError('Every text must be text');
  const t = v.trim();
  if (t.length > max) throw new VerificationError(`A text is too long (at most ${max} characters)`);
  return t === '' ? null : t;
};
const whole = (v, min, max, label) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new VerificationError(`${label} must be a whole number from ${min} to ${max}`);
  return n;
};
const photoUrl = (u) => {
  const signed = privateFiles.fromLink(u);      // patch-security-fixes-2: the signed link of a private file sent back by the form
  if (signed) return signed;
  if (typeof u !== 'string' || !(/^\/uploads\/[A-Za-z0-9._-]+$/.test(u) || /^https:\/\/[^\s]+$/.test(u)) || u.length > 500) throw new VerificationError('A photo is not one uploaded here');
  return u;
};

// patch-license-expiry (migration 173): the business license's expiry date ('YYYY-MM-DD'), or "this license has no expiry date".
// Needed once a license photo is given. A date already passed is refused in saveForSupplier unless it is the one saved before.
function licenseDates(b) {
  const licenseNoExpiry = b.licenseNoExpiry === true;
  let licenseExpiresOn = b.licenseExpiresOn === undefined || b.licenseExpiresOn === null || b.licenseExpiresOn === '' || licenseNoExpiry ? null : String(b.licenseExpiresOn).slice(0, 10);
  if (licenseExpiresOn) {
    const t = Date.parse(`${licenseExpiresOn}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(licenseExpiresOn) || Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== licenseExpiresOn) throw new VerificationError('The license expiry date is not a real date');
    if (licenseExpiresOn > '2100-12-31') throw new VerificationError('The license expiry date is too far away');
  }
  if (b.licensePhotoUrl && !licenseNoExpiry && !licenseExpiresOn) throw new VerificationError('Enter the business license expiry date, or tick "My license has no expiry date"');
  return { licenseExpiresOn, licenseNoExpiry };
}

// patch-main-brands: Main brands (picked from Leap's vehicle brands in the supplier portal): at most 10, written as "A, B, C"
const MAX_BRANDS = 10;
function brandList(s) {
  if (!s) return null;
  const out = [];
  for (const x of s.split(/[,，、;；]/).map((y) => y.trim()).filter(Boolean)) if (!out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x.slice(0, 60));
  if (out.length > MAX_BRANDS) throw new VerificationError(`Main brands: at most ${MAX_BRANDS}`);
  return out.length ? out.join(', ') : null;
}

// patch-main-categories: Main categories (picked from Leap's categories in the supplier portal): at most 20, written as "A, B, C"
const MAX_CATEGORIES = 20;
function categoryList(s) {
  if (!s) return null;
  const out = [];
  for (const x of s.split(/[,，、;；]/).map((y) => y.trim()).filter(Boolean)) if (!out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x.slice(0, 60));
  if (out.length > MAX_CATEGORIES) throw new VerificationError(`Main categories: at most ${MAX_CATEGORIES}`);
  return out.length ? out.join(', ') : null;
}

// The supplier's form -> the values to save. Throws VerificationError with a message the supplier can act on.
function validate(body) {
  const b = body || {};
  const premisesType = b.premisesType === undefined || b.premisesType === null || b.premisesType === '' ? null : b.premisesType;
  if (premisesType !== null && !PREMISES.includes(premisesType)) throw new VerificationError('premisesType must be shop, warehouse or both');
  const creditCode = text(b.creditCode, 40);
  const code = creditCode ? creditCode.toUpperCase().replace(/\s+/g, '') : null;
  if (code && !/^[A-Z0-9-]{4,40}$/.test(code)) throw new VerificationError('The registration / credit code may only have letters, digits and -');
  let latitude = b.latitude === '' || b.latitude === undefined ? null : b.latitude;
  let longitude = b.longitude === '' || b.longitude === undefined ? null : b.longitude;
  if ((latitude === null) !== (longitude === null)) throw new VerificationError('Give both the latitude and the longitude, or neither');
  if (latitude !== null) {
    latitude = Number(latitude); longitude = Number(longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new VerificationError('The map position is not a real place');
    latitude = Math.round(latitude * 1e6) / 1e6; longitude = Math.round(longitude * 1e6) / 1e6;
  }
  const contactPhone = text(b.contactPhone, 30);
  if (contactPhone && !/^[0-9 +\-()]{6,30}$/.test(contactPhone)) throw new VerificationError('The phone number may only have digits, spaces and + - ( )');
  const photos = {};
  for (const kind of PHOTO_KINDS) {
    const list = (b.photos && b.photos[kind]) || [];
    if (!Array.isArray(list)) throw new VerificationError('photos must be lists');
    if (list.length > MAX_PHOTOS_PER_KIND) throw new VerificationError(`At most ${MAX_PHOTOS_PER_KIND} photos of each kind`);
    photos[kind] = list.map(photoUrl);
  }
  const year = new Date().getFullYear();
  return {
    premisesType,
    licensePhotoUrl: b.licensePhotoUrl ? photoUrl(b.licensePhotoUrl) : null,
    creditCode: code,
    legalRepName: text(b.legalRepName, 80),
    addressText: text(b.addressText, 400),
    latitude, longitude,
    contactName: text(b.contactName, 80),
    contactRole: text(b.contactRole, 80),
    contactPhone,
    yearFounded: whole(b.yearFounded, 1900, year, 'The year founded'),
    staffCount: whole(b.staffCount, 1, 100000, 'The number of staff'),
    warehouseSizeM2: whole(b.warehouseSizeM2, 1, 10000000, 'The size (m²)'),
    mainBrands: brandList(text(b.mainBrands, 400)),      // patch-main-brands: at most 10
    mainCategories: categoryList(text(b.mainCategories, 1300)),      // patch-main-categories: at most 20
    ...licenseDates(b),      // patch-license-expiry
    photos,
  };
}

// which required items are there
function sentItems(v, photos) {
  const has = {
    license: Boolean(v && v.license_photo_url),
    creditCode: Boolean(v && v.credit_code),
    outsidePhotos: photos.outside.length > 0,
    insidePhotos: photos.inside.length > 0,
    location: Boolean(v && ((v.latitude !== null && v.latitude !== undefined) || v.address_text)),
    // patch-verify-contact-required: every field of the contact person and of the business details
    contact: Boolean(v && [v.contact_name, v.contact_role, v.contact_phone].every((x) => x != null && String(x).trim() !== '')),
    business: Boolean(v && [v.year_founded, v.staff_count, v.warehouse_size_m2, v.main_categories].every((x) => x != null && String(x).trim() !== '')
      && String(v.main_brands || '').split(/[,，、]/).some((x) => x.trim())),
  };
  return { has, sent: REQUIRED.filter((k) => has[k]).length, required: REQUIRED.length, missing: REQUIRED.filter((k) => !has[k]) };
}

function trustOf(checkedItems, premisesType) {
  const n = CHECK_ITEMS.filter((i) => checkedItems.includes(i)).length;
  const label = premisesType === 'warehouse' ? 'Verified warehouse' : premisesType === 'both' ? 'Verified shop & warehouse' : 'Verified shop';
  if (n === CHECK_ITEMS.length) return { level: 'verified', label, checked: n, total: CHECK_ITEMS.length };
  return { level: n > 0 ? 'partial' : 'none', label: n > 0 ? `${n} of ${CHECK_ITEMS.length} checked` : 'Not checked yet', checked: n, total: CHECK_ITEMS.length };
}

async function load(supplierId, q = db) {
  const { rows } = await q.query('SELECT * FROM supplier_verification WHERE supplier_id = $1', [supplierId]);
  const { rows: ph } = await q.query('SELECT kind, url FROM supplier_verification_photos WHERE supplier_id = $1 ORDER BY kind, sort_order, id', [supplierId]);
  const photos = { outside: [], inside: [] };
  for (const p of ph) photos[p.kind].push(p.url);
  const { rows: sr } = await q.query('SELECT name, frozen_at, frozen_by, verification_status FROM suppliers WHERE id = $1', [supplierId]);      // patch-license-expiry
  return { v: rows[0] || null, photos, sup: sr[0] || null };
}

function toDto(v, photos, sup = null) {
  const num = (x) => (x === null || x === undefined ? null : Number(x));
  const s = sentItems(v, photos);
  return {
    premisesType: v ? v.premises_type : null,
    licensePhotoUrl: v ? privateFiles.viewUrl(v.license_photo_url) : null,      // patch-security-fixes-2: a signed link
    creditCode: v ? v.credit_code : null,
    creditCodeCheck: creditCodeCheck(v ? v.credit_code : null),
    legalRepName: v ? v.legal_rep_name : null,
    addressText: v ? v.address_text : null,
    latitude: v ? num(v.latitude) : null,
    longitude: v ? num(v.longitude) : null,
    contactName: v ? v.contact_name : null,
    contactRole: v ? v.contact_role : null,
    contactPhone: v ? v.contact_phone : null,
    yearFounded: v ? v.year_founded : null,
    staffCount: v ? v.staff_count : null,
    warehouseSizeM2: v ? v.warehouse_size_m2 : null,
    mainBrands: v ? v.main_brands : null,
    mainCategories: v ? v.main_categories : null,
    licenseExpiresOn: v && v.license_expires_on ? license.isoDay(v.license_expires_on) : null,      // patch-license-expiry
    licenseNoExpiry: Boolean(v && v.license_no_expiry),
    license: license.licenseState(v, sup),
    photos,
    sent: s.sent, required: s.required, missing: s.missing,
    submittedAt: v ? v.submitted_at : null,
    updatedAt: v ? v.updated_at : null,
  };
}

// The supplier's own view (no checklist, no notes).
async function getForSupplier(supplierId) {
  const { v, photos, sup } = await load(supplierId);
  const lock = await lockInfo(supplierId, sup);      // patch-supplier-lock: locked once approved; the waiting change; the last decision
  const dto = toDto(v, photos, sup);
  if (lock.pendingChange && lock.pendingChange.changed.some((k) => k === 'licenseExpiresOn' || k === 'licenseNoExpiry')) dto.license = { ...dto.license, review: true };
  return { ...dto, ...lock, approvedPhotos: lock.locked ? dto.photos : null };
}

// Saves the supplier's form (all of it, the photos replaced). Tells Leap's admins the first time every required item is there.
// patch-supplier-lock: was saveForSupplier. Once the supplier is approved it is only run for the free part (contact, business details) and when
// an admin approves a change request (opts.byAdmin).
async function applyVerification(supplierId, value, opts = {}) {
  const client = await db.getPool().connect();
  let firstComplete = false;
  let licenseNews = null;      // patch-license-expiry: a verified supplier gave a new license date: the admins check it (and unfreeze, if it was frozen for it)
  try {
    await client.query('BEGIN');
    // What changed since Leap checked it is unchecked again (a new license photo has to be checked again, and so on).
    const before = await load(supplierId, client);
    const b = before.v || {};
    const same = (x, y) => String(x === null || x === undefined ? '' : x) === String(y === null || y === undefined ? '' : y);
    // patch-license-expiry: a date already passed is refused (unless it is the one saved before: the supplier is only changing something else)
    const beforeExp = b.license_expires_on ? license.isoDay(b.license_expires_on) : null;
    if (!opts.byAdmin && value.licenseExpiresOn && value.licenseExpiresOn < license.today() && value.licenseExpiresOn !== beforeExp) throw new VerificationError('This license has already expired: upload the new license and enter its expiry date');
    const licenseDateChanged = !same(beforeExp, value.licenseExpiresOn) || Boolean(b.license_no_expiry) !== Boolean(value.licenseNoExpiry);
    if (licenseDateChanged && before.sup && before.sup.verification_status === 'verified' && (value.licenseNoExpiry || value.licenseExpiresOn)) {
      const frozenForLicense = Boolean(before.sup.frozen_at && !before.sup.frozen_by && b.license_frozen_for);
      licenseNews = { name: before.sup.name, frozenForLicense, expiresOn: value.licenseExpiresOn, noExpiry: value.licenseNoExpiry };
    }
    const changed = {
      license: !same(privateFiles.key(b.license_photo_url), privateFiles.key(value.licensePhotoUrl)) || licenseDateChanged,      // patch-security-fixes-2: the same file, however it is written; patch-license-expiry: a new date is checked again too
      creditCode: !same(b.credit_code, value.creditCode),
      outsidePhotos: before.photos.outside.join('|') !== value.photos.outside.join('|'),
      insidePhotos: before.photos.inside.join('|') !== value.photos.inside.join('|'),
      location: !same(b.address_text, value.addressText) || !same(b.latitude === null || b.latitude === undefined ? null : Number(b.latitude), value.latitude) || !same(b.longitude === null || b.longitude === undefined ? null : Number(b.longitude), value.longitude),
      contact: !same(b.contact_name, value.contactName) || !same(b.contact_phone, value.contactPhone) || !same(b.contact_role, value.contactRole),
      business: ['year_founded:yearFounded', 'staff_count:staffCount', 'warehouse_size_m2:warehouseSizeM2', 'main_brands:mainBrands', 'main_categories:mainCategories'].some((pair) => { const [col, key] = pair.split(':'); return !same(b[col], value[key]); }),
    };
    const unchecked = CHECK_ITEMS.filter((i) => changed[i]);
    if (unchecked.length) await client.query('DELETE FROM supplier_verification_checks WHERE supplier_id = $1 AND item = ANY($2)', [supplierId, unchecked]);
    value = { ...value, licensePhotoUrl: privateFiles.makePrivate(value.licensePhotoUrl) };      // patch-security-fixes-2: out of the public folder
    await client.query(
      `INSERT INTO supplier_verification (supplier_id, premises_type, license_photo_url, credit_code, legal_rep_name, address_text, latitude, longitude,
         contact_name, contact_role, contact_phone, year_founded, staff_count, warehouse_size_m2, main_brands, main_categories, license_expires_on, license_no_expiry, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18, now())
       ON CONFLICT (supplier_id) DO UPDATE SET premises_type = $2, license_photo_url = $3, credit_code = $4, legal_rep_name = $5, address_text = $6,
         latitude = $7, longitude = $8, contact_name = $9, contact_role = $10, contact_phone = $11, year_founded = $12, staff_count = $13,
         warehouse_size_m2 = $14, main_brands = $15, main_categories = $16, license_expires_on = $17, license_no_expiry = $18, updated_at = now()`,
      [supplierId, value.premisesType, value.licensePhotoUrl, value.creditCode, value.legalRepName, value.addressText, value.latitude, value.longitude,
        value.contactName, value.contactRole, value.contactPhone, value.yearFounded, value.staffCount, value.warehouseSizeM2, value.mainBrands, value.mainCategories,
        value.licenseExpiresOn || null, Boolean(value.licenseNoExpiry)]
    );
    await client.query('DELETE FROM supplier_verification_photos WHERE supplier_id = $1', [supplierId]);
    for (const kind of PHOTO_KINDS) {
      for (let i = 0; i < value.photos[kind].length; i++) {
        await client.query('INSERT INTO supplier_verification_photos (supplier_id, kind, url, sort_order) VALUES ($1, $2, $3, $4)', [supplierId, kind, value.photos[kind][i], i]);
      }
    }
    const { v, photos } = await load(supplierId, client);
    if (!v.submitted_at && sentItems(v, photos).missing.length === 0) {
      await client.query('UPDATE supplier_verification SET submitted_at = now() WHERE supplier_id = $1', [supplierId]);
      firstComplete = true;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  if (firstComplete) {
    try {
      const { rows: s } = await db.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
      const name = s[0] ? s[0].name : 'A supplier';
      const { rows: admins } = await db.query("SELECT id FROM users WHERE role = 'admin'");
      for (const u of admins) {
        await createNotification({ userId: u.id, type: 'supplier_message', title: `${name} sent its verification documents`, body: `${name} sent its business license, premises photos and location. Check them in Suppliers.`,
          titleAr: `أرسل ${name} وثائق التحقق`, bodyAr: `أرسل ${name} الرخصة التجارية وصور المكان والموقع. راجعها في صفحة الموردين.`, linkType: 'supplier', linkId: supplierId });
      }
    } catch (e) { console.error('[supplierVerification] could not tell the admins:', e.message); }
  }
  if (licenseNews && !opts.byAdmin) {      // patch-license-expiry: never unfrozen by itself: an admin checks the new license first
    const until = licenseNews.noExpiry ? 'no expiry date' : `expires ${licenseNews.expiresOn}`;
    const untilAr = licenseNews.noExpiry ? 'بدون تاريخ انتهاء' : `تنتهي في ${licenseNews.expiresOn}`;
    if (licenseNews.frozenForLicense) {
      await license.tellAdmins(supplierId, `${licenseNews.name} uploaded a new business license`, `${licenseNews.name} was frozen because its license expired. The new license (${until}) is waiting for you: check it in Suppliers and unfreeze the store.`,
        `رفع ${licenseNews.name} رخصة تجارية جديدة`, `تم تجميد ${licenseNews.name} لانتهاء رخصته. الرخصة الجديدة (${untilAr}) بانتظارك: راجعها في صفحة الموردين وألغِ تجميد المتجر.`);
    } else {
      await license.tellAdmins(supplierId, `${licenseNews.name} updated its business license`, `${licenseNews.name} gave a new business license date (${until}). Check the license in Suppliers.`,
        `حدّث ${licenseNews.name} رخصته التجارية`, `أدخل ${licenseNews.name} تاريخاً جديداً للرخصة التجارية (${untilAr}). راجع الرخصة في صفحة الموردين.`);
    }
  }
  return getForSupplier(supplierId);
}

// ---- patch-supplier-lock (migration 174) ------------------------------------------------------------------------------------------------
// Once Leap has approved the supplier (verification_status = 'verified'), these are LOCKED: a change is a request an admin approves or rejects.
// The approved values stay in force until then and are never thrown away (the request keeps the previous values: the documents' history).
// Approved photos cannot be removed, only added to. Contact and business details still save straight away.
const LOCKED = ['premisesType', 'licensePhotoUrl', 'creditCode', 'legalRepName', 'addressText', 'location', 'licenseExpiresOn', 'licenseNoExpiry', 'photos'];
const LOCKED_FIELDS = ['premisesType', 'licensePhotoUrl', 'creditCode', 'legalRepName', 'addressText', 'latitude', 'longitude', 'licenseExpiresOn', 'licenseNoExpiry', 'photos'];
// Which checklist item each locked change unticks (and the admin's approval ticks again)
const ITEM_OF = { licensePhotoUrl: 'license', licenseExpiresOn: 'license', licenseNoExpiry: 'license', creditCode: 'creditCode', addressText: 'location', location: 'location' };
const keyOf = (u) => privateFiles.key(u);
const num6 = (x) => (x === null || x === undefined || x === '' ? null : Math.round(Number(x) * 1e6) / 1e6);

// the saved row -> the same shape validate() gives
function rowToValue(v, photos) {
  const r = v || {};
  return {
    premisesType: r.premises_type || null, licensePhotoUrl: r.license_photo_url || null, creditCode: r.credit_code || null, legalRepName: r.legal_rep_name || null,
    addressText: r.address_text || null, latitude: num6(r.latitude), longitude: num6(r.longitude),
    contactName: r.contact_name || null, contactRole: r.contact_role || null, contactPhone: r.contact_phone || null,
    yearFounded: r.year_founded === undefined ? null : r.year_founded, staffCount: r.staff_count === undefined ? null : r.staff_count,
    warehouseSizeM2: r.warehouse_size_m2 === undefined ? null : r.warehouse_size_m2, mainBrands: r.main_brands || null, mainCategories: r.main_categories || null,
    licenseExpiresOn: r.license_expires_on ? license.isoDay(r.license_expires_on) : null, licenseNoExpiry: Boolean(r.license_no_expiry),
    photos: { outside: [...(photos ? photos.outside : [])], inside: [...(photos ? photos.inside : [])] },
  };
}
const pickLocked = (value) => Object.fromEntries(LOCKED_FIELDS.map((k) => [k, k === 'photos' ? { outside: [...value.photos.outside], inside: [...value.photos.inside] } : (value[k] === undefined ? null : value[k])]));
function lockedChanges(current, value) {
  const s = (x) => (x === null || x === undefined ? '' : String(x));
  const out = [];
  if (s(current.premisesType) !== s(value.premisesType)) out.push('premisesType');
  if (s(keyOf(current.licensePhotoUrl)) !== s(keyOf(value.licensePhotoUrl))) out.push('licensePhotoUrl');
  if (s(current.creditCode) !== s(value.creditCode)) out.push('creditCode');
  if (s(current.legalRepName) !== s(value.legalRepName)) out.push('legalRepName');
  if (s(current.addressText) !== s(value.addressText)) out.push('addressText');
  if (s(num6(current.latitude)) !== s(num6(value.latitude)) || s(num6(current.longitude)) !== s(num6(value.longitude))) out.push('location');
  if (s(current.licenseExpiresOn) !== s(value.licenseExpiresOn)) out.push('licenseExpiresOn');
  if (Boolean(current.licenseNoExpiry) !== Boolean(value.licenseNoExpiry)) out.push('licenseNoExpiry');
  if (PHOTO_KINDS.some((k) => current.photos[k].map(keyOf).join('|') !== value.photos[k].map(keyOf).join('|'))) out.push('photos');
  return out;
}
// the locked values for a screen: signed links for the private files
const lockedView = (x) => (x ? { ...x, licensePhotoUrl: x.licensePhotoUrl ? privateFiles.viewUrl(x.licensePhotoUrl) : null, photos: { outside: ((x.photos || {}).outside || []).map(privateFiles.viewUrl), inside: ((x.photos || {}).inside || []).map(privateFiles.viewUrl) } } : null);
const requestDto = (r) => ({
  id: Number(r.id), kind: r.kind, status: r.status, changed: r.changed || [],
  requested: r.kind === 'verification' ? lockedView(r.requested) : r.requested, previous: r.kind === 'verification' ? lockedView(r.previous) : r.previous,
  createdAt: r.created_at, updatedAt: r.updated_at, decidedAt: r.decided_at, decidedBy: r.decided_by_email || null, reason: r.reason || null,
});

async function saveForSupplier(supplierId, value, userId = null) {
  const { v, photos, sup } = await load(supplierId);
  if (!sup || sup.verification_status !== 'verified' || !v) return applyVerification(supplierId, value);      // not approved yet: saved as it is
  const current = rowToValue(v, photos);
  // approved photos stay: the new ones are added after them
  for (const kind of PHOTO_KINDS) {
    const have = new Set(current.photos[kind].map(keyOf));
    const merged = [...current.photos[kind], ...value.photos[kind].filter((u) => !have.has(keyOf(u)))];
    if (merged.length > MAX_PHOTOS_PER_KIND) throw new VerificationError(`At most ${MAX_PHOTOS_PER_KIND} photos of each kind (approved photos cannot be removed)`);
    value = { ...value, photos: { ...value.photos, [kind]: merged } };
  }
  if (value.licenseExpiresOn && value.licenseExpiresOn < license.today() && value.licenseExpiresOn !== current.licenseExpiresOn) throw new VerificationError('This license has already expired: upload the new license and enter its expiry date');
  const changed = lockedChanges(current, value);
  // the free part (contact, business details) is saved now; the locked part stays as approved
  await applyVerification(supplierId, { ...value, ...pickLocked(current) });
  if (!changed.length) {
    await db.query("UPDATE supplier_change_requests SET status = 'cancelled', decided_at = now(), updated_at = now(), reason = 'Back to the approved values' WHERE supplier_id = $1 AND kind = 'verification' AND status = 'pending'", [supplierId]);
    return getForSupplier(supplierId);
  }
  const requested = pickLocked({ ...value, licensePhotoUrl: privateFiles.makePrivate(value.licensePhotoUrl) });
  const { rows } = await db.query(
    `INSERT INTO supplier_change_requests (supplier_id, kind, requested, previous, changed, requested_by) VALUES ($1, 'verification', $2, $3, $4, $5)
     ON CONFLICT (supplier_id, kind) WHERE status = 'pending' DO UPDATE SET requested = $2, previous = $3, changed = $4, requested_by = $5, updated_at = now()
     RETURNING id, (xmax = 0) AS inserted`, [supplierId, JSON.stringify(requested), JSON.stringify(pickLocked(current)), changed, userId ? String(userId) : null]);
  if (rows[0] && rows[0].inserted) {
    const notify = require('../supplierChanges/notify');
    const frozenForLicense = Boolean(sup.frozen_at && !sup.frozen_by && v.license_frozen_for) && (changed.includes('licenseExpiresOn') || changed.includes('licenseNoExpiry'));
    const items = notify.itemList(changed, 'en');
    await notify.tellAdmins(supplierId, `${sup.name} asked to change its documents`, `${sup.name} asked to change: ${items}.${frozenForLicense ? ' It is frozen for an expired license: approving the new license unfreezes it.' : ''} The approved documents stay in force until you approve or reject it in Suppliers.`,
      `طلب ${sup.name} تعديل وثائقه`, `طلب ${sup.name} تعديل: ${notify.itemList(changed, 'ar')}. تبقى الوثائق المعتمدة سارية حتى توافق أو ترفض من صفحة الموردين.`);
  }
  return getForSupplier(supplierId);
}

// The supplier cancels its own waiting change
async function cancelForSupplier(supplierId) {
  await db.query("UPDATE supplier_change_requests SET status = 'cancelled', decided_at = now(), updated_at = now(), reason = 'Cancelled by the supplier' WHERE supplier_id = $1 AND kind = 'verification' AND status = 'pending'", [supplierId]);
  return getForSupplier(supplierId);
}

// The lock, the waiting change and the last decision, for the supplier's page
async function lockInfo(supplierId, sup) {
  const locked = Boolean(sup && sup.verification_status === 'verified');
  const { rows } = await db.query(
    `SELECT * FROM supplier_change_requests WHERE supplier_id = $1 AND kind = 'verification' AND (status = 'pending' OR (status IN ('approved', 'rejected') AND decided_at > now() - interval '30 days'))
     ORDER BY (status = 'pending') DESC, COALESCE(decided_at, created_at) DESC LIMIT 1`, [supplierId]);
  const r = rows[0];
  return { locked, pendingChange: r && r.status === 'pending' ? requestDto(r) : null, lastDecision: r && r.status !== 'pending' ? { status: r.status, reason: r.reason, decidedAt: r.decided_at, changed: r.changed } : null };
}

// An admin approves or rejects a verification change (the routes are in supplierChanges/routes.js)
async function decideVerificationChange(requestId, approve, admin, reason = null) {
  const { rows } = await db.query("SELECT * FROM supplier_change_requests WHERE id = $1 AND kind = 'verification'", [requestId]);
  const r = rows[0];
  if (!r) throw Object.assign(new VerificationError('Request not found'), { statusCode: 404 });
  if (r.status !== 'pending') throw Object.assign(new VerificationError(`This request was already ${r.status}.`), { statusCode: 409 });
  if (!approve) {
    const why = text(reason, 1000);
    if (!why) throw new VerificationError('Write why it is not accepted (the supplier reads it).');
    await db.query("UPDATE supplier_change_requests SET status = 'rejected', decided_at = now(), decided_by = $2, decided_by_email = $3, reason = $4, updated_at = now() WHERE id = $1 AND status = 'pending'", [requestId, admin.id, admin.email || null, why]);
    require('../supplierChanges/notify').tellSupplier(r.supplier_id, 'verification_rejected', { changed: r.changed, reason: why });
    return { supplierId: r.supplier_id, status: 'rejected', changed: r.changed };
  }
  const claim = await db.query("UPDATE supplier_change_requests SET status = 'approved', decided_at = now(), decided_by = $2, decided_by_email = $3, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id", [requestId, admin.id, admin.email || null]);
  if (!claim.rows.length) throw Object.assign(new VerificationError('This request was already decided.'), { statusCode: 409 });
  const { v, photos, sup } = await load(r.supplier_id);
  const before = rowToValue(v, photos);
  const req = r.requested || {};
  const { rows: was } = await db.query('SELECT item FROM supplier_verification_checks WHERE supplier_id = $1', [r.supplier_id]);
  try {
    // the request's own date was checked when it was sent; the approval keeps it even if that day has come since
    await applyVerification(r.supplier_id, { ...before, ...req, photos: { outside: (req.photos || {}).outside || before.photos.outside, inside: (req.photos || {}).inside || before.photos.inside }, licenseExpiresOn: req.licenseNoExpiry ? null : (req.licenseExpiresOn || null) }, { byAdmin: true });
  } catch (err) {
    await db.query("UPDATE supplier_change_requests SET status = 'pending', decided_at = NULL, decided_by = NULL, decided_by_email = NULL WHERE id = $1", [requestId]);
    throw err;
  }
  // the admin has just looked at what changed: the items it unticked are ticked again by this admin (those that were ticked before)
  const reTick = [...new Set((r.changed || []).map((k) => ITEM_OF[k]).filter(Boolean))].filter((i) => was.some((w) => w.item === i));
  if ((r.changed || []).includes('photos')) for (const k of ['outsidePhotos', 'insidePhotos']) if (was.some((w) => w.item === k)) reTick.push(k);
  for (const item of reTick) await db.query('INSERT INTO supplier_verification_checks (supplier_id, item, checked_by) VALUES ($1, $2, $3) ON CONFLICT (supplier_id, item) DO UPDATE SET checked_by = $3, checked_at = now()', [r.supplier_id, item, String(admin.id)]);
  // frozen automatically for an expired license, and the approved license is valid: the store opens again
  let unfrozen = false;
  const newDateOk = req.licenseNoExpiry || (req.licenseExpiresOn && req.licenseExpiresOn >= license.today());
  if (sup && sup.frozen_at && !sup.frozen_by && v && v.license_frozen_for && newDateOk && ((r.changed || []).includes('licenseExpiresOn') || (r.changed || []).includes('licenseNoExpiry'))) {
    const client = await db.getPool().connect();
    try {
      await client.query('BEGIN');
      const up = await client.query('UPDATE suppliers SET frozen_at = NULL, frozen_reason = NULL, frozen_by = NULL WHERE id = $1 AND frozen_at IS NOT NULL AND frozen_by IS NULL RETURNING verification_status', [r.supplier_id]);
      if (up.rows.length) {
        if (up.rows[0].verification_status === 'verified') await client.query(`UPDATE products SET status = 'active', hidden_by_freeze = false WHERE supplier_id = $1 AND hidden_by_freeze AND status = 'inactive' AND deleted_at IS NULL`, [r.supplier_id]);
        await client.query('UPDATE products SET hidden_by_freeze = false WHERE supplier_id = $1 AND hidden_by_freeze', [r.supplier_id]);
        unfrozen = true;
      }
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK').catch(() => {}); console.error('[supplierLock] unfreeze after the new license failed (non-fatal):', err.message); }
    finally { client.release(); }
  }
  require('../supplierChanges/notify').tellSupplier(r.supplier_id, 'verification_approved', { changed: r.changed });
  return { supplierId: r.supplier_id, status: 'approved', changed: r.changed, unfrozen };
}

// The admin's view: everything, with the checklist, the notes and the trust level.
async function getForAdmin(supplierId) {
  const { v, photos, sup } = await load(supplierId);
  const { rows: checks } = await db.query(
    `SELECT c.item, c.checked_at, u.email AS checked_by_email FROM supplier_verification_checks c LEFT JOIN users u ON u.id::text = c.checked_by WHERE c.supplier_id = $1`, [supplierId]);
  const checked = checks.map((c) => c.item);
  return {
    ...toDto(v, photos, sup),
    checks: Object.fromEntries(CHECK_ITEMS.map((i) => { const c = checks.find((x) => x.item === i); return [i, c ? { checkedAt: c.checked_at, checkedBy: c.checked_by_email || null } : null]; })),
    trust: trustOf(checked, v ? v.premises_type : null),
    adminNotes: v ? v.admin_notes : null,
    adminNotesUpdatedAt: v ? v.admin_notes_updated_at : null,
    locked: Boolean(sup && sup.verification_status === 'verified'),      // patch-supplier-lock
  };
}

async function setCheck(supplierId, item, checked, adminId) {
  if (!CHECK_ITEMS.includes(item)) throw new VerificationError(`item must be one of ${CHECK_ITEMS.join(', ')}`);
  if (checked) await db.query('INSERT INTO supplier_verification_checks (supplier_id, item, checked_by) VALUES ($1, $2, $3) ON CONFLICT (supplier_id, item) DO UPDATE SET checked_by = $3, checked_at = now()', [supplierId, item, adminId ? String(adminId) : null]);
  else await db.query('DELETE FROM supplier_verification_checks WHERE supplier_id = $1 AND item = $2', [supplierId, item]);
  return getForAdmin(supplierId);
}

async function saveNotes(supplierId, notes, adminId) {
  const value = text(notes, 4000);
  await db.query(
    `INSERT INTO supplier_verification (supplier_id, admin_notes, admin_notes_updated_at, admin_notes_updated_by) VALUES ($1, $2, now(), $3)
     ON CONFLICT (supplier_id) DO UPDATE SET admin_notes = $2, admin_notes_updated_at = now(), admin_notes_updated_by = $3`, [supplierId, value, adminId ? String(adminId) : null]);
  return getForAdmin(supplierId);
}

// For the Suppliers list: per supplier, how many required items were sent and the trust level. Map(supplierId -> summary).
async function summaries(onlySupplierId = null) {      // patch-supplier-signup: one supplier (its application banner), or all
  const { rows } = await db.query(
    `SELECT s.id, v.premises_type, v.license_photo_url, v.credit_code, v.latitude, v.address_text,
       s.frozen_at, v.license_expires_on, v.license_no_expiry, v.license_frozen_for,
       (SELECT COUNT(*)::int FROM supplier_change_requests r WHERE r.supplier_id = s.id AND r.status = 'pending') AS pending_changes,
       EXISTS (SELECT 1 FROM supplier_change_requests r WHERE r.supplier_id = s.id AND r.kind = 'verification' AND r.status = 'pending' AND r.changed && ARRAY['licenseExpiresOn', 'licenseNoExpiry']) AS license_review,
       (SELECT COUNT(*)::int FROM supplier_verification_photos p WHERE p.supplier_id = s.id AND p.kind = 'outside') AS outside_n,
       (SELECT COUNT(*)::int FROM supplier_verification_photos p WHERE p.supplier_id = s.id AND p.kind = 'inside') AS inside_n,
       ARRAY(SELECT c.item FROM supplier_verification_checks c WHERE c.supplier_id = s.id) AS checked
     FROM suppliers s LEFT JOIN supplier_verification v ON v.supplier_id = s.id
     WHERE $1::text IS NULL OR s.id = $1`, [onlySupplierId]);
  const out = new Map();
  for (const r of rows) {
    const s = sentItems(r, { outside: new Array(r.outside_n).fill(1), inside: new Array(r.inside_n).fill(1) });
    out.set(r.id, { sent: s.sent, required: s.required, missing: s.missing, trust: trustOf(r.checked || [], r.premises_type),
      license: { ...(r.license_expires_on || r.license_no_expiry ? license.licenseState(r, r) : { ...license.licenseState(null), status: r.license_photo_url ? 'no_date' : 'none' }), review: Boolean(r.license_review) },      // patch-supplier-lock: review = a new license date waits for Leap
      pendingChanges: r.pending_changes || 0 });      // patch-license-expiry: no_date = a license photo without its expiry date (suppliers from before)
  }
  return out;
}

module.exports = { CHECK_ITEMS, REQUIRED, VerificationError, creditCodeCheck, validate, getForSupplier, saveForSupplier, getForAdmin, setCheck, saveNotes, summaries,
  applyVerification, cancelForSupplier, decideVerificationChange, requestDto, rowToValue, load };      // patch-supplier-lock
