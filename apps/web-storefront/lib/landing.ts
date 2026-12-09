// patch-seo-launch: the clean landing pages (/parts/<category>[/<part>], /cars/<brand>/<model>[/<part>]) find what they show from the address.
import { fetchCategories, fetchModelsForBrand, fetchPartsForCategory, fetchVehicleBrands, type CategoryPart, type ProductCategory, type VehicleBrand, type VehicleModel } from "./api";
import { slugify } from "./slug";

export const categorySlug = (c: Pick<ProductCategory, "id" | "nameEn">) => slugify(c.nameEn) || slugify(c.id);
export const partSlug = (p: Pick<CategoryPart, "id" | "nameEn">) => slugify(p.nameEn) || slugify(p.id);
export const brandSlug = (b: Pick<VehicleBrand, "id" | "name">) => slugify(b.name) || slugify(b.id);
export const modelSlug = (m: Pick<VehicleModel, "id" | "name">) => slugify(m.name) || slugify(m.id);

export const categoryPath = (c: Pick<ProductCategory, "id" | "nameEn">, part?: Pick<CategoryPart, "id" | "nameEn"> | null) =>
  `/parts/${categorySlug(c)}${part ? `/${partSlug(part)}` : ""}`;
export const carPath = (b: Pick<VehicleBrand, "id" | "name">, m: Pick<VehicleModel, "id" | "name">, part?: Pick<CategoryPart, "id" | "nameEn"> | null) =>
  `/cars/${brandSlug(b)}/${modelSlug(m)}${part ? `/${partSlug(part)}` : ""}`;

export async function findCategory(slug: string): Promise<ProductCategory | null> {
  const categories = await fetchCategories();
  return categories.find((c) => categorySlug(c) === slug) ?? null;
}

export async function findPart(category: ProductCategory, slug: string): Promise<CategoryPart | null> {
  const parts = await fetchPartsForCategory(category.id).catch((): CategoryPart[] => []);
  return parts.find((p) => partSlug(p) === slug) ?? null;
}

/** Every part of every category (for a car page's part links and a car + part address, which names no category). */
export async function allParts(): Promise<{ category: ProductCategory; part: CategoryPart }[]> {
  const categories = await fetchCategories();
  const lists = await Promise.all(categories.map((c) => fetchPartsForCategory(c.id).catch((): CategoryPart[] => [])));
  return categories.flatMap((category, i) => (lists.at(i) ?? []).map((part) => ({ category, part })));
}

export async function findCar(brand: string, model: string): Promise<{ brand: VehicleBrand; model: VehicleModel } | null> {
  const brands = await fetchVehicleBrands();
  const b = brands.find((x) => brandSlug(x) === brand);
  if (!b) return null;
  const models = await fetchModelsForBrand(b.id).catch((): VehicleModel[] => []);
  const m = models.find((x) => modelSlug(x) === model);
  return m ? { brand: b, model: m } : null;
}
