// patch-seo-launch: readable addresses (/parts/brakes, /cars/toyota/camry/front-brake-disc, /products/<id>/<name>). Always made from the ENGLISH name,
// so the English and Arabic pages of one thing share one address (the Arabic one under /ar).
export function slugify(text: string | null | undefined): string {
  const s = String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s.slice(0, 80).replace(/-+$/, "");
}

/** /products/<id>/<name>: the id finds the product, the name is for people and search engines (a wrong or missing name still opens the product). */
export function productPath(id: string, nameEn?: string | null): string {
  const s = slugify(nameEn);
  return `/products/${encodeURIComponent(id)}${s ? `/${s}` : ""}`;
}
