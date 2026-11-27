/**
 * patch-security-baseline: a first check on everything sent to the API, before any route sees it.
 *  - refuses the keys "__proto__", "constructor" and "prototype" anywhere in the body or the address (they can change how the server's
 *    own objects behave: "prototype pollution");
 *  - refuses absurd shapes: nesting deeper than 20 levels, lists over 5,000 items, or a single text over 200,000 characters.
 * Every route still checks its own fields (types, lengths, allowed values); this only stops what no route should ever receive.
 * The database is only ever queried with parameters ($1, $2...), never by pasting text into SQL.
 */
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 20;
const MAX_ITEMS = 5000;
const MAX_TEXT = 200000;

function problem(value, depth = 0) {
  if (depth > MAX_DEPTH) return 'too deeply nested';
  if (typeof value === 'string') return value.length > MAX_TEXT ? 'a text is too long' : null;
  if (Array.isArray(value)) {
    if (value.length > MAX_ITEMS) return 'a list is too long';
    for (const v of value) { const p = problem(v, depth + 1); if (p) return p; }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (BAD_KEYS.has(key)) return `the name "${key}" is not allowed`;
      const p = problem(value[key], depth + 1);
      if (p) return p;
    }
  }
  return null;
}

function inputGuard(req, res, next) {
  const p = (req.body && typeof req.body === 'object' ? problem(req.body) : null) || (req.query ? problem(req.query) : null);
  if (p) return res.status(400).json({ error: `The request was refused: ${p}.`, code: 'bad_input' });
  next();
}

module.exports = { inputGuard, problem };
