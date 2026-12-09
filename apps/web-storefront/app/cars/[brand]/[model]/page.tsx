// patch-seo-launch: every part for one car model (/cars/toyota/camry): the searches with the most buying intent ("قطع غيار كامري"). Links to the parts
// sold for it (/cars/toyota/camry/front-brake-disc). Kept out of search results while no part fits it.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LandingView, { landingProducts } from "@/components/LandingView";
import { pickName, t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { allParts, carPath, findCar } from "@/lib/landing";
import { alternatesFor, robotsFor } from "@/lib/seo";

interface PageProps { params: Promise<{ brand: string; model: string }> }

function carName(lang: Lang, car: NonNullable<Awaited<ReturnType<typeof findCar>>>) {
  return `${pickName(lang, car.brand.name, car.brand.nameAr)} ${pickName(lang, car.model.name, car.model.nameAr)}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { brand, model } = await params;
  const lang = await getLang();
  const car = await findCar(brand, model);
  if (!car) return { title: t(lang, "part_not_found"), robots: { index: false, follow: false } };
  const name = carName(lang, car);
  const { total } = await landingProducts(lang, { brandId: car.brand.id, modelId: car.model.id });
  return {
    title: t(lang, "seo_car_title", { car: name }),
    description: t(lang, "seo_car_description", { car: name }),
    alternates: alternatesFor(lang, carPath(car.brand, car.model)),
    robots: robotsFor(total > 0),
  };
}

export default async function CarLandingPage({ params }: PageProps) {
  const { brand, model } = await params;
  const lang = await getLang();
  const car = await findCar(brand, model);
  if (!car) notFound();
  const name = carName(lang, car);
  // the parts shown on the first page, as links to "that part for this car"
  const [{ items }, parts] = await Promise.all([landingProducts(lang, { brandId: car.brand.id, modelId: car.model.id }), allParts()]);
  const norm = (s: string | null | undefined) => String(s ?? "").trim().toLowerCase();
  const present = new Set(items.map((p) => `${p.category}|${norm(p.part)}`));
  const links = parts
    .filter((x) => present.has(`${x.category.id}|${norm(x.part.nameEn)}`))
    .map((x) => ({ href: carPath(car.brand, car.model, x.part), label: pickName(lang, x.part.nameEn, x.part.nameAr) }));
  return (
    <LandingView
      lang={lang}
      title={t(lang, "seo_car_title", { car: name })}
      intro={t(lang, "seo_car_description", { car: name })}
      filter={{ brandId: car.brand.id, modelId: car.model.id }}
      links={links}
      crumbs={[{ name: t(lang, "nav_home"), path: "/" }, { name, path: carPath(car.brand, car.model) }]}
      searchHref={`/search?brandId=${encodeURIComponent(car.brand.id)}&modelId=${encodeURIComponent(car.model.id)}`}
    />
  );
}
