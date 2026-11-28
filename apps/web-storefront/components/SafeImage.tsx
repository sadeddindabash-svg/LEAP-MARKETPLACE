"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";

/**
 * A photo that fails to load (a missing file, a bad address) disappears, leaving whatever sits behind it (the grey box of its frame), instead of the browser's broken-image icon.
 * The frame that holds the photo is the caller's: this only draws the photo, so the layout never changes whether it loads or not.
 */
export default function SafeImage(props: ImageProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  // patch-image-sizes: a public picture of the API (/uploads/<name>.jpg|png|webp) is always resized by Next.js (see next.config.ts), even where
  // a caller asked for "unoptimized"; anything else (a preview of a photo being picked, an svg, a private signed link) stays as it is.
  const src = typeof props.src === "string" ? props.src : "";
  const resizable = process.env.NODE_ENV !== "test" && /^https?:\/\/[^/]+\/uploads\/(?!p\/)[^?#]+\.(jpe?g|png|webp|gif)$/i.test(src);
  // eslint-disable-next-line jsx-a11y/alt-text -- alt comes through props
  return <Image {...props} unoptimized={resizable ? false : props.unoptimized} onError={(event) => { setFailed(true); props.onError?.(event); }} />;
}
