// patch-system-load-safe: while ONE product list is being built, the same read query with the same values is sent to the database once and its
// answer is shared (pricing parts, exchange rates, part sizes, delivery rules, the supplier: identical for every product of the list).
// Nothing outlives the request, so every answer is exactly as fresh as before. Only plain reads are remembered (never a write or a lock).
const { AsyncLocalStorage } = require('async_hooks');
const db = require('../../../db/pool');

const als = new AsyncLocalStorage();
let installed = false;
const READ = /^\s*(SELECT|WITH)\b/i;
const WRITE_OR_LOCK = /\b(INSERT|UPDATE|DELETE|MERGE|nextval|setval)\b|\bFOR\s+(SHARE|NO\s+KEY|KEY)\b|\bpg_advisory/i;      // whole words: updated_at is not UPDATE

function install() {
  if (installed) return;
  installed = true;
  const real = db.query;
  db.query = function memoQuery(text, params) {
    const store = als.getStore();
    if (!store || typeof text !== 'string' || !READ.test(text) || WRITE_OR_LOCK.test(text)) return real.apply(this, arguments);
    let key;
    try { key = text + '\u0000' + JSON.stringify(params === undefined ? [] : params); } catch (_) { return real.apply(this, arguments); }
    let hit = store.queries.get(key);
    if (!hit) {
      hit = Promise.resolve(real.call(this, text, params));
      store.queries.set(key, hit);
      hit.catch(() => store.queries.delete(key));
    }
    // every caller gets its own copy of the rows, so one cannot change what another reads
    return hit.then((r) => ({ ...r, rows: Array.isArray(r && r.rows) ? r.rows.map((x) => (x && typeof x === 'object' ? { ...x } : x)) : r && r.rows }));
  };
}

/** Runs fn with remembered reads (and a place for answers fetched in one go, e.g. discounts). */
function withQueryMemo(fn) {
  install();
  return als.run({ queries: new Map(), discounts: null }, fn);
}
function currentMemo() { return als.getStore() || null; }

module.exports = { withQueryMemo, currentMemo };
