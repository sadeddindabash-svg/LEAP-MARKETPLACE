// patch-product-side-boxes: the two navy boxes in the side spaces of a product page (wide screens only).
// "Recently viewed" is kept in the buyer's own browser (localStorage): nothing about it is sent to the shop except the ids, to get today's prices.
import type { Lang } from "@/lib/i18n";
import type { ProductSummary } from "@/lib/api";

const KEY = "leap_recent_v1";
const KEEP = 20;
/** The boxes show from this width (patch-side-boxes-1280: was 1680). Between 1280 and about 1510 px the page is made a little narrower for them
 * (app/products/[id]/page.tsx); wider, the page is its full 1152 px and the boxes sit in the free space. */
export const SIDE_RAILS_MEDIA = "(min-width: 1280px)";

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, KEEP) : [];
  } catch { return []; }
}
/** Put this part first in the list (once). */
export function rememberViewed(id: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...read().filter((x) => x !== id)].slice(0, KEEP))); } catch { /* private mode: nothing kept */ }
}
/** The last parts opened, newest first, without this one. */
export function recentIds(exclude: string, n = 6): string[] {
  return read().filter((x) => x !== exclude).slice(0, n);
}
export function clearRecent(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing */ }
}

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
function cookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function query(lang: Lang, extra: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  const country = cookie("leap_country");      // the same country as the prices on the page (patch-price-country)
  if (country && /^[A-Z]{2}$/.test(country)) q.set("country", country);
  if (lang === "ar") q.set("lang", "ar");
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  return q.toString();
}

export async function fetchRecent(ids: string[], lang: Lang): Promise<ProductSummary[]> {
  if (!ids.length) return [];
  try {
    const res = await fetch(`${API}/catalog/products/by-ids?${query(lang, { ids: ids.join(",") })}`);
    return res.ok ? ((await res.json()) as ProductSummary[]) : [];
  } catch { return []; }
}

export type ForCar = { car: string | null; generationId: string | null; mine: boolean; items: ProductSummary[] };
export async function fetchForCar(id: string, lang: Lang, car: { generationId?: string | null; year?: number | null } | null, exclude: string[]): Promise<ForCar | null> {
  try {
    const res = await fetch(`${API}/catalog/products/${encodeURIComponent(id)}/for-car?${query(lang, {
      myGenerationId: car?.generationId ?? undefined, myYear: car?.year ? String(car.year) : undefined, exclude: exclude.slice(0, 50).join(",") || undefined,
    })}`);
    return res.ok ? ((await res.json()) as ForCar) : null;
  } catch { return null; }
}
