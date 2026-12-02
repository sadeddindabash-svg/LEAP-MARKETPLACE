"use client";

import { useState } from "react";
import SafeImage from "@/components/SafeImage";
import { useLang, useT } from "./LangProvider";

/** The photos of a part: one large, arrows to go through them, a thumbnail for each, and the arrow keys. Nothing is swapped to a placeholder unless there are no photos at all.
 *  patch-storefront-video: the supplier's video is the last one (after the photos): its thumbnail has a play mark; it plays inside the large frame,
 *  looping, with full screen. muted (the product's "Buyers see it muted", on by default): no sound, and the sound cannot be turned on. */
export default function ProductGallery({ images, alt, video = null }: { images: string[]; alt: string; video?: { url: string; muted: boolean } | null }) {
  const t = useT();
  const lang = useLang();
  const [index, setIndex] = useState(0);
  const photos = images.length;
  const count = photos + (video ? 1 : 0);
  const go = (to: number) => setIndex(((to % count) + count) % count);
  const isVideo = video !== null && index === photos;
  const videoLabel = lang === "ar" ? "فيديو" : "Video";

  if (count === 0) {
    return <div className="grid aspect-square place-items-center rounded-lg border border-line bg-white text-muted">{t("no_photo")}</div>;
  }
  const status = isVideo ? `${videoLabel} (${index + 1} / ${count})` : t("photo_n_of_m", { n: index + 1, total: count });
  // The arrow keys follow the reading direction: in Arabic the right arrow goes back.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "VIDEO") return;      // the video's own keys (play, seek) stay its own
    const forward = lang === "ar" ? "ArrowLeft" : "ArrowRight";
    const back = lang === "ar" ? "ArrowRight" : "ArrowLeft";
    if (e.key === forward) { e.preventDefault(); go(index + 1); }
    if (e.key === back) { e.preventDefault(); go(index - 1); }
  };
  // muted: put the sound back off whenever the player's own button turns it on
  const keepMuted = (e: React.SyntheticEvent<HTMLVideoElement>) => { if (video?.muted && !e.currentTarget.muted) e.currentTarget.muted = true; };

  return (
    <div role="group" aria-roledescription="carousel" aria-label={alt} onKeyDown={onKeyDown}>
      <div data-fly-source="" className={`relative aspect-square overflow-hidden rounded-lg border border-line ${isVideo ? "bg-black" : "bg-white"}`}>
        {isVideo && video ? (
          <>
            <video key={video.url} data-testid="product-video" src={video.url} autoPlay muted loop playsInline controls preload="metadata"
              controlsList="nodownload noplaybackrate" disablePictureInPicture onVolumeChange={keepMuted} onPlay={keepMuted}
              aria-label={`${alt} (${videoLabel})`} className="absolute inset-0 h-full w-full object-contain" />
            {video.muted && <span aria-hidden="true" className="pointer-events-none absolute end-3 top-3 rounded-lg bg-black/55 px-2 py-0.5 text-xs font-extrabold text-white">🔇</span>}
          </>
        ) : (
          <SafeImage src={images[index]} alt={`${alt} (${status})`} fill sizes="(min-width: 768px) 50vw, 100vw" priority={index === 0} className="object-cover" unoptimized />
        )}
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label={t("previous_photo")} className="absolute start-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label={t("next_photo")} className="absolute end-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </>
        )}
      </div>
      <p aria-live="polite" className="sr-only">{status}</p>
      {count > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2">
          {images.slice(0, video ? 9 : 10).map((url, i) => (
            <li key={url}>
              <button type="button" onClick={() => setIndex(i)} aria-label={t("photo_n_of_m", { n: i + 1, total: count })} aria-current={i === index ? "true" : undefined}
                className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-white ${i === index ? "border-navy" : "border-line"}`}>
                <SafeImage src={url} alt="" fill sizes="96px" className="object-cover" unoptimized />
              </button>
            </li>
          ))}
          {video && (
            <li key="video">
              <button type="button" data-testid="product-video-thumb" onClick={() => setIndex(photos)} aria-label={videoLabel} aria-current={isVideo ? "true" : undefined}
                className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-black ${isVideo ? "border-navy" : "border-line"}`}>
                <video src={`${video.url}#t=0.5`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
                <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
                  <span className="grid size-8 place-items-center rounded-full bg-signal text-[12px] text-navy shadow">▶</span>
                </span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
