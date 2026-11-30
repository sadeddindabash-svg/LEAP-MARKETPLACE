// patch-supplier-currency: the supplier's own currency (CNY, SAR or TRY; migration 167). Every amount and price label in the portal is in it.
// A CNY supplier sees exactly what they saw before (¥ / RMB / 人民币); a SAR or TRY supplier sees their currency in the same places.
let current = "CNY";
const SYMBOL = { CNY: "¥", SAR: "SAR ", TRY: "₺" };
export function setMoneyCurrency(code) { current = SYMBOL[code] ? code : "CNY"; }
export const moneyCurrency = () => current;
export const moneySymbol = (code = current) => SYMBOL[code] || "¥";
// A text written for RMB, for the supplier's currency ("Price (¥ RMB)" -> "Price (SAR)", "¥5" -> "₺5"). RMB: unchanged.
export function fixMoneyText(s) {
  if (current === "CNY" || typeof s !== "string" || !/[¥]|RMB|人民币/.test(s)) return s;
  const code = current;
  return s
    .replace(/¥\s?(RMB|人民币)/g, code).replace(/(RMB|人民币)\s?\(¥\)/g, code).replace(/（¥\s?人民币）/g, `（${code}）`)
    .replace(/RMB|人民币/g, code).replace(/¥\s?/g, SYMBOL[code]);
}
// The same for a whole text object (the portal's STRINGS): strings and text functions.
export function fixMoneyDeep(v, seen = new Map()) {
  if (current === "CNY") return v;
  if (typeof v === "string") return fixMoneyText(v);
  if (typeof v === "function") return (...a) => { const out = v(...a); return typeof out === "string" ? fixMoneyText(out) : out; };
  if (Array.isArray(v)) return v.map((x) => fixMoneyDeep(x, seen));
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    if (seen.has(v)) return seen.get(v);
    const out = {}; seen.set(v, out);
    for (const k of Object.keys(v)) out[k] = fixMoneyDeep(v[k], seen);
    return out;
  }
  return v;
}
