"use client";

import { useEffect, useState } from "react";
import Link from "@/components/LocLink";
import { fetchProductById, type ProductDetail } from "@/lib/api";
import { vehicleLabel, vehicleName } from "@/lib/garage";
import { fitVerdict } from "@/lib/fitVerdict";
import { pickName } from "@/lib/i18n";
import { useGarage } from "./GarageProvider";
import { useLang, useT } from "./LangProvider";

type Fit = Partial<Pick<ProductDetail, "fitCars" | "fitCarCount" | "fitKeys" | "fitsVehicleIds" | "fitVersions" | "fitVersionNames" | "fitUnconfirmed" | "fitModelIds" | "category" | "part">>;

// What a basket line fits is read once per part and remembered, so the basket does not ask again for every redraw. A part that cannot be read shows nothing.
const remembered = new Map<string, Promise<Fit | null>>();
function loadFit(productId: string): Promise<Fit | null> {
  if (!remembered.has(productId)) {
    remembered.set(productId, fetchProductById(productId).then((p) => (p ? { fitCars: p.fitCars, fitCarCount: p.fitCarCount, fitKeys: p.fitKeys, fitsVehicleIds: p.fitsVehicleIds, fitVersions: p.fitVersions, fitVersionNames: p.fitVersionNames, fitUnconfirmed: p.fitUnconfirmed, fitModelIds: p.fitModelIds, category: p.category, part: p.part } : null)).catch(() => null));
  }
  return remembered.get(productId) as Promise<Fit | null>;
}

/** What a basket line says about the buyer's car (the default car of My Garage). */
export type CartFitResult =
  | { kind: "fit"; car: string; short?: string }      // patch-cart-line-c: short = the car's brand and model only
  | { kind: "not_fit"; forText: string; car: string; findHref: string; short?: string }
  | { kind: "need_version"; car: string; versions: string }
  | { kind: "unconfirmed"; car: string }
  | { kind: "model_only"; car: string }
  | null;

/**
 * Does this basket line fit the buyer's car? The same rules as the product page (lib/fitVerdict): on the part's list (and the version, when it is narrowed) = fit;
 * a different car or version = not fit (with what it IS for, and a search for this part for the buyer's car); a car whose version is not chosen yet = ask for it.
 * No car in My Garage, or a part that fits any car (no list) = nothing.
 */
export function useCartFit(productId: string): CartFitResult {
  const { defaultVehicle } = useGarage();
  const lang = useLang();
  const [fit, setFit] = useState<{ id: string; fit: Fit | null } | null>(null);
  useEffect(() => {
    if (!defaultVehicle) return;
    let live = true;
    loadFit(productId).then((f) => { if (live) setFit({ id: productId, fit: f }); });
    return () => { live = false; };
  }, [productId, defaultVehicle]);
  const f = fit?.id === productId ? fit.fit : null;
  if (!defaultVehicle || !f) return null;
  const car = vehicleLabel(lang, defaultVehicle);
  const short = vehicleName(lang, defaultVehicle) || car;      // patch-cart-line-c
  const verdict = fitVerdict(defaultVehicle, f, lang);
  const findHref = (() => {
    const q = new URLSearchParams();
    if (f.category) q.set("category", f.category);
    if (f.part) q.set("part", f.part);
    if (defaultVehicle.modelId) {      // patch-search-no-year: the car's brand and model, every year
      if (defaultVehicle.brandId) q.set("brandId", defaultVehicle.brandId);
      q.set("modelId", defaultVehicle.modelId);
    } else {
      q.set("generationId", defaultVehicle.generationId ?? "");
      q.set("year", String(defaultVehicle.year ?? ""));
      if (defaultVehicle.versionId) q.set("versionId", defaultVehicle.versionId);
    }
    return `/search?${q.toString()}`;
  })();
  if (verdict.kind === "fits" || verdict.kind === "fits_versions") return { kind: "fit", car, short };
  if (verdict.kind === "need_version") return { kind: "need_version", car, versions: verdict.versions.join(", ") };
  if (verdict.kind === "unconfirmed") return { kind: "unconfirmed", car };      // patch-exact-fit: no ribbon, ask to check the OE number
  if (verdict.kind === "model_only") return { kind: "model_only", car };      // patch-garage-optional-year: no ribbon, suggest adding the year
  if (verdict.kind === "wrong_version") return { kind: "not_fit", forText: verdict.versions.join(", "), car, findHref, short };
  const cars = f.fitCars ?? [];
  const total = f.fitCarCount ?? cars.length;
  if (total === 0 || cars.length === 0) return null;                    // fits any car: nothing to say
  const list = cars.map((c) => `${pickName(lang, c.brand ?? "", c.brandAr)} ${pickName(lang, c.model ?? "", c.modelAr)}${c.year ? ` · ${c.year}` : ""}`.trim()).join(", ");
  const more = total > cars.length ? ` (+${total - cars.length})` : "";
  return { kind: "not_fit", forText: `${list}${more}`, car, findHref, short };
}

