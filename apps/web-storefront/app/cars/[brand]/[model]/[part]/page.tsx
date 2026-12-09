// patch-seo-launch: one part for one car model (/cars/toyota/camry/front-brake-disc = "فحمات فرامل كامري"). Kept out of search results while none is sold.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LandingView, { landingProducts } from "@/components/LandingView";
import { pickName, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { allParts, carPath, findCar, partSlug } from "@/lib/landing";
import { alternatesFor, robotsFor } from "@/lib/seo";

interface PageProps { params: Promise<{ brand: string; model: string; part: string }> }

async function resolve(brand: string, model: string, partText: string) {
  const [car, parts] = await Promise.all([findCar(brand, model), allParts()]);
  const found = parts.find((x) => partSlug(x.part) === partText);
  return car && found ? { ...car, category: found.category, part: found.part } : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { brand, model, part } = await params;
  const lang = await getLang();
  const found = await resolve(brand, model, part);
  if (!found) return { title: t(lang, "part_not_found"), robots: { index: false, follow: false } };
  const car = `${pickName(lang, found.brand.name, found.brand.nameAr)} ${pickName(lang, found.model.name, found.model.nameAr)}`;
  const partName = pickName(lang, found.part.nameEn, found.part.nameAr);
  const { total } = await landingProducts(lang, { brandId: found.brand.id, modelId: found.model.id, category: found.category.id, part: found.part.nameEn });
  return {
    title: t(lang, "seo_car_part_title", { part: partName, car }),
    description: t(lang, "seo_car_part_description", { part: partName, car }),
    alternates: alternatesFor(lang, carPath(found.brand, found.model, found.part)),
    robots: robotsFor(total > 0),
  };
}

export default async function CarPartLandingPage({ params }: PageProps) {
  const { brand, model, part } = await params;
  const lang = await getLang();
  const found = await resolve(brand, model, part);
  if (!found) notFound();
  const car = `${pickName(lang, found.brand.name, found.brand.nameAr)} ${pickName(lang, found.model.name, found.model.nameAr)}`;
  const partName = pickName(lang, found.part.nameEn, found.part.nameAr);
  return (
    <LandingView
      lang={lang}
      title={t(lang, "seo_car_part_title", { part: partName, car })}
      intro={t(lang, "seo_car_part_description", { part: partName, car })}
      filter={{ brandId: found.brand.id, modelId: found.model.id, category: found.category.id, part: found.part.nameEn }}
      links={[]}
      crumbs={[{ name: t(lang, "nav_home"), path: "/" }, { name: car, path: carPath(found.brand, found.model) }, { name: partName, path: carPath(found.brand, found.model, found.part) }]}
      searchHref={`/search?brandId=${encodeURIComponent(found.brand.id)}&modelId=${encodeURIComponent(found.model.id)}&category=${encodeURIComponent(found.category.id)}&part=${encodeURIComponent(found.part.nameEn)}`}
    />
  );
}
