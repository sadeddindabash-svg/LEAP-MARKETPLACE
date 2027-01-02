// patch-top-selling-web: best sellers, top brands and top models of the buyer's country (services/api/src/modules/topSelling). Its own file (not
// lib/api.ts) so a page's tests that stand in for lib/api.ts need nothing new: when the shop cannot be reached, every list is simply absent.
// On the server the country is the visitor's (the leap_country cookie, app/layout.tsx) and the car the one they shop for; in the browser the
// shop sees the buyer itself. An older shop, a list switched off in the admin, or no answer: null.
import { netFetch } from "./net";
import type { Lang } from "./i18n";
import type { ProductSummary } from "./api";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000";
const REVALIDATE_SECONDS = 60;

export interface TopPart extends ProductSummary { topRank: number; topSold: number | null }
export interface TopBrand { rank: number; id: string; name: string; nameEn: string; photoUrl: string | null; sold: number | null; up: number }
export interface TopModel { rank: number; id: string; name: string; nameEn: string; brandId: string; brandName: string; photoUrl: string | null; sold: number | null }
export interface TopHead { on: true; country: string | null; countryName: string | null; scope: string; scopeName: string | null; mode: "best" | "popular"; period: string }
export type TopHome = TopHead & { parts: TopPart[]; brands: TopBrand[]; models: TopModel[] };
export type TopList = TopHead & { parts: TopPart[]; models?: TopModel[]; brandName?: string | null; carName?: string | null };
export type TopProduct = TopHead & { badge: { rank: number; part: string; best: boolean } | null; modelName: string | null; also: TopPart[] };

type Provider = () => Promise<string | null>;
async function fromServer(name: "__leapServerCountry" | "__leapServerCar"): Promise<string | null> {
  if (typeof window !== "undefined") return null;
  const provider = (globalThis as unknown as Record<string, Provider | undefined>)[name];
  if (!provider) return null;
  try { return await provider(); } catch { return null; }
}

async function topGet<T>(path: string, lang?: Lang): Promise<T | null> {
  const q: string[] = [];
  if (lang === "ar") q.push("lang=ar");
  const country = await fromServer("__leapServerCountry");
  if (country && /^[A-Z]{2}$/.test(country)) q.push(`country=${country}`);
  const full = q.length ? `${path}${path.includes("?") ? "&" : "?"}${q.join("&")}` : path;
  try {
    const res = await netFetch(`${API_BASE_URL}${full}`, { next: { revalidate: REVALIDATE_SECONDS } } as RequestInit);
    if (!res.ok) return null;
    const data = (await res.json()) as { on?: boolean } | null;
    return data && data.on ? (data as T) : null;
  } catch { return null; }
}

export const fetchTopHome = (lang?: Lang) => topGet<TopHome>("/top-selling/home", lang);
export const fetchTopForBrand = (brandId: string, lang?: Lang) => topGet<TopList>(`/top-selling/brand/${encodeURIComponent(brandId)}`, lang);
export const fetchTopForCar = (modelId: string, lang?: Lang) => topGet<TopList>(`/top-selling/car?modelId=${encodeURIComponent(modelId)}`, lang);
export const fetchTopForProduct = (id: string, lang?: Lang) => topGet<TopProduct>(`/top-selling/product/${encodeURIComponent(id)}`, lang);
/** The best sellers for the car the visitor shops for ("Shopping for": "generationId~modelId~year"), or null when there is none. */
export async function fetchTopForMyCar(lang?: Lang): Promise<TopList | null> {
  const car = await fromServer("__leapServerCar");
  const modelId = car ? car.split("~")[1] : "";
  return modelId && /^[\w.:\-]{1,120}$/.test(modelId) ? fetchTopForCar(modelId, lang) : null;
}
