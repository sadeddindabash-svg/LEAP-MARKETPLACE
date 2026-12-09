"use client";
// patch-seo-launch: sends one shopping event when the page opens (the product page's view_item).
import { useEffect } from "react";
import { track, type TrackEventName, type TrackItem } from "@/lib/analytics";

export default function TrackEvent({ event, currency, value, items }: { event: TrackEventName; currency?: string; value?: number; items: TrackItem[] }) {
  const key = JSON.stringify([event, items.map((i) => i.item_id)]);
  useEffect(() => {
    track(event, { currency, value, items });
    // once per product shown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
