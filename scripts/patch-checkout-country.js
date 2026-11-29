#!/usr/bin/env node
/**
 * Checkout: the prices follow the DELIVERY ADDRESS picked. Before, the checkout kept the prices held for the buyer's default address (e.g. Saudi
 * Arabia) when another address (Jordan) was picked, and the order was saved at those held prices: a Jordan delivery charged Saudi shipping.
 *  - The checkout summary shows the prices for the country of the address picked (or typed), the same the order is saved at.
 *  - Prices held at checkout remember their country (migration 161); they are only shown for, and only used by an order to, that country.
 *    Back to the first address: the held prices again.
 *  - The basket and the rest of the site are not changed. Run after patch-price-country-4.
 *   node scripts/patch-checkout-country.js            dry run
 *   node scripts/patch-checkout-country.js --write    applies it
 */
const DATA = {"created": [{"file": "services/api/db/migrations/161_cart_lock_country.sql", "what": "migration 161: the country checkout prices were held for", "text": "-- patch-checkout-country: the country the checkout prices were held for (the delivery address when checkout opened). Prices held for one country\n-- are never shown for, nor charged to, an order delivered to another country.\nALTER TABLE carts ADD COLUMN IF NOT EXISTS checkout_lock_country TEXT;\n"}], "replaced": [], "anchored": [{"file": "services/api/src/modules/deliveryEstimate/engine.js", "what": "a country asked for on a GET (checkout address) comes first", "done": "patch-checkout-country", "pairs": [["  // patch-price-country: the storefront builds its pages for the visitor's country (?country=JO, from the visitor's leap_country cookie). Only on a GET:\n  // it changes the prices SHOWN, never what an order costs (an order is placed with a POST and priced from its delivery address).\n  const asked = req.method === 'GET' && req.query && typeof req.query.country === 'string' ? req.query.country.toUpperCase() : '';\n  if (/^[A-Z]{2}$/.test(asked) && nameForIsoCode(asked)) return asked;\n", "", false], ["async function resolveDestinationIsoCode(req) {\n  if (req.user?.sub) {", "async function resolveDestinationIsoCode(req) {\n  // patch-price-country: a country asked for on a GET (?country=JO or ?country=Jordan): the storefront's pages (the visitor's country) and the\n  // checkout (patch-checkout-country: the country of the delivery address the buyer picked). It changes the prices SHOWN, never what an order\n  // costs (an order is placed with a POST and priced from its delivery address).\n  const askedRaw = req.method === 'GET' && req.query && typeof req.query.country === 'string' ? req.query.country.trim() : '';\n  if (askedRaw) {\n    const asked = /^[A-Za-z]{2}$/.test(askedRaw) && nameForIsoCode(askedRaw.toUpperCase()) ? askedRaw.toUpperCase() : isoCodeForName(askedRaw);\n    if (asked) return asked;\n  }\n  if (req.user?.sub) {", false]]}, {"file": "services/api/src/modules/cart/routes.js", "what": "held prices are only for the country they were held for", "done": "patch-checkout-country", "pairs": [["const discountHold = require('../discountHold/rules');      // Pricing > Discount rules > Rules: how a discount price is held (migration 143)\n", "const discountHold = require('../discountHold/rules');      // Pricing > Discount rules > Rules: how a discount price is held (migration 143)\nconst { currentDestinationIsoCode } = require('../shared/requestContext');      // patch-checkout-country\n", false], ["  const { rows: cartRows } = await db.query('SELECT buyer_id, applied_promo_code, checkout_locked_at FROM carts WHERE id = $1', [cartId]);\n  let buyerId", "  const { rows: cartRows } = await db.query('SELECT buyer_id, applied_promo_code, checkout_locked_at, checkout_lock_country FROM carts WHERE id = $1', [cartId]);\n  let buyerId", false], ["  const lockActive = discountHold.isLockActive(checkoutLockedAt, holdRules);\n  const lockExpiresAt", "  // patch-checkout-country: prices held for one country (the delivery address when checkout opened) are not shown for another: a buyer who picks\n  // a delivery address in another country sees that country's prices (live, not held)\n  const lockCountry = cartRows[0]?.checkout_lock_country || null;\n  const viewCountry = lockCountry ? await currentDestinationIsoCode().catch(() => null) : null;\n  const lockActive = discountHold.isLockActive(checkoutLockedAt, holdRules) && !(lockCountry && viewCountry && lockCountry !== viewCountry);\n  const lockExpiresAt", false], ["      await db.query('UPDATE carts SET checkout_locked_at = now() WHERE id = $1', [req.params.cartId]);", "      // patch-checkout-country: the country the prices were held for\n      const lockCountry = await currentDestinationIsoCode().catch(() => null);\n      await db.query('UPDATE carts SET checkout_locked_at = now(), checkout_lock_country = $2 WHERE id = $1', [req.params.cartId, lockCountry || null]);", false]]}, {"file": "services/api/src/modules/discountHold/rules.js", "what": "an order to another country is not priced from held prices", "done": "patch-checkout-country", "pairs": [["async function heldPricesForOrder(client, { cartId, userId, items, liveUnitPrices }) {", "async function heldPricesForOrder(client, { cartId, userId, items, liveUnitPrices, destinationIsoCode = null }) {", false], ["      const { rows } = await client.query('SELECT id, buyer_id, checkout_locked_at FROM carts WHERE id = $1', [cartId]);", "      const { rows } = await client.query('SELECT id, buyer_id, checkout_locked_at, checkout_lock_country FROM carts WHERE id = $1', [cartId]);", false], ["      const { rows } = await client.query('SELECT id, buyer_id, checkout_locked_at FROM carts WHERE buyer_id = $1 AND merged_into IS NULL ORDER BY checkout_locked_at DESC NULLS LAST, created_at DESC LIMIT 1', [userId]);", "      const { rows } = await client.query('SELECT id, buyer_id, checkout_locked_at, checkout_lock_country FROM carts WHERE buyer_id = $1 AND merged_into IS NULL ORDER BY checkout_locked_at DESC NULLS LAST, created_at DESC LIMIT 1', [userId]);", false], ["    if (!cart || !isLockActive(cart.checkout_locked_at, rules)) return out;\n", "    if (!cart || !isLockActive(cart.checkout_locked_at, rules)) return out;\n    // patch-checkout-country: prices held for another country never price an order delivered elsewhere (its live prices for its own country are used)\n    if (destinationIsoCode && cart.checkout_lock_country && String(cart.checkout_lock_country) !== String(destinationIsoCode)) return out;\n", false]]}, {"file": "services/api/src/modules/order/routes.js", "what": "the order passes its delivery country", "done": "patch-checkout-country", "pairs": [["    const heldPrices = await discountHold.heldPricesForOrder(client, { cartId: req.body?.cartId, userId, items, liveUnitPrices });", "    const heldPrices = await discountHold.heldPricesForOrder(client, { cartId: req.body?.cartId, userId, items, liveUnitPrices, destinationIsoCode: orderDestinationIso || null });      // patch-checkout-country", false]]}, {"file": "apps/web-storefront/lib/api.ts", "what": "the cart calls can carry the country", "done": "patch-checkout-country", "pairs": [["export interface CartCallOptions { token?: string | null; lang?: Lang }", "export interface CartCallOptions { token?: string | null; lang?: Lang; /** patch-checkout-country: the country of the delivery address picked at checkout (its prices are shown). */ country?: string | null }", false], ["  const url = `${API_BASE_URL}/cart${path}${who.lang === \"ar\" ? `${path.includes(\"?\") ? \"&\" : \"?\"}lang=ar` : \"\"}`;", "  const extra = [who.lang === \"ar\" ? \"lang=ar\" : \"\", who.country ? `country=${encodeURIComponent(who.country)}` : \"\"].filter(Boolean).join(\"&\");\n  const url = `${API_BASE_URL}/cart${path}${extra ? `${path.includes(\"?\") ? \"&\" : \"?\"}${extra}` : \"\"}`;", false]]}, {"file": "apps/web-storefront/components/CartProvider.tsx", "what": "setPriceCountry", "done": "patch-checkout-country", "pairs": [["  mergeNotice: CartMerge | null;\n  dismissMergeNotice: () => void;\n}", "  mergeNotice: CartMerge | null;\n  dismissMergeNotice: () => void;\n  /** patch-checkout-country: the checkout tells the basket the country of the delivery address picked, so the prices shown are that country's (null: the buyer's usual country). */\n  setPriceCountry: (country: string | null) => void;\n}", false], ["  const [mergeNotice, setMergeNotice] = useState<CartMerge | null>(null);\n", "  const [mergeNotice, setMergeNotice] = useState<CartMerge | null>(null);\n  const [priceCountry, setPriceCountry] = useState<string | null>(null);      // patch-checkout-country\n", false], ["    fetchCart(cartId, { token: getAuthToken(), lang })", "    fetchCart(cartId, { token: getAuthToken(), lang, country: priceCountry })", false], ["  }, [cartId, userId, lang]);", "  }, [cartId, userId, lang, priceCountry]);", false], ["  const who = useCallback(() => ({ token: getAuthToken(), lang }), [lang]);", "  const who = useCallback(() => ({ token: getAuthToken(), lang, country: priceCountry }), [lang, priceCountry]);", false], ["      addItem, updateQuantity, removeItem, addFromQuotation, lockPrices, applyPromo, refreshCart, clearAfterOrder, mergeNotice, dismissMergeNotice,\n", "      addItem, updateQuantity, removeItem, addFromQuotation, lockPrices, applyPromo, refreshCart, clearAfterOrder, mergeNotice, dismissMergeNotice, setPriceCountry,\n", false], ["  }, [cart, isLoading, error, addItem, updateQuantity, removeItem, addFromQuotation, lockPrices, applyPromo, refreshCart, clearAfterOrder, mergeNotice, dismissMergeNotice, liveUnselected, toggleSelected, setAllSelected]);", "  }, [cart, isLoading, error, addItem, updateQuantity, removeItem, addFromQuotation, lockPrices, applyPromo, refreshCart, clearAfterOrder, mergeNotice, dismissMergeNotice, liveUnselected, toggleSelected, setAllSelected]);      // setPriceCountry never changes", false]]}, {"file": "apps/web-storefront/app/checkout/page.tsx", "what": "the summary follows the delivery address picked", "done": "patch-checkout-country", "pairs": [["  const { selected: cart, cart: wholeCart, isLoading, selectedSummary: summary, lockPrices, applyPromo, clearAfterOrder } = useCart();", "  const { selected: cart, cart: wholeCart, isLoading, selectedSummary: summary, lockPrices, applyPromo, clearAfterOrder, setPriceCountry } = useCart();", false], ["  const methods = country && methodsFor?.country === country ? methodsFor.methods : null;", "  // patch-checkout-country: the summary shows the prices for the country of the address picked (Saudi Arabia, Jordan...), the same the order is saved at;\n  // leaving the checkout gives the basket back its usual country\n  useEffect(() => { setPriceCountry(country || null); }, [country, setPriceCountry]);\n  useEffect(() => () => setPriceCountry(null), [setPriceCountry]);\n  const methods = country && methodsFor?.country === country ? methodsFor.methods : null;", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-checkout-country`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\web-storefront, npm run build (it must pass), cd ..\\.., push and deploy as usual (deploy.sh runs migration 161).");
