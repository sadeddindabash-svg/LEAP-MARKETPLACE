"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "@/components/LocLink";
import { resolveImageUrl } from "@/lib/api";
import { vehicleLabel } from "@/lib/garage";
import { useAuth } from "./AuthProvider";
import { useGarage } from "./GarageProvider";
import { useLang, useT } from "./LangProvider";

/**
 * The "Shopping for" container, like the mobile app's card: the small label, the buyer's default car in a dark chip ("BYD Seal DM-i · 2024", plus its version when it has one) and the car's picture (its version's
 * photo, else its year's, else its brand's, else a plain car icon). No border and no background: it is part of the menu row, and the car (68 px tall, with a soft shadow under the wheels) sits exactly in the middle
 * of the row's height, reaching out the same 10 px above and below it. The whole container opens My garage. It is shown to everyone: with no car (or signed out) it says "Add a vehicle". While the sign-in or the garage is still being
 * read it is an empty box of the same size, so the page never jumps and never shows a wrong word.
 *
 * Two places, one at a time: `where="menu"` is the end of the menu row (computer screens: the row is 48 px high and so is the container, so the row does not grow; the car reaches out above and below it); `where="row"` is
 * its own row under the menu (phones and narrow screens), with room above and below for the car. A car name that is too long for the space is cut with "…" on one line; the full text is in the tooltip and in the accessible name.
 */
function CarIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
      <circle cx="7" cy="17" r="2" /><path d="M9 17h6" /><circle cx="17" cy="17" r="2" />
    </svg>
  );
}

const CARD = "group flex h-12 w-full min-w-0 items-center justify-end gap-3 text-ink md:max-lg:h-9 max-md:h-[38px]";      // patch-phone-shorter: 38 px on a phone      // patch-tablet-home: a shorter line on a tablet
const CAR_BOX = "relative h-12 w-40 shrink-0 md:max-lg:h-9 md:max-lg:w-28 max-md:h-[38px] max-md:w-24";                                                       // the car's place in the row (48 px high, like the row)
// patch-model-only-fit (the header car): the car (or the brand's logo) is exactly as tall as the row: top to top, bottom to bottom, never cut (it reached
// 10 px out above and below, and a logo's white square covered the strip under the menu); no shadow under it any more
const CAR_RISE = "pointer-events-none absolute inset-0 z-10 overflow-hidden";

export default function VehicleBar({ where, after }: { where: "menu" | "row"; after?: React.ReactNode }) {      // patch-tablet-home: `after` sits at the end of the row
  const { user, isLoading } = useAuth();
  const { defaultVehicle: car, loading } = useGarage();
  const lang = useLang();
  const t = useT();
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

  const place = (card: React.ReactNode) =>
    where === "menu" ? (
      <div data-where="menu" className="ms-auto hidden min-w-[17rem] max-w-[34rem] shrink lg:block">{card}</div>
    ) : (
      <div data-where="row" className="border-b border-line bg-white lg:hidden"><div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8 md:max-lg:py-1 max-md:py-1"><div className="min-w-0 flex-1 md:max-lg:basis-1/2">{card}</div>{after}</div></div>
    );

  if (isLoading || (user && loading)) return place(<div aria-hidden="true" data-testid="vehicle-card-loading" className="h-12 w-full rounded-[10px] bg-chalk" />);

  const label = <span className="text-[10px] font-semibold uppercase leading-none tracking-[0.02em] text-muted">{t("shopping_for")}</span>;

  if (!user || !car) {
    return place(
      <Link href="/garage" data-testid="vehicle-card" data-state="empty" aria-label={`${t("shopping_for")}: ${t("add_a_vehicle")}`} className={CARD}>
        <span className="flex min-w-0 flex-col items-end justify-center gap-1">
          {label}
          <span className="max-w-full truncate text-[13px] font-semibold leading-4 text-navy group-hover:underline">{t("add_a_vehicle")}</span>
        </span>
        <CarIcon className="size-8 shrink-0 text-navy" />
        <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted rtl:rotate-180"><path d="m9 18 6-6-6-6" /></svg>
      </Link>,
    );
  }

  const full = vehicleLabel(lang, car);
  // The car's pictures, most specific first (its version's photo, its year's, its brand's: the order of vehiclePhoto() in lib/garage.ts). One that cannot be loaded is skipped: the next is tried before the plain icon.
  const photo = [car.version?.photoUrl, car.generationPhotoUrl, car.brandPhotoUrl].find((u): u is string => !!u && !failedPhotos.includes(u)) ?? null;
  return place(
    <Link href="/garage" data-testid="vehicle-card" data-state="car" aria-label={`${t("shopping_for")}: ${full}`} title={full} className={CARD}>
      <span className="flex min-w-0 flex-col items-end justify-center gap-1">
        {label}
        <SlidingName text={full} />      {/* patch-tablet-line: a name too long for its half slides to show all of it (tablet) */}
      </span>
      <span data-testid="vehicle-card-picture" className={CAR_BOX}>
        <span data-testid="vehicle-card-car" className={CAR_RISE}>
          {photo ? (
            <Image src={resolveImageUrl(photo)} alt="" fill sizes="160px" unoptimized className="object-contain" onError={() => setFailedPhotos((f) => [...f, photo])} />
          ) : (
            <span className="flex h-full w-full items-end justify-center pb-1 text-muted"><CarIcon className="size-12" /></span>
          )}
        </span>
      </span>
    </Link>,
  );
}

/* patch-tablet-line: the car's name in its navy label. On a tablet a name that does not fit slides slowly to its end and back to the start
 * (it waits a moment at each end); everywhere else, and when the device asks for less motion, it is cut with "…" as before. */
const TABLET = "(min-width: 768px) and (max-width: 1023.98px)";
const NAME_CHIP = "block w-fit max-w-full rounded-md bg-navy px-2 py-0.5 text-[13px] font-semibold leading-4 text-white group-hover:bg-navy-deep";
function SlidingName({ text }: { text: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [over, setOver] = useState(0);
  useEffect(() => {
    const measure = () => {
      const b = box.current, i = inner.current;
      if (!b || !i || typeof window.matchMedia !== "function") return setOver(0);
      const slide = window.matchMedia(TABLET).matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setOver(slide ? Math.max(0, Math.ceil(i.scrollWidth - b.clientWidth)) : 0);      // against the label's room, so sliding does not change it
    };
    measure();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (box.current) ro?.observe(box.current);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [text]);
  const rtl = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  return (
    <span ref={box} data-testid="vehicle-card-name" className={`block w-fit min-w-0 max-w-full overflow-hidden rounded-md ${over > 0 ? "bg-navy group-hover:bg-navy-deep" : ""}`}>
      <span
        ref={inner}
        data-sliding={over > 0 ? "true" : undefined}
        className={`${NAME_CHIP} ${over > 0 ? "max-w-none whitespace-nowrap" : "truncate"}`}
        style={over > 0 ? ({ "--slide": `${rtl ? over : -over}px`, animation: `leap-name-slide ${Math.max(6, over / 18)}s linear infinite` } as React.CSSProperties) : undefined}
      >{text}</span>
    </span>
  );
}
