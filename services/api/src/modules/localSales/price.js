// patch-local-sales: the price of a local sale (supplier and buyer in the same country), in that country's money (Financial > Pricing > Local sales):
//   supplier's price (typed WITH VAT) + LEAP commission % of it + local delivery (weight band of the parcel; free from an amount)
//   + card payment fee % of that sum (+ VAT % on LEAP's part: commission, delivery and card fee), rounded UP to 0.5 or 1.
// Prices inside LEAP stay in US dollars (orders, payments, receipts), so the total is also given in dollars at the store's rate for that money.

/** The delivery price for a parcel of `kg` (the greater of its weight and its size weight). */
function deliveryFor(rule, kg) {
  const bands = rule.bands;
  for (const b of bands) if (kg <= b.maxKg + 1e-9) return b.price;
  const lastBand = bands[bands.length - 1];
  return lastBand.price + Math.ceil(kg - lastBand.maxKg - 1e-9) * rule.perKg;
}

const r4 = (n) => Math.round(n * 10000) / 10000;

/** { total, lines: [{ step, kind, amount }], supplierAmount } in the rule's currency. `supplierAmount` is already in that currency. */
function localPrice(rule, { supplierAmount, chargeableKg }) {
  const s = supplierAmount;
  const commission = s * rule.commissionPct / 100;
  // patch-gulf-courier: delivery inside the country is in the supplier's price, the buyer pays no delivery fee (the bands are no longer used)
  const free = true;
  const delivery = 0;
  const payFee = (s + commission + delivery) * rule.payFeePct / 100;
  const vat = rule.vatOnLeap ? (commission + delivery + payFee) * rule.vatPct / 100 : 0;
  let total = s + commission + delivery + payFee + vat;
  const unrounded = total;
  if (rule.roundStep > 0) total = Math.ceil(total / rule.roundStep - 1e-9) * rule.roundStep;
  const lines = [
    { step: `Supplier price (${rule.currency}, with ${rule.vatPct}% VAT)`, kind: 'supplier', amount: r4(s) },
    { step: `LEAP commission ${rule.commissionPct}%`, kind: 'percentage', amount: r4(commission) },
    { step: free ? "Local delivery (in the supplier's price)" : `Local delivery (${Number(chargeableKg.toFixed(3))} kg)`, kind: 'shipping', amount: r4(delivery) },
    { step: `Card payment fee ${rule.payFeePct}%`, kind: 'percentage', amount: r4(payFee) },
  ];
  if (rule.vatOnLeap) lines.push({ step: `VAT ${rule.vatPct}% on LEAP's part`, kind: 'percentage', amount: r4(vat) });
  if (total - unrounded > 1e-9) lines.push({ step: `Rounded up to ${rule.roundStep} ${rule.currency}`, kind: 'flat', amount: r4(total - unrounded) });
  return { total: r4(total), lines, supplierAmount: r4(s), delivery: r4(delivery), commission: r4(commission) };
}

module.exports = { localPrice, deliveryFor };
