// The weight and package size the ADMIN sets for a PART (the sub-category, e.g. "Front Brake Disc" under "Brake System"; backend migration 104). The shipping cost
// of every product with that part uses them automatically, so the supplier enters none of them. A part that has none yet (null) is the old case: the supplier
// still enters the product's own.

// { weightKg, lengthCm, widthCm, heightCm } when the part has a complete set, else null.
export function partShippingOf(part) {
  if (!part) return null;
  const { weightKg, lengthCm, widthCm, heightCm } = part;
  if ([weightKg, lengthCm, widthCm, heightCm].some((v) => v === null || v === undefined)) return null;
  return { weightKg, lengthCm, widthCm, heightCm };
}

// patch-addform-layout: the part with this English name (capitals and extra spaces ignored, as the server matches it).
export function findPartByName(parts, name) {
  const key = String(name || "").trim().toLowerCase();
  if (!key || !Array.isArray(parts)) return undefined;
  return parts.find((p) => String(p?.nameEn || "").trim().toLowerCase() === key);
}

// The values the part HAS (a missing one is null), with complete: true when all four are set. null when the part has none at all.
export function partShippingPartial(part) {
  if (!part) return null;
  const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const s = { weightKg: num(part.weightKg ?? part.weight_kg), lengthCm: num(part.lengthCm ?? part.length_cm), widthCm: num(part.widthCm ?? part.width_cm), heightCm: num(part.heightCm ?? part.height_cm) };
  const have = Object.values(s).filter((v) => v !== null).length;
  if (have === 0) return null;
  return { ...s, complete: have === 4 };
}
