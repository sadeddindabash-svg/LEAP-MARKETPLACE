// patch-seo-launch: a category's clean address (/parts/brakes). /search?category=... points here as the one version for search engines.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LandingView from "@/components/LandingView";
import { fetchPartsForCategory, type CategoryPart } from "@/lib/api";
import { pickName, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { categoryPath, findCategory } from "@/lib/landing";
import { alternatesFor, categoryPageDescription, categoryPageTitle } from "@/lib/seo";

interface PageProps { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang();
  const category = await findCategory(slug);
  if (!category) return { title: t(lang, "part_not_found"), robots: { index: false, follow: false } };
  const name = pickName(lang, category.nameEn, category.nameAr);
  return { title: categoryPageTitle(name, lang), description: categoryPageDescription(name, lang), alternates: alternatesFor(lang, categoryPath(category)) };
}

export default async function CategoryLandingPage({ params }: PageProps) {
  const { slug } = await params;
  const lang = await getLang();
  const category = await findCategory(slug);
  if (!category) notFound();
  const parts = await fetchPartsForCategory(category.id).catch((): CategoryPart[] => []);
  const name = pickName(lang, category.nameEn, category.nameAr);
  return (
    <LandingView
      lang={lang}
      title={name}
      intro={categoryPageDescription(name, lang)}
      filter={{ category: category.id }}
      links={parts.map((part) => ({ href: categoryPath(category, part), label: pickName(lang, part.nameEn, part.nameAr) }))}
      crumbs={[{ name: t(lang, "nav_home"), path: "/" }, { name, path: categoryPath(category) }]}
      searchHref={`/search?category=${encodeURIComponent(category.id)}`}
    />
  );
}
