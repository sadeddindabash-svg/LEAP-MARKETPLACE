// patch-sell-rules: where suppliers sell (Delivery Rules > Where suppliers sell). A rule = a supplier country -> the buyer countries its
// suppliers' products are shown and sold to. A buyer in another country: the product is not shown (lists), its page says "Not delivered to
// <country>", and in the basket it stays greyed instead of disappearing. A supplier country with no rule sells as before.
// The price is still worked out as before (the China route, Local sales, Saudi -> Gulf); a chosen country that has no price yet on that route
// (e.g. Saudi -> Jordan without Jordan's courier prices) shows "Not delivered" until its prices are set.
const db = require('../../../db/pool');
const { nameForIsoCode, isoCodeForName } = require('../shared/countries');

let cache = { at: 0, rules: null };
async function loadSellRules({ fresh = false } = {}) {
  if (!fresh && cache.rules && Date.now() - cache.at < 30 * 1000) return cache.rules;
  try {
    const { rows } = await db.query('SELECT from_country, to_isos, sort, updated_at FROM supplier_sell_rules ORDER BY sort, from_country');
    cache = { at: Date.now(), rules: rows.map((r) => ({ fromCountry: r.from_country, toIsos: r.to_isos || [], updatedAt: r.updated_at })) };
  } catch { cache = { at: Date.now(), rules: [] }; }      // before the migration: no rules
  return cache.rules;
}
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
  || (isoCodeForName(a) && isoCodeForName(a) === isoCodeForName(b));

/** The buyer countries a supplier country sells to (ISO codes), or null when it has no rule (it sells as before). */
async function sellsTo(fromCountry) {
  if (!fromCountry) return null;
  const rule = (await loadSellRules()).find((r) => same(r.fromCountry, fromCountry));
  return rule ? rule.toIsos : null;
}

class SellRulesError extends Error {}
function validate(body) {
  const list = Array.isArray(body && body.rules) ? body.rules : null;
  if (!list) throw new SellRulesError('rules must be a list.');
  if (list.length > 100) throw new SellRulesError('At most 100 rules.');
  const seen = new Set();
  return list.map((r, i) => {
    const from = String((r && r.fromCountry) || '').trim();
    const iso = isoCodeForName(from);
    if (!iso) throw new SellRulesError(`Rule ${i + 1}: choose the supplier country.`);
    const name = nameForIsoCode(iso);
    if (seen.has(iso)) throw new SellRulesError(`Rule ${i + 1}: ${name} already has a rule.`);
    seen.add(iso);
    const to = [...new Set((Array.isArray(r.toIsos) ? r.toIsos : []).map((x) => String(x || '').trim().toUpperCase()))];
    if (!to.length) throw new SellRulesError(`Rule ${i + 1}: choose at least one buyer country.`);
    const bad = to.filter((x) => !nameForIsoCode(x));
    if (bad.length) throw new SellRulesError(`Rule ${i + 1}: unknown country code ${bad[0]}.`);
    return { fromCountry: name, toIsos: to, sort: i };
  });
}
async function saveSellRules(body, by) {
  const rules = validate(body);
  const client = await db.getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM supplier_sell_rules');
    for (const r of rules) {
      await client.query('INSERT INTO supplier_sell_rules (from_country, to_isos, sort, updated_by) VALUES ($1, $2, $3, $4)', [r.fromCountry, r.toIsos, r.sort, by || null]);
    }
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  cache = { at: 0, rules: null };
  return loadSellRules({ fresh: true });
}

module.exports = { loadSellRules, sellsTo, saveSellRules, validate, SellRulesError, _forTests: { reset: () => { cache = { at: 0, rules: null }; } } };
