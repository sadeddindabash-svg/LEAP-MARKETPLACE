import ProductCard from "@/components/ProductCard";
import type { ProductSummary } from "@/lib/api";
import type { Lang } from "@/lib/i18n";

/** A titled row of product cards ("Similar products"). Nothing is drawn when there are none. */
export default function ProductSection({ id, title, products, lang }: { id: string; title: string; products: ProductSummary[]; lang: Lang }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-14" aria-labelledby={id}>
      <h2 id={id} className="mb-5 text-2xl font-bold tracking-tight">{title}</h2>
      <ul className="grid grid-cols-2 gap-5 md:max-lg:grid-cols-3 md:max-lg:gap-3.5 lg:grid-cols-5 lg:max-xl:grid-cols-4 [@media(orientation:landscape)_and_(max-height:500px)_and_(max-width:1023px)]:grid-cols-4! lg:gap-4">      {/* patch-cards-five: 5 in a row on a computer */}      {/* patch-tablet-home + patch-tablet-line: 3 cards in a row on a tablet; patch-big-tablet: 4 at 1024-1279 px; patch-phone-panels: 4 on a phone held sideways */}
        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}
      </ul>
    </section>
  );
}
