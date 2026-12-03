// patch-photo-progress: "Delivered partially · 1 of 2" while some of an order's parts (each supplier's parcel) have arrived and others have not.
// Cancelled parts are not counted; an order with a return open, cancelled or waiting for payment keeps its own status.
export function partialDelivery(o: { displayStatus?: string; partsDelivered?: number; partsTotal?: number }): { done: number; of: number } | null {
  const done = Number(o.partsDelivered || 0);
  const of = Number(o.partsTotal || 0);
  if (!(done > 0 && done < of)) return null;
  if (["cancelled", "returns", "to_pay", "delivered"].includes(String(o.displayStatus))) return null;
  return { done, of };
}

export function partialLabel(lang: string, p: { done: number; of: number }): string {
  return lang === "ar" ? `تم التوصيل جزئيًا · ${p.done} من ${p.of}` : `Delivered partially · ${p.done} of ${p.of}`;
}
