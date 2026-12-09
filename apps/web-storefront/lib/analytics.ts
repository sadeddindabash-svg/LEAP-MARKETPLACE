// patch-seo-launch: the shopping events (view_item, add_to_cart, begin_checkout, purchase) in the Google Analytics 4 format, for Google Tag Manager.
// Each one is only put in window.dataLayer: nothing is sent anywhere unless the visitor accepted cookies AND a Tag Manager id is set
// (components/Analytics.tsx). Google Ads, Snapchat, Meta and TikTok are set up INSIDE Tag Manager, reading these same events.
export type TrackItem = { item_id: string; item_name?: string; price?: number; quantity?: number; item_category?: string };
export type TrackEventName = "view_item" | "add_to_cart" | "begin_checkout" | "purchase";

declare global {
  interface Window { dataLayer?: unknown[] }
}

export function track(event: TrackEventName, ecommerce: { currency?: string; value?: number; transaction_id?: string; items: TrackItem[] }) {
  if (typeof window === "undefined") return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });      // Google's advice: clear the previous event's items first
    window.dataLayer.push({ event, ecommerce });
  } catch {
    // measuring must never stop a purchase
  }
}
