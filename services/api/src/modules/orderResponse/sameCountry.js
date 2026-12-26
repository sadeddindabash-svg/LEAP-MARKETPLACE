// patch-part-offers: a part only ever moves to a supplier in the SAME country as the first one (automatic move, Reassign, and an offer to a
// supplier who doesn't list it). The country is stored as a name ("China", "الصين", "KSA"...): compared by its ISO code, else by the text.
const db = require('../../../db/pool');
const { isoCodeForName } = require('../shared/countries');

const countryKey = (name) => isoCodeForName(name) || String(name || '').trim().toUpperCase();
const sameCountry = (a, b) => countryKey(a) === countryKey(b);

async function countryOfSupplier(supplierId, client = db) {
  const { rows } = await client.query('SELECT country FROM suppliers WHERE id = $1', [supplierId]);
  return rows[0]?.country ?? null;
}

// throws when the new supplier is in another country (the error class is the caller's, for its own 400)
async function assertSameCountry(client, fromSupplierId, toSupplierId, ErrorClass) {
  const [a, b] = [await countryOfSupplier(fromSupplierId, client), await countryOfSupplier(toSupplierId, client)];
  if (!sameCountry(a, b)) throw new ErrorClass(`The new supplier must be in the same country as the first one (${a || 'no country'}).`);
}

module.exports = { countryKey, sameCountry, countryOfSupplier, assertSameCountry };
