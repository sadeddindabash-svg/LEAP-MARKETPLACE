"use client";
// patch-product-side-boxes (design 3, navy photo tiles, confirmed with the person via mockup): in the empty side spaces of a product page, on wide
// screens only (nothing on smaller screens; patch-side-boxes-1280: from 1280 px, one column of tiles, 150 px wide, scrolls inside when taller than the screen). Left: "Recently viewed" (kept in this browser). Right: "Other parts for your NETA U" (or for this
// part's own car). 3 rows of 2 tiles at most; a box with nothing to show is not drawn. Both stay in view while the page scrolls.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT, useLang } from "@/components/LangProvider";
import { useGarage } from "@/components/GarageProvider";
import { useOptionalCart } from "@/components/CartProvider";
import { Price } from "@/components/Price";
import SafeImage from "@/components/SafeImage";
import { resolveImageUrl, type ProductSummary } from "@/lib/api";
import { SIDE_RAILS_MEDIA, clearRecent, fetchForCar, fetchRecent, recentIds, rememberViewed, type ForCar } from "@/lib/productSideBoxes";

function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const m = window.matchMedia(SIDE_RAILS_MEDIA);
    const on = () => setWide(m.matches);
    on();
    m.addEventListener?.("change", on);
    return () => m.removeEventListener?.("change", on);
  }, []);
  return wide;
}

function AddTile({ p }: { p: ProductSummary }) {
  const cart = useOptionalCart();
  const t = useT();
  const [state, setState] = useState<"idle" | "adding" | "added">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (!cart) return null;
  const name = p.fitTitle?.name || p.name;
  return (
    <button type="button" aria-label={`${t("add_to_cart")}: ${name}`} disabled={state === "adding"} data-testid="rail-add"
      onClick={async (e) => {
        e.preventDefault();
        setState("adding");
        try { await cart.addItem(p.id, 1); setState("added"); } catch { setState("idle"); return; }
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 1600);
      }}
      className="absolute end-2.5 top-2.5 grid size-6 place-items-center rounded-full bg-[#F9B317] text-[13px] font-black text-[#0B3146] shadow disabled:opacity-60">
      {state === "added" ? "✓" : "+"}
    </button>
  );
}

function Box({ title, items, add, footer, testid }: { title: string; items: ProductSummary[]; add: boolean; footer: React.ReactNode; testid: string }) {
  return (
    <section data-testid={testid} aria-label={title} className="rounded-2xl bg-[#0B3146] p-3 text-white shadow-[0_14px_30px_-18px_rgba(7,32,47,0.8)]">
      <h2 className="mb-2 text-[14px] font-extrabold leading-snug"><bdi>{title}</bdi></h2>
      <ul className="grid grid-cols-1 gap-2">{/* patch-side-boxes-1280: one column */}
        {items.map((p) => {
          const name = p.fitTitle?.name || p.name;
          return (
            <li key={p.id} className="relative">
              <Link href={`/products/${p.id}`} className="block rounded-[11px] border border-white/10 bg-white/[0.06] p-1.5 transition-colors hover:border-[#F9B317]">
                <span className="relative mb-1 block aspect-square overflow-hidden rounded-lg bg-[#16425b]">{/* patch-side-boxes-square: a square photo */}
                  {p.images[0] && <SafeImage src={resolveImageUrl(p.images[0])} alt="" fill sizes="100px" className="object-cover" unoptimized />}
                </span>
                <span className="line-clamp-2 min-h-[28px] text-[11.5px] font-bold leading-[14px]">{name}</span>
                <Price usd={p.price} className="text-[13px] font-black text-[#F9B317]" />
              </Link>
              {add && <AddTile p={p} />}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 text-center text-[12px] font-extrabold text-[#F9B317]">{footer}</div>
    </section>
  );
}

export default function ProductSideBoxes({ productId }: { productId: string }) {
  const t = useT();
  const lang = useLang();
  const wide = useWide();
  const { defaultVehicle } = useGarage();
  const cart = useOptionalCart();
  const [recent, setRecent] = useState<ProductSummary[]>([]);
  const [forCar, setForCar] = useState<ForCar | null>(null);

  // every product page opened is remembered (on any screen), so the list is ready on a wide one
  useEffect(() => { rememberViewed(productId); }, [productId]);

  const inCart = (cart?.cart?.items ?? []).map((i) => i.productId).join(",");
  useEffect(() => {
    if (!wide) return undefined;
    let live = true;
    void fetchRecent(recentIds(productId), lang).then((l) => { if (live) setRecent(l.filter((p) => p.id !== productId).slice(0, 6)); });
    void fetchForCar(productId, lang, defaultVehicle ? { generationId: defaultVehicle.generationId, year: defaultVehicle.year } : null, inCart ? inCart.split(",") : [])
      .then((r) => { if (live) setForCar(r); });
    return () => { live = false; };
  }, [wide, productId, lang, defaultVehicle?.generationId, defaultVehicle?.year, inCart]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!wide) return null;
  const car = forCar?.car ?? "";
  return (
    <>
      {recent.length > 0 && (
        <aside className="absolute bottom-0 top-3 end-full me-4 w-[150px] sm:top-4" data-testid="rail-left">{/* patch-rails-bigger: level with the page (below its top padding) */}
          <div className="sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]">
            <Box testid="rail-recent" title={t("rails_recent")} items={recent} add={false}
              footer={<button type="button" onClick={() => { clearRecent(); setRecent([]); }} className="underline-offset-4 hover:underline">{t("rails_clear")}</button>} />
          </div>
        </aside>
      )}
      {forCar && forCar.items.length > 0 && (
        <aside className="absolute bottom-0 top-3 start-full ms-4 w-[150px] sm:top-4" data-testid="rail-right">
          <div className="sticky top-[calc(var(--header-h,0px)+1rem)] max-h-[calc(100vh-var(--header-h,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl [scrollbar-width:thin]">
            <Box testid="rail-for-car" title={forCar.mine ? t("rails_for_your", { car }) : t("rails_for_car", { car })} items={forCar.items} add
              footer={forCar.generationId ? <Link href={`/search?generationId=${encodeURIComponent(forCar.generationId)}`} className="underline-offset-4 hover:underline">{t("rails_see_all")}</Link> : null} />
          </div>
        </aside>
      )}
    </>
  );
}
