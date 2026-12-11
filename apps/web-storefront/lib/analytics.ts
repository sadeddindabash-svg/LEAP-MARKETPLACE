// patch-seo-launch: the shopping events (view_item, add_to_cart, begin_checkout, purchase) in the Google Analytics 4 format, for Google Tag Manager.
// Each one is only put in window.dataLayer: nothing is sent anywhere unless the visitor accepted cookies AND a Tag Manager id is set
// (components/Analytics.tsx). Google Ads, Snapchat, Meta and TikTok are set up INSIDE Tag Manager, reading these same events.
export type TrackItem = { item_id: string; item_name?: string; price?: number; quantity?: number; item_category?: string };
export type TrackEventName = "view_item" | "add_to_cart" | "begin_checkout" | "purchase";

declare global {
  interface Window { dataLayer?: unknown[] }
}

import { countVisit } from "./visits";      // patch-visitors

// patch-visitors: the same shopping events are also counted for Admin > Visitors (lib/visits.ts, only after the visitor accepted the notice).
function countShopEvent(event: TrackEventName, ecommerce: { transaction_id?: string; items: TrackItem[] }) {
  const items = Array.isArray(ecommerce.items) ? ecommerce.items : [];
  if (event === "view_item") for (const i of items) countVisit({ kind: "product", productId: String(i.item_id) });
  else if (event === "add_to_cart") for (const i of items) countVisit({ kind: "cart", productId: String(i.item_id), quantity: i.quantity });
  else if (event === "begin_checkout") countVisit({ kind: "checkout" });
  else if (event === "purchase") for (const i of items) countVisit({ kind: "order", productId: String(i.item_id), orderId: ecommerce.transaction_id ? String(ecommerce.transaction_id) : undefined });
}

export function track(event: TrackEventName, ecommerce: { currency?: string; value?: number; transaction_id?: string; items: TrackItem[] }) {
  if (typeof window === "undefined") return;
  try { countShopEvent(event, ecommerce); } catch { /* counting must never stop a purchase */ }
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });      // Google's advice: clear the previous event's items first
    window.dataLayer.push({ event, ecommerce });
  } catch {
    // measuring must never stop a purchase
  }
}
