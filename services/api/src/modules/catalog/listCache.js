/**
 * A short-lived cache for the buyer product LIST, used only for the requests that CONTINUE a list a buyer is already scrolling through (?more=1).
 *
 * Why: this endpoint builds the whole matching list (every product with its images, fitment, price, delivery estimate...) and only then cuts out the requested page,
 * so every page request used to repeat all of that work. With lazy loading a buyer asks for page after page; this makes the first of those requests do the work and the
 * next ones (from this buyer and from anyone else asking the same thing) just cut their page out of the result, for a minute.
 *  - the same key asked at the same moment shares ONE computation (a crowd does not start many);
 *  - a computation that fails is not remembered;
 *  - at most `max` lists are kept (the oldest goes first), so memory stays bounded;
 *  - results must be treated as READ ONLY by whoever gets them (the handler only slices).
 */
// patch-system-load-safe: + maxWeight / weigh (e.g. at most 200,000 products held in all, whatever the number of lists) and get(key, compute, maxAgeMs)
function createListCache({ ttlMs = 60 * 1000, max = 100, now = Date.now, maxWeight = Infinity, weigh = () => 0 } = {}) {
  const entries = new Map(); // key -> { promise } while computing, { at, value, weight } once ready
  let weight = 0;

  function drop(key) { const e = entries.get(key); if (e && e.weight) weight -= e.weight; entries.delete(key); }
  function prune() {
    while (entries.size > max || (weight > maxWeight && entries.size > 1)) {
      const oldest = entries.keys().next().value;
      drop(oldest);
    }
  }

  async function get(key, compute, maxAgeMs = ttlMs) {
    const hit = entries.get(key);
    if (hit) {
      if (hit.promise) return hit.promise;
      if (now() - hit.at < Math.min(maxAgeMs, ttlMs)) return hit.value;
      drop(key);
    }
    const promise = compute().then(
      (value) => { const w = Number(weigh(value)) || 0; drop(key); entries.set(key, { at: now(), value, weight: w }); weight += w; prune(); return value; },
      (err) => { drop(key); throw err; }      // patch-system-load-safe
    );
    entries.set(key, { promise });
    return promise;
  }

  return { get, clear: () => { entries.clear(); weight = 0; }, get size() { return entries.size; }, get weight() { return weight; } };      // patch-system-load-safe
}

module.exports = { createListCache };
