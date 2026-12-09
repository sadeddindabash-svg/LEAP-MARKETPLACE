// patch-seo-launch: a part's clean address (/parts/brakes/front-brake-disc). Kept out of search results while it has no parts to show.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LandingView, { landingProducts } from "@/components/LandingView";
import { pickName, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { categoryPath, findCategory, findPart } from "@/lib/landing";
import { alternatesFor, robotsFor } from "@/lib/seo";

interface PageProps { params: Promise<{ slug: string; part: string }> }

async function resolve(slug: string, partSlugText: string) {
  const category = await findCategory(slug);
  const part = category ? await findPart(category, partSlugText) : null;
  return category && part ? { category, part } : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, part: partText } = await params;
  const lang = await getLang();
  const found = await resolve(slug, partText);
  if (!found) return { title: t(lang, "part_not_found"), robots: { index: false, follow: false } };
  const partName = pickName(lang, found.part.nameEn, found.part.nameAr);
  const categoryName = pickName(lang, found.category.nameEn, found.category.nameAr);
  const { total } = await landingProducts(lang, { category: found.category.id, part: found.part.nameEn });
  return {
    title: `${partName} — ${categoryName}`,
    description: t(lang, "seo_part_description", { part: partName, category: categoryName }),
    alternates: alternatesFor(lang, categoryPath(found.category, found.part)),
    robots: robotsFor(total > 0),
  };
}

export default async function PartLandingPage({ params }: PageProps) {
  const { slug, part: partText } = await params;
  const lang = await getLang();
  const found = await resolve(slug, partText);
  if (!found) notFound();
  const partName = pickName(lang, found.part.nameEn, found.part.nameAr);
  const categoryName = pickName(lang, found.category.nameEn, found.category.nameAr);
  return (
    <LandingView
      lang={lang}
      title={partName}
      intro={t(lang, "seo_part_description", { part: partName, category: categoryName })}
      filter={{ category: found.category.id, part: found.part.nameEn }}
      links={[]}
      crumbs={[{ name: t(lang, "nav_home"), path: "/" }, { name: categoryName, path: categoryPath(found.category) }, { name: partName, path: categoryPath(found.category, found.part) }]}
      searchHref={`/search?category=${encodeURIComponent(found.category.id)}&part=${encodeURIComponent(found.part.nameEn)}`}
    />
  );
}