/**
 * patch-cart-line-c (design C, confirmed with the person via mockup): the short fit line under a basket line's name. "✓ Fits your Changan
 * UNI-K" in green; "(!) Doesn't fit your Changan UNI-K. Find it for my car" in red; the other cases as before (CartFitLine).
 */
export function CartFitShort({ fit }: { fit: CartFitResult }) {
  const t = useT();
  if (!fit) return null;
  if (fit.kind === "fit") return <p role="status" data-testid="cart-fit" className="mt-1.5 text-[12.5px] font-bold text-[#0f6b49] lg:mt-2 lg:text-[13px]"><bdi>{t("cart_fit_ok_short", { car: fit.short ?? fit.car })}</bdi></p>;
  if (fit.kind === "not_fit") {
    return (
      <p role="status" data-testid="cart-not-fit" className="mt-1.5 flex items-start gap-2 text-[12.5px] leading-snug lg:mt-2 lg:text-[13px]">
        <span aria-hidden="true" className="grid size-5 flex-none place-items-center rounded-full bg-[#c4372c] text-[11px] font-extrabold text-white">!</span>
        <span><b className="text-[#a12a21]"><bdi>{t("cart_fit_not_short", { car: fit.short ?? fit.car })}</bdi></b>{" "}
          <Link href={fit.findHref} className="font-extrabold text-navy underline underline-offset-4">{t("cart_fit_find")}</Link></span>
      </p>
    );
  }
  return <CartFitLine fit={fit} />;
}

/** The ribbon across the corner of the line's photo: green "✓ FIT" / red "✕ NOT FIT" (it moves to the other corner in Arabic). Draws nothing otherwise. */
export function FitRibbon({ fit }: { fit: CartFitResult }) {
  const t = useT();
  if (!fit || fit.kind === "need_version" || fit.kind === "unconfirmed" || fit.kind === "model_only") return null;
  const ok = fit.kind === "fit";
  return (
    <span data-testid="fit-ribbon" data-fit={ok ? "fit" : "not_fit"} aria-hidden="true"
      className={`pointer-events-none absolute -start-10 top-[18px] z-10 w-36 -rotate-[38deg] py-[3px] text-center text-[10px] font-extrabold uppercase tracking-wide text-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] rtl:rotate-[38deg] rtl:tracking-normal ${ok ? "bg-[#1e9d6b]" : "bg-[#c62f26]"}`}>
      {t(ok ? "cart_fit_ribbon_ok" : "cart_fit_ribbon_bad")}
    </span>
  );
}

/** The one line under the part's name that goes with the ribbon. */
export function CartFitLine({ fit }: { fit: CartFitResult }) {
  const t = useT();
  const lang = useLang();
  if (!fit) return null;
  if (fit.kind === "fit") return <p role="status" data-testid="cart-fit" className="mt-2 text-sm font-bold text-[#0f6b49]"><bdi>{t("cart_fit_ok", { car: fit.car })}</bdi></p>;
  if (fit.kind === "need_version") {
    return (
      <p role="status" data-testid="cart-fit-need-version" className="mt-2 text-sm text-ink">
        {t("fit_need_version", { car: fit.car, versions: fit.versions })} <a href={lang === "ar" ? "/ar/garage" : "/garage"} className="font-bold underline">{t("fit_choose_version")}</a>
      </p>
    );
  }
  if (fit.kind === "model_only") {      // patch-garage-optional-year
    return <p role="status" data-testid="cart-fit-model-only" className="mt-2 text-sm text-muted"><bdi>{t("cart_fit_model_only", { car: fit.car })}</bdi></p>;
  }
  if (fit.kind === "unconfirmed") {      // patch-exact-fit
    return <p role="status" data-testid="cart-fit-unconfirmed" className="mt-2 text-sm text-[#7a4e00]"><bdi>{t("fit_unconfirmed_cart", { car: fit.car })}</bdi></p>;
  }
  return (
    <div role="status" data-testid="cart-not-fit" className="mt-2 text-sm">
      <p className="font-bold text-[#a12a21]"><bdi>{t("cart_fit_for", { for: fit.forText, car: fit.car })}</bdi></p>
      <Link href={fit.findHref} className="text-[13px] font-bold text-navy underline underline-offset-4">{t("cart_fit_find")}</Link>
    </div>
  );
}
