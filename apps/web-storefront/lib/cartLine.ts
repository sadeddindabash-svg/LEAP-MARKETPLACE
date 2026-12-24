import type { CartItem } from "@/lib/api";

/** patch-cart-line-c: the grey line under a basket line's name: "GAC GS3 Emzoom / Yingsu · 2023–2026" (the years as one range), or "All cars". */
export function lineCarText(title: CartItem["fitTitle"], allCars: string): string {
  if (!title) return "";
  if (title.allCars) return allCars;
  const car = [title.brand, title.model].filter(Boolean).join(" ");
  if (!car) return "";
  const years = title.yearFrom ? (title.yearTo && title.yearTo !== title.yearFrom ? `${title.yearFrom}–${title.yearTo}` : String(title.yearFrom)) : "";
  return [car, years].filter(Boolean).join(" · ") + ((title.moreCars ?? 0) > 0 ? ` +${title.moreCars}` : "");
}
